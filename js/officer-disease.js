/* =====================================================================
   SMART AGRICULTURE - OFFICER DISEASE DETECTOR & ALERT CONSOLE (v4)
   =====================================================================
   - Real-photo, color-coded, creative command center for Agriculture Officers.
   - Fixes broken Farmer Scans route:
       GET  /api/management/disease/records?status=active
   - Full CRUD + Targeted Farmer Alerts + Live Sync to Farmer Disease page:
       GET    /api/officer/disease/records
       POST   /api/officer/disease/records
       PUT    /api/officer/disease/records/<id>
       DELETE /api/officer/disease/records/<id>
       GET    /api/officer/disease/farmers
       POST   /api/officer/disease/upload-image
       POST   /api/officer/disease/scans/<scan_id>/review
   ===================================================================== */

const OFFICER_DISEASE_STATE = {
  records: [],
  scans: [],
  farmers: [],
  searchQuery: "",
  severityFilter: "all",
  cropFilter: "all",
  scanFilter: "all",
  activeTab: "advisories",
  editingId: null,
  uploadedImageUrl: "",
  activeScan: null,
  isFetching: false,
  lastJson: "",
  lastScanJson: ""
};

/* ---------- Safe Helpers ---------- */
function odWithToken(url) {
  if (!url) return "";
  const u = String(url).trim();
  if (!u) return "";
  if (u.startsWith("/api/disease/scan-image/")) {
    const tok = (typeof getToken === "function") ? getToken() : (sessionStorage.getItem("sa_token") || localStorage.getItem("sa_token_officer") || "");
    if (tok && !u.includes("token=")) {
      return u + (u.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(tok);
    }
  }
  return u;
}

function odOpenPhotoLightbox(url, caption) {
  if (!url) return;
  let box = document.getElementById("odPhotoLightbox");
  if (!box) {
    box = document.createElement("div");
    box.id = "odPhotoLightbox";
    box.className = "odv4-modal-bg";
    box.style.zIndex = "10050";
    box.onclick = (e) => { if (e.target === box) box.style.display = "none"; };
    box.innerHTML = `<div class="odv4-lb-box"><button type="button" class="odv4-modal-close odv4-lb-close" onclick="document.getElementById('odPhotoLightbox').style.display='none'"><i class="fa-solid fa-xmark"></i></button><img id="odLbImg" src="" alt="Farmer uploaded leaf photo"><p id="odLbCap"></p></div>`;
    document.body.appendChild(box);
  }
  document.getElementById("odLbImg").src = odWithToken(url);
  document.getElementById("odLbCap").textContent = caption || "Farmer Uploaded Crop Photo";
  box.style.display = "flex";
}

function odPickImage(crop, disease, customUrl) {
  if (customUrl && String(customUrl).trim()) return odWithToken(String(customUrl).trim());
  const c = String(crop || "").toLowerCase();
  const d = String(disease || "").toLowerCase();
  if (d.includes("healthy") || d.includes("preventive") || d.includes("normal")) {
    return "/images/agrismart-crop.jpg";
  }
  if (c.includes("fertil") || d.includes("deficien") || d.includes("nutrient")) {
    return "/images/agrismart-fertilizer.jpg";
  }
  if (c.includes("mango") || c.includes("banana") || c.includes("pomegranate") || c.includes("grape")) {
    return "/images/agrismart-crop.jpg";
  }
  return "/images/feature-disease-detect.jpg";
}

function odSeverityMeta(sev) {
  const s = String(sev || "").toLowerCase();
  if (s.includes("high") || s.includes("critical") || s.includes("urgent") || s.includes("severe")) {
    return { cls: "high", label: sev || "High Risk / Critical", icon: "fa-triangle-exclamation" };
  }
  if (s.includes("low") || s.includes("watch")) {
    return { cls: "low", label: sev || "Low Risk / Watch", icon: "fa-eye" };
  }
  if (s.includes("prevent") || s.includes("healthy")) {
    return { cls: "safe", label: sev || "Preventive Advisory", icon: "fa-shield-heart" };
  }
  return { cls: "mid", label: sev || "Moderate Risk", icon: "fa-circle-exclamation" };
}

function odEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function odFormatDate(ts) {
  if (!ts) return "Just now";
  return String(ts).slice(0, 16).replace("T", " ");
}

function odEmitSync() {
  try {
    const stamp = Date.now().toString();
    localStorage.setItem("sa_disease_updated", stamp);
    localStorage.setItem("agri_data_updated", stamp);
  } catch (e) {}
}

/* ---------- Main Officer Disease Page HTML ---------- */
function officerDiseasePage() {
  return `
    <div class="odv2-wrap odv4-wrap">
      <!-- Creative Photographic Hero Banner -->
      <section class="odv2-hero odv4-hero">
        <div class="odv2-hero-content">
          <span class="odv2-hero-badge"><span class="odv2-dot"></span> Live Crop Health &amp; Outbreak Alert Desk</span>
          <h1>Detect Diseases. <span>Alert Farmers Instantly.</span></h1>
          <p>Issue high-risk plant alerts, review real farmer leaf scans, and push verified treatment updates straight to the top of each farmer's Disease Detection screen.</p>
          <div class="odv2-hero-actions">
            <button type="button" class="odv4-btn-urgent" onclick="officerDiseaseStartNewHighRisk()">
              <i class="fa-solid fa-bolt"></i> Send High-Risk Plant Alert
            </button>
            <button type="button" class="odv2-btn-ghost" onclick="officerDiseaseSwitchTab('scans')">
              <i class="fa-solid fa-microscope"></i> Review Farmer Scans
            </button>
          </div>
        </div>
        <div class="odv4-hero-side">
          <div class="odv4-sync-card">
            <i class="fa-solid fa-tower-broadcast"></i>
            <div>
              <b>Instant Farmer Sync</b>
              <small>High-risk &amp; scan-specific alerts pin to #1 on the Farmer Disease page automatically.</small>
            </div>
          </div>
        </div>
      </section>

      <!-- 4 Color-Coded Live KPI Cards -->
      <div class="odv2-stats">
        <div class="odv2-stat st-emerald">
          <div class="odv2-stat-ico"><i class="fa-solid fa-book-medical"></i></div>
          <div>
            <small>Disease Guides</small>
            <h3 id="officerDiseaseStatTotal">0</h3>
          </div>
        </div>
        <div class="odv2-stat st-rose">
          <div class="odv2-stat-ico"><i class="fa-solid fa-triangle-exclamation"></i></div>
          <div>
            <small>High-Risk Alerts</small>
            <h3 id="officerDiseaseStatHighRisk">0</h3>
          </div>
        </div>
        <div class="odv2-stat st-sky">
          <div class="odv2-stat-ico"><i class="fa-solid fa-camera-retro"></i></div>
          <div>
            <small>Farmer Scans</small>
            <h3 id="officerDiseaseStatScans">0</h3>
          </div>
        </div>
        <div class="odv2-stat st-amber">
          <div class="odv2-stat-ico"><i class="fa-solid fa-bell"></i></div>
          <div>
            <small>Alerts Sent</small>
            <h3 id="officerDiseaseStatSent">0</h3>
          </div>
        </div>
      </div>

      <!-- Live Incoming Farmer Scans Strip (visible immediately on ALL tabs!) -->
      <div id="odLiveScansStrip" class="odv4-live-strip" style="display:none;"></div>

      <!-- 3 Clean Tabs -->
      <div class="odv2-tabs" role="tablist">
        <button type="button" class="odv2-tab active" data-od-tab="advisories" onclick="officerDiseaseSwitchTab('advisories')">
          <i class="fa-solid fa-shield-virus"></i> Disease Guides &amp; Alerts
          <span class="odv2-tab-cnt" id="odTabCntAdv">0</span>
        </button>
        <button type="button" class="odv2-tab" data-od-tab="scans" onclick="officerDiseaseSwitchTab('scans')">
          <i class="fa-solid fa-camera"></i> Farmer Scans
          <span class="odv2-tab-cnt" id="odTabCntScans">0</span>
        </button>
        <button type="button" class="odv2-tab tab-add" data-od-tab="add" onclick="officerDiseaseSwitchTab('add')">
          <i class="fa-solid fa-circle-plus"></i> <span id="odAddTabLabel">Add / Send Alert</span>
        </button>
      </div>

      <!-- TAB 1: Disease Guides & Outbreak Alerts -->
      <div class="odv2-pane" id="odPane_advisories">
        <div class="odv2-toolbar">
          <div class="odv2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="officerDiseaseSearchInput" oninput="officerDiseaseSearch(this.value)" placeholder="Search crop, disease, farmer, region or medicine...">
          </div>
          <select id="odCropFilter" class="odv4-select-filter" onchange="officerDiseaseSetCropFilter(this.value)">
            <option value="all">All Crops</option>
          </select>
          <div class="odv2-chips">
            <button type="button" class="odv2-chip active" data-od-sev="all" onclick="officerDiseaseSetFilter('all')">All</button>
            <button type="button" class="odv2-chip chip-high" data-od-sev="high" onclick="officerDiseaseSetFilter('high')">High Risk</button>
            <button type="button" class="odv2-chip chip-mid" data-od-sev="moderate" onclick="officerDiseaseSetFilter('moderate')">Moderate</button>
            <button type="button" class="odv2-chip chip-safe" data-od-sev="preventive" onclick="officerDiseaseSetFilter('preventive')">Preventive</button>
          </div>
        </div>

        <div id="officerDiseaseCardsWrap" class="odv2-grid">
          <div class="odv2-loading">
            <i class="fa-solid fa-spinner fa-spin"></i>
            <p>Loading crop disease alerts...</p>
          </div>
        </div>
      </div>

      <!-- TAB 2: Live Farmer Scans (Fixed endpoint + Officer Alert Reply!) -->
      <div class="odv2-pane" id="odPane_scans" style="display:none;">
        <div class="odv2-toolbar">
          <div class="odv4-scan-banner">
            <i class="fa-solid fa-circle-info"></i>
            <span>Click <b>Send Officer Alert</b> on any farmer's leaf scan to update their diagnosis and pin urgent treatment advice at the top of <b>their</b> Disease Detection page.</span>
          </div>
          <div class="odv2-chips">
            <button type="button" class="odv2-chip active" data-od-scanf="all" onclick="officerDiseaseSetScanFilter('all')">All Scans</button>
            <button type="button" class="odv2-chip chip-mid" data-od-scanf="pending" onclick="officerDiseaseSetScanFilter('pending')">Pending Review</button>
            <button type="button" class="odv2-chip chip-safe" data-od-scanf="reviewed" onclick="officerDiseaseSetScanFilter('reviewed')">Alert Sent</button>
          </div>
        </div>
        <div id="officerDiseaseScansWrap" class="odv2-grid">
          <div class="odv2-loading">
            <i class="fa-solid fa-spinner fa-spin"></i>
            <p>Loading farmer leaf scans...</p>
          </div>
        </div>
      </div>

      <!-- TAB 3: Add / Edit Disease Guide or High-Risk Targeted Alert -->
      <div class="odv2-pane" id="odPane_add" style="display:none;">
        <form id="officerAddDiseaseForm" class="odv2-form" onsubmit="officerSaveDiseaseRecord(event)">
          <!-- Step 1: Sky Blue -->
          <div class="odv2-step step-sky">
            <div class="odv2-step-head">
              <span class="odv2-step-num">1</span>
              <div>
                <h3 id="odFormHeading">Crop, Disease &amp; Target Farmer</h3>
                <p>Select the affected plant, risk severity, and whether this alert goes to all farmers or one specific farmer.</p>
              </div>
              <div class="odv4-photo-box">
                <div class="odv4-preview-frame" onclick="if(OFFICER_DISEASE_STATE.uploadedImageUrl)odOpenPhotoLightbox(OFFICER_DISEASE_STATE.uploadedImageUrl,'Alert Photo Preview')">
                  <img id="odLivePreview" class="odv4-preview-img" src="/images/feature-disease-detect.jpg" alt="Crop preview">
                  <span id="odPreviewBadge" class="odv4-prev-tag">Default Preview</span>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
                  <label class="odv4-upload-lbl" title="Upload real leaf photo">
                    <i class="fa-solid fa-camera"></i> Upload Photo
                    <input type="file" id="odPhotoFile" accept="image/jpeg,image/png,image/webp" hidden onchange="officerDiseaseUploadPhoto(this)">
                  </label>
                  <button type="button" id="odClearPhotoBtn" class="odv4-clear-photo-btn" style="display:none;" onclick="officerDiseaseClearPhoto()" title="Remove attached photo">
                    <i class="fa-solid fa-xmark"></i> Remove
                  </button>
                </div>
              </div>
            </div>

            <!-- Interactive Risk Level Selector -->
            <div style="margin-bottom:14px;">
              <label>Alert Severity / Risk Level *</label>
              <input type="hidden" id="odSeverity" value="High Risk / Critical">
              <div class="odv4-risk-grid" id="odRiskGrid">
                <button type="button" class="odv4-risk-card risk-high active" data-risk="High Risk / Critical" onclick="officerDiseasePickRisk('High Risk / Critical')">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                  <b>High Risk / Critical</b>
                  <small>Pins to #1 on Farmer screen</small>
                </button>
                <button type="button" class="odv4-risk-card risk-mid" data-risk="Moderate Risk" onclick="officerDiseasePickRisk('Moderate Risk')">
                  <i class="fa-solid fa-circle-exclamation"></i>
                  <b>Moderate Risk</b>
                  <small>Active monitoring alert</small>
                </button>
                <button type="button" class="odv4-risk-card risk-low" data-risk="Low Risk / Watch" onclick="officerDiseasePickRisk('Low Risk / Watch')">
                  <i class="fa-solid fa-eye"></i>
                  <b>Low Risk / Watch</b>
                  <small>Early prevention watch</small>
                </button>
                <button type="button" class="odv4-risk-card risk-safe" data-risk="Preventive Advisory" onclick="officerDiseasePickRisk('Preventive Advisory')">
                  <i class="fa-solid fa-shield-heart"></i>
                  <b>Preventive Advisory</b>
                  <small>Routine healthy care</small>
                </button>
              </div>
            </div>

            <div class="odv2-form-grid">
              <div>
                <label>Crop / Plant Name *</label>
                <input type="text" id="odCrop" required list="odCropList" oninput="officerDiseaseUpdatePreview()" placeholder="e.g. Tomato, Mango, Banana, Rice, Cotton">
                <datalist id="odCropList">
                  <option value="Apple"></option>
                  <option value="Arecanut"></option>
                  <option value="Banana"></option>
                  <option value="Chili"></option>
                  <option value="Citrus"></option>
                  <option value="Coffee"></option>
                  <option value="Cotton"></option>
                  <option value="Ginger"></option>
                  <option value="Grapes"></option>
                  <option value="Groundnut"></option>
                  <option value="Maize"></option>
                  <option value="Mango"></option>
                  <option value="Okra"></option>
                  <option value="Onion"></option>
                  <option value="Pomegranate"></option>
                  <option value="Potato"></option>
                  <option value="Rice / Paddy"></option>
                  <option value="Sugarcane"></option>
                  <option value="Tomato"></option>
                  <option value="Wheat"></option>
                </datalist>
              </div>
              <div>
                <label>Disease / Problem Name *</label>
                <input type="text" id="odDisease" required oninput="officerDiseaseUpdatePreview()" placeholder="e.g. Late Blight, Algal Leaf Spot, Powdery Mildew">
              </div>
              <div>
                <label>Send Alert To (Target Farmer) *</label>
                <select id="odTargetFarmer">
                  <option value="">All Farmers (Highlights matching crop growers first)</option>
                </select>
              </div>
              <div style="position:relative;">
                <label>Karnataka District / Place *</label>
                <input type="text" id="odRegion" value="Karnataka" autocomplete="off" placeholder="Start typing district or taluk...">
              </div>
            </div>
            <small id="odPhotoStatus" class="odv4-photo-note"></small>
            <div id="odScanPhotoPicker" class="odv4-scan-picker" style="display:none;"></div>
          </div>

          <!-- Step 2: Amber -->
          <div class="odv2-step step-amber">
            <div class="odv2-step-head">
              <span class="odv2-step-num">2</span>
              <div>
                <h3>What Farmers See on the Plant (Symptoms) *</h3>
                <p>Write simple, clear signs so farmers spot the disease immediately in the field.</p>
              </div>
            </div>
            <div>
              <label>Field Symptoms &amp; Warning Note *</label>
              <textarea id="odSymptoms" required rows="3" placeholder="Example: Dark brown water-soaked patches with yellow halo spreading quickly on lower leaves. Inspect all plants immediately."></textarea>
            </div>
          </div>

          <!-- Step 3: Emerald -->
          <div class="odv2-step step-emerald">
            <div class="odv2-step-head">
              <span class="odv2-step-num">3</span>
              <div>
                <h3>Immediate Treatment &amp; Care Plan</h3>
                <p>Give exact spray dosage, natural remedy, and prevention tips (auto-translates to Kannada when farmer selects Kannada).</p>
              </div>
            </div>
            <div class="odv2-form-grid">
              <div>
                <label>Recommended Spray / Medicine *</label>
                <input type="text" id="odChemical" required placeholder="e.g. Mancozeb 75% WP @ 2.5g per litre water">
              </div>
              <div>
                <label>Natural / Organic Remedy *</label>
                <input type="text" id="odOrganic" required placeholder="e.g. Neem oil 5ml per litre water in evening">
              </div>
              <div>
                <label>Prevention &amp; Field Action *</label>
                <input type="text" id="odCultural" required placeholder="e.g. Remove infected leaves &amp; stop overhead watering">
              </div>
              <div>
                <label>Verified By / Officer Name</label>
                <input type="text" id="odSource" value="Agriculture Officer">
              </div>
            </div>
          </div>

          <div class="odv2-form-foot">
            <span id="odFormHint" class="odv4-form-hint"><i class="fa-solid fa-bolt" style="color:#dc2626"></i> High-Risk alerts pin immediately to the top of Farmer Disease Detection.</span>
            <div style="display:flex;gap:10px;align-items:center;">
              <button type="button" id="odCancelEditBtn" class="odv2-btn-cancel" onclick="officerDiseaseCancelEdit()">Cancel</button>
              <button type="submit" id="odAddBtn" class="odv2-btn-save">
                <i class="fa-solid fa-paper-plane"></i> Publish Disease Alert
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <!-- In-Place Modal: Send Personalized Officer Alert for a Farmer's Leaf Scan -->
    <div id="odScanReviewModal" class="odv4-modal-bg" style="display:none;" onclick="if(event.target===this)officerDiseaseCloseScanModal()">
      <div class="odv4-modal-box">
        <div class="odv4-modal-head">
          <div>
            <span class="odv4-modal-kicker"><i class="fa-solid fa-user-doctor"></i> Targeted Farmer Alert</span>
            <h3 id="odModalTitle">Send Disease Alert to Farmer</h3>
            <small id="odModalSub"></small>
          </div>
          <button type="button" class="odv4-modal-close" onclick="officerDiseaseCloseScanModal()"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <form id="odScanReviewForm" onsubmit="officerDiseaseSubmitScanReview(event)" class="odv4-modal-body">
          <div id="odModalPhotos" class="odv4-modal-photos"></div>
          <div class="odv2-form-grid">
            <div>
              <label>Alert Severity *</label>
              <select id="odRevSeverity" required>
                <option value="High Risk / Critical">High Risk / Critical (Pins to #1)</option>
                <option value="Moderate Risk">Moderate Risk</option>
                <option value="Low Risk / Watch">Low Risk / Watch</option>
                <option value="Preventive / Healthy">Preventive / Healthy</option>
              </select>
            </div>
            <div>
              <label>Verified Disease / Condition *</label>
              <input type="text" id="odRevDisease" required placeholder="e.g. Severe Algal Leaf Spot">
            </div>
          </div>
          <div>
            <label>Officer Urgent Message for This Farmer *</label>
            <textarea id="odRevNote" required rows="3" placeholder="Tell this farmer clearly how serious this is and what to do first today..."></textarea>
          </div>
          <div class="odv2-form-grid">
            <div>
              <label>Recommended Spray / Medicine</label>
              <input type="text" id="odRevChem" placeholder="e.g. Copper Oxychloride 50% WP @ 3g/L">
            </div>
            <div>
              <label>Natural / Organic Remedy</label>
              <input type="text" id="odRevOrg" placeholder="e.g. Neem oil 5ml/L or Pseudomonas 10g/L">
            </div>
          </div>
          <div>
            <label>Prevention Tip</label>
            <input type="text" id="odRevCult" placeholder="e.g. Prune severely affected branches &amp; improve airflow">
          </div>
          <label class="odv4-check-lbl">
            <input type="checkbox" id="odRevUpdateCond" checked>
            Update the diagnosis title inside this farmer's scan history
          </label>
          <div class="odv4-modal-foot">
            <button type="button" class="odv2-btn-cancel" onclick="officerDiseaseCloseScanModal()">Cancel</button>
            <button type="submit" id="odRevSubmitBtn" class="odv4-btn-urgent">
              <i class="fa-solid fa-paper-plane"></i> Send Alert to This Farmer
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

let officerDiseasePollTimer = null;

/* ---------- Navigation & Filters ---------- */
function officerDiseaseSwitchTab(tab) {
  OFFICER_DISEASE_STATE.activeTab = tab;
  document.querySelectorAll("[data-od-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-od-tab") === tab);
  });
  ["advisories", "scans", "add"].forEach(name => {
    const el = document.getElementById("odPane_" + name);
    if (el) el.style.display = name === tab ? "block" : "none";
  });
  if (tab === "scans") {
    officerFetchFarmerScans(false);
  }
  if (tab === "add") {
    officerDiseaseAttachPlace();
  }
}

function officerDiseaseStartNewHighRisk() {
  officerDiseaseCancelEdit();
  officerDiseasePickRisk("High Risk / Critical");
  officerDiseaseSwitchTab("add");
  const inp = document.getElementById("odCrop");
  if (inp) inp.focus();
}

function officerDiseasePickRisk(level) {
  const hid = document.getElementById("odSeverity");
  if (hid) hid.value = level;
  document.querySelectorAll("#odRiskGrid .odv4-risk-card").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-risk") === level);
  });
}

function officerDiseaseUpdatePreview() {
  const img = document.getElementById("odLivePreview");
  const badge = document.getElementById("odPreviewBadge");
  const clearBtn = document.getElementById("odClearPhotoBtn");
  if (!img) return;
  const crop = (document.getElementById("odCrop") || {}).value || "";
  const dis = (document.getElementById("odDisease") || {}).value || "";
  const hasCustom = !!String(OFFICER_DISEASE_STATE.uploadedImageUrl || "").trim();
  img.src = hasCustom ? odWithToken(OFFICER_DISEASE_STATE.uploadedImageUrl) : odPickImage(crop, dis, "");
  if (badge) {
    badge.textContent = hasCustom ? "Actual Photo" : "Default Preview";
    badge.classList.toggle("is-custom", hasCustom);
  }
  if (clearBtn) clearBtn.style.display = hasCustom ? "inline-flex" : "none";
  officerDiseaseRenderScanPhotoPicker();
}

function officerDiseaseClearPhoto() {
  OFFICER_DISEASE_STATE.uploadedImageUrl = "";
  OFFICER_DISEASE_STATE.clearImageFlag = true;
  const inp = document.getElementById("odPhotoFile");
  if (inp) inp.value = "";
  const st = document.getElementById("odPhotoStatus");
  if (st) st.textContent = "Custom photo removed — upload a real leaf photo or save with default preview.";
  officerDiseaseUpdatePreview();
}

function officerDiseaseUseScanPhoto(url) {
  if (!url) return;
  OFFICER_DISEASE_STATE.uploadedImageUrl = url;
  OFFICER_DISEASE_STATE.clearImageFlag = false;
  const st = document.getElementById("odPhotoStatus");
  if (st) st.innerHTML = `<span style="color:#059669;font-weight:700"><i class="fa-solid fa-circle-check"></i> Attached actual farmer-uploaded scan photo.</span>`;
  officerDiseaseUpdatePreview();
}

function officerDiseaseRenderScanPhotoPicker() {
  const box = document.getElementById("odScanPhotoPicker");
  if (!box) return;
  const archived = (OFFICER_DISEASE_STATE.scans || []).filter(s => s.image_url);
  if (!archived.length) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  box.style.display = "block";
  box.innerHTML = `<span class="odv4-picker-lbl"><i class="fa-solid fa-images"></i> Reuse Actual Farmer Scan Photo:</span>` +
    `<div class="odv4-picker-row">` +
    archived.slice(0, 6).map(s => {
      const safeUrl = odEsc(s.image_url).replace(/'/g, "\\'");
      const active = OFFICER_DISEASE_STATE.uploadedImageUrl === s.image_url;
      return `<button type="button" class="odv4-picker-item ${active ? 'active' : ''}" onclick="officerDiseaseUseScanPhoto('${safeUrl}')" title="${odEsc(s.farmer_name)} — ${odEsc(s.crop)} (#${s.id})">
        <img src="${odEsc(odWithToken(s.image_url))}" alt="${odEsc(s.crop)}" onerror="this.style.display='none'">
        <span>${odEsc(s.crop)} #${s.id}</span>
      </button>`;
    }).join("") +
    `</div>`;
}

function officerDiseaseSetFilter(sev) {
  OFFICER_DISEASE_STATE.severityFilter = sev;
  document.querySelectorAll("[data-od-sev]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-od-sev") === sev);
  });
  officerDiseaseRenderCards();
}

function officerDiseaseSetCropFilter(crop) {
  OFFICER_DISEASE_STATE.cropFilter = crop || "all";
  officerDiseaseRenderCards();
}

function officerDiseaseSetScanFilter(f) {
  OFFICER_DISEASE_STATE.scanFilter = f || "all";
  document.querySelectorAll("[data-od-scanf]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-od-scanf") === f);
  });
  officerDiseaseRenderScans();
}

function officerDiseaseAttachPlace() {
  const el = document.getElementById("odRegion");
  if (!el || el._smartPlaceAttached || !window.SmartAgriPlaces || typeof window.SmartAgriPlaces.attach !== "function") return;
  window.SmartAgriPlaces.attach({
    input: el,
    formatValue: (item) => item.name + (item.district && item.district.toLowerCase() !== item.name.toLowerCase() ? ", " + item.district : ""),
    onSelect: () => {}
  });
}

/* ---------- Init & Data Loading ---------- */
async function officerDiseaseInitPage() {
  OFFICER_DISEASE_STATE.lastJson = "";
  OFFICER_DISEASE_STATE.lastScanJson = "";
  OFFICER_DISEASE_STATE.severityFilter = "all";
  OFFICER_DISEASE_STATE.cropFilter = "all";
  OFFICER_DISEASE_STATE.scanFilter = "all";
  OFFICER_DISEASE_STATE.searchQuery = "";
  OFFICER_DISEASE_STATE.editingId = null;
  OFFICER_DISEASE_STATE.uploadedImageUrl = "";
  OFFICER_DISEASE_STATE.clearImageFlag = false;

  officerDiseaseAttachPlace();
  await Promise.all([
    officerFetchDiseaseRecords("", false),
    officerFetchFarmerScans(false),
    officerFetchDiseaseFarmers()
  ]);

  if (officerDiseasePollTimer) clearInterval(officerDiseasePollTimer);
  officerDiseasePollTimer = setInterval(() => {
    const root = document.querySelector(".odv4-wrap");
    if (!root || root.offsetParent === null) return;
    officerFetchDiseaseRecords(OFFICER_DISEASE_STATE.searchQuery, true);
    officerFetchFarmerScans(true);
  }, 3000);

  if (!window._odSyncBound) {
    window._odSyncBound = true;
    window.addEventListener("storage", (ev) => {
      if (ev.key === "sa_disease_updated" || ev.key === "agri_data_updated") {
        const root = document.querySelector(".odv4-wrap");
        if (!root || root.offsetParent === null) return;
        officerFetchFarmerScans(false);
        officerFetchDiseaseRecords(OFFICER_DISEASE_STATE.searchQuery, true);
      }
    });
  }
}

async function officerFetchDiseaseFarmers() {
  try {
    const res = await api("/api/officer/disease/farmers");
    if (res.ok && res.data && Array.isArray(res.data.farmers)) {
      OFFICER_DISEASE_STATE.farmers = res.data.farmers;
      const sel = document.getElementById("odTargetFarmer");
      if (sel) {
        const cur = sel.value;
        sel.innerHTML = `<option value="">All Farmers (Highlights matching crop growers first)</option>` +
          res.data.farmers.map(f =>
            `<option value="${odEsc(f.id)}" data-name="${odEsc(f.name)}">${odEsc(f.name)}${f.location ? " — " + odEsc(f.location) : ""}${f.phone ? " (" + odEsc(f.phone) + ")" : ""}</option>`
          ).join("");
        if (cur) sel.value = cur;
      }
    }
  } catch (e) {}
}

async function officerFetchDiseaseRecords(searchQuery = "", silent = false) {
  const wrap = document.getElementById("officerDiseaseCardsWrap");
  if (!wrap || OFFICER_DISEASE_STATE.isFetching) return;
  OFFICER_DISEASE_STATE.isFetching = true;
  try {
    const sep = searchQuery ? "&" : "?";
    let url = "/api/officer/disease/records" + (searchQuery ? "?q=" + encodeURIComponent(searchQuery) : "") + (searchQuery ? "&" : "?") + "_t=" + Date.now();
    const res = await api(url);
    if (res.status === 401) { window.location.href = "officer-login"; return; }
    if (res.ok && res.data && Array.isArray(res.data.records)) {
      const nextJson = JSON.stringify(res.data.records);
      if (!silent || nextJson !== OFFICER_DISEASE_STATE.lastJson) {
        OFFICER_DISEASE_STATE.lastJson = nextJson;
        OFFICER_DISEASE_STATE.records = res.data.records;
        officerPopulateCropFilter(res.data.crops || []);
        officerDiseaseRenderStats();
        officerDiseaseRenderCards();
      }
    } else if (!silent) {
      wrap.innerHTML = `<div class="odv2-empty"><i class="fa-solid fa-circle-exclamation"></i><h4>Could not load disease guides</h4><p>Please try refreshing the page.</p></div>`;
    }
  } catch (e) {
    if (!silent) {
      wrap.innerHTML = `<div class="odv2-empty"><i class="fa-solid fa-wifi"></i><h4>Connection error</h4><p>Unable to reach the server right now.</p></div>`;
    }
  } finally {
    OFFICER_DISEASE_STATE.isFetching = false;
  }
}

function officerPopulateCropFilter(crops) {
  const sel = document.getElementById("odCropFilter");
  if (!sel) return;
  const cur = OFFICER_DISEASE_STATE.cropFilter;
  sel.innerHTML = `<option value="all">All Crops (${crops.length})</option>` +
    crops.map(c => `<option value="${odEsc(c)}">${odEsc(c)}</option>`).join("");
  if (crops.includes(cur)) sel.value = cur;
}

async function officerFetchFarmerScans(silent = false) {
  const wrap = document.getElementById("officerDiseaseScansWrap");
  try {
    // Fixed endpoint! (previously 404 /api/staff/manage/disease)
    const res = await api("/api/management/disease/records?status=active&_t=" + Date.now());
    if (res.ok && res.data && Array.isArray(res.data.records)) {
      const nextJson = JSON.stringify(res.data.records);
      if (!silent || nextJson !== OFFICER_DISEASE_STATE.lastScanJson) {
        OFFICER_DISEASE_STATE.lastScanJson = nextJson;
        OFFICER_DISEASE_STATE.scans = res.data.records;
        officerDiseaseRenderStats();
        officerDiseaseRenderScans();
      }
    } else if (wrap && !silent) {
      wrap.innerHTML = `<div class="odv2-empty"><i class="fa-solid fa-camera"></i><h4>No farmer scans yet</h4><p>When farmers scan leaves, their reports will appear here automatically.</p></div>`;
    }
  } catch (e) {
    if (wrap && !silent) {
      wrap.innerHTML = `<div class="odv2-empty"><i class="fa-solid fa-camera"></i><h4>Unable to load farmer scans</h4><p>Please check server connection and try again.</p></div>`;
    }
  }
}

function officerDiseaseRenderStats() {
  const recs = OFFICER_DISEASE_STATE.records;
  const scans = OFFICER_DISEASE_STATE.scans;
  const highRisk = recs.filter(r => {
    const s = String(r.severity || "").toLowerCase();
    return s.includes("high") || s.includes("critical") || s.includes("urgent");
  }).length;
  const reviewedScans = scans.filter(s => s.officer_review && s.officer_review.reviewed).length;
  const targetedAdv = recs.filter(r => !!r.target_farmer_id).length;

  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("officerDiseaseStatTotal", recs.length);
  set("officerDiseaseStatHighRisk", highRisk);
  set("officerDiseaseStatScans", scans.length);
  set("officerDiseaseStatSent", reviewedScans + targetedAdv);
  set("odTabCntAdv", recs.length);
  set("odTabCntScans", scans.length);
}

function officerDiseaseSearch(val) {
  OFFICER_DISEASE_STATE.searchQuery = String(val || "").trim();
  officerFetchDiseaseRecords(OFFICER_DISEASE_STATE.searchQuery, false);
}

/* ---------- Render Disease Advisory Cards ---------- */
function officerDiseaseRenderCards() {
  const wrap = document.getElementById("officerDiseaseCardsWrap");
  if (!wrap) return;
  const filter = OFFICER_DISEASE_STATE.severityFilter;
  const cropF = OFFICER_DISEASE_STATE.cropFilter;
  const items = OFFICER_DISEASE_STATE.records.filter(r => {
    if (cropF !== "all" && String(r.crop || "").toLowerCase() !== cropF.toLowerCase()) return false;
    if (filter === "all") return true;
    const s = String(r.severity || "").toLowerCase();
    if (filter === "high") return s.includes("high") || s.includes("critical") || s.includes("urgent");
    if (filter === "moderate") return s.includes("moderate") || s.includes("medium");
    if (filter === "preventive") return s.includes("prevent") || s.includes("low") || s.includes("watch");
    return true;
  });

  if (!items.length) {
    wrap.innerHTML = `
      <div class="odv2-empty">
        <i class="fa-solid fa-leaf"></i>
        <h4>No matching disease alerts found</h4>
        <p>Try another filter or click <b>Send High-Risk Plant Alert</b> to publish a new one.</p>
      </div>`;
    return;
  }

  wrap.innerHTML = items.map(r => {
    const img = odPickImage(r.crop, r.disease, r.image_url);
    const meta = odSeverityMeta(r.severity);
    const safeLabel = odEsc((r.crop || "") + " - " + (r.disease || "")).replace(/'/g, "\\'");
    const targetBadge = r.target_farmer_id
      ? `<span class="odv4-target-badge personal"><i class="fa-solid fa-user-check"></i> ${odEsc(r.target_farmer_name || ("Farmer #" + r.target_farmer_id))}</span>`
      : `<span class="odv4-target-badge all"><i class="fa-solid fa-users"></i> All Farmers</span>`;
    return `
      <article class="odv2-card sev-${meta.cls} ${meta.cls === "high" ? "odv4-pulse-card" : ""}">
        <div class="odv2-card-media">
          <img src="${odEsc(img)}" alt="${odEsc(r.crop)} ${odEsc(r.disease)}" loading="lazy" onerror="this.src='/images/feature-disease-detect.jpg'">
          ${targetBadge}
          <span class="odv2-sev-badge ${meta.cls}"><i class="fa-solid ${meta.icon}"></i> ${odEsc(meta.label)}</span>
        </div>
        <div class="odv2-card-body">
          <div class="odv2-card-top">
            <span class="odv2-crop-pill">${odEsc(r.crop)}</span>
            <span class="odv2-loc"><i class="fa-solid fa-location-dot"></i> ${odEsc(r.region || "Karnataka")}</span>
          </div>
          <h3>${odEsc(r.disease)}</h3>
          <p class="odv2-symp">${odEsc(r.symptoms || "Check leaf spots, yellowing or wilting.")}</p>

          <div class="odv2-rx-box">
            <div class="odv2-rx rx-chem">
              <i class="fa-solid fa-flask"></i>
              <span><b>Spray:</b> ${odEsc(r.chemical_treatment || "Standard fungicide spray")}</span>
            </div>
            <div class="odv2-rx rx-org">
              <i class="fa-solid fa-leaf"></i>
              <span><b>Organic:</b> ${odEsc(r.organic_remedy || "Neem oil 5ml/L water")}</span>
            </div>
          </div>

          <div class="odv2-card-foot">
            <small><i class="fa-regular fa-clock"></i> ${odEsc(odFormatDate(r.updated_at || r.created_at))}</small>
            <div style="display:flex;gap:6px;">
              <button type="button" class="odv4-edit-btn" onclick="officerDiseaseStartEdit(${r.id})" title="Edit & update alert">
                <i class="fa-solid fa-pen"></i> Edit
              </button>
              <button type="button" class="odv2-del-btn" onclick="officerDeleteDiseaseRecord(${r.id}, '${safeLabel}')" title="Delete this alert">
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

/* ---------- Render Farmer Scans (With Direct Alert Action!) ---------- */
function officerDiseaseRenderLiveStrip() {
  const strip = document.getElementById("odLiveScansStrip");
  if (!strip) return;
  const scans = OFFICER_DISEASE_STATE.scans || [];
  if (!scans.length) {
    strip.style.display = "none";
    strip.innerHTML = "";
    return;
  }
  const pending = scans.filter(s => !(s.officer_review && s.officer_review.reviewed));
  const showList = (pending.length ? pending : scans).slice(0, 3);
  strip.style.display = "block";
  strip.innerHTML = `
    <div class="odv4-ls-head">
      <div class="odv4-ls-title">
        <span class="odv4-ls-dot"></span>
        <b>${pending.length ? `${pending.length} New Farmer Leaf Scan${pending.length > 1 ? "s" : ""} Waiting for Review` : "Latest Farmer Leaf Scans"}</b>
        <small>Updated automatically in real time</small>
      </div>
      <button type="button" class="odv4-ls-all" onclick="officerDiseaseSwitchTab('scans')">
        View All Scans (${scans.length}) <i class="fa-solid fa-arrow-right"></i>
      </button>
    </div>
    <div class="odv4-ls-row">
      ${showList.map(s => {
        const imgs = Array.isArray(s.scan_images) && s.scan_images.length ? s.scan_images : (s.image_url ? [s.image_url] : []);
        const rawImg = imgs[0] || "";
        const thumb = rawImg
          ? `<img class="odv4-ls-thumb" src="${odEsc(odWithToken(rawImg))}" alt="${odEsc(s.crop)}" onclick="odOpenPhotoLightbox('${odEsc(rawImg).replace(/'/g, "\\'")}', '${odEsc((s.farmer_name || "Farmer") + " — " + (s.crop || "Crop")).replace(/'/g, "\\'")}')" onerror="this.style.display='none'">`
          : `<div class="odv4-ls-thumb odv4-ls-noimg"><i class="fa-solid fa-leaf"></i></div>`;
        const rev = !!(s.officer_review && s.officer_review.reviewed);
        return `
          <div class="odv4-ls-card">
            ${thumb}
            <div class="odv4-ls-meta">
              <div class="odv4-ls-top">
                <span class="odv2-crop-pill">${odEsc(s.crop || "Crop")}</span>
                <span class="odv4-ls-conf">${odEsc(s.confidence || "—")}</span>
              </div>
              <b>${odEsc(s.condition || "Inspection Needed")}</b>
              <small><i class="fa-solid fa-user"></i> ${odEsc(s.farmer_name || "Farmer")} • ${odEsc(odFormatDate(s.created_at))}</small>
            </div>
            <button type="button" class="${rev ? "odv4-edit-btn" : "odv4-alert-btn"}" onclick="officerDiseaseOpenScanModal(${s.id})">
              <i class="fa-solid ${rev ? "fa-pen-to-square" : "fa-paper-plane"}"></i>
              ${rev ? "Update" : "Alert"}
            </button>
          </div>`;
      }).join("")}
    </div>`;
}

function officerDiseaseRenderScans() {
  officerDiseaseRenderLiveStrip();
  const wrap = document.getElementById("officerDiseaseScansWrap");
  if (!wrap) return;
  const f = OFFICER_DISEASE_STATE.scanFilter;
  const scans = OFFICER_DISEASE_STATE.scans.filter(s => {
    const rev = !!(s.officer_review && s.officer_review.reviewed);
    if (f === "pending") return !rev;
    if (f === "reviewed") return rev;
    return true;
  });

  if (!scans.length) {
    wrap.innerHTML = `
      <div class="odv2-empty">
        <i class="fa-solid fa-camera"></i>
        <h4>No matching farmer scans</h4>
        <p>When farmers scan leaves with the Disease Detector, their reports appear here instantly for your review.</p>
      </div>`;
    return;
  }

  wrap.innerHTML = scans.map(s => {
    const rev = (s.officer_review && s.officer_review.reviewed) ? s.officer_review : null;
    const meta = rev ? odSeverityMeta(rev.severity) : { cls: "mid", label: "Pending Review", icon: "fa-hourglass-half" };
    const scanImgs = Array.isArray(s.scan_images) && s.scan_images.length ? s.scan_images : (s.image_url ? [s.image_url] : []);
    const realImg = scanImgs.length ? odWithToken(scanImgs[0]) : "";
    const rawPrimary = scanImgs.length ? scanImgs[0] : "";
    const safeCap = odEsc(`${s.farmer_name || "Farmer"} — ${s.crop || "Crop"} (${s.condition || ""})`).replace(/'/g, "\\'");
    const conf = s.confidence ? String(s.confidence) : "—";
    const mediaHtml = realImg
      ? `<img src="${odEsc(realImg)}" alt="${odEsc(s.crop || 'Farmer Leaf Scan')}" loading="lazy" style="cursor:zoom-in;" onclick="odOpenPhotoLightbox('${odEsc(rawPrimary).replace(/'/g, "\\'")}', '${safeCap}')" onerror="this.parentElement.classList.add('no-photo');this.remove();">
         <span class="odv4-target-badge real-photo"><i class="fa-solid fa-camera"></i> Actual Farmer Photo${scanImgs.length > 1 ? " (+" + (scanImgs.length - 1) + ")" : ""}</span>`
      : `<div class="odv4-no-photo-box">
           <i class="fa-solid fa-image"></i>
           <b>Older scan — photo not archived</b>
           <small>New farmer scans show the exact uploaded leaf photo here</small>
         </div>
         <span class="odv4-target-badge all"><i class="fa-solid fa-robot"></i> AI: ${odEsc(conf)}</span>`;
    return `
      <article class="odv2-card sev-${meta.cls}">
        <div class="odv2-card-media ${realImg ? '' : 'odv4-media-missing'}">
          ${mediaHtml}
          <span class="odv2-sev-badge ${meta.cls}"><i class="fa-solid ${meta.icon}"></i> ${rev ? "Alert Sent" : "Needs Review"}</span>
        </div>
        <div class="odv2-card-body">
          <div class="odv2-card-top">
            <span class="odv2-crop-pill">${odEsc(s.crop || "Crop")}</span>
            <span class="odv2-loc"><i class="fa-solid fa-user"></i> ${odEsc(s.farmer_name || "Farmer")}</span>
          </div>
          <h3>${odEsc(s.condition || "Inspection Needed")}</h3>
          <p class="odv2-symp">${odEsc(s.symptoms || "Submitted via Farmer Disease Detector.")}</p>

          <div class="odv2-rx-box">
            <div class="odv2-rx rx-org">
              <i class="fa-solid fa-location-dot"></i>
              <span>${odEsc(s.farmer_location || "Karnataka")}${s.farmer_phone && s.farmer_phone !== "—" ? " • " + odEsc(s.farmer_phone) : ""}</span>
            </div>
            ${rev ? `
              <div class="odv4-rev-summary ${meta.cls}">
                <b><i class="fa-solid fa-shield-halved"></i> Officer Alert Sent (${odEsc(rev.severity)})</b>
                <p>${odEsc(rev.officer_note || rev.chemical_treatment || rev.organic_remedy || "Updated for farmer.")}</p>
              </div>
            ` : ""}
          </div>

          <div class="odv2-card-foot">
            <small><i class="fa-regular fa-clock"></i> ${odEsc(odFormatDate(s.created_at))}</small>
            <button type="button" class="${rev ? "odv4-edit-btn" : "odv4-alert-btn"}" onclick="officerDiseaseOpenScanModal(${s.id})">
              <i class="fa-solid ${rev ? "fa-pen-to-square" : "fa-paper-plane"}"></i>
              ${rev ? "Update Alert" : "Send Officer Alert"}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

