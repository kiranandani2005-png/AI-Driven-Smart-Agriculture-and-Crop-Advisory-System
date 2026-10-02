/* ============================================================
   SMART AGRICULTURE - FARMER DASHBOARD (Pro UI)
   ------------------------------------------------------------
   - Session verified against the backend (/api/me) BEFORE any
     dashboard content is shown. The loading gate disappears on
     success; unauthenticated users redirect to the Farmer login.
   - Farmer sees ONLY farmer-facing information published by
     Admin/Officers (existing /api/farmer/* endpoints).
   - No dummy data: real API data or honest empty states.
   ============================================================ */

/* ---------- Feature registry (sidebar grouping + pages) ---------- */
const FEATURES = [
  { id: "home", group: "overview", name: "Home", icon: "fa-house", color: "#16a34a",
    desc: "Your farm overview, updates and quick access", type: "home" },
  { id: "disease", group: "services", name: "Disease Detector", icon: "fa-camera", color: "#dc2626",
    desc: "Identify crop diseases from photos", type: "disease",
    blurb: "Upload or capture a photo of an affected leaf. MobileNetV2, Gemini and OpenAI analyze it together." },
  { id: "cropmatch", group: "services", name: "Crop Advisor", icon: "fa-wand-magic-sparkles", color: "#7c3aed",
    desc: "Location-aware crop suitability analysis and agro-climatic decision support", type: "cropmatch", cat: "Crop Advisory", chip: "purple",
    blurb: "Evidence-based crop recommendation engine matching your soil type, water source, and cultivation season to verified agronomic references." },
  { id: "fertilizer", group: "services", name: "Fertilizer Guide", icon: "fa-flask-vial", color: "#0284c7",
    desc: "Verified crop nutrient reference and soil-test calculator", type: "fertilizer", cat: "Crop Advisory", chip: "teal",
    blurb: "Reference guidance plus transparent calculations only when laboratory values are supplied." },
  { id: "advisory", group: "services", name: "Personal Advisory", icon: "fa-clipboard-check", color: "#0d9488",
    desc: "Your crop, location and officer guidance history", type: "advisory",
    blurb: "Request a persistent, farmer-specific advisory using your saved crop and location details." },
  { id: "weather", group: "services", name: "Weather", icon: "fa-cloud-sun-rain", color: "#0284c7",
    desc: "Forecasts & farming weather alerts", type: "weather", cat: "Weather Advisory", chip: "blue",
    blurb: "Weather forecasts and alerts important for sowing, irrigation and harvesting." },
  { id: "marketplace", group: "services", name: "Agri Store", icon: "fa-store", color: "#16a34a",
    desc: "Browse verified agricultural inputs, compare authorized prices, and direct farmgate orders", type: "marketplace",
    blurb: "Verified fertilizers, certified seeds, organic nutrients, and equipment with live statutory pricing and direct ordering." },
  { id: "mandi", group: "services", name: "APMC / Mandi Rates", icon: "fa-chart-line", color: "#ea580c",
    desc: "Live market prices for your produce", type: "mandi", cat: "Market Price", chip: "orange",
    blurb: "Daily APMC / Mandi price lists published by the agriculture department." },
  { id: "schemes", group: "services", name: "Government Schemes", icon: "fa-building-columns", color: "#2563eb",
    desc: "Subsidies & schemes for farmers", type: "schemes", cat: "Subsidy / Scheme", chip: "blue",
    blurb: "Latest government schemes, subsidies and eligibility details." },
  { id: "community_forum", group: "services", name: "Community & Advisory Forum", icon: "fa-users-line", color: "#15803d",
    desc: "Unified officer advisory desk & interactive agricultural community discussions", type: "community_forum",
    blurb: "Connect directly with government Agriculture Officers for verified crop guidance, and discuss field experiences with fellow farmers." },
  { id: "news", group: "services", name: "Agriculture News", icon: "fa-newspaper", color: "#334155",
    desc: "Current agriculture information and alerts", type: "news", cat: "Other", chip: "grey",
    blurb: "Information published through authorised Smart Agriculture accounts." }
];

let ALL = [];        // farmer-facing announcements (real data)
let CATS = [];       // category counts (real data)
let ME = null;       // verified farmer session

/* ---------- small helpers ---------- */
function esc(s) { const d = document.createElement("div"); d.textContent = s == null ? "" : s; return d.innerHTML; }
function fmt(ts) { return ts ? ts.replace("T", " ").slice(0, 16) : ""; }
function initials(n) { return (n || "F").trim().charAt(0).toUpperCase(); }
function toast(type, msg) {
  const t = document.getElementById("toast");
  t.className = "fd-toast show " + type;
  t.innerHTML = '<i class="fa-solid ' + (type === "success" ? "fa-circle-check" : "fa-circle-exclamation") + '"></i> ' + esc(msg);
  clearTimeout(window.__tt);
  window.__tt = setTimeout(() => t.className = "fd-toast", 3200);
}
function emptyState(title, text, icon) {
  return '<div class="fd-empty"><div class="ei"><i class="fa-solid ' + (icon || "fa-seedling") + '"></i></div>' +
    '<h4>' + esc(title) + '</h4><p>' + esc(text || "") + '</p></div>';
}
function skeleton(n, cls) {
  let h = ""; for (let i = 0; i < n; i++) h += '<div class="fd-skel ' + (cls || "card") + '"></div>';
  return h;
}

function formatAdvisoryContent(text) {
  if (!text) return "";
  let s = esc(text);
  const headings = [
    "Department:", "Objective:", "Eligibility:", "Benefits:",
    "Documents:", "Process:", "Portal:", "Deadline:", "State:"
  ];
  headings.forEach(h => {
    const re = new RegExp("(^|\\s)(" + h.replace(":", "\\:") + ")", "g");
    s = s.replace(re, '<br><strong class="advisory-field-label">$2</strong> ');
  });
  s = s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#1b5e20;font-weight:700;text-decoration:underline;">$1</a>');
  return s.replace(/^<br>/, "");
}

function infoCard(a) {
  const c = FEATURES.find(f => f.cat === a.category);
  return '<div class="fd-info"><div class="ih"><h4>' + esc(a.title) + '</h4>' +
    '<span class="fd-chip ' + (c ? c.chip : "grey") + '">' + esc(a.category) + '</span></div>' +
    '<div class="fd-info-content">' + formatAdvisoryContent(a.content) + '</div><div class="im">' +
    '<span><i class="fa-solid fa-user-tie"></i> ' + esc(a.author_name) + '</span>' +
    '<span><i class="fa-regular fa-clock"></i> ' + esc(fmt(a.updated_at)) + '</span></div></div>';
}

/* ---------- sidebar + pages ---------- */
const NAV_I18N_KEY = {
  home: "navHome",
  disease: "tDisease",
  cropmatch: "tCrop",
  fertilizer: "tFert",
  advisory: "tPersonal",
  weather: "tWeather",
  marketplace: "tStore",
  mandi: "tMandi",
  schemes: "tSchemes",
  community_forum: "tForum",
  news: "tNews"
};

function buildNav() {
  const groups = { overview: "navOverview", services: "navServices", info: "navInfo" };
  Object.values(groups).forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
  FEATURES.forEach(f => {
    const host = document.getElementById(groups[f.group]);
    if (!host) return;
    const a = document.createElement("a");
    a.className = "fd-item" + (f.id === "home" ? " active" : "");
    a.href = "#" + f.id;
    a.dataset.page = f.id;
    const i18nKey = NAV_I18N_KEY[f.id] || "";
    a.innerHTML = '<i class="fa-solid ' + f.icon + '" aria-hidden="true"></i> <span' +
      (i18nKey ? ' data-sa-i18n="' + i18nKey + '"' : '') + '>' + esc(f.name) + '</span>';
    host.appendChild(a);
  });
}

function pageHead(f) {
  return '<div class="fd-ph"><div class="ic" style="background:' + f.color + '"><i class="fa-solid ' + f.icon + '"></i></div>' +
    '<div><h2>' + esc(f.name) + '</h2><p>' + esc(f.desc) + '</p></div></div>' +
    '<a href="#home" class="fd-back"><i class="fa-solid fa-arrow-left"></i> Back to Home</a>';
}

function infoPage(f) {
  return pageHead(f) +
    '<div class="fd-note"><div class="ni" style="background:' + f.color + '"><i class="fa-solid ' + f.icon + '"></i></div>' +
    '<div><h4>' + esc(f.name) + '</h4><p>' + esc(f.blurb) + '</p>' +
    '<small><i class="fa-solid fa-circle-info"></i> Content published by the Admin / Agriculture Officers appears here automatically.</small></div></div>' +
    '<div class="fd-panel"><div class="fd-panel-h"><div class="ic" style="background:' + f.color + '22;color:' + f.color + '">' +
    '<i class="fa-solid ' + f.icon + '"></i></div><h3>' + esc(f.name) + ' Updates</h3></div>' +
    '<div id="list-' + f.id + '">' + skeleton(2) + '</div></div>';
}

function modulePage(f) {
  return pageHead(f) +
    '<div class="fd-note"><div class="ni" style="background:' + f.color + '"><i class="fa-solid ' + f.icon + '"></i></div>' +
    '<div><h4>' + esc(f.name) + '</h4><p>' + esc(f.blurb || f.desc) + '</p>' +
    '<small><i class="fa-solid fa-circle-check" style="color:var(--green)"></i> Active farmer module connected to verified agricultural database.</small></div></div>' +
    '<div class="fd-panel">' + emptyState(f.name, "Loading real-time information from the agricultural database...", f.icon) + '</div>';
}

/* ---------- Disease Detector: real upload + camera page ----------
   The interactive wiring lives in js/disease.js (loaded below the
   dashboard script). This only renders the static page skeleton. */
