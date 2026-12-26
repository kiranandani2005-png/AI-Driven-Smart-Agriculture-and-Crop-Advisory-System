"""
Smart Agriculture - Real Market Price Prediction Engine
=======================================================
Forecasts agricultural commodity prices (₹/Quintal & ₹/kg) strictly from
real historical APMC / AGMARKNET observations stored in `mandi_price_history`
(populated via DATA_GOV_API_KEY and optional CEDA_API_KEY).

Design rules:
  - Zero fabricated prices: returns `insufficient_data` when fewer than 3
    distinct real dated observations exist.
  - Ensemble numerical forecasting: Damped Holt's linear trend smoothing +
    recency-weighted linear regression + moving-average anchor, with
    walk-forward backtest error metrics (MAE, RMSE, MAPE) and widening
    prediction intervals (80% & 95%).
  - Optional AI outlook (Gemini or OpenAI via server-side API keys): explains
    the verified numerical forecast and selling guidance without inventing or
    overriding numeric prices.
  - Optional Weather risk context (OpenWeather via server-side API key).
"""
from __future__ import annotations

import datetime
import json
import math
import sqlite3
import statistics
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

import config
from database import DB_PATH
from mandi_sync import fetch_live_commodity_history, get_mandi_data_summary


def _load_daily_series(
    commodity: str,
    market: str = "",
    district: str = "",
    state: str = "Karnataka",
    max_days: int = 180,
) -> Tuple[List[Dict[str, Any]], str, List[str]]:
    """
    Fetch real daily median modal prices (₹/Quintal) from mandi_price_history.
    Cascades cleanly across aggregation levels so sparse single-yard series
    can fall back transparently to district / state / national medians.
    """
    comm_q = (commodity or "").strip().lower()
    if not comm_q:
        return [], "none", []

    mkt_q = (market or "").strip().lower()
    dist_q = (district or "").strip().lower()
    st_q = (state or "").strip().lower()

    if mkt_q == "all":
        mkt_q = ""
    if dist_q in ("all", "gokak"):
        dist_q = ""
    if st_q == "all":
        st_q = ""

    cutoff = (datetime.date.today() - datetime.timedelta(days=max_days)).strftime("%Y-%m-%d")
    levels: List[Tuple[str, str, Tuple[Any, ...]]] = []

    if mkt_q:
        levels.append((
            "market",
            "LOWER(commodity) LIKE ? AND LOWER(market) LIKE ? AND is_live = 1 AND arrival_date >= ?",
            (f"%{comm_q}%", f"%{mkt_q}%", cutoff),
        ))
    if dist_q:
        levels.append((
            "district",
            "LOWER(commodity) LIKE ? AND LOWER(district) LIKE ? AND is_live = 1 AND arrival_date >= ?",
            (f"%{comm_q}%", f"%{dist_q}%", cutoff),
        ))
    if st_q:
        levels.append((
            "state",
            "LOWER(commodity) LIKE ? AND LOWER(state) LIKE ? AND is_live = 1 AND arrival_date >= ?",
            (f"%{comm_q}%", f"%{st_q}%", cutoff),
        ))
    levels.append((
        "national",
        "LOWER(commodity) LIKE ? AND is_live = 1 AND arrival_date >= ?",
        (f"%{comm_q}%", cutoff),
    ))

    # Also allow older than max_days if recent window is sparse
    if st_q:
        levels.append((
            "state_all_time",
            "LOWER(commodity) LIKE ? AND LOWER(state) LIKE ? AND is_live = 1",
            (f"%{comm_q}%", f"%{st_q}%"),
        ))
    levels.append((
        "national_all_time",
        "LOWER(commodity) LIKE ? AND is_live = 1",
        (f"%{comm_q}%",),
    ))

    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    best_series: List[Dict[str, Any]] = []
    best_level = "none"
    best_sources: List[str] = []

    try:
        for lvl_name, where_sql, params in levels:
            rows = conn.execute(
                f"""SELECT arrival_date, modal_price, min_price, max_price, market, source
                      FROM mandi_price_history
                     WHERE {where_sql}
                     ORDER BY arrival_date ASC""",
                params,
            ).fetchall()
            if not rows:
                continue

            by_date: Dict[str, List[Tuple[float, float, float]]] = {}
            sources_set = set()
            for r in rows:
                d_str = str(r["arrival_date"] or "")[:10]
                if not d_str:
                    continue
                md = float(r["modal_price"])
                mn = float(r["min_price"]) if r["min_price"] is not None else md
                mx = float(r["max_price"]) if r["max_price"] is not None else md
                by_date.setdefault(d_str, []).append((md, mn, mx))
                if r["source"]:
                    sources_set.add(str(r["source"]))

            if not by_date:
                continue

            series = []
            for d_str in sorted(by_date.keys()):
                pts = by_date[d_str]
                modal_med = round(float(statistics.median([p[0] for p in pts])), 2)
                min_med = round(float(statistics.median([p[1] for p in pts])), 2)
                max_med = round(float(statistics.median([p[2] for p in pts])), 2)
                series.append({
                    "date": d_str,
                    "modal_price": modal_med,
                    "min_price": min_med,
                    "max_price": max_med,
                    "sample_count": len(pts),
                })

            if len(series) > len(best_series):
                best_series = series
                best_level = lvl_name.replace("_all_time", "")
                best_sources = sorted(sources_set)

            if len(series) >= 3:
                return series, lvl_name.replace("_all_time", ""), sorted(sources_set)
    except sqlite3.OperationalError:
        return [], "none", []
    finally:
        conn.close()

    return best_series, best_level, best_sources