/* ---------- Photo Upload (with Canvas Fallback) ---------- */
async function officerDiseaseUploadPhoto(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  const status = document.getElementById("odPhotoStatus");
  const prev = document.getElementById("odLivePreview");
  if (status) status.textContent = "Uploading leaf photo...";
  try {
    const fd = new FormData();
    fd.append("image", file);
    const token = (typeof getToken === "function") ? getToken() : "";
    const resp = await fetch("/api/officer/disease/upload-image", {
      method: "POST",
      headers: token ? { "Authorization": "Bearer " + token } : {},
      body: fd
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data.image_url) {
      OFFICER_DISEASE_STATE.uploadedImageUrl = data.image_url;
      OFFICER_DISEASE_STATE.clearImageFlag = false;
      if (prev) prev.src = data.image_url + "?t=" + Date.now();
      officerDiseaseUpdatePreview();
      if (status) status.innerHTML = `<span style="color:#059669;font-weight:700"><i class="fa-solid fa-circle-check"></i> Photo uploaded and ready. Click Update/Publish to save.</span>`;
      return;
    }
  } catch (e) {}
  // Graceful canvas-compressed fallback
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 640;
          const sc = Math.min(1, maxW / img.width);
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * sc);
          c.height = Math.round(img.height * sc);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.78));
        };
        img.onerror = reject;
        img.src = fr.result;
      };
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
    OFFICER_DISEASE_STATE.uploadedImageUrl = dataUrl;
    if (prev) prev.src = dataUrl;
    if (status) status.innerHTML = `<span style="color:#059669;font-weight:700"><i class="fa-solid fa-circle-check"></i> Photo attached.</span>`;
  } catch (err) {
    if (status) status.innerHTML = `<span style="color:#dc2626">Could not attach photo.</span>`;
  }
}

