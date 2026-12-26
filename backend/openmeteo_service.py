"""
Smart Agriculture - Live Open-Meteo Weather Service
=================================================
Fetches real-time weather, 7-day daily forecasts, and full hourly forecasts
directly from Open-Meteo (free, no API key required).

Rules:
- Strictly real-time upstream data only (zero dummy/hardcoded fallback weather).
- Explicit error classification and safe user-facing messages on network/API errors.
- Bounded in-memory 5-minute TTL cache (bypassed via force_refresh=True).
"""

from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import threading
import time
import requests


OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"
_TIMEOUT_SEC = 8.0
_CACHE_TTL_SEC = 300  # 5 minutes

_CACHE_LOCK = threading.Lock()
_WEATHER_CACHE = {}

_WMO_MAP = {
    0: ("Clear sky", "fa-sun", "#f59e0b"),
    1: ("Mainly clear", "fa-cloud-sun", "#eab308"),
    2: ("Partly cloudy", "fa-cloud-sun", "#0284c7"),
    3: ("Overcast", "fa-cloud", "#64748b"),
    45: ("Fog", "fa-smog", "#94a3b8"),
    48: ("Depositing rime fog", "fa-smog", "#94a3b8"),
    51: ("Light drizzle", "fa-cloud-rain", "#38bdf8"),
    53: ("Moderate drizzle", "fa-cloud-rain", "#0284c7"),
    55: ("Dense drizzle", "fa-cloud-rain", "#0369a1"),
    56: ("Freezing drizzle", "fa-cloud-rain", "#38bdf8"),
    57: ("Dense freezing drizzle", "fa-cloud-rain", "#0369a1"),
    61: ("Slight rain", "fa-cloud-rain", "#0284c7"),
    63: ("Moderate rain", "fa-cloud-showers-heavy", "#0284c7"),
    65: ("Heavy rain", "fa-cloud-showers-heavy", "#1d4ed8"),
    66: ("Freezing rain", "fa-cloud-rain", "#0284c7"),
    67: ("Heavy freezing rain", "fa-cloud-showers-heavy", "#1d4ed8"),
    71: ("Slight snow", "fa-snowflake", "#38bdf8"),
    73: ("Moderate snow", "fa-snowflake", "#0284c7"),
    75: ("Heavy snow", "fa-snowflake", "#1d4ed8"),
    77: ("Snow grains", "fa-snowflake", "#64748b"),
    80: ("Slight rain showers", "fa-cloud-rain", "#0284c7"),
    81: ("Moderate rain showers", "fa-cloud-rain", "#0369a1"),
    82: ("Violent rain showers", "fa-cloud-showers-heavy", "#1e3a8a"),
    85: ("Slight snow showers", "fa-snowflake", "#38bdf8"),
    86: ("Heavy snow showers", "fa-snowflake", "#1d4ed8"),
    95: ("Thunderstorm", "fa-bolt-lightning", "#7c3aed"),
    96: ("Thunderstorm with slight hail", "fa-cloud-bolt", "#6d28d9"),
    99: ("Thunderstorm with heavy hail", "fa-cloud-bolt", "#5b21b6"),
}


def _error(http_status: int, code: str, message: str) -> dict:
    return {
        "status": "error",
        "error_code": code,
        "message": message,
        "error": message,
        "provider": "Open-Meteo",
        "http_status": http_status,
    }


def _map_wmo(code, is_day=1):
    try:
        cid = int(code) if code is not None else -1
    except (TypeError, ValueError):
        cid = -1
    text, icon, color = _WMO_MAP.get(cid, ("Unavailable", "fa-cloud-sun", "#64748b"))
    if is_day == 0:
        if cid == 0:
            icon, color = "fa-moon", "#6366f1"
        elif cid in (1, 2):
            icon = "fa-cloud-moon"
    return {"text": text, "icon": icon, "color": color}


def _round_num(val, digits=1):
    if val is None:
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if digits == 0:
        return int(round(f))
    return round(f, digits)