function diseasePage(f) {
  return '<div class="dz-hero-card">' +
      '<div class="dz-hero-content">' +
        '<span class="dz-hero-badge"><i class="fa-solid fa-leaf"></i> Agronomic Advisory &amp; Decision Support</span>' +
        '<h1 class="dz-hero-title">Plant &amp; Crop <span class="dz-accent">Disease Detection Platform</span></h1>' +
        '<p class="dz-hero-desc">AI-assisted decision-support platform to diagnose crop leaf pathology and receive ICAR recommended management practices across all Indian states and crops.</p>' +
      '</div>' +
      '<div class="dz-hero-right">' +
        '<div class="dz-quote-box">' +
          '<i class="fa-solid fa-seedling"></i>' +
          '<h3>Healthy Plants<br>Prosperous Farmers</h3>' +
          '<small style="color:#dcfce7;font-size:0.75rem;margin-top:4px;display:block">AI Plant Pathology Clinic</small>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<!-- Hidden microclimate context fields: active in backend -->' +
    '<input type="hidden" id="dzStateSelect" value="Karnataka">' +
    '<input type="hidden" id="dzSeasonSelect" value="Auto">' +
    '<input type="hidden" id="dzPlantGroupSelect" value="Auto">' +
    '<div id="dzProfileModal" class="dz-modal-overlay" style="display:none"></div>' +

    '<!-- Workspace 3-Column Input Grid -->' +
    '<div class="dz-workspace-grid">' +
      '<!-- Column 1: Select / Search Crop -->' +
      '<div class="dz-card-col">' +
        '<div class="dz-col-header">' +
          '<span class="dz-col-num">1</span>' +
          '<div><h4>Select Crop / Plant</h4><small>Search or select any plant variety</small></div>' +
        '</div>' +
        '<div class="dz-input-wrap">' +
          '<i class="fa-solid fa-magnifying-glass input-ic"></i>' +
          '<input type="text" id="dzCropInput" placeholder="Search any plant (e.g. Tomato, Rice, Mango, Rose, Cotton...)" class="dz-input" autocomplete="off">' +
        '</div>' +
        '<div class="dz-pop-crops">' +
          '<label>Popular Indian Crops &amp; Plants</label>' +
          '<div class="dz-crop-tags">' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Tomato\')">Tomato</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Potato\')">Potato</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Rice / Paddy\')">Rice</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Corn (Maize)\')">Maize</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Mango\')">Mango</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Pepper / Chili\')">Chili</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Cotton\')">Cotton</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Rose\')">Rose</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Sugarcane\')">Sugarcane</button>' +
            '<button type="button" class="dz-ctag" onclick="dzSelectPlant(\'Wheat\')">Wheat</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<!-- Column 2: Upload Photo 1 (Primary) -->' +
      '<div class="dz-card-col">' +
        '<div class="dz-col-header">' +
          '<span class="dz-col-num">2</span>' +
          '<div><h4>Photo 1: Primary Part *</h4><small>Upload close-up of leaf, stem, or fruit</small></div>' +
        '</div>' +
        '<div class="fd-dz-drop" id="dzDrop1">' +
          '<div class="di"><i class="fa-solid fa-cloud-arrow-up"></i></div>' +
          '<h4>Drag &amp; drop photo 1 here</h4>' +
          '<p>or click to choose file</p>' +
          '<input type="file" id="dzFile1" accept="image/*" capture="environment" hidden>' +
        '</div>' +
        '<div class="fd-dz-cam" id="dzCam1" style="display:none;margin-top:10px">' +
          '<video id="dzVideo1" playsinline muted></video>' +
          '<div class="cam-bar">' +
            '<button type="button" class="fd-btn primary sm" onclick="dzCapture(1)"><i class="fa-solid fa-circle-dot"></i> Capture</button>' +
            '<button type="button" class="fd-btn ghost sm" onclick="dzStopCamera(1);document.getElementById(\'dzCam1\').style.display=\'none\'">Close</button>' +
          '</div>' +
        '</div>' +
        '<div class="fd-dz-preview" id="dzPreview1" style="display:none;margin-top:10px"></div>' +
        '<div class="dz-upload-btns">' +
          '<button type="button" class="dz-btn-upload" onclick="document.getElementById(\'dzFile1\').click()"><i class="fa-solid fa-upload"></i> Upload Photo</button>' +
          '<button type="button" class="dz-btn-cam" onclick="dzStartCamera(1)"><i class="fa-solid fa-camera"></i> Take Photo</button>' +
        '</div>' +
        '<small class="dz-fmt-hint"><i class="fa-solid fa-circle-info"></i> Photo 1 (Required) • Max 5MB</small>' +
      '</div>' +

      '<!-- Column 3: Upload Photo 2 (Secondary - Optional) -->' +
      '<div class="dz-card-col">' +
        '<div class="dz-col-header">' +
          '<span class="dz-col-num">3</span>' +
          '<div><h4>Photo 2: Secondary Part (Optional)</h4><small>Upload second photo (underside, stem, root, fruit)</small></div>' +
        '</div>' +
        '<div class="fd-dz-drop" id="dzDrop2">' +
          '<div class="di"><i class="fa-solid fa-cloud-arrow-up"></i></div>' +
          '<h4>Drag &amp; drop photo 2 here</h4>' +
          '<p>or click to choose file</p>' +
          '<input type="file" id="dzFile2" accept="image/*" capture="environment" hidden>' +
        '</div>' +
        '<div class="fd-dz-cam" id="dzCam2" style="display:none;margin-top:10px">' +
          '<video id="dzVideo2" playsinline muted></video>' +
          '<div class="cam-bar">' +
            '<button type="button" class="fd-btn primary sm" onclick="dzCapture(2)"><i class="fa-solid fa-circle-dot"></i> Capture</button>' +
            '<button type="button" class="fd-btn ghost sm" onclick="dzStopCamera(2);document.getElementById(\'dzCam2\').style.display=\'none\'">Close</button>' +
          '</div>' +
        '</div>' +
        '<div class="fd-dz-preview" id="dzPreview2" style="display:none;margin-top:10px"></div>' +
        '<div class="dz-upload-btns">' +
          '<button type="button" class="dz-btn-upload" onclick="document.getElementById(\'dzFile2\').click()"><i class="fa-solid fa-upload"></i> Upload Photo</button>' +
          '<button type="button" class="dz-btn-cam" onclick="dzStartCamera(2)"><i class="fa-solid fa-camera"></i> Take Photo</button>' +
        '</div>' +
        '<small class="dz-fmt-hint"><i class="fa-solid fa-circle-info"></i> Photo 2 (Optional) • Max 5MB</small>' +
      '</div>' +
    '</div>' +

    '<!-- Full-Width Analyze Button -->' +
    '<div class="dz-analyze-wrapper">' +
      '<button type="button" class="dz-main-analyze-btn" id="dzAnalyze" onclick="dzAnalyze()" disabled>' +
        '<i class="fa-solid fa-microscope"></i> Analyze Plant &amp; Detect Disease <i class="fa-solid fa-arrow-right"></i>' +
      '</button>' +
      '<div class="dz-analyze-note">' +
        '<i class="fa-solid fa-leaf"></i> Clear Crop / Plant Photos Only — upload close-up photos of affected leaves, stems, flowers, or fruits.' +
      '</div>' +
    '</div>' +

    '<!-- Step 5: Pathology Diagnosis Result Area -->' +
    '<div class="dz-diagnosis-section" id="dzDiagnosisSection">' +
      '<div id="dzStatus" style="display:none"></div>' +
      '<div id="dzOut"></div>' +
    '</div>' +

    '<!-- Recent Pathology Scans -->' +
    '<div id="dzHistory" style="margin-top:28px"></div>';
}

function cleanLocationText(raw) {
  if (!raw || raw === "-" || raw === "Toraswath, Karnataka") return "Gokak, Karnataka";
  const parts = String(raw)
    .split(/\s*(?:\u2014|\u2013|\u2192|,|\|)\s*/)
    .map(p => p.trim())
    .filter(Boolean);
  const seen = new Set();
  const unique = [];
  parts.forEach(p => {
    const key = p.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(p);
    }
  });
  return unique.length ? unique.join(", ") : "Gokak, Karnataka";
}

function getTimeGreeting(lang) {
  const hr = new Date().getHours();
  let en, kn;
  if (hr >= 5 && hr < 12) { en = "Good morning"; kn = "ಶುಭೋದಯ"; }
  else if (hr >= 12 && hr < 17) { en = "Good afternoon"; kn = "ಶುಭ ಮಧ್ಯಾಹ್ನ"; }
  else if (hr >= 17 && hr < 21) { en = "Good evening"; kn = "ಶುಭ ಸಂಜೆ"; }
  else { en = "Good night"; kn = "ಶುಭ ರಾತ್ರಿ"; }
  if (lang === "kn") return kn;
  if (lang === "both") return en + " / " + kn;
  return en;
}

function transliterateNameToKannada(name) {
  if (!name) return "";
  const raw = String(name).trim();
  if (!raw) return "";
  // Preserve text that already contains Kannada script
  if (/[\u0C80-\u0CFF]/.test(raw)) return raw;

  // Accurate display-only dictionary for common Karnataka / Indian names
  const WORD_MAP = {
    "farmer": "ರೈತ",
    "mallikarjun": "ಮಲ್ಲಿಕಾರ್ಜುನ",
    "mallikarjuna": "ಮಲ್ಲಿಕಾರ್ಜುನ",
    "vaddarganvi": "ವಡ್ಡರಗಣವಿ",
    "basavaraj": "ಬಸವರಾಜ",
    "basavaraja": "ಬಸವರಾಜ",
    "siddharth": "ಸಿದ್ಧಾರ್ಥ",
    "siddhartha": "ಸಿದ್ಧಾರ್ಥ",
    "ramesh": "ರಮೇಶ",
    "suresh": "ಸುರೇಶ",
    "mahesh": "ಮಹೇಶ",
    "rajesh": "ರಾಜೇಶ",
    "ganesh": "ಗಣೇಶ",
    "prakash": "ಪ್ರಕಾಶ",
    "santosh": "ಸಂತೋಷ",
    "shankar": "ಶಂಕರ",
    "shivakumar": "ಶಿವಕುಮಾರ",
    "shivanand": "ಶಿವಾನಂದ",
    "ravindra": "ರವೀಂದ್ರ",
    "manjunath": "ಮಂಜುನಾಥ",
    "manjunatha": "ಮಂಜುನಾಥ",
    "nagaraj": "ನಾಗರಾಜ",
    "nataraj": "ನಟರಾಜ",
    "venkatesh": "ವೆಂಕಟೇಶ",
    "kiran": "ಕಿರಣ",
    "arjun": "ಅರ್ಜುನ",
    "vinay": "ವಿನಯ",
    "vijay": "ವಿಜಯ",
    "ajay": "ಅಜಯ",
    "sanjay": "ಸಂಜಯ",
    "anil": "ಅನಿಲ",
    "sunil": "ಸುನೀಲ",
    "kumar": "ಕುಮಾರ",
    "gouda": "ಗೌಡ",
    "gowda": "ಗೌಡ",
    "patil": "ಪಾಟೀಲ",
    "desai": "ದೇಸಾಯಿ",
    "kulkarni": "ಕುಲಕರ್ಣಿ",
    "joshi": "ಜೋಶಿ",
    "naik": "ನಾಯ್ಕ",
    "bhat": "ಭಟ್",
    "rao": "ರಾವ್",
    "reddy": "ರೆಡ್ಡಿ",
    "shetty": "ಶೆಟ್ಟಿ",
    "hegde": "ಹೆಗ್ಡೆ",
    "hiremath": "ಹಿರೇಮಠ",
    "poojari": "ಪೂಜಾರಿ",
    "lakshmi": "ಲಕ್ಷ್ಮಿ",
    "kavitha": "ಕವಿತಾ",
    "savitha": "ಸವಿತಾ",
    "geetha": "ಗೀತಾ",
    "rekha": "ರೇಖಾ",
    "anita": "ಅನಿತಾ",
    "sunita": "ಸುನೀತಾ",
    "deepa": "ದೀಪಾ",
    "priya": "ಪ್ರಿಯಾ",
    "nandini": "ನಂದಿನಿ"
  };

  // Phonetic Latin -> Kannada fallback for any other name
  function phoneticWordToKn(word) {
    const low = word.toLowerCase();
    if (WORD_MAP[low]) return WORD_MAP[low];

    const cons = [
      ["shh", "ಷ"], ["kh", "ಖ"], ["gh", "ಘ"], ["ch", "ಚ"], ["jh", "ಝ"],
      ["th", "ಥ"], ["dh", "ಧ"], ["ph", "ಫ"], ["bh", "ಭ"], ["sh", "ಶ"],
      ["ng", "ಙ"], ["ny", "ಞ"], ["gn", "ಜ್ಞ"], ["k", "ಕ"], ["g", "ಗ"],
      ["c", "ಕ"], ["j", "ಜ"], ["t", "ತ"], ["d", "ದ"], ["n", "ನ"],
      ["p", "ಪ"], ["b", "ಬ"], ["m", "ಮ"], ["y", "ಯ"], ["r", "ರ"],
      ["l", "ಲ"], ["v", "ವ"], ["w", "ವ"], ["s", "ಸ"], ["h", "ಹ"],
      ["f", "ಫ"], ["z", "ಜ"], ["q", "ಕ"], ["x", "ಕ್ಸ"]
    ];
    const vowelInd = [
      ["aa", "ಆ"], ["ee", "ಈ"], ["oo", "ಊ"], ["ai", "ಐ"], ["au", "ಔ"], ["ou", "ಔ"],
      ["a", "ಅ"], ["i", "ಇ"], ["u", "ಉ"], ["e", "ಎ"], ["o", "ಒ"]
    ];
    const vowelDep = [
      ["aa", "ಾ"], ["ee", "ೀ"], ["oo", "ೂ"], ["ai", "ೈ"], ["au", "ೌ"], ["ou", "ೌ"],
      ["a", ""], ["i", "ಿ"], ["u", "ು"], ["e", "ೆ"], ["o", "ೊ"]
    ];

    let out = "";
    let i = 0;
    while (i < low.length) {
      let matchedCons = null;
      for (const [lat, kn] of cons) {
        if (low.startsWith(lat, i)) { matchedCons = [lat, kn]; break; }
      }
      if (matchedCons) {
        const [cLat, cKn] = matchedCons;
        i += cLat.length;
        // Double consonant -> halant + next consonant
        let matchedVowel = null;
        for (const [vLat, vKn] of vowelDep) {
          if (low.startsWith(vLat, i)) { matchedVowel = [vLat, vKn]; break; }
        }
        if (matchedVowel) {
          out += cKn + matchedVowel[1];
          i += matchedVowel[0].length;
        } else {
          out += cKn + (i < low.length ? "್" : "");
        }
        continue;
      }
      let matchedV = null;
      for (const [vLat, vKn] of vowelInd) {
        if (low.startsWith(vLat, i)) { matchedV = [vLat, vKn]; break; }
      }
      if (matchedV) {
        out += matchedV[1];
        i += matchedV[0].length;
        continue;
      }
      out += word[i];
      i++;
    }
    return out;
  }

  return raw.split(/(\s+)/).map((part) => {
    if (/^\s+$/.test(part)) return part;
    return /^[A-Za-z]+$/.test(part) ? phoneticWordToKn(part) : part;
  }).join("");
}

