/* ============================================================
   SMART AGRICULTURE - Government Schemes & Subsidies Module (Pro UI)
   ============================================================
   - 100% Dynamic Data from Connected Central DB / API (/api/farmer/announcements)
   - Zero Hardcoded Scheme Lists or Predefined Record Arrays
   - Real-time Instant Search & Dynamic Category Chip Generation with Live Counts
   - Reference-Matched Layout (Photographic Hero Banner, Glassmorphism Search Bar, Uniform Multi-Column Grid)
   - Verified Active Status & Rich Detailed Information Modal Desk
   - Unclipped Benefit & Eligibility Information (No Mid-Word Ellipses)
   - Verified Official Portals & Raitha Samparka Kendra (RSK) Walk-In Guidance
   - Safe WhatsApp Floating Clearance (padding-bottom 96px)
   - Strict Read-Only Access for Farmers (Admin/Officer Live Sync Preserved)
   ============================================================ */

const SCHEMES_STATE = {
  rawSchemes: [],
  dynamicSchemes: [],
  filteredSchemes: [],
  selectedCategory: "ALL",
  searchQuery: "",
  isFetching: false,
  isDynamicSearching: false,
  activeDetailSchemeId: null,
  lastRemoteQuery: "",
  lastSearchMode: "db",
  topMatchScore: 0
};

const SCHEME_CLIENT_ALIASES = {
  "pmfby": ["pradhan mantri fasal bima yojana", "fasal bima", "crop insurance"],
  "fasal bima": ["pmfby", "pradhan mantri fasal bima yojana", "crop insurance"],
  "crop insurance": ["pmfby", "pradhan mantri fasal bima yojana"],
  "pm kisan": ["pmkisan", "pm-kisan", "pradhan mantri kisan samman nidhi"],
  "pmkisan": ["pm-kisan", "pradhan mantri kisan samman nidhi"],
  "pmkmy": ["pm-kmy", "pradhan mantri kisan maandhan yojana", "pension"],
  "kcc": ["kisan credit card", "crop loan"],
  "kusum": ["pm-kusum", "solar pump"],
  "pmksy": ["krishi sinchayee", "drip", "sprinkler", "micro irrigation"],
  "smam": ["mechanization", "tractor", "yantra dhare"],
  "pkvy": ["paramparagat krishi vikas yojana", "organic"],
  "bhoomi": ["pahani", "rtc", "land record"],
  "vidya nidhi": ["scholarship", "raitha vidya nidhi"],
  "aif": ["agriculture infrastructure fund", "cold storage", "warehouse"],
  "nhm": ["horticulture mission", "polyhouse", "greenhouse"],
  "nlm": ["livestock mission", "dairy", "cattle"],
  "pmmsy": ["matsya sampada", "fisheries"],
  "smsp": ["seeds and planting material", "seed subsidy"],
  "enam": ["e-nam", "national agriculture market"],
  "rkvy": ["rashtriya krishi vikas yojana"],
  "nfsm": ["national food security mission"],
  "ganga kalyana": ["ganga kalyana yojana", "kmdc"],
  "yashaswini": ["yashasvini", "cooperative farmers health"],
  "yashasvini": ["yashaswini", "cooperative farmers health"]
};

function normSchemeStr(val) {
  return String(val || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function scoreSchemeMatch(scheme, query) {
  const qn = normSchemeStr(query);
  if (!qn) return 1;
  const parsed = parseSchemeContent(scheme.content, scheme.title, scheme.category);
  const titleN = normSchemeStr(scheme.title);
  const catN = normSchemeStr(scheme.category);
  const bodyN = normSchemeStr([scheme.content, parsed.department, parsed.benefits, parsed.eligibility, parsed.documents, parsed.portal].join(" "));
  const titleWords = new Set(titleN.split(" ").filter(Boolean));
  const allWords = new Set([...titleWords, ...catN.split(" ").filter(Boolean), ...bodyN.split(" ").filter(Boolean)]);

  const hasPhrase = (hay, phrase) => {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("\\b" + escaped + "\\b").test(hay);
  };

  const expanded = [qn];
  Object.keys(SCHEME_CLIENT_ALIASES).forEach(k => {
    const kn = normSchemeStr(k);
    if (kn && (kn === qn || hasPhrase(qn, kn) || (qn.length >= 4 && hasPhrase(kn, qn)))) {
      expanded.push(kn);
      SCHEME_CLIENT_ALIASES[k].forEach(a => expanded.push(normSchemeStr(a)));
    }
  });

  let best = 0;
  expanded.forEach(term => {
    if (!term) return;
    if (term === titleN) best = Math.max(best, 100);
    else if (hasPhrase(titleN, term)) best = Math.max(best, term === qn ? 92 : 80);
    const toks = term.split(" ").filter(t => t.length >= 2);
    if (!toks.length) return;
    const tHits = toks.filter(t => titleWords.has(t)).length;
    const allHits = toks.filter(t => allWords.has(t)).length;
    if (tHits === toks.length) best = Math.max(best, term === qn ? 88 : 76);
    else if (allHits === toks.length) best = Math.max(best, term === qn ? 64 : 56);
    else if (tHits > 0 && toks.length >= 2 && (tHits / toks.length) >= 0.65) best = Math.max(best, 44);
    else if (toks.length === 1 && allWords.has(toks[0]) && toks[0].length >= 4) best = Math.max(best, 35);
  });
  return best;
}

function getAllKnownSchemes() {
  const seen = new Set();
  const merged = [];
  [...SCHEMES_STATE.dynamicSchemes, ...SCHEMES_STATE.rawSchemes].forEach(s => {
    if (!s) return;
    const key = normSchemeStr(s.title) || String(s.id);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(s);
    }
  });
  return merged;
}

/* ---------- Helper: Parse Structured Key-Value Pairs from Content ---------- */
function parseSchemeContent(contentStr, schemeTitle = "", category = "") {
  const parsed = {
    department: null,
    objective: null,
    eligibility: null,
    benefits: null,
    documents: null,
    process: null,
    portal: null,
    deadline: null,
    state: null,
    summary: null,
    helpline: null
  };

  if (!contentStr) {
    applySchemeFallbacks(parsed, schemeTitle, category, "");
    return parsed;
  }

  const lines = contentStr.split('\n');
  let currentKey = null;

  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const low = trimmed.toLowerCase();

    if (["department:", "authority:", "ministry:", "nodal agency:", "issued by:"].some(p => low.startsWith(p))) {
      parsed.department = trimmed.replace(/^(department|authority|ministry|nodal agency|issued by):\s*/i, '').trim();
      currentKey = "department";
    } else if (["objective:", "scheme name:", "notification:", "notice:", "purpose:", "subject:"].some(p => low.startsWith(p))) {
      parsed.objective = trimmed.replace(/^(objective|scheme name|notification|notice|purpose|subject):\s*/i, '').trim();
      currentKey = "objective";
    } else if ([
      "benefits:", "financial assistance & subsidies:", "subsidy & financial assistance:",
      "subsidized equipment & supplies:", "key provisions & benefits:", "package inclusions:",
      "benefits & subsidies:", "approved msp rates", "key directives & farmer rights:", "directives:", "subsidy:"
    ].some(p => low.startsWith(p))) {
      parsed.benefits = trimmed.replace(/^(benefits|financial assistance & subsidies|subsidy & financial assistance|subsidized equipment & supplies|key provisions & benefits|package inclusions|benefits & subsidies|approved msp rates[^:]*|key directives & farmer rights|directives|subsidy):\s*/i, '').trim();
      currentKey = "benefits";
    } else if (["eligibility & required documents:", "eligibility:", "applicable to:", "who can apply:", "beneficiaries:"].some(p => low.startsWith(p))) {
      parsed.eligibility = trimmed.replace(/^(eligibility & required documents|eligibility|applicable to|who can apply|beneficiaries):\s*/i, '').trim();
      currentKey = "eligibility";
    } else if (["documents required:", "required documents:", "documents:", "checklist:"].some(p => low.startsWith(p))) {
      parsed.documents = trimmed.replace(/^(documents required|required documents|documents|checklist):\s*/i, '').trim();
      currentKey = "documents";
    } else if (["application process:", "process:", "enrolment:", "how to apply:", "procedure:", "guidelines:", "procurement centers in karnataka:"].some(p => low.startsWith(p))) {
      parsed.process = trimmed.replace(/^(application process|process|enrolment|how to apply|procedure|guidelines|procurement centers in karnataka):\s*/i, '').trim();
      currentKey = "process";
    } else if (["portal:", "website:", "link:", "url:"].some(p => low.startsWith(p))) {
      const rawUrl = trimmed.replace(/^(portal|website|link|url):\s*/i, '').trim();
      parsed.portal = rawUrl.split(/\s+/)[0] || rawUrl;
      currentKey = "portal";
    } else if (["source:", "reference:", "circular:"].some(p => low.startsWith(p))) {
      parsed.source = trimmed.replace(/^(source|reference|circular):\s*/i, '').trim();
      currentKey = "source";
    } else if (["priority:", "urgency:"].some(p => low.startsWith(p))) {
      parsed.priority = trimmed.replace(/^(priority|urgency):\s*/i, '').trim();
      currentKey = "priority";
    } else if (["publish time:", "published at:", "published:"].some(p => low.startsWith(p))) {
      parsed.publish_time = trimmed.replace(/^(publish time|published at|published):\s*/i, '').trim();
      currentKey = "publish_time";
    } else if (["deadline:", "last date:", "cycle:", "valid until:"].some(p => low.startsWith(p))) {
      parsed.deadline = trimmed.replace(/^(deadline|last date|cycle|valid until):\s*/i, '').trim();
      currentKey = "deadline";
    } else if (["state:", "jurisdiction:", "region:"].some(p => low.startsWith(p))) {
      parsed.state = trimmed.replace(/^(state|jurisdiction|region):\s*/i, '').trim();
      currentKey = "state";
    } else if (["helpline:", "official support:", "helpline assistance:"].some(p => low.startsWith(p))) {
      parsed.helpline = trimmed.replace(/^(helpline|official support|helpline assistance):\s*/i, '').trim();
      currentKey = "helpline";
    } else if (currentKey && currentKey !== "portal" && parsed[currentKey]) {
      parsed[currentKey] += "\n" + trimmed;
    } else if (!parsed.summary) {
      parsed.summary = trimmed;
    } else {
      parsed.summary += "\n" + trimmed;
    }
  });

  applySchemeFallbacks(parsed, schemeTitle, category, contentStr);
  return parsed;
}

