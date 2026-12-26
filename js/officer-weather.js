/* =====================================================================
   SMART AGRICULTURE - OFFICER WEATHER & ALERTS CONSOLE (v2)
   =====================================================================
   - Replaces generic management table for Officer ONLY (Admin untouched).
   - Sky-blue / indigo / emerald real-photo console (/images/agrismart-weather.jpg).
   - Live real-time district weather via /api/weather/forecast (Open-Meteo).
   - Send Weather Alerts directly to Farmers via POST /api/officer/info
     (category: "Weather Advisory", appears #1 at top of Farmer News/Alerts).
   ===================================================================== */

const OFFICER_WEATHER_STATE = {
  place: "Bagalkote",
  forecast: null,
  alerts: [],
  activeTab: "live",
  isUrgent: false,
  editingId: null
};

const OW_DISTRICTS = [
  "Bagalkote",
  "Belagavi",
  "Gokak",
  "Dharwad",
  "Kolar",
  "Mandya",
  "Mysuru",
  "Bengaluru",
  "Vijayapura",
  "Ballari"
];

function owEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function owNowLocal() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
}

function officerWeatherPage() {
  const chips = OW_DISTRICTS.map(d =>
    `<button type="button" class="owv2-chip ${d === OFFICER_WEATHER_STATE.place ? "active" : ""}" onclick="owSelectDistrict('${d}', this)">${d}</button>`
  ).join("");

  return `
    <div class="owv2-wrap">
      <!-- Real Photographic Sky-Blue Hero Banner -->
      <section class="owv2-hero">
        <div class="owv2-hero-inner">
          <span class="owv2-hero-badge"><span class="owv2-dot"></span> Live District Weather &amp; Alert Desk</span>
          <h1>Monitor Weather. <span>Alert Farmers Fast.</span></h1>
          <p>Check real-time Karnataka forecasts powered by Open-Meteo and publish urgent rain, wind, or heat advisories straight to Farmers.</p>
        </div>
      </section>

      <!-- 4 Live Weather KPI Cards -->
      <div class="owv2-stats">
        <div class="owv2-stat st-sky">
          <div class="owv2-stat-ico"><i class="fa-solid fa-temperature-half"></i></div>
          <div><small>Temperature</small><h3 id="owStatTemp">—</h3></div>
        </div>
        <div class="owv2-stat st-indigo">
          <div class="owv2-stat-ico"><i class="fa-solid fa-droplet"></i></div>
          <div><small>Humidity</small><h3 id="owStatHum">—</h3></div>
        </div>
        <div class="owv2-stat st-teal">
          <div class="owv2-stat-ico"><i class="fa-solid fa-wind"></i></div>
          <div><small>Wind Speed</small><h3 id="owStatWind">—</h3></div>
        </div>
        <div class="owv2-stat st-amber">
          <div class="owv2-stat-ico"><i class="fa-solid fa-cloud-rain"></i></div>
          <div><small>Rain Now</small><h3 id="owStatRain">—</h3></div>
        </div>
      </div>

      <!-- 3 Clean Tabs -->
      <div class="owv2-tabs">
        <button type="button" class="owv2-tab active" data-ow-tab="live" onclick="owSwitchTab('live')">
          <i class="fa-solid fa-cloud-sun-rain"></i> Live District Weather
        </button>
        <button type="button" class="owv2-tab tab-alert" data-ow-tab="alert" onclick="owSwitchTab('alert')">
          <i class="fa-solid fa-bullhorn"></i> Send Weather Alert
        </button>
        <button type="button" class="owv2-tab" data-ow-tab="history" onclick="owSwitchTab('history')">
          <i class="fa-solid fa-clock-rotate-left"></i> Published Alerts
          <span class="owv2-tab-cnt" id="owTabCnt">0</span>
        </button>
      </div>

      <!-- TAB 1: Live District Weather -->
      <div id="owPane_live" class="owv2-pane">
        <div class="owv2-search-box">
          <div class="owv2-search-row">
            <div class="owv2-search-input">
              <i class="fa-solid fa-location-dot"></i>
              <input type="text" id="owPlaceInput" autocomplete="off" value="${owEsc(OFFICER_WEATHER_STATE.place)}" placeholder="Enter any Karnataka village, taluk or district..." onkeydown="if(event.key==='Enter'){owFetchWeather(this.value,true);}">
            </div>
            <button type="button" class="owv2-btn-go" onclick="owFetchWeather(document.getElementById('owPlaceInput').value, true)">
              <i class="fa-solid fa-magnifying-glass"></i> Check Weather
            </button>
          </div>
          <div class="owv2-chips">${chips}</div>
        </div>

        <div id="owLiveBody" class="owv2-live-body">
          <div class="owv2-loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading live weather forecast...</div>
        </div>
      </div>

      <!-- TAB 2: Send Weather Alert to Farmers -->
      <div id="owPane_alert" class="owv2-pane" style="display:none;">
        <form id="owAlertForm" class="owv2-form" onsubmit="owSubmitAlert(event)">
          <div class="owv2-step step-sky">
            <div class="owv2-step-head">
              <span class="owv2-step-num">1</span>
              <div>
                <h3>Publish Weather Advisory for Farmers *</h3>
                <p>Appears immediately at the top of Farmer Agriculture News &amp; Alerts (auto-translates to Kannada when selected).</p>
              </div>
            </div>
            <div class="owv2-two">
              <div style="grid-column: 1 / -1;">
                <label class="owv2-lbl">Alert Headline *</label>
                <input type="text" id="owTitle" required class="owv2-input" placeholder="e.g. Heavy Rain Alert for Bagalkote &amp; Belagavi — Postpone Spraying">
              </div>
              <div>
                <label class="owv2-lbl">Target District / Place *</label>
                <input type="text" id="owAlertPlace" autocomplete="off" required class="owv2-input" value="${owEsc(OFFICER_WEATHER_STATE.place)}" placeholder="e.g. Bagalkote, Belagavi">
              </div>
              <div>
                <label class="owv2-lbl">Publish Date &amp; Time *</label>
                <input type="datetime-local" id="owAlertTime" required class="owv2-input" value="${owNowLocal()}">
              </div>
            </div>
            <div style="margin-top:14px;">
              <label class="owv2-lbl">Is this Urgent? *</label>
              <div class="owv2-urg-row">
                <button type="button" id="owUrgNo" class="owv2-urg-btn active" onclick="owSetUrgent(false)">
                  <i class="fa-solid fa-cloud-sun"></i> Normal Weather Advisory
                </button>
                <button type="button" id="owUrgYes" class="owv2-urg-btn urg" onclick="owSetUrgent(true)">
                  <i class="fa-solid fa-bolt"></i> Urgent Storm / Rain Alert
                </button>
              </div>
            </div>
          </div>

          <div class="owv2-step step-amber">
            <div class="owv2-step-head">
              <span class="owv2-step-num">2</span>
              <div>
                <h3>Simple Farming Advice &amp; Safety Action *</h3>
                <p>Tell farmers clearly what to do with crops, irrigation, and sprays.</p>
              </div>
            </div>
            <div class="owv2-two">
              <div>
                <label class="owv2-lbl">Expected Weather Highlight *</label>
                <input type="text" id="owHighlight" required class="owv2-input" placeholder="e.g. 40–60 mm Rain • 35 km/h Wind">
              </div>
              <div>
                <label class="owv2-lbl">Short Summary (shown on Farmer card) *</label>
                <input type="text" id="owSummary" required class="owv2-input" placeholder="e.g. Hold pesticide spraying and clear drainage channels.">
              </div>
            </div>
            <div style="margin-top:12px;">
              <label class="owv2-lbl">Full Weather Advisory Details *</label>
              <textarea id="owDetails" required rows="3" class="owv2-textarea" placeholder="Write exact instructions for farmers (crops affected, drainage, harvesting advice, helpline)..."></textarea>
            </div>
            <div class="owv2-foot">
              <span class="owv2-muted" id="owHint"><i class="fa-solid fa-circle-check" style="color:#0284c7"></i> Weather alerts sync straight to Farmers in real time.</span>
              <div style="display:flex;gap:10px;align-items:center;">
                <button type="button" id="owCancelBtn" style="display:none;" class="odv2-btn-cancel" onclick="owCancelEdit()">Cancel Edit</button>
                <button type="submit" id="owSaveBtn" class="owv2-btn-save">
                  <i class="fa-solid fa-paper-plane"></i> Publish Weather Alert
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <!-- TAB 3: Published Alerts -->
      <div id="owPane_history" class="owv2-pane" style="display:none;">
        <div id="owAlertsList" class="owv2-alert-grid"></div>
      </div>
    </div>
  `;
}

