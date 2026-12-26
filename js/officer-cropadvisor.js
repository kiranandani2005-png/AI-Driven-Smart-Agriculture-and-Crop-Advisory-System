/* =====================================================================
   SMART AGRICULTURE - OFFICER CROP ADVISOR (Farmer-Synced Publisher v3)
   =====================================================================
   - Removed "Live Crop Matcher" tab per officer workflow request.
   - Default view: Compulsory 3-step "Add Crop Recommendation" form whose
     fields match the Farmer Crop Recommendation card & "How to Grow" modal
     1-for-1 (including real crop photo upload & Karnataka place autocomplete).
   - Preserves 100% of existing backend connections:
       GET    /api/farmer/cropmatch/options
       GET    /api/farmer/cropmatch/location/search?q=...
       POST   /api/officer/crop-advice/upload-image
       POST   /api/officer/info  (category: "Crop Advisory")
       GET    /api/officer/info
       DELETE /api/officer/info/<id>
       GET    /api/staff/manage/cropmatch?filter=active
   ===================================================================== */

const OFFICER_CROP_STATE = {
  options: null,
  evaluations: [],
  published: [],
  uploadedImageUrl: "",
  activeTab: "publish",
  evalSearch: "",
  historySearch: "",
  editingId: null
};

function ocaEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function ocaFmtDate(ts) {
  if (!ts) return "Recent";
  return String(ts).slice(0, 16).replace("T", " ");
}

function ocaCleanLabel(v) {
  return String(v || "").replace(/\s*\([^)]*[\u0C80-\u0CFF][^)]*\)/g, "").trim();
}

