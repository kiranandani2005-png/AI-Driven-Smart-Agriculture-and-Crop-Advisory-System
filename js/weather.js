/* ============================================================
   SMART AGRICULTURE - REAL-TIME OPEN-METEO WEATHER & ADVISORY ENGINE
   ------------------------------------------------------------
   - Fetches live weather & 7-day hourly/daily forecasts directly
     from Open-Meteo via the backend (/api/weather/forecast & /api/weather/geocode)
   - No API key required; zero dummy, mock, or hardcoded weather data
   - Supports Farmer GPS current location, search, and quick locations
   - Auto-refreshes every 5 minutes while viewing the Weather section
   - Shared module between Farmer, Officer, and Admin dashboards
   ============================================================ */

const WX_AUTO_REFRESH_MS = 5 * 60 * 1000; // 5 minutes

const WX_STATE = {
  loc: null, // { name, sub, lat, lon, fromGps }
  selectedDayIndex: 0,
  activeChart: "temp", // 'temp' | 'rain' | 'wind'
  data: null,
  meta: null,
  error: null,
  isFetching: false,
  lastFetchedAt: 0,
  reqSeq: 0,
  lastDayHours: null,
  refreshTimer: null,
  listenersBound: false
};

const WX_QUICK_LOCS = [
  { key: "handigund", label: "Handigund (Raybag)", name: "Handigund", sub: "Raybag, Belagavi, Karnataka", lat: 16.5186, lon: 74.7788 },
  { key: "bengaluru", label: "Durgadevinagar (Bengaluru)", name: "Durgadevinagar", sub: "Bengaluru Urban, Karnataka", lat: 13.0358, lon: 77.5970 },
  { key: "mandya", label: "Mandya", name: "Mandya", sub: "Mandya District, Karnataka", lat: 12.5223, lon: 76.8975 },
  { key: "mysuru", label: "Mysuru", name: "Mysuru", sub: "Mysuru District, Karnataka", lat: 12.2958, lon: 76.6394 },
  { key: "vijayapura", label: "Vijayapura (Northern Dry)", name: "Vijayapura", sub: "Vijayapura District, Karnataka", lat: 16.8302, lon: 75.7100 },
  { key: "shivamogga", label: "Shivamogga (Malnad)", name: "Shivamogga", sub: "Shivamogga District, Karnataka", lat: 13.9299, lon: 75.5681 },
  { key: "mangaluru", label: "Mangaluru (Coastal)", name: "Mangaluru", sub: "Dakshina Kannada, Karnataka", lat: 12.9141, lon: 74.8560 }
];

/* ---------- Value & Formatting Helpers ---------- */
function wxIsNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function wxRound1(v) {
  return wxIsNum(v) ? Math.round(v * 10) / 10 : null;
}