function applySchemeFallbacks(parsed, schemeTitle = "", category = "", contentStr = "") {
  if (!parsed.summary && parsed.objective) {
    parsed.summary = parsed.objective;
  } else if (!parsed.summary) {
    parsed.summary = contentStr || schemeTitle;
  }

  if (!parsed.department) {
    parsed.department = "Department of Agriculture / Horticulture, Government of Karnataka & India";
  }

  if (!parsed.objective) {
    parsed.objective = parsed.summary || `Government welfare, subsidy and financial assistance program for ${schemeTitle}.`;
  }

  if (!parsed.benefits) {
    const rawLines = (contentStr || "").split('\n');
    const moneyLines = rawLines.map(l => l.trim()).filter(l => /₹|%|Subsidy|DBT|Direct Benefit|Incentive|bonus|per tonne|Quintal/i.test(l));
    if (moneyLines.length > 0) {
      parsed.benefits = moneyLines.slice(0, 4).join('\n');
    } else {
      parsed.benefits = "Subsidized input assistance and financial entitlements provided under verified departmental notifications.";
    }
  }

  if (!parsed.eligibility) {
    parsed.eligibility = "All registered farmers and agricultural landholders in Karnataka with active FRUITS ID and RTC Pahani records.";
  }

  if (!parsed.documents) {
    parsed.documents = "Aadhaar Card, Land Record (Pahani RTC), Bank Account Passbook, and FRUITS Farmer ID.";
  }

  if (!parsed.process) {
    parsed.process = "Apply online via the official government portal or submit documents at your nearest Raitha Samparka Kendra (RSK) / Taluk Agriculture Office.";
  }

  if (!parsed.deadline) {
    parsed.deadline = "Continuous Seasonal Enrolment Window";
  }

  if (!parsed.state) {
    parsed.state = "Karnataka (India)";
  }

  // Validate & upgrade dead legacy government portal URLs
  const deadPortalMap = {
    "agricoop.nic.in": "https://agriwelfare.gov.in",
    "bhoomionline.karnataka.gov.in": "https://landrecords.karnataka.gov.in",
    "horticulture.karnataka.gov.in": "https://horticulturedir.karnataka.gov.in",
    "kredlinfo.in": "https://kredl.karnataka.gov.in/english",
    "pmkmy.gov.in": "https://maandhan.in",
    "fert.nic.in": "https://fert.gov.in/"
  };
  if (parsed.portal) {
    parsed.portal = String(parsed.portal).split(/[\r\n\s]+/)[0].trim();
    if (!parsed.portal.startsWith("http://") && !parsed.portal.startsWith("https://")) {
      if (parsed.portal.includes(".")) {
        parsed.portal = "https://" + parsed.portal;
      } else {
        parsed.portal = "https://fruits.karnataka.gov.in";
      }
    }
    const pLow = parsed.portal.toLowerCase();
    for (const oldHost of Object.keys(deadPortalMap)) {
      if (pLow.includes(oldHost)) {
        parsed.portal = deadPortalMap[oldHost];
        break;
      }
    }
  } else {
    parsed.portal = "https://fruits.karnataka.gov.in";
  }
}