function owSwitchTab(tab) {
  OFFICER_WEATHER_STATE.activeTab = tab;
  document.querySelectorAll("[data-ow-tab]").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-ow-tab") === tab);
  });
  ["live", "alert", "history"].forEach(n => {
    const el = document.getElementById("owPane_" + n);
    if (el) el.style.display = n === tab ? "block" : "none";
  });
  if (tab === "history") owLoadAlerts();
}

function owSetUrgent(flag) {
  OFFICER_WEATHER_STATE.isUrgent = !!flag;
  const noB = document.getElementById("owUrgNo");
  const yesB = document.getElementById("owUrgYes");
  if (noB) noB.classList.toggle("active", !flag);
  if (yesB) yesB.classList.toggle("active", !!flag);
}

function owSelectDistrict(place, btn) {
  OFFICER_WEATHER_STATE.place = place;
  const inp = document.getElementById("owPlaceInput");
  if (inp) inp.value = place;
  const ap = document.getElementById("owAlertPlace");
  if (ap && !OFFICER_WEATHER_STATE.editingId) ap.value = place;
  document.querySelectorAll(".owv2-chip").forEach(c => c.classList.remove("active"));
  if (btn) btn.classList.add("active");
  owFetchWeather(place, false);
}

function owAttachPlaceAutocomplete() {
  if (!window.SmartAgriPlaces || typeof window.SmartAgriPlaces.attach !== "function") return;
  const searchEl = document.getElementById("owPlaceInput");
  if (searchEl && !searchEl._smartPlaceAttached) {
    window.SmartAgriPlaces.attach({
      input: searchEl,
      formatValue: (item) => item.name,
      onSelect: (item) => {
        const picked = item && item.name ? item.name : searchEl.value;
        OFFICER_WEATHER_STATE.place = picked;
        const ap = document.getElementById("owAlertPlace");
        if (ap && !OFFICER_WEATHER_STATE.editingId) ap.value = picked;
        document.querySelectorAll(".owv2-chip").forEach(c => {
          c.classList.toggle("active", c.textContent.trim().toLowerCase() === picked.toLowerCase());
        });
        owFetchWeather(picked, true);
      }
    });
  }
  const alertEl = document.getElementById("owAlertPlace");
  if (alertEl && !alertEl._smartPlaceAttached) {
    window.SmartAgriPlaces.attach({
      input: alertEl,
      formatValue: (item) => item.name,
      onSelect: () => {}
    });
  }
}