function officerCropAdvisorPage() {
  return `
    <div class="ocav2-wrap">
      <!-- Real Photographic Hero Banner -->
      <section class="ocav2-hero">
        <div class="ocav2-hero-inner">
          <span class="ocav2-hero-badge"><span class="ocav2-dot"></span> Official Crop Advisory Publisher</span>
          <h1>Publish <span>Farmer Crop Advice</span> with Photos</h1>
          <p>Fill all required details below with a real crop photo. When a farmer searches that exact place and soil, your verified recommendation appears automatically at the top of their page.</p>
        </div>
      </section>

      <!-- 4 Color-Coded Live Stat Cards -->
      <div class="ocav2-stats">
        <div class="ocav2-stat st-purple">
          <div class="ocav2-stat-ico"><i class="fa-solid fa-dna"></i></div>
          <div>
            <small>Varieties Covered</small>
            <h3 id="ocaStatVarieties">35,000+</h3>
          </div>
        </div>
        <div class="ocav2-stat st-emerald">
          <div class="ocav2-stat-ico"><i class="fa-solid fa-bullhorn"></i></div>
          <div>
            <small>Published Advisories</small>
            <h3 id="ocaStatPublished">0</h3>
          </div>
        </div>
        <div class="ocav2-stat st-sky">
          <div class="ocav2-stat-ico"><i class="fa-solid fa-wheat-awn"></i></div>
          <div>
            <small>Crop Families</small>
            <h3 id="ocaStatCrops">90</h3>
          </div>
        </div>
        <div class="ocav2-stat st-amber">
          <div class="ocav2-stat-ico"><i class="fa-solid fa-users"></i></div>
          <div>
            <small>Farmer Evaluations</small>
            <h3 id="ocaStatEvals">0</h3>
          </div>
        </div>
      </div>

      <!-- 3 Clean Tabs (Add Crop Recommendation | Add History | Farmer Evaluations) -->
      <div class="ocav2-tabs">
        <button type="button" class="ocav2-tab tab-add active" data-oca-tab="publish" onclick="ocaSwitchTab('publish')">
          <i class="fa-solid fa-circle-plus"></i> Add Crop Recommendation
        </button>
        <button type="button" class="ocav2-tab" data-oca-tab="added" onclick="ocaSwitchTab('added')">
          <i class="fa-solid fa-box-archive"></i> Add History
          <span class="ocav2-tab-cnt" id="ocaTabAdvCnt">0</span>
        </button>
        <button type="button" class="ocav2-tab" data-oca-tab="history" onclick="ocaSwitchTab('history')">
          <i class="fa-solid fa-clock-rotate-left"></i> Farmer Evaluations
          <span class="ocav2-tab-cnt" id="ocaTabEvalCnt">0</span>
        </button>
      </div>

      <!-- TAB 1: Compulsory Farmer-Synced Crop Recommendation Form -->
      <div id="ocaPane_publish" class="ocav2-pane">
        <form id="ocaPublishForm" class="ocav2-builder" onsubmit="ocaPublishAdvice(event)">

          <!-- Step 1: Crop, Photo & Exact Location (Sky Blue) -->
          <div class="ocav2-step step-sky">
            <div class="ocav2-step-head">
              <span class="ocav2-step-num">1</span>
              <div>
                <h3>Crop Name, Real Photo &amp; Exact Place *</h3>
                <p>All fields marked * are compulsory. The exact photo you upload appears on the Farmer card for this place &amp; soil.</p>
              </div>
            </div>

            <div class="ocav2-form-with-photo">
              <div class="ocav2-photo-box">
                <label class="ocav2-lbl">Crop Photo *</label>
                <div class="ocav2-photo-preview" id="ocaPhotoPreview">
                  <i class="fa-solid fa-cloud-arrow-up"></i>
                  <span>Upload real crop photo</span>
                </div>
                <input type="file" id="ocaPhotoInput" accept="image/jpeg,image/png,image/webp" required onchange="ocaHandlePhotoChange(this)" class="ocav2-file-input">
                <small id="ocaPhotoStatus" class="ocav2-muted">JPG, PNG or WEBP required</small>
              </div>

              <div class="ocav2-fields-stack">
                <div class="ocav2-two-col">
                  <div>
                    <label class="ocav2-lbl">Crop Name *</label>
                    <input type="text" id="ocaAddCrop" required class="ocav2-input" placeholder="e.g. Soybean, Sugarcane, Maize">
                  </div>
                  <div style="position:relative;">
                    <label class="ocav2-lbl">Village, Taluk or District *</label>
                    <input type="text" id="ocaAddLocation" required autocomplete="off" class="ocav2-input" placeholder="Start typing place (e.g. Bagalkot, Gokak)..." oninput="ocaHandleLocInput(this.value, 'ocaAddLocSuggest', 'ocaAddLocation')" onfocus="ocaHandleLocInput(this.value, 'ocaAddLocSuggest', 'ocaAddLocation')">
                    <div id="ocaAddLocSuggest" class="ocav2-suggest" style="display:none;"></div>
                  </div>
                </div>
                <div class="ocav2-two-col">
                  <div>
                    <label class="ocav2-lbl">Suitability Score (1–100) *</label>
                    <input type="number" id="ocaAddScore" required min="1" max="100" value="90" class="ocav2-input" placeholder="e.g. 90">
                  </div>
                  <div>
                    <label class="ocav2-lbl">Expected Yield *</label>
                    <input type="text" id="ocaAddYield" required class="ocav2-input" placeholder="e.g. 18–22 quintals/acre">
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Step 2: Matching Soil, Water & Season (Amber) -->
          <div class="ocav2-step step-amber">
            <div class="ocav2-step-head">
              <span class="ocav2-step-num">2</span>
              <div>
                <h3>Soil, Water &amp; Season Details *</h3>
                <p>Matches the exact colored boxes shown on the Farmer Crop Recommendation card.</p>
              </div>
            </div>
            <div class="ocav2-three-col">
              <div>
                <label class="ocav2-lbl">Soil Type *</label>
                <select id="ocaAddSoil" required class="ocav2-select"><option value="">Select Soil Type...</option></select>
              </div>
              <div>
                <label class="ocav2-lbl">Water Source *</label>
                <select id="ocaAddWater" required class="ocav2-select"><option value="">Select Water Source...</option></select>
              </div>
              <div>
                <label class="ocav2-lbl">Water Needed (mm) *</label>
                <input type="text" id="ocaAddWaterReq" required class="ocav2-input" placeholder="e.g. Moderate (450–650 mm)">
              </div>
              <div>
                <label class="ocav2-lbl">Growing Season *</label>
                <select id="ocaAddSeason" required class="ocav2-select"><option value="">Select Season...</option></select>
              </div>
              <div>
                <label class="ocav2-lbl">Duration Category *</label>
                <select id="ocaAddDurCat" required class="ocav2-select">
                  <option value="">Select Duration...</option>
                  <option value="Early-Maturing (<90 days)">Early-Maturing (&lt;90 days)</option>
                  <option value="Short Duration (90–110 days)">Short Duration (90–110 days)</option>
                  <option value="Medium Duration (110–140 days)">Medium Duration (110–140 days)</option>
                  <option value="Long Duration (>140 days)">Long Duration (&gt;140 days)</option>
                  <option value="Year-Round / Perennial Tree (1+ Year)">Year-Round / Perennial Tree (1+ Year)</option>
                </select>
              </div>
              <div>
                <label class="ocav2-lbl">Exact Harvest Time / Days *</label>
                <input type="text" id="ocaAddDuration" required class="ocav2-input" placeholder="e.g. 95–105 days or 260–365 days">
              </div>
              <div>
                <label class="ocav2-lbl">Sowing Window *</label>
                <input type="text" id="ocaAddSowing" required class="ocav2-input" placeholder="e.g. June 15 – July 15">
              </div>
            </div>
          </div>

          <!-- Step 3: Farmer Card Summary & How-to-Grow Modal Fields (Emerald) -->
          <div class="ocav2-step step-emerald">
            <div class="ocav2-step-head">
              <span class="ocav2-step-num">3</span>
              <div>
                <h3>Why Suitable, Growing Tips &amp; Weather Tips *</h3>
                <p>Shown directly inside the Farmer card green box and the "How to Grow" popup modal. Auto-translates to Kannada when farmer selects Kannada.</p>
              </div>
            </div>
            <div class="ocav2-fields-stack">
              <div>
                <label class="ocav2-lbl">Summary / Why Suitable for This Place &amp; Soil *</label>
                <textarea id="ocaAddWhy" required rows="2" class="ocav2-textarea" placeholder="e.g. Widely cultivated in Bagalkot red soil with good canal and borewell water support."></textarea>
              </div>
              <div class="ocav2-two-col">
                <div>
                  <label class="ocav2-lbl">Growing Tips &amp; Good Seeds *</label>
                  <textarea id="ocaAddGrowing" required rows="3" class="ocav2-textarea" placeholder="e.g. Sow JS 335, DSb 21 at 45×10 cm with seed treatment. Weed control at 20 and 40 DAS."></textarea>
                </div>
                <div>
                  <label class="ocav2-lbl">Weather Tips *</label>
                  <textarea id="ocaAddWeather" required rows="3" class="ocav2-textarea" placeholder="e.g. Requires well-distributed rainfall during flowering and pod development; avoid waterlogging."></textarea>
                </div>
              </div>
            </div>
            <div class="ocav2-pub-foot">
              <span class="ocav2-muted" id="ocaFormHint"><i class="fa-solid fa-shield-check" style="color:#059669"></i> All * fields are required so farmers see complete, accurate advice.</span>
              <div style="display:flex;gap:10px;align-items:center;">
                <button type="button" id="ocaCancelEditBtn" style="display:none;" class="odv2-btn-cancel" onclick="ocaCancelEdit()">Cancel Edit</button>
                <button type="submit" id="ocaPubBtn" class="ocav2-btn-run">
                  <i class="fa-solid fa-paper-plane"></i> Publish Crop Recommendation
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <!-- TAB 2: Add History (All Officer-Published Recommendations) -->
      <div id="ocaPane_added" class="ocav2-pane" style="display:none;">
        <div class="ocav2-toolbar">
          <div class="ocav2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="ocaHistorySearch" placeholder="Search added crop, place, soil, season or duration..." oninput="ocaFilterHistory(this.value)">
          </div>
          <button type="button" class="ocav2-btn-refresh" onclick="ocaLoadPublishedAdvisories()">
            <i class="fa-solid fa-rotate"></i> Refresh
          </button>
        </div>
        <div id="ocaPublishedList" class="ocav2-eval-grid"></div>
      </div>

      <!-- TAB 3: Live Farmer Evaluations -->
      <div id="ocaPane_history" class="ocav2-pane" style="display:none;">
        <div class="ocav2-toolbar">
          <div class="ocav2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="ocaEvalSearch" placeholder="Search farmer, location, soil or recommended crop..." oninput="ocaFilterEvaluations(this.value)">
          </div>
          <button type="button" class="ocav2-btn-refresh" onclick="ocaLoadEvaluations()">
            <i class="fa-solid fa-rotate"></i> Refresh
          </button>
        </div>
        <div id="ocaEvalWrap" class="ocav2-eval-grid">
          <div class="ocav2-loading"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading farmer evaluations...</p></div>
        </div>
      </div>
    </div>
  `;
}