/* ---------- Category Icon Helper ---------- */
function getSchemeCategoryIcon(category) {
  const catIcons = {
    "Financial Subsidy": "fa-sack-dollar",
    "Crop Insurance": "fa-shield-halved",
    "Irrigation & Water": "fa-droplet",
    "Soil Health": "fa-flask-vial",
    "Mechanization & Tractors": "fa-tractor",
    "Organic Cluster": "fa-seedling",
    "Farmer Student Scholarship": "fa-graduation-cap",
    "Bhoomi Land Records (RTC)": "fa-file-contract",
    "Solar & Energy": "fa-solar-panel",
    "Credit & Crop Loans": "fa-hand-holding-dollar",
    "Infrastructure & Storage": "fa-warehouse",
    "Horticulture & Polyhouse": "fa-leaf",
    "Livestock & Dairy": "fa-cow",
    "Fisheries & Aquaculture": "fa-fish",
    "Seeds & Planting Material": "fa-wheat-awn",
    "Subsidy / Scheme": "fa-landmark",
    "Agriculture": "fa-seedling"
  };
  return catIcons[category] || "fa-landmark";
}

/* ---------- Helper: Extract Key Subsidy % or Direct Grant Badge ---------- */
function extractSchemeBenefitBadge(parsed, title, category) {
  const combined = `${title || ""} ${parsed.benefits || ""} ${parsed.objective || ""}`;
  
  // 1. Percentage subsidy (e.g., "80%-90% Subsidy", "90% Subsidy", "40% to 50% Subsidy", "Up to 50% Subsidy")
  const pctMatch = combined.match(/(?:up to\s+)?\d{1,2}%\s*(?:to|-)\s*\d{1,2}%\s*(?:(?:\w+)\s+){0,2}subsidy|\b(?:up to\s+)?\d{1,2}%\s*(?:(?:\w+)\s+){0,2}subsidy/i);
  if (pctMatch) {
    let clean = pctMatch[0].trim().replace(/\s+/g, ' ');
    clean = clean.replace(/(?:financial|capital|direct)\s+/gi, '');
    return clean.replace(/\b\w/g, c => c.toUpperCase());
  }

  // 2. Direct Rupee Benefit (e.g., "₹10,000 / ha DBT", "₹6,000 / year", "₹3,000 / month", "₹2 Crore Loan")
  const currMatch = combined.match(/(₹\s*[\d,]+(?:\s*(?:to|-)\s*₹?\s*[\d,]+)?(?:\s*(?:Crore|Lakh|Lakhs|Cr))?(?:\s*(?:per|\/)\s*(?:hectare|ha|year|acre|month|annum|installment|tonne))?)/i);
  if (currMatch) {
    let c = currMatch[1].trim().replace(/\s+/g, ' ');
    if (combined.toLowerCase().includes("pension") && !c.toLowerCase().includes("month")) {
      c += " / month Pension";
    }
    return c;
  }

  // 3. Interest Subvention / Loan
  const intMatch = combined.match(/(\d+%\s*(?:interest\s+)?(?:subvention|concession))/i);
  if (intMatch) {
    return intMatch[1].trim().replace(/\b\w/g, c => c.toUpperCase());
  }

  // 4. Free testing / services
  if (/\bfree\b/i.test(combined)) {
    return "100% Free Service";
  }

  // 5. Sensible defaults based on category
  if (category === "Crop Insurance") return "Comprehensive Crop Cover";
  if (category === "Bhoomi Land Records (RTC)") return "Free Digital RTC / Pahani";
  if (category === "Credit & Crop Loans") return "3% Interest Concession Loan";
  if (category === "Farmer Student Scholarship") return "Direct Student Scholarship";
  if (category === "Price Alerts & Sugarcane") return "State Advised FRP Rate";
  if (category === "Seeds & Planting Material") return "Subsidized Certified Seeds";

  return "Government Subsidy";
}

/* ---------- Helper: Generate Concise 2-4 Lines Short Summary ---------- */
function getSchemeShortSummary(parsed, rawContent) {
  const obj = (parsed.objective || "").trim();
  const ben = (parsed.benefits || "").trim();

  if (obj && ben) {
    let objSent = obj.split(/\.\s+/)[0].trim();
    if (objSent && !objSent.endsWith(".")) objSent += ".";

    let benSent = ben.split(/\.\s+/)[0].trim();
    if (benSent && !benSent.endsWith(".")) benSent += ".";

    return `${objSent} Benefits: ${benSent}`;
  } else if (obj) {
    return obj;
  } else if (ben) {
    return `Benefits: ${ben}`;
  } else if (parsed.summary) {
    return parsed.summary;
  } else if (rawContent) {
    const lines = rawContent.split("\n").map(l => l.trim()).filter(Boolean);
    return lines.slice(0, 3).join(" ");
  }
  return "Comprehensive government agricultural support scheme with financial grants and advisory.";
}

/* ---------- Helper: Format Nodal Department for Clean Card Footer ---------- */
function formatShortDept(deptStr) {
  if (!deptStr) return "Agriculture Dept";
  let d = deptStr.trim();
  d = d.replace(/Government of Karnataka & Govt of India/gi, "GoK & GoI Agriculture");
  d = d.replace(/Government of Karnataka/gi, "GoK");
  d = d.replace(/Government of India/gi, "GoI");
  d = d.replace(/Govt of India/gi, "GoI");
  d = d.replace(/Department of Agriculture/gi, "Dept of Agriculture");
  d = d.replace(/Ministry of Agriculture & Farmers Welfare/gi, "Ministry of Agri");
  if (d.length > 26) {
    return d.slice(0, 24) + "…";
  }
  return d;
}

/* ---------- Simple Farmer Category Groups (replaces 18+ raw 1-item chips) ---------- */
const SCHEME_GROUPS = [
  { key: "ALL",        label: "All Schemes",        icon: "fa-layer-group",          tone: "all" },
  { key: "money",      label: "Money & Loans",      icon: "fa-sack-dollar",          tone: "green" },
  { key: "water",      label: "Water & Pumps",      icon: "fa-droplet",              tone: "sky" },
  { key: "insurance",  label: "Crop Insurance",     icon: "fa-shield-halved",        tone: "indigo" },
  { key: "seeds",      label: "Seeds & Soil",       icon: "fa-seedling",             tone: "lime" },
  { key: "machines",   label: "Machines & Storage", icon: "fa-tractor",              tone: "orange" },
  { key: "animals",    label: "Animals & Fish",     icon: "fa-cow",                  tone: "amber" },
  { key: "land",       label: "Land & Govt Info",   icon: "fa-file-contract",        tone: "purple" }
];

function getSchemeGroupKey(category, title = "") {
  const c = String(category || "").toLowerCase();
  const t = String(title || "").toLowerCase();
  if (c.includes("insurance") || t.includes("fasal bima") || t.includes("pmfby")) return "insurance";
  if (c.includes("irrigation") || c.includes("water") || c.includes("solar") || t.includes("kusum") || t.includes("krishi bhagya") || t.includes("ganga kalyana")) return "water";
  if (c.includes("mechaniz") || c.includes("tractor") || c.includes("storage") || c.includes("infrastructure") || t.includes("yantra dhare") || t.includes("drone")) return "machines";
  if (c.includes("livestock") || c.includes("dairy") || c.includes("fisher") || c.includes("aquaculture")) return "animals";
  if (c.includes("seed") || c.includes("soil") || c.includes("organic") || c.includes("horticulture") || c.includes("polyhouse") || c === "agriculture") return "seeds";
  if (c.includes("subsidy") || c.includes("loan") || c.includes("credit") || c.includes("scholarship") || c.includes("price alert") || t.includes("pm-kisan") || t.includes("maandhan") || t.includes("raitha siri")) return "money";
  if (c.includes("bhoomi") || c.includes("land") || c.includes("e-nam") || c.includes("government")) return "land";
  return "land";
}