def _to_daily_grid(series: List[Dict[str, Any]]) -> Tuple[List[datetime.date], np.ndarray]:
    """Interpolate irregular trading-day observations onto a uniform daily grid (last <= 120 days)."""
    parsed = [
        (datetime.date.fromisoformat(p["date"]), float(p["modal_price"]))
        for p in series
    ]
    start_dt = parsed[0][0]
    end_dt = parsed[-1][0]
    span = (end_dt - start_dt).days
    if span > 120:
        cutoff = end_dt - datetime.timedelta(days=120)
        parsed = [x for x in parsed if x[0] >= cutoff] or parsed[-12:]
        start_dt = parsed[0][0]
        span = (end_dt - start_dt).days

    x_obs = np.array([(d - start_dt).days for d, _ in parsed], dtype=float)
    y_obs = np.array([v for _, v in parsed], dtype=float)
    x_grid = np.arange(0, max(1, span) + 1, dtype=float)
    y_grid = np.interp(x_grid, x_obs, y_obs) if len(x_obs) >= 2 else np.repeat(y_obs[0], len(x_grid))
    dates = [start_dt + datetime.timedelta(days=int(k)) for k in x_grid]
    return dates, y_grid


def _holt_damped_forecast(y: np.ndarray, horizon: int, alpha: float = 0.45, beta: float = 0.18, phi: float = 0.85) -> np.ndarray:
    """Damped Holt's linear trend smoothing (prevents runaway extrapolation on short series)."""
    n = len(y)
    if n == 0:
        return np.array([])
    if n == 1:
        return np.repeat(y[0], horizon)
    level = float(y[0])
    trend = float(y[1] - y[0]) * 0.5
    for i in range(1, n):
        prev_level = level
        level = alpha * float(y[i]) + (1.0 - alpha) * (level + phi * trend)
        trend = beta * (level - prev_level) + (1.0 - beta) * phi * trend
    preds = []
    phi_sum = 0.0
    for h in range(1, horizon + 1):
        phi_sum += phi ** h
        preds.append(max(0.1, level + phi_sum * trend))
    return np.array(preds, dtype=float)


