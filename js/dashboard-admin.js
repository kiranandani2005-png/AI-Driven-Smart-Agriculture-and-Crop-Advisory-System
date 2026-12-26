/* ============================================================
   SMART AGRICULTURE — ADMIN DASHBOARD CONTROLLER
   - 4 Primary Modules:
       1. Information Update (Farmer Home Page 10-category layout)
          -> Saves to /api/admin/info (auto-reflects on Farmer & Officer pages)
          -> Also embeds live module management view per category
       2. Farmer Details (Name, Place, clickable full conversation history)
       3. Officer Details (Officer list + View Activity / View Login modal)
       4. Add Officer (Username & Password onboarding -> Officer Portal login)
   - Enforces RBAC on every request (401 -> /admin-login).
   ============================================================ */

(function () {
  "use strict";

  const user = requireRole("admin");
  if (!user) return;

  const userNameEl = document.getElementById("userName");
  if (userNameEl) userNameEl.textContent = user.name || user.email || "Admin";

  /* ---------- Category definitions matching Farmer Home Page ---------- */
  const ADMIN_CATEGORIES = [
    { id: "disease",         name: "Disease Detector",           apiCategory: "Disease Alerts",     icon: "fa-camera",              color: "#c62828", desc: "Publish crop disease warnings, outbreak advisories, and treatment alerts." },
    { id: "cropmatch",       name: "Crop Advisor",               apiCategory: "Crop Advisory",      icon: "fa-wand-magic-sparkles", color: "#6a1b9a", desc: "Publish seasonal crop suggestions, variety notes, and sowing advisories." },
    { id: "fertilizer",      name: "Fertilizer Guide",           apiCategory: "Fertilizer Guide",   icon: "fa-flask-vial",          color: "#00838f", desc: "Share dosage updates, soil nutrient guidance, and fertilizer availability." },
    { id: "advisory",        name: "Personal Advisory",          apiCategory: "Personal Advisory",  icon: "fa-clipboard-check",     color: "#0f766e", desc: "Publish general personal advisory guidelines and farmer follow-up notices." },
    { id: "weather",         name: "Weather",                    apiCategory: "Weather Alert",      icon: "fa-cloud-sun-rain",      color: "#0277bd", desc: "Post rainfall warnings, heatwave notices, and farming weather bulletins." },
    { id: "marketplace",     name: "Agri Store",                 apiCategory: "Agri Store",         icon: "fa-store",               color: "#2e7d32", desc: "Publish Agri Store input updates, stock arrivals, and pricing notices." },
    { id: "mandi",           name: "APMC / Mandi Rates",         apiCategory: "Market Price",       icon: "fa-chart-line",          color: "#e65100", desc: "Publish APMC yard rates, modal prices, and market trend bulletins." },
    { id: "schemes",         name: "Government Schemes",         apiCategory: "Government Schemes", icon: "fa-landmark",            color: "#1565c0", desc: "Add or update subsidies, eligibility details, deadlines, and scheme links." },
    { id: "community_forum", name: "Community & Advisory Forum", apiCategory: "Community Notice",   icon: "fa-users-line",          color: "#1b5e20", desc: "Post community announcements and oversee farmer-officer conversations." },
    { id: "news",            name: "Agriculture News",           apiCategory: "Agriculture",        icon: "fa-newspaper",           color: "#37474f", desc: "Share latest agriculture news, policy updates, and department bulletins." }
  ];

  /* ---------- Page Mapping (Dedicated Separate Admin Pages) ---------- */
  const ADMIN_PAGE_URLS = {
    home: "dashboard-admin.html",
    info: "admin-information-update.html",
    "all-info": "admin-all-information.html",
    farmers: "admin-farmer-details.html",
    "farmer-activity": "admin-farmer-activity.html",
    officers: "admin-officer-details.html",
    "officer-activity": "admin-officer-activity.html",
    "add-officer": "admin-add-officer.html"
  };
  const CURRENT_PAGE = (document.body && document.body.dataset.adminPage) || "home";

  /* ---------- State ---------- */
  let activeTab = CURRENT_PAGE;
  let selectedCatId = null;
  let editingInfoId = null;
  let allInfoRows = [];
  let allUsers = [];
  let allAuditRows = [];
  let lastFarmerHistory = null;
  let lastFarmerFilter = "all";
  let lastOfficerActivity = null;
  let lastOfficerSubtab = "logins";

  /* ---------- Helpers ---------- */
  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  function fmt(ts) {
    if (!ts) return "—";
    return String(ts).replace("T", " ").slice(0, 19);
  }

  function toast(type, msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.className = "toast show " + type;
    t.innerHTML =
      '<i class="fa-solid ' +
      (type === "success" ? "fa-circle-check" : "fa-circle-exclamation") +
      '"></i> ' +
      esc(msg);
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { t.className = "toast"; }, 3400);
  }
  window.toast = toast;

  function handleAuthFailure(status, data) {
    if (status === 401) {
      clearSession();
      window.location.replace("admin-login");
      return true;
    }
    if (status === 403) {
      toast("error", (data && data.error) || "Access denied: Admin privileges required.");
      return true;
    }
    return false;
  }

  function signalCrossPortalSync() {
    try { localStorage.setItem("agri_data_updated", Date.now().toString()); } catch (e) {}
  }

  function getCatDef(id) {
    return ADMIN_CATEGORIES.find(c => c.id === id) || null;
  }

  function getCatDefByApiName(apiCat) {
    const low = (apiCat || "").toLowerCase();
    return ADMIN_CATEGORIES.find(c => c.apiCategory.toLowerCase() === low) || null;
  }

  /* ---------- Page Navigation (Opens Dedicated Separate Page) ---------- */
  window.switchAdminTab = function (tab) {
    const targetUrl = ADMIN_PAGE_URLS[tab] || ADMIN_PAGE_URLS.home;
    if (tab !== CURRENT_PAGE) {
      window.location.href = targetUrl;
      return;
    }
    activeTab = tab;
    if (tab === "info") { loadInfo(); }
    if (tab === "farmers" || tab === "officers") { loadUsers(); }
    if (tab === "officers") { loadAudit(); }
  };

  /* ---------- Stats (2-Row Reference Grid: 4 Cards Row 1, 3 Cards Row 2) ---------- */
  function waveSvg(colorHex) {
    return (
      '<svg class="adm-stat-decor" viewBox="0 0 220 90" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M0,78 C55,48 110,88 165,42 C192,20 208,30 220,18 L220,90 L0,90 Z" fill="' + colorHex + '" fill-opacity="0.14"/>' +
      '</svg>'
    );
  }

  function renderStatCard(opts) {
    return (
      '<div class="adm-stat-card ' + opts.theme + '">' +
        '<div class="adm-stat-ic ' + (opts.round ? "round" : "") + '"><i class="fa-solid ' + opts.icon + '"></i></div>' +
        '<div class="adm-stat-info">' +
          '<div class="adm-stat-num">' + esc(opts.value) + '</div>' +
          '<div class="adm-stat-lbl">' + esc(opts.label) + '</div>' +
        '</div>' +
        (opts.chip ? '<span class="adm-stat-sub">' + esc(opts.chip) + '</span>' : '') +
        (opts.decor || '') +
      '</div>'
    );
  }

  async function loadStats() {
    const { ok, status, data } = await api("/api/admin/stats");
    if (handleAuthFailure(status, data) || !ok) return;

    const infoTotal = Number(data.info_total ?? 0);
    const syncedTotal = Number(data.farmer_facing ?? 0);
    const syncPct = infoTotal > 0 ? Math.round((syncedTotal / infoTotal) * 100) : 100;

    const row1 = [
      { theme: "sc-blue",   icon: "fa-users",          value: data.users_total ?? 0,      label: "Total Users",  round: true,  decor: waveSvg("#3b82f6") },
      { theme: "sc-green",  icon: "fa-tractor",        value: data.farmers ?? 0,          label: "Farmers",      round: true,  decor: waveSvg("#22c55e") },
      { theme: "sc-amber",  icon: "fa-user-tie",       value: data.officers ?? 0,         label: "Officers",     round: true,  decor: waveSvg("#f59e0b") },
      { theme: "sc-purple", icon: "fa-clipboard-list", value: data.audit_events ?? 0,     label: "Audit Events", round: true,  decor: waveSvg("#8b5cf6") }
    ];

    const barsDecor =
      '<div class="adm-stat-bars" aria-hidden="true">' +
        '<span style="height:26%"></span><span style="height:40%"></span><span style="height:34%"></span>' +
        '<span style="height:56%"></span><span style="height:48%"></span><span style="height:68%"></span>' +
        '<span style="height:78%"></span><span style="height:96%"></span>' +
      '</div>';

    const row2 = [
      { theme: "sc-emerald", icon: "fa-database",       value: infoTotal,                    label: "Info Records",     round: false, decor: barsDecor },
      { theme: "sc-gold",    icon: "fa-hourglass-half", value: data.pending_officers ?? 0,   label: "Pending Officers", round: false, decor: '<i class="fa-regular fa-clock adm-stat-clock" aria-hidden="true"></i>' },
      { theme: "sc-teal",    icon: "fa-arrows-rotate",  value: syncedTotal,                  label: "Synced to Farmers",chip: syncPct + "% live", round: false, decor: waveSvg("#14b8a6") }
    ];

    const r1El = document.getElementById("statRow1");
    const r2El = document.getElementById("statRow2");
    if (r1El && r2El) {
      r1El.innerHTML = row1.map(renderStatCard).join("");
      r2El.innerHTML = row2.map(renderStatCard).join("");
    }

    const ci = document.getElementById("navCountInfo");
    const cf = document.getElementById("navCountFarmers");
    const co = document.getElementById("navCountOfficers");
    if (ci) ci.textContent = infoTotal;
    if (cf) cf.textContent = data.farmers ?? 0;
    if (co) co.textContent = data.officers ?? 0;

    // Sub-page creative mini stat strips
    const ist = document.getElementById("infoStatTotal");
    const iss = document.getElementById("infoStatSynced");
    const osa = document.getElementById("officerStatAudits");
    if (ist) ist.textContent = infoTotal;
    if (iss) iss.textContent = syncedTotal;
    if (osa) osa.textContent = data.audit_events ?? 0;
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] || ""))).toUpperCase();
  }

  function actionPillClass(action) {
    const a = String(action || "").toUpperCase();
    if (a.includes("LOGIN")) return "login";
    if (a.includes("DELETE") || a.includes("REMOVE")) return "delete";
    if (a.includes("APPROVE") || a.includes("RESTORE")) return "approve";
    if (a.includes("UPDATE") || a.includes("EDIT") || a.includes("REVOKE")) return "update";
    if (a.includes("CREATE") || a.includes("ADD") || a.includes("REPLY")) return "create";
    return "default";
  }

  function stampCategoryCounts() {
    document.querySelectorAll("#adminCategoryGrid .adm-mirror-card, #adminCategoryGrid .fd-qcard").forEach(card => {
      const catId = card.dataset.catId;
      const def = getCatDef(catId);
      if (!def) return;
      const matchLow = def.apiCategory.toLowerCase();
      const cnt = allInfoRows.filter(r => {
        const cat = (r.category || "").toLowerCase();
        if (def.id === "mandi") return cat === "market price" || cat === "apmc / mandi rates";
        return cat === matchLow;
      }).length;
      if (card.classList.contains("adm-mirror-card")) {
        const textHost = card.querySelector(".ag-tk-body, .ag-sup-text");
        if (!textHost) return;
        let badge = textHost.querySelector(".adm-mirror-badge");
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "adm-mirror-badge";
          textHost.appendChild(badge);
        }
        badge.textContent = cnt + (cnt === 1 ? " update" : " updates");
        badge.classList.toggle("has-data", cnt > 0);
      } else {
        let badge = card.querySelector(".adm-cat-count-badge");
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "adm-cat-count-badge";
          card.appendChild(badge);
        }
        badge.textContent = cnt + (cnt === 1 ? " item" : " items");
        badge.classList.toggle("has-data", cnt > 0);
      }
    });
  }

  /* =====================================================================
     SECTION 1: INFORMATION UPDATE
     ===================================================================== */
  async function loadInfo() {
    const { ok, status, data } = await api("/api/admin/info");
    if (handleAuthFailure(status, data) || !ok) return;
    allInfoRows = Array.isArray(data.info) ? data.info : [];
    const totEl = document.getElementById("allInfoTotalCount");
    if (totEl) totEl.textContent = allInfoRows.length;
    const syncedEl = document.getElementById("infoStatSynced");
    if (syncedEl) syncedEl.textContent = allInfoRows.filter(r => r.audience === "farmer" && r.status === "published").length;
    populateInfoCatFilter();
    stampCategoryCounts();
    renderInfoTable();
    if (selectedCatId) renderCategoryRecordsTable();
    // Auto-open editor if redirected via ?edit=<id> from All Information Updates page
    if (CURRENT_PAGE === "info" && !editingInfoId && window.__pendingEditId) {
      const pid = window.__pendingEditId;
      window.__pendingEditId = null;
      startEditInfo(pid);
    }
  }
  window.loadInfo = loadInfo;

  function populateInfoCatFilter() {
    const sel = document.getElementById("infoCatFilter");
    if (!sel) return;
    const prev = sel.value || "all";
    const cats = new Set(ADMIN_CATEGORIES.map(c => c.apiCategory));
    allInfoRows.forEach(r => { if (r.category) cats.add(r.category); });
    const sorted = Array.from(cats).sort();
    sel.innerHTML =
      '<option value="all">All Categories</option>' +
      sorted.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join("");
    if (sorted.includes(prev) || prev === "all") sel.value = prev;
  }

  function infoRowHtml(r) {
    return (
      '<tr>' +
        '<td><span class="ai-title">' + esc(r.title) + '</span>' +
          '<span class="ai-snippet" title="' + esc(r.content || "") + '">' + esc(r.content || "") + '</span></td>' +
        '<td>' + esc(r.category) + '</td>' +
        '<td class="col-center"><span class="badge ' + esc(r.audience) + '">' + (r.audience === "farmer" ? "Farmer &amp; Officer" : "Officer Only") + '</span></td>' +
        '<td class="col-center"><span class="badge ' + (r.status === "published" ? "published" : "pending") + '">' + esc(r.status) + '</span></td>' +
        '<td><div class="ai-author"><strong>' + esc(r.created_by_name || "—") + '</strong><span class="badge ' + esc(r.created_by_role || "admin") + '">' + esc(r.created_by_role || "") + '</span></div></td>' +
        '<td class="ai-ts">' + esc(fmt(r.created_at)) + '</td>' +
        '<td class="col-center">' + (r.updated_by_name ? '<div class="ai-author" style="align-items:center"><strong>' + esc(r.updated_by_name) + '</strong><span class="badge ' + esc(r.updated_by_role || "admin") + '">' + esc(r.updated_by_role || "") + '</span></div>' : '—') + '</td>' +
        '<td class="col-center ai-ts">' + (r.updated_at ? esc(fmt(r.updated_at)) : '—') + '</td>' +
        '<td class="col-center"><div class="action-btns">' +
          '<button type="button" class="mini-btn view" title="View full details" onclick="viewInfoDetail(' + r.id + ')"><i class="fa-solid fa-eye"></i></button>' +
          '<button type="button" class="mini-btn edit" title="Edit record" onclick="startEditInfo(' + r.id + ')"><i class="fa-solid fa-pen"></i> Edit</button>' +
          '<button type="button" class="mini-btn del" title="Delete record" onclick="removeInfo(' + r.id + ')"><i class="fa-solid fa-trash"></i></button>' +
        '</div></td>' +
      '</tr>'
    );
  }

  window.viewInfoDetail = function (id) {
    const r = allInfoRows.find(x => x.id === id);
    if (!r) return;
    if (!document.getElementById("admModalBackdrop")) {
      startEditInfo(id);
      return;
    }
    openAdminModal(
      '<i class="fa-solid fa-file-lines"></i> ' + esc(r.title),
      "Category: " + (r.category || "—") + "  •  Record #" + r.id,
      '<div class="adm-thread">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">' +
          '<span class="badge ' + esc(r.audience) + '">' + (r.audience === "farmer" ? "Farmer &amp; Officer" : "Officer Only") + '</span>' +
          '<span class="badge ' + (r.status === "published" ? "published" : "pending") + '">' + esc(r.status) + '</span>' +
          '<span class="adm-pill channel">Created: ' + esc(fmt(r.created_at)) + ' by ' + esc(r.created_by_name || "—") + '</span>' +
          (r.updated_at ? '<span class="adm-pill officer">Updated: ' + esc(fmt(r.updated_at)) + ' by ' + esc(r.updated_by_name || "—") + '</span>' : '') +
        '</div>' +
        '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;font-size:0.90rem;line-height:1.6;white-space:pre-wrap;color:#1e293b">' + esc(r.content || "No details provided.") + '</div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
          '<button type="button" class="adm-btn soft sm" onclick="closeAdminModal();startEditInfo(' + r.id + ')"><i class="fa-solid fa-pen"></i> Edit Record</button>' +
          '<button type="button" class="adm-btn danger sm" onclick="closeAdminModal();removeInfo(' + r.id + ')"><i class="fa-solid fa-trash"></i> Delete</button>' +
        '</div>' +
      '</div>'
    );
  };

  function renderInfoTable() {
    const tbody = document.getElementById("infoRows");
    if (!tbody) return;
    const q = (document.getElementById("infoSearchInput")?.value || "").trim().toLowerCase();
    const catFilter = document.getElementById("infoCatFilter")?.value || "all";
    const rows = allInfoRows.filter(r => {
      if (catFilter !== "all" && r.category !== catFilter) return false;
      if (!q) return true;
      return (
        (r.title || "").toLowerCase().includes(q) ||
        (r.category || "").toLowerCase().includes(q) ||
        (r.content || "").toLowerCase().includes(q) ||
        (r.created_by_name || "").toLowerCase().includes(q)
      );
    });

    tbody.innerHTML = rows.length === 0
      ? '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:24px">No information records match your filter.</td></tr>'
      : rows.map(infoRowHtml).join("");
  }
  window.renderInfoTable = renderInfoTable;

  window.selectInfoCategory = function (catId, keepEdit) {
    const def = getCatDef(catId);
    if (!def) return;
    selectedCatId = catId;
    if (!keepEdit) editingInfoId = null;

    document.querySelectorAll("#adminCategoryGrid .adm-mirror-card, #adminCategoryGrid .fd-qcard").forEach(card => {
      card.classList.toggle("adm-cat-card-active", card.dataset.catId === catId);
    });

    const container = document.getElementById("categoryEditorContainer");
    if (!container) return;

    const editingRow = editingInfoId ? allInfoRows.find(r => r.id === editingInfoId) : null;
    const titleVal = editingRow ? editingRow.title : "";
    const contentVal = editingRow ? editingRow.content : "";
    const audVal = editingRow ? editingRow.audience : "farmer";
    const statVal = editingRow ? editingRow.status : "published";
    const catVal = editingRow ? editingRow.category : def.apiCategory;

    container.innerHTML =
      '<div class="adm-editor-box">' +
        '<div class="adm-editor-head">' +
          '<div class="adm-editor-head-left">' +
            '<div class="adm-editor-ic" style="background:' + def.color + '"><i class="fa-solid ' + def.icon + '"></i></div>' +
            '<div>' +
              '<h3 style="margin:0;font-size:1.08rem">' + (editingRow ? 'Edit ' : 'Add / Update ') + esc(def.name) + '</h3>' +
              '<p style="margin:3px 0 0 0;font-size:0.82rem;color:var(--muted)">' + esc(def.desc) + '</p>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="adm-btn soft sm" onclick="openFeatureView(\'' + esc(def.id) + '\')"><i class="fa-solid fa-table-list"></i> Manage Live Records</button>' +
            '<button type="button" class="adm-btn ghost sm" onclick="closeCategoryEditor()"><i class="fa-solid fa-xmark"></i> Close</button>' +
          '</div>' +
        '</div>' +

        '<form id="catInfoForm" novalidate>' +
          '<input type="hidden" id="catEditId" value="' + (editingRow ? editingRow.id : "") + '">' +
          '<div class="adm-field-grid">' +
            '<div class="adm-field">' +
              '<label for="catTitle">Update Title <span style="color:#dc2626">*</span></label>' +
              '<input type="text" id="catTitle" value="' + esc(titleVal) + '" placeholder="e.g., ' + esc(def.name) + ' advisory update" required minlength="3">' +
            '</div>' +
            '<div class="adm-field">' +
              '<label for="catName">Category Tag</label>' +
              '<input type="text" id="catName" value="' + esc(catVal) + '" readonly style="background:#f1f5f9;color:#334155">' +
            '</div>' +
            '<div class="adm-field">' +
              '<label for="catAudience">Visible On</label>' +
              '<select id="catAudience">' +
                '<option value="farmer"' + (audVal === "farmer" ? " selected" : "") + '>Farmer Page &amp; Officer Page (Recommended)</option>' +
                '<option value="internal"' + (audVal === "internal" ? " selected" : "") + '>Officer &amp; Admin Only (Internal)</option>' +
              '</select>' +
            '</div>' +
            '<div class="adm-field">' +
              '<label for="catStatus">Publish Status</label>' +
              '<select id="catStatus">' +
                '<option value="published"' + (statVal === "published" ? " selected" : "") + '>Published (Live immediately)</option>' +
                '<option value="draft"' + (statVal === "draft" ? " selected" : "") + '>Draft (Hidden from farmers)</option>' +
              '</select>' +
            '</div>' +
            '<div class="adm-field span-2">' +
              '<label for="catContent">Information / Guidance Details <span style="color:#dc2626">*</span></label>' +
              '<textarea id="catContent" rows="4" required minlength="3" placeholder="Enter accurate details that will appear on the Farmer and Officer pages...">' + esc(contentVal) + '</textarea>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
            '<button type="submit" class="adm-btn primary"><i class="fa-solid fa-floppy-disk"></i> ' + (editingRow ? 'Save Update' : 'Publish to Farmer &amp; Officer Pages') + '</button>' +
            (editingRow ? '<button type="button" class="adm-btn ghost" onclick="selectInfoCategory(\'' + esc(def.id) + '\', false)">Cancel Edit</button>' : '') +
            '<span class="adm-sync-badge"><i class="fa-solid fa-bolt"></i> Syncs immediately via central database</span>' +
          '</div>' +
        '</form>' +

        '<div style="margin-top:20px">' +
          '<h4 style="margin:0 0 10px 0;font-size:0.94rem;color:#1e293b"><i class="fa-solid fa-list-check" style="color:' + def.color + '"></i> Existing ' + esc(def.name) + ' Updates</h4>' +
          '<div class="table-scroll">' +
            '<table class="data-table">' +
              '<thead><tr><th>Title</th><th>Category</th><th>Audience</th><th>Status</th><th>Created By</th><th>Created</th><th>Updated By</th><th>Updated</th><th>Actions</th></tr></thead>' +
              '<tbody id="catInfoRows"></tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</div>';

    container.style.display = "block";
    document.getElementById("catInfoForm").addEventListener("submit", submitCategoryInfo);
    renderCategoryRecordsTable();
    container.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  function renderCategoryRecordsTable() {
    const tbody = document.getElementById("catInfoRows");
    if (!tbody || !selectedCatId) return;
    const def = getCatDef(selectedCatId);
    if (!def) return;
    const matchLow = def.apiCategory.toLowerCase();
    const rows = allInfoRows.filter(r => {
      const cat = (r.category || "").toLowerCase();
      if (def.id === "mandi") return cat === "market price" || cat === "apmc / mandi rates";
      return cat === matchLow;
    });
    tbody.innerHTML = rows.length === 0
      ? '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">No updates added in <b>' + esc(def.name) + '</b> yet. Use the form above to publish one.</td></tr>'
      : rows.slice(0, 50).map(infoRowHtml).join("");
  }

  window.closeCategoryEditor = function () {
    selectedCatId = null;
    editingInfoId = null;
    document.querySelectorAll("#adminCategoryGrid .adm-mirror-card, #adminCategoryGrid .fd-qcard").forEach(c => c.classList.remove("adm-cat-card-active"));
    const container = document.getElementById("categoryEditorContainer");
    if (container) { container.style.display = "none"; container.innerHTML = ""; }
    closeFeatureView();
  };

  async function submitCategoryInfo(e) {
    e.preventDefault();
    const id = document.getElementById("catEditId")?.value || "";
    const payload = {
      title: (document.getElementById("catTitle")?.value || "").trim(),
      category: (document.getElementById("catName")?.value || "").trim(),
      content: (document.getElementById("catContent")?.value || "").trim(),
      audience: document.getElementById("catAudience")?.value || "farmer",
      status: document.getElementById("catStatus")?.value || "published"
    };
    if (payload.title.length < 3 || !payload.category || payload.content.length < 3) {
      toast("error", "Title, category, and details are required (min 3 characters).");
      return;
    }
    const { ok, status, data } = await api(id ? "/api/admin/info/" + id : "/api/admin/info", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    if (handleAuthFailure(status, data)) return;
    if (ok) {
      toast("success", (data.message || "Information saved.") + " Synced to Farmer & Officer pages.");
      editingInfoId = null;
      signalCrossPortalSync();
      await Promise.all([loadInfo(), loadStats(), loadAudit()]);
      if (selectedCatId) selectInfoCategory(selectedCatId, false);
    } else {
      toast("error", (data && data.error) || "Failed to save update.");
    }
  }

  window.startEditInfo = function (id) {
    if (CURRENT_PAGE === "all-info") {
      window.location.href = "admin-information-update.html?edit=" + encodeURIComponent(id);
      return;
    }
    const row = allInfoRows.find(r => r.id === id);
    if (!row) return;
    editingInfoId = id;
    const def = getCatDefByApiName(row.category) ||
      (row.category === "APMC / Mandi Rates" ? getCatDef("mandi") : ADMIN_CATEGORIES[0]);
    if (CURRENT_PAGE !== "info") {
      window.location.href = "admin-information-update.html?edit=" + encodeURIComponent(id);
      return;
    }
    selectInfoCategory(def.id, true);
  };

  window.removeInfo = async function (id) {
    if (!confirm("Delete this information update from the central database?")) return;
    const { ok, status, data } = await api("/api/admin/info/" + id, { method: "DELETE" });
    if (handleAuthFailure(status, data)) return;
    if (ok) {
      toast("success", data.message || "Record deleted.");
      signalCrossPortalSync();
      if (editingInfoId === id) editingInfoId = null;
      await Promise.all([loadInfo(), loadStats(), loadAudit()]);
    } else {
      toast("error", (data && data.error) || "Delete failed.");
    }
  };

  /* ---------- Embedded Live Module Management View ---------- */
  window.openFeatureView = function (id) {
    if (id === "personal_advisory") id = "advisory";
    if (id === "community_farmer" || id === "forum") id = "community_forum";
    const def = getCatDef(id);
    if (typeof window.renderStaffManagementModule === "function") {
      window.renderStaffManagementModule(id, "admin");
      const mv = document.getElementById("moduleView");
      if (mv) {
        mv.style.display = "block";
        mv.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    const box = document.getElementById("moduleView");
    if (!box || !def) return;
    let bodyHtml = "";
    if (id === "schemes" && typeof window.schemesPage === "function") bodyHtml = window.schemesPage(def);
    else if (id === "mandi" && typeof window.mandiPage === "function") bodyHtml = window.mandiPage(def);
    else if (id === "disease" && typeof window.diseasePage === "function") bodyHtml = window.diseasePage(def);
    else if (id === "weather" && typeof window.weatherPage === "function") bodyHtml = window.weatherPage(def);
    else if (id === "advisory" && typeof window.adminAdvisoryPage === "function") bodyHtml = window.adminAdvisoryPage(def);
    else if (id === "marketplace" && typeof window.staffMarketplacePage === "function") bodyHtml = window.staffMarketplacePage();
    else {
      bodyHtml = '<div class="adm-empty"><i class="fa-solid ' + def.icon + '"></i><b>' + esc(def.name) + '</b><br>Use the form above to publish updates for this section.</div>';
    }
    box.innerHTML =
      '<div style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;background:#fff;padding:12px 16px;border-radius:12px;border:1px solid #e2e8f0">' +
        '<button type="button" class="adm-btn ghost sm" onclick="closeFeatureView()"><i class="fa-solid fa-arrow-left"></i> Hide Live Records</button>' +
        '<b><i class="fa-solid ' + def.icon + '" style="color:' + def.color + '"></i> ' + esc(def.name) + ' Records</b>' +
      '</div>' +
      '<div>' + bodyHtml + '</div>';
    box.style.display = "block";
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  window.closeFeatureView = function () {
    const box = document.getElementById("moduleView");
    if (box) { box.style.display = "none"; box.innerHTML = ""; }
  };

  /* =====================================================================
     SECTION 2 & 3: FARMER DETAILS + OFFICER DETAILS
     ===================================================================== */
  async function loadUsers() {
    const { ok, status, data } = await api("/api/admin/users");
    if (handleAuthFailure(status, data) || !ok) return;
    allUsers = Array.isArray(data.users) ? data.users : [];
    renderFarmersTable();
    renderOfficersTable();
  }
  window.loadUsers = loadUsers;

  function renderFarmersTable() {
    const tbody = document.getElementById("farmerRows");
    if (!tbody) return;
    const q = (document.getElementById("farmerSearchInput")?.value || "").trim().toLowerCase();
    const farmers = allUsers.filter(u => {
      if (u.role !== "farmer") return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.location || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q)
      );
    });

    const allFarmers = allUsers.filter(u => u.role === "farmer");
    const cf = document.getElementById("navCountFarmers");
    if (cf) cf.textContent = allFarmers.length;
    const fTot = document.getElementById("farmerStatTotal");
    const fAct = document.getElementById("farmerStatActive");
    const fLoc = document.getElementById("farmerStatLocations");
    if (fTot) fTot.textContent = allFarmers.length;
    if (fAct) fAct.textContent = allFarmers.filter(u => u.approved).length;
    if (fLoc) fLoc.textContent = new Set(allFarmers.map(u => (u.location || "").trim()).filter(l => l && l !== "-")).size;

    tbody.innerHTML = farmers.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px">No registered farmers found.</td></tr>'
      : farmers.map(f =>
        '<tr>' +
          '<td>#' + esc(f.id) + '</td>' +
          '<td><div class="adm-person">' +
            '<span class="adm-avatar farmer">' + esc(initials(f.name)) + '</span>' +
            '<a class="adm-name-link" href="admin-farmer-activity.html?id=' + encodeURIComponent(f.id) + '" title="Click to open complete farmer activity history">' +
              esc(f.name) +
            '</a>' +
          '</div></td>' +
          '<td><i class="fa-solid fa-location-dot" style="color:var(--farmer);margin-right:4px"></i>' + esc(f.location && f.location !== "-" ? f.location : "Not specified") + '</td>' +
          '<td>' + esc(f.phone || "—") + '</td>' +
          '<td>' + esc(f.email) + '</td>' +
          '<td><span class="adm-status-dot ' + (f.approved ? "ok" : "pending") + '">' + (f.approved ? "Active" : "Suspended") + '</span></td>' +
          '<td style="white-space:nowrap">' + esc(fmt(f.created_at)) + '</td>' +
          '<td><div class="action-btns">' +
            '<a class="adm-btn soft sm" href="admin-farmer-activity.html?id=' + encodeURIComponent(f.id) + '"><i class="fa-solid fa-clock-rotate-left"></i> Activity</a>' +
            '<button type="button" class="mini-btn ok" onclick="toggleUser(' + f.id + ',' + (f.approved ? 0 : 1) + ')">' + (f.approved ? '<i class="fa-solid fa-pause"></i> Suspend' : '<i class="fa-solid fa-check"></i> Activate') + '</button>' +
            '<button type="button" class="mini-btn del" onclick="deleteUser(' + f.id + ')"><i class="fa-solid fa-trash"></i></button>' +
          '</div></td>' +
        '</tr>'
      ).join("");
  }
  window.renderFarmersTable = renderFarmersTable;

  function renderOfficersTable() {
    const tbody = document.getElementById("officerRows");
    if (!tbody) return;
    const q = (document.getElementById("officerSearchInput")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("officerStatusFilter")?.value || "all";
    const officers = allUsers.filter(u => {
      if (u.role !== "officer") return false;
      if (statusFilter === "active" && !u.approved) return false;
      if (statusFilter === "pending" && u.approved) return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q) ||
        (u.location || "").toLowerCase().includes(q)
      );
    });

    const allOfficers = allUsers.filter(u => u.role === "officer");
    const co = document.getElementById("navCountOfficers");
    if (co) co.textContent = allOfficers.length;
    const oTot = document.getElementById("officerStatTotal");
    const oAct = document.getElementById("officerStatActive");
    if (oTot) oTot.textContent = allOfficers.length;
    if (oAct) oAct.textContent = allOfficers.filter(u => u.approved).length;

    tbody.innerHTML = officers.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px">No officers found. Use <b>Add Officer</b> to onboard a new officer.</td></tr>'
      : officers.map(o => {
        const deptText = (o.department && String(o.department).trim()) ||
          (o.location && o.location !== "-" ? o.location : "Not specified");
        return (
          '<tr>' +
            '<td><div class="adm-person">' +
              '<span class="adm-avatar officer">' + esc(initials(o.name)) + '</span>' +
              '<div>' +
                '<a class="adm-name-link" href="admin-officer-activity.html?id=' + encodeURIComponent(o.id) + '" title="Click to open full officer activity details">' +
                  esc(o.name) +
                '</a>' +
                '<div style="font-size:0.74rem;color:#64748b">Officer #' + esc(o.id) + '</div>' +
              '</div>' +
            '</div></td>' +
            '<td><code>' + esc(o.email) + '</code>' +
              (o.phone ? '<div style="font-size:0.75rem;color:#64748b;margin-top:2px"><i class="fa-solid fa-phone" style="font-size:0.68rem"></i> ' + esc(o.phone) + '</div>' : '') +
            '</td>' +
            '<td><i class="fa-solid fa-building-user" style="color:#1d4ed8;margin-right:5px"></i>' + esc(deptText) + '</td>' +
            '<td style="white-space:nowrap">' + esc(fmt(o.created_at)) + '</td>' +
            '<td><span class="adm-status-dot ' + (o.approved ? "ok" : "pending") + '">' + (o.approved ? "Active" : "Pending") + '</span></td>' +
            '<td><div class="action-btns">' +
              '<a class="adm-btn soft sm" href="admin-officer-activity.html?id=' + encodeURIComponent(o.id) + '"><i class="fa-solid fa-chart-line"></i> View Activity</a>' +
              '<button type="button" class="mini-btn ok" onclick="toggleUser(' + o.id + ',' + (o.approved ? 0 : 1) + ')">' + (o.approved ? '<i class="fa-solid fa-pause"></i> Suspend' : '<i class="fa-solid fa-check"></i> Approve') + '</button>' +
              '<button type="button" class="mini-btn del" onclick="deleteUser(' + o.id + ')"><i class="fa-solid fa-trash"></i></button>' +
            '</div></td>' +
          '</tr>'
        );
      }).join("");
  }
  window.renderOfficersTable = renderOfficersTable;

  async function refreshOfficersPage() {
    await Promise.all([loadUsers(), loadStats(), loadAudit()]);
  }
  window.refreshOfficersPage = refreshOfficersPage;

  window.toggleUser = async function (id, approved) {
    const { ok, status, data } = await api("/api/admin/users/" + id + "/approval", {
      method: "POST",
      body: JSON.stringify({ approved: !!approved })
    });
    if (handleAuthFailure(status, data)) return;
    if (ok) {
      toast("success", data.message || "User status updated.");
      signalCrossPortalSync();
      await Promise.all([loadUsers(), loadStats(), loadAudit()]);
    } else {
      toast("error", (data && data.error) || "Action failed.");
    }
  };

  window.deleteUser = async function (id) {
    if (!confirm("Delete this user account permanently? This action cannot be undone.")) return;
    const { ok, status, data } = await api("/api/admin/users/" + id, { method: "DELETE" });
    if (handleAuthFailure(status, data)) return;
    if (ok) {
      toast("success", data.message || "User deleted.");
      signalCrossPortalSync();
      await Promise.all([loadUsers(), loadStats(), loadAudit()]);
    } else {
      toast("error", (data && data.error) || "Delete failed.");
    }
  };

  /* ---------- Audit Log ---------- */
  async function loadAudit() {
    const { ok, status, data } = await api("/api/admin/audit");
    if (handleAuthFailure(status, data) || !ok) return;
    allAuditRows = Array.isArray(data.audit) ? data.audit : [];
    const tbody = document.getElementById("auditRows");
    if (!tbody) return;
    tbody.innerHTML = allAuditRows.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px">No audit events recorded yet.</td></tr>'
      : allAuditRows.slice(0, 120).map(a =>
        '<tr>' +
          '<td style="white-space:nowrap">' + esc(fmt(a.timestamp)) + '</td>' +
          '<td><strong>' + esc(a.user_name) + '</strong></td>' +
          '<td><span class="badge ' + esc(a.user_role) + '">' + esc(a.user_role) + '</span></td>' +
          '<td><span class="adm-act-pill ' + actionPillClass(a.action) + '">' + esc(a.action) + '</span></td>' +
          '<td>' + esc(a.entity) + (a.entity_id ? ' #' + esc(a.entity_id) : '') + '</td>' +
          '<td>' + esc(a.details || "") + '</td>' +
        '</tr>'
      ).join("");
  }
  window.loadAudit = loadAudit;

  /* =====================================================================
     MODAL HELPERS
     ===================================================================== */
  function openAdminModal(titleHtml, subtitleText, bodyHtml) {
    document.getElementById("admModalTitle").innerHTML = titleHtml;
    document.getElementById("admModalSubtitle").textContent = subtitleText || "";
    document.getElementById("admModalBody").innerHTML = bodyHtml;
    document.getElementById("admModalBackdrop").classList.add("open");
  }

  window.closeAdminModal = function () {
    document.getElementById("admModalBackdrop")?.classList.remove("open");
  };

  document.getElementById("admModalBackdrop")?.addEventListener("click", function (e) {
    if (e.target === this) closeAdminModal();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeAdminModal();
  });

  /* ---------- Farmer Full Activity Page Navigation ---------- */
  window.openFarmerHistory = function (farmerId) {
    if (!farmerId) return;
    window.location.href = "admin-farmer-activity.html?id=" + encodeURIComponent(farmerId);
  };

  /* ---------- Dedicated Farmer Activity Details Page Renderer ---------- */
  let faActiveSection = "all";

  function faDateKey(ts) {
    if (!ts) return "";
    const m = String(ts).match(/^\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : "";
  }

  function faInDateRange(ts, fromVal, toVal) {
    if (!fromVal && !toVal) return true;
    const dk = faDateKey(ts);
    if (!dk) return false;
    if (fromVal && dk < fromVal) return false;
    if (toVal && dk > toVal) return false;
    return true;
  }

  function faMatchesQuery(query, fields) {
    if (!query) return true;
    const hay = fields.filter(v => v != null && v !== "").join(" ").toLowerCase();
    return hay.includes(query);
  }

  function faStatusBadge(val) {
    const s = String(val || "recorded").trim();
    const low = s.toLowerCase();
    let cls = "gray";
    if (["active", "resolved", "completed", "ok", "approved", "healthy", "success", "matched"].some(k => low.includes(k))) cls = "green";
    else if (["open", "in_progress", "progress", "assigned", "pending", "submitted"].some(k => low.includes(k))) cls = "blue";
    else if (["warn", "moderate", "medium", "follow", "review"].some(k => low.includes(k))) cls = "amber";
    else if (["delete", "error", "fail", "reject", "suspend", "high", "critical", "diseased", "invalid"].some(k => low.includes(k))) cls = "red";
    return '<span class="fa-badge ' + cls + '">' + esc(s.replace(/_/g, " ")) + '</span>';
  }

  function faRoleBadge(role, isOfficial) {
    const r = String(role || "system").toLowerCase();
    let cls = "gray";
    if (r === "farmer") cls = "green";
    else if (r === "officer") cls = "blue";
    else if (r === "admin") cls = "purple";
    else if (r === "system") cls = "teal";
    return '<span class="fa-badge ' + cls + '">' + esc(r.toUpperCase() + (isOfficial ? " • OFFICIAL" : "")) + '</span>';
  }

  function faConfPct(conf) {
    if (conf == null || conf === "") return null;
    const n = Number(conf);
    if (Number.isNaN(n)) return null;
    return Math.max(0, Math.min(100, Math.round(n <= 1 ? n * 100 : n)));
  }

  function faBuildTimeline(d) {
    const events = [];
    const fName = (d.farmer && d.farmer.name) || "Farmer";
    if (d.farmer && d.farmer.created_at) {
      events.push({
        ts: d.farmer.created_at,
        module: "Account",
        badgeCls: "green",
        actor: fName,
        actorRole: "farmer",
        summary: "Registered farmer account (" + (d.farmer.location && d.farmer.location !== "-" ? d.farmer.location : "Location not specified") + ")",
        ref: "User #" + d.farmer.id
      });
    }
    (d.community_conversations || []).forEach(c => {
      const msgs = c.messages || [];
      if (!msgs.length) {
        events.push({
          ts: c.last_message_at || c.created_at || "",
          module: "Officer Chat",
          badgeCls: "green",
          actor: fName,
          actorRole: "farmer",
          summary: "Opened conversation: " + (c.subject || "Officer Conversation") + (c.category ? " [" + c.category + "]" : ""),
          ref: "Thread #" + c.id
        });
      }
      msgs.forEach(m => {
        const attach = m.document_name ? " [Doc: " + m.document_name + "]" : (m.image_path ? " [Image attached]" : "");
        events.push({
          ts: m.created_at || c.last_message_at || "",
          module: "Officer Chat",
          badgeCls: "blue",
          actor: m.sender_name || (m.sender_role || "user"),
          actorRole: m.sender_role || "farmer",
          summary: (c.subject ? c.subject + " — " : "") + (m.message_text || "") + attach,
          ref: "Thread #" + c.id
        });
      });
    });
    (d.personal_advisories || []).forEach(a => {
      events.push({
        ts: a.created_at || "",
        module: "Personal Advisory",
        badgeCls: "teal",
        actor: fName,
        actorRole: "farmer",
        summary: "Requested advisory for " + (a.crop_name || "crop") + (a.farmer_question ? ": " + a.farmer_question : ""),
        ref: "Advisory #" + a.id
      });
      (a.officer_guidance || []).forEach(g => {
        events.push({
          ts: g.created_at || "",
          module: "Officer Guidance",
          badgeCls: "blue",
          actor: g.officer_name || "Officer",
          actorRole: g.officer_role || "officer",
          summary: "[" + (g.guidance_type || "guidance") + "] " + (g.content || ""),
          ref: "Advisory #" + a.id
        });
      });
      (a.followups || []).forEach(fu => {
        if (fu.farmer_message) {
          events.push({
            ts: fu.created_at || "",
            module: "Advisory Follow-up",
            badgeCls: "green",
            actor: fName,
            actorRole: "farmer",
            summary: fu.farmer_message,
            ref: "Advisory #" + a.id
          });
        }
        if (fu.system_response) {
          events.push({
            ts: fu.created_at || "",
            module: "Advisory Response",
            badgeCls: "teal",
            actor: "Smart Agri System",
            actorRole: "system",
            summary: fu.system_response,
            ref: "Advisory #" + a.id
          });
        }
      });
      (a.alerts || []).forEach(al => {
        events.push({
          ts: al.created_at || "",
          module: "Advisory Alert",
          badgeCls: "amber",
          actor: "Smart Agri System",
          actorRole: "system",
          summary: (al.title ? al.title + " — " : "") + (al.message || al.event_type || ""),
          ref: "Advisory #" + a.id
        });
      });
    });
    (d.forum_posts || []).forEach(p => {
      events.push({
        ts: p.created_at || "",
        module: "Forum Post",
        badgeCls: "purple",
        actor: p.farmer_name || fName,
        actorRole: "farmer",
        summary: (p.title || "Post") + " — " + (p.content || ""),
        ref: "Post #" + p.id
      });
      (p.replies || []).forEach(r => {
        events.push({
          ts: r.created_at || "",
          module: "Forum Reply",
          badgeCls: r.is_official ? "blue" : "purple",
          actor: r.user_name || (r.user_role || "user"),
          actorRole: r.user_role || "farmer",
          summary: "On \"" + (p.title || "Post #" + p.id) + "\": " + (r.content || ""),
          ref: "Post #" + p.id
        });
      });
    });
    (d.forum_replies_elsewhere || []).forEach(r => {
      events.push({
        ts: r.created_at || "",
        module: "Forum Reply",
        badgeCls: "purple",
        actor: fName,
        actorRole: "farmer",
        summary: "Replied on \"" + (r.post_title || "Post #" + r.post_id) + "\" by " + (r.post_author || "farmer") + ": " + (r.content || ""),
        ref: "Post #" + r.post_id
      });
    });
    (d.disease_scans || []).forEach(s => {
      const pct = faConfPct(s.confidence);
      events.push({
        ts: s.created_at || "",
        module: "Disease Scan",
        badgeCls: "red",
        actor: fName,
        actorRole: "farmer",
        summary: (s.crop || "Unknown crop") + " — " + (s.condition || s.status || "Scanned") + (pct != null ? " (" + pct + "% confidence)" : ""),
        ref: "Scan #" + s.id
      });
    });
    (d.crop_match_evaluations || []).forEach(m => {
      events.push({
        ts: m.created_at || "",
        module: "Crop Recommendation",
        badgeCls: "green",
        actor: fName,
        actorRole: "farmer",
        summary: (m.location_name || "Location") + " (" + (m.season || "Season") + ", " + (m.soil_type || "Soil") + ") → " + (m.top_crops_summary || "Evaluated"),
        ref: "Match #" + m.id
      });
    });
    events.sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")));
    return events;
  }

  function renderFarmerActivityProfile(f) {
    const el = document.getElementById("faProfileCard");
    if (!el) return;
    const loc = f.location && f.location !== "-" ? f.location : "Not specified";
    el.innerHTML =
      '<div class="fa-profile-top">' +
        '<div class="fa-profile-id">' +
          '<div class="fa-profile-avatar">' + esc(initials(f.name || "F")) + '</div>' +
          '<div style="min-width:0">' +
            '<h1 class="fa-profile-title">' + esc(f.name || "Farmer") + '</h1>' +
            '<div class="fa-profile-sub">' +
              '<span class="fa-badge-light"><i class="fa-solid fa-hashtag"></i> Farmer ID: ' + esc(f.id) + '</span>' +
              '<span class="fa-badge-light' + (f.approved ? '' : ' suspended') + '">' +
                '<i class="fa-solid ' + (f.approved ? 'fa-circle-check' : 'fa-circle-pause') + '"></i> ' +
                (f.approved ? 'Active Account' : 'Suspended Account') +
              '</span>' +
              '<span class="fa-badge-light"><i class="fa-solid fa-tractor"></i> Role: ' + esc((f.role || "farmer").toUpperCase()) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="fa-meta-grid">' +
        '<div class="fa-meta-item"><span><i class="fa-solid fa-phone"></i> Phone</span><strong>' + esc(f.phone || "Not provided") + '</strong></div>' +
        '<div class="fa-meta-item"><span><i class="fa-solid fa-envelope"></i> Email</span><strong>' + esc(f.email || "Not provided") + '</strong></div>' +
        '<div class="fa-meta-item"><span><i class="fa-solid fa-location-dot"></i> Place / Location</span><strong>' + esc(loc) + '</strong></div>' +
        '<div class="fa-meta-item"><span><i class="fa-regular fa-calendar-check"></i> Registered On</span><strong>' + esc(fmt(f.created_at)) + '</strong></div>' +
      '</div>';
  }

  function renderFarmerActivityPage() {
    const d = lastFarmerHistory;
    if (!d) return;
    const f = d.farmer || {};
    const q = (document.getElementById("faSearchInput")?.value || "").trim().toLowerCase();
    const fromVal = (document.getElementById("faDateFrom")?.value || "").trim();
    const toVal = (document.getElementById("faDateTo")?.value || "").trim();

    renderFarmerActivityProfile(f);

    // Filter each dataset independently by search + date range (preserving full history when unfiltered)
    const allTimeline = faBuildTimeline(d);
    const fTimeline = allTimeline.filter(ev =>
      faInDateRange(ev.ts, fromVal, toVal) &&
      faMatchesQuery(q, [ev.ts, ev.module, ev.actor, ev.actorRole, ev.summary, ev.ref])
    );

    const fConvs = (d.community_conversations || []).filter(c => {
      const msgs = c.messages || [];
      const convDateMatch = faInDateRange(c.last_message_at || c.created_at, fromVal, toVal) ||
        msgs.some(m => faInDateRange(m.created_at, fromVal, toVal));
      if (!convDateMatch) return false;
      return faMatchesQuery(q, [
        c.subject, c.category, c.crop_name, c.status, c.assigned_officer_name,
        ...msgs.flatMap(m => [m.sender_name, m.sender_role, m.message_text, m.document_name])
      ]);
    }).map(c => {
      const msgs = (c.messages || []).filter(m =>
        (!fromVal && !toVal) || faInDateRange(m.created_at, fromVal, toVal)
      );
      return Object.assign({}, c, { _filteredMsgs: msgs });
    });

    const fAdvs = (d.personal_advisories || []).filter(a => {
      const fups = a.followups || [];
      const guid = a.officer_guidance || [];
      const alts = a.alerts || [];
      const dateOk = faInDateRange(a.created_at, fromVal, toVal) ||
        faInDateRange(a.updated_at, fromVal, toVal) ||
        fups.some(x => faInDateRange(x.created_at, fromVal, toVal)) ||
        guid.some(x => faInDateRange(x.created_at, fromVal, toVal)) ||
        alts.some(x => faInDateRange(x.created_at, fromVal, toVal));
      if (!dateOk) return false;
      return faMatchesQuery(q, [
        a.crop_name, a.crop_stage, a.advisory_type, a.soil_type, a.water_supply,
        a.location_name, a.farmer_question, a.status, a.workflow_status,
        ...fups.flatMap(x => [x.farmer_message, x.system_response]),
        ...guid.flatMap(x => [x.officer_name, x.officer_role, x.guidance_type, x.content, x.status]),
        ...alts.flatMap(x => [x.title, x.message, x.category, x.severity, x.event_type])
      ]);
    });

    const fPosts = (d.forum_posts || []).filter(p => {
      const reps = p.replies || [];
      const dateOk = faInDateRange(p.created_at, fromVal, toVal) ||
        reps.some(r => faInDateRange(r.created_at, fromVal, toVal));
      if (!dateOk) return false;
      return faMatchesQuery(q, [
        p.title, p.category, p.content, p.status, p.farmer_name,
        ...reps.flatMap(r => [r.user_name, r.user_role, r.content])
      ]);
    });

    const fOtherReplies = (d.forum_replies_elsewhere || []).filter(r =>
      faInDateRange(r.created_at, fromVal, toVal) &&
      faMatchesQuery(q, [r.post_title, r.post_category, r.post_author, r.content])
    );

    const fScans = (d.disease_scans || []).filter(s =>
      faInDateRange(s.created_at, fromVal, toVal) &&
      faMatchesQuery(q, [s.crop, s.condition, s.status, s.symptoms, s.reason, s.filename])
    );

    const fMatches = (d.crop_match_evaluations || []).filter(m =>
      faInDateRange(m.created_at, fromVal, toVal) &&
      faMatchesQuery(q, [m.location_name, m.agro_climatic_zone, m.soil_type, m.water_supply, m.season, m.top_crops_summary, m.status])
    );

    // Total counts for KPIs (overall unfiltered farmer totals)
    const rawConvs = d.community_conversations || [];
    const rawMsgs = rawConvs.reduce((s, c) => s + ((c.messages || []).length), 0);
    const rawAdvs = d.personal_advisories || [];
    const rawPosts = d.forum_posts || [];
    const rawOther = d.forum_replies_elsewhere || [];
    const rawScans = d.disease_scans || [];
    const rawMatches = d.crop_match_evaluations || [];

    const kpiGrid = document.getElementById("faKpiGrid");
    if (kpiGrid) {
      kpiGrid.innerHTML =
        '<div class="fa-kpi-card"><i class="fa-solid fa-clock-rotate-left" style="color:#6d28d9"></i><b>' + allTimeline.length + '</b><span>App Events</span></div>' +
        '<div class="fa-kpi-card"><i class="fa-solid fa-comments" style="color:#15803d"></i><b>' + rawConvs.length + '</b><span>Officer Threads (' + rawMsgs + ' msgs)</span></div>' +
        '<div class="fa-kpi-card"><i class="fa-solid fa-clipboard-check" style="color:#0f766e"></i><b>' + rawAdvs.length + '</b><span>Personal Advisories</span></div>' +
        '<div class="fa-kpi-card"><i class="fa-solid fa-users-line" style="color:#1d4ed8"></i><b>' + (rawPosts.length + rawOther.length) + '</b><span>Forum Items</span></div>' +
        '<div class="fa-kpi-card"><i class="fa-solid fa-microscope" style="color:#b91c1c"></i><b>' + rawScans.length + '</b><span>Disease Scans</span></div>' +
        '<div class="fa-kpi-card"><i class="fa-solid fa-seedling" style="color:#4d7c0f"></i><b>' + rawMatches.length + '</b><span>Crop Matches</span></div>';
    }

    // Section Filter Tabs
    const tabDefs = [
      ["all", "All Sections", fTimeline.length],
      ["timeline", "App Interactions", fTimeline.length],
      ["conversations", "Officer Conversations", fConvs.length],
      ["advisories", "Personal Advisories", fAdvs.length],
      ["forum", "Community Forum", fPosts.length + fOtherReplies.length],
      ["disease", "Disease History", fScans.length],
      ["crops", "Crop Recommendations", fMatches.length]
    ];
    const tabsEl = document.getElementById("faSectionTabs");
    if (tabsEl) {
      tabsEl.innerHTML = tabDefs.map(([k, lbl, cnt]) =>
        '<button type="button" class="fa-tab-btn' + (faActiveSection === k ? ' active' : '') + '" onclick="setFarmerActivitySection(\'' + k + '\')">' +
          esc(lbl) + ' <span class="fa-tab-count">' + cnt + '</span>' +
        '</button>'
      ).join("");
    }

    // Toggle visibility of sections
    const secMap = {
      timeline: "faSectionTimeline",
      conversations: "faSectionConversations",
      advisories: "faSectionAdvisories",
      forum: "faSectionForum",
      disease: "faSectionDisease",
      crops: "faSectionCrops"
    };
    Object.entries(secMap).forEach(([k, elId]) => {
      const sec = document.getElementById(elId);
      if (sec) sec.classList.toggle("fa-hidden", faActiveSection !== "all" && faActiveSection !== k);
    });

    // Update section count pills
    document.getElementById("faCountTimeline").textContent = fTimeline.length + (fTimeline.length === 1 ? " event" : " events");
    document.getElementById("faCountConversations").textContent = fConvs.length + (fConvs.length === 1 ? " thread" : " threads");
    document.getElementById("faCountAdvisories").textContent = fAdvs.length + (fAdvs.length === 1 ? " advisory" : " advisories");
    document.getElementById("faCountForum").textContent = (fPosts.length + fOtherReplies.length) + " items";
    document.getElementById("faCountDisease").textContent = fScans.length + (fScans.length === 1 ? " scan" : " scans");
    document.getElementById("faCountCrops").textContent = fMatches.length + (fMatches.length === 1 ? " recommendation" : " recommendations");

    // 1. App Interaction History Table
    document.getElementById("faTimelineBody").innerHTML = fTimeline.length === 0
      ? '<div class="fa-empty-inline"><i class="fa-solid fa-inbox"></i>No app interactions match the current filters.</div>'
      : '<div class="fa-table-wrap"><table class="fa-table">' +
          '<thead><tr><th style="width:160px">Date &amp; Time</th><th style="width:155px">Module / Channel</th><th style="width:190px">Actor / Role</th><th>Activity Summary</th><th style="width:110px">Reference</th></tr></thead><tbody>' +
          fTimeline.map(ev =>
            '<tr>' +
              '<td style="white-space:nowrap;font-weight:600">' + esc(fmt(ev.ts)) + '</td>' +
              '<td><span class="fa-badge ' + esc(ev.badgeCls) + '">' + esc(ev.module) + '</span></td>' +
              '<td>' + faRoleBadge(ev.actorRole) + '<div style="margin-top:3px;font-weight:600">' + esc(ev.actor) + '</div></td>' +
              '<td>' + esc(ev.summary) + '</td>' +
              '<td style="white-space:nowrap;color:#64748b;font-weight:600">' + esc(ev.ref) + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 2. Officer Conversations
    document.getElementById("faConversationsBody").innerHTML = fConvs.length === 0
      ? '<div class="fa-empty-inline"><i class="fa-solid fa-comments"></i>No officer conversations recorded for this farmer matching the current filters.</div>'
      : fConvs.map(c => {
          const msgs = c._filteredMsgs || [];
          return (
            '<div class="fa-record-card">' +
              '<div class="fa-record-head">' +
                '<div>' +
                  '<div class="fa-record-title"><i class="fa-solid fa-headset" style="color:#15803d"></i> ' + esc(c.subject || "Officer Conversation") + ' ' + faStatusBadge(c.status || "open") + '</div>' +
                  '<div class="fa-record-meta">' +
                    '<span><strong>Thread:</strong> #' + esc(c.id) + '</span>' +
                    (c.category ? '<span><strong>Category:</strong> ' + esc(c.category) + '</span>' : '') +
                    (c.crop_name ? '<span><strong>Crop:</strong> ' + esc(c.crop_name) + '</span>' : '') +
                    '<span><strong>Assigned Officer:</strong> ' + esc(c.assigned_officer_name || "Unassigned") + '</span>' +
                    '<span><strong>Last Activity:</strong> ' + esc(fmt(c.last_message_at || c.created_at)) + '</span>' +
                  '</div>' +
                '</div>' +
                '<span class="fa-badge green">' + msgs.length + ' message' + (msgs.length === 1 ? '' : 's') + '</span>' +
              '</div>' +
              (msgs.length === 0
                ? '<div class="fa-empty-inline">No messages match the selected date range in this thread.</div>'
                : msgs.map(m =>
                    '<div class="fa-bubble role-' + esc((m.sender_role || "farmer").toLowerCase()) + '">' +
                      '<div class="fa-bubble-meta">' +
                        '<span>' + faRoleBadge(m.sender_role || "farmer") + ' <strong>' + esc(m.sender_name || "") + '</strong></span>' +
                        '<span>' + esc(fmt(m.created_at)) + '</span>' +
                      '</div>' +
                      '<div>' + esc(m.message_text || "") + '</div>' +
                      (m.image_path ? '<span class="fa-attachment"><i class="fa-regular fa-image"></i> Image Attachment</span> ' : '') +
                      (m.document_name ? '<span class="fa-attachment"><i class="fa-regular fa-file-lines"></i> ' + esc(m.document_name) + '</span>' : '') +
                    '</div>'
                  ).join("")) +
            '</div>'
          );
        }).join("");

    // 3. Personal Advisories
    document.getElementById("faAdvisoriesBody").innerHTML = fAdvs.length === 0
      ? '<div class="fa-empty-inline"><i class="fa-solid fa-clipboard-check"></i>No personal advisories recorded for this farmer matching the current filters.</div>'
      : fAdvs.map(a => {
          const guid = a.officer_guidance || [];
          const fups = a.followups || [];
          const alts = a.alerts || [];
          return (
            '<div class="fa-record-card">' +
              '<div class="fa-record-head">' +
                '<div>' +
                  '<div class="fa-record-title"><i class="fa-solid fa-clipboard-check" style="color:#0f766e"></i> ' + esc(a.crop_name || "Crop Advisory") + ' ' + faStatusBadge(a.workflow_status || a.status || "active") + '</div>' +
                  '<div class="fa-record-meta">' +
                    '<span><strong>ID:</strong> #' + esc(a.id) + '</span>' +
                    (a.advisory_type ? '<span><strong>Type:</strong> ' + esc(a.advisory_type) + '</span>' : '') +
                    (a.crop_stage ? '<span><strong>Stage:</strong> ' + esc(a.crop_stage) + '</span>' : '') +
                    (a.soil_type ? '<span><strong>Soil:</strong> ' + esc(a.soil_type) + '</span>' : '') +
                    (a.water_supply ? '<span><strong>Water:</strong> ' + esc(a.water_supply) + '</span>' : '') +
                    (a.location_name ? '<span><strong>Location:</strong> ' + esc(a.location_name) + '</span>' : '') +
                    '<span><strong>Created:</strong> ' + esc(fmt(a.created_at)) + '</span>' +
                  '</div>' +
                '</div>' +
                '<span class="fa-badge teal">' + (guid.length + fups.length + alts.length) + ' linked entries</span>' +
              '</div>' +
              (a.farmer_question
                ? '<div class="fa-bubble role-farmer"><div class="fa-bubble-meta"><span>' + faRoleBadge("farmer") + ' <strong>Farmer Question</strong></span><span>' + esc(fmt(a.created_at)) + '</span></div><div>' + esc(a.farmer_question) + '</div></div>'
                : '') +
              guid.map(g =>
                '<div class="fa-bubble role-' + esc((g.officer_role || "officer").toLowerCase()) + '">' +
                  '<div class="fa-bubble-meta"><span>' + faRoleBadge(g.officer_role || "officer") + ' <strong>' + esc(g.officer_name || "Officer") + '</strong> &bull; ' + esc(g.guidance_type || "Guidance") + '</span><span>' + esc(fmt(g.created_at)) + '</span></div>' +
                  '<div>' + esc(g.content || "") + '</div>' +
                '</div>'
              ).join("") +
              fups.map(fu =>
                '<div class="fa-bubble role-farmer"><div class="fa-bubble-meta"><span>' + faRoleBadge("farmer") + ' <strong>Follow-up Message</strong></span><span>' + esc(fmt(fu.created_at)) + '</span></div><div>' + esc(fu.farmer_message || "") + '</div></div>' +
                (fu.system_response
                  ? '<div class="fa-bubble role-system"><div class="fa-bubble-meta"><span>' + faRoleBadge("system") + ' <strong>System Advisory Response</strong></span><span>' + esc(fmt(fu.created_at)) + '</span></div><div>' + esc(fu.system_response) + '</div></div>'
                  : '')
              ).join("") +
              alts.map(al =>
                '<div class="fa-bubble role-alert"><div class="fa-bubble-meta"><span><span class="fa-badge amber"><i class="fa-solid fa-bell"></i> ' + esc(al.severity || al.event_type || "Alert") + '</span> <strong>' + esc(al.title || al.category || "Advisory Alert") + '</strong></span><span>' + esc(fmt(al.created_at)) + '</span></div><div>' + esc(al.message || "") + '</div></div>'
              ).join("") +
            '</div>'
          );
        }).join("");

    // 4. Community Forum (Posts + Replies + Replies Elsewhere)
    let forumHtml = "";
    if (fPosts.length === 0 && fOtherReplies.length === 0) {
      forumHtml = '<div class="fa-empty-inline"><i class="fa-solid fa-users-line"></i>No community forum posts or replies match the current filters.</div>';
    } else {
      if (fPosts.length > 0) {
        forumHtml += '<div class="fa-subsection-title"><i class="fa-solid fa-file-lines" style="color:#1d4ed8"></i> Posts Created by Farmer (' + fPosts.length + ')</div>';
        forumHtml += fPosts.map(p => {
          const reps = p.replies || [];
          return (
            '<div class="fa-record-card">' +
              '<div class="fa-record-head">' +
                '<div>' +
                  '<div class="fa-record-title">' + esc(p.title || "Untitled Post") + ' ' + faStatusBadge(p.status || "active") + '</div>' +
                  '<div class="fa-record-meta">' +
                    '<span><strong>Post:</strong> #' + esc(p.id) + '</span>' +
                    (p.category ? '<span><strong>Category:</strong> ' + esc(p.category) + '</span>' : '') +
                    '<span><strong>Posted:</strong> ' + esc(fmt(p.created_at)) + '</span>' +
                  '</div>' +
                '</div>' +
                '<span class="fa-badge blue">' + reps.length + ' repl' + (reps.length === 1 ? 'y' : 'ies') + '</span>' +
              '</div>' +
              '<div class="fa-bubble role-farmer"><div class="fa-bubble-meta"><span>' + faRoleBadge("farmer") + ' <strong>' + esc(p.farmer_name || f.name || "Farmer") + '</strong></span><span>' + esc(fmt(p.created_at)) + '</span></div><div>' + esc(p.content || "") + '</div></div>' +
              reps.map(r =>
                '<div class="fa-bubble role-' + esc((r.user_role || "farmer").toLowerCase()) + '">' +
                  '<div class="fa-bubble-meta"><span>' + faRoleBadge(r.user_role || "farmer", !!r.is_official) + ' <strong>' + esc(r.user_name || "") + '</strong></span><span>' + esc(fmt(r.created_at)) + '</span></div>' +
                  '<div>' + esc(r.content || "") + '</div>' +
                '</div>'
              ).join("") +
            '</div>'
          );
        }).join("");
      }
      if (fOtherReplies.length > 0) {
        forumHtml += '<div class="fa-subsection-title"><i class="fa-solid fa-reply" style="color:#6d28d9"></i> Replies Written on Other Forum Threads (' + fOtherReplies.length + ')</div>';
        forumHtml +=
          '<div class="fa-table-wrap"><table class="fa-table">' +
            '<thead><tr><th style="width:160px">Date &amp; Time</th><th style="width:220px">Thread Title</th><th style="width:130px">Category</th><th style="width:150px">Thread Author</th><th>Farmer Reply</th></tr></thead><tbody>' +
            fOtherReplies.map(r =>
              '<tr>' +
                '<td style="white-space:nowrap">' + esc(fmt(r.created_at)) + '</td>' +
                '<td><strong>' + esc(r.post_title || "Post #" + r.post_id) + '</strong></td>' +
                '<td>' + esc(r.post_category || "—") + '</td>' +
                '<td>' + esc(r.post_author || "—") + '</td>' +
                '<td>' + esc(r.content || "") + '</td>' +
              '</tr>'
            ).join("") +
          '</tbody></table></div>';
      }
    }
    document.getElementById("faForumBody").innerHTML = forumHtml;

    // 5. Disease Detection History
    document.getElementById("faDiseaseBody").innerHTML = fScans.length === 0
      ? '<div class="fa-empty-inline"><i class="fa-solid fa-microscope"></i>No disease detection scans recorded for this farmer matching the current filters.</div>'
      : '<div class="fa-table-wrap"><table class="fa-table">' +
          '<thead><tr><th style="width:64px">ID</th><th style="width:160px">Date &amp; Time</th><th style="width:130px">Crop</th><th style="width:170px">Detected Condition</th><th style="width:130px">Confidence</th><th>Symptoms / Analysis</th><th style="width:150px">Image File</th><th style="width:110px">Status</th></tr></thead><tbody>' +
          fScans.map(s => {
            const pct = faConfPct(s.confidence);
            return (
              '<tr>' +
                '<td>#' + esc(s.id) + '</td>' +
                '<td style="white-space:nowrap">' + esc(fmt(s.created_at)) + '</td>' +
                '<td><strong>' + esc(s.crop || "Unknown") + '</strong></td>' +
                '<td>' + esc(s.condition || "—") + '</td>' +
                '<td>' + (pct == null ? '—' : '<div class="fa-conf-bar"><div class="fa-conf-track"><div class="fa-conf-fill" style="width:' + pct + '%"></div></div><strong>' + pct + '%</strong></div>') + '</td>' +
                '<td>' + esc(s.symptoms || s.reason || "—") + '</td>' +
                '<td style="font-size:0.78rem;color:#475569">' + esc(s.filename || "—") + '</td>' +
                '<td>' + faStatusBadge(s.status || "scanned") + '</td>' +
              '</tr>'
            );
          }).join("") +
        '</tbody></table></div>';

    // 6. Crop Recommendation History
    document.getElementById("faCropsBody").innerHTML = fMatches.length === 0
      ? '<div class="fa-empty-inline"><i class="fa-solid fa-seedling"></i>No crop recommendation evaluations recorded for this farmer matching the current filters.</div>'
      : '<div class="fa-table-wrap"><table class="fa-table">' +
          '<thead><tr><th style="width:64px">ID</th><th style="width:160px">Date &amp; Time</th><th style="width:160px">Location</th><th style="width:150px">Agro-Climatic Zone</th><th style="width:120px">Soil Type</th><th style="width:120px">Water Supply</th><th style="width:100px">Season</th><th>Top Recommended Crops</th><th style="width:100px">Status</th></tr></thead><tbody>' +
          fMatches.map(m =>
            '<tr>' +
              '<td>#' + esc(m.id) + '</td>' +
              '<td style="white-space:nowrap">' + esc(fmt(m.created_at)) + '</td>' +
              '<td><strong>' + esc(m.location_name || "—") + '</strong></td>' +
              '<td>' + esc(m.agro_climatic_zone || "—") + '</td>' +
              '<td>' + esc(m.soil_type || "—") + '</td>' +
              '<td>' + esc(m.water_supply || "—") + '</td>' +
              '<td>' + esc(m.season || "—") + '</td>' +
              '<td>' + esc(m.top_crops_summary || "—") + '</td>' +
              '<td>' + faStatusBadge(m.status || "completed") + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';
  }

  window.setFarmerActivitySection = function (sec) {
    faActiveSection = sec;
    renderFarmerActivityPage();
  };

  async function loadFarmerActivityPage() {
    const stateBox = document.getElementById("faStateBox");
    const content = document.getElementById("faContent");
    const params = new URLSearchParams(window.location.search || "");
    const farmerId = Number(params.get("id"));
    if (!farmerId || Number.isNaN(farmerId) || farmerId <= 0) {
      if (stateBox) {
        stateBox.className = "fa-state-box error";
        stateBox.innerHTML =
          '<i class="fa-solid fa-triangle-exclamation"></i>' +
          '<strong>No farmer selected.</strong><p style="margin:6px 0 14px 0">Please open this page by clicking a farmer\'s name from Registered Farmers.</p>' +
          '<a href="admin-farmer-details.html" class="adm-btn soft sm"><i class="fa-solid fa-arrow-left"></i> Go to Farmer Details</a>';
      }
      if (content) content.classList.add("fa-hidden");
      return;
    }

    if (stateBox) {
      stateBox.className = "fa-state-box";
      stateBox.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><strong>Loading complete activity history for Farmer #' + esc(farmerId) + '...</strong>';
    }
    if (content) content.classList.add("fa-hidden");

    const { ok, status, data } = await api("/api/admin/farmers/" + farmerId + "/history");
    if (handleAuthFailure(status, data)) return;
    if (!ok || !data || !data.farmer) {
      if (stateBox) {
        stateBox.className = "fa-state-box error";
        stateBox.innerHTML =
          '<i class="fa-solid fa-triangle-exclamation"></i>' +
          '<strong>' + esc((data && data.error) || "Could not load farmer activity history.") + '</strong>' +
          '<div style="margin-top:14px"><a href="admin-farmer-details.html" class="adm-btn soft sm"><i class="fa-solid fa-arrow-left"></i> Back to Farmer Details</a></div>';
      }
      return;
    }

    lastFarmerHistory = data;
    document.title = (data.farmer.name || "Farmer") + " — Activity Details | Admin — Smart Agriculture";
    if (stateBox) stateBox.classList.add("fa-hidden");
    if (content) content.classList.remove("fa-hidden");
    renderFarmerActivityPage();
  }

  document.getElementById("faSearchInput")?.addEventListener("input", renderFarmerActivityPage);
  document.getElementById("faDateFrom")?.addEventListener("change", renderFarmerActivityPage);
  document.getElementById("faDateTo")?.addEventListener("change", renderFarmerActivityPage);
  document.getElementById("faClearFilters")?.addEventListener("click", () => {
    const s = document.getElementById("faSearchInput");
    const df = document.getElementById("faDateFrom");
    const dt = document.getElementById("faDateTo");
    if (s) s.value = "";
    if (df) df.value = "";
    if (dt) dt.value = "";
    faActiveSection = "all";
    renderFarmerActivityPage();
  });
  document.getElementById("faRefreshBtn")?.addEventListener("click", loadFarmerActivityPage);

  /* ---------- Officer Full Activity Page Navigation & Renderer ---------- */
  let oaActiveSection = "all";

  window.openOfficerActivity = function (officerId) {
    if (!officerId) return;
    window.location.href = "admin-officer-activity.html?id=" + encodeURIComponent(officerId);
  };

  function oaFarmerLink(farmerId, farmerName) {
    const label = esc(farmerName || "Farmer");
    if (!farmerId) return "<strong>" + label + "</strong>";
    return '<a class="oa-farmer-link" href="admin-farmer-activity.html?id=' + encodeURIComponent(farmerId) + '"><i class="fa-solid fa-tractor"></i> ' + label + '</a>';
  }

  function oaChannelBadge(ch) {
    const s = String(ch || "Activity");
    const low = s.toLowerCase();
    let cls = "gray";
    if (low.includes("helpdesk") || low.includes("chat")) cls = "blue";
    else if (low.includes("advisory")) cls = "teal";
    else if (low.includes("forum")) cls = "purple";
    else if (low.includes("disease")) cls = "red";
    else if (low.includes("crop")) cls = "green";
    else if (low.includes("info") || low.includes("agri_info")) cls = "amber";
    return '<span class="oa-badge ' + cls + '">' + esc(s) + '</span>';
  }

  function oaMatchesKeywords(keywords, fields) {
    const hay = fields.filter(v => v != null && v !== "").join(" ").toLowerCase();
    return keywords.some(k => hay.includes(k));
  }

  function oaCollectTopicRows(keywords, interactions, infoUpdates, audits) {
    const rows = [];
    interactions.forEach(it => {
      if (oaMatchesKeywords(keywords, [it.channel, it.topic, it.response])) {
        rows.push({
          timestamp: it.timestamp || "",
          source: it.channel || "Interaction",
          farmer_id: it.farmer_id,
          farmer_name: it.farmer_name || "Farmer",
          topic: it.topic || "—",
          details: it.response || "—",
          ref: it.ref_id ? "#" + it.ref_id : "—"
        });
      }
    });
    infoUpdates.forEach(u => {
      if (oaMatchesKeywords(keywords, [u.title, u.category, u.audience, u.status])) {
        rows.push({
          timestamp: u.updated_at || u.created_at || "",
          source: "Shared Info (" + (u.change_type || "update") + ")",
          farmer_id: null,
          farmer_name: u.audience === "farmer" ? "All Farmers" : "Internal Staff",
          topic: (u.title || "Update") + (u.category ? " [" + u.category + "]" : ""),
          details: "Audience: " + (u.audience || "—") + " • Status: " + (u.status || "—"),
          ref: "Info #" + u.id
        });
      }
    });
    audits.forEach(a => {
      if (oaMatchesKeywords(keywords, [a.action, a.entity, a.details])) {
        rows.push({
          timestamp: a.timestamp || "",
          source: "Audit (" + (a.action || "EVENT") + ")",
          farmer_id: null,
          farmer_name: "—",
          topic: (a.entity || "System") + (a.entity_id ? " #" + a.entity_id : ""),
          details: a.details || a.action || "—",
          ref: "Audit #" + a.id
        });
      }
    });
    rows.sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));
    return rows;
  }

  function renderOfficerActivityProfile(o) {
    const el = document.getElementById("oaProfileCard");
    if (!el) return;
    const dept = (o.department && String(o.department).trim()) ||
      (o.location && o.location !== "-" ? o.location : "Not specified");
    el.innerHTML =
      '<div class="oa-profile-top">' +
        '<div class="oa-profile-id">' +
          '<div class="oa-profile-avatar">' + esc(initials(o.name || "O")) + '</div>' +
          '<div style="min-width:0">' +
            '<h1 class="oa-profile-title">' + esc(o.name || "Officer") + '</h1>' +
            '<div class="oa-profile-sub">' +
              '<span class="oa-badge-light"><i class="fa-solid fa-hashtag"></i> Officer ID: ' + esc(o.id) + '</span>' +
              '<span class="oa-badge-light' + (o.approved ? '' : ' pending') + '">' +
                '<i class="fa-solid ' + (o.approved ? 'fa-circle-check' : 'fa-hourglass-half') + '"></i> ' +
                (o.approved ? 'Active Account' : 'Pending / Suspended') +
              '</span>' +
              '<span class="oa-badge-light"><i class="fa-solid fa-user-tie"></i> Role: ' + esc((o.role || "officer").toUpperCase()) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="oa-meta-grid">' +
        '<div class="oa-meta-item"><span><i class="fa-solid fa-envelope"></i> Email / Username</span><strong>' + esc(o.email || "Not provided") + '</strong></div>' +
        '<div class="oa-meta-item"><span><i class="fa-solid fa-phone"></i> Phone</span><strong>' + esc(o.phone || "Not provided") + '</strong></div>' +
        '<div class="oa-meta-item"><span><i class="fa-solid fa-building-user"></i> Department / Posting</span><strong>' + esc(dept) + '</strong></div>' +
        '<div class="oa-meta-item"><span><i class="fa-regular fa-calendar-check"></i> Registered On</span><strong>' + esc(fmt(o.created_at)) + '</strong></div>' +
      '</div>';
  }

  function renderOfficerActivityPage() {
    const d = lastOfficerActivity;
    if (!d) return;
    const o = d.officer || {};
    const s = d.summary || {};
    const q = (document.getElementById("oaSearchInput")?.value || "").trim().toLowerCase();
    const fromVal = (document.getElementById("oaDateFrom")?.value || "").trim();
    const toVal = (document.getElementById("oaDateTo")?.value || "").trim();

    renderOfficerActivityProfile(o);

    const rawSessions = d.sessions || [];
    const rawAudits = d.audit_logs || [];
    const rawInteractions = d.farmer_interactions || [];
    const rawInfo = d.info_updates || [];

    const fInteractions = rawInteractions.filter(it =>
      faInDateRange(it.timestamp, fromVal, toVal) &&
      faMatchesQuery(q, [it.channel, it.farmer_name, it.farmer_location, it.topic, it.response, it.timestamp, it.ref_id])
    );
    const fInfo = rawInfo.filter(u =>
      faInDateRange(u.updated_at || u.created_at, fromVal, toVal) &&
      faMatchesQuery(q, [u.title, u.category, u.change_type, u.audience, u.status, u.updated_at, u.created_at])
    );
    const fSessions = rawSessions.filter(ss =>
      faInDateRange(ss.logged_in_at, fromVal, toVal) &&
      faMatchesQuery(q, [ss.logged_in_at, ss.expires_at, ss.active ? "active" : "expired"])
    );
    const fAudits = rawAudits.filter(a =>
      faInDateRange(a.timestamp, fromVal, toVal) &&
      faMatchesQuery(q, [a.action, a.entity, a.entity_id, a.details, a.timestamp])
    );

    // Aggregate Farmers Served from filtered interactions
    const farmerMap = new Map();
    fInteractions.forEach(it => {
      const key = it.farmer_id ? "id:" + it.farmer_id : "name:" + (it.farmer_name || "Farmer");
      if (!farmerMap.has(key)) {
        farmerMap.set(key, {
          farmer_id: it.farmer_id || null,
          farmer_name: it.farmer_name || "Farmer",
          farmer_location: it.farmer_location || "—",
          channels: new Set(),
          count: 0,
          first_ts: it.timestamp || "",
          last_ts: it.timestamp || ""
        });
      }
      const rec = farmerMap.get(key);
      rec.channels.add(it.channel || "Activity");
      rec.count += 1;
      if (it.timestamp && (!rec.first_ts || String(it.timestamp) < String(rec.first_ts))) rec.first_ts = it.timestamp;
      if (it.timestamp && (!rec.last_ts || String(it.timestamp) > String(rec.last_ts))) rec.last_ts = it.timestamp;
    });
    const fFarmers = Array.from(farmerMap.values()).sort((a, b) => String(b.last_ts || "").localeCompare(String(a.last_ts || "")));

    const fConvs = fInteractions.filter(it => (it.channel || "").toLowerCase().includes("community helpdesk"));
    const fAdvs = fInteractions.filter(it => {
      const ch = (it.channel || "").toLowerCase();
      return ch.includes("personal advisory") || ch.includes("advisory action");
    });
    const fForum = fInteractions.filter(it => (it.channel || "").toLowerCase().includes("community forum"));

    const diseaseKw = ["disease", "patholog", "blight", "wilt", "fung", "pest", "symptom", "treatment", "leaf", "rot", "rust", "mildew", "scan"];
    const cropKw = ["crop recommendation", "crop match", "crop advisory", "crop advisor", "variety", "sowing", "suitable crop", "crop_match", "recommended crop", "kharif", "rabi", "zaid"];
    const fDisease = oaCollectTopicRows(diseaseKw, fInteractions, fInfo, fAudits);
    const fCrops = oaCollectTopicRows(cropKw, fInteractions, fInfo, fAudits);

    // Live KPI Strip (unfiltered database totals for this officer)
    const kpiGrid = document.getElementById("oaKpiGrid");
    if (kpiGrid) {
      kpiGrid.innerHTML =
        '<div class="oa-kpi-card"><i class="fa-solid fa-tractor" style="color:#15803d"></i><b>' + (s.distinct_farmers ?? 0) + '</b><span>Farmers Served</span></div>' +
        '<div class="oa-kpi-card"><i class="fa-solid fa-comments" style="color:#1d4ed8"></i><b>' + (s.farmer_interactions ?? 0) + '</b><span>Farmer Responses</span></div>' +
        '<div class="oa-kpi-card"><i class="fa-solid fa-bullhorn" style="color:#6d28d9"></i><b>' + (s.info_updates ?? 0) + '</b><span>Shared Info Updates</span></div>' +
        '<div class="oa-kpi-card"><i class="fa-solid fa-shield-halved" style="color:#0f766e"></i><b>' + (s.active_sessions ?? 0) + '</b><span>Active Sessions</span></div>' +
        '<div class="oa-kpi-card"><i class="fa-solid fa-right-to-bracket" style="color:#d97706"></i><b>' + (s.total_logins ?? 0) + '</b><span>Total Logins</span></div>' +
        '<div class="oa-kpi-card"><i class="fa-solid fa-clipboard-list" style="color:#4338ca"></i><b>' + (s.audit_events ?? 0) + '</b><span>Audit Events</span></div>';
    }

    // Section Filter Tabs
    const tabDefs = [
      ["all", "All Sections", fInteractions.length + fInfo.length + fAudits.length],
      ["farmers", "Farmers Served", fFarmers.length],
      ["info", "Shared Information", fInfo.length],
      ["conversations", "Conversations", fConvs.length],
      ["advisories", "Advisories", fAdvs.length],
      ["forum", "Forum Activities", fForum.length],
      ["disease", "Disease Support", fDisease.length],
      ["crops", "Crop Recommendations", fCrops.length],
      ["logins", "Logins & Audit", fSessions.length + fAudits.length]
    ];
    const tabsEl = document.getElementById("oaSectionTabs");
    if (tabsEl) {
      tabsEl.innerHTML = tabDefs.map(([k, lbl, cnt]) =>
        '<button type="button" class="oa-tab-btn' + (oaActiveSection === k ? ' active' : '') + '" onclick="setOfficerActivitySection(\'' + k + '\')">' +
          esc(lbl) + ' <span class="oa-tab-count">' + cnt + '</span>' +
        '</button>'
      ).join("");
    }

    const secMap = {
      farmers: "oaSectionFarmers",
      info: "oaSectionInfo",
      conversations: "oaSectionConversations",
      advisories: "oaSectionAdvisories",
      forum: "oaSectionForum",
      disease: "oaSectionDisease",
      crops: "oaSectionCrops",
      logins: "oaSectionLogins"
    };
    Object.entries(secMap).forEach(([k, elId]) => {
      const sec = document.getElementById(elId);
      if (sec) sec.classList.toggle("oa-hidden", oaActiveSection !== "all" && oaActiveSection !== k);
    });

    // Update count pills
    document.getElementById("oaCountFarmers").textContent = fFarmers.length + (fFarmers.length === 1 ? " farmer" : " farmers");
    document.getElementById("oaCountInfo").textContent = fInfo.length + (fInfo.length === 1 ? " update" : " updates");
    document.getElementById("oaCountConversations").textContent = fConvs.length + (fConvs.length === 1 ? " message" : " messages");
    document.getElementById("oaCountAdvisories").textContent = fAdvs.length + (fAdvs.length === 1 ? " entry" : " entries");
    document.getElementById("oaCountForum").textContent = fForum.length + (fForum.length === 1 ? " reply" : " replies");
    document.getElementById("oaCountDisease").textContent = fDisease.length + (fDisease.length === 1 ? " record" : " records");
    document.getElementById("oaCountCrops").textContent = fCrops.length + (fCrops.length === 1 ? " record" : " records");
    document.getElementById("oaCountLogins").textContent = (fSessions.length + fAudits.length) + " events";

    // 1. Farmers Served
    document.getElementById("oaFarmersBody").innerHTML = fFarmers.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-tractor"></i>No farmers have received direct responses from this officer yet matching the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th>Farmer Name</th><th>Location</th><th>Channels Used</th><th style="width:120px">Responses</th><th style="width:165px">First Activity</th><th style="width:165px">Last Activity</th></tr></thead><tbody>' +
          fFarmers.map(fr =>
            '<tr>' +
              '<td>' + oaFarmerLink(fr.farmer_id, fr.farmer_name) + '</td>' +
              '<td>' + esc(fr.farmer_location || "—") + '</td>' +
              '<td>' + Array.from(fr.channels).map(oaChannelBadge).join(" ") + '</td>' +
              '<td><strong>' + fr.count + '</strong></td>' +
              '<td style="white-space:nowrap">' + esc(fmt(fr.first_ts)) + '</td>' +
              '<td style="white-space:nowrap">' + esc(fmt(fr.last_ts)) + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 2. Shared Information Updates
    document.getElementById("oaInfoBody").innerHTML = fInfo.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-bullhorn"></i>No shared information updates created or edited by this officer match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:68px">ID</th><th style="width:165px">Date &amp; Time</th><th>Title</th><th style="width:160px">Category</th><th style="width:105px">Change</th><th style="width:105px">Audience</th><th style="width:105px">Status</th></tr></thead><tbody>' +
          fInfo.map(u =>
            '<tr>' +
              '<td>#' + esc(u.id) + '</td>' +
              '<td style="white-space:nowrap">' + esc(fmt(u.updated_at || u.created_at)) + '</td>' +
              '<td><strong>' + esc(u.title || "Untitled") + '</strong></td>' +
              '<td>' + esc(u.category || "—") + '</td>' +
              '<td><span class="oa-badge purple">' + esc(u.change_type || "updated") + '</span></td>' +
              '<td>' + esc(u.audience || "—") + '</td>' +
              '<td><span class="oa-badge ' + (u.status === "published" ? "green" : (u.status === "deleted" ? "red" : "gray")) + '">' + esc(u.status || "—") + '</span></td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 3. Conversations
    document.getElementById("oaConversationsBody").innerHTML = fConvs.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-comments"></i>No farmer conversation messages sent by this officer match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:165px">Date &amp; Time</th><th style="width:180px">Farmer</th><th style="width:160px">Location</th><th style="width:190px">Subject / Crop</th><th>Officer Message</th><th style="width:95px">Thread</th></tr></thead><tbody>' +
          fConvs.map(it =>
            '<tr>' +
              '<td style="white-space:nowrap">' + esc(fmt(it.timestamp)) + '</td>' +
              '<td>' + oaFarmerLink(it.farmer_id, it.farmer_name) + '</td>' +
              '<td>' + esc(it.farmer_location || "—") + '</td>' +
              '<td><strong>' + esc(it.topic || "Inquiry") + '</strong></td>' +
              '<td>' + esc(it.response || "") + '</td>' +
              '<td style="white-space:nowrap;color:#64748b">#' + esc(it.ref_id || "—") + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 4. Advisories & Guidance
    document.getElementById("oaAdvisoriesBody").innerHTML = fAdvs.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-clipboard-check"></i>No personal advisory guidance or advisory actions recorded by this officer match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:165px">Date &amp; Time</th><th style="width:180px">Farmer</th><th style="width:150px">Location</th><th style="width:180px">Type / Action</th><th style="width:150px">Crop / Advisory</th><th>Guidance / Details</th><th style="width:95px">Ref</th></tr></thead><tbody>' +
          fAdvs.map(it =>
            '<tr>' +
              '<td style="white-space:nowrap">' + esc(fmt(it.timestamp)) + '</td>' +
              '<td>' + oaFarmerLink(it.farmer_id, it.farmer_name) + '</td>' +
              '<td>' + esc(it.farmer_location || "—") + '</td>' +
              '<td>' + oaChannelBadge(it.channel) + '</td>' +
              '<td><strong>' + esc(it.topic || "Advisory") + '</strong></td>' +
              '<td>' + esc(it.response || "") + '</td>' +
              '<td style="white-space:nowrap;color:#64748b">' + (it.ref_id ? "#" + esc(it.ref_id) : "—") + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 5. Community Forum Activities
    document.getElementById("oaForumBody").innerHTML = fForum.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-users-line"></i>No community forum replies posted by this officer match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:165px">Date &amp; Time</th><th style="width:180px">Thread Author</th><th style="width:150px">Location</th><th style="width:220px">Forum Post Title</th><th>Official Reply</th><th style="width:95px">Post Ref</th></tr></thead><tbody>' +
          fForum.map(it =>
            '<tr>' +
              '<td style="white-space:nowrap">' + esc(fmt(it.timestamp)) + '</td>' +
              '<td>' + oaFarmerLink(it.farmer_id, it.farmer_name) + '</td>' +
              '<td>' + esc(it.farmer_location || "—") + '</td>' +
              '<td><strong>' + esc(it.topic || "Forum Thread") + '</strong></td>' +
              '<td>' + esc(it.response || "") + '</td>' +
              '<td style="white-space:nowrap;color:#64748b">' + (it.ref_id ? "#" + esc(it.ref_id) : "—") + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>';

    // 6. Disease Detection Support & 7. Crop Recommendations Support
    function renderTopicTable(rows, emptyMsg, iconCls) {
      if (!rows.length) {
        return '<div class="oa-empty-inline"><i class="fa-solid ' + iconCls + '"></i>' + emptyMsg + '</div>';
      }
      return (
        '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:165px">Date &amp; Time</th><th style="width:185px">Source / Channel</th><th style="width:165px">Farmer / Audience</th><th style="width:200px">Topic / Title</th><th>Support / Details</th><th style="width:95px">Ref</th></tr></thead><tbody>' +
          rows.map(r =>
            '<tr>' +
              '<td style="white-space:nowrap">' + esc(fmt(r.timestamp)) + '</td>' +
              '<td>' + oaChannelBadge(r.source) + '</td>' +
              '<td>' + (r.farmer_id ? oaFarmerLink(r.farmer_id, r.farmer_name) : esc(r.farmer_name)) + '</td>' +
              '<td><strong>' + esc(r.topic) + '</strong></td>' +
              '<td>' + esc(r.details) + '</td>' +
              '<td style="white-space:nowrap;color:#64748b">' + esc(r.ref) + '</td>' +
            '</tr>'
          ).join("") +
        '</tbody></table></div>'
      );
    }

    document.getElementById("oaDiseaseBody").innerHTML = renderTopicTable(
      fDisease,
      "No disease detection support records found for this officer matching the current filters.",
      "fa-microscope"
    );
    document.getElementById("oaCropsBody").innerHTML = renderTopicTable(
      fCrops,
      "No crop recommendation support records found for this officer matching the current filters.",
      "fa-seedling"
    );

    // 8. Login Sessions & Audit Activity Log
    let loginHtml = '<div class="oa-subsection-title"><i class="fa-solid fa-right-to-bracket" style="color:#1d4ed8"></i> Login Sessions (' + fSessions.length + ')</div>';
    loginHtml += fSessions.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-right-to-bracket"></i>No active or stored login sessions match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th>Logged In At</th><th>Expires At</th><th style="width:150px">Session Status</th></tr></thead><tbody>' +
          fSessions.map(ss =>
            '<tr><td style="white-space:nowrap">' + esc(fmt(ss.logged_in_at)) + '</td>' +
            '<td style="white-space:nowrap">' + esc(fmt(ss.expires_at)) + '</td>' +
            '<td><span class="oa-badge ' + (ss.active ? "green" : "gray") + '">' + (ss.active ? "Active Session" : "Expired") + '</span></td></tr>'
          ).join("") +
        '</tbody></table></div>';

    loginHtml += '<div class="oa-subsection-title"><i class="fa-solid fa-clipboard-list" style="color:#6d28d9"></i> Officer Audit Activity Log (' + fAudits.length + ')</div>';
    loginHtml += fAudits.length === 0
      ? '<div class="oa-empty-inline"><i class="fa-solid fa-clipboard-list"></i>No audit activity events recorded for this officer match the current filters.</div>'
      : '<div class="oa-table-wrap"><table class="oa-table">' +
          '<thead><tr><th style="width:165px">Date &amp; Time</th><th style="width:140px">Action</th><th style="width:150px">Entity</th><th>Details</th></tr></thead><tbody>' +
          fAudits.map(a =>
            '<tr><td style="white-space:nowrap">' + esc(fmt(a.timestamp)) + '</td>' +
            '<td><span class="adm-act-pill ' + actionPillClass(a.action) + '">' + esc(a.action) + '</span></td>' +
            '<td>' + esc(a.entity || "—") + (a.entity_id ? " #" + esc(a.entity_id) : "") + '</td>' +
            '<td>' + esc(a.details || "") + '</td></tr>'
          ).join("") +
        '</tbody></table></div>';

    document.getElementById("oaLoginsBody").innerHTML = loginHtml;
  }

  window.setOfficerActivitySection = function (sec) {
    oaActiveSection = sec;
    renderOfficerActivityPage();
  };

  async function loadOfficerActivityPage() {
    const stateBox = document.getElementById("oaStateBox");
    const content = document.getElementById("oaContent");
    const params = new URLSearchParams(window.location.search || "");
    const officerId = Number(params.get("id"));
    if (!officerId || Number.isNaN(officerId) || officerId <= 0) {
      if (stateBox) {
        stateBox.className = "oa-state-box error";
        stateBox.innerHTML =
          '<i class="fa-solid fa-triangle-exclamation"></i>' +
          '<strong>No officer selected.</strong><p style="margin:6px 0 14px 0">Please open this page by clicking an officer\'s name from Officer Details.</p>' +
          '<a href="admin-officer-details.html" class="adm-btn soft sm"><i class="fa-solid fa-arrow-left"></i> Go to Officer Details</a>';
      }
      if (content) content.classList.add("oa-hidden");
      return;
    }

    if (stateBox) {
      stateBox.className = "oa-state-box";
      stateBox.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><strong>Loading complete activity record for Officer #' + esc(officerId) + '...</strong>';
    }
    if (content) content.classList.add("oa-hidden");

    const { ok, status, data } = await api("/api/admin/officers/" + officerId + "/activity");
    if (handleAuthFailure(status, data)) return;
    if (!ok || !data || !data.officer) {
      if (stateBox) {
        stateBox.className = "oa-state-box error";
        stateBox.innerHTML =
          '<i class="fa-solid fa-triangle-exclamation"></i>' +
          '<strong>' + esc((data && data.error) || "Could not load officer activity details.") + '</strong>' +
          '<div style="margin-top:14px"><a href="admin-officer-details.html" class="adm-btn soft sm"><i class="fa-solid fa-arrow-left"></i> Back to Officer Details</a></div>';
      }
      return;
    }

    lastOfficerActivity = data;
    document.title = (data.officer.name || "Officer") + " — Activity Details | Admin — Smart Agriculture";
    if (stateBox) stateBox.classList.add("oa-hidden");
    if (content) content.classList.remove("oa-hidden");
    renderOfficerActivityPage();
  }

  document.getElementById("oaSearchInput")?.addEventListener("input", renderOfficerActivityPage);
  document.getElementById("oaDateFrom")?.addEventListener("change", renderOfficerActivityPage);
  document.getElementById("oaDateTo")?.addEventListener("change", renderOfficerActivityPage);
  document.getElementById("oaClearFilters")?.addEventListener("click", () => {
    const s = document.getElementById("oaSearchInput");
    const df = document.getElementById("oaDateFrom");
    const dt = document.getElementById("oaDateTo");
    if (s) s.value = "";
    if (df) df.value = "";
    if (dt) dt.value = "";
    oaActiveSection = "all";
    renderOfficerActivityPage();
  });
  document.getElementById("oaRefreshBtn")?.addEventListener("click", loadOfficerActivityPage);

  /* =====================================================================
     SECTION 4: ADD OFFICER (Username & Password Onboarding)
     ===================================================================== */
  window.generateOfficerPassword = function () {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
    let pw = "";
    const arr = new Uint32Array(10);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < 10; i++) arr[i] = Math.floor(Math.random() * 10000);
    for (let i = 0; i < 10; i++) pw += chars[arr[i] % chars.length];
    const el = document.getElementById("accPassword");
    if (el) { el.type = "text"; el.value = pw; }
    const ic = document.querySelector("#accPassToggle i");
    if (ic) ic.className = "fa-solid fa-eye-slash";
    updateOfficerPreview();
  };

  function showAddOfficerAlert(type, msg) {
    const el = document.getElementById("addOfficerAlert");
    if (!el) return;
    el.className = "adm-inline-alert show " + type;
    el.innerHTML =
      '<i class="fa-solid ' + (type === "success" ? "fa-circle-check" : "fa-circle-exclamation") + '"></i>' +
      '<span>' + esc(msg) + '</span>';
  }

  function clearAddOfficerAlert() {
    const el = document.getElementById("addOfficerAlert");
    if (el) { el.className = "adm-inline-alert"; el.innerHTML = ""; }
  }

  window.hideCreatedCredCard = function () {
    clearAddOfficerAlert();
    const box = document.getElementById("createdCredBox");
    if (box) { box.style.display = "none"; box.innerHTML = ""; }
  };

  window.copyText = function (text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast("success", (label || "Text") + " copied!"));
    } else {
      toast("success", label + ": " + text);
    }
  };

  document.getElementById("accPassToggle")?.addEventListener("click", function () {
    const el = document.getElementById("accPassword");
    const ic = this.querySelector("i");
    if (!el) return;
    const show = el.type === "password";
    el.type = show ? "text" : "password";
    if (ic) ic.className = show ? "fa-solid fa-eye-slash" : "fa-solid fa-eye";
  });

  document.getElementById("createAccountForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideCreatedCredCard();

    const name = (document.getElementById("accName")?.value || "").trim();
    const role = document.getElementById("accRole")?.value || "officer";
    const username = (document.getElementById("accUsername")?.value || "").trim();
    const password = (document.getElementById("accPassword")?.value || "").trim();
    const rawPhone = (document.getElementById("accPhone")?.value || "").trim();
    const phone = rawPhone.replace(/^\+91[\s-]?/, "").replace(/[\s-]/g, "");
    const location = (document.getElementById("accLocation")?.value || "").trim();

    if (name.length < 3) {
      const m = "Officer full name must be at least 3 characters.";
      showAddOfficerAlert("error", m); toast("error", m); return;
    }
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username);
    const userOk = /^[a-zA-Z0-9_.-]{3,50}$/.test(username);
    if (!username || (!emailOk && !userOk)) {
      const m = "Enter a valid username (3+ chars: letters, digits, ., _, - — no spaces) or a valid email address.";
      showAddOfficerAlert("error", m); toast("error", m); return;
    }
    if (password && password.length < 6) {
      const m = "Officer password must be at least 6 characters (or leave blank to auto-generate).";
      showAddOfficerAlert("error", m); toast("error", m); return;
    }
    if (phone && !/^[6-9]\d{9}$/.test(phone)) {
      const m = "Phone number must be a valid 10-digit Indian mobile number starting with 6–9 (or leave blank).";
      showAddOfficerAlert("error", m); toast("error", m); return;
    }

    const btn = document.getElementById("btnCreateOfficer");
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating...'; }

    const { ok, status, data } = await api("/api/admin/accounts", {
      method: "POST",
      body: JSON.stringify({ role, name, username, email: username, phone, location, password })
    });

    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-user-check"></i> Create Officer Account'; }
    if (handleAuthFailure(status, data)) return;

    if (ok) {
      const portalPath = role === "admin" ? "/admin-login" : "/officer-login";
      const createdUser = data.username || data.email || username;
      const createdPass = data.initial_password || password;
      const okMsg = (data.message || "Officer account created successfully.") +
        (data.counts ? " (Officers: " + data.counts.officers + ", Total Users: " + data.counts.users_total + ")" : "");
      showAddOfficerAlert("success", okMsg);
      toast("success", okMsg);
      signalCrossPortalSync();

      const box = document.getElementById("createdCredBox");
      if (box) {
        box.innerHTML =
          '<div class="adm-cred-card">' +
            '<h4><i class="fa-solid fa-circle-check"></i> ' + esc(role.charAt(0).toUpperCase() + role.slice(1)) + ' Account Created &amp; Active</h4>' +
            '<p style="margin:0 0 10px 0;font-size:0.85rem">' + esc(data.email_detail || "Share these credentials so the officer can sign in immediately.") + '</p>' +
            '<div class="adm-cred-grid">' +
              '<div class="adm-cred-item"><span>Login Username</span><code>' + esc(createdUser) + '</code></div>' +
              '<div class="adm-cred-item"><span>Initial Password</span><code>' + esc(createdPass) + '</code></div>' +
              '<div class="adm-cred-item"><span>Portal URL</span><code>' + esc(window.location.origin + portalPath) + '</code></div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
              '<button type="button" class="adm-btn ok sm" onclick="copyText(\'Username: ' + esc(createdUser).replace(/'/g, "\\'") + ' | Password: ' + esc(createdPass).replace(/'/g, "\\'") + ' | Portal: ' + esc(window.location.origin + portalPath) + '\', \'Credentials\')"><i class="fa-solid fa-copy"></i> Copy Credentials</button>' +
              '<button type="button" class="adm-btn soft sm" onclick="switchAdminTab(\'officers\')"><i class="fa-solid fa-users"></i> Go to Officer Details</button>' +
            '</div>' +
          '</div>';
        box.style.display = "block";
      }

      e.target.reset();
      await Promise.all([loadStats(), loadUsers(), loadAudit()]);
    } else {
      const errMsg = (data && data.error) || "Account creation failed.";
      showAddOfficerAlert("error", errMsg);
      toast("error", errMsg);
    }
  });

  /* ---------- Logout ---------- */
  window.logout = async function () {
    try { await api("/api/logout", { method: "POST" }); } catch (e) {}
    clearSession();
    window.location.replace("admin-login");
  };

  /* ---------- Add Officer: Live ID Preview Card & Password Strength ---------- */
  function updateOfficerPreview() {
    const prevName = document.getElementById("prevName");
    if (!prevName) return;
    const name = (document.getElementById("accName")?.value || "").trim();
    const role = document.getElementById("accRole")?.value || "officer";
    const uname = (document.getElementById("accUsername")?.value || "").trim();
    const loc = (document.getElementById("accLocation")?.value || "").trim();
    const phone = (document.getElementById("accPhone")?.value || "").trim();
    const pw = document.getElementById("accPassword")?.value || "";

    prevName.textContent = name || "New Officer Name";
    document.getElementById("prevAvatar").textContent = name ? initials(name) : (role === "admin" ? "AD" : "OF");
    document.getElementById("prevRole").textContent = role === "admin" ? "Admin" : "Officer";
    document.getElementById("prevRoleLabel").textContent = role === "admin" ? "System Administrator Console" : "Agricultural Officer Portal";
    document.getElementById("prevUsername").textContent = uname || "username";
    document.getElementById("prevLocation").textContent = loc || "All Districts";
    document.getElementById("prevPhone").textContent = phone || "—";

    const bar = document.getElementById("accPwBar");
    const lbl = document.getElementById("accPwLabel");
    if (bar && lbl) {
      if (!pw) { bar.style.width = "0%"; bar.style.background = "#e2e8f0"; lbl.textContent = "Leave blank to auto-generate a secure password."; }
      else {
        let score = 0;
        if (pw.length >= 6) score += 25;
        if (pw.length >= 10) score += 25;
        if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 25;
        if (/\d/.test(pw) || /[^a-zA-Z0-9]/.test(pw)) score += 25;
        bar.style.width = score + "%";
        if (score <= 25) { bar.style.background = "#ef4444"; lbl.textContent = "Password strength: Weak"; }
        else if (score <= 50) { bar.style.background = "#f59e0b"; lbl.textContent = "Password strength: Fair"; }
        else if (score <= 75) { bar.style.background = "#3b82f6"; lbl.textContent = "Password strength: Good"; }
        else { bar.style.background = "#10b981"; lbl.textContent = "Password strength: Strong"; }
      }
    }
  }

  ["accName", "accRole", "accUsername", "accPassword", "accPhone", "accLocation"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", updateOfficerPreview);
      el.addEventListener("change", updateOfficerPreview);
    }
  });
  document.getElementById("createAccountForm")?.addEventListener("reset", () => setTimeout(updateOfficerPreview, 10));

  /* ---------- Initial Load & Background Real-Time Sync ---------- */
  const urlParams = new URLSearchParams(window.location.search || "");
  if (urlParams.get("edit")) {
    window.__pendingEditId = Number(urlParams.get("edit")) || null;
  }

  if (CURRENT_PAGE !== "farmer-activity" && CURRENT_PAGE !== "officer-activity") {
    loadStats();
  }
  if (CURRENT_PAGE === "info" || CURRENT_PAGE === "all-info") {
    loadInfo();
  } else if (CURRENT_PAGE === "farmers") {
    loadUsers();
  } else if (CURRENT_PAGE === "farmer-activity") {
    loadFarmerActivityPage();
  } else if (CURRENT_PAGE === "officers") {
    loadUsers();
    loadAudit();
  } else if (CURRENT_PAGE === "officer-activity") {
    loadOfficerActivityPage();
  } else if (CURRENT_PAGE === "add-officer") {
    updateOfficerPreview();
  }

  // Cross-tab & focus live sync so Total Officers, Active Officers & Tracked Activity Events stay up to date
  if (CURRENT_PAGE === "officers") {
    window.addEventListener("storage", (e) => {
      if (e.key === "agri_data_updated") refreshOfficersPage();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshOfficersPage();
    });
  }

  setInterval(() => {
    // Avoid disrupting an open modal, active form editing, or detailed activity reading
    if (CURRENT_PAGE === "farmer-activity" || CURRENT_PAGE === "officer-activity") return;
    if (document.getElementById("admModalBackdrop")?.classList.contains("open")) return;
    loadStats();
    if ((CURRENT_PAGE === "info" || CURRENT_PAGE === "all-info") && !editingInfoId) loadInfo();
    if (CURRENT_PAGE === "farmers" || CURRENT_PAGE === "officers") loadUsers();
    if (CURRENT_PAGE === "officers") loadAudit();
  }, 20000);
})();