function wxFmtNum(v, suffix, digits) {
  if (!wxIsNum(v)) return "—";
  const rounded = digits === 0 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${rounded}${suffix || ""}`;
}

function wxGetConditionObj(item) {
  if (item && typeof item === "object") {
    return {
      text: item.condition || "Unavailable",
      icon: item.icon || "fa-cloud-sun",
      color: item.color || "#64748b"
    };
  }
  return { text: "Unavailable", icon: "fa-cloud-sun", color: "#64748b" };
}

function wxDegToCompass(deg) {
  if (!wxIsNum(deg)) return "—";
  const val = Math.floor((deg / 22.5) + 0.5);
  const arr = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const dir = arr[(val % 16 + 16) % 16];
  return `${dir} (${Math.round(deg)}°)`;
}

function wxFmtHour(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "—";
  const parts = isoStr.split("T");
  if (parts.length < 2) return isoStr;
  const hhmm = parts[1].split(":");
  let h = parseInt(hhmm[0], 10);
  const m = (hhmm[1] || "00").slice(0, 2);
  if (Number.isNaN(h)) return isoStr;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  h = h ? h : 12;
  return m === "00" ? `${h}:00 ${ampm}` : `${h}:${m} ${ampm}`;
}

function wxFmtTime24(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "—";
  const parts = isoStr.split("T");
  if (parts.length < 2) return "—";
  return parts[1].slice(0, 5);
}

function wxFmtDayShort(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
}

function wxFmtDayFull(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
}

function wxHideForecastPanels() {
  ["wx7DayCardWrap", "wxActiveBanner", "wxVisualizerCard", "wxAgriCard", "wxPeriodsGrid", "wxHourlyCard"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });
}

function wxExtractDefaultProfileLocation() {
  try {
    if (typeof ME === "object" && ME && ME.location && ME.location !== "-") {
      const raw = String(ME.location).trim();
      const firstPart = raw.split(/\s*(?:\u2014|\u2013|\u2192|,|\|)\s*/).map((p) => p.trim()).filter(Boolean)[0];
      if (firstPart && firstPart.length >= 2) {
        return {
          name: firstPart,
          sub: raw.replace(/\s*\u2192\s*/g, ", ").replace(/\s*\u2014\s*/g, " · "),
          lat: null,
          lon: null,
          fromGps: false
        };
      }
    }
  } catch (_) {}
  return null;
}

function wxIsWeatherPageVisible() {
  const hash = (window.location.hash || "#home").replace(/^#/, "").split("?")[0];
  return hash === "weather" && Boolean(document.getElementById("wxLiveRowWrap"));
}

function wxStartAutoRefresh() {
  wxStopAutoRefresh();
  WX_STATE.refreshTimer = setInterval(() => {
    if (document.visibilityState === "visible" && wxIsWeatherPageVisible() && WX_STATE.loc && !WX_STATE.isFetching) {
      wxFetchData(true);
    }
  }, WX_AUTO_REFRESH_MS);

  if (!WX_STATE.listenersBound) {
    WX_STATE.listenersBound = true;
    window.addEventListener("hashchange", () => {
      if (!wxIsWeatherPageVisible()) {
        wxStopAutoRefresh();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (
        document.visibilityState === "visible" &&
        wxIsWeatherPageVisible() &&
        WX_STATE.loc &&
        !WX_STATE.isFetching &&
        (Date.now() - WX_STATE.lastFetchedAt >= WX_AUTO_REFRESH_MS)
      ) {
        wxFetchData(true);
      }
    });
  }
}

function wxStopAutoRefresh() {
  if (WX_STATE.refreshTimer) {
    clearInterval(WX_STATE.refreshTimer);
    WX_STATE.refreshTimer = null;
  }
}

/* ============================================================
   WEATHER PAGE SKELETON (Farmer-Friendly Color-Coded Layout)
   All element IDs & /api/weather/* backend connections preserved.
   ============================================================ */
function weatherPage(f) {
  const loc = WX_STATE.loc;
  const locTitle = loc ? loc.name : "Choose Your Place";
  const locSub = loc ? (loc.sub || "Live weather") : "Search your village or tap GPS";
  const locCoords = (loc && wxIsNum(loc.lat) && wxIsNum(loc.lon))
    ? `${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)}`
    : "";

  return `
    <div class="wx-wrap wx-v2-root" id="weatherMainWrap">
      
      <!-- Top Hero Banner (Sky Blue -> Deep Teal) -->
      <div class="wx-hero-card wx-v2-hero">
        <div class="wx-hero-top-row">
          <div>
            <span class="wx-hero-badge wx-v2-badge">
              <i class="fa-solid fa-cloud-sun"></i> Live Farm Weather
            </span>
            <h1 class="wx-hero-title">
              <i class="fa-solid fa-location-dot" style="color:#86efac"></i> Weather
            </h1>
            <p class="wx-hero-desc">
              See today's heat, rain, wind, and simple farming tips for your village.
            </p>
          </div>
          <div class="wx-loc-box wx-v2-loc-box" id="wxLocBox">
            <div class="loc-title" id="wxHeroLocName">${esc(locTitle)}</div>
            <div class="loc-sub" id="wxHeroLocSub">${esc(locSub)}</div>
            <div class="loc-coords" id="wxHeroLocCoords" style="display:none">${esc(locCoords)}</div>
          </div>
        </div>

      <!-- Officer Weather Alerts Banner (Live Synced from Officer Weather Desk) -->
      <div id="wxOfficerAlertsSlot" style="display:none;margin:16px 0;"></div>

      <!-- Search Bar & Controls -->
        <div class="wx-search-row">
          <div class="wx-search-wrap" id="wxSearchWrap">
            <i class="fa-solid fa-magnifying-glass search-ic"></i>
            <input type="text" id="wxSearchInput" class="wx-search-input" 
                   placeholder="Search your village, taluk or city (e.g. Gokak, Belagavi)…" 
                   value="${esc(loc ? loc.name : "")}"
                   autocomplete="off"
                   oninput="wxOnSearchInput(this.value)"
                   onfocus="wxOnSearchInput(this.value)"
                   onkeydown="wxOnSearchKeydown(event)">
            <button type="button" class="wx-search-clear" id="wxSearchClear" onclick="wxClearSearch()">
              <i class="fa-solid fa-xmark"></i>
            </button>
            <div id="wxSearchDropdown" class="wx-search-dropdown" style="display:none;"></div>
          </div>
          <button type="button" class="wx-btn-search" onclick="wxSearchLocation()">
            <i class="fa-solid fa-magnifying-glass"></i> Search
          </button>
          <button type="button" class="wx-btn-gps" onclick="wxCurrentLocation()">
            <i class="fa-solid fa-location-crosshairs"></i> Use GPS
          </button>
        </div>

        <!-- Quick Locations Bar -->
        <div class="wx-quick-row">
          <span class="wx-quick-label">POPULAR PLACES:</span>
          ${WX_QUICK_LOCS.map(q => `
            <button type="button" class="wx-chip ${loc && loc.name.toLowerCase().includes(q.name.toLowerCase()) ? 'active' : ''}" onclick="wxSelectLocation('${q.key}')">
              <i class="fa-solid fa-location-dot"></i> ${esc(q.label)}
            </button>
          `).join("")}
        </div>

        <!-- Compact Single Status Strip -->
        <div class="wx-google-bar wx-v2-status" id="wxGoogleBar">
          <div class="wx-google-left">
            <span class="wx-google-pill" id="wxProviderPill"><i class="fa-solid fa-cloud-sun"></i> Live</span>
            <span class="wx-google-text" id="wxProviderStatus">Weather for <b><span id="wxGoogleLocName">${esc(locTitle)}</span></b> · Updates every 5 min</span>
          </div>
          <div class="wx-google-right">
            <button type="button" class="wx-google-btn" onclick="wxFetchData(true)" style="border:none;cursor:pointer;">
              <i class="fa-solid fa-arrows-rotate"></i> Refresh
            </button>
          </div>
        </div>
      </div>

      <!-- 1. Right Now Weather Metrics (Sky Blue) -->
      <div id="wxLiveRowWrap">
        <div class="wx-v2-loading">
          <i class="fa-solid fa-spinner fa-spin"></i>
          <p>Loading today's weather…</p>
        </div>
      </div>

      <!-- 2. Next 7 Days (Emerald Green) -->
      <div class="wx-7day-card wx-v2-sec-green" id="wx7DayCardWrap" style="display:none;">
        <div class="wx-sec-header">
          <div>
            <h3 class="wx-sec-title" id="wxForecastHeading">
              <i class="fa-regular fa-calendar-days" style="color:#15803d;"></i> Next 7 Days
            </h3>
            <p class="wx-sec-subtitle">
              Tap any day to see its farming tips and hourly weather.
            </p>
          </div>
          <span class="wx-expand-pill wx-v2-pill-green">
            <i class="fa-solid fa-hand-pointer"></i> Tap Any Day
          </span>
        </div>
        <div class="wx-days-grid" id="wxDaysGrid"></div>
      </div>

      <!-- 3. Active Day Summary Banner (Teal -> Indigo) -->
      <div class="wx-active-banner wx-v2-active-banner" id="wxActiveBanner" style="display:none;"></div>

      <!-- 4. Farming Tips First — Easy Color-Coded Action Cards -->
      <div class="wx-agri-card wx-v2-sec-amber" id="wxAgriCard" style="display:none;">
        <h3 class="wx-sec-title" id="wxAgriTitle">
          <i class="fa-solid fa-wheat-awn" style="color:#15803d;"></i> Farming Tips for Today
        </h3>
        <div class="wx-windows-grid" id="wxWindowsGrid"></div>
      </div>

      <!-- 5. Morning / Afternoon / Evening Cards -->
      <div class="wx-periods-grid" id="wxPeriodsGrid" style="display:none;"></div>

      <!-- 6. Simple Trend Chart (Teal) -->
      <div class="wx-visualizer-card wx-v2-sec-teal" id="wxVisualizerCard" style="display:none;">
        <div class="wx-sec-header" style="margin-bottom:12px;">
          <div>
            <h3 class="wx-sec-title">
              <i class="fa-solid fa-chart-line" style="color:#0f766e;"></i> Today's Weather Chart
            </h3>
            <p class="wx-sec-subtitle" id="wxChartSubtitle">
              Easy view of heat, rain chance, and wind speed
            </p>
          </div>
          <div class="wx-toggle-group">
            <button type="button" class="wx-toggle-btn ${WX_STATE.activeChart === 'temp' ? 'active' : ''}" onclick="wxToggleChart('temp')">
              <i class="fa-solid fa-temperature-half"></i> Heat (°C)
            </button>
            <button type="button" class="wx-toggle-btn ${WX_STATE.activeChart === 'rain' ? 'active' : ''}" onclick="wxToggleChart('rain')">
              <i class="fa-solid fa-cloud-showers-heavy"></i> Rain (%)
            </button>
            <button type="button" class="wx-toggle-btn ${WX_STATE.activeChart === 'wind' ? 'active' : ''}" onclick="wxToggleChart('wind')">
              <i class="fa-solid fa-wind"></i> Wind
            </button>
          </div>
        </div>
        <div class="wx-chart-wrap" id="wxChartWrap">
          <div id="wxChartTooltip" class="wx-chart-tooltip" style="display:none;"></div>
        </div>
      </div>

      <!-- 7. Hour-by-Hour View (Indigo) + Collapsible Full Table -->
      <div class="wx-hourly-card wx-v2-sec-indigo" id="wxHourlyCard" style="display:none;">
        <div class="wx-sec-header">
          <div>
            <h3 class="wx-sec-title">
              <i class="fa-solid fa-clock" style="color:#4338ca;"></i> Hour-by-Hour Weather
            </h3>
            <p class="wx-sec-subtitle">
              Scroll sideways to check each hour
            </p>
          </div>
          <span class="wx-badge-count wx-v2-pill-indigo" id="wxIntervalCountBadge">
            <i class="fa-solid fa-layer-group"></i> 0 Hours
          </span>
        </div>

        <div class="wx-hourly-strip-wrap">
          <div class="wx-hourly-strip" id="wxHourlyStrip"></div>
        </div>

        <details class="wx-v2-table-toggle">
          <summary><i class="fa-solid fa-table"></i> See Full Hourly Table (Optional)</summary>
          <div class="wx-table-wrap" style="margin-top:10px;">
            <table class="wx-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Weather</th>
                  <th>Temp</th>
                  <th>Feels Like</th>
                  <th>Rain %</th>
                  <th>Rain (mm)</th>
                  <th>Humidity</th>
                  <th>Wind</th>
                  <th>Dir</th>
                  <th>Clouds</th>
                  <th>Pressure</th>
                </tr>
              </thead>
              <tbody id="wxHourlyTableBody"></tbody>
            </table>
          </div>
        </details>
      </div>

    </div>
  `;
}

/* ============================================================
   FETCH LIVE OPEN-METEO DATA VIA BACKEND PROXY
   ============================================================ */
async function wxFetchData(forceRefresh) {
  const rowWrap = document.getElementById("wxLiveRowWrap");
  if (!rowWrap) return;

  if (!WX_STATE.loc) {
    wxHideForecastPanels();
    wxRenderMissingLocation();
    return;
  }

  const hasCoords = wxIsNum(WX_STATE.loc.lat) && wxIsNum(WX_STATE.loc.lon);
  const placeName = (WX_STATE.loc.name || "").trim();
  if (!hasCoords && !placeName) {
    wxHideForecastPanels();
    wxRenderMissingLocation();
    return;
  }

  const seq = ++WX_STATE.reqSeq;
  WX_STATE.isFetching = true;
  WX_STATE.error = null;

  if (!WX_STATE.data) {
    rowWrap.innerHTML = `
      <div style="text-align:center;padding:40px;background:#fff;border-radius:18px;border:1.5px solid #e2e8f0;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#16a34a;margin-bottom:12px;"></i>
        <p style="margin:0;font-weight:700;color:#64748b;">Fetching real-time Open-Meteo data for ${esc(placeName || "your location")}...</p>
      </div>
    `;
  }

  const langQ = "&lang=" + encodeURIComponent(typeof window.saLang === "function" ? window.saLang() : "en");
  const params = new URLSearchParams();
  if (hasCoords) {
    params.set("latitude", String(WX_STATE.loc.lat));
    params.set("longitude", String(WX_STATE.loc.lon));
  }
  if (placeName && !WX_STATE.loc.fromGps) {
    params.set("name", placeName);
  }
  if (forceRefresh) params.set("refresh", "1");

  try {
    const res = await fetch(`/api/weather/forecast?${params.toString()}${langQ}`);
    const json = await res.json().catch(() => ({}));
    if (seq !== WX_STATE.reqSeq) return; // superseded by newer request

    if (!res.ok || !json || json.status !== "success" || !json.data || !json.data.current) {
      const errMsg = (json && (json.message || json.error)) || `Weather request failed (HTTP ${res.status}).`;
      WX_STATE.data = null;
      WX_STATE.meta = null;
      WX_STATE.error = errMsg;
      WX_STATE.isFetching = false;
      wxHideForecastPanels();
      wxUpdateStatusPill(false, errMsg);
      wxRenderError(errMsg, json && json.error_code);
      return;
    }

    // Update resolved coordinates/name cleanly from Open-Meteo
    const rLoc = json.location || {};
    if (WX_STATE.loc.fromGps || !WX_STATE.loc.name || WX_STATE.loc.name === "Current Location") {
      WX_STATE.loc.name = rLoc.name || WX_STATE.loc.name || "Current Location";
      WX_STATE.loc.sub = rLoc.sub || WX_STATE.loc.sub || "";
    } else if (!WX_STATE.loc.sub && rLoc.sub) {
      WX_STATE.loc.sub = rLoc.sub;
    }
    if (wxIsNum(rLoc.latitude) && wxIsNum(rLoc.longitude)) {
      WX_STATE.loc.lat = rLoc.latitude;
      WX_STATE.loc.lon = rLoc.longitude;
    }
    WX_STATE.loc.fromGps = false;

    WX_STATE.data = json.data;
    WX_STATE.meta = {
      provider: json.provider || "Open-Meteo",
      retrieved_at: json.retrieved_at || null
    };
    WX_STATE.lastFetchedAt = Date.now();
    WX_STATE.isFetching = false;
    WX_STATE.error = null;
    if (WX_STATE.selectedDayIndex >= ((json.data.days || []).length)) {
      WX_STATE.selectedDayIndex = 0;
    }
    wxRenderAll();
  } catch (err) {
    if (seq !== WX_STATE.reqSeq) return;
    console.warn("Open-Meteo fetch error:", err);
    const errMsg = "Unable to reach the weather service right now. Please check your connection and retry.";
    WX_STATE.data = null;
    WX_STATE.meta = null;
    WX_STATE.error = errMsg;
    WX_STATE.isFetching = false;
    wxHideForecastPanels();
    wxUpdateStatusPill(false, errMsg);
    wxRenderError(errMsg, "network_error");
  }
}

/* ============================================================
   STATUS, EMPTY & ERROR STATES (NO DUMMY DATA)
   ============================================================ */
function wxUpdateStatusPill(isLive, detailText) {
  const pill = document.getElementById("wxProviderPill");
  const statusEl = document.getElementById("wxProviderStatus");
  if (pill) {
    pill.innerHTML = isLive
      ? '<i class="fa-solid fa-circle-check" style="color:#16a34a"></i> Live'
      : '<i class="fa-solid fa-circle-exclamation" style="color:#dc2626"></i> Offline';
  }
  if (statusEl) {
    if (isLive) {
      const name = WX_STATE.loc ? WX_STATE.loc.name : "";
      statusEl.innerHTML = `Weather for <b><span id="wxGoogleLocName">${esc(name)}</span></b> · Updates every 5 min`;
    } else {
      statusEl.textContent = detailText || "Could not load weather right now.";
    }
  }
}

function wxRenderMissingLocation() {
  const rowWrap = document.getElementById("wxLiveRowWrap");
  if (!rowWrap) return;
  wxUpdateStatusPill(false, "Select a location or click Current Location to load live weather.");
  rowWrap.innerHTML = `
    <div style="padding:36px 24px;text-align:center;background:#ffffff;border:1.5px solid #e2e8f0;border-radius:18px;">
      <i class="fa-solid fa-location-dot" style="font-size:2rem;color:#16a34a;margin-bottom:12px;"></i>
      <h4 style="margin:0 0 6px 0;font-size:1.1rem;font-weight:800;color:#0f172a;">Select Your Location</h4>
      <p style="margin:0 0 18px 0;font-size:0.88rem;color:#64748b;max-width:520px;margin-left:auto;margin-right:auto;">
        Search for your village or city above, choose a Quick Location, or enable GPS to fetch real-time Open-Meteo observations and 7-day forecasts.
      </p>
      <button type="button" class="fd-btn primary sm" onclick="wxCurrentLocation()">
        <i class="fa-solid fa-location-crosshairs"></i> Use Current Location
      </button>
    </div>
  `;
}

function wxRenderError(msg, errorCode) {
  const rowWrap = document.getElementById("wxLiveRowWrap");
  if (!rowWrap) return;
  const heading = errorCode === "location_not_found"
    ? "Location Not Found"
    : errorCode === "missing_location" || errorCode === "invalid_location"
      ? "Location Required"
      : "Live Weather Unavailable";
  rowWrap.innerHTML = `
    <div style="padding:32px 24px;text-align:center;background:#fff5f5;border:1.5px solid #fecaca;border-radius:18px;">
      <i class="fa-solid fa-triangle-exclamation" style="font-size:2rem;color:#dc2626;margin-bottom:12px;"></i>
      <h4 style="margin:0 0 8px 0;font-size:1.1rem;font-weight:800;color:#991b1b;">${esc(heading)}</h4>
      <p style="margin:0 0 18px 0;font-size:0.88rem;color:#7f1d1d;max-width:560px;margin-left:auto;margin-right:auto;line-height:1.5;">${esc(msg)}</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="fd-btn primary sm" onclick="wxFetchData(true)">
          <i class="fa-solid fa-arrows-rotate"></i> Retry Live Weather
        </button>
        <button type="button" class="fd-btn ghost sm" onclick="wxCurrentLocation()">
          <i class="fa-solid fa-location-crosshairs"></i> Use Current Location
        </button>
      </div>
    </div>
  `;
}

/* ============================================================
   RENDER ALL WEATHER SECTIONS
   ============================================================ */
function wxRenderAll() {
  if (!WX_STATE.data) return;
  wxRenderHeroLoc();
  wxUpdateStatusPill(true);
  wxRenderLiveWeather();
  wxRenderForecastCards();
  wxRenderActiveDayTimeline();
}

function wxRenderHeroLoc() {
  const nameEl = document.getElementById("wxHeroLocName");
  const subEl = document.getElementById("wxHeroLocSub");
  const coordsEl = document.getElementById("wxHeroLocCoords");
  const inputEl = document.getElementById("wxSearchInput");
  const gNameEl = document.getElementById("wxGoogleLocName");
  const loc = WX_STATE.loc;

  if (nameEl) nameEl.textContent = loc ? loc.name : "Select Location";
  if (subEl) subEl.textContent = loc ? (loc.sub || "Open-Meteo live location") : "Search a place or use GPS location";
  if (coordsEl) {
    coordsEl.textContent = (loc && wxIsNum(loc.lat) && wxIsNum(loc.lon))
      ? `Lat: ${loc.lat.toFixed(4)} | Lon: ${loc.lon.toFixed(4)}`
      : "Coordinates: —";
  }
  if (inputEl && document.activeElement !== inputEl && loc) inputEl.value = loc.name;
  if (gNameEl && loc) gNameEl.textContent = loc.name;
}

/* ---------- 1. Live Weather Row ---------- */
function wxRenderLiveWeather() {
  const rowWrap = document.getElementById("wxLiveRowWrap");
  if (!rowWrap || !WX_STATE.data || !WX_STATE.data.current) return;

  const cur = WX_STATE.data.current;
  const cond = wxGetConditionObj(cur);
  const tzAbbr = WX_STATE.data.timezone_abbreviation || "";
  const updatedTime = cur.time
    ? `${wxFmtDayShort(cur.time.slice(0, 10))}, ${wxFmtHour(cur.time)}${tzAbbr ? " " + tzAbbr : ""}`
    : new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  const tempStr = wxFmtNum(cur.temperature_2m, "°C", 1);
  const feelsStr = wxFmtNum(cur.apparent_temperature, "°C", 1);
  const humStr = wxFmtNum(cur.relative_humidity_2m, "%", 0);
  const windStr = wxFmtNum(cur.wind_speed_10m, " km/h", 1);
  const windDir = wxDegToCompass(cur.wind_direction_10m);
  const cloudStr = wxFmtNum(cur.cloud_cover, "%", 0);
  const rainVal = wxIsNum(cur.precipitation) ? cur.precipitation : null;
  const rainLabel = cur.rain_1h != null ? "Rain (1h)" : (cur.rain_3h != null ? "Rain (3h)" : "Rainfall");
  const rainStr = rainVal != null ? `${rainVal} mm` : "—";
  const pressureStr = wxFmtNum(cur.pressure_msl, " hPa", 0);

  const badgeHtml = `
    <span class="wx-live-badge wx-v2-now-pill">
      <i class="fa-solid fa-circle" style="font-size:0.55rem;color:#16a34a;margin-right:5px;"></i> RIGHT NOW
    </span>
  `;

  rowWrap.innerHTML = `
    <div class="wx-live-row wx-v2-live-row">
      
      <!-- Main Live Card (Sky Blue accent) -->
      <div class="wx-live-main-card wx-v2-main-card">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            ${badgeHtml}
            <span class="wx-live-updated">${esc(updatedTime)}</span>
          </div>
          
          <div class="wx-live-temp-wrap">
            <div>
              <div class="wx-live-temp">${esc(tempStr)}</div>
              <div class="wx-live-cond-name">${esc(cond.text)}</div>
              <div class="wx-live-feels">Feels like ${esc(feelsStr)}</div>
            </div>
            <div class="wx-live-cond-icon" style="color:${cond.color}">
              <i class="fa-solid ${cond.icon}"></i>
            </div>
          </div>
        </div>

        <div class="wx-v2-main-foot">
          <span><i class="fa-solid fa-droplet" style="color:#0284c7"></i> ${esc(rainLabel)}: <b>${esc(rainStr)}</b></span>
          <span><i class="fa-solid fa-location-dot" style="color:#0f766e"></i> <b>${esc(WX_STATE.loc ? WX_STATE.loc.name : "")}</b></span>
        </div>
      </div>

      <!-- Color-Coded Metric Tiles -->
      <div class="wx-metrics-grid">
        
        <div class="wx-metric-card wx-v2-tile blue">
          <div class="wx-metric-icon blue"><i class="fa-solid fa-droplet"></i></div>
          <div class="wx-metric-info">
            <span class="wx-metric-label">Humidity</span>
            <span class="wx-metric-val">${esc(humStr)}</span>
            <span class="wx-metric-sub">Air moisture</span>
          </div>
        </div>

        <div class="wx-metric-card wx-v2-tile purple">
          <div class="wx-metric-icon purple"><i class="fa-solid fa-wind"></i></div>
          <div class="wx-metric-info">
            <span class="wx-metric-label">Wind</span>
            <span class="wx-metric-val">${esc(windStr)}</span>
            <span class="wx-metric-sub">${esc(windDir)}</span>
          </div>
        </div>

        <div class="wx-metric-card wx-v2-tile amber">
          <div class="wx-metric-icon amber"><i class="fa-solid fa-cloud"></i></div>
          <div class="wx-metric-info">
            <span class="wx-metric-label">Clouds</span>
            <span class="wx-metric-val">${esc(cloudStr)}</span>
            <span class="wx-metric-sub">Sky cover</span>
          </div>
        </div>

        <div class="wx-metric-card wx-v2-tile orange">
          <div class="wx-metric-icon red"><i class="fa-solid fa-temperature-three-quarters"></i></div>
          <div class="wx-metric-info">
            <span class="wx-metric-label">Feels Like</span>
            <span class="wx-metric-val">${esc(feelsStr)}</span>
            <span class="wx-metric-sub">Body comfort</span>
          </div>
        </div>

      </div>

    </div>
  `;
}

/* ---------- 2. Forecast Day Cards (Actual Open-Meteo Days) ---------- */
function wxRenderForecastCards() {
  const cardWrap = document.getElementById("wx7DayCardWrap");
  const grid = document.getElementById("wxDaysGrid");
  const heading = document.getElementById("wxForecastHeading");
  const days = (WX_STATE.data && WX_STATE.data.days) || [];
  if (!cardWrap || !grid || !days.length) return;

  cardWrap.style.display = "block";
  if (heading) {
    heading.innerHTML = `<i class="fa-regular fa-calendar-days" style="color:#15803d;"></i> Next ${days.length} Days`;
  }

  let html = "";
  days.forEach((day, i) => {
    const isSelected = i === WX_STATE.selectedDayIndex;
    const shortDay = wxFmtDayShort(day.date);
    const cond = wxGetConditionObj(day);
    const maxT = wxFmtNum(day.temp_max, "°", 1);
    const minT = wxFmtNum(day.temp_min, "°C", 1);
    const rainSum = wxFmtNum(day.precipitation_sum, " mm", 1);
    const rainProb = wxIsNum(day.precipitation_probability_max) ? `${day.precipitation_probability_max}%` : "0%";
    const wind = wxFmtNum(day.wind_speed_max, " km/h", 1);

    html += `
      <div class="wx-day-card ${isSelected ? 'active' : ''}" onclick="wxSelectDay(${i})">
        <div class="day-date">${esc(shortDay)}</div>
        <div class="day-icon" style="color:${cond.color}">
          <i class="fa-solid ${cond.icon}"></i>
        </div>
        <div class="day-cond">${esc(cond.text)}</div>
        <div class="day-temps">
          ${esc(maxT)} / <span class="min">${esc(minT)}</span>
        </div>
        <div class="day-rain-pill">
          <i class="fa-solid fa-droplet"></i> ${esc(rainSum)} (${esc(rainProb)})
        </div>
        <div class="day-wind">
          <i class="fa-solid fa-wind"></i> ${esc(wind)}
        </div>
        <button type="button" class="day-btn" onclick="event.stopPropagation(); wxSelectDay(${i})">
          ${isSelected ? 'SELECTED' : 'VIEW DAY'}
        </button>
      </div>
    `;
  });

  grid.innerHTML = html;
}

/* ---------- Helper to Build Active Day Interval Series ---------- */
function wxBuildDayIntervals(dayObj) {
  const list = (dayObj && dayObj.intervals) || [];
  return {
    times: list.map((s) => s.time),
    hours: list.map((s) => s.hour),
    temps: list.map((s) => s.temperature_2m),
    feels: list.map((s) => s.apparent_temperature),
    rainProb: list.map((s) => s.precipitation_probability),
    precip: list.map((s) => s.precipitation),
    humidity: list.map((s) => s.relative_humidity_2m),
    windSpeed: list.map((s) => s.wind_speed_10m),
    windDir: list.map((s) => s.wind_direction_10m),
    clouds: list.map((s) => s.cloud_cover),
    pressures: list.map((s) => s.pressure_msl),
    conds: list.map((s) => wxGetConditionObj(s)),
    dts: list.map((s) => s.dt)
  };
}

/* ---------- 3. Active Day Timeline ---------- */
function wxRenderActiveDayTimeline() {
  const days = (WX_STATE.data && WX_STATE.data.days) || [];
  const dayObj = days[WX_STATE.selectedDayIndex];
  if (!dayObj) return;

  const fullDay = wxFmtDayFull(dayObj.date);
  const maxT = wxFmtNum(dayObj.temp_max, "°", 1);
  const minT = wxFmtNum(dayObj.temp_min, "°C", 1);
  const rainSumVal = wxIsNum(dayObj.precipitation_sum) ? dayObj.precipitation_sum : 0;
  const rainSum = wxFmtNum(dayObj.precipitation_sum, " mm", 1);
  const rainProb = wxIsNum(dayObj.precipitation_probability_max) ? `${dayObj.precipitation_probability_max}%` : "0%";
  const sunRiseStr = wxFmtTime24(dayObj.sunrise);
  const sunSetStr = wxFmtTime24(dayObj.sunset);
  const count = dayObj.interval_count || (dayObj.intervals ? dayObj.intervals.length : 0);

  const bannerEl = document.getElementById("wxActiveBanner");
  if (bannerEl) {
    bannerEl.style.display = "flex";
    bannerEl.innerHTML = `
      <div class="wx-active-banner-left">
        <span class="badge"><i class="fa-regular fa-calendar"></i> SELECTED DAY</span>
        <h2>${esc(fullDay)}</h2>
        <p>Simple weather &amp; farming plan for this day</p>
      </div>
      <div class="wx-active-banner-right">
        <div class="wx-banner-pill">
          <span class="lbl">HIGH / LOW</span>
          <span class="val">${esc(maxT)} / ${esc(minT)}</span>
        </div>
        <div class="wx-banner-pill">
          <span class="lbl">RAIN</span>
          <span class="val">${esc(rainSum)} (${esc(rainProb)})</span>
        </div>
        ${(sunRiseStr !== "—" || sunSetStr !== "—") ? `
        <div class="wx-banner-pill">
          <span class="lbl">SUN</span>
          <span class="val"><i class="fa-regular fa-sun" style="color:#fde047"></i> ${esc(sunRiseStr)} | <i class="fa-solid fa-moon" style="color:#93c5fd"></i> ${esc(sunSetStr)}</span>
        </div>` : ""}
      </div>
    `;
  }

  ["wxVisualizerCard", "wxAgriCard", "wxPeriodsGrid", "wxHourlyCard"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === "wxPeriodsGrid" ? "grid" : "block";
  });

  const chartSub = document.getElementById("wxChartSubtitle");
  if (chartSub) chartSub.textContent = `Heat, rain chance, and wind for ${fullDay}`;

  const badgeCount = document.getElementById("wxIntervalCountBadge");
  if (badgeCount) {
    badgeCount.innerHTML = `<i class="fa-solid fa-clock"></i> ${count} Hours`;
  }

  const dayHours = wxBuildDayIntervals(dayObj);
  WX_STATE.lastDayHours = dayHours;

  wxRenderVisualizerChart(dayHours);
  wxRenderAgriWindows(dayHours, fullDay, rainSumVal);
  wxRenderPeriods(dayHours);
  wxRenderHourlyStrip(dayHours);
  wxRenderHourlyTable(dayHours);
}

/* ---------- 4. Vector SVG Trend Visualizer Chart ---------- */
function wxRenderVisualizerChart(dayHours) {
  const wrap = document.getElementById("wxChartWrap");
  if (!wrap || !dayHours || !dayHours.times.length) return;

  WX_STATE.lastDayHours = dayHours;

  const labels = dayHours.times.map((t) => wxFmtHour(t));
  const activeType = WX_STATE.activeChart;

  let rawValues = dayHours.temps;
  let unit = "°C";
  let strokeColor = "#ea580c";
  let gradStart = "#f97316";
  let gradStop = "rgba(249, 115, 22, 0.02)";

  if (activeType === "rain") {
    rawValues = dayHours.rainProb;
    unit = "%";
    strokeColor = "#0284c7";
    gradStart = "#0284c7";
    gradStop = "rgba(2, 132, 199, 0.02)";
  } else if (activeType === "wind") {
    rawValues = dayHours.windSpeed;
    unit = " km/h";
    strokeColor = "#059669";
    gradStart = "#059669";
    gradStop = "rgba(5, 150, 105, 0.02)";
  }

  const values = rawValues.map((v) => wxIsNum(v) ? v : 0);
  const validVals = rawValues.filter(wxIsNum);
  if (!validVals.length) {
    wrap.innerHTML = `<div style="padding:36px;text-align:center;color:#64748b;font-weight:600;">No trend values available for this forecast day.</div>`;
    return;
  }

  let rawMin = Math.min(...validVals);
  let rawMax = Math.max(...validVals);
  if (rawMin === rawMax) {
    rawMin -= 2;
    rawMax += 2;
  }

  let yMin, yMax;
  if (activeType === "rain") {
    yMin = 0;
    yMax = Math.max(50, Math.ceil(rawMax / 10) * 10);
  } else if (activeType === "wind") {
    yMin = 0;
    yMax = Math.max(20, Math.ceil((rawMax + 4) / 5) * 5);
  } else {
    yMin = Math.floor(rawMin - 2);
    yMax = Math.ceil(rawMax + 2);
  }

  const svgW = 920;
  const svgH = 260;
  const padLeft = 52;
  const padRight = 38;
  const padTop = 38;
  const padBottom = 42;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const numGrids = 4;
  let gridSvg = "";
  for (let g = 0; g <= numGrids; g++) {
    const val = yMin + ((yMax - yMin) / numGrids) * g;
    const yPos = Math.round(padTop + plotH - (g / numGrids) * plotH);
    const labelText = (activeType === "temp") ? Math.round(val) + "°" : Math.round(val) + unit;
    gridSvg += `
      <line x1="${padLeft}" y1="${yPos}" x2="${padLeft + plotW}" y2="${yPos}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="3,3" />
      <text x="${padLeft - 10}" y="${yPos + 4}" text-anchor="end" fill="#64748b" font-size="11" font-weight="600" font-family="system-ui, -apple-system, sans-serif">${labelText}</text>
    `;
  }

  const count = values.length;
  const pts = [];
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? padLeft + plotW / 2 : padLeft + (plotW / (count - 1)) * i;
    const norm = Math.max(0, Math.min(1, (values[i] - yMin) / (yMax - yMin)));
    const y = padTop + plotH - norm * plotH;
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, val: values[i] });
  }

  let pathD = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < count - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cpX = Math.round(((p0.x + p1.x) / 2) * 10) / 10;
    pathD += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const areaD = count > 1
    ? `${pathD} L ${pts[count - 1].x} ${padTop + plotH} L ${pts[0].x} ${padTop + plotH} Z`
    : "";

  let minIdx = 0;
  let maxIdx = 0;
  for (let i = 1; i < count; i++) {
    if (values[i] < values[minIdx]) minIdx = i;
    if (values[i] > values[maxIdx]) maxIdx = i;
  }

  const colW = count > 1 ? Math.max(24, plotW / (count - 1)) : 80;
  let pointsSvg = "";
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    const isMax = i === maxIdx;
    const isMin = i === minIdx && maxIdx !== minIdx;

    const isMajor = count <= 10 || (i % 3 === 0) || (i === count - 1);
    if (isMajor) {
      pointsSvg += `
        <text x="${p.x}" y="${padTop + plotH + 20}" text-anchor="middle" fill="#64748b" font-size="11" font-weight="600" font-family="system-ui, -apple-system, sans-serif">${esc(labels[i])}</text>
      `;
    }

    if (isMax) {
      const valStr = `${wxRound1(p.val)}${unit}`;
      pointsSvg += `
        <g transform="translate(${p.x}, ${p.y - 28})">
          <rect x="-42" y="0" width="84" height="20" rx="6" fill="${strokeColor}" filter="url(#wxShadow)" />
          <text x="0" y="14" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="system-ui, -apple-system, sans-serif">${count === 1 ? "" : "Max "}${esc(valStr)}</text>
        </g>
        <circle cx="${p.x}" cy="${p.y}" r="6" fill="#ffffff" stroke="${strokeColor}" stroke-width="3" />
      `;
    } else if (isMin) {
      const valStr = `${wxRound1(p.val)}${unit}`;
      pointsSvg += `
        <g transform="translate(${p.x}, ${p.y + 12})">
          <rect x="-42" y="0" width="84" height="20" rx="6" fill="#0284c7" filter="url(#wxShadow)" />
          <text x="0" y="14" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="system-ui, -apple-system, sans-serif">Min ${esc(valStr)}</text>
        </g>
        <circle cx="${p.x}" cy="${p.y}" r="6" fill="#ffffff" stroke="#0284c7" stroke-width="3" />
      `;
    } else {
      pointsSvg += `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${strokeColor}" opacity="0.95" />`;
    }

    pointsSvg += `
      <rect class="wx-hover-target" x="${p.x - colW / 2}" y="${padTop}" width="${colW}" height="${plotH}" fill="transparent" style="cursor:pointer;" onmouseenter="wxOnChartHover(${i})" onmouseleave="wxOnChartLeave()" onclick="wxOnChartHover(${i})" />
    `;
  }

  let nextLineSvg = "";
  if (WX_STATE.selectedDayIndex === 0 && count > 0) {
    const curHour = new Date().getHours();
    let nowIdx = dayHours.hours.indexOf(curHour);
    if (nowIdx < 0) nowIdx = 0;
    const np = pts[nowIdx];
    nextLineSvg = `
      <line x1="${np.x}" y1="${padTop}" x2="${np.x}" y2="${padTop + plotH}" stroke="#dc2626" stroke-width="2" stroke-dasharray="4,3" />
      <g transform="translate(${np.x}, ${padTop - 18})">
        <rect x="-20" y="0" width="40" height="17" rx="4" fill="#dc2626" />
        <text x="0" y="12" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="system-ui, -apple-system, sans-serif">NOW</text>
      </g>
    `;
  }

  wrap.innerHTML = `
    <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="270" style="display:block;overflow:visible;" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="wxGradArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${gradStart}" stop-opacity="0.32" />
          <stop offset="100%" stop-color="${gradStop}" stop-opacity="0.0" />
        </linearGradient>
        <filter id="wxShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.18" />
        </filter>
      </defs>
      ${gridSvg}
      ${areaD ? `<path d="${areaD}" fill="url(#wxGradArea)" />` : ""}
      ${count > 1 ? `<path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />` : ""}
      ${nextLineSvg}
      ${pointsSvg}
    </svg>
    <div id="wxChartTooltip" class="wx-chart-tooltip" style="display:none;"></div>
  `;
}

