/* =====================================================================
   SMART AGRICULTURE - OFFICER AGRICULTURE NEWS PUBLISHER (v2)
   =====================================================================
   - Clean, color-coded Agriculture News manager for Officer ONLY.
   - Replaces generic table & supports Urgent / Breaking toggle,
     Publish Date & Time, Category, Highlight, Source, and Official Link.
   - Newly published news appears FIRST (#1) on Farmer Agriculture News!
   - Preserves 100% of existing backend connections:
       GET    /api/officer/info
       POST   /api/officer/info  (audience: "farmer", status: "published")
       PUT    /api/officer/info/<id>
       DELETE /api/officer/info/<id>
   ===================================================================== */

const OFFICER_NEWS_STATE = {
  items: [],
  activeTab: "add",
  search: "",
  isUrgent: false,
  editingId: null
};

const ONW_CATEGORIES = [
  "Price Alerts & Sugarcane",
  "Irrigation, Pipes & Motors",
  "Government Schemes",
  "Weather Advisory",
  "Pest & Disease Alert",
  "Policy & MSP",
  "Other"
];

function onwEsc(v) {
  const d = document.createElement("div");
  d.textContent = v == null ? "" : String(v);
  return d.innerHTML;
}

function onwNowLocalInput() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
}

function onwFmtDate(ts) {
  if (!ts) return "Just now";
  return String(ts).replace("T", " ").slice(0, 16);
}