function ocaSwitchTab(tab) {
  OFFICER_CROP_STATE.activeTab = tab;
  document.querySelectorAll("[data-oca-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-oca-tab") === tab);
  });
  ["publish", "added", "history"].forEach(name => {
    const el = document.getElementById("ocaPane_" + name);
    if (el) el.style.display = name === tab ? "block" : "none";
  });
  if (tab === "history") ocaLoadEvaluations();
  if (tab === "added" || tab === "publish") ocaLoadPublishedAdvisories();
}

let _ocaLocTimer = null;
function ocaHandleLocInput(val, boxId, inputId) {
  const q = String(val || "").trim();
  const box = document.getElementById(boxId);
  if (!box) return;
  if (_ocaLocTimer) clearTimeout(_ocaLocTimer);
  if (q.length < 2) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  _ocaLocTimer = setTimeout(async () => {
    try {
      const res = await api("/api/farmer/cropmatch/location/search?q=" + encodeURIComponent(q));
      const rows = (res.ok && res.data && Array.isArray(res.data.results)) ? res.data.results : [];
      if (!rows.length) {
        box.innerHTML = `<div class="ocav2-sug-empty">No matching Karnataka place found</div>`;
        box.style.display = "block";
        return;
      }
      box.innerHTML = rows.slice(0, 8).map(r => {
        const label = typeof r === "string"
          ? r
          : (r.display_name || r.label || [r.village || r.name, r.taluk, r.district, r.state || "Karnataka"].filter(Boolean).join(", "));
        const sub = (typeof r === "object" && (r.agro_climatic_zone || r.district)) ? (r.agro_climatic_zone || r.district) : "Karnataka";
        const safeLabel = ocaEsc(label).replace(/'/g, "\\'");
        return `<button type="button" class="ocav2-sug-item" onclick="ocaPickSuggest('${safeLabel}','${inputId}','${boxId}')">
          <i class="fa-solid fa-location-dot"></i>
          <span><b>${ocaEsc(label)}</b><small>${ocaEsc(sub)}</small></span>
        </button>`;
      }).join("");
      box.style.display = "block";
    } catch (e) {
      box.style.display = "none";
    }
  }, 220);
}

function ocaPickSuggest(label, inputId, boxId) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  if (input) input.value = label;
  if (box) { box.style.display = "none"; box.innerHTML = ""; }
}