function wxOnChartHover(idx) {
  const tip = document.getElementById("wxChartTooltip");
  const dh = WX_STATE.lastDayHours;
  if (!tip || !dh || !dh.times[idx]) return;

  const timeLabel = wxFmtHour(dh.times[idx]);
  const cond = dh.conds[idx] || { text: "Unavailable", icon: "fa-cloud-sun", color: "#64748b" };
  const tempStr = wxFmtNum(dh.temps[idx], "°C", 1);
  const rainProb = wxIsNum(dh.rainProb[idx]) ? dh.rainProb[idx] : 0;
  const precipStr = wxFmtNum(dh.precip[idx], " mm", 1);
  const windStr = wxFmtNum(dh.windSpeed[idx], " km/h", 1);
  const xPct = Math.round(((idx + 0.5) / Math.max(1, dh.times.length)) * 100);

  tip.style.display = "block";
  tip.style.left = `${Math.max(12, Math.min(88, xPct))}%`;
  tip.style.top = "18px";
  tip.innerHTML = `
    <div style="font-weight:700;margin-bottom:3px;display:flex;align-items:center;gap:6px;">
      <i class="fa-solid fa-clock"></i> ${esc(timeLabel)} &bull; <i class="fa-solid ${cond.icon}" style="color:${cond.color}"></i> ${esc(cond.text)}
    </div>
    <div style="display:flex;gap:12px;font-size:0.78rem;color:#cbd5e1;">
      <span><i class="fa-solid fa-temperature-half" style="color:#fb923c"></i> <b>${esc(tempStr)}</b></span>
      <span><i class="fa-solid fa-droplet" style="color:#38bdf8"></i> <b>${rainProb}%</b> (${esc(precipStr)})</span>
      <span><i class="fa-solid fa-wind" style="color:#34d399"></i> <b>${esc(windStr)}</b></span>
    </div>
  `;
}

