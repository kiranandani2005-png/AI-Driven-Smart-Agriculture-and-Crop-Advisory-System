"""
Smart Agriculture - OpenWeather API Service
===========================================
Server-side client for OpenWeather Current Weather (2.5),
5-Day / 3-Hour Forecast (2.5), and Geocoding (1.0) APIs.

Rules:
- API key is read exclusively from backend environment/config (never exposed).
- Never fabricates or falls back to dummy/hardcoded weather data.
- Errors are returned explicitly with safe, user-friendly messages and proper HTTP status codes.
"""

from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import os
import threading
import time
import requests

import config


_CACHE_LOCK = threading.Lock()
_WEATHER_CACHE = {}
_CACHE_TTL_SEC = 300  # 5 minutes


def _get_api_key() -> str:
    return (
        config.OPENWEATHER_API_KEY
        or os.getenv("OPENWEATHER_API_KEY")
        or os.getenv("OPENWEATHERMAP_API_KEY")
        or ""
    ).strip()


def _base_url() -> str:
    return (config.OPENWEATHER_BASE_URL or "https://api.openweathermap.org").rstrip("/")


def _timeout_sec() -> float:
    val = config.OPENWEATHER_TIMEOUT_SEC or 8.0
    return max(2.0, min(20.0, float(val)))


def _error(http_status: int, code: str, message: str) -> dict:
    return {
        "status": "error",
        "error_code": code,
        "message": message,
        "error": message,
        "provider": "OpenWeather",
        "http_status": http_status,
    }


def _map_openweather_condition(ow_id, description="", icon=""):
    """Map OpenWeather condition ID and icon to UI icon/color metadata."""
    try:
        cid = int(ow_id) if ow_id is not None else 0
    except (TypeError, ValueError):
        cid = 0
    is_night = str(icon or "").endswith("n")
    text = (str(description or "").strip().capitalize()) or "Unavailable"

    if 200 <= cid < 300:
        return {"text": text, "icon": "fa-cloud-bolt", "color": "#6d28d9"}
    if 300 <= cid < 400:
        return {"text": text, "icon": "fa-cloud-rain", "color": "#38bdf8"}
    if 500 <= cid < 600:
        if cid in (502, 503, 504, 522):
            return {"text": text, "icon": "fa-cloud-showers-heavy", "color": "#1d4ed8"}
        return {"text": text, "icon": "fa-cloud-rain", "color": "#0284c7"}
    if 600 <= cid < 700:
        return {"text": text, "icon": "fa-snowflake", "color": "#38bdf8"}
    if 700 <= cid < 800:
        return {"text": text, "icon": "fa-smog", "color": "#94a3b8"}
    if cid == 800:
        return {
            "text": text,
            "icon": "fa-moon" if is_night else "fa-sun",
            "color": "#6366f1" if is_night else "#f59e0b",
        }
    if cid == 801:
        return {
            "text": text,
            "icon": "fa-cloud-moon" if is_night else "fa-cloud-sun",
            "color": "#64748b" if is_night else "#eab308",
        }
    if cid == 802:
        return {
            "text": text,
            "icon": "fa-cloud-moon" if is_night else "fa-cloud-sun",
            "color": "#0284c7",
        }
    if cid in (803, 804):
        return {"text": text, "icon": "fa-cloud", "color": "#64748b"}
    return {"text": text, "icon": "fa-cloud-sun", "color": "#64748b"}


def _ow_get(path: str, params: dict):
    """Execute a safe GET request to OpenWeather and classify errors cleanly."""
    api_key = _get_api_key()
    if not api_key:
        return None, _error(
            503,
            "missing_api_key",
            "OpenWeather service is not configured on the server yet. Please contact the administrator to configure the OpenWeather API key.",
        )

    req_params = dict(params or {})
    req_params["appid"] = api_key
    url = f"{_base_url()}{path}"

    try:
        resp = requests.get(url, params=req_params, timeout=_timeout_sec())
    except requests.exceptions.Timeout:
        return None, _error(
            504,
            "upstream_timeout",
            "OpenWeather timed out while fetching live weather data. Please retry in a moment.",
        )
    except requests.exceptions.RequestException:
        return None, _error(
            502,
            "upstream_error",
            "Unable to connect to OpenWeather right now. Please check your internet connection and retry.",
        )

    if resp.status_code == 200:
        try:
            return resp.json(), None
        except ValueError:
            return None, _error(
                502,
                "invalid_response",
                "Received an invalid response from OpenWeather. Please retry.",
            )

    if resp.status_code == 401:
        return None, _error(
            502,
            "invalid_api_key",
            "OpenWeather API authentication failed. Please verify the configured API key (new keys may take a few minutes to activate).",
        )
    if resp.status_code == 404:
        return None, _error(
            404,
            "location_not_found",
            "Location was not found by OpenWeather. Please try another city, village, or district.",
        )
    if resp.status_code == 429:
        return None, _error(
            429,
            "rate_limited",
            "OpenWeather request rate limit reached. Please wait a moment and try again.",
        )

    return None, _error(
        502,
        "upstream_error",
        f"OpenWeather returned an unexpected error (HTTP {resp.status_code}). Please try again later.",
    )