function officerNewsPage() {
  const catOpts = ONW_CATEGORIES.map(c => `<option value="${onwEsc(c)}">${onwEsc(c)}</option>`).join("");
  return `
    <div class="onwv2-wrap">
      <!-- Real Photographic Hero Banner -->
      <section class="onwv2-hero">
        <div class="onwv2-hero-inner">
          <span class="onwv2-hero-badge"><span class="onwv2-dot"></span> Agriculture News &amp; Urgent Alerts</span>
          <h1>Publish <span>Breaking Farm News</span> Instantly</h1>
          <p>Mark urgent alerts, set the exact publish time, and share verified updates. Newly published news appears <b>#1 at the top</b> of the Farmer Agriculture News page.</p>
        </div>
      </section>

      <!-- 4 Color-Coded Stat Cards -->
      <div class="onwv2-stats">
        <div class="onwv2-stat st-amber">
          <div class="onwv2-stat-ico"><i class="fa-solid fa-newspaper"></i></div>
          <div><small>Published News</small><h3 id="onwStatTotal">0</h3></div>
        </div>
        <div class="onwv2-stat st-rose">
          <div class="onwv2-stat-ico"><i class="fa-solid fa-bolt"></i></div>
          <div><small>Urgent Alerts</small><h3 id="onwStatUrgent">0</h3></div>
        </div>
        <div class="onwv2-stat st-sky">
          <div class="onwv2-stat-ico"><i class="fa-solid fa-tags"></i></div>
          <div><small>Categories</small><h3>${ONW_CATEGORIES.length}</h3></div>
        </div>
        <div class="onwv2-stat st-emerald">
          <div class="onwv2-stat-ico"><i class="fa-solid fa-arrow-up"></i></div>
          <div><small>Farmer Order</small><h3 style="font-size:1.05rem;">Newest First</h3></div>
        </div>
      </div>

      <!-- 2 Clean Tabs -->
      <div class="onwv2-tabs">
        <button type="button" class="onwv2-tab tab-add active" data-onw-tab="add" onclick="onwSwitchTab('add')">
          <i class="fa-solid fa-circle-plus"></i> Publish News
        </button>
        <button type="button" class="onwv2-tab" data-onw-tab="list" onclick="onwSwitchTab('list')">
          <i class="fa-solid fa-box-archive"></i> Published History
          <span class="onwv2-tab-cnt" id="onwTabCnt">0</span>
        </button>
      </div>

      <!-- TAB 1: Publish / Edit Agriculture News -->
      <div id="onwPane_add" class="onwv2-pane">
        <form id="onwForm" class="onwv2-builder" onsubmit="onwSubmit(event)">
          <!-- Step 1: Headline, Category & Urgency (Amber) -->
          <div class="onwv2-step step-amber">
            <div class="onwv2-step-head">
              <span class="onwv2-step-num">1</span>
              <div>
                <h3>Headline, Category &amp; Urgency *</h3>
                <p>Choose whether this is an urgent breaking alert or regular farm news.</p>
              </div>
            </div>
            <div class="onwv2-two">
              <div style="grid-column: 1 / -1;">
                <label class="onwv2-lbl">News Headline / Title *</label>
                <input type="text" id="onwTitle" required class="onwv2-input" placeholder="e.g. Heavy Rain Alert for Belagavi &amp; Bagalkot Farmers">
              </div>
              <div>
                <label class="onwv2-lbl">Category *</label>
                <select id="onwCategory" required class="onwv2-select">
                  <option value="">Select Category...</option>
                  ${catOpts}
                </select>
              </div>
              <div>
                <label class="onwv2-lbl">Publish Date &amp; Time *</label>
                <input type="datetime-local" id="onwTime" required class="onwv2-input" value="${onwNowLocalInput()}">
              </div>
            </div>

            <div style="margin-top:14px;">
              <label class="onwv2-lbl">Is this Urgent? *</label>
              <div class="onwv2-urg-row">
                <button type="button" id="onwUrgNo" class="onwv2-urg-btn active" onclick="onwSetUrgent(false)">
                  <i class="fa-solid fa-newspaper"></i> Regular News Update
                </button>
                <button type="button" id="onwUrgYes" class="onwv2-urg-btn urg" onclick="onwSetUrgent(true)">
                  <i class="fa-solid fa-bolt"></i> Urgent / Breaking Alert
                </button>
              </div>
            </div>
          </div>

          <!-- Step 2: Summary, Details & Source (Sky Blue) -->
          <div class="onwv2-step step-sky">
            <div class="onwv2-step-head">
              <span class="onwv2-step-num">2</span>
              <div>
                <h3>News Message &amp; Highlight *</h3>
                <p>Write clear, simple information farmers can read quickly (auto-translates to Kannada when selected).</p>
              </div>
            </div>
            <div class="onwv2-two">
              <div>
                <label class="onwv2-lbl">Key Highlight Badge (optional)</label>
                <input type="text" id="onwHighlight" class="onwv2-input" placeholder="e.g. ₹3,400 / Tonne FRP or 50% Subsidy">
              </div>
              <div>
                <label class="onwv2-lbl">Official Source Name *</label>
                <input type="text" id="onwSource" required class="onwv2-input" value="Department of Agriculture, Karnataka" placeholder="e.g. PIB / Karnataka Agriculture Dept">
              </div>
            </div>
            <div style="margin-top:12px;">
              <label class="onwv2-lbl">Short Summary (shown on Farmer card) *</label>
              <input type="text" id="onwSummary" required class="onwv2-input" placeholder="e.g. Farmers are advised to harvest ripe crops before evening rain.">
            </div>
            <div style="margin-top:12px;">
              <label class="onwv2-lbl">Full News Details *</label>
              <textarea id="onwContent" required rows="4" class="onwv2-textarea" placeholder="Write complete details, eligibility, helpline, or action steps for farmers..."></textarea>
            </div>
            <div style="margin-top:12px;">
              <label class="onwv2-lbl">Official Website / Portal Link (optional)</label>
              <input type="url" id="onwUrl" class="onwv2-input" placeholder="https://raitamitra.karnataka.gov.in">
            </div>

            <div class="onwv2-foot">
              <span class="onwv2-muted" id="onwHint"><i class="fa-solid fa-circle-check" style="color:#059669"></i> Published news appears <b>#1 at the top</b> of the Farmer Agriculture News page.</span>
              <div style="display:flex;gap:10px;align-items:center;">
                <button type="button" id="onwCancelBtn" style="display:none;" class="odv2-btn-cancel" onclick="onwCancelEdit()">Cancel Edit</button>
                <button type="submit" id="onwSaveBtn" class="onwv2-btn-save">
                  <i class="fa-solid fa-paper-plane"></i> Publish News Now
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <!-- TAB 2: Published History -->
      <div id="onwPane_list" class="onwv2-pane" style="display:none;">
        <div class="onwv2-toolbar">
          <div class="onwv2-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="onwSearch" placeholder="Search headline, category or source..." oninput="onwFilter(this.value)">
          </div>
          <button type="button" class="onwv2-btn-ref" onclick="onwLoadNews()">
            <i class="fa-solid fa-rotate"></i> Refresh
          </button>
        </div>
        <div id="onwListWrap" class="onwv2-grid"></div>
      </div>
    </div>
  `;
}