function wxOnChartLeave() {
  const tip = document.getElementById("wxChartTooltip");
  if (tip) tip.style.display = "none";
}

/* ---------- 5. Agricultural Field Work Windows ---------- */
function wxRenderAgriWindows(dayHours, fullDay, rainSum) {
  const titleEl = document.getElementById("wxAgriTitle");
  const grid = document.getElementById("wxWindowsGrid");
  if (!grid || !dayHours) return;

  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-wheat-awn" style="color:#15803d;"></i> Farming Tips for <b>${esc(fullDay)}</b>`;
  }

  const rainSlots = [];
  dayHours.rainProb.forEach((prob, idx) => {
    if ((prob || 0) >= 35 || ((dayHours.precip[idx] || 0) > 0.1)) {
      rainSlots.push(wxFmtHour(dayHours.times[idx]));
    }
  });
  const validWinds = dayHours.windSpeed.filter(wxIsNum);
  const maxWind = validWinds.length ? Math.max(...validWinds) : 0;

  let sprayAdvice, sprayStatus = "Good", sprayCls = "ok";
  if (rainSlots.length > 0) {
    sprayAdvice = `Skip spraying near rain (${rainSlots.slice(0, 3).join(", ")}${rainSlots.length > 3 ? "…" : ""}) so medicine does not wash off.`;
    sprayStatus = "Skip Rain"; sprayCls = "bad";
  } else if (maxWind >= 18) {
    sprayAdvice = `Wind is strong (${wxRound1(maxWind)} km/h). Wait for calm air before spraying.`;
    sprayStatus = "Wait"; sprayCls = "warn";
  } else {
    sprayAdvice = `Calm and dry — safe time to spray in morning or late afternoon.`;
  }

  let irrigStatus = "Water", irrigCls = "ok";
  const irrigAdvice = rainSum >= 1.0
    ? (irrigStatus = "Pause", irrigCls = "warn", `Rain expected (${wxRound1(rainSum)} mm). You can skip watering and check soil after rain.`)
    : `No rain expected (${wxRound1(rainSum)} mm). Water crops in the cool morning.`;

  const validTemps = dayHours.temps.filter(wxIsNum);
  const avgTemp = validTemps.length ? Math.round(validTemps.reduce((a, b) => a + b, 0) / validTemps.length) : null;
  let sowStatus = "Good", sowCls = "ok";
  const sowAdvice = avgTemp !== null && avgTemp > 36
    ? (sowStatus = "Hot Day", sowCls = "warn", `Very hot (${avgTemp}°C avg). Do sowing and digging early morning or evening.`)
    : `Good weather${avgTemp !== null ? ` (${avgTemp}°C avg)` : ""} for sowing and field work.`;

  let dryStatus = "Good", dryCls = "ok";
  const dryAdvice = rainSum > 2.0
    ? (dryStatus = "Cover Crop", dryCls = "bad", `Rain forecast (${wxRound1(rainSum)} mm). Keep grain covered and avoid open drying.`)
    : `Dry day (${wxRound1(rainSum)} mm rain) — safe for harvest and drying outside.`;

  grid.innerHTML = `
    <div class="wx-win-card green wx-v2-tip">
      <div class="wx-v2-tip-h"><h4><i class="fa-solid fa-spray-can"></i> Spraying</h4><span class="wx-v2-tag ${sprayCls}">${sprayStatus}</span></div>
      <p>${esc(sprayAdvice)}</p>
    </div>
    <div class="wx-win-card blue wx-v2-tip">
      <div class="wx-v2-tip-h"><h4><i class="fa-solid fa-droplet"></i> Watering</h4><span class="wx-v2-tag ${irrigCls}">${irrigStatus}</span></div>
      <p>${esc(irrigAdvice)}</p>
    </div>
    <div class="wx-win-card amber wx-v2-tip">
      <div class="wx-v2-tip-h"><h4><i class="fa-solid fa-seedling"></i> Sowing &amp; Field</h4><span class="wx-v2-tag ${sowCls}">${sowStatus}</span></div>
      <p>${esc(sowAdvice)}</p>
    </div>
    <div class="wx-win-card purple wx-v2-tip">
      <div class="wx-v2-tip-h"><h4><i class="fa-solid fa-sun"></i> Harvest &amp; Drying</h4><span class="wx-v2-tag ${dryCls}">${dryStatus}</span></div>
      <p>${esc(dryAdvice)}</p>
    </div>
  `;
}

