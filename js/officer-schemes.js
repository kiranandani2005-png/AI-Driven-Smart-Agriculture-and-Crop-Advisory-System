/* =====================================================================
   SMART AGRICULTURE - OFFICER GOVERNMENT SCHEMES PUBLISHER (v2)
   =====================================================================
   - Clean, color-coded royal-blue / emerald real-photo interface.
   - Supports Urgent / Closing Soon toggle, Publish Date & Time,
     Last Date to Apply, Benefits, Eligibility, Documents, How to Apply,
     and Official Portal Link (100% matched to Farmer Schemes cards).
   - Saves in the exact line-based format parsed by Farmer js/schemes.js
     so newly published schemes appear #1 at the top immediately!
   - Preserves 100% of existing backend connections:
       GET    /api/officer/info
       POST   /api/officer/info  (audience: "farmer", status: "published")
       PUT    /api/officer/info/<id>
       DELETE /api/officer/info/<id>
   ===================================================================== */

const OFFICER_SCHEMES_STATE = {
  items: [],
  activeTab: "add",
  search: "",
  isUrgent: false,
  editingId: null
};

const OSC_CATEGORIES = [
  "Financial Subsidy",
  "Crop Insurance",
  "Irrigation & Water",
  "Farm Machinery",
  "Solar & Energy",
  "Credit & Crop Loans",
  "Soil & Fertilizers",
  "Infrastructure & Storage"
];

function oscEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function oscNowLocalInput() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
}

function oscParseContent(text) {
  const out = {};
  String(text || "").split(/\r?\n/).forEach(line => {
    const idx = line.indexOf(":");
    if (idx === -1) return;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (!val) return;
    if (key.includes("department") || key.includes("ministry")) out.department = val;
    else if (key === "state" || key.includes("scope") || key.includes("jurisdiction")) out.state = val;
    else if (key.includes("priority") || key.includes("urgent")) out.is_urgent = /urgent|closing|breaking|high/i.test(val);
    else if (key.includes("publish time") || key.includes("published")) out.publish_time = val.replace(" ", "T").slice(0, 16);
    else if (key.includes("benefit") || key.includes("subsidy")) out.benefits = val;
    else if (key.includes("eligib")) out.eligibility = val;
    else if (key.includes("document")) out.documents = val;
    else if (key.includes("how to apply") || key.includes("process")) out.process = val;
    else if (key === "portal" || key === "website" || key.includes("apply link")) out.portal = val;
    else if (key.includes("deadline") || key.includes("last date")) out.deadline = val;
    else if (key.includes("source") || key.includes("helpline")) out.source = val;
  });
  return out;
}