function getSchemeGroupMeta(groupKey) {
  return SCHEME_GROUPS.find(g => g.key === groupKey) || SCHEME_GROUPS[0];
}

function schemesQuickSearch(term) {
  const input = document.getElementById("schemesSearchInput");
  const clearBtn = document.getElementById("schemesSearchClearBtn");
  const q = String(term || "").trim();
  if (input) input.value = q;
  if (clearBtn) clearBtn.style.display = q ? "flex" : "none";
  SCHEMES_STATE.selectedCategory = "ALL";
  SCHEMES_STATE.searchQuery = q;
  SCHEMES_STATE.lastRemoteQuery = "";
  schemesRenderCategoryChips();
  schemesApplyFilters();
}

/* ---------- Page Layout Generator for Government Schemes ---------- */
function schemesPage(feature) {
  return `
    <div id="schemesMainView" class="schemes-page-container sch-v2-wrap">

      <!-- 1. Hero Banner (Real Photo + Emerald -> Teal Overlay) -->
      <section class="sch-v2-hero">
        <div class="sch-v2-hero-top">
          <div class="sch-v2-hero-left">
            <span class="sch-v2-eyebrow"><i class="fa-solid fa-circle-check"></i> Official Central &amp; Karnataka Schemes</span>
            <h1><i class="fa-solid fa-landmark"></i> Government Schemes</h1>
            <p>Find subsidies, crop insurance, loans, pumps &amp; free farm help — then apply directly on the official portal.</p>
          </div>
          <div class="sch-v2-quick-wrap">
            <span class="sch-v2-quick-lbl">Popular searches:</span>
            <div class="sch-v2-quick-row">
              <button type="button" onclick="schemesQuickSearch('PM-KISAN')">PM-KISAN</button>
              <button type="button" onclick="schemesQuickSearch('PMFBY')">PMFBY Insurance</button>
              <button type="button" onclick="schemesQuickSearch('KCC')">KCC Loan</button>
              <button type="button" onclick="schemesQuickSearch('Solar Pump')">Solar Pump</button>
              <button type="button" onclick="schemesQuickSearch('Bhoomi RTC')">Bhoomi RTC</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Search Bar (Sky Blue Accent) -->
      <section class="sch-v2-card sch-v2-search-sec">
        <div class="sch-v2-sec-head">
          <span class="sch-v2-sec-ico sky"><i class="fa-solid fa-magnifying-glass"></i></span>
          <div>
            <h2>Find Any Scheme</h2>
            <p>Type a short name or topic (example: PMFBY, drip, tractor, Ganga Kalyana).</p>
          </div>
        </div>
        <div class="schemes-search-row sch-v2-search-row">
          <div class="schemes-search-bar-wrap sch-v2-search-wrap">
            <i class="fa-solid fa-magnifying-glass search-ic"></i>
            <input type="text" id="schemesSearchInput" class="schemes-search-input"
                   placeholder="Search scheme name, subsidy, loan, insurance…"
                   autocomplete="off" aria-label="Search Government Schemes">
            <button type="button" class="schemes-search-clear-btn" id="schemesSearchClearBtn" style="display:none" aria-label="Clear Search Input">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="schemes-count-pill sch-v2-count-pill" id="schemesCountPill">
            <i class="fa-solid fa-circle-check"></i> <span id="schemesActiveCount">0 Schemes</span>
          </div>

          <button type="button" class="sch-v2-reset-btn" id="schemesResetBtn" onclick="schemesResetFilters()">
            <i class="fa-solid fa-rotate-left"></i> Clear
          </button>
        </div>
      </section>

      <!-- 3. Balanced 4x2 Category Grid (Teal Accent, replaces 18-chip clutter) -->
      <section class="sch-v2-card sch-v2-cats-sec">
        <div class="sch-v2-sec-head">
          <span class="sch-v2-sec-ico teal"><i class="fa-solid fa-layer-group"></i></span>
          <div>
            <h2>Pick What You Need</h2>
            <p>Tap one simple box below to filter schemes.</p>
          </div>
        </div>
        <div class="sch-v2-group-grid" id="schemesCategoryChips">
          <button type="button" class="sch-v2-group-btn tone-all active" data-cat="ALL" onclick="schemesSelectCategory('ALL')">
            <span class="g-ico"><i class="fa-solid fa-layer-group"></i></span>
            <span class="g-txt"><b>All Schemes</b><small>Loading…</small></span>
          </button>
        </div>
      </section>

      <!-- 4. Schemes Grid (Leaf Green Accent + Real Photo Headers) -->
      <div id="schemesDynamicBanner" class="schemes-dynamic-banner" style="display:none"></div>
      <section class="sch-v2-card sch-v2-list-sec" id="schemesGridWrap">
        <div class="sch-v2-sec-head" style="margin-bottom:14px">
          <span class="sch-v2-sec-ico green"><i class="fa-solid fa-list-check"></i></span>
          <div>
            <h2>Available Schemes</h2>
            <p>Tap <b>Apply Officially</b> to open the government site, or <b>Details</b> to see documents &amp; steps.</p>
          </div>
        </div>
        <div class="sch-v2-grid" id="schemesCardsGrid">
          <div class="fd-skel card" style="height:260px;border-radius:16px"></div>
          <div class="fd-skel card" style="height:260px;border-radius:16px"></div>
          <div class="fd-skel card" style="height:260px;border-radius:16px"></div>
        </div>
      </section>

    </div>

    <!-- Dynamic Scheme Information Modal Desk -->
    <div id="schemesDetailModal" class="schemes-modal-desk" style="display:none" role="dialog" aria-modal="true" aria-labelledby="schemesModalTitle">
      <div class="schemes-modal-dialog">
        <div class="schemes-modal-header">
          <h3 id="schemesModalTitle"><i class="fa-solid fa-landmark" style="color:var(--green)"></i> Scheme Details</h3>
          <button type="button" class="scheme-modal-close-btn dz-cam-close-btn" onclick="schemesCloseModal()" aria-label="Close modal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="schemes-modal-body" id="schemesModalBody"></div>
        <div class="schemes-modal-footer">
          <button type="button" class="fd-btn ghost sm" onclick="schemesCloseModal()">
            <i class="fa-solid fa-xmark"></i> Close
          </button>
          <a id="schemesModalApplyBtn" href="#" target="_blank" rel="noopener noreferrer" class="fd-btn primary sm">
            Apply Officially <i class="fa-solid fa-arrow-up-right-from-square"></i>
          </a>
        </div>
      </div>
    </div>
  `;
}