def _format_local_iso(unix_ts, tz_offset_sec, include_time=True):
    if unix_ts is None:
        return None
    tz = timezone(timedelta(seconds=int(tz_offset_sec or 0)))
    dt = datetime.fromtimestamp(float(unix_ts), tz=tz)
    return dt.strftime("%Y-%m-%dT%H:%M") if include_time else dt.strftime("%Y-%m-%d")


def _format_tz_abbrev(tz_offset_sec):
    offset = int(tz_offset_sec or 0)
    if offset == 19800:
        return "IST"
    sign = "+" if offset >= 0 else "-"
    abs_sec = abs(offset)
    hh = abs_sec // 3600
    mm = (abs_sec % 3600) // 60
    return f"UTC{sign}{hh:02d}:{mm:02d}"


def _extract_rain_mm(block: dict):
    rain_obj = block.get("rain") or {}
    if isinstance(rain_obj, dict):
        if rain_obj.get("1h") is not None:
            return round(float(rain_obj["1h"]), 2)
        if rain_obj.get("3h") is not None:
            return round(float(rain_obj["3h"]), 2)
    return 0.0


def _mps_to_kmh(val):
    if val is None:
        return None
    return round(float(val) * 3.6, 1)


def geocode_location(query: str, limit: int = 5):
    """Resolve a city/village/district name via OpenWeather Geocoding API."""
    clean = (query or "").strip()
    if len(clean) < 2:
        return None, _error(400, "missing_location", "Please enter at least 2 characters to search a location.")

    data, err = _ow_get("/geo/1.0/direct", {"q": clean, "limit": max(1, min(10, int(limit)))})
    if err:
        return None, err
    if not isinstance(data, list) or len(data) == 0:
        return [], None

    results = []
    for item in data:
        if item.get("lat") is None or item.get("lon") is None:
            continue
        parts = [p for p in (item.get("state"), item.get("country")) if p]
        results.append({
            "name": item.get("name") or clean,
            "state": item.get("state") or "",
            "country": item.get("country") or "",
            "sub": ", ".join(parts),
            "latitude": float(item["lat"]),
            "longitude": float(item["lon"]),
        })
    return results, None


def reverse_geocode(latitude: float, longitude: float):
    """Resolve coordinates to a human-readable place name via OpenWeather (best effort)."""
    data, err = _ow_get("/geo/1.0/reverse", {"lat": latitude, "lon": longitude, "limit": 1})
    if err or not isinstance(data, list) or not data:
        return None
    top = data[0]
    parts = [p for p in (top.get("state"), top.get("country")) if p]
    return {
        "name": top.get("name") or "",
        "state": top.get("state") or "",
        "country": top.get("country") or "",
        "sub": ", ".join(parts),
    }