function getHomeDisplayName(lang) {
  const fullName = (ME && ME.name) ? String(ME.name).trim() : "Farmer";
  if (lang === "kn") return transliterateNameToKannada(fullName);
  if (lang === "both") {
    const knName = transliterateNameToKannada(fullName);
    return knName && knName !== fullName ? fullName + " (" + knName + ")" : fullName;
  }
  return fullName;
}

function updateHomeGreeting() {
  const lang = window.__saLang || "en";
  const greetText = getTimeGreeting(lang);
  const fullName = (ME && ME.name) ? String(ME.name).trim() : "Farmer";
  const homeDisplayName = getHomeDisplayName(lang);
  const elW = document.getElementById("homeGreetWord");
  const elN = document.getElementById("homeFarmerFullName");
  const elHW = document.getElementById("greetWord");
  const elHN = document.getElementById("headFarmerName");
  if (elW) elW.textContent = greetText;
  if (elN) elN.textContent = homeDisplayName;
  if (elHW) elHW.textContent = greetText;
  if (elHN) elHN.textContent = fullName;
}

function homePage() {
  const toolkit = [
    {
      href: "#disease",
      media: '<span class="ag-tk-thumb ag-tk-icon green"><i class="fa-solid fa-leaf" aria-hidden="true"></i><i class="fa-solid fa-magnifying-glass ag-tk-sub-ic" aria-hidden="true"></i></span>',
      key: "tkDisease", dkey: "tkDiseaseD",
      descId: "",
      title: "Plant Disease Detection",
      desc: "Scan leaves and get verified treatment guidance"
    },
    {
      href: "#cropmatch",
      media: '<span class="ag-tk-thumb"><img src="/images/agrismart-crop.jpg" alt="Crop Recommendation" loading="lazy"></span>',
      key: "tkCrop", dkey: "tkCropD",
      descId: "",
      title: "Crop Recommendation",
      desc: "Find crops suited to your soil, location and water"
    },
    {
      href: "#fertilizer",
      media: '<span class="ag-tk-thumb"><img src="/images/agrismart-fertilizer.jpg" alt="Fertilizer & Treatment Guide" loading="lazy"></span>',
      key: "tkFert", dkey: "tkFertD",
      descId: "",
      title: "Fertilizer & Treatment Guide",
      desc: "ICAR biological and CIBRC dosage references"
    },
    {
      href: "#advisory",
      media: '<span class="ag-tk-thumb"><img src="/images/agrismart-advisory.jpg" alt="My Advisory Plans" loading="lazy"></span>',
      key: "spPlans", dkey: "spPlansD",
      descId: "",
      title: "My Advisory Plans",
      desc: "View your saved plans and task progress"
    },
    {
      href: "#weather",
      media: '<span class="ag-tk-thumb"><img src="/images/agrismart-weather.jpg" alt="Weather" loading="lazy"></span>',
      key: "spWeather", dkey: "spWeatherD",
      descId: "homeWeatherDesc",
      title: "Weather",
      desc: "Connect location to view local forecast"
    },
    {
      href: "#marketplace",
      media: '<span class="ag-tk-thumb ag-tk-icon green"><i class="fa-solid fa-cart-shopping" aria-hidden="true"></i></span>',
      key: "tkMarket", dkey: "tkMarketD",
      descId: "",
      title: "Farmer Marketplace",
      desc: "Sell directly with farmer-to-consumer listings"
    },
    {
      href: "#mandi",
      media: '<span class="ag-tk-thumb"><img src="/images/agrismart-mandi.jpg" alt="Mandi Price Intelligence" loading="lazy"></span>',
      key: "tkMandi", dkey: "tkMandiD",
      descId: "",
      title: "Mandi Price Intelligence",
      desc: "Compare APMC prices and market trends"
    }
  ];

  const support = [
    {
      href: "#schemes",
      img: "/images/agrismart-schemes.jpg",
      icHtml: '<span class="ag-sup-ic green"><i class="fa-solid fa-building-columns" aria-hidden="true"></i></span>',
      key: "tkSchemes", dkey: "tkSchemesD",
      descId: "",
      title: "Government Schemes",
      desc: "Explore latest govt schemes and benefits"
    },
    {
      href: "#community_forum",
      img: "/images/agrismart-community.jpg",
      icHtml: '<span class="ag-sup-ic green"><i class="fa-solid fa-users" aria-hidden="true"></i></span>',
      key: "spForum", dkey: "spForumD",
      descId: "",
      title: "Community Forum",
      desc: "Ask questions and learn from other farmers"
    },
    {
      href: "#news",
      img: "",
      icHtml: '<span class="ag-sup-ic green"><i class="fa-solid fa-newspaper" aria-hidden="true"></i></span>',
      key: "tkNews", dkey: "tkNewsD",
      descId: "",
      title: "Agriculture News",
      desc: "Latest farming news, updates and announcements"
    }
  ];

  const fullName = (ME && ME.name) ? String(ME.name).trim() : "Farmer";

  return '<div class="ag-home">' +
    '<!-- Dynamic Time-Based Greeting -->' +
    '<div class="ag-greet-row">' +
      '<h1 class="ag-greeting"><span id="homeGreetWord">' + esc(getTimeGreeting(window.__saLang || "en")) + '</span>, <span id="homeFarmerFullName">' + esc(getHomeDisplayName(window.__saLang || "en")) + '</span></h1>' +
      '<p class="ag-greeting-sub"><i class="fa-solid fa-seedling" aria-hidden="true"></i> <span data-sa-i18n="greetSub">Your farm, your decisions — all in one place.</span></p>' +
    '</div>' +

    '<!-- Full-Width Photographic Hero Banner -->' +
    '<section class="ag-hero" aria-label="Smart Agriculture Hero">' +
      '<img src="/images/agrismart-hero.jpg?v=2" alt="Farmer using smart agriculture tablet in green field" class="ag-hero-img">' +
      '<div class="ag-hero-scrim" aria-hidden="true"></div>' +
      '<div class="ag-hero-content">' +
        '<h2 class="ag-hero-title"><span data-sa-i18n="heroHead1">Grow smarter.</span> <span class="ag-accent" data-sa-i18n="heroHead2">Harvest better.</span></h2>' +
        '<div class="ag-hero-btns">' +
          '<a href="#disease" class="ag-btn-light">' +
            '<svg class="ag-shield-ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm4 10h-3v3h-2v-3H8v-2h3V7h2v3h3v2z"/></svg> ' +
            '<span data-sa-i18n="btnDetectDisease">Detect Crop Disease</span> ' +
            '<i class="fa-solid fa-arrow-right ag-arr" aria-hidden="true"></i>' +
          '</a>' +
          '<a href="#cropmatch" class="ag-btn-outline">' +
            '<i class="fa-solid fa-leaf" aria-hidden="true"></i> ' +
            '<span data-sa-i18n="btnCropAdvice">Get Crop Advice</span> ' +
            '<i class="fa-solid fa-arrow-right ag-arr" aria-hidden="true"></i>' +
          '</a>' +
        '</div>' +
      '</div>' +
    '</section>' +

    '<!-- Section 1: Your farming toolkit -->' +
    '<section class="ag-section" aria-labelledby="agToolkitHeading">' +
      '<h2 class="ag-sec-title" id="agToolkitHeading"><i class="fa-solid fa-seedling" aria-hidden="true"></i> <span data-sa-i18n="secToolkit">Your farming toolkit</span></h2>' +
      '<div class="ag-toolkit-grid">' +
        toolkit.map(t =>
          '<a href="' + t.href + '" class="ag-tk-card">' +
            t.media +
            '<div class="ag-tk-body">' +
              '<h3 class="ag-tk-title" data-sa-i18n="' + t.key + '">' + esc(t.title) + '</h3>' +
              '<p class="ag-tk-desc"' + (t.descId ? ' id="' + t.descId + '"' : '') + ' data-sa-i18n="' + t.dkey + '">' + esc(t.desc) + '</p>' +
            '</div>' +
            '<span class="ag-chev-pill" aria-hidden="true"><i class="fa-solid fa-chevron-right"></i></span>' +
          '</a>'
        ).join("") +
      '</div>' +
    '</section>' +

    '<!-- Section 2: Farm updates & support -->' +
    '<section class="ag-section" aria-labelledby="agSupportHeading">' +
      '<h2 class="ag-sec-title" id="agSupportHeading"><i class="fa-solid fa-border-all" aria-hidden="true"></i> <span data-sa-i18n="secSupport">Farm updates &amp; support</span></h2>' +
      '<div class="ag-support-grid">' +
        support.map(s =>
          '<a href="' + s.href + '" class="ag-sup-card">' +
            (s.img ? '<img src="' + s.img + '" alt="" class="ag-sup-bg" loading="lazy" aria-hidden="true"><div class="ag-sup-fade" aria-hidden="true"></div>' : '') +
            '<div class="ag-sup-inner">' +
              s.icHtml +
              '<div class="ag-sup-text">' +
                '<h3 class="ag-sup-title" data-sa-i18n="' + s.key + '">' + esc(s.title) + '</h3>' +
                '<p class="ag-sup-desc"' + (s.descId ? ' id="' + s.descId + '"' : '') + ' data-sa-i18n="' + s.dkey + '">' + esc(s.desc) + '</p>' +
              '</div>' +
            '</div>' +
            '<span class="ag-chev-white" aria-hidden="true"><i class="fa-solid fa-chevron-right"></i></span>' +
          '</a>'
        ).join("") +
      '</div>' +
    '</section>' +
  '</div>';
}