document.addEventListener("click", (ev) => {
  if (!ev.target.closest("#ocaAddLocSuggest") && !ev.target.closest("#ocaAddLocation")) {
    const b = document.getElementById("ocaAddLocSuggest");
    if (b) b.style.display = "none";
  }
});

/* ---------- Real Crop Photo Upload Handler (Server + Auto-Fallback) ---------- */
function ocaCompressImageToDataUrl(file, maxW = 720, quality = 0.8) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / (img.width || maxW));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(String(e.target.result || ""));
      img.src = e.target.result;
    };
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

async function ocaHandlePhotoChange(input) {
  const prev = document.getElementById("ocaPhotoPreview");
  const status = document.getElementById("ocaPhotoStatus");
  const file = input && input.files && input.files[0];
  if (!file) {
    OFFICER_CROP_STATE.uploadedImageUrl = "";
    if (prev) prev.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i><span>Upload real crop photo</span>`;
    if (status) status.textContent = "JPG, PNG or WEBP required";
    return;
  }
  // Instant local preview
  const reader = new FileReader();
  reader.onload = (e) => {
    if (prev) prev.innerHTML = `<img src="${e.target.result}" alt="Crop preview">`;
  };
  reader.readAsDataURL(file);

  if (status) status.textContent = "Preparing photo...";
  try {
    const token = sessionStorage.getItem("sa_token") || localStorage.getItem("sa_token_officer") || "";
    const fd = new FormData();
    fd.append("image", file);
    const resp = await fetch("/api/officer/crop-advice/upload-image", {
      method: "POST",
      headers: token ? { Authorization: "Bearer " + token } : {},
      body: fd
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data && data.image_url) {
      OFFICER_CROP_STATE.uploadedImageUrl = data.image_url;
      if (status) status.innerHTML = `<span style="color:#059669;font-weight:700;"><i class="fa-solid fa-circle-check"></i> Photo ready</span>`;
      return;
    }
  } catch (err) {
    // Fallback below
  }
  // Fallback when server hasn't restarted yet: embed compressed JPEG directly
  const dataUrl = await ocaCompressImageToDataUrl(file, 720, 0.8);
  if (dataUrl) {
    OFFICER_CROP_STATE.uploadedImageUrl = dataUrl;
    if (status) status.innerHTML = `<span style="color:#059669;font-weight:700;"><i class="fa-solid fa-circle-check"></i> Photo ready</span>`;
  } else {
    OFFICER_CROP_STATE.uploadedImageUrl = "";
    if (status) status.innerHTML = `<span style="color:#dc2626;font-weight:700;">Could not read image file</span>`;
  }
}

async function officerCropAdvisorInitPage() {
  await Promise.all([ocaLoadOptions(), ocaLoadEvaluations(), ocaLoadPublishedAdvisories()]);
}

async function ocaLoadOptions() {
  try {
    const res = await api("/api/farmer/cropmatch/options");
    if (!res.ok || !res.data) return;
    const d = res.data;
    OFFICER_CROP_STATE.options = d;
    const soils = d.soil_types || [];
    const waters = d.water_supply_types || [];
    const seasons = d.seasons || ["Kharif (Monsoon)", "Rabi (Winter)", "Summer / Zaid (Pre-Monsoon)", "Year-Round / Perennial"];

    const setEl = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setEl("ocaStatVarieties", d.display_metric || d.varieties_covered || "35,000+");
    setEl("ocaStatCrops", d.crops_covered || "90+");

    const addSoil = document.getElementById("ocaAddSoil");
    const addWater = document.getElementById("ocaAddWater");
    const addSeason = document.getElementById("ocaAddSeason");
    if (addSoil) addSoil.innerHTML = `<option value="">Select Soil Type...</option>` + soils.map(s => `<option value="${ocaEsc(s)}">${ocaEsc(ocaCleanLabel(s))}</option>`).join("");
    if (addWater) addWater.innerHTML = `<option value="">Select Water Source...</option>` + waters.map(w => `<option value="${ocaEsc(w)}">${ocaEsc(ocaCleanLabel(w))}</option>`).join("");
    if (addSeason) addSeason.innerHTML = `<option value="">Select Season...</option>` + seasons.map(sn => `<option value="${ocaEsc(sn)}">${ocaEsc(ocaCleanLabel(sn))}</option>`).join("");
  } catch (err) {
    console.warn("[ocaLoadOptions]", err);
  }
}

async function ocaPublishAdvice(e) {
  e.preventDefault();
  const btn = document.getElementById("ocaPubBtn");
  const crop_name = (document.getElementById("ocaAddCrop").value || "").trim();
  const location = (document.getElementById("ocaAddLocation").value || "").trim();
  const soil_type = (document.getElementById("ocaAddSoil").value || "").trim();
  const water_supply = (document.getElementById("ocaAddWater").value || "").trim();
  const water_requirement = (document.getElementById("ocaAddWaterReq").value || "").trim();
  const season = (document.getElementById("ocaAddSeason").value || "").trim();
  const duration_category = (document.getElementById("ocaAddDurCat").value || "").trim();
  const duration = (document.getElementById("ocaAddDuration").value || "").trim();
  const sowing_window = (document.getElementById("ocaAddSowing").value || "").trim();
  const yield_estimate = (document.getElementById("ocaAddYield").value || "").trim();
  const suitability_score = Number(document.getElementById("ocaAddScore").value || 90);
  const why_suitable = (document.getElementById("ocaAddWhy").value || "").trim();
  const growing_tips = (document.getElementById("ocaAddGrowing").value || "").trim();
  const weather_tips = (document.getElementById("ocaAddWeather").value || "").trim();
  const image_url = OFFICER_CROP_STATE.uploadedImageUrl || "";

  if (!crop_name || !location || !soil_type || !water_supply || !water_requirement || !season || !duration_category || !duration || !sowing_window || !yield_estimate || !why_suitable || !growing_tips || !weather_tips) {
    if (typeof toast === "function") toast("error", "Please fill ALL required (*) fields.");
    return;
  }
  if (!image_url) {
    if (typeof toast === "function") toast("error", "Please upload a real crop photo before publishing.");
    return;
  }

  const payload = {
    title: `${crop_name} — ${location}`,
    category: "Crop Advisory",
    audience: "farmer",
    status: "published",
    content: JSON.stringify({
      crop_name,
      location,
      soil_type,
      water_supply,
      water_requirement,
      season,
      duration_category,
      duration,
      sowing_window,
      yield_estimate,
      suitability_score,
      why_suitable,
      notes: why_suitable,
      growing_tips,
      weather_tips,
      image_url
    })
  };

  const isEdit = !!OFFICER_CROP_STATE.editingId;
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`; }
  try {
    const endpoint = isEdit ? `/api/officer/info/${OFFICER_CROP_STATE.editingId}` : "/api/officer/info";
    const method = isEdit ? "PUT" : "POST";
    const res = await api(endpoint, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      if (typeof toast === "function") toast("success", isEdit ? `Updated '${crop_name}' successfully!` : `Published '${crop_name}' with photo for ${location}! Farmers will see it immediately.`);
      ocaCancelEdit();
      await ocaLoadPublishedAdvisories();
      ocaSwitchTab("added");
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not save recommendation.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while saving.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = OFFICER_CROP_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update Crop Recommendation`
        : `<i class="fa-solid fa-paper-plane"></i> Publish Crop Recommendation`;
    }
  }
}

function ocaStartEdit(id) {
  const rec = OFFICER_CROP_STATE.published.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  let m = {};
  try { m = JSON.parse(rec.content || "{}"); } catch (e) { m = { why_suitable: rec.content }; }
  OFFICER_CROP_STATE.editingId = rec.id;
  OFFICER_CROP_STATE.uploadedImageUrl = m.image_url || "";

  ocaSwitchTab("publish");

  const setVal = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val == null ? "" : val; };
  setVal("ocaAddCrop", m.crop_name || "");
  setVal("ocaAddLocation", m.location || "");
  setVal("ocaAddScore", m.suitability_score || 90);
  setVal("ocaAddYield", m.yield_estimate || "");
  setVal("ocaAddSoil", m.soil_type || "");
  setVal("ocaAddWater", m.water_supply || "");
  setVal("ocaAddWaterReq", m.water_requirement || "");
  setVal("ocaAddSeason", m.season || "");
  setVal("ocaAddDurCat", m.duration_category || "");
  setVal("ocaAddDuration", m.duration || "");
  setVal("ocaAddSowing", m.sowing_window || "");
  setVal("ocaAddWhy", m.why_suitable || m.notes || "");
  setVal("ocaAddGrowing", m.growing_tips || "");
  setVal("ocaAddWeather", m.weather_tips || "");

  const fileIn = document.getElementById("ocaPhotoInput");
  if (fileIn) fileIn.required = !OFFICER_CROP_STATE.uploadedImageUrl;
  const prev = document.getElementById("ocaPhotoPreview");
  const st = document.getElementById("ocaPhotoStatus");
  if (prev && OFFICER_CROP_STATE.uploadedImageUrl) {
    prev.innerHTML = `<img src="${ocaEsc(OFFICER_CROP_STATE.uploadedImageUrl)}" alt="Crop preview">`;
  }
  if (st) st.innerHTML = `<span style="color:#0284c7;font-weight:700;"><i class="fa-solid fa-pen"></i> Keep current photo or choose a new one</span>`;

  const btn = document.getElementById("ocaPubBtn");
  const cancelBtn = document.getElementById("ocaCancelEditBtn");
  const hint = document.getElementById("ocaFormHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update Crop Recommendation`;
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#0284c7"></i> Editing saved recommendation <b>#${rec.id}</b>.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function ocaCancelEdit() {
  OFFICER_CROP_STATE.editingId = null;
  OFFICER_CROP_STATE.uploadedImageUrl = "";
  const form = document.getElementById("ocaPublishForm");
  if (form) form.reset();
  const fileIn = document.getElementById("ocaPhotoInput");
  if (fileIn) fileIn.required = true;
  const prev = document.getElementById("ocaPhotoPreview");
  const st = document.getElementById("ocaPhotoStatus");
  if (prev) prev.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i><span>Upload real crop photo</span>`;
  if (st) st.textContent = "JPG, PNG or WEBP required";
  const btn = document.getElementById("ocaPubBtn");
  const cancelBtn = document.getElementById("ocaCancelEditBtn");
  const hint = document.getElementById("ocaFormHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Crop Recommendation`;
  if (cancelBtn) cancelBtn.style.display = "none";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-shield-check" style="color:#059669"></i> All * fields are required so farmers see complete, accurate advice.`;
}

async function ocaLoadPublishedAdvisories() {
  const wrap = document.getElementById("ocaPublishedList");
  const cnt = document.getElementById("ocaTabAdvCnt");
  const stat = document.getElementById("ocaStatPublished");
  try {
    const res = await api("/api/officer/info");
    const all = (res.ok && res.data && Array.isArray(res.data.info)) ? res.data.info : [];
    const list = all.filter(r => r.category === "Crop Advisory");
    OFFICER_CROP_STATE.published = list;
    if (cnt) cnt.textContent = list.length;
    if (stat) stat.textContent = list.length;
    ocaRenderPublishedList();
  } catch (err) {
    if (wrap) wrap.innerHTML = "";
  }
}

function ocaFilterHistory(val) {
  OFFICER_CROP_STATE.historySearch = String(val || "").trim().toLowerCase();
  ocaRenderPublishedList();
}

function ocaRenderPublishedList() {
  const wrap = document.getElementById("ocaPublishedList");
  if (!wrap) return;
  const q = OFFICER_CROP_STATE.historySearch;
  const list = OFFICER_CROP_STATE.published.filter(r => {
    if (!q) return true;
    return (String(r.title || "") + " " + String(r.content || "")).toLowerCase().includes(q);
  });
  if (!list.length) {
    wrap.innerHTML = `<div class="ocav2-empty-card"><img src="/images/agrismart-crop.jpg" alt="Crop"><div><h3>No added crop recommendations yet</h3><p>Use the "Add Crop Recommendation" tab to publish verified crop advice with photos for farmers.</p></div></div>`;
    return;
  }
  wrap.innerHTML = list.map(r => {
    let m = {};
    try { m = JSON.parse(r.content || "{}"); } catch (e) { m = { why_suitable: r.content }; }
    const img = m.image_url || "/images/agrismart-crop.jpg";
    return `
      <article class="ocav2-pub-card">
        <div class="ocav2-pub-media">
          <img src="${ocaEsc(img)}" alt="${ocaEsc(m.crop_name || r.title)}" onerror="this.src='/images/agrismart-crop.jpg'">
          <span class="ocav2-pub-score"><i class="fa-solid fa-star"></i> ${ocaEsc(m.suitability_score || 90)}/100</span>
        </div>
        <div class="ocav2-pub-body">
          <div class="ocav2-eval-top">
            <b>${ocaEsc(m.crop_name || r.title)}</b>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="ocav2-edit-btn" onclick="ocaStartEdit(${r.id})" title="Edit"><i class="fa-solid fa-pen"></i></button>
              <button type="button" class="odv2-del-btn" onclick="ocaDeleteAdvice(${r.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
            </div>
          </div>
          <div class="ocav2-eval-loc"><i class="fa-solid fa-location-dot"></i> ${ocaEsc(m.location || "Karnataka")}</div>
          <div class="ocav2-eval-tags">
            ${m.soil_type ? `<span>${ocaEsc(ocaCleanLabel(m.soil_type))}</span>` : ""}
            ${m.water_requirement || m.water_supply ? `<span>${ocaEsc(ocaCleanLabel(m.water_requirement || m.water_supply))}</span>` : ""}
            ${m.season ? `<span>${ocaEsc(ocaCleanLabel(m.season))}</span>` : ""}
            ${m.duration_category ? `<span>${ocaEsc(m.duration_category)}</span>` : ""}
            ${m.duration ? `<span>${ocaEsc(m.duration)}</span>` : ""}
          </div>
          <p class="ocav2-pub-why">${ocaEsc(m.why_suitable || m.notes || r.content)}</p>
          <div class="ocav2-eval-date"><i class="fa-regular fa-clock"></i> ${ocaEsc(ocaFmtDate(r.updated_at || r.created_at))}</div>
        </div>
      </article>`;
  }).join("");
}

async function ocaDeleteAdvice(id) {
  if (!confirm("Delete this published crop recommendation?")) return;
  try {
    const res = await api("/api/officer/info/" + id, { method: "DELETE" });
    if (res.ok) {
      if (typeof toast === "function") toast("success", "Recommendation deleted.");
      await ocaLoadPublishedAdvisories();
    }
  } catch (e) {}
}

async function ocaLoadEvaluations() {
  const wrap = document.getElementById("ocaEvalWrap");
  try {
    const res = await api("/api/staff/manage/cropmatch?filter=active");
    if (res.ok && res.data && Array.isArray(res.data.records)) {
      OFFICER_CROP_STATE.evaluations = res.data.records;
      const s = document.getElementById("ocaStatEvals");
      const t = document.getElementById("ocaTabEvalCnt");
      if (s) s.textContent = res.data.records.length;
      if (t) t.textContent = res.data.records.length;
      ocaRenderEvaluations();
    } else if (wrap) {
      wrap.innerHTML = `<div class="ocav2-empty-card"><img src="/images/agrismart-crop.jpg" alt="Crop"><div><h3>No farmer evaluations yet</h3><p>When farmers run Crop Recommendation, their evaluations will appear here.</p></div></div>`;
    }
  } catch (err) {
    if (wrap) wrap.innerHTML = `<div class="ocav2-empty-card"><i class="fa-solid fa-wifi" style="font-size:1.8rem;color:#64748b"></i><div><h3>Unable to load evaluations</h3><p>Please click Refresh to try again.</p></div></div>`;
  }
}

function ocaFilterEvaluations(val) {
  OFFICER_CROP_STATE.evalSearch = String(val || "").trim().toLowerCase();
  ocaRenderEvaluations();
}

function ocaRenderEvaluations() {
  const wrap = document.getElementById("ocaEvalWrap");
  if (!wrap) return;
  const q = OFFICER_CROP_STATE.evalSearch;
  const rows = OFFICER_CROP_STATE.evaluations.filter(r => {
    if (!q) return true;
    return [r.farmer_name, r.location_name, r.soil_type, r.water_supply, r.season, r.top_crops_summary]
      .join(" ").toLowerCase().includes(q);
  });
  if (!rows.length) {
    wrap.innerHTML = `<div class="ocav2-empty-card"><img src="/images/agrismart-crop.jpg" alt="Crop"><div><h3>No matching evaluations</h3><p>Try another search term.</p></div></div>`;
    return;
  }
  wrap.innerHTML = rows.map(r => `
    <article class="ocav2-eval-card">
      <div class="ocav2-eval-top">
        <b><i class="fa-solid fa-user"></i> ${ocaEsc(r.farmer_name || "Farmer")}</b>
        <span class="ocav2-eval-id">#${ocaEsc(r.id)}</span>
      </div>
      <div class="ocav2-eval-loc"><i class="fa-solid fa-location-dot"></i> ${ocaEsc(r.location_name || "Karnataka")}</div>
      <div class="ocav2-eval-tags">
        <span>${ocaEsc(r.soil_type || "Soil")}</span>
        <span>${ocaEsc(r.water_supply || "Water")}</span>
        <span>${ocaEsc(r.season || "Season")}</span>
      </div>
      <div class="ocav2-eval-crops">
        <small>Top Recommended Crops</small>
        <b>${ocaEsc(r.top_crops_summary || "—")}</b>
      </div>
      <div class="ocav2-eval-date"><i class="fa-regular fa-clock"></i> ${ocaEsc(ocaFmtDate(r.created_at))}</div>
    </article>`).join("");
}

window.officerCropAdvisorPage = officerCropAdvisorPage;
window.officerCropAdvisorInitPage = officerCropAdvisorInitPage;
window.ocaSwitchTab = ocaSwitchTab;
window.ocaHandleLocInput = ocaHandleLocInput;
window.ocaPickSuggest = ocaPickSuggest;
window.ocaHandlePhotoChange = ocaHandlePhotoChange;
window.ocaPublishAdvice = ocaPublishAdvice;
window.ocaLoadPublishedAdvisories = ocaLoadPublishedAdvisories;
window.ocaDeleteAdvice = ocaDeleteAdvice;
window.ocaStartEdit = ocaStartEdit;
window.ocaCancelEdit = ocaCancelEdit;
window.ocaLoadEvaluations = ocaLoadEvaluations;
window.ocaFilterEvaluations = ocaFilterEvaluations;
window.ocaFilterHistory = ocaFilterHistory;