/* ---------- Create / Edit Disease Alert ---------- */
function officerDiseaseStartEdit(id) {
  const rec = OFFICER_DISEASE_STATE.records.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  OFFICER_DISEASE_STATE.editingId = rec.id;
  OFFICER_DISEASE_STATE.uploadedImageUrl = rec.image_url || "";
  OFFICER_DISEASE_STATE.clearImageFlag = false;
  officerDiseaseSwitchTab("add");

  const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v == null ? "" : v; };
  setV("odCrop", rec.crop || "");
  setV("odDisease", rec.disease || "");
  setV("odRegion", rec.region || "Karnataka");
  setV("odSymptoms", rec.symptoms || "");
  setV("odChemical", rec.chemical_treatment || "");
  setV("odOrganic", rec.organic_remedy || "");
  setV("odCultural", rec.cultural_practice || "");
  setV("odSource", rec.source || "Agriculture Officer");
  setV("odTargetFarmer", rec.target_farmer_id ? String(rec.target_farmer_id) : "");
  officerDiseasePickRisk(rec.severity || "Moderate Risk");
  officerDiseaseUpdatePreview();

  const heading = document.getElementById("odFormHeading");
  const tabLbl = document.getElementById("odAddTabLabel");
  const btn = document.getElementById("odAddBtn");
  const hint = document.getElementById("odFormHint");
  if (heading) heading.textContent = `Editing Alert #${rec.id}: ${rec.crop} — ${rec.disease}`;
  if (tabLbl) tabLbl.textContent = "Editing Alert";
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update &amp; Sync Alert`;
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#0284c7"></i> Updating alert <b>#${rec.id}</b> — saves immediately to Farmer Disease Detection.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function officerDiseaseCancelEdit() {
  OFFICER_DISEASE_STATE.editingId = null;
  OFFICER_DISEASE_STATE.uploadedImageUrl = "";
  OFFICER_DISEASE_STATE.clearImageFlag = false;
  const form = document.getElementById("officerAddDiseaseForm");
  if (form) form.reset();
  officerDiseasePickRisk("High Risk / Critical");
  const reg = document.getElementById("odRegion");
  if (reg) reg.value = "Karnataka";
  const ps = document.getElementById("odPhotoStatus");
  if (ps) ps.textContent = "";
  officerDiseaseUpdatePreview();

  const heading = document.getElementById("odFormHeading");
  const tabLbl = document.getElementById("odAddTabLabel");
  const btn = document.getElementById("odAddBtn");
  const hint = document.getElementById("odFormHint");
  if (heading) heading.textContent = "Crop, Disease & Target Farmer";
  if (tabLbl) tabLbl.textContent = "Add / Send Alert";
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Disease Alert`;
  if (hint) hint.innerHTML = `<i class="fa-solid fa-bolt" style="color:#dc2626"></i> High-Risk alerts pin immediately to the top of Farmer Disease Detection.`;
}