def _http_get_json(url: str, params: dict, headers: dict = None):
    try:
        resp = requests.get(url, params=params, headers=headers, timeout=_TIMEOUT_SEC)
    except requests.exceptions.Timeout:
        return None, _error(
            504,
            "upstream_timeout",
            "Open-Meteo timed out while fetching live weather data. Please retry in a moment.",
        )
    except requests.exceptions.RequestException:
        return None, _error(
            502,
            "upstream_error",
            "Unable to connect to Open-Meteo right now. Please check your internet connection and retry.",
        )

    if resp.status_code == 200:
        try:
            return resp.json(), None
        except ValueError:
            return None, _error(
                502,
                "invalid_response",
                "Received an invalid response from Open-Meteo. Please retry.",
            )
    if resp.status_code == 429:
        return None, _error(
            429,
            "rate_limited",
            "Open-Meteo request rate limit reached. Please wait a moment and try again.",
        )
    if resp.status_code == 400:
        return None, _error(
            400,
            "invalid_location",
            "Open-Meteo rejected the requested coordinates. Please select a valid location.",
        )
    return None, _error(
        502,
        "upstream_error",
        f"Open-Meteo returned an unexpected error (HTTP {resp.status_code}). Please try again later.",
    )


_WEATHER_PLACE_ALIASES = {
    "bagalkote": ["Bagalkot"],
    "bagalakote": ["Bagalkot"],
    "bagalakot": ["Bagalkot"],
    "bagalkot": ["Bagalkote"],
    "belagavi": ["Belgaum"],
    "belgaum": ["Belagavi"],
    "mysuru": ["Mysore"],
    "mysore": ["Mysuru"],
    "vijayapura": ["Bijapur"],
    "bijapur": ["Vijayapura"],
    "ballari": ["Bellary"],
    "bellary": ["Ballari"],
    "kalaburagi": ["Gulbarga"],
    "gulbarga": ["Kalaburagi"],
    "shivamogga": ["Shimoga"],
    "shimoga": ["Shivamogga"],
    "tumakuru": ["Tumkur"],
    "tumkur": ["Tumakuru"],
    "hubballi": ["Hubli"],
    "hubli": ["Hubballi"],
    "bengaluru": ["Bangalore"],
    "bangalore": ["Bengaluru"],
    "mangaluru": ["Mangalore"],
    "mangalore": ["Mangaluru"],
}


def geocode_location(query: str, limit: int = 5):
    """Resolve a city/village/district name via Open-Meteo Geocoding API
    with automatic Karnataka spelling alias normalization & local DB fallback."""
    clean = (query or "").strip()
    if len(clean) < 2:
        return None, _error(400, "missing_location", "Please enter at least 2 characters to search a location.")

    primary = clean.split(",")[0].strip() or clean
    candidates = [clean]
    if primary.lower() != clean.lower():
        candidates.append(primary)
    for alias in _WEATHER_PLACE_ALIASES.get(primary.lower(), []):
        if alias not in candidates:
            candidates.append(alias)
    for k, vals in _WEATHER_PLACE_ALIASES.items():
        if k in clean.lower():
            for v in vals:
                if v not in candidates:
                    candidates.append(v)

    last_err = None
    raw_results = []
    for cand in candidates:
        data, err = _http_get_json(
            OPEN_METEO_GEOCODE_URL,
            {"name": cand, "count": max(1, min(10, int(limit))), "language": "en", "format": "json"},
        )
        if err:
            last_err = err
            continue
        raw_results = (data or {}).get("results") or []
        if raw_results:
            break

    # Fallback to local Karnataka places DB for exact lat/lon if geocoder had no match
    if not raw_results:
        try:
            from karnataka_places import search_karnataka_places
            kp = search_karnataka_places(primary, limit=limit)
            if kp:
                return [{
                    "name": p.get("name") or clean,
                    "state": p.get("state") or "Karnataka",
                    "country": "India",
                    "sub": p.get("location_detail") or "Karnataka, India",
                    "latitude": float(p["latitude"]),
                    "longitude": float(p["longitude"]),
                } for p in kp if p.get("latitude") is not None and p.get("longitude") is not None], None
        except Exception:
            pass
        if last_err:
            return None, last_err

    results = []
    for item in raw_results:
        if item.get("latitude") is None or item.get("longitude") is None:
            continue
        parts = [p for p in (item.get("admin2"), item.get("admin1"), item.get("country")) if p]
        results.append({
            "name": item.get("name") or clean,
            "state": item.get("admin1") or "",
            "country": item.get("country") or "",
            "sub": ", ".join(parts),
            "latitude": float(item["latitude"]),
            "longitude": float(item["longitude"]),
        })
    return results, None