function onwSetUrgent(flag) {
  OFFICER_NEWS_STATE.isUrgent = !!flag;
  const noBtn = document.getElementById("onwUrgNo");
  const yesBtn = document.getElementById("onwUrgYes");
  if (noBtn) noBtn.classList.toggle("active", !flag);
  if (yesBtn) yesBtn.classList.toggle("active", !!flag);
}

function onwSwitchTab(tab) {
  OFFICER_NEWS_STATE.activeTab = tab;
  document.querySelectorAll("[data-onw-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-onw-tab") === tab);
  });
  ["add", "list"].forEach(name => {
    const el = document.getElementById("onwPane_" + name);
    if (el) el.style.display = name === tab ? "block" : "none";
  });
  if (tab === "list") onwLoadNews();
}

async function officerNewsInitPage() {
  await onwLoadNews();
}

async function onwLoadNews() {
  try {
    const res = await api("/api/officer/info");
    const all = (res.ok && res.data && Array.isArray(res.data.info)) ? res.data.info : [];
    const list = all.filter(r => ONW_CATEGORIES.includes(r.category) || r.category === "Agriculture News");
    OFFICER_NEWS_STATE.items = list;
    const urgentCnt = list.filter(r => {
      try { return !!(JSON.parse(r.content || "{}").is_urgent); } catch (e) { return /urgent/i.test(r.title || ""); }
    }).length;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("onwStatTotal", list.length);
    set("onwStatUrgent", urgentCnt);
    set("onwTabCnt", list.length);
    onwRenderList();
  } catch (e) {}
}

function onwFilter(val) {
  OFFICER_NEWS_STATE.search = String(val || "").trim().toLowerCase();
  onwRenderList();
}

function onwParse(r) {
  let m = {};
  try { m = JSON.parse(r.content || "{}"); } catch (e) { m = { summary: r.content, details: r.content }; }
  return m;
}

function onwRenderList() {
  const wrap = document.getElementById("onwListWrap");
  if (!wrap) return;
  const q = OFFICER_NEWS_STATE.search;
  const list = OFFICER_NEWS_STATE.items.filter(r => {
    if (!q) return true;
    return (String(r.title || "") + " " + String(r.category || "") + " " + String(r.content || "")).toLowerCase().includes(q);
  });
  if (!list.length) {
    wrap.innerHTML = `<div class="onwv2-empty"><i class="fa-solid fa-newspaper"></i><div><h3>No news published yet</h3><p>Use the "Publish News" tab to post alerts that appear at the top of the Farmer page.</p></div></div>`;
    return;
  }
  wrap.innerHTML = list.map(r => {
    const m = onwParse(r);
    const isUrg = !!m.is_urgent;
    const timeStr = onwFmtDate(m.publish_time || r.updated_at || r.created_at);
    return `
      <article class="onwv2-card ${isUrg ? "is-urgent" : ""}">
        <div class="onwv2-card-top">
          <span class="onwv2-badge ${isUrg ? "urg" : "reg"}">${isUrg ? "⚡ URGENT ALERT" : "📰 NEWS"}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ocav2-edit-btn" onclick="onwStartEdit(${r.id})" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="odv2-del-btn" onclick="onwDelete(${r.id})" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <h3>${onwEsc(r.title)}</h3>
        <div class="onwv2-meta">
          <span><i class="fa-solid fa-tag"></i> ${onwEsc(r.category)}</span>
          ${m.highlight ? `<span class="hl">${onwEsc(m.highlight)}</span>` : ""}
        </div>
        <p>${onwEsc(m.summary || m.details || r.content)}</p>
        <div class="onwv2-card-foot">
          <small><i class="fa-regular fa-clock"></i> ${onwEsc(timeStr)}</small>
          <small>${onwEsc(m.source || "Agriculture Dept")}</small>
        </div>
      </article>`;
  }).join("");
}