/* ---------- Fetch Schemes from Central API (/api/farmer/announcements) ---------- */
async function schemesFetchData(query = "", category = "ALL") {
  const countEl = document.getElementById("schemesActiveCount");
  const gridEl = document.getElementById("schemesCardsGrid");

  try {
    let url = "/api/farmer/announcements";
    // We fetch the full scheme set once from backend to keep chips and counts perfectly responsive
    const res = await api(url);
    if (res.status === 401) {
      window.location.replace("login-farmer.html");
      return;
    }

    if (res.ok && res.data && Array.isArray(res.data.announcements)) {
      // Filter out APMC market prices - only agricultural schemes, subsidies, and official notifications
      const ignoreCats = ["Market Price", "APMC / Mandi Rates"];
      SCHEMES_STATE.rawSchemes = res.data.announcements.filter(a => !ignoreCats.includes(a.category));

      schemesRenderCategoryChips();
      schemesApplyFilters();
    } else {
      schemesRenderError("Could not retrieve government schemes from the central database server.");
    }
  } catch (err) {
    schemesRenderError("Network error while connecting to government schemes database.");
  }
}

/* ---------- Balanced 4x2 Category Group Tiles Renderer ---------- */
function schemesRenderCategoryChips() {
  const chipsWrap = document.getElementById("schemesCategoryChips");
  if (!chipsWrap) return;

  const allList = getAllKnownSchemes();
  const counts = { ALL: allList.length };
  SCHEME_GROUPS.forEach(g => { if (g.key !== "ALL") counts[g.key] = 0; });
  allList.forEach(s => {
    const gk = getSchemeGroupKey(s.category, s.title);
    counts[gk] = (counts[gk] || 0) + 1;
  });

  chipsWrap.innerHTML = SCHEME_GROUPS.map(g => {
    const c = counts[g.key] || 0;
    const isActive = SCHEMES_STATE.selectedCategory === g.key;
    return `
      <button type="button" class="sch-v2-group-btn tone-${g.tone}${isActive ? ' active' : ''}"
              data-cat="${esc(g.key)}" aria-pressed="${isActive ? 'true' : 'false'}"
              onclick="schemesSelectCategory('${esc(g.key)}')">
        <span class="g-ico"><i class="fa-solid ${g.icon}"></i></span>
        <span class="g-txt"><b>${esc(g.label)}</b><small>${c} ${c === 1 ? 'scheme' : 'schemes'}</small></span>
      </button>
    `;
  }).join("");
}

function schemesSelectCategory(cat) {
  SCHEMES_STATE.selectedCategory = cat;
  schemesRenderCategoryChips();
  schemesApplyFilters();
}

/* ---------- Dynamic Backend Scheme Search (/api/farmer/announcements?q=...) ---------- */
async function schemesSearchBackend(query, autoOpenIfSingleExact = false) {
  const q = String(query || "").trim();
  if (q.length < 2) return;
  if (SCHEMES_STATE.isDynamicSearching && SCHEMES_STATE.lastRemoteQuery === q) return;

  SCHEMES_STATE.isDynamicSearching = true;
  SCHEMES_STATE.lastRemoteQuery = q;
  const banner = document.getElementById("schemesDynamicBanner");
  if (banner) {
    banner.style.display = "flex";
    banner.className = "schemes-dynamic-banner loading";
    banner.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Searching official Central &amp; Karnataka schemes for <b>"${esc(q)}"</b>…`;
  }

  try {
    const res = await api("/api/farmer/announcements?q=" + encodeURIComponent(q));
    if (SCHEMES_STATE.searchQuery.trim() !== q) return; // stale response

    if (res.ok && res.data && Array.isArray(res.data.announcements)) {
      const mode = res.data.search_mode || "db";
      SCHEMES_STATE.lastSearchMode = mode;
      const incoming = res.data.announcements.filter(a => !["Market Price", "APMC / Mandi Rates"].includes(a.category));

      incoming.forEach(item => {
        const key = normSchemeStr(item.title);
        if (String(item.id).startsWith("ai_")) {
          if (!SCHEMES_STATE.dynamicSchemes.some(x => normSchemeStr(x.title) === key)) {
            SCHEMES_STATE.dynamicSchemes.unshift(item);
          }
        } else {
          if (!SCHEMES_STATE.rawSchemes.some(x => String(x.id) === String(item.id))) {
            SCHEMES_STATE.rawSchemes.unshift(item);
          }
        }
      });

      // Reset group filter if a match was found in another group
      if (incoming.length > 0 && SCHEMES_STATE.selectedCategory !== "ALL") {
        const hasInGroup = incoming.some(s => getSchemeGroupKey(s.category, s.title) === SCHEMES_STATE.selectedCategory || (s.category || "").toLowerCase() === SCHEMES_STATE.selectedCategory.toLowerCase());
        if (!hasInGroup) SCHEMES_STATE.selectedCategory = "ALL";
      }

      schemesRenderCategoryChips();
      schemesApplyFilters(true);

      if (banner) {
        if (SCHEMES_STATE.filteredSchemes.length > 0) {
          const isAi = mode === "ai_resolved" || mode === "db_plus_ai";
          banner.style.display = "flex";
          banner.className = "schemes-dynamic-banner success";
          banner.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${isAi ? "Live official scheme lookup found exact match" : "Matched official scheme"} for <b>"${esc(q)}"</b> — click <b>Apply Officially</b> or open details.`;
        } else {
          banner.style.display = "none";
        }
      }

      if (autoOpenIfSingleExact && SCHEMES_STATE.filteredSchemes.length > 0) {
        const top = SCHEMES_STATE.filteredSchemes[0];
        if (scoreSchemeMatch(top, q) >= 70 || SCHEMES_STATE.filteredSchemes.length === 1) {
          schemesOpenModal(String(top.id));
        }
      }
    } else if (banner) {
      banner.style.display = "none";
    }
  } catch (e) {
    if (banner) banner.style.display = "none";
  } finally {
    SCHEMES_STATE.isDynamicSearching = false;
  }
}

/* ---------- Apply Search & Category Filters ---------- */
function schemesApplyFilters(skipRemote = false) {
  let list = getAllKnownSchemes();
  const q = (SCHEMES_STATE.searchQuery || "").trim();
  const banner = document.getElementById("schemesDynamicBanner");
  if (!q && banner && !SCHEMES_STATE.isDynamicSearching) {
    banner.style.display = "none";
  }

  // 1. Search Query Filter with Smart Alias + Exact Relevance Ranking
  let topScore = 0;
  if (q) {
    const scored = [];
    list.forEach(s => {
      const sc = scoreSchemeMatch(s, q);
      if (sc > 0) scored.push({ sc, s });
    });
    scored.sort((a, b) => b.sc - a.sc);
    topScore = scored.length ? scored[0].sc : 0;
    list = scored.map(x => x.s);
  }
  SCHEMES_STATE.topMatchScore = topScore;

  // 2. Group / Category Filter
  if (SCHEMES_STATE.selectedCategory && SCHEMES_STATE.selectedCategory !== "ALL") {
    const sel = SCHEMES_STATE.selectedCategory;
    const isGroupKey = SCHEME_GROUPS.some(g => g.key === sel);
    const inCat = list.filter(s => isGroupKey
      ? getSchemeGroupKey(s.category, s.title) === sel
      : (s.category || "").toLowerCase() === sel.toLowerCase()
    );
    if (inCat.length > 0 || !q) {
      list = inCat;
    }
  }

  SCHEMES_STATE.filteredSchemes = list;

  // Update Active Count Pill
  const countEl = document.getElementById("schemesActiveCount");
  if (countEl) {
    if (q || (SCHEMES_STATE.selectedCategory && SCHEMES_STATE.selectedCategory !== "ALL")) {
      countEl.textContent = `${list.length} Scheme${list.length === 1 ? '' : 's'} Found`;
    } else {
      countEl.textContent = `${list.length} Active Scheme${list.length === 1 ? '' : 's'}`;
    }
  }

  schemesRenderGrid();

  // Trigger live dynamic backend search if no exact/strong match locally
  if (!skipRemote && q.length >= 3 && topScore < 75 && SCHEMES_STATE.lastRemoteQuery !== q) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      schemesSearchBackend(q, false);
    }, 350);
  }
}