def reverse_geocode(latitude: float, longitude: float):
    """Best-effort reverse geocoding for GPS coordinates via OpenStreetMap Nominatim."""
    try:
        resp = requests.get(
            NOMINATIM_REVERSE_URL,
            params={"lat": latitude, "lon": longitude, "format": "json", "zoom": 12},
            headers={"User-Agent": "SmartAgriAdvisory/1.0"},
            timeout=4.0,
        )
        if resp.status_code != 200:
            return None
        addr = (resp.json() or {}).get("address") or {}
        name = (
            addr.get("village")
            or addr.get("town")
            or addr.get("city")
            or addr.get("suburb")
            or addr.get("county")
            or ""
        )
        state = addr.get("state") or ""
        country = addr.get("country") or ""
        parts = [p for p in (addr.get("state_district") or addr.get("county"), state, country) if p and p != name]
        return {"name": name, "state": state, "country": country, "sub": ", ".join(parts)}
    except Exception:
        return None


def _normalize_bundle(raw: dict, requested_name: str = "", rev_info: dict = None):
    cur_raw = raw.get("current") or {}
    daily_raw = raw.get("daily") or {}
    hourly_raw = raw.get("hourly") or {}

    lat = raw.get("latitude")
    lon = raw.get("longitude")
    tz_offset = int(raw.get("utc_offset_seconds") or 0)
    tz_abbr = raw.get("timezone_abbreviation") or ""
    if tz_abbr in ("GMT+5:30", "IST") or tz_offset == 19800:
        tz_abbr = "IST"

    resolved_name = (rev_info or {}).get("name") or requested_name or (f"{lat:.3f}, {lon:.3f}" if lat is not None and lon is not None else "")
    resolved_state = (rev_info or {}).get("state") or ""
    resolved_country = (rev_info or {}).get("country") or ""
    resolved_sub = (rev_info or {}).get("sub") or ", ".join(p for p in (resolved_state, resolved_country) if p)

    daily_times = daily_raw.get("time") or []
    daily_sr = daily_raw.get("sunrise") or []
    daily_ss = daily_raw.get("sunset") or []
    daily_codes = daily_raw.get("weather_code") or []
    daily_tmax = daily_raw.get("temperature_2m_max") or []
    daily_tmin = daily_raw.get("temperature_2m_min") or []
    daily_psum = daily_raw.get("precipitation_sum") or []
    daily_pprob = daily_raw.get("precipitation_probability_max") or []
    daily_wmax = daily_raw.get("wind_speed_10m_max") or []

    cur_meta = _map_wmo(cur_raw.get("weather_code"), cur_raw.get("is_day", 1))
    cur_precip = _round_num(cur_raw.get("precipitation"), 2)
    cur_rain = _round_num(cur_raw.get("rain"), 2)
    rain_display = cur_rain if (cur_rain is not None and cur_rain > 0) else (cur_precip if cur_precip is not None else 0.0)

    current_data = {
        "time": cur_raw.get("time"),
        "temperature_2m": _round_num(cur_raw.get("temperature_2m"), 1),
        "apparent_temperature": _round_num(cur_raw.get("apparent_temperature"), 1),
        "relative_humidity_2m": _round_num(cur_raw.get("relative_humidity_2m"), 0),
        "pressure_msl": _round_num(cur_raw.get("pressure_msl"), 0),
        "cloud_cover": _round_num(cur_raw.get("cloud_cover"), 0),
        "wind_speed_10m": _round_num(cur_raw.get("wind_speed_10m"), 1),
        "wind_direction_10m": _round_num(cur_raw.get("wind_direction_10m"), 0),
        "precipitation": rain_display,
        "rain": rain_display,
        "weather_code": cur_raw.get("weather_code"),
        "condition": cur_meta["text"],
        "icon": cur_meta["icon"],
        "color": cur_meta["color"],
        "sunrise": daily_sr[0] if daily_sr else None,
        "sunset": daily_ss[0] if daily_ss else None,
    }

    h_times = hourly_raw.get("time") or []
    h_temps = hourly_raw.get("temperature_2m") or []
    h_feels = hourly_raw.get("apparent_temperature") or []
    h_hum = hourly_raw.get("relative_humidity_2m") or []
    h_pop = hourly_raw.get("precipitation_probability") or []
    h_precip = hourly_raw.get("precipitation") or []
    h_rain = hourly_raw.get("rain") or []
    h_codes = hourly_raw.get("weather_code") or []
    h_is_day = hourly_raw.get("is_day") or []
    h_pres = hourly_raw.get("pressure_msl") or []
    h_clouds = hourly_raw.get("cloud_cover") or []
    h_wind = hourly_raw.get("wind_speed_10m") or []
    h_wdir = hourly_raw.get("wind_direction_10m") or []

    grouped = OrderedDict()
    hourly_cond = []
    hourly_icons = []
    hourly_colors = []

    for i, t_str in enumerate(h_times):
        d_str = t_str[:10]
        try:
            hr = int(t_str[11:13])
        except (TypeError, ValueError):
            hr = 0
        code_i = h_codes[i] if i < len(h_codes) else None
        is_day_i = h_is_day[i] if i < len(h_is_day) else (1 if 6 <= hr < 18 else 0)
        meta = _map_wmo(code_i, is_day_i)
        hourly_cond.append(meta["text"])
        hourly_icons.append(meta["icon"])
        hourly_colors.append(meta["color"])

        rain_val = _round_num(h_precip[i], 2) if i < len(h_precip) else (_round_num(h_rain[i], 2) if i < len(h_rain) else None)
        slot = {
            "time": t_str,
            "date": d_str,
            "hour": hr,
            "temperature_2m": _round_num(h_temps[i], 1) if i < len(h_temps) else None,
            "apparent_temperature": _round_num(h_feels[i], 1) if i < len(h_feels) else None,
            "relative_humidity_2m": _round_num(h_hum[i], 0) if i < len(h_hum) else None,
            "pressure_msl": _round_num(h_pres[i], 0) if i < len(h_pres) else None,
            "cloud_cover": _round_num(h_clouds[i], 0) if i < len(h_clouds) else None,
            "wind_speed_10m": _round_num(h_wind[i], 1) if i < len(h_wind) else None,
            "wind_direction_10m": _round_num(h_wdir[i], 0) if i < len(h_wdir) else None,
            "precipitation_probability": _round_num(h_pop[i], 0) if i < len(h_pop) else None,
            "precipitation": rain_val,
            "rain": rain_val,
            "weather_code": code_i,
            "condition": meta["text"],
            "icon": meta["icon"],
            "color": meta["color"],
        }
        grouped.setdefault(d_str, []).append(slot)

    daily_cond = []
    daily_icons = []
    daily_colors = []
    daily_counts = []
    days_out = []

    for idx, d_str in enumerate(daily_times):
        d_slots = grouped.get(d_str, [])
        d_code = daily_codes[idx] if idx < len(daily_codes) else None
        d_meta = _map_wmo(d_code, 1)
        daily_cond.append(d_meta["text"])
        daily_icons.append(d_meta["icon"])
        daily_colors.append(d_meta["color"])
        daily_counts.append(len(d_slots))

        days_out.append({
            "date": d_str,
            "temp_max": _round_num(daily_tmax[idx], 1) if idx < len(daily_tmax) else None,
            "temp_min": _round_num(daily_tmin[idx], 1) if idx < len(daily_tmin) else None,
            "precipitation_sum": _round_num(daily_psum[idx], 1) if idx < len(daily_psum) else None,
            "precipitation_probability_max": _round_num(daily_pprob[idx], 0) if idx < len(daily_pprob) else None,
            "wind_speed_max": _round_num(daily_wmax[idx], 1) if idx < len(daily_wmax) else None,
            "sunrise": daily_sr[idx] if idx < len(daily_sr) else None,
            "sunset": daily_ss[idx] if idx < len(daily_ss) else None,
            "weather_code": d_code,
            "condition": d_meta["text"],
            "icon": d_meta["icon"],
            "color": d_meta["color"],
            "interval_count": len(d_slots),
            "intervals": d_slots,
        })

    retrieved_at = datetime.now(timezone(timedelta(seconds=tz_offset))).strftime("%Y-%m-%dT%H:%M:%S")

    return {
        "status": "success",
        "source": "open_meteo_live",
        "provider": "Open-Meteo",
        "is_offline_estimation": False,
        "retrieved_at": retrieved_at,
        "location": {
            "name": resolved_name,
            "state": resolved_state,
            "country": resolved_country,
            "sub": resolved_sub,
            "latitude": lat,
            "longitude": lon,
        },
        "data": {
            "latitude": lat,
            "longitude": lon,
            "timezone": raw.get("timezone"),
            "utc_offset_seconds": tz_offset,
            "timezone_abbreviation": tz_abbr,
            "forecast_interval_hours": 1,
            "current": current_data,
            "days": days_out,
            "daily": {
                "time": daily_times,
                "weather_code": daily_codes,
                "temperature_2m_max": daily_tmax,
                "temperature_2m_min": daily_tmin,
                "precipitation_sum": daily_psum,
                "precipitation_probability_max": daily_pprob,
                "wind_speed_10m_max": daily_wmax,
                "sunrise": daily_sr,
                "sunset": daily_ss,
                "condition": daily_cond,
                "icon": daily_icons,
                "color": daily_colors,
                "interval_count": daily_counts,
            },
            "hourly": {
                "time": h_times,
                "temperature_2m": h_temps,
                "apparent_temperature": h_feels,
                "relative_humidity_2m": h_hum,
                "precipitation_probability": h_pop,
                "precipitation": h_precip,
                "rain": h_rain,
                "weather_code": h_codes,
                "wind_speed_10m": h_wind,
                "wind_direction_10m": h_wdir,
                "cloud_cover": h_clouds,
                "pressure_msl": h_pres,
                "condition": hourly_cond,
                "icon": hourly_icons,
                "color": hourly_colors,
            },
        },
    }