function mandiPage(f) {
  return '<div id="mandiMainView">' +
    '<!-- Header Title Banner -->' +
    '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:18px">' +
      '<div>' +
        '<h1 style="font-size:1.85rem;font-weight:900;color:#0f172a;margin:0;display:flex;align-items:center;gap:10px">' +
          '<i class="fa-solid fa-leaf" style="color:var(--green)"></i> Live Global APMC Market Rates & Intelligence' +
        '</h1>' +
        '<p style="font-size:0.88rem;color:#64748b;margin:4px 0 0 0;max-width:850px;line-height:1.4">' +
          'Verified auction rates for fruits, vegetables, grains, pulses &amp; spices cross-checked in real-time with Agmarknet, MSAMB &amp; global agricultural market exchanges.' +
        '</p>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
        '<div class="mandi-live-badge" id="mandiStatLastSync">' +
          '<span class="pulse-green"></span> LIVE APMC TICKER • Next Sync: <span id="mandiCDSec" class="mandi-cd-sec">60s</span>' +
        '</div>' +
        '<button type="button" id="btnMandiGoogleHeaderSync" class="fd-btn primary sm" onclick="mandiSyncWithGoogleLive()" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;background:#0284c7;border-color:#0284c7" title="Directly connect with Google to fetch real-time market rates and automatically update all prices">' +
          '<i class="fa-brands fa-google"></i> Connect Live with Google' +
        '</button>' +
      '</div>' +
    '</div>' +

    '<!-- Quick Market Intelligence Stats Grid -->' +
    '<div class="mandi-stats-grid">' +
      '<div class="mandi-stat-card">' +
        '<div class="ms-icon green"><i class="fa-solid fa-wheat-awn"></i></div>' +
        '<div>' +
          '<div class="ms-val" id="mandiStatCommodities">18</div>' +
          '<div class="ms-lbl">Verified Commodities</div>' +
        '</div>' +
      '</div>' +
      '<div class="mandi-stat-card">' +
        '<div class="ms-icon blue"><i class="fa-solid fa-building-columns"></i></div>' +
        '<div>' +
          '<div class="ms-val" id="mandiStatMarkets">9</div>' +
          '<div class="ms-lbl">Active APMC Mandis</div>' +
        '</div>' +
      '</div>' +
      '<div class="mandi-stat-card">' +
        '<div class="ms-icon orange"><i class="fa-solid fa-arrow-trend-up"></i></div>' +
        '<div>' +
          '<div class="ms-val" id="mandiStatHighPrice">₹8,450</div>' +
          '<div class="ms-lbl">Top Market Benchmark</div>' +
        '</div>' +
      '</div>' +
      '<div class="mandi-stat-card">' +
        '<div class="ms-icon purple"><i class="fa-solid fa-bolt"></i></div>' +
        '<div>' +
          '<div class="ms-val" style="font-size:1rem;color:#059669"><i class="fa-solid fa-circle-check"></i> Auto-Syncing</div>' +
          '<div class="ms-lbl">Every 60 Seconds</div>' +
        '</div>' +
      '</div>' +
    '</div>' +


    '<!-- APMC Mandi Yard Selector Card -->' +
    '<div class="mandi-workspace-card" style="margin-bottom:20px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">' +
        '<label style="font-size:0.95rem;font-weight:800;color:#1e293b;display:flex;align-items:center;gap:8px">' +
          '<i class="fa-solid fa-building-columns" style="color:var(--green)"></i> Search &amp; Select APMC Mandi Yard / Market Place' +
        '</label>' +
        '<span id="mandiActiveMarketBadge" class="fd-chip grey sm"><i class="fa-solid fa-building-columns"></i> Active APMC Market: All APMC Mandi Yards</span>' +
      '</div>' +
      
      '<div style="display:flex;gap:12px;margin-bottom:14px;flex-wrap:wrap">' +
        '<select id="mandiMarketSelect" class="mandi-select" style="flex:1;min-width:280px">' +
          '<option value="ALL">🏛 All Official APMC Mandi Yards</option>' +
        '</select>' +
        '<button type="button" class="fd-btn ghost sm" onclick="mandiResetMarketFilter()">' +
          '<i class="fa-solid fa-rotate-left"></i> View All Mandis' +
        '</button>' +
      '</div>' +

      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;color:#475569">' +
        '<span style="font-weight:700;color:#1e293b"><i class="fa-solid fa-location-dot" style="color:var(--green)"></i> Select Mandi Yard:</span>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Bagalkot\')"><i class="fa-solid fa-building-columns"></i> Bagalkote APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Belagavi\')"><i class="fa-solid fa-building-columns"></i> Belagavi APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Hubballi\')"><i class="fa-solid fa-building-columns"></i> Hubballi APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Gadag\')"><i class="fa-solid fa-building-columns"></i> Gadag APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Vijayapura\')"><i class="fa-solid fa-building-columns"></i> Vijayapura APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Byadgi\')"><i class="fa-solid fa-building-columns"></i> Byadgi APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Raichur\')"><i class="fa-solid fa-building-columns"></i> Raichur APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Kalaburagi\')"><i class="fa-solid fa-building-columns"></i> Kalaburagi APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Davanagere\')"><i class="fa-solid fa-building-columns"></i> Davanagere APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Kolar\')"><i class="fa-solid fa-building-columns"></i> Kolar APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Bengaluru\')"><i class="fa-solid fa-building-columns"></i> Bengaluru APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Mandya\')"><i class="fa-solid fa-building-columns"></i> Mandya APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Shivamogga\')"><i class="fa-solid fa-building-columns"></i> Shivamogga APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Ballari\')"><i class="fa-solid fa-building-columns"></i> Ballari APMC</button>' +
        '<button type="button" class="fd-chip grey sm" onclick="mandiSelectYard(\'Hassan\')"><i class="fa-solid fa-building-columns"></i> Hassan APMC</button>' +
      '</div>' +
    '</div>' +

    '<!-- Search & Controls Workspace Card -->' +
    '<div class="mandi-workspace-card" style="margin-bottom:20px">' +
      '<!-- Dedicated Full-Width Primary Search Bar (Zero Overlapping) -->' +
      '<div style="margin-bottom:14px;position:relative">' +
        '<div class="mandi-search-bar-wrap" style="width:100%;position:relative">' +
          '<i class="fa-solid fa-magnifying-glass search-ic"></i>' +
          '<input type="text" id="mandiSearchInput" class="mandi-search-input" placeholder="Search any plant, crop, fruit, vegetable, spice in world…" autocomplete="off">' +
          '<button type="button" class="mandi-search-clear-btn" id="mandiSearchClear" style="display:none"><i class="fa-solid fa-xmark"></i></button>' +
          '<div id="mandiSearchDropdown" class="mandi-search-dropdown" style="display:none"></div>' +
        '</div>' +
      '</div>' +

      '<!-- Secondary Filters & Sync Controls Row -->' +
      '<div class="mandi-filter-controls-row" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
        '<select id="mandiLocationSelect" class="mandi-select" style="flex:1;min-width:180px">' +
          '<option value="ALL">📍 All Locations / States</option>' +
          '<option value="Karnataka">📍 Karnataka (All 31 Districts &amp; Mandis)</option>' +
          '<optgroup label="Premier Regional Markets">' +
            '<option value="Byadgi">Byadgi APMC (Haveri - Chilli Capital)</option>' +
            '<option value="Sirsi">Sirsi APMC (Uttara Kannada - Areca Chali Hub)</option>' +
            '<option value="Tiptur">Tiptur APMC (Tumakuru - Copra Capital)</option>' +
            '<option value="Gangavathi">Gangavathi APMC (Koppal - Sona Masuri Bowl)</option>' +
            '<option value="Sindhanur">Sindhanur APMC (Raichur - Sona Masuri Hub)</option>' +
            '<option value="Channagiri">Channagiri APMC (Davanagere - Rashi Areca Hub)</option>' +
          '</optgroup>' +
          '<optgroup label="All 31 Karnataka Districts">' +
            '<option value="Bagalkot">Bagalkote</option>' +
            '<option value="Ballari">Ballari</option>' +
            '<option value="Belagavi">Belagavi</option>' +
            '<option value="Bengaluru Rural">Bengaluru Rural</option>' +
            '<option value="Bengaluru Urban">Bengaluru Urban</option>' +
            '<option value="Bidar">Bidar</option>' +
            '<option value="Chamarajanagar">Chamarajanagar</option>' +
            '<option value="Chikkaballapura">Chikkaballapura</option>' +
            '<option value="Chikkamagaluru">Chikkamagaluru</option>' +
            '<option value="Chitradurga">Chitradurga</option>' +
            '<option value="Dakshina Kannada">Dakshina Kannada</option>' +
            '<option value="Davanagere">Davanagere</option>' +
            '<option value="Dharwad">Dharwad</option>' +
            '<option value="Gadag">Gadag</option>' +
            '<option value="Hassan">Hassan</option>' +
            '<option value="Haveri">Haveri</option>' +
            '<option value="Kalaburagi">Kalaburagi</option>' +
            '<option value="Kodagu">Kodagu</option>' +
            '<option value="Kolar">Kolar</option>' +
            '<option value="Koppal">Koppal</option>' +
            '<option value="Mandya">Mandya</option>' +
            '<option value="Mysuru">Mysuru</option>' +
            '<option value="Raichur">Raichur</option>' +
            '<option value="Ramanagara">Ramanagara</option>' +
            '<option value="Shivamogga">Shivamogga</option>' +
            '<option value="Tumakuru">Tumakuru</option>' +
            '<option value="Udupi">Udupi</option>' +
            '<option value="Uttara Kannada">Uttara Kannada</option>' +
            '<option value="Vijayanagara">Vijayanagara</option>' +
            '<option value="Vijayapura">Vijayapura</option>' +
            '<option value="Yadgir">Yadgir</option>' +
          '</optgroup>' +
          '<optgroup label="Other National Agricultural Markets">' +
            '<option value="Gujarat">Gujarat</option>' +
            '<option value="Maharashtra">Maharashtra</option>' +
            '<option value="Haryana">Haryana</option>' +
            '<option value="Delhi">Delhi</option>' +
          '</optgroup>' +
        '</select>' +

        '<input type="date" id="mandiDateSelect" class="mandi-select" value="' + (new Date().toISOString().split('T')[0]) + '" style="flex:1;min-width:140px;font-family:inherit" title="Select APMC Auction Date">' +

        '<select id="mandiExchangeSelect" class="mandi-select" style="flex:1;min-width:180px">' +
          '<option value="ALL">🏛 All Official APMC Feeds</option>' +
          '<option value="Agmarknet">Official Agmarknet (GoI)</option>' +
          '<option value="KSAMB">KSAMB Official Yard Feed</option>' +
        '</select>' +

        '<button type="button" class="fd-btn primary sm" id="mandiRefreshBtn" onclick="mandiFetchRates(true)" style="white-space:nowrap">' +
          '<i class="fa-solid fa-arrows-rotate" id="mandiRefreshIcon"></i> Refresh Rates' +
        '</button>' +
      '</div>' +

      '<div class="mandi-chip-bar" id="mandiCategoryChips">' +
        '<span style="font-size:0.82rem;font-weight:700;color:#c62828;margin-right:6px"><i class="fa-solid fa-fire"></i> Verified Commodities:</span>' +
        '<button type="button" class="mandi-chip-btn active" data-cat="ALL"><i class="fa-solid fa-border-all"></i> All Commodities</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Arecanut / Supari"><i class="fa-solid fa-circle" style="color:#b45309;font-size:0.6rem"></i> Arecanut (Chali &amp; Rashi)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Byadgi Chilli"><i class="fa-solid fa-circle" style="color:#dc2626;font-size:0.6rem"></i> Byadgi Chilli (Kaddi/Dabbi)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Rice / Paddy"><i class="fa-solid fa-circle" style="color:#16a34a;font-size:0.6rem"></i> Sona Masuri (Paddy/Rice)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Copra"><i class="fa-solid fa-circle" style="color:#78350f;font-size:0.6rem"></i> Tiptur Ball Copra</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Cotton (Kapas)"><i class="fa-solid fa-circle" style="color:#0284c7;font-size:0.6rem"></i> Cotton (Kapas)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Toor Dal"><i class="fa-solid fa-circle" style="color:#0369a1;font-size:0.6rem"></i> Toor Dal (Kalaburagi)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Bengal Gram"><i class="fa-solid fa-circle" style="color:#d97706;font-size:0.6rem"></i> Bengal Gram (Annigeri)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Red Onion"><i class="fa-solid fa-circle" style="color:#9333ea;font-size:0.6rem"></i> Red Onion (Bellary)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Tomato"><i class="fa-solid fa-circle" style="color:#ef4444;font-size:0.6rem"></i> Tomato (Kolar)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Alphonso Mango"><i class="fa-solid fa-circle" style="color:#f59e0b;font-size:0.6rem"></i> Alphonso Mango</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Sugarcane"><i class="fa-solid fa-circle" style="color:#15803d;font-size:0.6rem"></i> Sugarcane (Mandya/Belagavi)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Maize"><i class="fa-solid fa-circle" style="color:#ca8a04;font-size:0.6rem"></i> Maize (Davanagere)</button>' +
        '<button type="button" class="mandi-chip-btn" data-plant="Jowar"><i class="fa-solid fa-circle" style="color:#64748b;font-size:0.6rem"></i> Jowar (Vijayapura)</button>' +
      '</div>' +
    '</div>' +



    '<!-- Integrated Live Crop Market Prices (Moved from AgriStore) -->' +
    '<section class="mp-live-section" id="apmcLiveSection" aria-labelledby="apmcLiveHeading" style="margin-bottom:18px">' +
      '<div class="mp-live-head">' +
        '<div>' +
          '<h2 id="apmcLiveHeading"><i class="fa-solid fa-chart-line"></i> <span data-apmc-en="Live Crop Market Prices (Daily Mandi Rates)" data-apmc-kn="ಲೈವ್ ಬೆಳೆ ಮಾರುಕಟ್ಟೆ ದರಗಳು (ದೈನಂದಿನ ಮಂಡಿ ದರ)">Live Crop Market Prices (Daily Mandi Rates)</span></h2>' +
          '<p data-apmc-en="Crop-wise, market-wise and daily Min, Max &amp; Modal rates in ₹/Quintal from APMC / AGMARKNET. Click any card for multi-period trends &amp; charts." data-apmc-kn="ಬೆಳೆವಾರು, ಮಾರುಕಟ್ಟೆವಾರು ಮತ್ತು ದೈನಂದಿನ ಕನಿಷ್ಠ, ಗರಿಷ್ಠ ಮತ್ತು ಮಾದರಿ ದರಗಳು (₹/ಕ್ವಿಂಟಲ್). ವಿವರವಾದ ಪ್ರವೃತ್ತಿ ಮತ್ತು ಚಾರ್ಟ್‌ಗಳಿಗಾಗಿ ಯಾವುದೇ ಕಾರ್ಡ್ ಕ್ಲಿಕ್ ಮಾಡಿ.">Crop-wise, market-wise and daily Min, Max &amp; Modal rates in ₹/Quintal from APMC / AGMARKNET. Click any card for multi-period trends &amp; charts.</p>' +
        '</div>' +
        '<div class="mp-live-controls-top">' +
          '<span id="apmcMktStatusBadge" class="mp-live-pill verified"><i class="fa-solid fa-shield-halved"></i> Verified APMC</span>' +
          '<span id="apmcMktLastUpdated" class="mp-live-ts"><i class="fa-regular fa-clock"></i> —</span>' +
          '<button type="button" id="apmcMktRefreshBtn" class="mp-mkt-refresh-btn" onclick="window.apmcRefreshLivePrices()"><i class="fa-solid fa-rotate"></i> Refresh Prices</button>' +
        '</div>' +
      '</div>' +
      '<div class="mp-mkt-filterbar">' +
        '<label><i class="fa-solid fa-location-dot"></i> <span data-apmc-en="District" data-apmc-kn="ಜಿಲ್ಲೆ">District</span>' +
          '<select id="apmcMktDistrict" class="ag-input" onchange="window.apmcMarketFilterChanged()"><option value="ALL">All Districts</option></select>' +
        '</label>' +
        '<label><i class="fa-solid fa-building-columns"></i> <span data-apmc-en="APMC Market" data-apmc-kn="APMC ಮಾರುಕಟ್ಟೆ">APMC Market</span>' +
          '<select id="apmcMktYard" class="ag-input" onchange="window.apmcMarketFilterChanged()"><option value="ALL">All APMC Markets</option></select>' +
        '</label>' +
        '<label><i class="fa-solid fa-wheat-awn"></i> <span data-apmc-en="Crop" data-apmc-kn="ಬೆಳೆ">Crop</span>' +
          '<select id="apmcMktCrop" class="ag-input" onchange="window.apmcMarketFilterChanged()"><option value="ALL">All 16 Crops</option></select>' +
        '</label>' +
      '</div>' +
      '<div id="apmcMktNotice"></div>' +
      '<div id="apmcMktCards" class="mp-mkt-grid">' +
        '<div class="mp-empty-box"><i class="fa-solid fa-spinner fa-spin"></i> Loading live crop market prices…</div>' +
      '</div>' +
    '</section>' +

    '<!-- Integrated Crop Price Comparison & Daily Trend Table -->' +
    '<section class="mp-cmp-section" id="apmcCmpSection" aria-labelledby="apmcCmpHeading" style="margin-bottom:18px">' +
      '<div class="mp-cmp-head">' +
        '<div>' +
          '<h2 id="apmcCmpHeading"><i class="fa-solid fa-scale-balanced"></i> <span data-apmc-en="Today\'s Crop Price Comparison &amp; Trends" data-apmc-kn="ಇಂದಿನ ಬೆಳೆ ದರ ಹೋಲಿಕೆ ಮತ್ತು ಪ್ರವೃತ್ತಿ">Today\'s Crop Price Comparison &amp; Trends</span></h2>' +
          '<p data-apmc-en="Compare APMC selling rates across nearby markets to find the highest paying yard before selling your produce." data-apmc-kn="ನಿಮ್ಮ ಬೆಳೆ ಮಾರುವ ಮೊದಲು ಹತ್ತಿರದ APMC ಮಾರುಕಟ್ಟೆಗಳಲ್ಲಿ ಅತ್ಯುತ್ತಮ ದರ ಹೋಲಿಕೆ ಮಾಡಿ.">Compare APMC selling rates across nearby markets to find the highest paying yard before selling your produce.</p>' +
        '</div>' +
        '<div class="mp-cmp-tools">' +
          '<select id="apmcCmpCropSelect" class="ag-input" onchange="window.apmcCompareCropChanged()"></select>' +
          '<span id="apmcCmpBestBadge" class="mp-best-banner"></span>' +
        '</div>' +
      '</div>' +
      '<div class="mp-cmp-wrap">' +
        '<table class="mp-cmp-table">' +
          '<thead><tr>' +
            '<th data-apmc-en="APMC Market" data-apmc-kn="APMC ಮಾರುಕಟ್ಟೆ">APMC Market</th>' +
            '<th data-apmc-en="District, State" data-apmc-kn="ಜಿಲ್ಲೆ, ರಾಜ್ಯ">District, State</th>' +
            '<th data-apmc-en="Min (₹/q)" data-apmc-kn="ಕನಿಷ್ಠ (₹/q)">Min (₹/q)</th>' +
            '<th data-apmc-en="Max (₹/q)" data-apmc-kn="ಗರಿಷ್ಠ (₹/q)">Max (₹/q)</th>' +
            '<th data-apmc-en="Modal (₹/q)" data-apmc-kn="ಮಾದರಿ (₹/q)">Modal (₹/q)</th>' +
            '<th data-apmc-en="Daily Trend" data-apmc-kn="ದೈನಂದಿನ ಬದಲಾವಣೆ">Daily Trend</th>' +
          '</tr></thead>' +
          '<tbody id="apmcCmpTableBody"><tr><td colspan="6" style="text-align:center;color:#556c5c;padding:18px;">Loading comparison…</td></tr></tbody>' +
        '</table>' +
      '</div>' +
    '</section>' +

    '<!-- Main APMC Mandi Rates Table Panel -->' +
    '<div class="fd-panel">' +
      '<div class="fd-panel-h">' +
        '<div class="ic" style="background:#fff3e0;color:#e65100"><i class="fa-solid fa-chart-line"></i></div>' +
        '<div>' +
          '<h3>Live APMC Mandi Rate Directory</h3>' +
          '<small style="color:var(--t2)">Verified real market prices published by Agriculture Officers &amp; APMC Yards.</small>' +
        '</div>' +
      '</div>' +
      '<div class="fd-tablewrap" id="mandiTableWrap">' +
        skeleton(4, "line") +
      '</div>' +
    '</div>' +
  '</div>' +

  '<!-- Dedicated Commodity Market Detail Page Container -->' +
  '<div id="mandiDetailView" style="display:none"></div>';
}