async function officerSaveDiseaseRecord(e) {
  e.preventDefault();
  const addBtn = document.getElementById("odAddBtn");
  const get = (id) => ((document.getElementById(id) || {}).value || "").trim();
  const crop = get("odCrop");
  const disease = get("odDisease");
  const severity = get("odSeverity") || "High Risk / Critical";
  const region = get("odRegion") || "Karnataka";
  const symptoms = get("odSymptoms");
  const chemical_treatment = get("odChemical");
  const organic_remedy = get("odOrganic");
  const cultural_practice = get("odCultural");
  const source = get("odSource") || "Agriculture Officer";
  const tfSel = document.getElementById("odTargetFarmer");
  const target_farmer_id = tfSel && tfSel.value ? Number(tfSel.value) : null;
  const target_farmer_name = (tfSel && tfSel.value && tfSel.selectedOptions[0])
    ? (tfSel.selectedOptions[0].getAttribute("data-name") || tfSel.selectedOptions[0].textContent.split(" — ")[0])
    : "";

  if (!crop || !disease || !symptoms || !chemical_treatment || !organic_remedy || !cultural_practice) {
    if (typeof toast === "function") toast("error", "Please fill all required (*) disease, symptom, and treatment fields.");
    return;
  }

  const payload = {
    crop,
    disease,
    severity,
    region,
    symptoms,
    chemical_treatment,
    organic_remedy,
    cultural_practice,
    source,
    image_url: OFFICER_DISEASE_STATE.uploadedImageUrl || "",
    clear_image: !!OFFICER_DISEASE_STATE.clearImageFlag,
    target_farmer_id,
    target_farmer_name
  };

  const isEdit = !!OFFICER_DISEASE_STATE.editingId;
  if (addBtn) {
    addBtn.disabled = true;
    addBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`;
  }
  try {
    const endpoint = isEdit ? `/api/officer/disease/records/${OFFICER_DISEASE_STATE.editingId}` : "/api/officer/disease/records";
    const res = await api(endpoint, { method: isEdit ? "PUT" : "POST", body: JSON.stringify(payload) });
    if (res.ok) {
      odEmitSync();
      if (typeof toast === "function") toast("success", (res.data && res.data.message) || "Disease alert synced to Farmers!");
      officerDiseaseCancelEdit();
      OFFICER_DISEASE_STATE.lastJson = "";
      officerDiseaseSwitchTab("advisories");
      await officerFetchDiseaseRecords("", false);
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not save disease alert.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while saving disease alert.");
  } finally {
    if (addBtn) {
      addBtn.disabled = false;
      addBtn.innerHTML = OFFICER_DISEASE_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update &amp; Sync Alert`
        : `<i class="fa-solid fa-paper-plane"></i> Publish Disease Alert`;
    }
  }
}