def fetch_openmeteo_bundle(latitude=None, longitude=None, place_name="", force_refresh=False):
    """Fetch real-time weather + 7-day hourly & daily forecast from Open-Meteo."""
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

    raw, err = _http_get_json(
        OPEN_METEO_FORECAST_URL,
        {
            "latitude": lat_val,
            "longitude": lon_val,
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m",
            "hourly": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation_probability,precipitation,rain,weather_code,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m",
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
            "wind_speed_unit": "kmh",
            "timezone": "auto",
            "forecast_days": 7,
        },
    )
    if err:
        return err

    if not isinstance(raw, dict) or "current" not in raw or "daily" not in raw or "hourly" not in raw:
        return _error(502, "invalid_response", "Open-Meteo returned an incomplete weather payload. Please retry.")

    if rev_info is None and (not clean_name or clean_name.lower() == "current location"):
        rev_info = reverse_geocode(lat_val, lon_val)

    bundle = _normalize_bundle(raw, requested_name=clean_name, rev_info=rev_info)
    with _CACHE_LOCK:
        _WEATHER_CACHE[cache_key] = (now_mono, bundle)
        if len(_WEATHER_CACHE) > 200:
            oldest_key = min(_WEATHER_CACHE, key=lambda k: _WEATHER_CACHE[k][0])
            _WEATHER_CACHE.pop(oldest_key, None)
    return bundle