/* ---------- 6. 3 Time Period Summary Cards (Real Intervals Only) ---------- */
function wxRenderPeriods(dayHours) {
  const grid = document.getElementById("wxPeriodsGrid");
  if (!grid || !dayHours) return;

  function summarizePeriod(label, iconCls, minH, maxH) {
    const idxs = [];
    dayHours.hours.forEach((h, i) => {
      if (h >= minH && h <= maxH) idxs.push(i);
    });
    if (!idxs.length) {
      return `
        <div class="wx-period-card">
          <div class="wx-period-icon ${iconCls}"><i class="fa-regular fa-clock"></i></div>
          <div class="wx-period-info">
            <span class="wx-period-label">${esc(label)}</span>
            <span class="wx-period-temp">—</span>
            <span class="wx-period-sub">No remaining forecast intervals</span>
          </div>
        </div>
      `;
    }
    const temps = idxs.map((i) => dayHours.temps[i]).filter(wxIsNum);
    const winds = idxs.map((i) => dayHours.windSpeed[i]).filter(wxIsNum);
    const rains = idxs.map((i) => dayHours.rainProb[i]).filter(wxIsNum);
    const avgT = temps.length ? wxRound1(temps.reduce((a, b) => a + b, 0) / temps.length) : null;
    const avgW = winds.length ? wxRound1(winds.reduce((a, b) => a + b, 0) / winds.length) : null;
    const maxR = rains.length ? Math.max(...rains) : 0;
    const repCond = dayHours.conds[idxs[Math.floor(idxs.length / 2)]] || { text: "Unavailable", icon: "fa-cloud-sun" };

    return `
      <div class="wx-period-card">
        <div class="wx-period-icon ${iconCls}"><i class="fa-solid ${repCond.icon}"></i></div>
        <div class="wx-period-info">
          <span class="wx-period-label">${esc(label)}</span>
          <span class="wx-period-temp">${avgT !== null ? `${avgT}°C` : "—"} – ${esc(repCond.text)}</span>
          <span class="wx-period-sub">Rain: ${maxR}% | Wind: ${avgW !== null ? `${avgW} km/h` : "—"}</span>
        </div>
      </div>
    `;
  }

  grid.innerHTML =
    summarizePeriod("MORNING (6 AM – 12 PM)", "orange", 6, 11) +
    summarizePeriod("AFTERNOON (12 PM – 6 PM)", "blue", 12, 17) +
    summarizePeriod("EVENING (6 PM – 12 AM)", "purple", 18, 23);
}

