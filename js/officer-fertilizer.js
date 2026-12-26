/* =====================================================================
   SMART AGRICULTURE - OFFICER FERTILIZER GUIDE (Farmer-Synced v2)
   =====================================================================
   - Replaces generic management table for Officer ONLY (Admin untouched).
   - Attractive teal/emerald real-photo design matching Farmer page.
   - All exact Farmer Fertilizer Guide fields with real Crop Photo upload,
     Edit, Delete, and automatic first-position sync to Farmer page.
   - Preserves 100% of existing backend connections:
       GET    /api/officer/info
       POST   /api/officer/info  (category: "Fertilizer Guide")
       PUT    /api/officer/info/<id>
       DELETE /api/officer/info/<id>
       POST   /api/officer/crop-advice/upload-image (+ JPEG fallback)
   ===================================================================== */

const OFFICER_FERT_STATE = {
  guides: [],
  uploadedImageUrl: "",
  activeTab: "add",
  search: "",
  categoryFilter: "ALL",
  editingId: null
};

function ofgEmitSync(id) {
  try {
    localStorage.setItem("sa_fert_updated", JSON.stringify({ id: id || null, ts: Date.now() }));
    localStorage.setItem("agri_data_updated", Date.now().toString());
  } catch (e) {}
}

const OFG_CATEGORIES = [
  "Cereals & Millets",
  "Commercial & Cash Crops",
  "Floriculture",
  "Horticulture & Fruits",
  "Oilseeds",
  "Plantation Crops",
  "Pulses & Legumes",
  "Spices & Condiments",
  "Vegetables"
];

function ofgEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function ofgFmtDate(ts) {
  if (!ts) return "Recent";
  return String(ts).slice(0, 16).replace("T", " ");
}

function ofgCompressImage(file, maxW = 720, quality = 0.8) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / (img.width || maxW));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(String(e.target.result || ""));
      img.src = e.target.result;
    };
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