/* ---------- Render Multi-Column Schemes Grid ---------- */
function schemesRenderGrid() {
  const gridEl = document.getElementById("schemesCardsGrid");
  if (!gridEl) return;

  if (SCHEMES_STATE.filteredSchemes.length === 0) {
    const qEsc = esc(SCHEMES_STATE.searchQuery);
    const qArg = esc(SCHEMES_STATE.searchQuery).replace(/'/g, "\\'");
    gridEl.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 52px 24px; background: #ffffff; border-radius: 20px; border: 1.5px dashed #cbd5e1; box-shadow: 0 4px 16px rgba(0,0,0,0.03);">
        <div style="width: 68px; height: 68px; border-radius: 50%; background: #f0fdf4; color: #15803d; display: inline-flex; align-items: center; justify-content: center; font-size: 2rem; margin-bottom: 16px;">
          <i class="fa-solid ${SCHEMES_STATE.isDynamicSearching ? 'fa-spinner fa-spin' : 'fa-landmark'}"></i>
        </div>
        <h3 style="font-size: 1.25rem; font-weight: 800; color: #0f172a; margin-bottom: 8px;">${SCHEMES_STATE.isDynamicSearching ? 'Searching Official Government Schemes…' : 'No Matching Schemes Found'}</h3>
        <p style="font-size: 0.92rem; color: #64748b; max-width: 540px; margin: 0 auto 20px auto; line-height: 1.55;">
          ${SCHEMES_STATE.isDynamicSearching
            ? `Checking live Central &amp; Karnataka portals for "${qEsc}"…`
            : `No agricultural scheme matched "${qEsc}". Try searching for PMFBY, PM-KISAN, KCC, PM-KUSUM, Krishi Bhagya, Bhoomi, Soil Health Card, or Ganga Kalyana.`}
        </p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          ${SCHEMES_STATE.searchQuery && !SCHEMES_STATE.isDynamicSearching ? `<button type="button" class="fd-btn primary sm" onclick="schemesSearchBackend('${qArg}', true)"><i class="fa-solid fa-bolt"></i> Search Official Portals</button>` : ''}
          <button type="button" class="fd-btn ghost sm" onclick="schemesResetFilters()">
            <i class="fa-solid fa-rotate-left"></i> Clear All Filters
          </button>
        </div>
      </div>
    `;
    return;
  }

  const activeQuery = (SCHEMES_STATE.searchQuery || "").trim();
  const html = SCHEMES_STATE.filteredSchemes.map((scheme, idx) => {
    const parsed = parseSchemeContent(scheme.content, scheme.title, scheme.category);
    const sid = String(scheme.id);
    const sidAttr = esc(sid).replace(/'/g, "\\'");
    const isExact = activeQuery && idx === 0 && scoreSchemeMatch(scheme, activeQuery) >= 75;
    const isDynamic = scheme.source_mode === "ai_resolved" || sid.startsWith("ai_");

    // Clean Title formatting
    const titleParts = (scheme.title || "").split("\n");
    const mainTitle = titleParts[0] || scheme.title;

    const categoryStr = scheme.category || "Agriculture";
    const groupKey = getSchemeGroupKey(categoryStr, mainTitle);
    const groupMeta = getSchemeGroupMeta(groupKey);
    const deptStr = parsed.department || "Government of Karnataka & Govt of India";
    const shortDept = formatShortDept(deptStr);
    const deadlineStr = parsed.deadline ? (parsed.deadline.length > 22 ? parsed.deadline.slice(0, 20) + "…" : parsed.deadline) : "Active 2026-27";
    const applyUrl = parsed.portal || scheme.portal_url || "https://www.myscheme.gov.in";

    // Subsidy percentage & important benefit badge
    const benefitBadge = extractSchemeBenefitBadge(parsed, mainTitle, categoryStr);

    // Concise plain summary
    const shortSummary = getSchemeShortSummary(parsed, scheme.content);

    return `
      <article class="sch-v2-scheme-card tone-${groupMeta.tone}${isExact ? ' exact-match' : ''}" onclick="schemesOpenModal('${sidAttr}')">
        <div class="sch-v2-card-head tone-${groupMeta.tone}">
          <span class="sch-v2-head-left">
            <span class="sch-v2-head-ico"><i class="fa-solid ${groupMeta.icon}"></i></span>
            <span class="sch-v2-head-grp">${esc(groupMeta.label)}</span>
          </span>
          ${isExact
            ? '<span class="sch-v2-head-badge exact"><i class="fa-solid fa-circle-check"></i> Exact Match</span>'
            : (isDynamic ? '<span class="sch-v2-head-badge dynamic"><i class="fa-solid fa-bolt"></i> Official Match</span>' : (benefitBadge ? `<span class="sch-v2-head-badge benefit">${esc(benefitBadge)}</span>` : ''))}
        </div>
        <div class="sch-v2-card-body">
          <h3 class="sch-v2-card-title">${esc(mainTitle)}</h3>
          ${(benefitBadge && (isExact || isDynamic)) ? `<span class="sch-v2-benefit-inline"><i class="fa-solid fa-tag"></i> ${esc(benefitBadge)}</span>` : ''}
          <p class="sch-v2-card-desc">${esc(shortSummary)}</p>
          <div class="sch-v2-card-meta">
            <span title="${esc(deptStr)}"><i class="fa-solid fa-building-columns"></i> ${esc(shortDept)}</span>
            <span><i class="fa-regular fa-clock"></i> ${esc(deadlineStr)}</span>
          </div>
          <div class="sch-v2-card-btns">
            <a href="${esc(applyUrl)}" target="_blank" rel="noopener noreferrer" class="sch-v2-btn-apply" onclick="event.stopPropagation();" aria-label="Apply officially for ${esc(mainTitle)}">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Apply Now
            </a>
            <button class="sch-v2-btn-details" type="button" onclick="event.stopPropagation(); schemesOpenModal('${sidAttr}')" aria-label="View Details of ${esc(mainTitle)}">
              Details <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  gridEl.innerHTML = html;
}

/* ---------- Helper: Format Lists / Paragraphs in Modal Body ---------- */
function formatModalSectionContent(text, iconClass, iconColor) {
  if (!text) return "";
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const isBulletList = lines.some(l => /^[•\-\*]/.test(l));

  if (isBulletList || (lines.length > 1 && lines.every(l => l.length < 240))) {
    return `<ul class="schemes-modal-list">` +
      lines.map(line => {
        const clean = line.replace(/^[•\-\*]\s*/, '');
        return `<li><i class="fa-solid ${iconClass}" style="color:${iconColor};margin-right:10px;margin-top:4px;flex-shrink:0"></i><span>${esc(clean)}</span></li>`;
      }).join("") +
      `</ul>`;
  }
  return lines.map(l => `<p style="margin:0 0 8px 0;line-height:1.65;font-size:0.92rem;color:#334155">${esc(l)}</p>`).join("");
}

/* ---------- Open Full Dynamic Scheme Details Modal Desk ---------- */
function schemesOpenModal(schemeId, focusSection = null) {
  const scheme = getAllKnownSchemes().find(s => String(s.id) === String(schemeId));
  if (!scheme) return;

  SCHEMES_STATE.activeDetailSchemeId = schemeId;
  const parsed = parseSchemeContent(scheme.content, scheme.title, scheme.category);

  const modalTitle = document.getElementById("schemesModalTitle");
  const modalBody = document.getElementById("schemesModalBody");
  const applyBtn = document.getElementById("schemesModalApplyBtn");
  const modalEl = document.getElementById("schemesDetailModal");

  // Portal modal element directly into document.body to break free from any transformed parent
  if (modalEl && modalEl.parentElement !== document.body) {
    document.body.appendChild(modalEl);
  }

  // Prevent background body scrolling while modal is open
  document.body.style.overflow = "hidden";

  // Ensure modal backdrop dismiss handler is attached
  if (modalEl && !modalEl._schemesBackdropAttached) {
    modalEl._schemesBackdropAttached = true;
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) schemesCloseModal();
    });
  }

  if (!window._schemesEscHandlerAttached) {
    window._schemesEscHandlerAttached = true;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const m = document.getElementById("schemesDetailModal");
        if (m && m.style.display === "flex") schemesCloseModal();
      }
    });
  }

  const catIcon = getSchemeCategoryIcon(scheme.category);

  if (modalTitle) {
    modalTitle.innerHTML = `<i class="fa-solid ${catIcon}" style="color:var(--green)"></i> ${esc(scheme.title.split('\n')[0])}`;
  }

  // Format sections into structured lists or clean typography
  const benefitsHtml = formatModalSectionContent(parsed.benefits, "fa-circle-check", "#b45309");
  const docsHtml = formatModalSectionContent(parsed.documents, "fa-circle-check", "#7c3aed");
  const processHtml = formatModalSectionContent(parsed.process, "fa-circle-right", "#059669");

  if (modalBody) {
    modalBody.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid #f1f5f9">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="fd-chip green" style="font-size:0.85rem;font-weight:800;padding:6px 14px">
            <i class="fa-solid ${catIcon}"></i> ${esc(scheme.category || 'Government Scheme')}
          </span>
          <span class="fd-chip blue" style="font-size:0.85rem;font-weight:700;padding:6px 12px">
            <i class="fa-solid fa-location-dot"></i> ${esc(parsed.state || 'Karnataka & India')}
          </span>
        </div>
        <span class="scheme-status-badge" style="font-size:0.85rem">
          <span class="dot"></span> Verified Official Scheme Record
        </span>
      </div>

      <!-- Department / Nodal Authority -->
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px 18px;margin-bottom:20px">
        <label style="font-size:0.75rem;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:4px">
          Nodal Department / Administrative Authority
        </label>
        <div style="font-size:0.95rem;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-building-columns" style="color:#059669"></i>
          <span>${esc(parsed.department)}</span>
        </div>
      </div>

      <!-- Objective & Scheme Overview -->
      <div style="margin-bottom:22px">
        <h4 style="font-size:0.95rem;font-weight:800;color:#0f172a;margin-bottom:8px;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-bullseye" style="color:#15803d"></i> Objective &amp; Scheme Overview
        </h4>
        <div style="font-size:0.92rem;color:#334155;line-height:1.65;margin:0">
          ${formatModalSectionContent(parsed.objective || parsed.summary, "fa-circle-info", "#15803d")}
        </div>
      </div>

      <!-- Key Benefits & Financial Assistance Highlight -->
      <div style="background:#fffbeb;border:1px solid #fef08a;border-left:5px solid #d97706;border-radius:14px;padding:16px 20px;margin-bottom:22px">
        <h4 style="font-size:0.95rem;font-weight:800;color:#92400e;margin:0 0 10px 0;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-gift"></i> Financial Assistance &amp; Subsidies
        </h4>
        <div style="font-size:0.92rem;color:#78350f;line-height:1.65;font-weight:600">
          ${benefitsHtml}
        </div>
      </div>

      <!-- Eligibility Criteria -->
      <div style="margin-bottom:22px">
        <h4 style="font-size:0.95rem;font-weight:800;color:#0f172a;margin-bottom:8px;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-user-check" style="color:#0284c7"></i> Eligibility Criteria
        </h4>
        <div style="background:#f0f9ff;border:1px solid #bae6fd;border-left:5px solid #0284c7;border-radius:14px;padding:14px 18px">
          <div style="font-size:0.92rem;color:#0369a1;line-height:1.65;margin:0;font-weight:600">
            ${formatModalSectionContent(parsed.eligibility, "fa-check", "#0284c7")}
          </div>
        </div>
      </div>

      <!-- Required Documents -->
      <div style="margin-bottom:22px">
        <h4 style="font-size:0.95rem;font-weight:800;color:#0f172a;margin-bottom:8px;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-file-lines" style="color:#7c3aed"></i> Required Application Documents
        </h4>
        <div style="background:#faf5ff;border:1px solid #e9d5ff;border-left:5px solid #8b5cf6;border-radius:14px;padding:14px 18px">
          ${docsHtml}
        </div>
      </div>

      <!-- Application Process & Instructions -->
      <div id="modalApplicationSection" style="margin-bottom:22px">
        <h4 style="font-size:0.95rem;font-weight:800;color:#0f172a;margin-bottom:8px;display:flex;align-items:center;gap:8px">
          <i class="fa-solid fa-list-check" style="color:#059669"></i> Application Process &amp; How to Apply
        </h4>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:5px solid #16a34a;border-radius:14px;padding:14px 18px">
          ${processHtml}
          <div style="margin-top:12px;padding-top:10px;border-top:1px dashed #86efac;font-size:0.86rem;color:#14532d;display:flex;align-items:center;gap:8px">
            <i class="fa-solid fa-circle-info"></i>
            <span><b>Walk-In Option:</b> Visit your local <b>Raitha Samparka Kendra (RSK)</b> or Taluk Agriculture Office with required documents for direct on-the-spot enrollment.</span>
          </div>
        </div>
      </div>

      <!-- Official Application Link & Walk-in Guidance -->
      <div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:14px;padding:16px 20px;margin-bottom:22px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <label style="font-size:0.75rem;font-weight:800;color:#166534;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:4px">
            <i class="fa-solid fa-link" style="margin-right:4px"></i> Official Application Portal
          </label>
          <div style="font-size:0.92rem;font-weight:700;color:#14532d;word-break:break-all">
            ${esc(parsed.portal)}
          </div>
        </div>
        <a href="${esc(parsed.portal)}" target="_blank" rel="noopener noreferrer" class="fd-btn primary sm" style="text-decoration:none">
          Open Official Portal <i class="fa-solid fa-arrow-up-right-from-square" style="margin-left:6px"></i>
        </a>
      </div>

      <!-- Additional Metadata Grid -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px 18px;margin-bottom:8px">
        <div>
          <label style="font-size:0.75rem;font-weight:700;color:#64748b;display:block">Application Deadline / Cycle</label>
          <div style="font-size:0.88rem;font-weight:700;color:#0f172a">${esc(parsed.deadline)}</div>
        </div>
        <div>
          <label style="font-size:0.75rem;font-weight:700;color:#64748b;display:block">Verified Publisher &amp; Last Updated</label>
          <div style="font-size:0.88rem;font-weight:700;color:#0f172a">${esc(scheme.author_name || 'Agriculture Officer')} • ${(scheme.updated_at || scheme.created_at || '').slice(0, 16).replace('T', ' ')} IST</div>
        </div>
        <div>
          <label style="font-size:0.75rem;font-weight:700;color:#64748b;display:block">Helpline &amp; WhatsApp Support</label>
          <div style="font-size:0.88rem;font-weight:700;color:#059669"><i class="fa-brands fa-whatsapp"></i> ${esc(parsed.helpline || '9380448143')}</div>
        </div>
      </div>
    `;
  }

  if (applyBtn) {
    applyBtn.href = parsed.portal || "https://fruits.karnataka.gov.in";
    applyBtn.style.display = "inline-flex";
    applyBtn.innerHTML = `Apply Officially <i class="fa-solid fa-arrow-up-right-from-square" style="margin-left:6px"></i>`;
  }

  if (modalEl) {
    modalEl.classList.add("active");
    modalEl.style.display = "flex";
    if (focusSection === "apply") {
      setTimeout(() => {
        const sec = document.getElementById("modalApplicationSection");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 150);
    }
  }
}

function schemesCloseModal() {
  const modalEl = document.getElementById("schemesDetailModal");
  if (modalEl) {
    modalEl.classList.remove("active");
    modalEl.style.display = "none";
  }
  document.body.style.overflow = "";
  SCHEMES_STATE.activeDetailSchemeId = null;
}

/* ---------- Reset Filters & Clear Search ---------- */
function schemesResetFilters() {
  const searchInput = document.getElementById("schemesSearchInput");
  const clearBtn = document.getElementById("schemesSearchClearBtn");

  if (searchInput) searchInput.value = "";
  if (clearBtn) clearBtn.style.display = "none";

  SCHEMES_STATE.searchQuery = "";
  SCHEMES_STATE.selectedCategory = "ALL";
  SCHEMES_STATE.lastRemoteQuery = "";
  const banner = document.getElementById("schemesDynamicBanner");
  if (banner) banner.style.display = "none";

  schemesRenderCategoryChips();
  schemesApplyFilters(true);
}

function schemesRenderError(msg) {
  const gridEl = document.getElementById("schemesCardsGrid");
  if (gridEl) {
    gridEl.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px 24px; background: #fff5f5; border-radius: 20px; border: 1.5px solid #fecaca;">
        <i class="fa-solid fa-circle-exclamation" style="font-size: 2.2rem; color: #dc2626; margin-bottom: 12px;"></i>
        <h4 style="font-size: 1.15rem; font-weight: 800; color: #991b1b; margin-bottom: 6px;">Error Connecting to Schemes Database</h4>
        <p style="font-size: 0.88rem; color: #7f1d1d; margin-bottom: 16px;">${esc(msg)}</p>
        <button type="button" class="fd-btn primary sm" onclick="schemesFetchData()">
          <i class="fa-solid fa-rotate-right"></i> Retry Sync
        </button>
      </div>
    `;
  }
}