def _weighted_linear_forecast(y: np.ndarray, horizon: int, half_life: float = 14.0, damp: float = 0.88) -> np.ndarray:
    """Recency-weighted linear regression with damped slope projection."""
    n = len(y)
    if n < 2:
        return np.repeat(float(y[-1]), horizon)
    x = np.arange(n, dtype=float)
    ages = (n - 1) - x
    w = np.exp(-math.log(2.0) * ages / max(3.0, half_life))
    w_sum = float(np.sum(w))
    x_bar = float(np.sum(w * x) / w_sum)
    y_bar = float(np.sum(w * y) / w_sum)
    denom = float(np.sum(w * (x - x_bar) ** 2))
    slope = float(np.sum(w * (x - x_bar) * (y - y_bar)) / denom) if denom > 1e-9 else 0.0
    # Anchor projection smoothly to recent observed level
    anchor = float(y[-1])
    preds = []
    d_sum = 0.0
    for h in range(1, horizon + 1):
        d_sum += damp ** h
        preds.append(max(0.1, anchor + d_sum * slope))
    return np.array(preds, dtype=float)


def _moving_avg_anchor(y: np.ndarray, horizon: int, window: int = 7) -> np.ndarray:
    w = min(max(2, window), len(y))
    avg = float(np.mean(y[-w:]))
    # Blend slightly toward latest price so sharp real shifts aren't ignored
    anchor = 0.65 * float(y[-1]) + 0.35 * avg
    return np.repeat(max(0.1, anchor), horizon)


def _ensemble_predict(y: np.ndarray, horizon: int) -> Tuple[np.ndarray, Dict[str, float]]:
    n = len(y)
    if n >= 10:
        weights = {"holt_damped": 0.45, "weighted_linear": 0.35, "ma_anchor": 0.20}
    elif n >= 5:
        weights = {"holt_damped": 0.35, "weighted_linear": 0.35, "ma_anchor": 0.30}
    else:
        weights = {"holt_damped": 0.25, "weighted_linear": 0.35, "ma_anchor": 0.40}

    p_holt = _holt_damped_forecast(y, horizon)
    p_wlr = _weighted_linear_forecast(y, horizon)
    p_ma = _moving_avg_anchor(y, horizon)
    combined = weights["holt_damped"] * p_holt + weights["weighted_linear"] * p_wlr + weights["ma_anchor"] * p_ma
    # Guard against extreme runaway forecasts from noisy short series
    last_val = float(y[-1])
    combined = np.clip(combined, last_val * 0.50, last_val * 1.80)
    return combined, weights