function officerSchemesPage() {
  const catOpts = OSC_CATEGORIES.map(c => `<option value="${oscEsc(c)}">${oscEsc(c)}</option>`).join("");
  return `
    <div class="oscv2-wrap">
      <!-- Real Photographic Hero Banner -->
      <section class="oscv2-hero">
        <div class="oscv2-hero-inner">
          <span class="oscv2-hero-badge"><span class="oscv2-dot"></span> Official Government Schemes Publisher</span>
          <h1>Publish <span>Farmer Schemes</span> &amp; Subsidies</h1>
          <p>Mark urgent deadlines, set exact publish time, and include verified apply links. Newly published schemes appear <b>#1 at the top</b> of the Farmer Government Schemes page.</p>
        </div>
      </section>

      <!-- 4 Color-Coded Stat Cards -->
      <div class="oscv2-stats">
        <div class="oscv2-stat st-blue">
          <div class="oscv2-stat-ico"><i class="fa-solid fa-landmark"></i></div>
          <div><small>Published Schemes</small><h3 id="oscStatTotal">0</h3></div>
        </div>
        <div class="oscv2-stat st-rose">
          <div class="oscv2-stat-ico"><i class="fa-solid fa-bolt"></i></div>
          <div><small>Urgent / Closing Soon</small><h3 id="oscStatUrgent">0</h3></div>
        </div>
        <div class="oscv2-stat st-emerald">
          <div class="oscv2-stat-ico"><i class="fa-solid fa-layer-group"></i></div>
          <div><small>Categories</small><h3>${OSC_CATEGORIES.length}</h3></div>
        </div>
        <div class="oscv2-stat st-amber">
          <div class="oscv2-stat-ico"><i class="fa-solid fa-arrow-up"></i></div>
          <div><small>Farmer Order</small><h3 style="font-size:1.05rem;">Newest First</h3></div>
        </div>
      </div>

      <!-- 2 Clean Tabs -->
      <div class="oscv2-tabs">
        <button type="button" class="oscv2-tab tab-add active" data-osc-tab="add" onclick="oscSwitchTab('add')">
          <i class="fa-solid fa-circle-plus"></i> Add Government Scheme
        </button>
        <button type="button" class="oscv2-tab" data-osc-tab="list" onclick="oscSwitchTab('list')">
          <i class="fa-solid fa-box-archive"></i> Published Schemes
          <span class="oscv2-tab-cnt" id="oscTabCnt">0</span>
        </button>
      </div>

      <!-- TAB 1: Add / Edit Government Scheme -->
      <div id="oscPane_add" class="oscv2-pane">
        <form id="oscForm" class="oscv2-builder" onsubmit="oscSubmit(event)">
          <!-- Step 1: Title, Category, Urgency & Timing (Royal Blue) -->
          <div class="oscv2-step step-blue">
            <div class="oscv2-step-head">
              <span class="oscv2-step-num">1</span>
              <div>
                <h3>Scheme Name, Urgency &amp; Timing *</h3>
                <p>Mark urgent if applications are closing soon or it is a newly announced benefit.</p>
              </div>
            </div>
            <div class="oscv2-two">
              <div style="grid-column: 1 / -1;">
                <label class="oscv2-lbl">Scheme / Program Name *</label>
                <input type="text" id="oscTitle" required class="oscv2-input" placeholder="e.g. PM-KUSUM Solar Pump Subsidy Scheme">
              </div>
              <div>
                <label class="oscv2-lbl">Sector / Category *</label>
                <select id="oscCategory" required class="oscv2-select">
                  <option value="">Select Category...</option>
                  ${catOpts}
                </select>
              </div>
              <div>
                <label class="oscv2-lbl">Scope / State *</label>
                <select id="oscState" required class="oscv2-select">
                  <option value="Karnataka State">Karnataka State</option>
                  <option value="Central Government (All India)">Central Government (All India)</option>
                  <option value="Karnataka & All India">Karnataka &amp; All India</option>
                </select>
              </div>
              <div>
                <label class="oscv2-lbl">Publish Date &amp; Time *</label>
                <input type="datetime-local" id="oscTime" required class="oscv2-input" value="${oscNowLocalInput()}">
              </div>
              <div>
                <label class="oscv2-lbl">Last Date to Apply / Deadline *</label>
                <input type="text" id="oscDeadline" required class="oscv2-input" placeholder="e.g. 31 Jan 2027 or Open Year-Round">
              </div>
            </div>
            <div style="margin-top:14px;">
              <label class="oscv2-lbl">Is this Urgent? *</label>
              <div class="oscv2-urg-row">
                <button type="button" id="oscUrgNo" class="oscv2-urg-btn active" onclick="oscSetUrgent(false)">
                  <i class="fa-solid fa-landmark"></i> Regular Scheme
                </button>
                <button type="button" id="oscUrgYes" class="oscv2-urg-btn urg" onclick="oscSetUrgent(true)">
                  <i class="fa-solid fa-bolt"></i> Urgent / Closing Soon
                </button>
              </div>
            </div>
          </div>

          <!-- Step 2: Farmer Card Details (Emerald) -->
          <div class="oscv2-step step-emerald">
            <div class="oscv2-step-head">
              <span class="oscv2-step-num">2</span>
              <div>
                <h3>Benefits, Eligibility &amp; Required Documents *</h3>
                <p>Shown clearly inside the Farmer Government Schemes card &amp; detail popup.</p>
              </div>
            </div>
            <div class="oscv2-stack">
              <div>
                <label class="oscv2-lbl">Benefits &amp; Subsidy Amount *</label>
                <textarea id="oscBenefits" required rows="2" class="oscv2-textarea" placeholder="e.g. Up to 80% subsidy on solar water pumps or ₹6,000/year direct bank transfer."></textarea>
              </div>
              <div class="oscv2-two">
                <div>
                  <label class="oscv2-lbl">Eligibility Criteria *</label>
                  <textarea id="oscEligibility" required rows="2" class="oscv2-textarea" placeholder="e.g. Small &amp; marginal farmers in Karnataka with valid FRUITS ID."></textarea>
                </div>
                <div>
                  <label class="oscv2-lbl">Required Documents *</label>
                  <textarea id="oscDocuments" required rows="2" class="oscv2-textarea" placeholder="e.g. Aadhaar, Land Pahani (RTC), Bank Passbook, FRUITS ID."></textarea>
                </div>
              </div>
            </div>
          </div>

          <!-- Step 3: Apply Steps & Official Link (Amber) -->
          <div class="oscv2-step step-amber">
            <div class="oscv2-step-head">
              <span class="oscv2-step-num">3</span>
              <div>
                <h3>How to Apply &amp; Official Website Link *</h3>
                <p>Make sure the link opens the exact official government page for the Farmer "Apply Officially" button.</p>
              </div>
            </div>
            <div class="oscv2-stack">
              <div>
                <label class="oscv2-lbl">How to Apply Steps *</label>
                <textarea id="oscProcess" required rows="2" class="oscv2-textarea" placeholder="e.g. Apply online on the official portal or visit your nearest Raitha Samparka Kendra (RSK)."></textarea>
              </div>
              <div class="oscv2-two">
                <div>
                  <label class="oscv2-lbl">Official Apply Portal URL *</label>
                  <input type="url" id="oscPortal" required class="oscv2-input" placeholder="https://raitamitra.karnataka.gov.in">
                </div>
                <div>
                  <label class="oscv2-lbl">Nodal Department / Helpline *</label>
                  <input type="text" id="oscDepartment" required class="oscv2-input" value="Department of Agriculture, Government of Karnataka">
                </div>
              </div>
              <div>
                <label class="oscv2-lbl">Official Source / Circular Reference *</label>
                <input type="text" id="oscSource" required class="oscv2-input" value="Karnataka State Agriculture Dept / Official Portal">
              </div>
            </div>
            <div class="oscv2-foot">
              <span class="oscv2-muted" id="oscHint"><i class="fa-solid fa-circle-check" style="color:#1d4ed8"></i> Published schemes appear <b>#1 at the top</b> of the Farmer Government Schemes page.</span>
              <div style="display:flex;gap:10px;align-items:center;">
                <button type="button" id="oscCancelBtn" style="display:none;" class="odv2-btn-cancel" onclick="oscCancelEdit()">Cancel Edit</button>
                <button type="submit" id="oscSaveBtn" class="oscv2-btn-save">
                  <i class="fa-solid fa-paper-plane"></i> Publish Scheme Now
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <!-- TAB 2: Published Schemes -->
      <div id="oscPane_list" class="oscv2-pane" style="display:none;">
        <div class="oscv2-toolbar">
          <div class="oscv2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="oscSearch" placeholder="Search scheme name, category or benefit..." oninput="oscFilter(this.value)">
          </div>
          <button type="button" class="oscv2-btn-ref" onclick="oscLoadSchemes()">
            <i class="fa-solid fa-rotate"></i> Refresh
          </button>
        </div>
        <div id="oscListWrap" class="oscv2-grid"></div>
      </div>
    </div>
  `;
}