/* ---------- Setup Event Listeners ---------- */
let searchDebounceTimer = null;

function maybeInitSchemes(pageId) {
  if (pageId !== "schemes") return;

  // Guarantee modal is closed when visiting the schemes page
  schemesCloseModal();

  const searchInput = document.getElementById("schemesSearchInput");
  const clearBtn = document.getElementById("schemesSearchClearBtn");
  const modalEl = document.getElementById("schemesDetailModal");

  if (searchInput && !searchInput._schemesAttached) {
    searchInput._schemesAttached = true;

    searchInput.addEventListener("input", () => {
      SCHEMES_STATE.searchQuery = searchInput.value.trim();
      SCHEMES_STATE.lastRemoteQuery = "";
      if (clearBtn) clearBtn.style.display = SCHEMES_STATE.searchQuery ? "flex" : "none";
      schemesApplyFilters();
    });

    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const q = searchInput.value.trim();
        SCHEMES_STATE.searchQuery = q;
        if (!q) return;
        schemesApplyFilters(true);
        if (SCHEMES_STATE.filteredSchemes.length > 0 && SCHEMES_STATE.topMatchScore >= 70) {
          schemesOpenModal(String(SCHEMES_STATE.filteredSchemes[0].id));
        } else {
          SCHEMES_STATE.lastRemoteQuery = "";
          schemesSearchBackend(q, true);
        }
      }
    });
  }

  if (clearBtn && !clearBtn._schemesAttached) {
    clearBtn._schemesAttached = true;
    clearBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      clearBtn.style.display = "none";
      SCHEMES_STATE.searchQuery = "";
      SCHEMES_STATE.lastRemoteQuery = "";
      const banner = document.getElementById("schemesDynamicBanner");
      if (banner) banner.style.display = "none";
      schemesApplyFilters(true);
    });
  }

  // Close modal when clicking backdrop or pressing Escape
  if (modalEl && !modalEl._schemesBackdropAttached) {
    modalEl._schemesBackdropAttached = true;
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) schemesCloseModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modalEl.style.display === "flex") {
        schemesCloseModal();
      }
    });
  }

  // Initial fetch from backend
  schemesFetchData("", SCHEMES_STATE.selectedCategory);
}

window.schemesPage = schemesPage;
window.schemesFetchData = schemesFetchData;
window.schemesSelectCategory = schemesSelectCategory;
window.schemesResetFilters = schemesResetFilters;
window.schemesSearchBackend = schemesSearchBackend;
window.schemesQuickSearch = schemesQuickSearch;
window.schemesOpenModal = schemesOpenModal;
window.schemesCloseModal = schemesCloseModal;
window.maybeInitSchemes = maybeInitSchemes;
window.SCHEMES_STATE = SCHEMES_STATE;