def _backtest_errors(y_obs: np.ndarray) -> Dict[str, Optional[float]]:
    """Compute honest 1-step-ahead walk-forward error metrics on observed prices."""
    n = len(y_obs)
    if n < 4:
        diffs = np.diff(y_obs) if n >= 2 else np.array([0.0])
        sigma = float(np.std(diffs)) if len(diffs) else max(1.0, float(y_obs[-1]) * 0.03)
        return {"mae": None, "rmse": None, "mape_pct": None, "sigma": max(sigma, float(y_obs[-1]) * 0.015), "backtest_points": 0}

    start_idx = max(3, n // 2)
    errs = []
    pct_errs = []
    for i in range(start_idx, n):
        hist = y_obs[:i]
        pred, _ = _ensemble_predict(hist, 1)
        actual = float(y_obs[i])
        e = actual - float(pred[0])
        errs.append(e)
        if actual > 0:
            pct_errs.append(abs(e) / actual * 100.0)

    errs_arr = np.array(errs, dtype=float)
    mae = round(float(np.mean(np.abs(errs_arr))), 2)
    rmse = round(float(np.sqrt(np.mean(errs_arr ** 2))), 2)
    mape = round(float(np.mean(pct_errs)), 2) if pct_errs else None
    sigma = max(rmse, float(y_obs[-1]) * 0.015)
    return {"mae": mae, "rmse": rmse, "mape_pct": mape, "sigma": sigma, "backtest_points": len(errs)}


def _fetch_weather_context(location_name: str) -> Dict[str, Any]:
    """Attach optional short-term weather risk context when OPENWEATHER_API_KEY is configured."""
    if not config.OPENWEATHER_API_KEY:
        return {"configured": False, "summary": None}
    try:
        from openweather_service import fetch_openweather_bundle
        q = (location_name or "Karnataka").strip()
        data = fetch_openweather_bundle(place_name=q)
        if not data or data.get("error"):
            return {"configured": True, "summary": None}
        cur = data.get("current") or {}
        desc = cur.get("condition") or cur.get("description") or cur.get("weather_label") or ""
        temp = cur.get("temperature_c") if cur.get("temperature_c") is not None else cur.get("temp_c")
        hum = cur.get("humidity")
        return {
            "configured": True,
            "location": q,
            "temp_c": temp,
            "humidity": hum,
            "condition": desc,
            "summary": f"Current weather in {q}: {desc}, {temp}°C, humidity {hum}%." if (desc and temp is not None) else None,
        }
    except Exception:
        return {"configured": True, "summary": None}


def _generate_ai_outlook(payload_summary: Dict[str, Any]) -> Dict[str, Any]:
    """
    Use configured server-side Gemini or OpenAI API key to explain the verified
    numerical forecast. Never invents or overrides price figures.
    """
    provider = None
    if config.GEMINI_API_KEY:
        provider = "gemini"
    elif config.OPENAI_API_KEY:
        provider = "openai"

    if not provider:
        return {
            "used": False,
            "provider": None,
            "summary": None,
            "note": "Add GEMINI_API_KEY or OPENAI_API_KEY in backend/.env to enable AI-written market outlook grounded in these AGMARKNET forecasts.",
        }

    prompt = (
        "You are an Indian agricultural market analyst advising Karnataka farmers.\n"
        "Strictly use ONLY the verified JSON numbers below. Do NOT invent prices, dates, or percentages.\n"
        "Respond as JSON with keys: \"summary\" (2 crisp sentences), \"drivers\" (list of 2-3 short factual strings), "
        "\"risks\" (list of 1-2 short caution strings), \"action_tip\" (1 practical sentence for the farmer).\n"
        f"DATA:\n{json.dumps(payload_summary, ensure_ascii=False)}"
    )

    try:
        if provider == "gemini":
            candidates = []
            for m in (config.GEMINI_MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3-flash-preview"):
                if m and m not in candidates:
                    candidates.append(m)
            body = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
            }
            raw = None
            last_err = None
            used_model = candidates[0]
            for model in candidates:
                used_model = model
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={config.GEMINI_API_KEY}"
                req = urllib.request.Request(
                    url,
                    data=json.dumps(body).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=12) as resp:
                        raw = json.loads(resp.read().decode("utf-8", errors="replace"))
                    break
                except urllib.error.HTTPError as he:
                    last_err = he
                    if he.code in (404, 503):
                        continue
                    raise
            if raw is None:
                raise last_err or RuntimeError("All Gemini candidate models unavailable.")
            provider = f"gemini ({used_model})"
            text = (
                raw.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
        else:
            model = config.OPENAI_MODEL or "gpt-4o-mini"
            url = "https://api.openai.com/v1/chat/completions"
            body = {
                "model": model,
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": "Respond strictly in JSON using only provided numbers."},
                    {"role": "user", "content": prompt},
                ],
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {config.OPENAI_API_KEY}",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                raw = json.loads(resp.read().decode("utf-8", errors="replace"))
            text = raw.get("choices", [{}])[0].get("message", {}).get("content", "")

        parsed = json.loads(text) if text else {}
        return {
            "used": True,
            "provider": provider,
            "summary": str(parsed.get("summary") or "").strip(),
            "drivers": [str(x) for x in (parsed.get("drivers") or [])[:4]],
            "risks": [str(x) for x in (parsed.get("risks") or [])[:3]],
            "action_tip": str(parsed.get("action_tip") or "").strip(),
            "note": f"Generated by {provider.title()} from verified AGMARKNET history.",
        }
    except Exception as exc:
        return {
            "used": False,
            "provider": provider,
            "summary": None,
            "note": f"AI outlook temporarily unavailable ({provider}: {exc}). Numerical forecast remains valid.",
        }


def predict_commodity_price(
    commodity: str,
    market: str = "",
    district: str = "",
    state: str = "Karnataka",
    horizon_days: int = 7,
    refresh_live: bool = False,
    include_ai: bool = True,
) -> Dict[str, Any]:
    """Generate a transparent, data-grounded price forecast for a commodity."""
    clean_comm = (commodity or "").strip()
    if not clean_comm:
        return {"status": "error", "error": "Commodity name is required."}

    horizon = max(1, min(30, int(horizon_days or 7)))
    sync_info = None
    if refresh_live and (config.DATA_GOV_API_KEY or config.CEDA_API_KEY):
        sync_info = fetch_live_commodity_history(clean_comm, state=state or "Karnataka", district=district, market=market, limit=500)

    series, level, sources = _load_daily_series(clean_comm, market=market, district=district, state=state)
    summary_meta = get_mandi_data_summary()

    if len(series) < 3:
        reasons = []
        if not config.DATA_GOV_API_KEY:
            reasons.append("DATA_GOV_API_KEY is not configured in backend/.env (free key: https://data.gov.in/).")
        if not config.CEDA_API_KEY:
            reasons.append("Optional CEDA_API_KEY is not configured in backend/.env for deep multi-month history (https://ceda.ashoka.edu.in/).")
        if not reasons:
            reasons.append(f"Only {len(series)} real dated record(s) found for '{clean_comm}' so far. Sync more daily snapshots or try another commodity.")
        return {
            "status": "insufficient_data",
            "commodity": clean_comm,
            "market": market or "All Markets",
            "district": district or "",
            "state": state or "Karnataka",
            "horizon_days": horizon,
            "data_points": len(series),
            "min_required": 3,
            "aggregation_level": level,
            "sources": sources,
            "history": series,
            "forecast": [],
            "message": (
                f"Cannot generate a truthful price prediction for '{clean_comm}' yet: "
                f"{len(series)} real dated observation(s) available (minimum 3 distinct days required). "
                + " ".join(reasons)
            ),
            "sync_info": sync_info,
            "providers": summary_meta.get("providers"),
        }

    # Build uniform daily grid for smooth time-series forecasting
    grid_dates, y_grid = _to_daily_grid(series)
    y_obs = np.array([float(p["modal_price"]) for p in series], dtype=float)
    preds, weights = _ensemble_predict(y_grid, horizon)
    metrics = _backtest_errors(y_obs)
    sigma = float(metrics["sigma"] or (float(y_obs[-1]) * 0.02))

    latest_pt = series[-1]
    latest_date = datetime.date.fromisoformat(latest_pt["date"])
    latest_price = float(latest_pt["modal_price"])

    forecast_pts = []
    for h in range(1, horizon + 1):
        f_date = (latest_date + datetime.timedelta(days=h)).strftime("%Y-%m-%d")
        val = round(float(preds[h - 1]), 2)
        spread_80 = round(1.28 * sigma * math.sqrt(h), 2)
        spread_95 = round(1.96 * sigma * math.sqrt(h), 2)
        forecast_pts.append({
            "date": f_date,
            "day_ahead": h,
            "predicted_price": val,
            "predicted_per_kg": round(val / 100.0, 2),
            "lower_80": round(max(0.1, val - spread_80), 2),
            "upper_80": round(val + spread_80, 2),
            "lower_95": round(max(0.1, val - spread_95), 2),
            "upper_95": round(val + spread_95, 2),
        })

    target_pt = forecast_pts[-1]
    expected_change = round(target_pt["predicted_price"] - latest_price, 2)
    expected_change_pct = round((expected_change / latest_price) * 100.0, 2) if latest_price > 0 else 0.0

    # Volatility from daily percent changes across real observed dates
    if len(y_obs) >= 2:
        pct_changes = [(y_obs[i] - y_obs[i - 1]) / y_obs[i - 1] * 100.0 for i in range(1, len(y_obs)) if y_obs[i - 1] > 0]
        volatility_pct = round(float(np.std(pct_changes)), 2) if pct_changes else 0.0
    else:
        volatility_pct = 0.0

    if expected_change_pct >= 1.5:
        trend_direction = "upward"
    elif expected_change_pct <= -1.5:
        trend_direction = "downward"
    else:
        trend_direction = "sideways"

    # Honest confidence score grounded in sample size, recency, and backtest MAPE
    n_obs = len(series)
    size_score = min(45.0, n_obs * 2.5)
    age_days = max(0, (datetime.date.today() - latest_date).days)
    recency_score = max(0.0, 25.0 - age_days * 1.5)
    mape = metrics.get("mape_pct")
    if mape is None:
        acc_score = 12.0
    else:
        acc_score = max(0.0, 30.0 - mape * 1.2)
    confidence_score = int(round(max(15.0, min(95.0, size_score + recency_score + acc_score))))
    confidence_label = "High" if confidence_score >= 70 else ("Moderate" if confidence_score >= 45 else "Low")

    best_pt = max(forecast_pts, key=lambda x: x["predicted_price"])
    if trend_direction == "upward" and expected_change_pct >= 2.5 and confidence_score >= 45:
        recommendation = "HOLD_SHORT"
        recommendation_label = f"Consider holding until ~{best_pt['date']} (projected peak ₹{best_pt['predicted_price']:,.0f}/q)"
    elif trend_direction == "downward" and expected_change_pct <= -2.5:
        recommendation = "SELL_NOW"
        recommendation_label = f"Prices trending softer ({expected_change_pct:+.1f}% over {horizon}d); selling sooner may protect margin."
    else:
        recommendation = "MONITOR"
        recommendation_label = f"Sideways / low-signal movement ({expected_change_pct:+.1f}% over {horizon}d); monitor arrivals & local bids."

    weather_ctx = _fetch_weather_context(district or market or state or "Karnataka")

    ai_outlook = {"used": False, "provider": None, "summary": None, "note": "AI outlook disabled."}
    if include_ai:
        ai_outlook = _generate_ai_outlook({
            "commodity": clean_comm,
            "aggregation_level": level,
            "location": market or district or state or "Karnataka",
            "data_points": n_obs,
            "history_range": [series[0]["date"], series[-1]["date"]],
            "latest_price_inr_per_quintal": latest_price,
            "latest_price_inr_per_kg": round(latest_price / 100.0, 2),
            "horizon_days": horizon,
            "predicted_price_inr_per_quintal": target_pt["predicted_price"],
            "predicted_range_80_pct": [target_pt["lower_80"], target_pt["upper_80"]],
            "expected_change_pct": expected_change_pct,
            "trend_direction": trend_direction,
            "volatility_pct": volatility_pct,
            "backtest_mape_pct": mape,
            "recommendation": recommendation,
            "weather": weather_ctx.get("summary"),
        })

    return {
        "status": "success",
        "commodity": clean_comm,
        "market": market or f"All ({level.title()} Median)",
        "district": district or "",
        "state": state or "Karnataka",
        "aggregation_level": level,
        "sources": sources,
        "horizon_days": horizon,
        "data_points": n_obs,
        "history_start": series[0]["date"],
        "history_end": series[-1]["date"],
        "latest_price": latest_price,
        "latest_per_kg": round(latest_price / 100.0, 2),
        "latest_date": latest_pt["date"],
        "predicted_price": target_pt["predicted_price"],
        "predicted_per_kg": target_pt["predicted_per_kg"],
        "predicted_date": target_pt["date"],
        "lower_80": target_pt["lower_80"],
        "upper_80": target_pt["upper_80"],
        "expected_change": expected_change,
        "expected_change_pct": expected_change_pct,
        "trend_direction": trend_direction,
        "volatility_pct": volatility_pct,
        "confidence_score": confidence_score,
        "confidence_label": confidence_label,
        "recommendation": recommendation,
        "recommendation_label": recommendation_label,
        "best_sell_date": best_pt["date"],
        "best_sell_price": best_pt["predicted_price"],
        "model_weights": weights,
        "accuracy_metrics": {
            "mae": metrics["mae"],
            "rmse": metrics["rmse"],
            "mape_pct": metrics["mape_pct"],
            "backtest_points": metrics["backtest_points"],
        },
        "history": series[-60:],
        "forecast": forecast_pts,
        "weather_context": weather_ctx,
        "ai_outlook": ai_outlook,
        "sync_info": sync_info,
        "providers": summary_meta.get("providers"),
    }