/* ---------- render all pages ---------- */
function buildPages() {
  let html = '<section class="fd-page active" id="page-home">' + homePage() + '</section>';
  FEATURES.filter(f => f.id !== "home").forEach(f => {
    const body = f.type === "info" ? infoPage(f)
      : f.type === "disease" ? diseasePage(f)
      : f.type === "mandi" ? mandiPage(f)
      : f.type === "schemes" ? (typeof schemesPage === "function" ? schemesPage(f) : infoPage(f))
      : f.type === "weather" ? (typeof weatherPage === "function" ? weatherPage(f) : infoPage(f))
      : f.type === "advisory" ? (typeof personalAdvisoryPage === "function" ? personalAdvisoryPage(f) : infoPage(f))
      : f.type === "marketplace" ? (typeof window.marketplacePage === "function" ? window.marketplacePage(f) : '<div id="page-marketplace-host" style="text-align:center;padding:48px;"><i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#2e7d32;"></i><p style="margin-top:12px;color:#556c5c;">Loading Agri Store…</p></div>')
      : f.type === "cropmatch" ? (typeof window.cropMatchPage === "function" ? window.cropMatchPage(f) : '<div id="page-cropmatch-host" style="text-align:center;padding:48px;"><i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#6a1b9a;"></i><p style="margin-top:12px;color:#556c5c;">Loading Crop Advisor Engine…</p></div>')
      : f.type === "fertilizer" ? (typeof window.fertilizerGuidePage === "function" ? window.fertilizerGuidePage(f) : modulePage(f))
      : f.type === "news" ? (typeof window.agricultureNewsPage === "function" ? window.agricultureNewsPage(f) : infoPage(f))
      : f.type === "community_forum" ? (typeof window.unifiedCommunityForumPage === "function" ? window.unifiedCommunityForumPage(f) : (typeof window.communityFarmerPage === "function" ? window.communityFarmerPage(f) : modulePage(f)))
      : f.type === "forum" ? (typeof window.unifiedCommunityForumPage === "function" ? window.unifiedCommunityForumPage(f) : (typeof window.communityForumPage === "function" ? window.communityForumPage(f) : modulePage(f)))
      : f.type === "community_farmer" ? (typeof window.unifiedCommunityForumPage === "function" ? window.unifiedCommunityForumPage(f) : (typeof window.communityFarmerPage === "function" ? window.communityFarmerPage(f) : modulePage(f)))
      : modulePage(f);
    html += '<section class="fd-page" id="page-' + f.id + '">' + body + "</section>";
  });
  html += '<section class="fd-page" id="page-community_farmer" style="display:none"></section>';
  html += '<section class="fd-page" id="page-forum" style="display:none"></section>';
  html += '<section class="fd-page" id="page-trade">' + (typeof window.mandiRenderTradePageHtml === "function" ? window.mandiRenderTradePageHtml() : '<div id="mandiTradeHost"><div class="fd-skel stat"></div><div class="fd-skel card"></div></div>') + '</section>';
  document.getElementById("pages").innerHTML = html;

  const now = new Date();
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dateFormatted = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
  const hr = now.getHours();
  const greet = hr < 12 ? "Good morning" : (hr < 17 ? "Good afternoon" : "Good evening");
  const greetKn = hr < 12 ? "ಶುಭೋದಯ" : (hr < 17 ? "ಶುಭ ಮಧ್ಯಾಹ್ನ" : "ಶುಭ ಸಂಜೆ");
  const rawLoc = cleanLocationText(ME && ME.location);
  const firstName = (ME && ME.name) ? ME.name.split(" ")[0] : "Farmer";

  const elHeadName = document.getElementById("headName");
  if (elHeadName) elHeadName.textContent = ME.name;
  const elGreetWord = document.getElementById("greetWord");
  if (elGreetWord) elGreetWord.textContent = window.__saLang === "kn" ? greetKn : greet;
  const elGreetKn = document.getElementById("greetKannada");
  if (elGreetKn) elGreetKn.textContent = window.__saLang === "kn"
    ? "ಸ್ಮಾರ್ಟ್ ಅಗ್ರಿ ಅಡ್ವೈಸರಿ — ಗೋಕಾಕ, ಕರ್ನಾಟಕ"
    : "Smart Agri Advisory — Gokak, Karnataka";
  const elHeadFarmerName = document.getElementById("headFarmerName");
  if (elHeadFarmerName) elHeadFarmerName.textContent = firstName;
  const elHeadLocation = document.getElementById("headLocation");
  if (elHeadLocation) elHeadLocation.textContent = rawLoc;
  const elHeadDateText = document.getElementById("headDateText");
  if (elHeadDateText) elHeadDateText.textContent = dateFormatted;
  const elHeadAccName = document.getElementById("headAccName");
  if (elHeadAccName) elHeadAccName.textContent = firstName;
  const elMenuName = document.getElementById("menuFarmerName");
  if (elMenuName) elMenuName.textContent = ME.name;
  const elMenuPhone = document.getElementById("menuFarmerPhone");
  if (elMenuPhone) elMenuPhone.textContent = ME.phone ? `+91 ${ME.phone}` : "Verified Farmer";

  const elSideName = document.getElementById("sideName");
  if (elSideName) elSideName.textContent = ME.name;
  const elSideAv = document.getElementById("sideAv");
  if (elSideAv) elSideAv.textContent = initials(ME.name);
  const elAccAv = document.getElementById("headAccAv");
  if (elAccAv) elAccAv.textContent = initials(ME.name);
  updateHomeGreeting();
  const elHeadDate = document.getElementById("headDate");
  if (elHeadDate) elHeadDate.textContent = dateFormatted;
}