function oscSetUrgent(flag) {
  OFFICER_SCHEMES_STATE.isUrgent = !!flag;
  const noBtn = document.getElementById("oscUrgNo");
  const yesBtn = document.getElementById("oscUrgYes");
  if (noBtn) noBtn.classList.toggle("active", !flag);
  if (yesBtn) yesBtn.classList.toggle("active", !!flag);
}

function oscSwitchTab(tab) {
  OFFICER_SCHEMES_STATE.activeTab = tab;
  document.querySelectorAll("[data-osc-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-osc-tab") === tab);
  });
  ["add", "list"].forEach(name => {
    const el = document.getElementById("oscPane_" + name);
    if (el) el.style.display = name === tab ? "block" : "none";
  });
  if (tab === "list") oscLoadSchemes();
}

async function officerSchemesInitPage() {
  await oscLoadSchemes();
}

async function oscLoadSchemes() {
  try {
    const res = await api("/api/officer/info");
    const all = (res.ok && res.data && Array.isArray(res.data.info)) ? res.data.info : [];
    const list = all.filter(r => OSC_CATEGORIES.includes(r.category) || /scheme|subsidy|insurance/i.test(r.category || ""));
    OFFICER_SCHEMES_STATE.items = list;
    const urgCnt = list.filter(r => !!oscParseContent(r.content).is_urgent).length;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("oscStatTotal", list.length);
    set("oscStatUrgent", urgCnt);
    set("oscTabCnt", list.length);
    oscRenderList();
  } catch (e) {}
}