async function officerWeatherInitPage() {
  owAttachPlaceAutocomplete();
  await Promise.all([owFetchWeather(OFFICER_WEATHER_STATE.place, false), owLoadAlerts()]);
}

async function owFetchWeather(place, forceRefresh) {
  const name = String(place || "Bagalkote").trim() || "Bagalkote";
  OFFICER_WEATHER_STATE.place = name;
  const body = document.getElementById("owLiveBody");
  if (body) body.innerHTML = `<div class="owv2-loading"><i class="fa-solid fa-spinner fa-spin"></i> Fetching live weather for <b>${owEsc(name)}</b>...</div>`;
  try {
    const url = `/api/weather/forecast?name=${encodeURIComponent(name)}${forceRefresh ? "&refresh=1" : ""}`;
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok || json.status !== "success" || !json.data) {
      if (body) body.innerHTML = `<div class="owv2-empty"><i class="fa-solid fa-cloud"></i><div><h3>Weather unavailable for "${owEsc(name)}"</h3><p>Try a Karnataka district name like Bagalkote, Belagavi, or Dharwad.</p></div></div>`;
      return;
    }
    OFFICER_WEATHER_STATE.forecast = json;
    owRenderLive(json);
  } catch (err) {
    if (body) body.innerHTML = `<div class="owv2-empty"><i class="fa-solid fa-wifi"></i><div><h3>Network Error</h3><p>Could not reach the live weather service right now.</p></div></div>`;
  }
}