function officerFertilizerPage() {
  const catOptions = OFG_CATEGORIES.map(c => `<option value="${ofgEsc(c)}">${ofgEsc(c)}</option>`).join("");
  return `
    <div class="ofgv2-wrap">
      <!-- Real Photographic Teal/Emerald Hero Banner -->
      <section class="ofgv2-hero">
        <div class="ofgv2-hero-inner">
          <span class="ofgv2-hero-badge"><span class="ofgv2-dot"></span> Simple Fertilizer &amp; Nutrient Publisher</span>
          <h1>Fertilizer &amp; <span>Treatment Guide</span></h1>
          <p>Add crop-specific NPK dosages, seed varieties, sowing times, and photos. Newly added guides appear <b>first</b> at the top of the Farmer Fertilizer Guide.</p>
        </div>
      </section>

      <!-- 4 Color-Coded Live Stat Cards -->
      <div class="ofgv2-stats">
        <div class="ofgv2-stat st-teal">
          <div class="ofgv2-stat-ico"><i class="fa-solid fa-flask-vial"></i></div>
          <div><small>Published Guides</small><h3 id="ofgStatTotal">0</h3></div>
        </div>
        <div class="ofgv2-stat st-emerald">
          <div class="ofgv2-stat-ico"><i class="fa-solid fa-leaf"></i></div>
          <div><small>NPK Plans Ready</small><h3 id="ofgStatNpk">0</h3></div>
        </div>
        <div class="ofgv2-stat st-sky">
          <div class="ofgv2-stat-ico"><i class="fa-solid fa-layer-group"></i></div>
          <div><small>Categories</small><h3 id="ofgStatCats">${OFG_CATEGORIES.length}</h3></div>
        </div>
        <div class="ofgv2-stat st-amber">
          <div class="ofgv2-stat-ico"><i class="fa-solid fa-bolt"></i></div>
          <div><small>Farmer Sync</small><h3 style="font-size:1.05rem;">First on Top</h3></div>
        </div>
      </div>

      <!-- 2 Clean Interactive Tabs -->
      <div class="ofgv2-tabs">
        <button type="button" class="ofgv2-tab tab-add active" data-ofg-tab="add" onclick="ofgSwitchTab('add')">
          <i class="fa-solid fa-circle-plus"></i> Add Fertilizer Guide
        </button>
        <button type="button" class="ofgv2-tab" data-ofg-tab="list" onclick="ofgSwitchTab('list')">
          <i class="fa-solid fa-box-archive"></i> Published Guides
          <span class="ofgv2-tab-cnt" id="ofgTabCnt">0</span>
        </button>
      </div>

      <!-- TAB 1: Add / Edit Fertilizer Guide (Exact Farmer Format) -->
      <div id="ofgPane_add" class="ofgv2-pane">
        <form id="ofgForm" class="ofgv2-builder" onsubmit="ofgSubmit(event)">
          <!-- Step 1: Teal -->
          <div class="ofgv2-step step-teal">
            <div class="ofgv2-step-head">
              <span class="ofgv2-step-num">1</span>
              <div>
                <h3>Crop Name, Photo &amp; Variety *</h3>
                <p>Matches the exact top card in the Farmer Fertilizer &amp; Treatment Guide.</p>
              </div>
            </div>
            <div class="ofgv2-form-photo">
              <div class="ofgv2-photo-box">
                <label class="ofgv2-lbl">Crop Photo *</label>
                <div class="ofgv2-photo-prev" id="ofgPhotoPrev">
                  <i class="fa-solid fa-cloud-arrow-up"></i>
                  <span>Upload crop photo</span>
                </div>
                <input type="file" id="ofgPhotoInput" accept="image/jpeg,image/png,image/webp" required onchange="ofgHandlePhoto(this)" class="ofgv2-file">
                <small id="ofgPhotoStatus" class="ofgv2-muted">JPG, PNG or WEBP required</small>
              </div>
              <div class="ofgv2-stack">
                <div class="ofgv2-two">
                  <div>
                    <label class="ofgv2-lbl">Crop Name *</label>
                    <input type="text" id="ofgCrop" required class="ofgv2-input" placeholder="e.g. Paddy / Rice, Maize, Tomato">
                  </div>
                  <div>
                    <label class="ofgv2-lbl">Category *</label>
                    <select id="ofgCategory" required class="ofgv2-select">
                      <option value="">Select Category...</option>
                      ${catOptions}
                    </select>
                  </div>
                </div>
                <div class="ofgv2-two">
                  <div>
                    <label class="ofgv2-lbl">Seed / Variety Name *</label>
                    <input type="text" id="ofgVariety" required class="ofgv2-input" placeholder="e.g. BPT 5204 (Samba Mahsuri)">
                  </div>
                  <div>
                    <label class="ofgv2-lbl">Recommended Soils *</label>
                    <input type="text" id="ofgSoils" required class="ofgv2-input" placeholder="e.g. Clay Loam, Alluvial, Black Soil">
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Step 2: Color-Coded NPK Dosage (Emerald / Amber / Purple) -->
          <div class="ofgv2-step step-sky">
            <div class="ofgv2-step-head">
              <span class="ofgv2-step-num">2</span>
              <div>
                <h3>NPK Nutrient Dosage (kg/ha) *</h3>
                <p>Shown as the exact green (N), orange (P), and purple (K) badges on the Farmer page.</p>
              </div>
            </div>
            <div class="ofgv2-npk-grid">
              <div class="ofgv2-npk npk-n">
                <span class="ofgv2-npk-pill">N</span>
                <div style="flex:1;">
                  <label class="ofgv2-lbl">Nitrogen (kg/ha) *</label>
                  <input type="number" id="ofgN" required min="0" step="1" class="ofgv2-input" placeholder="e.g. 120">
                  <small>Green Leaves &amp; Height</small>
                </div>
              </div>
              <div class="ofgv2-npk npk-p">
                <span class="ofgv2-npk-pill">P</span>
                <div style="flex:1;">
                  <label class="ofgv2-lbl">Phosphorus (kg/ha) *</label>
                  <input type="number" id="ofgP" required min="0" step="1" class="ofgv2-input" placeholder="e.g. 60">
                  <small>Strong Roots &amp; Flowers</small>
                </div>
              </div>
              <div class="ofgv2-npk npk-k">
                <span class="ofgv2-npk-pill">K</span>
                <div style="flex:1;">
                  <label class="ofgv2-lbl">Potassium (kg/ha) *</label>
                  <input type="number" id="ofgK" required min="0" step="1" class="ofgv2-input" placeholder="e.g. 60">
                  <small>Big Grains &amp; Fruit Strength</small>
                </div>
              </div>
            </div>
          </div>

          <!-- Step 3: Duration, Yield, Spacing & Timing (Amber) -->
          <div class="ofgv2-step step-amber">
            <div class="ofgv2-step-head">
              <span class="ofgv2-step-num">3</span>
              <div>
                <h3>Growth, Spacing &amp; Farm Schedule *</h3>
                <p>Shown cleanly in the Farmer schedule &amp; variety details card.</p>
              </div>
            </div>
            <div class="ofgv2-three">
              <div>
                <label class="ofgv2-lbl">Growth Duration *</label>
                <input type="text" id="ofgDuration" required class="ofgv2-input" placeholder="e.g. 140–150 days (Medium-Late)">
              </div>
              <div>
                <label class="ofgv2-lbl">Yield Potential *</label>
                <input type="text" id="ofgYield" required class="ofgv2-input" placeholder="e.g. 52–62 quintals/ha">
              </div>
              <div>
                <label class="ofgv2-lbl">Plant Spacing *</label>
                <input type="text" id="ofgSpacing" required class="ofgv2-input" placeholder="e.g. 20 cm × 15 cm">
              </div>
              <div>
                <label class="ofgv2-lbl">Best Time to Sow *</label>
                <input type="text" id="ofgSow" required class="ofgv2-input" placeholder="e.g. May 25 – Jun 25">
              </div>
              <div>
                <label class="ofgv2-lbl">Harvest Time *</label>
                <input type="text" id="ofgHarvest" required class="ofgv2-input" placeholder="e.g. Oct 25 – Dec 15">
              </div>
              <div>
                <label class="ofgv2-lbl">Organic Alternative *</label>
                <input type="text" id="ofgOrganic" required class="ofgv2-input" placeholder="e.g. FYM 10 t/ha + Azospirillum + PSB">
              </div>
            </div>
            <div class="ofgv2-two" style="margin-top:12px;">
              <div>
                <label class="ofgv2-lbl">Safety Tip / Caution *</label>
                <input type="text" id="ofgCaution" required class="ofgv2-input" placeholder="e.g. Avoid excess nitrogen; apply in moist soil">
              </div>
              <div>
                <label class="ofgv2-lbl">Simple Summary / Application Notes *</label>
                <input type="text" id="ofgNotes" required class="ofgv2-input" placeholder="e.g. Split N into basal + 30 &amp; 60 DAS">
              </div>
            </div>
          </div>

          <!-- Step 4: Manual 5-Step Crop Schedule (All Required) -->
          <div class="ofgv2-step step-teal">
            <div class="ofgv2-step-head">
              <span class="ofgv2-step-num">4</span>
              <div>
                <h3>Manual 5-Step Crop Schedule (All * Required)</h3>
                <p>Fill every stage manually so the Farmer sees your exact complete plan.</p>
              </div>
            </div>
            <div class="ofgv2-stack">
              <div>
                <label class="ofgv2-lbl">1. Land Prep &amp; Basal Dose (Day 0) *</label>
                <textarea id="ofgStage1" required rows="2" class="ofgv2-textarea" placeholder="Water, fertilizer, weed &amp; pest care at sowing / transplanting"></textarea>
              </div>
              <div>
                <label class="ofgv2-lbl">2. Early Vegetative Growth (25–30 DAS) *</label>
                <textarea id="ofgStage2" required rows="2" class="ofgv2-textarea" placeholder="Top-dress fertilizer, weeding &amp; irrigation guidance"></textarea>
              </div>
              <div>
                <label class="ofgv2-lbl">3. Flowering / Panicle Initiation (50–60 DAS) *</label>
                <textarea id="ofgStage3" required rows="2" class="ofgv2-textarea" placeholder="Critical water, NPK top-dress &amp; disease prevention"></textarea>
              </div>
              <div>
                <label class="ofgv2-lbl">4. Grain / Fruit Filling (75–95 DAS) *</label>
                <textarea id="ofgStage4" required rows="2" class="ofgv2-textarea" placeholder="Foliar spray, moisture &amp; pest monitoring"></textarea>
              </div>
              <div>
                <label class="ofgv2-lbl">5. Ripening &amp; Harvesting *</label>
                <textarea id="ofgStage5" required rows="2" class="ofgv2-textarea" placeholder="When to stop water and exact harvest maturity signs"></textarea>
              </div>
            </div>
            <div class="ofgv2-foot">
              <span class="ofgv2-muted" id="ofgHint"><i class="fa-solid fa-circle-check" style="color:#0d9488"></i> All * fields are compulsory. Newly saved guides appear <b>#1 first</b> on the Farmer page.</span>
              <div style="display:flex;gap:10px;align-items:center;">
                <button type="button" id="ofgCancelBtn" style="display:none;" class="odv2-btn-cancel" onclick="ofgCancelEdit()">Cancel Edit</button>
                <button type="submit" id="ofgSaveBtn" class="ofgv2-btn-save">
                  <i class="fa-solid fa-paper-plane"></i> Publish Fertilizer Guide
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <!-- TAB 2: Published Guides (Clean Visual Cards — Zero Raw JSON) -->
      <div id="ofgPane_list" class="ofgv2-pane" style="display:none;">
        <div class="ofgv2-toolbar">
          <div class="ofgv2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="ofgSearch" placeholder="Search crop, category, variety or NPK..." oninput="ofgFilter(this.value)">
          </div>
          <select id="ofgCatFilter" class="ofgv2-select" style="width:auto;min-width:190px;height:40px;border-radius:999px;" onchange="ofgSetCatFilter(this.value)">
            <option value="ALL">All Categories</option>
            ${catOptions}
          </select>
          <button type="button" class="ofgv2-btn-ref" onclick="ofgLoadGuides()">
            <i class="fa-solid fa-rotate"></i> Refresh
          </button>
        </div>
        <div id="ofgListWrap" class="ofgv2-grid"></div>
      </div>
    </div>
  `;
}