async function officerDeleteDiseaseRecord(id, label) {
  if (!confirm(`Delete the disease alert for "${label}"?`)) return;
  try {
    const res = await api(`/api/officer/disease/records/${id}`, { method: "DELETE" });
    if (res.ok) {
      odEmitSync();
      if (typeof toast === "function") toast("success", (res.data && res.data.message) || "Deleted successfully.");
      OFFICER_DISEASE_STATE.lastJson = "";
      await officerFetchDiseaseRecords(OFFICER_DISEASE_STATE.searchQuery, false);
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Delete failed.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while deleting.");
  }
}

/* ---------- Targeted Farmer Scan Review Modal ---------- */
function officerDiseaseOpenScanModal(scanId) {
  const s = OFFICER_DISEASE_STATE.scans.find(x => Number(x.id) === Number(scanId));
  if (!s) return;
  OFFICER_DISEASE_STATE.activeScan = s;
  const rev = (s.officer_review && s.officer_review.reviewed) ? s.officer_review : null;

  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v == null ? "" : v; };
  document.getElementById("odModalTitle").textContent = `Alert ${s.farmer_name || "Farmer"} — ${s.crop || "Crop"}`;
  document.getElementById("odModalSub").textContent = `Scan #${s.id} • AI detected: ${s.condition || "Unknown"} (${s.confidence || "—"}) • ${s.farmer_location || "Karnataka"}`;
  const mp = document.getElementById("odModalPhotos");
  if (mp) {
    const scanImgs = Array.isArray(s.scan_images) && s.scan_images.length ? s.scan_images : (s.image_url ? [s.image_url] : []);
    if (scanImgs.length) {
      mp.innerHTML = scanImgs.map((u, idx) =>
        `<div class="odv4-mp-card" onclick="odOpenPhotoLightbox('${odEsc(u).replace(/'/g, "\\'")}', 'Farmer Photo ${idx + 1} — ${odEsc(s.crop || "Crop").replace(/'/g, "\\'")}')">
           <img src="${odEsc(odWithToken(u))}" alt="Farmer Leaf Photo ${idx + 1}">
           <span><i class="fa-solid fa-magnifying-glass-plus"></i> Farmer Photo ${idx + 1} (Tap to zoom)</span>
         </div>`
      ).join("");
    } else {
      mp.innerHTML = `<div class="odv4-mp-empty"><i class="fa-solid fa-image"></i> Older scan #${s.id} was submitted before photo archiving was enabled. All new farmer scans show the exact uploaded leaf photo here.</div>`;
    }
  }
  setV("odRevSeverity", (rev && rev.severity) || "High Risk / Critical");
  setV("odRevDisease", (rev && rev.verified_disease) || s.condition || "");
  setV("odRevNote", (rev && rev.officer_note) || "");
  setV("odRevChem", (rev && rev.chemical_treatment) || "");
  setV("odRevOrg", (rev && rev.organic_remedy) || "");
  setV("odRevCult", (rev && rev.cultural_practice) || "");

  document.getElementById("odScanReviewModal").style.display = "flex";
}