function owRenderLive(bundle) {
  const d = bundle.data || {};
  const cur = d.current || {};
  const locObj = bundle.location || {};
  const locLabel = typeof locObj === "string"
    ? locObj
    : (locObj.display_name || locObj.name || OFFICER_WEATHER_STATE.place);

  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set("owStatTemp", cur.temperature_2m != null ? `${cur.temperature_2m}°C` : "—");
  set("owStatHum", cur.relative_humidity_2m != null ? `${cur.relative_humidity_2m}%` : "—");
  set("owStatWind", cur.wind_speed_10m != null ? `${cur.wind_speed_10m} km/h` : "—");
  set("owStatRain", cur.rain != null ? `${cur.rain} mm` : "0 mm");

  const body = document.getElementById("owLiveBody");
  if (!body) return;

  // Build simple officer farming advisory banner from live conditions
  const tips = [];
  if ((cur.rain || 0) > 2) tips.push("Avoid pesticide/fungicide spraying during rain. Check field drainage.");
  else tips.push("Dry conditions right now — good window for foliar spray or weeding.");
  if ((cur.wind_speed_10m || 0) > 18) tips.push("Windy weather: postpone aerial/mist spraying to prevent drift.");
  if ((cur.relative_humidity_2m || 0) >= 80) tips.push("High humidity increases fungal blight & mildew risk — monitor crops.");
  if ((cur.temperature_2m || 0) >= 35) tips.push("High heat: irrigate early morning or late evening to reduce evaporation.");

  // Build 7-day forecast grid safely (supports array `days` or dict `daily`)
  let dayCards = "";
  if (Array.isArray(d.days) && d.days.length) {
    dayCards = d.days.slice(0, 7).map(day => `
      <div class="owv2-day-card">
        <small>${owEsc(day.label || day.day_name || day.date || "")}</small>
        <i class="fa-solid ${owEsc(day.icon || "fa-cloud-sun")}"></i>
        <b>${owEsc(day.temp_max != null ? day.temp_max : (day.temperature_2m_max != null ? day.temperature_2m_max : "—"))}° / ${owEsc(day.temp_min != null ? day.temp_min : (day.temperature_2m_min != null ? day.temperature_2m_min : "—"))}°</b>
        <span><i class="fa-solid fa-umbrella"></i> ${owEsc(day.precipitation_sum != null ? day.precipitation_sum : (day.rain_sum != null ? day.rain_sum : 0))} mm</span>
      </div>`).join("");
  } else if (d.daily && Array.isArray(d.daily.time)) {
    dayCards = d.daily.time.slice(0, 7).map((dt, idx) => `
      <div class="owv2-day-card">
        <small>${owEsc(String(dt).slice(5))}</small>
        <i class="fa-solid fa-cloud-sun"></i>
        <b>${owEsc(d.daily.temperature_2m_max ? d.daily.temperature_2m_max[idx] : "—")}° / ${owEsc(d.daily.temperature_2m_min ? d.daily.temperature_2m_min[idx] : "—")}°</b>
        <span><i class="fa-solid fa-umbrella"></i> ${owEsc(d.daily.precipitation_sum ? d.daily.precipitation_sum[idx] : 0)} mm</span>
      </div>`).join("");
  }

  body.innerHTML = `
    <div class="owv2-now-card">
      <div class="owv2-now-left">
        <div class="owv2-now-ico"><i class="fa-solid ${owEsc(cur.icon || "fa-cloud-sun")}"></i></div>
        <div>
          <span class="owv2-loc-tag"><i class="fa-solid fa-location-dot"></i> ${owEsc(locLabel)}</span>
          <h2>${owEsc(cur.temperature_2m != null ? cur.temperature_2m : "—")}°C <span>${owEsc(cur.condition || "Live")}</span></h2>
          <small>Feels like ${owEsc(cur.apparent_temperature != null ? cur.apparent_temperature : "—")}°C • Pressure ${owEsc(cur.pressure_msl || "—")} hPa • Cloud ${owEsc(cur.cloud_cover != null ? cur.cloud_cover : "—")}%</small>
        </div>
      </div>
      <div class="owv2-now-right">
        <div><i class="fa-solid fa-sun" style="color:#f59e0b"></i> Sunrise: <b>${owEsc(cur.sunrise ? String(cur.sunrise).slice(11, 16) : "—")}</b></div>
        <div><i class="fa-solid fa-moon" style="color:#6366f1"></i> Sunset: <b>${owEsc(cur.sunset ? String(cur.sunset).slice(11, 16) : "—")}</b></div>
        <small style="color:#64748b">Source: ${owEsc(bundle.provider || "Open-Meteo")}</small>
      </div>
    </div>

    <div class="owv2-tips-card">
      <h3><i class="fa-solid fa-lightbulb"></i> Officer Field Guidance for Current Weather</h3>
      <ul>${tips.map(t => `<li>${owEsc(t)}</li>`).join("")}</ul>
    </div>

    ${dayCards ? `<div class="owv2-days-wrap"><h3><i class="fa-solid fa-calendar-days"></i> 7-Day Forecast</h3><div class="owv2-days-grid">${dayCards}</div></div>` : ""}
  `;
}