/* ---------- 7. Forecast Strip (Actual Hourly Open-Meteo Points) ---------- */
function wxRenderHourlyStrip(dayHours) {
  const strip = document.getElementById("wxHourlyStrip");
  if (!strip || !dayHours) return;

  const curHour = new Date().getHours();
  let html = "";
  for (let i = 0; i < dayHours.times.length; i++) {
    const timeLabel = wxFmtHour(dayHours.times[i]);
    const cond = dayHours.conds[i] || { text: "Unavailable", icon: "fa-cloud-sun", color: "#64748b" };
    const tempStr = wxFmtNum(dayHours.temps[i], "°C", 1);
    const rain = wxIsNum(dayHours.rainProb[i]) ? dayHours.rainProb[i] : 0;
    const windStr = wxFmtNum(dayHours.windSpeed[i], " km/h", 1);
    const isCurrent = WX_STATE.selectedDayIndex === 0 && dayHours.hours[i] === curHour;

    html += `
      <div class="wx-hour-box ${isCurrent ? 'current' : ''}">
        <div class="h-time">${esc(timeLabel)}</div>
        <div class="h-icon" style="color:${cond.color}">
          <i class="fa-solid ${cond.icon}"></i>
        </div>
        <div class="h-temp">${esc(tempStr)}</div>
        <div class="h-rain">${rain}% Rain</div>
        <div class="h-wind">${esc(windStr)}</div>
      </div>
    `;
  }
  strip.innerHTML = html;
}