function officerDiseaseCloseScanModal() {
  const m = document.getElementById("odScanReviewModal");
  if (m) m.style.display = "none";
  OFFICER_DISEASE_STATE.activeScan = null;
}

async function officerDiseaseSubmitScanReview(e) {
  e.preventDefault();
  const s = OFFICER_DISEASE_STATE.activeScan;
  if (!s) return;
  const btn = document.getElementById("odRevSubmitBtn");
  const get = (id) => ((document.getElementById(id) || {}).value || "").trim();
  const payload = {
    severity: get("odRevSeverity") || "High Risk / Critical",
    verified_disease: get("odRevDisease"),
    officer_note: get("odRevNote"),
    chemical_treatment: get("odRevChem"),
    organic_remedy: get("odRevOrg"),
    cultural_practice: get("odRevCult"),
    update_condition: !!(document.getElementById("odRevUpdateCond") && document.getElementById("odRevUpdateCond").checked)
  };
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Sending...`; }
  try {
    const res = await api(`/api/officer/disease/scans/${s.id}/review`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      odEmitSync();
      if (typeof toast === "function") toast("success", (res.data && res.data.message) || "Alert sent directly to this farmer!");
      officerDiseaseCloseScanModal();
      OFFICER_DISEASE_STATE.lastScanJson = "";
      await officerFetchFarmerScans(false);
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Failed to send alert.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while sending alert.");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Send Alert to This Farmer`; }
  }
}