function oscFilter(val) {
  OFFICER_SCHEMES_STATE.search = String(val || "").trim().toLowerCase();
  oscRenderList();
}

function oscRenderList() {
  const wrap = document.getElementById("oscListWrap");
  if (!wrap) return;
  const q = OFFICER_SCHEMES_STATE.search;
  const list = OFFICER_SCHEMES_STATE.items.filter(r => {
    if (!q) return true;
    return (String(r.title || "") + " " + String(r.category || "") + " " + String(r.content || "")).toLowerCase().includes(q);
  });
  if (!list.length) {
    wrap.innerHTML = `<div class="oscv2-empty"><i class="fa-solid fa-landmark"></i><div><h3>No schemes published yet</h3><p>Use "Add Government Scheme" to publish subsidies that show first on the Farmer page.</p></div></div>`;
    return;
  }
  wrap.innerHTML = list.map(r => {
    const m = oscParseContent(r.content);
    const isUrg = !!m.is_urgent;
    const timeStr = (m.publish_time || r.updated_at || r.created_at || "").replace("T", " ").slice(0, 16);
    return `
      <article class="oscv2-card ${isUrg ? "is-urgent" : ""}">
        <div class="oscv2-card-top">
          <span class="oscv2-badge ${isUrg ? "urg" : "reg"}">${isUrg ? "⚡ URGENT / CLOSING SOON" : "🏛 SCHEME"}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ocav2-edit-btn" onclick="oscStartEdit(${r.id})" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="odv2-del-btn" onclick="oscDelete(${r.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <h3>${oscEsc(r.title)}</h3>
        <div class="oscv2-meta">
          <span><i class="fa-solid fa-tag"></i> ${oscEsc(r.category)}</span>
          ${m.state ? `<span><i class="fa-solid fa-map"></i> ${oscEsc(m.state)}</span>` : ""}
          ${m.deadline ? `<span class="dl"><i class="fa-regular fa-calendar"></i> Due: ${oscEsc(m.deadline)}</span>` : ""}
        </div>
        <p>${oscEsc(m.benefits || r.content)}</p>
        <div class="oscv2-card-foot">
          <small><i class="fa-regular fa-clock"></i> ${oscEsc(timeStr)}</small>
          ${m.portal ? `<a href="${oscEsc(m.portal)}" target="_blank" rel="noopener" class="oscv2-link">Official Portal ↗</a>` : ""}
        </div>
      </article>`;
  }).join("");
}