async function owLoadAlerts() {
  try {
    const res = await api("/api/officer/info");
    const all = (res.ok && res.data && Array.isArray(res.data.info)) ? res.data.info : [];
    const list = all.filter(r => r.category === "Weather Advisory");
    OFFICER_WEATHER_STATE.alerts = list;
    const cnt = document.getElementById("owTabCnt");
    if (cnt) cnt.textContent = list.length;
    owRenderAlerts();
  } catch (e) {}
}

function owParse(r) {
  try { return JSON.parse(r.content || "{}"); } catch (e) { return { summary: r.content, details: r.content }; }
}

function owRenderAlerts() {
  const wrap = document.getElementById("owAlertsList");
  if (!wrap) return;
  const list = OFFICER_WEATHER_STATE.alerts;
  if (!list.length) {
    wrap.innerHTML = `<div class="owv2-empty"><i class="fa-solid fa-cloud-sun"></i><div><h3>No weather alerts sent yet</h3><p>Use "Send Weather Alert" to notify farmers about rain, storms, or heat waves.</p></div></div>`;
    return;
  }
  wrap.innerHTML = list.map(r => {
    const m = owParse(r);
    const isUrg = !!m.is_urgent;
    return `
      <article class="owv2-alert-card ${isUrg ? "is-urgent" : ""}">
        <div class="owv2-card-top">
          <span class="owv2-badge ${isUrg ? "urg" : "reg"}">${isUrg ? "⚡ URGENT WEATHER ALERT" : "🌦 WEATHER ADVISORY"}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ocav2-edit-btn" onclick="owStartEdit(${r.id})" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="odv2-del-btn" onclick="owDeleteAlert(${r.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <h3>${owEsc(r.title)}</h3>
        ${m.highlight ? `<div class="owv2-hl">${owEsc(m.highlight)}</div>` : ""}
        <p>${owEsc(m.summary || m.details || r.content)}</p>
        <div class="owv2-card-foot">
          <small><i class="fa-regular fa-clock"></i> ${owEsc(String(m.publish_time || r.updated_at || r.created_at || "").replace("T", " ").slice(0, 16))}</small>
          <small>${owEsc(m.source || "Weather Advisory Desk")}</small>
        </div>
      </article>`;
  }).join("");
}