async function onwSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("onwSaveBtn");
  const get = (id) => (document.getElementById(id).value || "").trim();
  const title = get("onwTitle");
  const category = get("onwCategory");
  const publish_time = get("onwTime") || onwNowLocalInput();
  const highlight = get("onwHighlight");
  const source = get("onwSource");
  const summary = get("onwSummary");
  const details = get("onwContent");
  const source_link = get("onwUrl");
  const is_urgent = !!OFFICER_NEWS_STATE.isUrgent;

  if (!title || !category || !publish_time || !source || !summary || !details) {
    if (typeof toast === "function") toast("error", "Please fill ALL required (*) fields.");
    return;
  }

  const lines = [details];
  if (source_link) lines.push(`Portal: ${source_link}`);
  const payload = {
    title,
    category,
    audience: "farmer",
    status: "published",
    content: JSON.stringify({
      is_urgent,
      publish_time,
      highlight,
      source,
      summary,
      details,
      source_link
    })
  };

  const isEdit = !!OFFICER_NEWS_STATE.editingId;
  if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${isEdit ? "Updating..." : "Publishing..."}`; }
  try {
    const endpoint = isEdit ? `/api/officer/info/${OFFICER_NEWS_STATE.editingId}` : "/api/officer/info";
    const method = isEdit ? "PUT" : "POST";
    const res = await api(endpoint, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      if (typeof toast === "function") toast("success", isEdit ? "News updated!" : `Published '${title}' — now #1 on Farmer News!`);
      onwCancelEdit();
      await onwLoadNews();
      onwSwitchTab("list");
    } else {
      if (typeof toast === "function") toast("error", (res.data && res.data.error) || "Could not publish news.");
    }
  } catch (err) {
    if (typeof toast === "function") toast("error", "Network error while publishing.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = OFFICER_NEWS_STATE.editingId
        ? `<i class="fa-solid fa-floppy-disk"></i> Update News`
        : `<i class="fa-solid fa-paper-plane"></i> Publish News Now`;
    }
  }
}

function onwStartEdit(id) {
  const rec = OFFICER_NEWS_STATE.items.find(r => Number(r.id) === Number(id));
  if (!rec) return;
  const m = onwParse(rec);
  OFFICER_NEWS_STATE.editingId = rec.id;
  onwSwitchTab("add");
  const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v == null ? "" : v; };
  setV("onwTitle", rec.title || "");
  setV("onwCategory", rec.category || "");
  setV("onwTime", m.publish_time || onwNowLocalInput());
  setV("onwHighlight", m.highlight || "");
  setV("onwSource", m.source || "Department of Agriculture, Karnataka");
  setV("onwSummary", m.summary || "");
  setV("onwContent", m.details || rec.content || "");
  setV("onwUrl", m.source_link || "");
  onwSetUrgent(!!m.is_urgent);
  const btn = document.getElementById("onwSaveBtn");
  const cancelBtn = document.getElementById("onwCancelBtn");
  const hint = document.getElementById("onwHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Update News`;
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-pen-to-square" style="color:#0284c7"></i> Editing News <b>#${rec.id}</b>.`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function onwCancelEdit() {
  OFFICER_NEWS_STATE.editingId = null;
  const form = document.getElementById("onwForm");
  if (form) form.reset();
  const timeEl = document.getElementById("onwTime");
  if (timeEl) timeEl.value = onwNowLocalInput();
  onwSetUrgent(false);
  const btn = document.getElementById("onwSaveBtn");
  const cancelBtn = document.getElementById("onwCancelBtn");
  const hint = document.getElementById("onwHint");
  if (btn) btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish News Now`;
  if (cancelBtn) cancelBtn.style.display = "none";
  if (hint) hint.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#059669"></i> Published news appears <b>#1 at the top</b> of the Farmer Agriculture News page.`;
}

async function onwDelete(id) {
  if (!confirm("Delete this published news item?")) return;
  try {
    const res = await api("/api/officer/info/" + id, { method: "DELETE" });
    if (res.ok) {
      if (typeof toast === "function") toast("success", "News deleted.");
      await onwLoadNews();
    }
  } catch (e) {}
}

window.officerNewsPage = officerNewsPage;
window.officerNewsInitPage = officerNewsInitPage;
window.onwSwitchTab = onwSwitchTab;
window.onwSetUrgent = onwSetUrgent;
window.onwLoadNews = onwLoadNews;
window.onwFilter = onwFilter;
window.onwSubmit = onwSubmit;
window.onwStartEdit = onwStartEdit;
window.onwCancelEdit = onwCancelEdit;
window.onwDelete = onwDelete;