async function oscSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("oscSaveBtn");
  const get = (id) => (document.getElementById(id).value || "").trim();
  const title = get("oscTitle");
  const category = get("oscCategory");
  const state = get("oscState");
  const publish_time = (get("oscTime") || oscNowLocalInput()).replace("T", " ");
  const deadline = get("oscDeadline");
  const benefits = get("oscBenefits");
  const eligibility = get("oscEligibility");
  const documents = get("oscDocuments");
  const process = get("oscProcess");
  const portal = get("oscPortal");
  const department = get("oscDepartment");
  const source = get("oscSource");
  const is_urgent = !!OFFICER_SCHEMES_STATE.isUrgent;

  if (!title || !category || !state || !deadline || !benefits || !eligibility || !documents || !process || !portal || !department || !source) {
    if (typeof toast === "function") toast("error", "Please fill ALL required (*) scheme fields.");
    return;
  }

  const content = [
    `Priority: ${is_urgent ? "URGENT - Closing Soon" : "Regular Scheme"}`,
    `Publish Time: ${publish_time}`,
    `Department: ${department}`,
    `State: ${state}`,
    `Benefits: ${benefits}`,
    `Eligibility: ${eligibility}`,
    `Documents: ${documents}`,
    `How to Apply: ${process}`,
    `Deadline: ${deadline}`,
    `Source: ${source}`,
    `Portal: ${portal}`
  ].join("\n");

  const payload = {
    title: is_urgent && !/^⚡/.test(title) ? `⚡ ${title}` : title,
    category,
    audience: "farmer",
    status: "published",
    content
  };

  const isEdit = !!OFFICER_SCHEMES_STATE.editingId;
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`; }
  try {
    const endpoint = isEdit ? `/api/officer/info/${OFFICER_SCHEMES_STATE.editingId}` : "/api/officer/info";
    const method = isEdit ? "PUT" : "POST";
    const res = await api(endpoint, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      try { localStorage.setItem("agri_data_updated", Date.now().toString()); } catch (err) {}
      if (typeof toast === "function") toast("success", isEdit ? "Scheme updated!" : `Published '${title}' — now #1 on Farmer Schemes!`);
      oscCancelEdit();
      await oscLoadSchemes();
      oscSwitchTab("list");
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not save scheme.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while saving scheme.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = OFFICER_SCHEMES_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update Scheme`
        : `<i class="fa-solid fa-paper-plane"></i> Publish Scheme Now`;
    }
  }
}

function oscStartEdit(id) {
  const rec = OFFICER_SCHEMES_STATE.items.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  const m = oscParseContent(rec.content);
  OFFICER_SCHEMES_STATE.editingId = rec.id;
  oscSwitchTab("add");
  const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v == null ? "" : v; };
  setV("oscTitle", String(rec.title || "").replace(/^⚡\s*/, ""));
  setV("oscCategory", rec.category || "");
  setV("oscState", m.state || "Karnataka State");
  setV("oscTime", m.publish_time || oscNowLocalInput());
  setV("oscDeadline", m.deadline || "");
  setV("oscBenefits", m.benefits || "");
  setV("oscEligibility", m.eligibility || "");
  setV("oscDocuments", m.documents || "");
  setV("oscProcess", m.process || "");
  setV("oscPortal", m.portal || "");
  setV("oscDepartment", m.department || "Department of Agriculture, Government of Karnataka");
  setV("oscSource", m.source || "Karnataka State Agriculture Dept / Official Portal");
  oscSetUrgent(!!m.is_urgent);
  const btn = document.getElementById("oscSaveBtn");
  const cancelBtn = document.getElementById("oscCancelBtn");
  const hint = document.getElementById("oscHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update Scheme`;
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#1d4ed8"></i> Editing Scheme <b>#${rec.id}</b>.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function oscCancelEdit() {
  OFFICER_SCHEMES_STATE.editingId = null;
  const form = document.getElementById("oscForm");
  if (form) form.reset();
  const timeEl = document.getElementById("oscTime");
  if (timeEl) timeEl.value = oscNowLocalInput();
  oscSetUrgent(false);
  const btn = document.getElementById("oscSaveBtn");
  const cancelBtn = document.getElementById("oscCancelBtn");
  const hint = document.getElementById("oscHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Scheme Now`;
  if (cancelBtn) cancelBtn.style.display = "none";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#1d4ed8"></i> Published schemes appear <b>#1 at the top</b> of the Farmer Government Schemes page.`;
}

async function oscDelete(id) {
  if (!confirm("Delete this published Government Scheme?")) return;
  try {
    const res = await api("/api/officer/info/" + id, { method: "DELETE" });
    if (res.ok) {
      try { localStorage.setItem("agri_data_updated", Date.now().toString()); } catch (err) {}
      if (typeof toast === "function") toast("success", "Scheme deleted.");
      await oscLoadSchemes();
    }
  } catch (e) {}
}

window.officerSchemesPage = officerSchemesPage;
window.officerSchemesInitPage = officerSchemesInitPage;
window.oscSwitchTab = oscSwitchTab;
window.oscSetUrgent = oscSetUrgent;
window.oscLoadSchemes = oscLoadSchemes;
window.oscFilter = oscFilter;
window.oscSubmit = oscSubmit;
window.oscStartEdit = oscStartEdit;
window.oscCancelEdit = oscCancelEdit;
window.oscDelete = oscDelete;