window.toggleFarmerAccountMenu = function(e) {
  if (e) e.stopPropagation();
  const m = document.getElementById("fdAccMenu");
  if (m) m.style.display = m.style.display === "block" ? "none" : "block";
};

/* ---------- data loading (real API data only) ---------- */
function showError(msg) {
  document.getElementById("fdError").innerHTML =
    '<div class="fd-error"><i class="fa-solid fa-triangle-exclamation"></i><div>' + esc(msg) +
    '</div><button class="retry" onclick="refreshAll()">Retry</button></div>';
}
function clearError() { document.getElementById("fdError").innerHTML = ""; }

async function loadData() {
  const sum = await api("/api/farmer/summary");
  const ann = await api("/api/farmer/announcements");

  if (ann.status === 401) { window.location.replace("farmer-login"); return; }
  if (!ann.ok) { showError("Could not load the latest information. Please check your connection and retry."); }
  else clearError();

  CATS = (sum.ok && sum.data.categories) ? sum.data.categories : [];
  ALL = (ann.ok && ann.data.announcements) ? ann.data.announcements : [];

  renderStats(sum.ok ? sum.data.total : ALL.length);
  renderQuickInfoCounts(sum.ok ? sum.data.total : ALL.length);
  renderFeed();
  renderChart();
  renderFeatureLists();
  const dot = document.getElementById("bellDot");
  if (dot) {
    if (ALL.length > 0) {
      dot.textContent = ALL.length > 9 ? "9+" : ALL.length;
      dot.style.display = "flex";
    } else {
      dot.style.display = "none";
    }
  }

  await loadHomeOverview();
}

function renderStats(total) {
  const host = document.getElementById("statCards");
  if (!host) return;
  const latest = ALL.length ? fmt(ALL[0].updated_at) : "—";
  host.innerHTML =
    '<div class="fd-stat"><div class="si" style="background:#e8f5e9;color:#2e7d32"><i class="fa-solid fa-bullhorn"></i></div>' +
      '<div><div class="sv">' + total + '</div><div class="sl">Information Items</div></div></div>' +
    '<div class="fd-stat"><div class="si" style="background:#e3f2fd;color:#1565c0"><i class="fa-solid fa-folder-open"></i></div>' +
      '<div><div class="sv">' + CATS.length + '</div><div class="sl">Categories</div></div></div>' +
    '<div class="fd-stat"><div class="si" style="background:#ede7f6;color:#6a1b9a"><i class="fa-solid fa-layer-group"></i></div>' +
      '<div><div class="sv">' + (FEATURES.length - 1) + '</div><div class="sl">Farmer Services</div></div></div>' +
    '<div class="fd-stat"><div class="si" style="background:#fff3e0;color:#e65100"><i class="fa-regular fa-clock"></i></div>' +
      '<div><div class="sv" style="font-size:.95rem">' + esc(latest) + '</div><div class="sl">Last Update</div></div></div>';
}

/* ---------- Farmer Homepage Dashboard Data & Calendar Controls ---------- */
function formatTaskDate(dStr) {
  if (!dStr) return "";
  try {
    const parts = dStr.split("-");
    if (parts.length === 3) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const target = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      target.setHours(0, 0, 0, 0);
      const diffMs = target.getTime() - today.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return "Today";
      if (diffDays === 1) return "Tomorrow";
      if (diffDays === -1) return "Yesterday";
      return target.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    }
    return dStr;
  } catch (e) {
    return dStr;
  }
}

function renderHomeTasks(tasks) {
  const container = document.getElementById("homeTaskList");
  if (!container) return;
  if (!tasks || tasks.length === 0) {
    container.innerHTML = '<div class="farm-empty-box">' +
      '<i class="fa-solid fa-clipboard-check"></i>' +
      '<p><strong>No scheduled activities yet.</strong><br>Stay organized by scheduling your irrigation, fertilizer applications, and crop protection.</p>' +
      '<button type="button" class="fd-btn primary sm" onclick="farmOpenAddTaskModal()" style="margin-top:14px">' +
        '<i class="fa-solid fa-plus"></i> Add Your First Task' +
      '</button>' +
    '</div>';
    return;
  }

  const typeIcons = {
    irrigation: { icon: "fa-droplet", cls: "irrigation" },
    fertilizer: { icon: "fa-flask", cls: "fertilizer" },
    pest_monitoring: { icon: "fa-shield-halved", cls: "pest_scouting" },
    sowing: { icon: "fa-seedling", cls: "sowing" },
    harvesting: { icon: "fa-wheat-awn", cls: "harvesting" },
    cultural: { icon: "fa-tractor", cls: "general" },
    general: { icon: "fa-list-check", cls: "general" }
  };

  container.innerHTML = tasks.map(t => {
    const isCompleted = t.status === "completed";
    const typeMeta = typeIcons[t.type] || typeIcons.general;
    const dateFormatted = t.due_date ? formatTaskDate(t.due_date) : "No date";

    return '<div class="farm-task-row ' + (isCompleted ? "completed" : "") + '" id="farmTaskRow-' + t.id + '">' +
      '<input type="checkbox" class="farm-task-checkbox" ' + (isCompleted ? "checked" : "") + ' ' +
        'title="Toggle completion" onchange="farmToggleTask(' + t.id + ')">' +
      '<div class="farm-task-type-badge ' + typeMeta.cls + '" title="' + esc(t.type) + '">' +
        '<i class="fa-solid ' + typeMeta.icon + '"></i>' +
      '</div>' +
      '<div class="farm-task-text">' +
        '<h4>' + esc(t.title) + '</h4>' +
        (t.description ? '<p>' + esc(t.description) + '</p>' : '') +
      '</div>' +
      '<div class="farm-task-due">' +
        '<i class="fa-regular fa-calendar"></i> ' + esc(dateFormatted) +
      '</div>' +
      '<span class="farm-task-pill ' + (isCompleted ? "completed" : "pending") + '">' +
        (isCompleted ? '<i class="fa-solid fa-check"></i> Completed' : '<i class="fa-regular fa-clock"></i> Pending') +
      '</span>' +
      '<button type="button" class="farm-task-del" title="Delete Task" onclick="farmDeleteTask(' + t.id + ')">' +
        '<i class="fa-solid fa-trash-can"></i>' +
      '</button>' +
    '</div>';
  }).join("");
}

function renderHomeUpdates(updates) {
  const container = document.getElementById("homeRecentUpdatesList");
  if (!container) return;
  if (!updates || updates.length === 0) {
    container.innerHTML = '<div class="farm-empty-box">' +
      '<i class="fa-regular fa-newspaper"></i>' +
      '<p>No agricultural bulletins published yet today.</p>' +
    '</div>';
    return;
  }
  container.innerHTML = updates.map(u => {
    return '<div class="farm-update-card">' +
      '<div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">' +
          '<span class="fd-chip green sm">' + esc(u.category || "Official Notice") + '</span>' +
          '<span style="font-size:0.72rem;color:#64748b"><i class="fa-regular fa-clock"></i> ' + esc(fmt(u.updated_at)) + '</span>' +
        '</div>' +
        '<h4>' + esc(u.title) + '</h4>' +
        '<p>' + esc(u.summary || "") + '</p>' +
      '</div>' +
      '<div class="farm-update-meta">' +
        '<span><i class="fa-solid fa-building-columns"></i> ' + esc(u.authority || "Govt of Karnataka") + '</span>' +
        '<a href="#news" style="color:#0284c7;font-weight:700;text-decoration:none">Read bulletin &rarr;</a>' +
      '</div>' +
    '</div>';
  }).join("");
}

function renderQuickInfoCounts(total) {
  const schEl = document.getElementById("homeQuickSchemes");
  if (schEl) {
    const schCat = CATS.find(c => /scheme|subsid/i.test(c.category || ""));
    const schCount = schCat ? schCat.c : 0;
    schEl.textContent = schCount > 0
      ? (window.__saLang === "kn" ? `${schCount} ಯೋಜನೆಗಳು` : `${schCount} available`)
      : (window.__saLang === "kn" ? "ಯೋಜನೆಗಳನ್ನು ನೋಡಿ" : "View schemes");
  }
  const newsEl = document.getElementById("homeQuickNews");
  if (newsEl) {
    const nCount = Number(total || ALL.length || 0);
    newsEl.textContent = nCount > 0
      ? (window.__saLang === "kn" ? `${nCount} ಅಪ್‌ಡೇಟ್‌ಗಳು` : `${nCount} updates`)
      : (window.__saLang === "kn" ? "ಇತ್ತೀಚಿನ ಸುದ್ದಿ" : "Latest updates");
  }
}

async function loadHomeOverview() {
  const weatherDescEl = document.getElementById("homeWeatherDesc");
  try {
    const res = await api("/api/farmer/home-overview");
    if (!res.ok || !res.data) return;
    const d = res.data;

    // Show live weather on the Weather card if returned by backend
    const w = d.today_overview && d.today_overview.weather;
    if (weatherDescEl && w && w.temperature !== undefined && w.temperature !== null && String(w.temperature).trim() !== "") {
      const tempStr = typeof w.temperature === "number"
        ? `${Math.round(w.temperature)}°C`
        : (String(w.temperature).includes("°") ? String(w.temperature).trim() : `${Math.round(parseFloat(w.temperature))}°C`);
      const cond = (w.condition || "").trim();
      const loc = w.location ? cleanLocationText(w.location) : "";
      if (!tempStr.includes("NaN")) {
        weatherDescEl.textContent = cond ? `${tempStr} · ${cond}${loc ? " (" + loc.split(",")[0] + ")" : ""}` : tempStr;
      }
    }
  } catch (err) {
    console.warn("loadHomeOverview failed:", err);
  }
}

window.farmToggleTask = async function(taskId) {
  try {
    const res = await api("/api/farmer/tasks/" + taskId + "/toggle", { method: "POST" });
    if (res.ok) {
      await loadHomeOverview();
    } else {
      alert(res.data && res.data.error ? res.data.error : "Could not update task status.");
    }
  } catch (e) {
    console.error("farmToggleTask error:", e);
  }
};