def _normalize_bundle(cur_raw: dict, fc_raw: dict, requested_name: str = "", rev_info: dict = None):
    """Normalize OpenWeather current + 5-day/3-hour forecast responses cleanly."""
    city = fc_raw.get("city") or {}
    tz_offset = cur_raw.get("timezone")
    if tz_offset is None:
        tz_offset = city.get("timezone", 0)
    tz_offset = int(tz_offset or 0)

    coord = cur_raw.get("coord") or city.get("coord") or {}
    lat = coord.get("lat")
    lon = coord.get("lon")

    resolved_city = (rev_info or {}).get("name") or cur_raw.get("name") or city.get("name") or requested_name or ""
    resolved_state = (rev_info or {}).get("state") or ""
    resolved_country = (rev_info or {}).get("country") or (cur_raw.get("sys") or {}).get("country") or city.get("country") or ""
    sub_parts = [p for p in (resolved_state, resolved_country) if p]
    resolved_sub = ", ".join(sub_parts)

    # Current observation
    cur_main = cur_raw.get("main") or {}
    cur_wind = cur_raw.get("wind") or {}
    cur_clouds = cur_raw.get("clouds") or {}
    cur_sys = cur_raw.get("sys") or {}
    cur_weather = (cur_raw.get("weather") or [{}])[0]
    cur_meta = _map_openweather_condition(cur_weather.get("id"), cur_weather.get("description"), cur_weather.get("icon"))
    cur_rain_1h = None
    cur_rain_3h = None
    if isinstance(cur_raw.get("rain"), dict):
        if cur_raw["rain"].get("1h") is not None:
            cur_rain_1h = round(float(cur_raw["rain"]["1h"]), 2)
        if cur_raw["rain"].get("3h") is not None:
            cur_rain_3h = round(float(cur_raw["rain"]["3h"]), 2)
    cur_rain_mm = cur_rain_1h if cur_rain_1h is not None else (cur_rain_3h if cur_rain_3h is not None else 0.0)
    cur_time_iso = _format_local_iso(cur_raw.get("dt"), tz_offset, include_time=True)
    today_date_str = _format_local_iso(cur_raw.get("dt"), tz_offset, include_time=False)
    today_sunrise_iso = _format_local_iso(cur_sys.get("sunrise") or city.get("sunrise"), tz_offset, include_time=True)
    today_sunset_iso = _format_local_iso(cur_sys.get("sunset") or city.get("sunset"), tz_offset, include_time=True)

    current_data = {
        "time": cur_time_iso,
        "dt": cur_raw.get("dt"),
        "temperature_2m": round(float(cur_main["temp"]), 1) if cur_main.get("temp") is not None else None,
        "apparent_temperature": round(float(cur_main["feels_like"]), 1) if cur_main.get("feels_like") is not None else None,
        "temp_min": round(float(cur_main["temp_min"]), 1) if cur_main.get("temp_min") is not None else None,
        "temp_max": round(float(cur_main["temp_max"]), 1) if cur_main.get("temp_max") is not None else None,
        "relative_humidity_2m": int(round(cur_main["humidity"])) if cur_main.get("humidity") is not None else None,
        "pressure_msl": int(round(cur_main["pressure"])) if cur_main.get("pressure") is not None else None,
        "cloud_cover": int(round(cur_clouds["all"])) if cur_clouds.get("all") is not None else None,
        "wind_speed_10m": _mps_to_kmh(cur_wind.get("speed")),
        "wind_direction_10m": int(round(cur_wind["deg"])) if cur_wind.get("deg") is not None else None,
        "visibility_m": cur_raw.get("visibility"),
        "precipitation": cur_rain_mm,
        "rain": cur_rain_mm,
        "rain_1h": cur_rain_1h,
        "rain_3h": cur_rain_3h,
        "ow_id": cur_weather.get("id"),
        "ow_icon": cur_weather.get("icon"),
        "condition": cur_meta["text"],
        "condition_main": cur_weather.get("main") or "",
        "icon": cur_meta["icon"],
        "color": cur_meta["color"],
        "sunrise": today_sunrise_iso,
        "sunset": today_sunset_iso,
    }

    # Group real 3-hour forecast entries by local date (no fabrication)
    grouped = OrderedDict()
    slots = []
    hourly_times = []
    hourly_temp = []
    hourly_feels = []
    hourly_hum = []
    hourly_pop = []
    hourly_precip = []
    hourly_wind = []
    hourly_wind_dir = []
    hourly_clouds = []
    hourly_pressure = []
    hourly_cond = []
    hourly_icons = []
    hourly_colors = []
    hourly_ow_ids = []

    for entry in fc_raw.get("list") or []:
        dt_val = entry.get("dt")
        if dt_val is None:
            continue
        local_date = _format_local_iso(dt_val, tz_offset, include_time=False)
        local_iso = _format_local_iso(dt_val, tz_offset, include_time=True)
        local_hour = int(local_iso[11:13]) if local_iso else 0

        m = entry.get("main") or {}
        w = entry.get("wind") or {}
        cl = entry.get("clouds") or {}
        we = (entry.get("weather") or [{}])[0]
        meta = _map_openweather_condition(we.get("id"), we.get("description"), we.get("icon"))
        pop_pct = int(round(float(entry.get("pop", 0.0)) * 100))
        rain_3h = _extract_rain_mm(entry)
        wind_kmh = _mps_to_kmh(w.get("speed"))
        t_val = round(float(m["temp"]), 1) if m.get("temp") is not None else None
        t_min_val = round(float(m["temp_min"]), 1) if m.get("temp_min") is not None else t_val
        t_max_val = round(float(m["temp_max"]), 1) if m.get("temp_max") is not None else t_val
        feels_val = round(float(m["feels_like"]), 1) if m.get("feels_like") is not None else None
        hum_val = int(round(m["humidity"])) if m.get("humidity") is not None else None
        pres_val = int(round(m["pressure"])) if m.get("pressure") is not None else None
        cloud_val = int(round(cl["all"])) if cl.get("all") is not None else None
        wdir_val = int(round(w["deg"])) if w.get("deg") is not None else None

        slot = {
            "time": local_iso,
            "date": local_date,
            "hour": local_hour,
            "dt": dt_val,
            "temperature_2m": t_val,
            "temp_min": t_min_val,
            "temp_max": t_max_val,
            "apparent_temperature": feels_val,
            "relative_humidity_2m": hum_val,
            "pressure_msl": pres_val,
            "cloud_cover": cloud_val,
            "wind_speed_10m": wind_kmh,
            "wind_direction_10m": wdir_val,
            "precipitation_probability": pop_pct,
            "precipitation": rain_3h,
            "rain": rain_3h,
            "ow_id": we.get("id"),
            "ow_icon": we.get("icon"),
            "condition": meta["text"],
            "icon": meta["icon"],
            "color": meta["color"],
        }
        slots.append(slot)
        grouped.setdefault(local_date, []).append(slot)

        hourly_times.append(local_iso)
        hourly_temp.append(t_val)
        hourly_feels.append(feels_val)
        hourly_hum.append(hum_val)
        hourly_pop.append(pop_pct)
        hourly_precip.append(rain_3h)
        hourly_wind.append(wind_kmh)
        hourly_wind_dir.append(wdir_val)
        hourly_clouds.append(cloud_val)
        hourly_pressure.append(pres_val)
        hourly_cond.append(meta["text"])
        hourly_icons.append(meta["icon"])
        hourly_colors.append(meta["color"])
        hourly_ow_ids.append(we.get("id"))

    daily_times = []
    daily_tmax = []
    daily_tmin = []
    daily_rain_sum = []
    daily_pop_max = []
    daily_wind_max = []
    daily_sunrise = []
    daily_sunset = []
    daily_cond = []
    daily_icons = []
    daily_colors = []
    daily_ow_ids = []
    daily_counts = []
    days_out = []

    for d_str, d_slots in grouped.items():
        temps_hi = [s["temp_max"] for s in d_slots if s["temp_max"] is not None]
        temps_lo = [s["temp_min"] for s in d_slots if s["temp_min"] is not None]
        if d_str == today_date_str and current_data["temperature_2m"] is not None:
            temps_hi.append(current_data["temperature_2m"])
            temps_lo.append(current_data["temperature_2m"])
        winds = [s["wind_speed_10m"] for s in d_slots if s["wind_speed_10m"] is not None]
        rain_total = round(sum(s["precipitation"] for s in d_slots if s["precipitation"] is not None), 1)
        pop_peak = max((s["precipitation_probability"] for s in d_slots), default=0)

        # Pick representative slot closest to 12:00 local time
        rep = min(d_slots, key=lambda s: abs(s["hour"] - 12))
        sr = today_sunrise_iso if d_str == today_date_str else None
        ss = today_sunset_iso if d_str == today_date_str else None
        tmax = round(max(temps_hi), 1) if temps_hi else None
        tmin = round(min(temps_lo), 1) if temps_lo else None
        wmax = round(max(winds), 1) if winds else None

        daily_times.append(d_str)
        daily_tmax.append(tmax)
        daily_tmin.append(tmin)
        daily_rain_sum.append(rain_total)
        daily_pop_max.append(pop_peak)
        daily_wind_max.append(wmax)
        daily_sunrise.append(sr)
        daily_sunset.append(ss)
        daily_cond.append(rep["condition"])
        daily_icons.append(rep["icon"])
        daily_colors.append(rep["color"])
        daily_ow_ids.append(rep["ow_id"])
        daily_counts.append(len(d_slots))

        days_out.append({
            "date": d_str,
            "temp_max": tmax,
            "temp_min": tmin,
            "precipitation_sum": rain_total,
            "precipitation_probability_max": pop_peak,
            "wind_speed_max": wmax,
            "sunrise": sr,
            "sunset": ss,
            "condition": rep["condition"],
            "icon": rep["icon"],
            "color": rep["color"],
            "ow_id": rep["ow_id"],
            "interval_count": len(d_slots),
            "intervals": d_slots,
        })

    retrieved_at = datetime.now(timezone(timedelta(seconds=tz_offset))).strftime("%Y-%m-%dT%H:%M:%S")

    return {
        "status": "success",
        "source": "openweather_live",
        "provider": "OpenWeather",
        "is_offline_estimation": False,
        "retrieved_at": retrieved_at,
        "location": {
            "name": resolved_city,
            "state": resolved_state,
            "country": resolved_country,
            "sub": resolved_sub,
            "latitude": lat,
            "longitude": lon,
        },
        "data": {
            "latitude": lat,
            "longitude": lon,
            "utc_offset_seconds": tz_offset,
            "timezone_abbreviation": _format_tz_abbrev(tz_offset),
            "forecast_interval_hours": 3,
            "current": current_data,
            "days": days_out,
            "daily": {
                "time": daily_times,
                "temperature_2m_max": daily_tmax,
                "temperature_2m_min": daily_tmin,
                "precipitation_sum": daily_rain_sum,
                "precipitation_probability_max": daily_pop_max,
                "wind_speed_10m_max": daily_wind_max,
                "sunrise": daily_sunrise,
                "sunset": daily_sunset,
                "condition": daily_cond,
                "icon": daily_icons,
                "color": daily_colors,
                "ow_id": daily_ow_ids,
                "interval_count": daily_counts,
            },
            "hourly": {
                "time": hourly_times,
                "temperature_2m": hourly_temp,
                "apparent_temperature": hourly_feels,
                "relative_humidity_2m": hourly_hum,
                "precipitation_probability": hourly_pop,
                "precipitation": hourly_precip,
                "rain": hourly_precip,
                "wind_speed_10m": hourly_wind,
                "wind_direction_10m": hourly_wind_dir,
                "cloud_cover": hourly_clouds,
                "pressure_msl": hourly_pressure,
                "condition": hourly_cond,
                "icon": hourly_icons,
                "color": hourly_colors,
                "ow_id": hourly_ow_ids,
            },
        },
    }