async function owSubmitAlert(e) {
  e.preventDefault();
  const btn = document.getElementById("owSaveBtn");
  const get = (id) => (document.getElementById(id).value || "").trim();
  const title = get("owTitle");
  const place = get("owAlertPlace");
  const publish_time = get("owAlertTime") || owNowLocal();
  const highlight = get("owHighlight");
  const summary = get("owSummary");
  const details = get("owDetails");
  const is_urgent = !!OFFICER_WEATHER_STATE.isUrgent;

  if (!title || !place || !highlight || !summary || !details) {
    if (typeof toast === "function") toast("error", "Please fill ALL required (*) alert fields.");
    return;
  }

  const payload = {
    title: is_urgent && !/^⚡/.test(title) ? `⚡ ${title}` : title,
    category: "Weather Advisory",
    audience: "farmer",
    status: "published",
    content: JSON.stringify({
      is_urgent,
      publish_time,
      highlight,
      source: `Officer Weather Desk — ${place}`,
      summary,
      details
    })
  };

  const isEdit = !!OFFICER_WEATHER_STATE.editingId;
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`; }
  try {
    const endpoint = isEdit ? `/api/officer/info/${OFFICER_WEATHER_STATE.editingId}` : "/api/officer/info";
    const method = isEdit ? "PUT" : "POST";
    const res = await api(endpoint, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      try { localStorage.setItem("sa_weather_updated", Date.now().toString()); localStorage.setItem("agri_data_updated", Date.now().toString()); } catch (err) {}
      if (typeof toast === "function") toast("success", isEdit ? "Alert updated!" : "Weather alert sent to Farmers!");
      owCancelEdit();
      await owLoadAlerts();
      owSwitchTab("history");
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not send alert.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while sending alert.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = OFFICER_WEATHER_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update Weather Alert`
        : `<i class="fa-solid fa-paper-plane"></i> Publish Weather Alert`;
    }
  }
}

function owStartEdit(id) {
  const rec = OFFICER_WEATHER_STATE.alerts.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  const m = owParse(rec);
  OFFICER_WEATHER_STATE.editingId = rec.id;
  owSwitchTab("alert");
  const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v == null ? "" : v; };
  setV("owTitle", String(rec.title || "").replace(/^⚡\s*/, ""));
  setV("owAlertPlace", String(m.source || "").replace(/^Officer Weather Desk\s*—\s*/i, "") || OFFICER_WEATHER_STATE.place);
  setV("owAlertTime", m.publish_time || owNowLocal());
  setV("owHighlight", m.highlight || "");
  setV("owSummary", m.summary || "");
  setV("owDetails", m.details || rec.content || "");
  owSetUrgent(!!m.is_urgent);
  const btn = document.getElementById("owSaveBtn");
  const cb = document.getElementById("owCancelBtn");
  const hint = document.getElementById("owHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update Weather Alert`;
  if (cb) cb.style.display = "inline-flex";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#0284c7"></i> Editing Alert <b>#${rec.id}</b>.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function owCancelEdit() {
  OFFICER_WEATHER_STATE.editingId = null;
  const f = document.getElementById("owAlertForm");
  if (f) f.reset();
  const te = document.getElementById("owAlertTime");
  if (te) te.value = owNowLocal();
  owSetUrgent(false);
  const btn = document.getElementById("owSaveBtn");
  const cb = document.getElementById("owCancelBtn");
  const hint = document.getElementById("owHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Weather Alert`;
  if (cb) cb.style.display = "none";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#0284c7"></i> Weather alerts sync straight to Farmers in real time.`;
}

async function owDeleteAlert(id) {
  if (!confirm("Delete this published Weather Alert?")) return;
  try {
    const res = await api("/api/officer/info/" + id, { method: "DELETE" });
    if (res.ok) {
      try { localStorage.setItem("sa_weather_updated", Date.now().toString()); localStorage.setItem("agri_data_updated", Date.now().toString()); } catch (err) {}
      if (typeof toast === "function") toast("success", "Alert deleted.");
      await owLoadAlerts();
    }
  } catch (e) {}
}

window.officerWeatherPage = officerWeatherPage;
window.officerWeatherInitPage = officerWeatherInitPage;
window.owSwitchTab = owSwitchTab;
window.owSetUrgent = owSetUrgent;
window.owSelectDistrict = owSelectDistrict;
window.owFetchWeather = owFetchWeather;
window.owLoadAlerts = owLoadAlerts;
window.owSubmitAlert = owSubmitAlert;
window.owStartEdit = owStartEdit;
window.owCancelEdit = owCancelEdit;
window.owDeleteAlert = owDeleteAlert;