function ofgSwitchTab(tab) {
  OFFICER_FERT_STATE.activeTab = tab;
  document.querySelectorAll("[data-ofg-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-ofg-tab") === tab);
  });
  ["add", "list"].forEach(name => {
    const el = document.getElementById("ofgPane_" + name);
    if (el) el.style.display = name === tab ? "block" : "none";
  });
  if (tab === "list") ofgLoadGuides();
}

async function ofgHandlePhoto(input) {
  const prev = document.getElementById("ofgPhotoPrev");
  const st = document.getElementById("ofgPhotoStatus");
  const file = input && input.files && input.files[0];
  if (!file) {
    OFFICER_FERT_STATE.uploadedImageUrl = "";
    if (prev) prev.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i><span>Upload crop photo</span>`;
    if (st) st.textContent = "JPG, PNG or WEBP required";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => { if (prev) prev.innerHTML = `<img src="${e.target.result}" alt="Crop preview">`; };
  reader.readAsDataURL(file);

  if (st) st.textContent = "Preparing photo...";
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
      OFFICER_FERT_STATE.uploadedImageUrl = data.image_url;
      if (st) st.innerHTML = `<span style="color:#059669;font-weight:700;"><i class="fa-solid fa-circle-check"></i> Photo ready</span>`;
      return;
    }
  } catch (e) {}
  const dataUrl = await ofgCompressImage(file, 720, 0.8);
  if (dataUrl) {
    OFFICER_FERT_STATE.uploadedImageUrl = dataUrl;
    if (st) st.innerHTML = `<span style="color:#059669;font-weight:700;"><i class="fa-solid fa-circle-check"></i> Photo ready</span>`;
  } else {
    OFFICER_FERT_STATE.uploadedImageUrl = "";
    if (st) st.innerHTML = `<span style="color:#dc2626;font-weight:700;">Could not read photo</span>`;
  }
}

async function officerFertilizerInitPage() {
  await ofgLoadGuides();
}

async function ofgLoadGuides() {
  try {
    const res = await api("/api/officer/info");
    const all = (res.ok && res.data && Array.isArray(res.data.info)) ? res.data.info : [];
    const list = all.filter(r => ["Fertilizer Guide", "Fertilizer & Nutrient Guide", "fertilizer"].includes(r.category));
    OFFICER_FERT_STATE.guides = list;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("ofgStatTotal", list.length);
    set("ofgStatNpk", list.length);
    set("ofgTabCnt", list.length);
    ofgRenderList();
  } catch (e) {}
}

function ofgFilter(val) {
  OFFICER_FERT_STATE.search = String(val || "").trim().toLowerCase();
  ofgRenderList();
}

function ofgSetCatFilter(cat) {
  OFFICER_FERT_STATE.categoryFilter = cat || "ALL";
  ofgRenderList();
}

function ofgRenderList() {
  const wrap = document.getElementById("ofgListWrap");
  if (!wrap) return;
  const q = OFFICER_FERT_STATE.search;
  const catF = OFFICER_FERT_STATE.categoryFilter || "ALL";
  const list = OFFICER_FERT_STATE.guides.filter(r => {
    let m = {};
    try { m = JSON.parse(r.content || "{}"); } catch (e) {}
    if (catF !== "ALL" && String(m.category || "") !== catF) return false;
    if (!q) return true;
    return (String(r.title || "") + " " + String(r.content || "")).toLowerCase().includes(q);
  });
  if (!list.length) {
    wrap.innerHTML = `<div class="ofgv2-empty"><img src="/images/agrismart-fertilizer.jpg" alt="Fertilizer"><div><h3>No matching fertilizer guides</h3><p>Try clearing the filter or add a new guide in the "Add Fertilizer Guide" tab.</p></div></div>`;
    return;
  }
  wrap.innerHTML = list.map((r, idx) => {
    let m = {};
    try { m = JSON.parse(r.content || "{}"); } catch (e) { m = { notes: r.content }; }
    const cropNm = m.crop_name || m.crop || r.title;
    const catNm = m.category || "Fertilizer Guide";
    const img = m.image_url || "/images/agrismart-fertilizer.jpg";
    const nV = m.N != null ? m.N : "—";
    const pV = m.P != null ? m.P : "—";
    const kV = m.K != null ? m.K : "—";
    const stepCount = Array.isArray(m.stages) ? m.stages.length : 0;
    return `
      <article class="ofgv2-card" style="overflow:hidden;min-width:0;">
        <div class="ofgv2-card-media" style="position:relative;width:100%;height:178px;max-height:178px;overflow:hidden;background:#e2e8f0;border-bottom:1px solid #e2e8f0;">
          <img src="${ofgEsc(img)}" alt="${ofgEsc(cropNm)}" style="width:100%;height:100%;max-width:100%;max-height:178px;object-fit:cover;object-position:center;display:block;" onerror="this.src='/images/agrismart-fertilizer.jpg'">
          <span class="ofgv2-cat-badge">${ofgEsc(catNm)}</span>
          <span class="ofgv2-rank-pill">${idx === 0 ? "★ #1 ON FARMER" : "#" + (idx + 1)}</span>
        </div>
        <div class="ofgv2-card-body">
          <div class="ofgv2-card-top">
            <b>${ofgEsc(cropNm)}</b>
            <div style="display:flex;gap:6px;">
              <button type="button" class="ocav2-edit-btn" onclick="ofgStartEdit(${r.id})" title="Edit"><i class="fa-solid fa-pen"></i> Edit</button>
              <button type="button" class="odv2-del-btn" onclick="ofgDelete(${r.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
            </div>
          </div>
          ${m.variety ? `<small class="ofgv2-var"><i class="fa-solid fa-seedling"></i> ${ofgEsc(m.variety)}</small>` : ""}
          <div class="ofgv2-npk-chips">
            <span class="c-n">N: ${ofgEsc(nV)} kg</span>
            <span class="c-p">P: ${ofgEsc(pV)} kg</span>
            <span class="c-k">K: ${ofgEsc(kV)} kg</span>
            ${stepCount ? `<span class="c-st"><i class="fa-solid fa-list-check"></i> ${stepCount} Steps</span>` : ""}
          </div>
          <div class="ofgv2-meta">
            ${m.duration ? `<span><i class="fa-regular fa-clock"></i> ${ofgEsc(m.duration)}</span>` : ""}
            ${m.yield_potential ? `<span><i class="fa-solid fa-chart-line"></i> ${ofgEsc(m.yield_potential)}</span>` : ""}
            ${m.spacing ? `<span><i class="fa-solid fa-ruler-combined"></i> ${ofgEsc(m.spacing)}</span>` : ""}
          </div>
          <p class="ofgv2-note">${ofgEsc(m.notes || m.dosage || "")}</p>
          <div class="ofgv2-date"><i class="fa-solid fa-circle-check" style="color:#059669"></i> Live on Farmer Page • ${ofgEsc(ofgFmtDate(r.updated_at || r.created_at))}</div>
        </div>
      </article>`;
  }).join("");
}

async function ofgSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("ofgSaveBtn");
  const get = (id) => (document.getElementById(id).value || "").trim();
  const crop_name = get("ofgCrop");
  const category = get("ofgCategory");
  const variety = get("ofgVariety");
  const recommended_soils = get("ofgSoils");
  const N = Number(get("ofgN"));
  const P = Number(get("ofgP"));
  const K = Number(get("ofgK"));
  const duration = get("ofgDuration");
  const yield_potential = get("ofgYield");
  const spacing = get("ofgSpacing");
  const sowing_time = get("ofgSow");
  const harvest_time = get("ofgHarvest");
  const organic_alternatives = get("ofgOrganic");
  const caution = get("ofgCaution");
  const notes = get("ofgNotes");
  const s1 = get("ofgStage1"), s2 = get("ofgStage2"), s3 = get("ofgStage3"), s4 = get("ofgStage4"), s5 = get("ofgStage5");
  const image_url = OFFICER_FERT_STATE.uploadedImageUrl || "";

  if (!crop_name || !category || !variety || !recommended_soils || !duration || !yield_potential || !spacing || !sowing_time || !harvest_time || !organic_alternatives || !caution || !notes || !s1 || !s2 || !s3 || !s4 || !s5) {
    if (typeof toast === "function") toast("error", "Please fill ALL required (*) fields including all 5 schedule steps.");
    return;
  }
  if (!image_url) {
    if (typeof toast === "function") toast("error", "Please upload a crop photo first.");
    return;
  }

  const stages = [
    { stage: "1. Land Prep & Basal Dose", timing: "Day 0 (At Sowing)", fertilizer: s1, note: s1 },
    { stage: "2. Early Vegetative Growth", timing: "25–30 Days After Sowing", fertilizer: s2, note: s2 },
    { stage: "3. Flowering / Panicle Initiation", timing: "50–60 Days After Sowing", fertilizer: s3, note: s3 },
    { stage: "4. Grain / Fruit Filling", timing: "75–95 Days After Sowing", fertilizer: s4, note: s4 },
    { stage: "5. Ripening & Harvesting", timing: harvest_time, fertilizer: s5, note: s5 }
  ];

  const payload = {
    title: `${crop_name} — NPK Fertilizer Guide`,
    category: "Fertilizer Guide",
    audience: "farmer",
    status: "published",
    content: JSON.stringify({
      crop_name, category, variety, recommended_soils, N, P, K,
      duration, yield_potential, spacing, sowing_time, harvest_time,
      organic_alternatives, caution, notes, stages, image_url
    })
  };

  const isEdit = !!OFFICER_FERT_STATE.editingId;
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`; }
  try {
    const endpoint = isEdit ? `/api/officer/info/${OFFICER_FERT_STATE.editingId}` : "/api/officer/info";
    const method = isEdit ? "PUT" : "POST";
    const res = await api(endpoint, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      ofgEmitSync(OFFICER_FERT_STATE.editingId || (res.data && res.data.id));
      if (typeof toast === "function") toast("success", isEdit ? `Updated '${crop_name}' — synced live to Farmer!` : `Published '${crop_name}' — now #1 on Farmer Fertilizer Guide!`);
      ofgCancelEdit();
      await ofgLoadGuides();
      ofgSwitchTab("list");
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not save guide.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while saving.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = OFFICER_FERT_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update Fertilizer Guide`
        : `<i class="fa-solid fa-paper-plane"></i> Publish Fertilizer Guide`;
    }
  }
}

function ofgStartEdit(id) {
  const rec = OFFICER_FERT_STATE.guides.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  let m = {};
  try { m = JSON.parse(rec.content || "{}"); } catch (e) { m = { notes: rec.content }; }
  OFFICER_FERT_STATE.editingId = rec.id;
  OFFICER_FERT_STATE.uploadedImageUrl = m.image_url || "";
  ofgSwitchTab("add");
  const setV = (id, v) => { const e = document.getElementById(id); if (e) e.value = v == null ? "" : v; };
  setV("ofgCrop", m.crop_name || m.crop || "");
  setV("ofgCategory", m.category || "");
  setV("ofgVariety", m.variety || "");
  setV("ofgSoils", m.recommended_soils || "");
  setV("ofgN", m.N != null ? m.N : "");
  setV("ofgP", m.P != null ? m.P : "");
  setV("ofgK", m.K != null ? m.K : "");
  setV("ofgDuration", m.duration || "");
  setV("ofgYield", m.yield_potential || "");
  setV("ofgSpacing", m.spacing || "");
  setV("ofgSow", m.sowing_time || "");
  setV("ofgHarvest", m.harvest_time || "");
  setV("ofgOrganic", m.organic_alternatives || "");
  setV("ofgCaution", m.caution || "");
  setV("ofgNotes", m.notes || m.dosage || "");
  const stgs = Array.isArray(m.stages) ? m.stages : [];
  for (let i = 0; i < 5; i++) {
    setV("ofgStage" + (i + 1), stgs[i] ? (stgs[i].note || stgs[i].fertilizer || "") : "");
  }
  const fi = document.getElementById("ofgPhotoInput");
  if (fi) fi.required = !OFFICER_FERT_STATE.uploadedImageUrl;
  const prev = document.getElementById("ofgPhotoPrev");
  const st = document.getElementById("ofgPhotoStatus");
  if (prev && OFFICER_FERT_STATE.uploadedImageUrl) prev.innerHTML = `<img src="${ofgEsc(OFFICER_FERT_STATE.uploadedImageUrl)}" alt="Preview">`;
  if (st) st.innerHTML = `<span style="color:#0284c7;font-weight:700;"><i class="fa-solid fa-pen"></i> Keep current photo or pick a new one</span>`;
  const btn = document.getElementById("ofgSaveBtn");
  const cancelBtn = document.getElementById("ofgCancelBtn");
  const hint = document.getElementById("ofgHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update Fertilizer Guide`;
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#0284c7"></i> Editing Fertilizer Guide <b>#${rec.id}</b>.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function ofgCancelEdit() {
  OFFICER_FERT_STATE.editingId = null;
  OFFICER_FERT_STATE.uploadedImageUrl = "";
  const form = document.getElementById("ofgForm");
  if (form) form.reset();
  const fi = document.getElementById("ofgPhotoInput");
  if (fi) fi.required = true;
  const prev = document.getElementById("ofgPhotoPrev");
  const st = document.getElementById("ofgPhotoStatus");
  if (prev) prev.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i><span>Upload crop photo</span>`;
  if (st) st.textContent = "JPG, PNG or WEBP required";
  const btn = document.getElementById("ofgSaveBtn");
  const cancelBtn = document.getElementById("ofgCancelBtn");
  const hint = document.getElementById("ofgHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Fertilizer Guide`;
  if (cancelBtn) cancelBtn.style.display = "none";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#0d9488"></i> Newly submitted guides appear <b>first</b> on the Farmer Fertilizer Guide.`;
}

async function ofgDelete(id) {
  if (!confirm("Delete this published Fertilizer Guide?")) return;
  try {
    const res = await api("/api/officer/info/" + id, { method: "DELETE" });
    if (res.ok) {
      ofgEmitSync(id);
      if (typeof toast === "function") toast("success", "Fertilizer guide deleted.");
      await ofgLoadGuides();
    }
  } catch (e) {}
}

window.officerFertilizerPage = officerFertilizerPage;
window.officerFertilizerInitPage = officerFertilizerInitPage;
window.ofgSwitchTab = ofgSwitchTab;
window.ofgHandlePhoto = ofgHandlePhoto;
window.ofgLoadGuides = ofgLoadGuides;
window.ofgFilter = ofgFilter;
window.ofgSetCatFilter = ofgSetCatFilter;
window.ofgSubmit = ofgSubmit;
window.ofgStartEdit = ofgStartEdit;
window.ofgCancelEdit = ofgCancelEdit;
window.ofgDelete = ofgDelete;