/* ---------- 8. Detailed Structured Forecast Table ---------- */
function wxRenderHourlyTable(dayHours) {
  const tbody = document.getElementById("wxHourlyTableBody");
  if (!tbody || !dayHours) return;

  let html = "";
  for (let i = 0; i < dayHours.times.length; i++) {
    const timeLabel = wxFmtHour(dayHours.times[i]);
    const cond = dayHours.conds[i] || { text: "Unavailable", icon: "fa-cloud-sun", color: "#64748b" };
    const tempStr = wxFmtNum(dayHours.temps[i], "°C", 1);
    const feelsStr = wxFmtNum(dayHours.feels[i], "°C", 1);
    const rainProb = wxIsNum(dayHours.rainProb[i]) ? dayHours.rainProb[i] : 0;
    const precipStr = wxFmtNum(dayHours.precip[i], " mm", 1);
    const humStr = wxFmtNum(dayHours.humidity[i], "%", 0);
    const windStr = wxFmtNum(dayHours.windSpeed[i], " km/h", 1);
    const windDir = wxDegToCompass(dayHours.windDir[i]);
    const cloudStr = wxFmtNum(dayHours.clouds[i], "%", 0);
    const pressureStr = wxFmtNum(dayHours.pressures[i], " hPa", 0);

    html += `
      <tr>
        <td style="font-weight:800;color:#0f172a;">${esc(timeLabel)}</td>
        <td>
          <span style="display:inline-flex;align-items:center;gap:8px;font-weight:700;">
            <i class="fa-solid ${cond.icon}" style="color:${cond.color};font-size:1.1rem"></i>
            ${esc(cond.text)}
          </span>
        </td>
        <td><span class="wx-temp-chip">${esc(tempStr)}</span></td>
        <td style="color:#64748b;font-weight:600;">${esc(feelsStr)}</td>
        <td>
          <span class="wx-rain-chip">
            <i class="fa-solid fa-umbrella"></i> ${rainProb}%
          </span>
        </td>
        <td style="color:#0284c7;font-weight:700;">${esc(precipStr)}</td>
        <td>
          <span style="color:#0284c7;font-weight:700;">
            <i class="fa-solid fa-droplet"></i> ${esc(humStr)}
          </span>
        </td>
        <td style="font-weight:700;color:#334155;">
          <i class="fa-solid fa-wind" style="color:#94a3b8"></i> ${esc(windStr)}
        </td>
        <td style="color:#64748b;font-size:0.75rem;font-weight:600;">${esc(windDir)}</td>
        <td style="color:#64748b;">
          <i class="fa-solid fa-cloud" style="color:#94a3b8"></i> ${esc(cloudStr)}
        </td>
        <td style="color:#64748b;font-size:0.75rem;">${esc(pressureStr)}</td>
      </tr>
    `;
  }
  tbody.innerHTML = html;
}

/* ============================================================
   USER INTERACTION HANDLERS
   ============================================================ */
function wxSelectDay(index) {
  WX_STATE.selectedDayIndex = index;
  wxRenderForecastCards();
  wxRenderActiveDayTimeline();
}

function wxToggleChart(type) {
  WX_STATE.activeChart = type;
  document.querySelectorAll(".wx-toggle-btn").forEach((btn) => {
    btn.classList.toggle("active", (btn.getAttribute("onclick") || "").includes(`'${type}'`));
  });
  if (WX_STATE.lastDayHours) {
    wxRenderVisualizerChart(WX_STATE.lastDayHours);
  }
}

function wxSelectLocation(key) {
  const item = WX_QUICK_LOCS.find((q) => q.key === key);
  if (!item) return;

  WX_STATE.loc = {
    name: item.name,
    sub: item.sub,
    lat: item.lat,
    lon: item.lon,
    fromGps: false
  };
  WX_STATE.selectedDayIndex = 0;

  document.querySelectorAll(".wx-quick-row .wx-chip").forEach((c) => {
    c.classList.toggle("active", c.textContent.trim().toLowerCase().includes(item.name.toLowerCase()));
  });

  wxRenderHeroLoc();
  wxFetchData(false);
}

async function wxSearchLocation() {
  const input = document.getElementById("wxSearchInput");
  if (!input) return;
  const q = input.value.trim();
  if (!q) {
    if (typeof toast === "function") toast("error", "Please enter a city, village, or district name.");
    return;
  }

  const quickMatch = WX_QUICK_LOCS.find((k) =>
    k.name.toLowerCase() === q.toLowerCase() ||
    q.toLowerCase() === k.label.toLowerCase()
  );
  if (quickMatch) {
    wxSelectLocation(quickMatch.key);
    return;
  }

  try {
    const res = await fetch(`/api/weather/geocode?q=${encodeURIComponent(q)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.status !== "success") {
      const msg = (data && (data.message || data.error)) || "Unable to search location right now.";
      if (typeof toast === "function") toast("error", msg);
      return;
    }

    if (data.results && data.results.length > 0) {
      const top = data.results[0];
      WX_STATE.loc = {
        name: top.name,
        sub: top.sub || `${top.state || ""} ${top.country || ""}`.trim(),
        lat: Number(top.latitude),
        lon: Number(top.longitude),
        fromGps: false
      };
      WX_STATE.selectedDayIndex = 0;
      document.querySelectorAll(".wx-quick-row .wx-chip").forEach((c) => c.classList.remove("active"));
      wxRenderHeroLoc();
      wxFetchData(false);
    } else {
      if (typeof toast === "function") toast("error", `Location "${q}" not found. Please try another city or district.`);
    }
  } catch (e) {
    console.error("Geocoding search failed:", e);
    if (typeof toast === "function") toast("error", "Network error searching location.");
  }
}

function wxCurrentLocation() {
  if (!navigator.geolocation) {
    if (typeof toast === "function") toast("error", "Geolocation is not supported by your browser.");
    return;
  }

  if (typeof toast === "function") toast("success", "Fetching your GPS coordinates...");

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      WX_STATE.loc = {
        name: "Current Location",
        sub: `GPS Coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
        lat: lat,
        lon: lon,
        fromGps: true
      };
      WX_STATE.selectedDayIndex = 0;
      document.querySelectorAll(".wx-quick-row .wx-chip").forEach((c) => c.classList.remove("active"));
      wxRenderHeroLoc();
      wxFetchData(true);
    },
    (err) => {
      console.warn("Geolocation denied or failed:", err);
      const msg = err && err.code === 1
        ? "Location permission denied. Please search for your city or pick a Quick Location."
        : "Unable to determine your current location. Please search manually.";
      if (typeof toast === "function") toast("error", msg);
      if (!WX_STATE.data) wxRenderError(msg, "missing_location");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
  );
}

let wxSearchDebounce = null;
let wxActiveDropdownIndex = -1;

function wxOnSearchInput(val) {
  val = (val || "").trim();
  const clearBtn = document.getElementById("wxSearchClear");
  const dropdown = document.getElementById("wxSearchDropdown");
  if (clearBtn) clearBtn.style.display = val ? "flex" : "none";
  if (!dropdown) return;

  if (val.length < 2) {
    dropdown.style.display = "none";
    dropdown.innerHTML = "";
    return;
  }

  const q = val.toLowerCase();
  dropdown.innerHTML = `
    <div class="smart-place-loading">
      <i class="fa-solid fa-spinner fa-spin"></i> Searching locations…
    </div>
  `;
  dropdown.style.display = "block";

  clearTimeout(wxSearchDebounce);
  wxSearchDebounce = setTimeout(async () => {
    try {
      if (window.SmartAgriPlaces && typeof window.SmartAgriPlaces.fetch === "function") {
        const results = await window.SmartAgriPlaces.fetch(val);
        const currentInput = document.getElementById("wxSearchInput");
        if (!currentInput || currentInput.value.trim().toLowerCase() !== q) return;
        wxRenderDropdownItems(results, q);
      }
    } catch (e) {
      dropdown.innerHTML = `<div class="smart-place-error"><i class="fa-solid fa-triangle-exclamation"></i> Location service temporarily unavailable.</div>`;
    }
  }, 220);
}