window.farmDeleteTask = async function(taskId) {
  if (!confirm("Are you sure you want to remove this task from your Farming Calendar?")) return;
  try {
    const res = await api("/api/farmer/tasks/" + taskId, { method: "DELETE" });
    if (res.ok) {
      await loadHomeOverview();
    } else {
      alert(res.data && res.data.error ? res.data.error : "Could not delete task.");
    }
  } catch (e) {
    console.error("farmDeleteTask error:", e);
  }
};

window.farmOpenAddTaskModal = function() {
  const modal = document.getElementById("modalAddTask");
  if (!modal) return;
  const dateInput = document.getElementById("newTaskDueDate");
  if (dateInput && !dateInput.value) {
    const today = new Date().toISOString().split("T")[0];
    dateInput.value = today;
  }
  const titleInput = document.getElementById("newTaskTitle");
  if (titleInput) titleInput.value = "";
  const descInput = document.getElementById("newTaskDesc");
  if (descInput) descInput.value = "";
  modal.style.display = "flex";
  if (titleInput) titleInput.focus();
};

window.farmCloseAddTaskModal = function() {
  const modal = document.getElementById("modalAddTask");
  if (modal) modal.style.display = "none";
};

window.farmSubmitNewTask = async function(e) {
  if (e) e.preventDefault();
  const title = (document.getElementById("newTaskTitle").value || "").trim();
  const type = document.getElementById("newTaskType").value || "general";
  const dueDate = document.getElementById("newTaskDueDate").value || "";
  const desc = (document.getElementById("newTaskDesc").value || "").trim();

  if (!title) {
    alert("Please enter a task title.");
    return;
  }
  const btn = document.getElementById("newTaskSubmitBtn");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  }

  try {
    const res = await api("/api/farmer/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: title,
        activity_type: type,
        due_date: dueDate,
        description: desc
      })
    });
    if (res.ok) {
      farmCloseAddTaskModal();
      await loadHomeOverview();
    } else {
      alert(res.data && res.data.error ? res.data.error : "Failed to add task.");
    }
  } catch (err) {
    console.error("Error submitting task:", err);
    alert("Network error. Please try again.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Add to Calendar';
    }
  }
};