def fetch_openweather_bundle(latitude=None, longitude=None, place_name="", force_refresh=False):
    """
    Fetch real-time current weather + 5-day/3-hour forecast from OpenWeather.
    Accepts either valid (latitude, longitude) or a non-empty place_name.
    Never returns dummy/hardcoded weather data.
    """
    if not _get_api_key():
        return _error(
            503,
            "missing_api_key",
            "OpenWeather service is not configured on the server yet. Please contact the administrator to configure the OpenWeather API key.",
        )

    clean_name = (place_name or "").strip()
    lat_val = None
    lon_val = None
    rev_info = None

    if latitude is not None and str(latitude).strip() != "" and longitude is not None and str(longitude).strip() != "":
        try:
            lat_val = float(latitude)
            lon_val = float(longitude)
        except (TypeError, ValueError):
            return _error(400, "invalid_location", "Latitude and longitude must be valid numbers.")
        if not (-90.0 <= lat_val <= 90.0 and -180.0 <= lon_val <= 180.0):
            return _error(400, "invalid_location", "Latitude must be between -90 and 90, and longitude between -180 and 180.")
    elif clean_name:
        matches, geo_err = geocode_location(clean_name, limit=1)
        if geo_err:
            return geo_err
        if not matches:
            return _error(
                404,
                "location_not_found",
                f'Could not find weather location "{clean_name}". Try a nearby city, town, or district.',
            )
        lat_val = matches[0]["latitude"]
        lon_val = matches[0]["longitude"]
        rev_info = matches[0]
    else:
        return _error(
            400,
            "missing_location",
            "Please select a location or enable location access to view live weather.",
        )

    cache_key = (round(lat_val, 3), round(lon_val, 3))
    now_mono = time.monotonic()
    if not force_refresh:
        with _CACHE_LOCK:
            cached = _WEATHER_CACHE.get(cache_key)
            if cached and (now_mono - cached[0]) < _CACHE_TTL_SEC:
                return cached[1]

    cur_raw, cur_err = _ow_get(
        "/data/2.5/weather",
        {"lat": lat_val, "lon": lon_val, "units": "metric"},
    )
    if cur_err:
        return cur_err

    fc_raw, fc_err = _ow_get(
        "/data/2.5/forecast",
        {"lat": lat_val, "lon": lon_val, "units": "metric"},
    )
    if fc_err:
        return fc_err

    if rev_info is None and (not clean_name or clean_name.lower() == "current location"):
        rev_info = reverse_geocode(lat_val, lon_val)

    bundle = _normalize_bundle(cur_raw, fc_raw, requested_name=clean_name, rev_info=rev_info)
    with _CACHE_LOCK:
        _WEATHER_CACHE[cache_key] = (now_mono, bundle)
        # Keep cache bounded
        if len(_WEATHER_CACHE) > 200:
            oldest_key = min(_WEATHER_CACHE, key=lambda k: _WEATHER_CACHE[k][0])
            _WEATHER_CACHE.pop(oldest_key, None)
    return bundle