window.officerDiseasePage = officerDiseasePage;
window.officerDiseaseInitPage = officerDiseaseInitPage;
window.officerDiseaseSearch = officerDiseaseSearch;
window.officerDiseaseSetFilter = officerDiseaseSetFilter;
window.officerDiseaseSetCropFilter = officerDiseaseSetCropFilter;
window.officerDiseaseSetScanFilter = officerDiseaseSetScanFilter;
window.officerDiseaseSwitchTab = officerDiseaseSwitchTab;
window.officerDiseaseStartNewHighRisk = officerDiseaseStartNewHighRisk;
window.officerDiseasePickRisk = officerDiseasePickRisk;
window.officerDiseaseUpdatePreview = officerDiseaseUpdatePreview;
window.officerDiseaseUploadPhoto = officerDiseaseUploadPhoto;
window.officerDiseaseStartEdit = officerDiseaseStartEdit;
window.officerDiseaseCancelEdit = officerDiseaseCancelEdit;
window.officerSaveDiseaseRecord = officerSaveDiseaseRecord;
window.officerDeleteDiseaseRecord = officerDeleteDiseaseRecord;
window.odOpenPhotoLightbox = odOpenPhotoLightbox;
window.officerDiseaseClearPhoto = officerDiseaseClearPhoto;
window.officerDiseaseUseScanPhoto = officerDiseaseUseScanPhoto;
window.officerDiseaseOpenScanModal = officerDiseaseOpenScanModal;
window.officerDiseaseCloseScanModal = officerDiseaseCloseScanModal;
window.officerDiseaseSubmitScanReview = officerDiseaseSubmitScanReview;