window.farmScrollToSection = function(sectionId) {
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

function renderFeed() {
  const el = document.getElementById("homeFeed");
  if (!el) return;
  el.innerHTML = ALL.length === 0
    ? emptyState("No farmer information published yet",
        "Announcements and advisories published by the Admin or Agriculture Officers will appear here automatically.", "fa-envelope-open")
    : ALL.slice(0, 4).map(infoCard).join("");
}

function renderChart() {
  const el = document.getElementById("homeChart");
  if (!el) return;
  if (CATS.length === 0) {
    el.innerHTML = emptyState("No data yet", "Category-wise updates will be charted here once information is published.", "fa-chart-simple");
    return;
  }
  const max = Math.max.apply(null, CATS.map(c => c.c));
  const palette = ["#2e7d32", "#1565c0", "#e65100", "#6a1b9a", "#00838f", "#c62828", "#558b2f", "#37474f"];
  el.innerHTML = '<div class="fd-chart">' + CATS.map((c, i) =>
    '<div class="fd-bar-row"><span class="bl" title="' + esc(c.category) + '">' + esc(c.category) + '</span>' +
    '<span class="fd-bar-track"><span class="fd-bar-fill" style="width:' + Math.round((c.c / max) * 100) +
    '%;background:' + palette[i % palette.length] + '"></span></span>' +
    '<span class="bv">' + c.c + '</span></div>').join("") + '</div>';
}

function renderFeatureLists() {
  FEATURES.filter(f => f.type === "info").forEach(f => {
    const el = document.getElementById("list-" + f.id);
    if (!el) return;
    const items = ALL.filter(a => a.category === f.cat);
    el.innerHTML = items.length === 0
      ? emptyState("No " + f.name + " information published yet",
          "As soon as the Admin / Officers publish " + f.name + " updates, they will appear here immediately.", f.icon)
      : items.map(infoCard).join("");
  });
}

async function refreshAll() { clearError(); await loadData(); }
window.refreshAll = refreshAll;

window.refreshActiveFarmerPage = async function(silent = false) {
  try {
    const hash = (location.hash || "#home").replace("#", "").split("?")[0];
    const page = hash || "home";

    // 1. Always refresh global announcements, notification counter & home cards
    await loadData();

    // 2. Refresh the active section dynamically with zero delay
    if (page === "marketplace") {
      if (typeof window.loadMarketplace === "function") {
        window.loadMarketplace();
      }
    } else if (page === "schemes") {
      if (typeof window.schemesFetchData === "function") {
        const cat = (window.SCHEMES_STATE && window.SCHEMES_STATE.selectedCategory) || "ALL";
        window.schemesFetchData("", cat);
      }
    } else if (page === "mandi") {
      if (typeof window.mandiFetchRates === "function") {
        window.mandiFetchRates(true);
      }
    } else if (page === "news") {
      if (typeof window.loadNews === "function") {
        window.loadNews();
      }
    } else if (page === "advisory") {
      if (typeof window.personalAdvisoryFetchHistory === "function") {
        window.personalAdvisoryFetchHistory();
      } else if (typeof window.__paLoad === "function") {
        window.__paLoad();
      }
    } else if (page === "community_forum" || page === "forum") {
      if (typeof window.loadForum === "function") {
        window.loadForum();
      }
    }
  } catch (err) {
    console.warn("refreshActiveFarmerPage error:", err);
  }
};
/* ---------- notification dropdown (real data) ---------- */
function notificationPanel() {
  let panel = document.getElementById("notifPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "notifPanel";
    panel.style.cssText = "position:fixed;top:70px;right:24px;width:330px;max-height:380px;overflow:auto;z-index:120;" +
      "background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 16px 40px rgba(16,42,26,.18);display:none;";
    document.body.appendChild(panel);
  }
  const items = ALL.slice(0, 5).map(a =>
    '<div style="padding:13px 16px;border-bottom:1px solid #f1f6f0">' +
    '<div style="font-size:.85rem;font-weight:700;color:var(--t1)">' + esc(a.title) + '</div>' +
    '<div style="font-size:.72rem;color:var(--t2);margin-top:4px"><i class="fa-solid fa-tag"></i> ' + esc(a.category) +
    ' &nbsp;·&nbsp; ' + esc(fmt(a.updated_at)) + '</div></div>').join("");
  panel.innerHTML = '<div style="padding:14px 16px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:9px">' +
    '<i class="fa-solid fa-bell" style="color:var(--green)"></i><strong style="font-size:.88rem">Notifications</strong>' +
    '<span class="fd-chip" style="margin-left:auto">' + ALL.length + ' items</span></div>' +
    (ALL.length ? items : '<div style="padding:26px;text-align:center;color:var(--t2);font-size:.82rem">No new notifications.</div>');
  return panel;
}

/* ---------- navigation (hash router + mobile drawer) ---------- */
function closeDrawer() {
  document.getElementById("fdSidebar").classList.remove("open");
  document.getElementById("fdOverlay").classList.remove("show");
}
function route() {
  const hash = location.hash || "#home";
  const rawId = hash.replace("#", "");
  let id = rawId.split("?")[0];
  let subtab = null;
  if (id === "community_farmer") {
    id = "community_forum";
    subtab = "advisory";
  } else if (id === "forum") {
    id = "community_forum";
    subtab = "forum";
  }
  const valid = FEATURES.map(f => f.id).concat(["trade", "community_forum"]);
  const page = valid.includes(id) ? id : "home";
  document.querySelectorAll(".fd-page").forEach(s => s.classList.toggle("active", s.id === "page-" + page));
  const navTarget = (page === "trade") ? "mandi" : page;
  document.querySelectorAll(".fd-item").forEach(a => a.classList.toggle("active", a.dataset.page === navTarget));
  document.querySelectorAll("#fdBottomNav .sa-bnav-item").forEach(a => a.classList.toggle("active", a.dataset.bnav === navTarget));
  document.body.classList.toggle("sa-on-home", page === "home");
  const crumbEl = document.getElementById("agCrumbCurrent");
  if (crumbEl) {
    if (page === "home") {
      crumbEl.textContent = (SA_DICT[window.__saLang] && SA_DICT[window.__saLang].crumbDashboard) || "Farmer Dashboard";
    } else {
      const fObj = FEATURES.find(f => f.id === navTarget);
      crumbEl.textContent = fObj ? fObj.name : page;
    }
  }
  closeDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
  maybeInitDisease(page);
  maybeInitMandi(page);
  if (page === "trade" && typeof window.mandiInitTradePage === "function") {
    window.mandiInitTradePage(rawId);
  }
  if (typeof maybeInitSchemes === "function") maybeInitSchemes(page);
  if (typeof maybeInitWeather === "function") maybeInitWeather(page);
  if (typeof maybeInitPersonalAdvisory === "function") maybeInitPersonalAdvisory(page);
  if (typeof window.maybeInitMarketplace === "function") window.maybeInitMarketplace(page);
  if (typeof window.maybeInitCropMatch === "function") window.maybeInitCropMatch(page);
  if (typeof window.maybeInitFertilizerGuide === "function") window.maybeInitFertilizerGuide(page);
  if (typeof window.maybeInitAgricultureNews === "function") window.maybeInitAgricultureNews(page);
  if (page === "community_forum") {
    if (typeof window.maybeInitUnifiedCommunityForum === "function") {
      window.maybeInitUnifiedCommunityForum(subtab || "advisory");
    } else {
      if (typeof window.maybeInitCommunityFarmer === "function") window.maybeInitCommunityFarmer("community_farmer");
      if (typeof window.maybeInitCommunityForum === "function") window.maybeInitCommunityForum("forum");
    }
  } else {
    if (typeof window.maybeInitCommunityForum === "function") window.maybeInitCommunityForum(page);
    if (typeof window.maybeInitCommunityFarmer === "function") window.maybeInitCommunityFarmer(page);
  }
}

/* ---------- logout ---------- */
async function logout() {
  try { await api("/api/logout", { method: "POST" }); } catch (e) {}
  clearSession();
  window.location.replace("farmer-login");
}
window.logout = logout;

/* ---------- Disease Detector deep-link: lazily init when opened ---------- */
let _dzWired = false;
function maybeInitDisease(page) {
  if (page !== "disease" || _dzWired) return;
  _dzWired = true;
  if (typeof window.dzInitPage === "function") window.dzInitPage();
}

/* ---------- Mandi Rates deep-link: lazily init when opened ---------- */
let _mandiWired = false;
function maybeInitMandi(page) {
  if ((page !== "mandi" && page !== "trade") || _mandiWired) return;
  _mandiWired = true;
  if (typeof window.mandiInitPage === "function") window.mandiInitPage();
}


/* ---------- Language (EN / Kannada) & Light / Dark Mode ---------- */
window.__saLang = localStorage.getItem("sa_lang") || "en";
function saMsg(en, kn) {
  if (window.__saLang === "kn") return kn;
  if (window.__saLang === "both") return en === kn ? en : (en + " / " + kn);
  return en;
}
window.saMsg = saMsg;

const SA_DICT = {
  en: {
    navGrpOverview: "Overview",
    navGrpFeatures: "Features",
    crumbDashboard: "Farmer Dashboard",
    greetSub: "Your farm, your decisions — all in one place.",
    heroHead1: "Grow smarter.",
    heroHead2: "Harvest better.",
    heroSub: "Your AI-powered farming companion is ready.",
    btnCropAdvice: "Get Crop Advice",
    btnDetectDisease: "Detect Crop Disease",
    secToolkit: "Your farming toolkit",
    secSupport: "Farm updates & support",
    tkCrop: "Crop Recommendation", tkCropD: "Find crops suited to your soil, location and water",
    tkNews: "Agriculture News", tkNewsD: "Latest farming news, updates and announcements",
    tkDisease: "Plant Disease Detection", tkDiseaseD: "Scan leaves and get verified treatment guidance",
    tkFert: "Fertilizer & Treatment Guide", tkFertD: "ICAR biological and CIBRC dosage references",
    tkMandi: "Mandi Price Intelligence", tkMandiD: "Compare APMC prices and market trends",
    tkMarket: "Farmer Marketplace", tkMarketD: "Sell directly with farmer-to-consumer listings",
    tkSchemes: "Government Schemes", tkSchemesD: "Explore latest govt schemes and benefits",
    spWeather: "Weather", spWeatherD: "Connect location to view local forecast",
    spPlans: "My Advisory Plans", spPlansD: "View your saved plans and task progress",
    spForum: "Community Forum", spForumD: "Ask questions and learn from other farmers",
    tStore: "Agri Store",
    tCrop: "Crop Advisor",
    tFert: "Fertilizer Guide",
    tDisease: "Disease Detector",
    tPersonal: "Personal Advisory",
    tForum: "Community & Advisory Forum",
    tMandi: "APMC / Mandi Rates",
    tSchemes: "Government Schemes",
    tWeather: "Weather",
    tNews: "Agriculture News",
    navHome: "Home", navAdvisor: "Advisor", navScan: "Scan", navPrices: "Prices", navProfile: "Profile"
  },
  kn: {
    navGrpOverview: "ಮುಖ್ಯ",
    navGrpFeatures: "ಸೇವೆಗಳು",
    crumbDashboard: "ರೈತರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    greetSub: "ನಿಮ್ಮ ಹೊಲ, ನಿಮ್ಮ ನಿರ್ಧಾರಗಳು — ಎಲ್ಲವೂ ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ.",
    heroHead1: "ಬುದ್ಧಿವಂತಿಕೆಯಿಂದ ಬೆಳೆಯಿರಿ.",
    heroHead2: "ಉತ್ತಮ ಇಳುವರಿ ಪಡೆಯಿರಿ.",
    heroSub: "ನಿಮ್ಮ AI ಆಧಾರಿತ ಕೃಷಿ ಸಹಾಯಕ ಸಿದ್ಧವಾಗಿದೆ.",
    btnCropAdvice: "ಬೆಳೆ ಸಲಹೆ ಪಡೆಯಿರಿ",
    btnDetectDisease: "ಬೆಳೆ ರೋಗ ಪತ್ತೆ",
    secToolkit: "ನಿಮ್ಮ ಕೃಷಿ ಸಲಕರಣೆಗಳು",
    secSupport: "ಹೊಲದ ಮಾಹಿತಿ ಮತ್ತು ಬೆಂಬಲ",
    tkCrop: "ಬೆಳೆ ಶಿಫಾರಸು", tkCropD: "ನಿಮ್ಮ ಮಣ್ಣು, ಸ್ಥಳ ಮತ್ತು ನೀರಿಗೆ ಸೂಕ್ತ ಬೆಳೆಗಳು",
    tkNews: "ಕೃಷಿ ಸುದ್ದಿಗಳು", tkNewsD: "ಇತ್ತೀಚಿನ ಕೃಷಿ ಸುದ್ದಿ, ಮಾಹಿತಿ ಮತ್ತು ಪ್ರಕಟಣೆಗಳು",
    tkDisease: "ಸಸ್ಯ ರೋಗ ಪತ್ತೆ", tkDiseaseD: "ಎಲೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ದೃಢೀಕೃತ ಚಿಕಿತ್ಸೆ ಪಡೆಯಿರಿ",
    tkFert: "ರಸಗೊಬ್ಬರ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಮಾರ್ಗದರ್ಶಿ", tkFertD: "ICAR ಮತ್ತು CIBRC ಪ್ರಮಾಣದ ಉಲ್ಲೇಖಗಳು",
    tkMandi: "ಮಂಡಿ ದರ ಮಾಹಿತಿ", tkMandiD: "APMC ದರಗಳು ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಪ್ರವೃತ್ತಿ ಹೋಲಿಸಿ",
    tkMarket: "ರೈತರ ಮಾರುಕಟ್ಟೆ", tkMarketD: "ರೈತರಿಂದ ಗ್ರಾಹಕರಿಗೆ ನೇರ ಮಾರಾಟ",
    tkSchemes: "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು", tkSchemesD: "ಇತ್ತೀಚಿನ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಲಾಭಗಳು",
    spWeather: "ಹವಾಮಾನ", spWeatherD: "ಸ್ಥಳೀಯ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ವೀಕ್ಷಿಸಿ",
    spPlans: "ನನ್ನ ಸಲಹಾ ಯೋಜನೆಗಳು", spPlansD: "ಉಳಿಸಿದ ಯೋಜನೆಗಳು ಮತ್ತು ಕೆಲಸಗಳ ಪ್ರಗತಿ ನೋಡಿ",
    spForum: "ರೈತರ ವೇದಿಕೆ", spForumD: "ಪ್ರಶ್ನೆ ಕೇಳಿ ಮತ್ತು ಇತರ ರೈತರಿಂದ ಕಲಿಯಿರಿ",
    tStore: "ಕೃಷಿ ಮಳಿಗೆ",
    tCrop: "ಬೆಳೆ ಸಲಹೆಗಾರ",
    tFert: "ರಸಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶಿ",
    tDisease: "ರೋಗ ಪತ್ತೆ",
    tPersonal: "ವೈಯಕ್ತಿಕ ಸಲಹೆ",
    tForum: "ರೈತರ ವೇದಿಕೆ ಮತ್ತು ಸಲಹೆ",
    tMandi: "ಎಪಿಎಂಸಿ / ಮಂಡಿ ದರಗಳು",
    tSchemes: "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು",
    tWeather: "ಹವಾಮಾನ",
    tNews: "ಕೃಷಿ ಸುದ್ದಿಗಳು",
    navHome: "ಮುಖಪುಟ", navAdvisor: "ಸಲಹೆ", navScan: "ಸ್ಕ್ಯಾನ್", navPrices: "ದರಗಳು", navProfile: "ಪ್ರೊಫೈಲ್"
  }
};

function applyFarmerLanguage(lang) {
  const clean = (lang === "kn" || lang === "both") ? lang : "en";
  window.__saLang = clean;
  localStorage.setItem("sa_lang", clean);
  const dEn = SA_DICT.en;
  const dKn = SA_DICT.kn;
  document.querySelectorAll("[data-sa-i18n]").forEach((el) => {
    const k = el.getAttribute("data-sa-i18n");
    if (!dEn[k] && !dKn[k]) return;
    if (clean === "kn") {
      el.textContent = dKn[k] || dEn[k];
    } else if (clean === "both") {
      const ev = dEn[k] || "";
      const kv = dKn[k] || "";
      el.textContent = (ev && kv && ev !== kv) ? (ev + " / " + kv) : (ev || kv);
    } else {
      el.textContent = dEn[k] || dKn[k];
    }
  });
  const btnEn = document.getElementById("agLangEn");
  const btnKn = document.getElementById("agLangKn");
  const btnBoth = document.getElementById("agLangBoth");
  if (btnEn) btnEn.classList.toggle("active", clean === "en");
  if (btnKn) btnKn.classList.toggle("active", clean === "kn");
  if (btnBoth) btnBoth.classList.toggle("active", clean === "both");
  updateHomeGreeting();
  if (typeof window.refreshAgriStoreLang === "function") window.refreshAgriStoreLang();
  if (typeof window.refreshCropMatchLang === "function") window.refreshCropMatchLang();
  if (typeof window.refreshFertilizerGuideLang === "function") window.refreshFertilizerGuideLang();
  if (window.saI18n && typeof window.saI18n.apply === "function") window.saI18n.apply(clean);
}

window.setFarmerLanguage = function(lang, silent) {
  const clean = (lang === "kn" || lang === "both") ? lang : "en";
  applyFarmerLanguage(clean);
  if (!silent) {
    const msg = clean === "kn"
      ? "ಕನ್ನಡ ಭಾಷೆ ಆಯ್ಕೆಯಾಗಿದೆ"
      : (clean === "both" ? "Showing English & Kannada / English ಮತ್ತು ಕನ್ನಡ ತೋರಿಸಲಾಗುತ್ತಿದೆ" : "Switched to English");
    toast("success", msg);
  }
};

window.toggleFarmerLanguage = function() {
  const cur = window.__saLang || "en";
  const next = cur === "en" ? "kn" : (cur === "kn" ? "both" : "en");
  window.setFarmerLanguage(next);
};

function applyFarmerTheme(dark) {
  document.body.classList.toggle("sa-dark", dark);
  localStorage.setItem("sa_theme", dark ? "dark" : "light");
  const ic = document.getElementById("fdThemeIcon");
  if (ic) ic.className = dark ? "fa-solid fa-sun" : "fa-regular fa-moon";
}

window.toggleFarmerTheme = function() {
  const dark = !document.body.classList.contains("sa-dark");
  applyFarmerTheme(dark);
  toast("success", saMsg(dark ? "Dark mode enabled" : "Light mode enabled", dark ? "ಡಾರ್ಕ್ ಮೋಡ್ ಆನ್ ಆಗಿದೆ" : "ಲೈಟ್ ಮೋಡ್ ಆನ್ ಆಗಿದೆ"));
};

/* ---------- boot ---------- */
(async function init() {
  applyFarmerTheme(false);
  const gate = document.getElementById("authGate");

  // 1) Verify the session against the backend before showing anything
  let me;
  try { me = await api("/api/me"); }
  catch (e) {
    document.getElementById("gateMsg").textContent = "Cannot reach the Smart Agriculture server. Redirecting to login...";
    setTimeout(() => window.location.replace("farmer-login"), 2200);
    return;
  }
  if (!me.ok || !me.data.user) {
    document.getElementById("gateMsg").textContent = "Session expired. Redirecting to login...";
    clearSession();
    setTimeout(() => window.location.replace("farmer-login"), 1200);
    return;
  }
  if (me.data.user.role !== "farmer") {
    if (me.data.user.role === "officer") { window.location.replace("dashboard-officer.html"); return; }
    if (me.data.user.role === "admin") { window.location.replace("dashboard-admin.html"); return; }
    window.location.replace("farmer-login");
    return;
  }
  ME = me.data.user;

  // 2) Authenticated: build the interface, then hide the loading gate
  buildNav();
  buildPages();
  applyFarmerLanguage(window.__saLang);
  gate.classList.add("hidden");

  // 3) Wire up interactions
  document.getElementById("fdBurger").addEventListener("click", () => {
    document.getElementById("fdSidebar").classList.add("open");
    document.getElementById("fdOverlay").classList.add("show");
  });
  document.getElementById("fdOverlay").addEventListener("click", closeDrawer);
  document.getElementById("fdBell").addEventListener("click", () => {
    const p = notificationPanel();
    p.style.display = p.style.display === "block" ? "none" : "block";
  });
  document.addEventListener("click", (e) => {
    const p = document.getElementById("notifPanel");
    if (p && p.style.display === "block" && !p.contains(e.target) && !document.getElementById("fdBell").contains(e.target)) {
      p.style.display = "none";
    }
    const acc = document.getElementById("fdAccMenu");
    const accBtn = document.getElementById("fdAccountBtn");
    if (acc && acc.style.display === "block" && !acc.contains(e.target) && (!accBtn || !accBtn.contains(e.target))) {
      acc.style.display = "none";
    }
  });
  window.addEventListener("hashchange", route);
  route();

  // 4) Cross-role real-time synchronization (Officer updates instantly appear for Farmer)
  window.addEventListener("storage", (e) => {
    if (e.key === "agri_data_updated") {
      window.refreshActiveFarmerPage();
    }
  });
  window.addEventListener("focus", () => {
    window.refreshActiveFarmerPage(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      window.refreshActiveFarmerPage(true);
    }
  });

  // 5) Load real farmer data and keep all active sections synchronized
  await loadData();
  setInterval(() => {
    window.refreshActiveFarmerPage(true);
  }, 12000);
})();