function wxRenderDropdownItems(items, query = "") {
  const dropdown = document.getElementById("wxSearchDropdown");
  if (!dropdown) return;

  if (!items || items.length === 0) {
    dropdown.innerHTML = `
      <div class="smart-place-empty">
        <i class="fa-solid fa-location-dot" style="color:#94a3b8;margin-right:6px"></i>
        No matching places found. Press Enter to search via Open-Meteo.
      </div>
    `;
    return;
  }

  let html = "";
  items.forEach((item, idx) => {
    const safeName = esc(item.name).replace(/'/g, "\\'");
    const hierarchy = item.location_detail || item.sub || "";
    const safeSub = esc(hierarchy).replace(/'/g, "\\'");
    const lat = item.latitude != null ? item.latitude : item.lat;
    const lon = item.longitude != null ? item.longitude : item.lon;
    const hasCoords = lat != null && lon != null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon));

    html += `
      <div class="wx-dropdown-item smart-place-item" data-idx="${idx}" onclick="wxSelectPlace('${safeName}', '${safeSub}', ${hasCoords ? Number(lat) : "null"}, ${hasCoords ? Number(lon) : "null"})">
        <div class="item-ic smart-place-icon"><i class="fa-solid fa-location-dot"></i></div>
        <div class="item-text smart-place-info">
          <div class="smart-place-title-row">
            <span class="loc-name smart-place-name">${highlightMatch(item.name, query)}</span>
            ${hierarchy ? `<span class="smart-place-sep">—</span><span class="smart-place-hierarchy">${esc(hierarchy)}</span>` : ""}
          </div>
        </div>
      </div>
    `;
  });

  dropdown.innerHTML = html;
  wxActiveDropdownIndex = -1;
}

function wxSelectPlace(name, sub, lat, lon) {
  const input = document.getElementById("wxSearchInput");
  const dropdown = document.getElementById("wxSearchDropdown");
  const clearBtn = document.getElementById("wxSearchClear");

  if (input) input.value = name;
  if (clearBtn) clearBtn.style.display = "flex";
  if (dropdown) dropdown.style.display = "none";

  const hasCoords = lat !== null && lon !== null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon));
  WX_STATE.loc = {
    name: name,
    sub: sub || "",
    lat: hasCoords ? Number(lat) : null,
    lon: hasCoords ? Number(lon) : null,
    fromGps: false
  };
  WX_STATE.selectedDayIndex = 0;

  document.querySelectorAll(".wx-quick-row .wx-chip").forEach((c) => {
    c.classList.toggle("active", c.textContent.trim().toLowerCase().includes(name.toLowerCase()));
  });

  wxRenderHeroLoc();
  wxFetchData(false);
}

function wxOnSearchKeydown(e) {
  const dropdown = document.getElementById("wxSearchDropdown");
  if (!dropdown || dropdown.style.display === "none") {
    if (e.key === "Enter") wxSearchLocation();
    return;
  }

  const items = dropdown.querySelectorAll(".wx-dropdown-item");
  if (!items.length) {
    if (e.key === "Enter") wxSearchLocation();
    return;
  }

  if (e.key === "ArrowDown") {
    e.preventDefault();
    wxActiveDropdownIndex = (wxActiveDropdownIndex + 1) % items.length;
    items.forEach((it, i) => it.classList.toggle("active", i === wxActiveDropdownIndex));
    items[wxActiveDropdownIndex].scrollIntoView({ block: "nearest" });
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    wxActiveDropdownIndex = (wxActiveDropdownIndex - 1 + items.length) % items.length;
    items.forEach((it, i) => it.classList.toggle("active", i === wxActiveDropdownIndex));
    items[wxActiveDropdownIndex].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (wxActiveDropdownIndex >= 0 && items[wxActiveDropdownIndex]) {
      items[wxActiveDropdownIndex].click();
    } else {
      wxSearchLocation();
    }
  } else if (e.key === "Escape") {
    dropdown.style.display = "none";
  }
}

function wxClearSearch() {
  const input = document.getElementById("wxSearchInput");
  const clearBtn = document.getElementById("wxSearchClear");
  const dropdown = document.getElementById("wxSearchDropdown");

  if (input) {
    input.value = "";
    input.focus();
  }
  if (clearBtn) clearBtn.style.display = "none";
  if (dropdown) dropdown.style.display = "none";
}

document.addEventListener("click", (e) => {
  const wrap = document.getElementById("wxSearchWrap");
  const dropdown = document.getElementById("wxSearchDropdown");
  if (wrap && dropdown && !wrap.contains(e.target)) {
    dropdown.style.display = "none";
  }
});

/* ============================================================
   INITIALIZATION HOOKS FOR DASHBOARD ROUTERS
   ============================================================ */
function wxLoadOfficerAlerts() {
  const slot = document.getElementById("wxOfficerAlertsSlot");
  if (!slot || typeof api !== "function") return;
  api("/api/farmer/news?category=" + encodeURIComponent("Weather Advisory") + "&limit=5&_t=" + Date.now())
    .then(res => {
      if (!res || !res.ok || !res.data || !Array.isArray(res.data.news)) return;
      const items = res.data.news.filter(n => String(n.category || "").toLowerCase().includes("weather") || String(n.category_en || "").toLowerCase().includes("weather"));
      if (!items.length) {
        slot.style.display = "none";
        slot.innerHTML = "";
        return;
      }
      slot.innerHTML = items.slice(0, 3).map(item => {
        const isUrg = !!(item.is_alert || item.is_breaking || String(item.severity || "").toLowerCase() === "critical" || /⚡|urgent/i.test(item.title || ""));
        const bg = isUrg ? "#fff1f2" : "#f0f9ff";
        const brd = isUrg ? "#fda4af" : "#7dd3fc";
        const txt = isUrg ? "#9f1239" : "#0c4a6e";
        const pillBg = isUrg ? "#e11d48" : "#0284c7";
        const timeStr = String(item.updated_at || item.created_at || "").replace("T", " ").slice(0, 16);
        return `
          <div style="background:${bg};border:1.5px solid ${brd};border-left:5px solid ${pillBg};border-radius:14px;padding:13px 16px;margin-bottom:10px;color:${txt};box-shadow:0 4px 12px rgba(15,23,42,0.06);">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:5px;">
              <span style="background:${pillBg};color:#fff;font-size:0.72rem;font-weight:900;padding:3px 10px;border-radius:999px;">
                ${isUrg ? "⚡ URGENT WEATHER ALERT" : "🌦 OFFICER WEATHER ADVISORY"}
              </span>
              <small style="font-size:0.74rem;font-weight:700;opacity:0.85;">${esc(timeStr)} ${item.source ? "• " + esc(item.source) : ""}</small>
            </div>
            <div style="font-weight:900;font-size:0.98rem;margin-bottom:3px;">${esc(String(item.title || "").replace(/^⚡\s*/, ""))}</div>
            ${item.highlight ? `<div style="display:inline-block;background:#fef3c7;color:#92400e;font-size:0.76rem;font-weight:800;padding:2px 9px;border-radius:999px;margin-bottom:5px;">${esc(item.highlight)}</div>` : ""}
            <div style="font-size:0.85rem;line-height:1.45;color:#1e293b;">${esc(item.summary || item.content || "")}</div>
          </div>`;
      }).join("");
      slot.style.display = "block";
    })
    .catch(() => {});
}

if (!window.__saWeatherAlertSyncBound) {
  window.__saWeatherAlertSyncBound = true;
  window.addEventListener("storage", (ev) => {
    if (ev.key === "sa_weather_updated" || ev.key === "agri_data_updated") {
      wxLoadOfficerAlerts();
    }
  });
}

function weatherInitPage() {
  if (!WX_STATE.loc) {
    WX_STATE.loc = wxExtractDefaultProfileLocation();
  }
  wxRenderHeroLoc();
  wxStartAutoRefresh();
  wxLoadOfficerAlerts();
  if (WX_STATE.loc) {
    wxFetchData(false);
  } else {
    wxHideForecastPanels();
    wxRenderMissingLocation();
  }
}

function maybeInitWeather(page) {
  if (page !== "weather") {
    wxStopAutoRefresh();
    return;
  }
  weatherInitPage();
}

/* Export to global scope */
window.weatherPage = weatherPage;
window.officerWeatherPage = weatherPage;
window.weatherInitPage = weatherInitPage;
window.maybeInitWeather = maybeInitWeather;
window.wxSelectDay = wxSelectDay;
window.wxToggleChart = wxToggleChart;
window.wxSelectLocation = wxSelectLocation;
window.wxSearchLocation = wxSearchLocation;
window.wxCurrentLocation = wxCurrentLocation;
window.wxClearSearch = wxClearSearch;
window.wxOnSearchInput = wxOnSearchInput;
window.wxSelectPlace = wxSelectPlace;
window.wxOnSearchKeydown = wxOnSearchKeydown;
window.wxFetchData = wxFetchData;
window.wxOnChartHover = wxOnChartHover;
window.wxOnChartLeave = wxOnChartLeave;
