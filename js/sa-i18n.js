/* ============================================================
   Smart Agriculture - Unified Bilingual Engine (English / ಕನ್ನಡ)
   ============================================================
   Single common language system shared across:
     1. Farmers Community and Advisory Forum
     2. APMC Market Rate and Intelligence
     3. Government Agriculture Schemes
     4. Weather and Agriculture News
     5. Disease Detector
     6. Personal Advisory System
     (And synced seamlessly with Fertilizer Guide & Top Header)

   Guarantees:
     - Original English text is ALWAYS preserved in a WeakMap and
       restored byte-for-byte when switching back to English.
     - Scientific terms, abbreviations, chemical formulas, units,
       and numeric codes are preserved untouched.
     - Dynamically loaded AJAX content, modals, alerts, and toasts
       are translated automatically via MutationObserver when
       Kannada is selected.
   ============================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "sa_lang";
  const VALID_LANGS = ["en", "kn", "both"];
  function normalizeLang(val) {
    const s = String(val || "").trim().toLowerCase();
    if (s === "kn" || s === "kannada") return "kn";
    if (s === "both" || s === "bi" || s === "bilingual" || s === "en+kn") return "both";
    return "en";
  }
  try {
    window.__saLang = normalizeLang(window.__saLang || localStorage.getItem(STORAGE_KEY) || "en");
  } catch (_) {
    window.__saLang = normalizeLang(window.__saLang || "en");
  }

  function currentLang() {
    return normalizeLang(window.__saLang);
  }
  function isKn() {
    return currentLang() === "kn";
  }
  function isBoth() {
    return currentLang() === "both";
  }
  function isEn() {
    return currentLang() === "en";
  }
  function t(en, kn) {
    const l = currentLang();
    if (l === "kn") return kn != null && kn !== "" ? kn : en;
    if (l === "both") {
      if (!kn || kn === en) return en;
      if (!en) return kn;
      return en + " / " + kn;
    }
    return en;
  }
  function tLine(en, kn) {
    const l = currentLang();
    if (l === "kn") return kn != null && kn !== "" ? kn : en;
    if (l === "both") {
      if (!kn || kn === en) return en;
      if (!en) return kn;
      return en + "\n" + kn;
    }
    return en;
  }

  const _KN_CHAR_RE = /[\u0C80-\u0CFF]/;
  const _KN_PAREN_RE = /\s*\([^)]*[\u0C80-\u0CFF][^)]*\)/g;
  function stripKnForEn(text) {
    if (!text || !_KN_CHAR_RE.test(text)) return text;
    const cleaned = text.replace(_KN_PAREN_RE, "").replace(/\s{2,}/g, " ").trim();
    if (cleaned && !_KN_CHAR_RE.test(cleaned)) return cleaned;
    if (cleaned.indexOf(" / ") !== -1) {
      const enParts = cleaned.split(" / ").map((p) => p.trim()).filter((p) => p && !_KN_CHAR_RE.test(p));
      if (enParts.length) return enParts.join(" / ");
    }
    const paren = text.match(/\(([A-Za-z][^)]*)\)/);
    if (paren && paren[1] && !_KN_CHAR_RE.test(paren[1])) return paren[1].trim();
    return text;
  }

  /* ------------------------------------------------------------
     Module scopes eligible for automatic bilingual DOM sync
     (covers all 10 modules + sidebar + header + modals + toasts)
     ------------------------------------------------------------ */
  const TARGET_SELECTORS = [
    "#page-home",
    "#page-disease",
    "#page-cropmatch",
    "#page-advisory",
    "#page-weather",
    "#page-marketplace",
    "#page-mandi",
    "#page-schemes",
    "#page-community_forum",
    "#page-news",
    "#navOverview",
    "#navServices",
    "#navInfo",
    ".fd-userbox",
    ".fd-acc-menu",
    "#mpPlantixCalcModalContainer",
    "#mpCategoryModalContainer",
    "#dzProfileModal",
    "#schemesDetailModal",
    "#agModal",
    "#fdModal",
    "#toast",
    ".ag-topbar",
    ".sa-bottom-nav",
    /* Officer & Admin Dashboards */
    ".off-header",
    "#offHomeWrap",
    "#moduleView",
    ".dash-wrap",
    ".dash-top",
    ".dash-hero-banner",
    ".adm-modules-shell",
    ".adm-summary-shell"
  ];

  /* ------------------------------------------------------------
     Original English storage (exact restoration on EN switch)
     ------------------------------------------------------------ */
  const origTextMap = new WeakMap();
  const origAttrMap = new WeakMap();
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"]);

  /* ------------------------------------------------------------
     Exact Phrase Dictionary (UI labels, headings, buttons, forms,
     statuses, alerts, messages across all 6 modules)
     ------------------------------------------------------------ */
  const EXACT_KN = {
    /* Common UI & Navigation */
    "English": "English",
    "EN": "English",
    "Home": "ಮುಖಪುಟ",
    "Farmer Dashboard": "ರೈತರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Officer Dashboard": "ಅಧಿಕಾರಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Admin Dashboard": "ನಿರ್ವಹಣೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Officer": "ಅಧಿಕಾರಿ",
    "Admin": "ನಿರ್ವಾಹಕರು",
    "Smart Agri Advisory": "ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ಸಲಹೆ",
    "Smart Agriculture": "ಸ್ಮಾರ್ಟ್ ಕೃಷಿ",
    "Serve better.": "ಉತ್ತಮ ಸೇವೆ ನೀಡಿ.",
    "Guide smarter.": "ಬುದ್ಧಿವಂತಿಕೆಯಿಂದ ಮಾರ್ಗದರ್ಶನ ಮಾಡಿ.",
    "District monitoring, farmer advisory & field verification — all in one place.": "ಜಿಲ್ಲಾ ಮೇಲ್ವಿಚಾರಣೆ, ರೈತ ಸಲಹೆ ಮತ್ತು ಕ್ಷೇತ್ರ ಪರಿಶೀಲನೆ — ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ.",
    "Your officer toolkit": "ನಿಮ್ಮ ಅಧಿಕಾರಿ ಪರಿಕರಗಳು",
    "Farm updates & support": "ಕೃಷಿ ನವೀಕರಣಗಳು ಮತ್ತು ಬೆಂಬಲ",
    "Open Personal Advisory": "ವೈಯಕ್ತಿಕ ಸಲಹೆ ತೆರೆಯಿರಿ",
    "Check Disease Reports": "ರೋಗ ವರದಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
    "Disease Detector": "ರೋಗ ಪತ್ತೆ",
    "Crop Advisor": "ಬೆಳೆ ಸಲಹೆಗಾರ",
    "Fertilizer Guide": "ರಸಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶಿ",
    "Personal Advisory": "ವೈಯಕ್ತಿಕ ಸಲಹೆ",
    "APMC / Mandi Rates": "ಎಪಿಎಂಸಿ / ಮಂಡಿ ದರಗಳು",
    "Review crop photos and verify treatment guidance": "ಬೆಳೆ ಫೋಟೋಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಮಾರ್ಗದರ್ಶನ ನೀಡಿ",
    "Manage crop recommendations by soil, region & water": "ಮಣ್ಣು, ಪ್ರದೇಶ ಮತ್ತು ನೀರಿನ ಆಧಾರದ ಮೇಲೆ ಬೆಳೆ ಶಿಫಾರಸುಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
    "Right fertilizer dosage and schedule references": "ಸರಿಯಾದ ರಸಗೊಬ್ಬರ ಪ್ರಮಾಣ ಮತ್ತು ವೇಳಾಪಟ್ಟಿ ಉಲ್ಲೇಖಗಳು",
    "Reply to farmer requests and approve field plans": "ರೈತರ ವಿನಂತಿಗಳಿಗೆ ಉತ್ತರಿಸಿ ಮತ್ತು ಕ್ಷೇತ್ರ ಯೋಜನೆಗಳನ್ನು ಅನುಮೋದಿಸಿ",
    "District forecasts and farming weather alerts": "ಜಿಲ್ಲಾ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಕೃಷಿ ಎಚ್ಚರಿಕೆಗಳು",
    "Verify marketplace listings, stock and orders": "ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿಗಳು, ಸ್ಟಾಕ್ ಮತ್ತು ಆರ್ಡರ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
    "Monitor live market prices and updates": "ನೇರ ಮಾರುಕಟ್ಟೆ ದರಗಳು ಮತ್ತು ನವೀಕರಣಗಳನ್ನು ಗಮನಿಸಿ",
    "Publish and manage latest farmer schemes & benefits": "ಇತ್ತೀಚಿನ ರೈತ ಯೋಜನೆಗಳು ಮತ್ತು ಪ್ರಯೋಜನಗಳನ್ನು ಪ್ರಕಟಿಸಿ ಮತ್ತು ನಿರ್ವಹಿಸಿ",
    "Answer farmer questions and view attached photos": "ರೈತರ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ ಮತ್ತು ಲಗತ್ತಿಸಲಾದ ಫೋಟೋಗಳನ್ನು ನೋಡಿ",
    "Publish latest farming news, alerts & announcements": "ಇತ್ತೀಚಿನ ಕೃಷಿ ಸುದ್ದಿ, ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಪ್ರಕಟಣೆಗಳನ್ನು ಪ್ರಕಟಿಸಿ",
    "Admin Command Center": "ನಿರ್ವಹಣೆ ಕಮಾಂಡ್ ಸೆಂಟರ್",
    "Admin Workspace Modules": "ನಿರ್ವಹಣೆ ಕಾರ್ಯಕ್ಷೇತ್ರ ಮಾಡ್ಯೂಲ್‌ಗಳು",
    "Click any card to open its dedicated page": "ವಿವರವಾದ ಪುಟವನ್ನು ತೆರೆಯಲು ಯಾವುದೇ ಕಾರ್ಡ್ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ",
    "Information Update": "ಮಾಹಿತಿ ನವೀಕರಣ",
    "Update categories synced live to Farmers & Officers": "ರೈತರು ಮತ್ತು ಅಧಿಕಾರಿಗಳಿಗೆ ನೇರವಾಗಿ ಸಿಂಕ್ ಆಗುವ ವರ್ಗಗಳನ್ನು ನವೀಕರಿಸಿ",
    "Farmer Details": "ರೈತರ ವಿವರಗಳು",
    "Browse farmers & full conversation histories": "ರೈತರು ಮತ್ತು ಪೂರ್ಣ ಸಂವಾದ ಇತಿಹಾಸವನ್ನು ವೀಕ್ಷಿಸಿ",
    "Officer Details": "ಅಧಿಕಾರಿಗಳ ವಿವರಗಳು",
    "Track logins, farmer replies & audit logs": "ಲಾಗಿನ್‌ಗಳು, ರೈತರ ಉತ್ತರಗಳು ಮತ್ತು ಆಡಿಟ್ ಲಾಗ್‌ಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    "Open Module": "ಮಾಡ್ಯೂಲ್ ತೆರೆಯಿರಿ",
    "Overview": "ಮುಖ್ಯ",
    "Features": "ಸೇವೆಗಳು",
    "Notifications": "ಅಧಿಸೂಚನೆಗಳು",
    "Logout": "ಲಾಗ್ ಔಟ್",
    "Close": "ಮುಚ್ಚಿ",
    "Cancel": "ರದ್ದುಮಾಡಿ",
    "Save": "ಉಳಿಸಿ",
    "Submit": "ಸಲ್ಲಿಸಿ",
    "Search": "ಹುಡುಕಿ",
    "Filter": "ಫಿಲ್ಟರ್",
    "Reset": "ಮರುಹೊಂದಿಸಿ",
    "Refresh": "ರಿಫ್ರೆಶ್",
    "Loading...": "ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    "Loading…": "ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
    "View Details": "ವಿವರಗಳನ್ನು ನೋಡಿ",
    "Read More": "ಹೆಚ್ಚು ಓದಿ",
    "Back": "ಹಿಂದೆ",
    "Next": "ಮುಂದೆ",
    "Previous": "ಹಿಂದಿನದು",
    "Delete": "ಅಳಿಸಿ",
    "Edit": "ತಿದ್ದುಪಡಿ",
    "Update": "ನವೀಕರಿಸಿ",
    "Download": "ಡೌನ್‌ಲೋಡ್",
    "Print": "ಮುದ್ರಿಸಿ",
    "Share": "ಹಂಚಿಕೊಳ್ಳಿ",
    "Yes": "ಹೌದು",
    "No": "ಇಲ್ಲ",
    "All": "ಎಲ್ಲಾ",
    "ALL": "ಎಲ್ಲಾ",
    "Today": "ಇಂದು",
    "Yesterday": "ನಿನ್ನೆ",
    "Tomorrow": "ನಾಳೆ",
    "Status": "ಸ್ಥಿತಿ",
    "Action": "ಕ್ರಿಯೆ",
    "Actions": "ಕ್ರಿಯೆಗಳು",
    "Date": "ದಿನಾಂಕ",
    "Time": "ಸಮಯ",
    "Location": "ಸ್ಥಳ",
    "State": "ರಾಜ್ಯ",
    "District": "ಜಿಲ್ಲೆ",
    "Taluk": "ತಾಲೂಕು",
    "Village": "ಗ್ರಾಮ",
    "Category": "ವರ್ಗ",
    "Priority": "ಆದ್ಯತೆ",
    "Source": "ಮೂಲ",
    "Summary": "ಸಾರಾಂಶ",
    "Description": "ವಿವರಣೆ",
    "Notes": "ಟಿಪ್ಪಣಿಗಳು",
    "Verified": "ದೃಢೀಕೃತ",
    "Verified Account": "ದೃಢೀಕೃತ ಖಾತೆ",
    "Official": "ಅಧಿಕೃತ",
    "Live": "ನೇರ",
    "Active": "ಸಕ್ರಿಯ",
    "Pending": "ಬಾಕಿ ಇದೆ",
    "Completed": "ಪೂರ್ಣಗೊಂಡಿದೆ",
    "Resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
    "Closed": "ಮುಚ್ಚಲಾಗಿದೆ",
    "Open": "ತೆರೆದಿದೆ",
    "In Progress": "ಪ್ರಗತಿಯಲ್ಲಿದೆ",
    "High": "ಹೆಚ್ಚು",
    "Medium": "ಮಧ್ಯಮ",
    "Low": "ಕಡಿಮೆ",
    "Critical": "ಗಂಭೀರ",
    "Urgent": "ತುರ್ತು",
    "Clear": "ಅಳಿಸಿ",
    "Apply": "ಅನ್ವಯಿಸಿ",
    "Send": "ಕಳುಹಿಸಿ",
    "Reply": "ಉತ್ತರಿಸಿ",
    "Report": "ವರದಿ ಮಾಡಿ",
    "Upload": "ಅಪ್‌ಲೋಡ್",
    "Select": "ಆಯ್ಕೆಮಾಡಿ",
    "No results found": "ಯಾವುದೇ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ",
    "Try again": "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    "Error": "ದೋಷ",
    "Success": "ಯಶಸ್ವಿ",
    "Warning": "ಎಚ್ಚರಿಕೆ",
    "Info": "ಮಾಹಿತಿ",
    "Optional": "ಐಚ್ಛಿಕ",
    "Required": "ಕಡ್ಡಾಯ",
    "Retry": "ಮರುಪ್ರಯತ್ನಿಸಿ",
    "Switched to English": "English ಭಾಷೆಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ",

    /* ============================================================
       MODULE 7: AgriStore / Direct Marketplace
       ============================================================ */
    "Agri Store": "ಕೃಷಿ ಮಳಿಗೆ",
    "AgriStore": "ಕೃಷಿ ಮಳಿಗೆ",
    "Direct Marketplace": "ನೇರ ಕೃಷಿ ಮಾರುಕಟ್ಟೆ",
    "Verified Agricultural Inputs, Seeds, Fertilizers & Equipment": "ದೃಢೀಕೃತ ಕೃಷಿ ಉತ್ಪನ್ನಗಳು, ಬೀಜಗಳು, ರಸಗೊಬ್ಬರಗಳು ಮತ್ತು ಉಪಕರಣಗಳು",
    "Agricultural Products Helpful for Farmers": "ರೈತರಿಗೆ ಉಪಯುಕ್ತವಾದ ಕೃಷಿ ಉತ್ಪನ್ನಗಳು",
    "Shop verified seeds, fertilizers, crop protection, farm equipment, organic inputs & essentials.": "ದೃಢೀಕೃತ ಬೀಜಗಳು, ರಸಗೊಬ್ಬರ, ಬೆಳೆ ರಕ್ಷಣೆ, ಕೃಷಿ ಉಪಕರಣ ಮತ್ತು ಸಾವಯವ ಉತ್ಪನ್ನಗಳನ್ನು ಖರೀದಿಸಿ.",
    "Farm Calculators": "ಕೃಷಿ ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು",
    "Easy Calculators for Farmers": "ರೈತರಿಗಾಗಿ ಸುಲಭ ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು",
    "Fertilizer Calculator": "ರಸಗೊಬ್ಬರ ಕ್ಯಾಲ್ಕುಲೇಟರ್",
    "Pesticide Calculator": "ಕೀಟನಾಶಕ ಕ್ಯಾಲ್ಕುಲೇಟರ್",
    "Seed Rate Calculator": "ಬೀಜ ಪ್ರಮಾಣ ಕ್ಯಾಲ್ಕುಲೇಟರ್",
    "Farming Calculator": "ಕೃಷಿ ಕ್ಯಾಲ್ಕುಲೇಟರ್",
    "E-Cart": "ಕಾರ್ಟ್",
    "My Cart": "ನನ್ನ ಕಾರ್ಟ್",
    "Shopping Cart": "ಖರೀದಿ ಕಾರ್ಟ್",
    "My Orders": "ನನ್ನ ಆರ್ಡರ್‌ಗಳು",
    "Order History": "ಆರ್ಡರ್ ಇತಿಹಾಸ",
    "Order Summary": "ಆರ್ಡರ್ ಸಾರಾಂಶ",
    "Order Details": "ಆರ್ಡರ್ ವಿವರಗಳು",
    "Order Confirmed": "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    "Order Placed": "ಆರ್ಡರ್ ಸಲ್ಲಿಸಲಾಗಿದೆ",
    "Order Cancelled": "ಆರ್ಡರ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ",
    "Cancel Order": "ಆರ್ಡರ್ ರದ್ದುಮಾಡಿ",
    "Reorder": "ಮತ್ತೆ ಆರ್ಡರ್ ಮಾಡಿ",
    "Track Order": "ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    "Add to Cart": "ಕಾರ್ಟ್‌ಗೆ ಸೇರಿಸಿ",
    "Added to Cart": "ಕಾರ್ಟ್‌ಗೆ ಸೇರಿಸಲಾಗಿದೆ",
    "Buy Now": "ಈಗಲೇ ಖರೀದಿಸಿ",
    "Proceed to Checkout": "ಪಾವತಿಗೆ ಮುಂದುವರಿಯಿರಿ",
    "Checkout": "ಚೆಕ್‌ಔಟ್ / ಪಾವತಿ",
    "Place Order": "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಿ",
    "Continue Shopping": "ಖರೀದಿ ಮುಂದುವರಿಸಿ",
    "Remove": "ತೆಗೆದುಹಾಕಿ",
    "Empty Cart": "ಕಾರ್ಟ್ ಖಾಲಿಯಾಗಿದೆ",
    "Your cart is empty": "ನಿಮ್ಮ ಕಾರ್ಟ್ ಖಾಲಿಯಾಗಿದೆ",
    "Quantity": "ಪ್ರಮಾಣ",
    "Qty": "ಪ್ರಮಾಣ",
    "Unit Price": "ಘಟಕ ದರ",
    "Subtotal": "ಉಪ ಮೊತ್ತ",
    "Tax / GST": "ತೆರಿಗೆ / GST",
    "Delivery Charge": "ವಿತರಣಾ ಶುಲ್ಕ",
    "Delivery Charges": "ವಿತರಣಾ ಶುಲ್ಕ",
    "Free Delivery": "ಉಚಿತ ವಿತರಣೆ",
    "Grand Total": "ಒಟ್ಟು ಮೊತ್ತ",
    "Total Amount": "ಒಟ್ಟು ಮೊತ್ತ",
    "Total Payable": "ಪಾವತಿಸಬೇಕಾದ ಮೊತ್ತ",
    "Payment Method": "ಪಾವತಿ ವಿಧಾನ",
    "Cash on Delivery": "ವಿತರಣೆ ವೇಳೆ ನಗದು ಪಾವತಿ (COD)",
    "Cash on Delivery (COD)": "ವಿತರಣೆ ವೇಳೆ ನಗದು ಪಾವತಿ (COD)",
    "Pay Online": "ಆನ್‌ಲೈನ್ ಪಾವತಿ ಮಾಡಿ",
    "Online Payment": "ಆನ್‌ಲೈನ್ ಪಾವತಿ",
    "Payment Pending": "ಪಾವತಿ ಬಾಕಿ ಇದೆ",
    "Payment Successful": "ಪಾವತಿ ಯಶಸ್ವಿಯಾಗಿದೆ",
    "Payment Failed": "ಪಾವತಿ ವಿಫಲವಾಗಿದೆ",
    "Switch to COD": "COD ಗೆ ಬದಲಿಸಿ",
    "Retry Payment": "ಮತ್ತೆ ಪಾವತಿಸಿ",
    "Delivery Address": "ವಿತರಣಾ ವಿಳಾಸ",
    "Shipping Address": "ವಿತರಣಾ ವಿಳಾಸ",
    "Full Name": "ಪೂರ್ಣ ಹೆಸರು",
    "Phone Number": "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
    "Mobile Number": "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
    "Pincode": "ಪಿನ್ ಕೋಡ್",
    "PIN Code": "ಪಿನ್ ಕೋಡ್",
    "Address": "ವಿಳಾಸ",
    "Full Address": "ಪೂರ್ಣ ವಿಳಾಸ",
    "Landmark": "ಗುರುತು ಸ್ಥಳ",
    "All Products": "ಎಲ್ಲಾ ಉತ್ಪನ್ನಗಳು",
    "Fertilizers": "ರಸಗೊಬ್ಬರಗಳು",
    "Organic Fertilizers": "ಸಾವಯವ ಗೊಬ್ಬರಗಳು",
    "Bio-fertilizers": "ಜೈವಿಕ ಗೊಬ್ಬರಗಳು",
    "Bio-pesticides": "ಜೈವಿಕ ಕೀಟನಾಶಕಗಳು",
    "Seeds": "ಬೀಜಗಳು",
    "Farm Tools": "ಕೃಷಿ ಉಪಕರಣಗಳು",
    "Machinery": "ಕೃಷಿ ಯಂತ್ರಗಳು",
    "Irrigation Equipment": "ನೀರಾವರಿ ಸಾಮಗ್ರಿಗಳು",
    "Soil Amendments": "ಮಣ್ಣು ಸುಧಾರಕಗಳು",
    "Crop Produce": "ಕೃಷಿ ಉತ್ಪನ್ನಗಳು",
    "In Stock": "ಲಭ್ಯವಿದೆ",
    "Available": "ಲಭ್ಯವಿದೆ",
    "Limited Stock": "ಸೀಮಿತ ದಾಸ್ತಾನು",
    "Low Stock": "ಕಡಿಮೆ ದಾಸ್ತಾನು",
    "Out of Stock": "ದಾಸ್ತಾನು ಇಲ್ಲ",
    "Statutory MRP": "ಸರ್ಕಾರಿ ನಿಗದಿತ MRP",
    "GoI FCO Statutory MRP": "ಭಾರತ ಸರ್ಕಾರದ ನಿಗದಿತ MRP",
    "Retail Price": "ಚಿಲ್ಲರೆ ದರ",
    "FPO Price": "FPO ದರ",
    "Subsidized Price": "ಸಬ್ಸಿಡಿ ದರ",
    "Subsidized": "ಸಬ್ಸಿಡಿ",
    "Verified Seller": "ದೃಢೀಕೃತ ಮಾರಾಟಗಾರ",
    "Seller Details": "ಮಾರಾಟಗಾರರ ವಿವರಗಳು",
    "Seller": "ಮಾರಾಟಗಾರ",
    "Brand": "ಬ್ರಾಂಡ್",
    "Package Size": "ಪ್ಯಾಕ್ ಗಾತ್ರ",
    "Pack Size": "ಪ್ಯಾಕ್ ಗಾತ್ರ",
    "Composition": "ಸಂಯೋಜನೆ / ಅಂಶಗಳು",
    "Specifications": "ವಿಶೇಷಣಗಳು",
    "Product Details": "ಉತ್ಪನ್ನದ ವಿವರಗಳು",
    "Alternative Sellers": "ಇತರ ಮಾರಾಟಗಾರರು",
    "Related Products": "ಸಂಬಂಧಿತ ಉತ್ಪನ್ನಗಳು",
    "Purchase Inquiry": "ಖರೀದಿ ವಿಚಾರಣೆ",
    "Send Inquiry": "ವಿಚಾರಣೆ ಕಳುಹಿಸಿ",
    "Contact Seller": "ಮಾರಾಟಗಾರರನ್ನು ಸಂಪರ್ಕಿಸಿ",
    "Search seeds, fertilizers, pesticides, equipment...": "ಬೀಜ, ರಸಗೊಬ್ಬರ, ಕೀಟನಾಶಕ, ಕೃಷಿ ಉಪಕರಣ ಹುಡುಕಿ...",
    "Search products...": "ಉತ್ಪನ್ನಗಳನ್ನು ಹುಡುಕಿ...",
    "Product Type": "ಉತ್ಪನ್ನದ ಪ್ರಕಾರ",
    "Sort By": "ವಿಂಗಡಿಸಿ",
    "Price: Low to High": "ದರ: ಕಡಿಮೆಯಿಂದ ಹೆಚ್ಚು",
    "Price: High to Low": "ದರ: ಹೆಚ್ಚಿನಿಂದ ಕಡಿಮೆ",
    "Highest Rated": "ಹೆಚ್ಚಿನ ರೇಟಿಂಗ್",
    "Newest First": "ಹೊಸವು ಮೊದಲು",
    "Availability": "ಲಭ್ಯತೆ",
    "Price Range": "ದರ ಶ್ರೇಣಿ",
    "All Districts": "ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು",
    "All Categories": "ಎಲ್ಲಾ ವರ್ಗಗಳು",
    "All Locations": "ಎಲ್ಲಾ ಸ್ಥಳಗಳು",
    "All Sellers": "ಎಲ್ಲಾ ಮಾರಾಟಗಾರರು",
    "Clear Filters": "ಫಿಲ್ಟರ್ ಅಳಿಸಿ",
    "No products found": "ಯಾವುದೇ ಉತ್ಪನ್ನಗಳು ಕಂಡುಬಂದಿಲ್ಲ",
    "No orders yet": "ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
    "Back to Store": "ಮಳಿಗೆಗೆ ಹಿಂತಿರುಗಿ",
    "Back to Agri Store": "ಕೃಷಿ ಮಳಿಗೆಗೆ ಹಿಂತಿರುಗಿ",
    "Back to Farmer Marketplace": "ರೈತರ ಮಾರುಕಟ್ಟೆಗೆ ಹಿಂತಿರುಗಿ",
    "Browse Farmer Marketplace": "ರೈತರ ಮಾರುಕಟ್ಟೆ ನೋಡಿ",
    "Farmer Marketplace Order": "ರೈತರ ಮಾರುಕಟ್ಟೆ ಆರ್ಡರ್",
    "Direct from Farmer Marketplace": "ರೈತರ ಮಾರುಕಟ್ಟೆಯಿಂದ ನೇರವಾಗಿ",
    "Try switching tabs or browse Farmer Marketplace products.": "ಟ್ಯಾಬ್ ಬದಲಿಸಿ ಅಥವಾ ರೈತರ ಮಾರುಕಟ್ಟೆ ಉತ್ಪನ್ನಗಳನ್ನು ನೋಡಿ.",
    "Recommended For Your Crop": "ನಿಮ್ಮ ಬೆಳೆಗೆ ಶಿಫಾರಸು ಮಾಡಲಾದ ಉತ್ಪನ್ನಗಳು",
    "Nearby Sellers": "ಹತ್ತಿರದ ಮಾರಾಟಗಾರರು",
    "Refresh Prices": "ದರ ನವೀಕರಿಸಿ",
    "Pending": "ಬಾಕಿ ಇದೆ",
    "Confirmed": "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    "Packed": "ಪ್ಯಾಕ್ ಆಗಿದೆ",
    "Shipped": "ರವಾನಿಸಲಾಗಿದೆ",
    "Out for Delivery": "ವಿತರಣೆಗೆ ಹೊರಟಿದೆ",
    "Delivered": "ತಲುಪಿಸಲಾಗಿದೆ",
    "Cancelled": "ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ",
    "Paid": "ಪಾವತಿಯಾಗಿದೆ",
    "Download Receipt": "ರಸೀದಿ ಡೌನ್‌ಲೋಡ್",
    "View Receipt": "ರಸೀದಿ ನೋಡಿ",
    "Order Timeline": "ಆರ್ಡರ್ ಪ್ರಗತಿ",
    "Estimated Delivery": "ನಿರೀಕ್ಷಿತ ವಿತರಣೆ",
    "Find Fertilizers in Marketplace": "ಮಳಿಗೆಯಲ್ಲಿ ರಸಗೊಬ್ಬರ ಹುಡುಕಿ",
    "Find Products": "ಉತ್ಪನ್ನಗಳನ್ನು ಹುಡುಕಿ",
    "Calculate": "ಲೆಕ್ಕ ಹಾಕಿ",
    "Recommended Dose": "ಶಿಫಾರಸು ಮಾಡಲಾದ ಪ್ರಮಾಣ",
    "Application Schedule": "ಬಳಸುವ ವಿಧಾನ",
    "Close": "ಮುಚ್ಚಿ",

    /* ============================================================
       MODULE 1: Farmers Community & Advisory Forum
       ============================================================ */
    "Community & Advisory Forum": "ರೈತರ ವೇದಿಕೆ ಮತ್ತು ಸಲಹಾ ಕೇಂದ್ರ",
    "Farmers Community & Advisory Forum": "ರೈತರ ವೇದಿಕೆ ಮತ್ತು ಸಲಹಾ ಕೇಂದ್ರ",
    "Farmer Community & Officer Advisory Desk": "ರೈತರ ಸಮುದಾಯ ಮತ್ತು ಅಧಿಕಾರಿ ಸಲಹಾ ಕೇಂದ್ರ",
    "Unified officer advisory desk & interactive agricultural community discussions": "ಕೃಷಿ ಅಧಿಕಾರಿಗಳ ನೇರ ಸಲಹಾ ಕೇಂದ್ರ ಮತ್ತು ರೈತರ ಸಂವಾದ ವೇದಿಕೆ",
    "Ask Agriculture Officers directly, discuss farming issues with fellow farmers, and get verified crop solutions.": "ಕೃಷಿ ಅಧಿಕಾರಿಗಳನ್ನು ನೇರವಾಗಿ ಕೇಳಿ, ಇತರ ರೈತರೊಂದಿಗೆ ಚರ್ಚಿಸಿ ಮತ್ತು ದೃಢೀಕೃತ ಬೆಳೆ ಪರಿಹಾರಗಳನ್ನು ಪಡೆಯಿರಿ.",
    "Ask Officer": "ಅಧಿಕಾರಿಗಳನ್ನು ಕೇಳಿ",
    "Ask an Officer": "ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ",
    "Ask New Question": "ಹೊಸ ಪ್ರಶ್ನೆ ಕೇಳಿ",
    "New Conversation": "ಹೊಸ ಸಂವಾದ",
    "New Post": "ಹೊಸ ಪೋಸ್ಟ್",
    "Create Post": "ಪೋಸ್ಟ್ ರಚಿಸಿ",
    "Start Discussion": "ಚರ್ಚೆ ಆರಂಭಿಸಿ",
    "My Conversations": "ನನ್ನ ಸಂವಾದಗಳು",
    "Officer Support": "ಅಧಿಕಾರಿ ಬೆಂಬಲ",
    "Officer Advisory Desk": "ಅಧಿಕಾರಿ ಸಲಹಾ ಕೇಂದ್ರ",
    "Community Forum": "ರೈತರ ವೇದಿಕೆ",
    "Community Discussions": "ಸಮುದಾಯ ಚರ್ಚೆಗಳು",
    "All Discussions": "ಎಲ್ಲಾ ಚರ್ಚೆಗಳು",
    "All Conversations": "ಎಲ್ಲಾ ಸಂವಾದಗಳು",
    "Unanswered": "ಉತ್ತರವಿಲ್ಲದವು",
    "Answered": "ಉತ್ತರಿಸಲಾಗಿದೆ",
    "Waiting for Officer": "ಅಧಿಕಾರಿ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ",
    "Officer Replied": "ಅಧಿಕಾರಿ ಉತ್ತರಿಸಿದ್ದಾರೆ",
    "Waiting for Farmer": "ರೈತರ ಪ್ರತಿಕ್ರಿಯೆಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ",
    "Open Threads": "ತೆರೆದ ಚರ್ಚೆಗಳು",
    "Resolved Cases": "ಪರಿಹರಿಸಿದ ಪ್ರಕರಣಗಳು",
    "Total Conversations": "ಒಟ್ಟು ಸಂವಾದಗಳು",
    "Unread Messages": "ಓದದ ಸಂದೇಶಗಳು",
    "Send Message": "ಸಂದೇಶ ಕಳುಹಿಸಿ",
    "Type your message...": "ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಟೈಪ್ ಮಾಡಿ...",
    "Type your message here...": "ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ...",
    "Write a reply...": "ಉತ್ತರವನ್ನು ಬರೆಯಿರಿ...",
    "Attach Photo": "ಫೋಟೋ ಲಗತ್ತಿಸಿ",
    "Attach Image": "ಚಿತ್ರ ಲಗತ್ತಿಸಿ",
    "Subject": "ವಿಷಯ",
    "Message": "ಸಂದೇಶ",
    "Question": "ಪ್ರಶ್ನೆ",
    "Crop Name": "ಬೆಳೆಯ ಹೆಸರು",
    "Select Category": "ವರ್ಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    "Select Priority": "ಆದ್ಯತೆ ಆಯ್ಕೆಮಾಡಿ",
    "Mark as Resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ",
    "Reopen Conversation": "ಸಂವಾದವನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ",
    "Was this response helpful?": "ಈ ಉತ್ತರ ಉಪಯುಕ್ತವಾಗಿದೆಯೇ?",
    "Helpful": "ಉಪಯುಕ್ತ",
    "Not Helpful": "ಉಪಯುಕ್ತವಲ್ಲ",
    "Submit Feedback": "ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಿ",
    "Rate Response": "ಉತ್ತರವನ್ನು ರೇಟ್ ಮಾಡಿ",
    "No conversations yet": "ಇನ್ನೂ ಯಾವುದೇ ಸಂವಾದಗಳಿಲ್ಲ",
    "No discussions yet": "ಇನ್ನೂ ಯಾವುದೇ ಚರ್ಚೆಗಳಿಲ್ಲ",
    "Start a new conversation with an Agriculture Officer to get personalized help.": "ವೈಯಕ್ತಿಕ ಸಹಾಯಕ್ಕಾಗಿ ಕೃಷಿ ಅಧಿಕಾರಿಯೊಂದಿಗೆ ಹೊಸ ಸಂವಾದ ಆರಂಭಿಸಿ.",
    "Crop Disease & Pest": "ಬೆಳೆ ರೋಗ ಮತ್ತು ಕೀಟ",
    "Crop Protection": "ಬೆಳೆ ಸಂರಕ್ಷಣೆ",
    "Fertilizer & Nutrient Management": "ರಸಗೊಬ್ಬರ ಮತ್ತು ಪೋಷಕಾಂಶ ನಿರ್ವಹಣೆ",
    "Soil Health": "ಮಣ್ಣಿನ ಆರೋಗ್ಯ",
    "Irrigation & Water Management": "ನೀರಾವರಿ ಮತ್ತು ನೀರು ನಿರ್ವಹಣೆ",
    "Market & Pricing": "ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಬೆಲೆ",
    "Government Schemes & Subsidies": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಸಬ್ಸಿಡಿಗಳು",
    "Seeds & Varieties": "ಬೀಜಗಳು ಮತ್ತು ತಳಿಗಳು",
    "Weather & Climate": "ಹವಾಮಾನ",
    "General Farming": "ಸಾಮಾನ್ಯ ಕೃಷಿ",
    "Machinery & Equipment": "ಯಂತ್ರೋಪಕರಣಗಳು",
    "Post Reply": "ಉತ್ತರ ಕಳುಹಿಸಿ",
    "Delete Conversation": "ಸಂವಾದ ಅಳಿಸಿ",
    "Agriculture Officer": "ಕೃಷಿ ಅಧಿಕಾರಿ",
    "Verified Officer": "ದೃಢೀಕೃತ ಅಧಿಕಾರಿ",
    "Farmer": "ರೈತ",
    "Admin": "ನಿರ್ವಾಹಕ",

    /* ============================================================
       MODULE 2: APMC Market Rate & Intelligence
       ============================================================ */
    "APMC / Mandi Rates": "ಎಪಿಎಂಸಿ / ಮಂಡಿ ದರಗಳು",
    "APMC Market Rate & Intelligence": "ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ದರ ಮತ್ತು ಮಾಹಿತಿ",
    "Mandi Price Intelligence": "ಮಂಡಿ ದರ ಮಾಹಿತಿ",
    "Back to Mandi Price Intelligence": "ಮಂಡಿ ದರ ಮಾಹಿತಿಗೆ ಹಿಂತಿರುಗಿ",
    "Go to Mandi Price Intelligence": "ಮಂಡಿ ದರ ಮಾಹಿತಿಗೆ ಹೋಗಿ",
    "Please select a commodity from the Mandi Price Intelligence page to view trading information.": "ವ್ಯಾಪಾರ ಮಾಹಿತಿ ನೋಡಲು ಮಂಡಿ ದರ ಮಾಹಿತಿ ಪುಟದಿಂದ ಬೆಳೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    "APMC Market Intelligence": "ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ",
    "Live market prices for your produce": "ನಿಮ್ಮ ಬೆಳೆಗಳ ನೇರ ಮಾರುಕಟ್ಟೆ ದರಗಳು",
    "Daily APMC / Mandi price lists published by the agriculture department.": "ಕೃಷಿ ಇಲಾಖೆ ಪ್ರಕಟಿಸಿದ ದೈನಂದಿನ APMC / ಮಂಡಿ ದರ ಪಟ್ಟಿಗಳು.",
    "Sync Live Rates": "ನೇರ ದರಗಳನ್ನು ನವೀಕರಿಸಿ",
    "Sync Rates": "ದರ ನವೀಕರಿಸಿ",
    "Refresh Rates": "ದರ ರಿಫ್ರೆಶ್ ಮಾಡಿ",
    "Refreshing...": "ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...",
    "Search commodity, crop, or APMC yard...": "ಬೆಳೆ, ಸರಕು ಅಥವಾ APMC ಮಂಡಿ ಹುಡುಕಿ...",
    "All Markets": "ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು",
    "All Commodities": "ಎಲ್ಲಾ ಬೆಳೆಗಳು",
    "All Crops": "ಎಲ್ಲಾ ಬೆಳೆಗಳು",
    "All APMC Yards": "ಎಲ್ಲಾ APMC ಮಂಡಿಗಳು",
    "Commodity": "ಬೆಳೆ / ಸರಕು",
    "Variety": "ತಳಿ",
    "Grade": "ಗುಣಮಟ್ಟ (ಗ್ರೇಡ್)",
    "Market": "ಮಾರುಕಟ್ಟೆ",
    "APMC Yard": "APMC ಮಂಡಿ",
    "Min Price": "ಕನಿಷ್ಠ ದರ",
    "Max Price": "ಗರಿಷ್ಠ ದರ",
    "Modal Price": "ಸಾಮಾನ್ಯ (ಮಾದರಿ) ದರ",
    "Avg Price": "ಸರಾಸರಿ ದರ",
    "Current Price": "ಪ್ರಸ್ತುತ ದರ",
    "Previous Price": "ಹಿಂದಿನ ದರ",
    "Price Change": "ದರ ಬದಲಾವಣೆ",
    "Net Change": "ನಿವ್ವಳ ಬದಲಾವಣೆ",
    "Trend": "ಪ್ರವೃತ್ತಿ",
    "Price Trend": "ದರ ಪ್ರವೃತ್ತಿ",
    "Arrival Date": "ಆಗಮನ ದಿನಾಂಕ",
    "Updated": "ನವೀಕರಿಸಲಾಗಿದೆ",
    "Last Updated": "ಕೊನೆಯ ನವೀಕರಣ",
    "Per Quintal": "ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್‌ಗೆ",
    "Rs / Quintal": "₹ / ಕ್ವಿಂಟಾಲ್",
    "₹ / Quintal": "₹ / ಕ್ವಿಂಟಾಲ್",
    "₹/Qtl": "₹/ಕ್ವಿಂಟಾಲ್",
    "Quintal": "ಕ್ವಿಂಟಾಲ್",
    "Rising": "ಏರಿಕೆ",
    "Falling": "ಇಳಿಕೆ",
    "Stable": "ಸ್ಥಿರ",
    "Bullish": "ಏರಿಕೆ ಪ್ರವೃತ್ತಿ",
    "Bearish": "ಇಳಿಕೆ ಪ್ರವೃತ್ತಿ",
    "Neutral": "ಸಮಾನ / ಸ್ಥಿರ",
    "Compare Markets": "ಮಾರುಕಟ್ಟೆಗಳನ್ನು ಹೋಲಿಸಿ",
    "Market Comparison": "ಮಾರುಕಟ್ಟೆ ಹೋಲಿಕೆ",
    "Price History": "ದರ ಇತಿಹಾಸ",
    "Historical Trend": "ಹಿಂದಿನ ದರ ಪ್ರವೃತ್ತಿ",
    "1 Week Ago": "1 ವಾರದ ಹಿಂದೆ",
    "1 Month Ago": "1 ತಿಂಗಳ ಹಿಂದೆ",
    "1 Year Ago": "1 ವರ್ಷದ ಹಿಂದೆ",
    "Highest Market": "ಗರಿಷ್ಠ ದರದ ಮಾರುಕಟ್ಟೆ",
    "Lowest Market": "ಕನಿಷ್ಠ ದರದ ಮಾರುಕಟ್ಟೆ",
    "Best Selling Market": "ಮಾರಾಟಕ್ಕೆ ಉತ್ತಮ ಮಾರುಕಟ್ಟೆ",
    "Sell Recommendation": "ಮಾರಾಟ ಶಿಫಾರಸು",
    "Live Google Rate Lookup": "ನೇರ ಮಾರುಕಟ್ಟೆ ದರ ಹುಡುಕಾಟ",
    "No market price records found": "ಯಾವುದೇ ಮಾರುಕಟ್ಟೆ ದರ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ",
    "Live Rates Connected": "ನೇರ ದರಗಳು ಸಂಪರ್ಕಗೊಂಡಿವೆ",
    "Total Records": "ಒಟ್ಟು ದಾಖಲೆಗಳು",
    "Active Markets": "ಸಕ್ರಿಯ ಮಾರುಕಟ್ಟೆಗಳು",
    "Active Commodities": "ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು",
    "Market Insights": "ಮಾರುಕಟ್ಟೆ ವಿಶ್ಲೇಷಣೆ",
    "View Price Chart": "ದರ ಚಾರ್ಟ್ ನೋಡಿ",
    "Price Analytics": "ದರ ವಿಶ್ಲೇಷಣೆ",

    /* ============================================================
       MODULE 3: Government Agriculture Schemes
       ============================================================ */
    "Government Schemes": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು",
    "Government Agriculture Schemes": "ಸರ್ಕಾರಿ ಕೃಷಿ ಯೋಜನೆಗಳು",
    "Government Schemes & Subsidies": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಸಬ್ಸಿಡಿಗಳು",
    "Subsidies & schemes for farmers": "ರೈತರಿಗೆ ಸಬ್ಸಿಡಿಗಳು ಮತ್ತು ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು",
    "Latest government schemes, subsidies and eligibility details.": "ಇತ್ತೀಚಿನ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು, ಸಬ್ಸಿಡಿಗಳು ಮತ್ತು ಅರ್ಹತಾ ವಿವರಗಳು.",
    "Explore latest govt schemes and benefits": "ಇತ್ತೀಚಿನ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಲಾಭಗಳನ್ನು ತಿಳಿಯಿರಿ",
    "Scheme Details": "ಯೋಜನೆಯ ವಿವರಗಳು",
    "Close Details": "ವಿವರಗಳನ್ನು ಮುಚ್ಚಿ",
    "Apply Officially": "ಅಧಿಕೃತವಾಗಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ",
    "Apply Online": "ಆನ್‌ಲೈನ್ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ",
    "Official Portal": "ಅಧಿಕೃತ ಪೋರ್ಟಲ್",
    "How to Apply": "ಅರ್ಜಿ ಸಲ್ಲಿಸುವ ವಿಧಾನ",
    "Eligibility": "ಅರ್ಹತೆ",
    "Eligibility Criteria": "ಅರ್ಹತಾ ಮಾನದಂಡಗಳು",
    "Benefits": "ಲಾಭಗಳು",
    "Key Benefits": "ಪ್ರಮುಖ ಲಾಭಗಳು",
    "Subsidy Amount": "ಸಬ್ಸಿಡಿ ಮೊತ್ತ",
    "Required Documents": "ಬೇಕಾಗುವ ದಾಖಲೆಗಳು",
    "Documents Required": "ಅಗತ್ಯ ದಾಖಲೆಗಳು",
    "Application Process": "ಅರ್ಜಿ ಪ್ರಕ್ರಿಯೆ",
    "Deadline": "ಕೊನೆಯ ದಿನಾಂಕ",
    "Helpline": "ಸಹಾಯವಾಣಿ",
    "Department": "ಇಲಾಖೆ",
    "Central Scheme": "ಕೇಂದ್ರ ಸರ್ಕಾರದ ಯೋಜನೆ",
    "State Scheme": "ರಾಜ್ಯ ಸರ್ಕಾರದ ಯೋಜನೆ",
    "Central & State": "ಕೇಂದ್ರ ಮತ್ತು ರಾಜ್ಯ",
    "Search government schemes, subsidies, irrigation...": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು, ಸಬ್ಸಿಡಿ, ನೀರಾವರಿ ಹುಡುಕಿ...",
    "Search schemes...": "ಯೋಜನೆಗಳನ್ನು ಹುಡುಕಿ...",
    "All Schemes": "ಎಲ್ಲಾ ಯೋಜನೆಗಳು",
    "Irrigation, Pipes & Motors": "ನೀರಾವರಿ, ಪೈಪ್ ಮತ್ತು ಮೋಟಾರ್‌ಗಳು",
    "Price Alerts & Sugarcane": "ಬೆಲೆ ಎಚ್ಚರಿಕೆ ಮತ್ತು ಕಬ್ಬು",
    "Subsidy / Scheme": "ಸಬ್ಸಿಡಿ / ಯೋಜನೆ",
    "Crop Insurance": "ಬೆಳೆ ವಿಮೆ",
    "Direct Benefit": "ನೇರ ನಗದು ವರ್ಗಾವಣೆ",
    "Farm Machinery": "ಕೃಷಿ ಯಂತ್ರೋಪಕರಣಗಳು",
    "Solar & Energy": "ಸೌರ ಮತ್ತು ವಿದ್ಯುತ್",
    "Active Schemes": "ಸಕ್ರಿಯ ಯೋಜನೆಗಳು",
    "No matching schemes found": "ಹೊಂದಿಕೆಯಾಗುವ ಯೋಜನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ",
    "Could not retrieve government schemes from the central database server.": "ಕೇಂದ್ರ ಡೇಟಾಬೇಸ್‌ನಿಂದ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳನ್ನು ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    "Network error while connecting to government schemes database.": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳ ಡೇಟಾಬೇಸ್‌ಗೆ ಸಂಪರ್ಕಿಸಲು ನೆಟ್‌ವರ್ಕ್ ದೋಷ.",

    /* ============================================================
       MODULE 4: Weather & Agriculture News
       ============================================================ */
    "Weather": "ಹವಾಮಾನ",
    "Weather Advisory": "ಹವಾಮಾನ ಸಲಹೆ",
    "Weather Forecast": "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ",
    "Forecasts & farming weather alerts": "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆಗಳು ಮತ್ತು ಕೃಷಿ ಎಚ್ಚರಿಕೆಗಳು",
    "Weather forecasts and alerts important for sowing, irrigation and harvesting.": "ಬಿತ್ತನೆ, ನೀರಾವರಿ ಮತ್ತು ಕೊಯ್ಲಿಗೆ ಮುಖ್ಯವಾದ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು.",
    "7-Day Forecast": "7 ದಿನಗಳ ಮುನ್ಸೂಚನೆ",
    "Hourly Forecast": "ಗಂಟೆಯ ಮುನ್ಸೂಚನೆ",
    "Current Weather": "ಪ್ರಸ್ತುತ ಹವಾಮಾನ",
    "Feels Like": "ಅನುಭವವಾಗುವ ತಾಪಮಾನ",
    "Temperature": "ತಾಪಮಾನ",
    "Humidity": "ಆರ್ದ್ರತೆ (ತೇವಾಂಶ)",
    "Wind Speed": "ಗಾಳಿಯ ವೇಗ",
    "Wind Direction": "ಗಾಳಿಯ ದಿಕ್ಕು",
    "Rainfall": "ಮಳೆ ಪ್ರಮಾಣ",
    "Precipitation": "ಮಳೆ",
    "Rain Probability": "ಮಳೆಯ ಸಾಧ್ಯತೆ",
    "Chance of Rain": "ಮಳೆಯ ಸಂಭವನೀಯತೆ",
    "UV Index": "UV ಸೂಚ್ಯಂಕ",
    "Pressure": "ವಾಯು ಒತ್ತಡ",
    "Visibility": "ದೃಷ್ಟಿ ಗೋಚರತೆ",
    "Cloud Cover": "ಮೋಡ ಕವಿದ ಪ್ರಮಾಣ",
    "Dew Point": "ಇಬ್ಬನಿ ಬಿಂದು",
    "Sunrise": "ಸೂರ್ಯೋದಯ",
    "Sunset": "ಸೂರ್ಯಾಸ್ತ",
    "Clear Sky": "ಸ್ಪಷ್ಟ ಆಕಾಶ",
    "Clear sky": "ಸ್ಪಷ್ಟ ಆಕಾಶ",
    "Sunny": "ಬಿಸಿಲು",
    "Mainly clear": "ಹೆಚ್ಚಾಗಿ ಸ್ಪಷ್ಟ ಆಕಾಶ",
    "Partly cloudy": "ಭಾಗಶಃ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Partly Cloudy": "ಭಾಗಶಃ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Overcast": "ದಟ್ಟ ಮೋಡ",
    "Cloudy": "ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Fog": "ಮಂಜು",
    "Drizzle": "ತುಂತುರು ಮಳೆ",
    "Light drizzle": "ಲಘು ತುಂತುರು ಮಳೆ",
    "Light rain": "ಲಘು ಮಳೆ",
    "Moderate rain": "ಸಾಧಾರಣ ಮಳೆ",
    "Heavy rain": "ಭಾರೀ ಮಳೆ",
    "Rain showers": "ಮಳೆ ಸಿಂಚನ",
    "Thunderstorm": "ಗುಡುಗು ಸಹಿತ ಮಳೆ",
    "Farming Advisory": "ಕೃಷಿ ಸಲಹೆ",
    "Spray Advisory": "ಸಿಂಪಡಣೆ ಸಲಹೆ",
    "Irrigation Advisory": "ನೀರಾವರಿ ಸಲಹೆ",
    "Harvest Advisory": "ಕೊಯ್ಲು ಸಲಹೆ",
    "Favorable for spraying": "ಸಿಂಪಡಣೆಗೆ ಅನುಕೂಲಕರ",
    "Avoid spraying": "ಸಿಂಪಡಣೆ ತಪ್ಪಿಸಿ",
    "Ideal for irrigation": "ನೀರಾವರಿಗೆ ಸೂಕ್ತ",
    "Delay irrigation": "ನೀರಾವರಿ ಮುಂದೂಡಿ",
    "Search city, town, or district...": "ನಗರ, ಪಟ್ಟಣ ಅಥವಾ ಜಿಲ್ಲೆ ಹುಡುಕಿ...",
    "Search location...": "ಸ್ಥಳವನ್ನು ಹುಡುಕಿ...",
    "Use My Location": "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ",
    "Agriculture News": "ಕೃಷಿ ಸುದ್ದಿಗಳು",
    "Agriculture News & Alerts": "ಕೃಷಿ ಸುದ್ದಿಗಳು ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು",
    "Live Government & Departmental Portal": "ನೇರ ಸರ್ಕಾರಿ ಮತ್ತು ಇಲಾಖಾ ಪೋರ್ಟಲ್",
    "Official government releases, sudden market & price changes (Sugarcane FRP & MSP), newly launched schemes for irrigation pipes, motors & solar pumps, and departmental advisories.": "ಅಧಿಕೃತ ಸರ್ಕಾರಿ ಪ್ರಕಟಣೆಗಳು, ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಬೆಲೆ ಬದಲಾವಣೆಗಳು (ಕಬ್ಬು FRP & MSP), ನೀರಾವರಿ ಪೈಪ್, ಮೋಟಾರ್ ಮತ್ತು ಸೌರ ಪಂಪ್‌ಗಳ ಹೊಸ ಯೋಜನೆಗಳು ಮತ್ತು ಇಲಾಖಾ ಸಲಹೆಗಳು.",
    "Live Feed Connected": "ನೇರ ಸುದ್ದಿ ಸಂಪರ್ಕಗೊಂಡಿದೆ",
    "Official Government of Karnataka & Central Ministry Publications": "ಕರ್ನಾಟಕ ಸರ್ಕಾರ ಮತ್ತು ಕೇಂದ್ರ ಕೃಷಿ ಸಚಿವಾಲಯದ ಅಧಿಕೃತ ಪ್ರಕಟಣೆಗಳು",
    "Updates": "ನವೀಕರಣಗಳು",
    "AGRICULTURE NEWS WIRE": "ಕೃಷಿ ಸುದ್ದಿ ವಾಹಿನಿ",
    "Connecting to live Agriculture News Wire…": "ನೇರ ಕೃಷಿ ಸುದ್ದಿ ವಾಹಿನಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…",
    "Latest Official Government Publications & Newly Launched Schemes": "ಇತ್ತೀಚಿನ ಅಧಿಕೃತ ಸರ್ಕಾರಿ ಪ್ರಕಟಣೆಗಳು ಮತ್ತು ಹೊಸ ಯೋಜನೆಗಳು",
    "Loading published updates…": "ಪ್ರಕಟಿತ ಮಾಹಿತಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
    "Authorized Department Releases": "ಅಧಿಕೃತ ಇಲಾಖಾ ಪ್ರಕಟಣೆಗಳು",
    "Loading Agriculture News": "ಕೃಷಿ ಸುದ್ದಿಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ",
    "Connecting to live department publications…": "ಇಲಾಖಾ ಪ್ರಕಟಣೆಗಳಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…",
    "Agriculture news is currently unavailable.": "ಕೃಷಿ ಸುದ್ದಿಗಳು ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ.",
    "URGENT UPDATE": "ತುರ್ತು ಮಾಹಿತಿ",
    "Government Scheme": "ಸರ್ಕಾರಿ ಯೋಜನೆ",
    "ADVISORY": "ಸಲಹೆ",
    "Official Publication": "ಅಧಿಕೃತ ಪ್ರಕಟಣೆ",
    "Agriculture Dept": "ಕೃಷಿ ಇಲಾಖೆ",

    /* ============================================================
       MODULE 5: Disease Detector
       ============================================================ */
    "Disease Detector": "ರೋಗ ಪತ್ತೆ",
    "Plant Disease Detection": "ಸಸ್ಯ ರೋಗ ಪತ್ತೆ",
    "Crop Recommendation": "ಬೆಳೆ ಶಿಫಾರಸು",
    "Fertilizer & Treatment Guide": "ರಸಗೊಬ್ಬರ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಮಾರ್ಗದರ್ಶಿ",
    "Farmer Marketplace": "ರೈತರ ಮಾರುಕಟ್ಟೆ",
    "Agronomic Advisory & Decision Support": "ಕೃಷಿ ಸಲಹೆ ಮತ್ತು ನಿರ್ಧಾರ ಬೆಂಬಲ",
    "Plant & Crop": "ಸಸ್ಯ ಮತ್ತು ಬೆಳೆ",
    "Disease Detection Platform": "ರೋಗ ಪತ್ತೆ ವೇದಿಕೆ",
    "AI-assisted decision-support platform to diagnose crop leaf pathology and receive ICAR recommended management practices across all Indian states and crops.": "ಬೆಳೆಯ ಎಲೆ ರೋಗಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಲು ಮತ್ತು ಭಾರತದ ಎಲ್ಲಾ ಬೆಳೆಗಳಿಗೆ ICAR ಶಿಫಾರಿತ ಚಿಕಿತ್ಸಾ ಕ್ರಮಗಳನ್ನು ಪಡೆಯಲು AI ಆಧಾರಿತ ಕೃಷಿ ವೇದಿಕೆ.",
    "Healthy Plants": "ಆರೋಗ್ಯಕರ ಸಸ್ಯಗಳು",
    "Prosperous Farmers": "ಸಮೃದ್ಧ ರೈತರು",
    "AI Plant Pathology Clinic": "AI ಸಸ್ಯ ರೋಗ ಚಿಕಿತ್ಸಾ ಕೇಂದ್ರ",
    "Select Crop / Plant": "ಬೆಳೆ / ಸಸ್ಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    "Search or select any plant variety": "ಯಾವುದೇ ಸಸ್ಯ ತಳಿಯನ್ನು ಹುಡುಕಿ ಅಥವಾ ಆಯ್ಕೆಮಾಡಿ",
    "Popular Indian Crops & Plants": "ಜನಪ್ರಿಯ ಭಾರತೀಯ ಬೆಳೆಗಳು ಮತ್ತು ಸಸ್ಯಗಳು",
    "Photo 1: Primary Part *": "ಫೋಟೋ 1: ಮುಖ್ಯ ಭಾಗ *",
    "Upload close-up of leaf, stem, or fruit": "ಎಲೆ, ಕಾಂಡ ಅಥವಾ ಹಣ್ಣಿನ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
    "Drag & drop photo 1 here": "ಫೋಟೋ 1 ಅನ್ನು ಇಲ್ಲಿ ಡ್ರಾಗ್ ಮಾಡಿ ಬಿಡಿ",
    "Photo 2: Secondary Part (Optional)": "ಫೋಟೋ 2: ಎರಡನೇ ಭಾಗ (ಐಚ್ಛಿಕ)",
    "Upload second photo (underside, stem, root, fruit)": "ಎರಡನೇ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ (ಎಲೆ ಕೆಳಭಾಗ, ಕಾಂಡ, ಬೇರು, ಹಣ್ಣು)",
    "Drag & drop photo 2 here": "ಫೋಟೋ 2 ಅನ್ನು ಇಲ್ಲಿ ಡ್ರಾಗ್ ಮಾಡಿ ಬಿಡಿ",
    "or click to choose file": "ಅಥವಾ ಫೈಲ್ ಆಯ್ಕೆ ಮಾಡಲು ಕ್ಲಿಕ್ ಮಾಡಿ",
    "Upload Photo": "ಫೋಟೋ ಅಪ್‌ಲೋಡ್",
    "Take Photo": "ಫೋಟೋ ತೆಗೆಯಿರಿ",
    "Capture": "ಕ್ಲಿಕ್ ಮಾಡಿ",
    "Photo 1 (Required) • Max 5MB": "ಫೋಟೋ 1 (ಕಡ್ಡಾಯ) • ಗರಿಷ್ಠ 5MB",
    "Photo 2 (Optional) • Max 5MB": "ಫೋಟೋ 2 (ಐಚ್ಛಿಕ) • ಗರಿಷ್ಠ 5MB",
    "Analyze Plant & Detect Disease": "ಸಸ್ಯವನ್ನು ವಿಶ್ಲೇಷಿಸಿ ಮತ್ತು ರೋಗ ಪತ್ತೆಹಚ್ಚಿ",
    "Analyzing...": "ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...",
    "Diagnosis Result": "ರೋಗ ಪತ್ತೆ ಫಲಿತಾಂಶ",
    "Detected Disease": "ಪತ್ತೆಯಾದ ರೋಗ",
    "Detected Condition": "ಪತ್ತೆಯಾದ ಸ್ಥಿತಿ",
    "Healthy Crop": "ಆರೋಗ್ಯಕರ ಬೆಳೆ",
    "Confidence": "ವಿಶ್ವಾಸಾರ್ಹತೆ",
    "Severity": "ತೀವ್ರತೆ",
    "Symptoms": "ರೋಗದ ಲಕ್ಷಣಗಳು",
    "Cause": "ರೋಗದ ಕಾರಣ",
    "Chemical Treatment": "ರಾಸಾಯನಿಕ ಚಿಕಿತ್ಸೆ",
    "Organic Treatment": "ಸಾವಯವ ಚಿಕಿತ್ಸೆ",
    "Cultural Prevention": "ಮುನ್ನೆಚ್ಚರಿಕೆ ಮತ್ತು ತಡೆ ಕ್ರಮಗಳು",
    "Prevention": "ತಡೆಗಟ್ಟುವಿಕೆ",
    "Recommended Treatment": "ಶಿಫಾರಸು ಮಾಡಲಾದ ಚಿಕಿತ್ಸೆ",
    "Recent Scans": "ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್‌ಗಳು",
    "Scan History": "ಸ್ಕ್ಯಾನ್ ಇತಿಹಾಸ",
    "No scans yet": "ಇನ್ನೂ ಯಾವುದೇ ಸ್ಕ್ಯಾನ್‌ಗಳಿಲ್ಲ",
    "Disease Catalog": "ರೋಗಗಳ ಪಟ್ಟಿ",
    "Scientific Name": "ವೈಜ್ಞಾನಿಕ ಹೆಸರು",
    "Tomato": "ಟೊಮೇಟೊ",
    "Potato": "ಆಲೂಗಡ್ಡೆ",
    "Rice": "ಭತ್ತ",
    "Maize": "ಮೆಕ್ಕೆಜೋಳ",
    "Mango": "ಮಾವು",
    "Chili": "ಮೆಣಸಿನಕಾಯಿ",
    "Cotton": "ಹತ್ತಿ",
    "Rose": "ಗುಲಾಬಿ",
    "Sugarcane": "ಕಬ್ಬು",
    "Wheat": "ಗೋಧಿ",

    /* ============================================================
       MODULE 6: Personal Advisory System
       ============================================================ */
    "Personal Advisory": "ವೈಯಕ್ತಿಕ ಸಲಹೆ",
    "Personal Advisory System": "ವೈಯಕ್ತಿಕ ಕೃಷಿ ಸಲಹಾ ವ್ಯವಸ್ಥೆ",
    "My Advisory Plans": "ನನ್ನ ಸಲಹಾ ಯೋಜನೆಗಳು",
    "Advisory Plan Request": "ಸಲಹಾ ಯೋಜನೆ ವಿನಂತಿ",
    "Advisory Plan Details": "ಸಲಹಾ ಯೋಜನೆ ವಿವರಗಳು",
    "Your crop, location and officer guidance history": "ನಿಮ್ಮ ಬೆಳೆ, ಸ್ಥಳ ಮತ್ತು ಅಧಿಕಾರಿ ಮಾರ್ಗದರ್ಶನ ಇತಿಹಾಸ",
    "Create Advisory Plan": "ಸಲಹಾ ಯೋಜನೆ ರಚಿಸಿ",
    "New Advisory": "ಹೊಸ ಸಲಹೆ",
    "New Advisory Request": "ಹೊಸ ಸಲಹಾ ವಿನಂತಿ",
    "Request Advisory": "ಸಲಹೆ ಕೇಳಿ",
    "Request Officer Review": "ಅಧಿಕಾರಿ ಪರಿಶೀಲನೆಗೆ ವಿನಂತಿಸಿ",
    "Request Officer": "ಅಧಿಕಾರಿಯನ್ನು ಕೋರಿ",
    "Officer Guidance": "ಅಧಿಕಾರಿ ಮಾರ್ಗದರ್ಶನ",
    "AI Advisory": "AI ಕೃಷಿ ಸಲಹೆ",
    "Soil Type": "ಮಣ್ಣಿನ ಪ್ರಕಾರ",
    "Water Supply": "ನೀರಿನ ಲಭ್ಯತೆ",
    "Irrigation Source": "ನೀರಾವರಿ ಮೂಲ",
    "Irrigation Method": "ನೀರಾವರಿ ವಿಧಾನ",
    "Season": "ಹಂಗಾಮು (ಋತು)",
    "Sowing Date": "ಬಿತ್ತನೆ ದಿನಾಂಕ",
    "Planting Date": "ನಾಟಿ ದಿನಾಂಕ",
    "Start Date": "ಆರಂಭಿಕ ದಿನಾಂಕ",
    "Update Start Date": "ಆರಂಭಿಕ ದಿನಾಂಕ ನವೀಕರಿಸಿ",
    "Farm Size": "ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ",
    "Plot Area": "ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ",
    "Current Stage": "ಪ್ರಸ್ತುತ ಹಂತ",
    "Growth Stage": "ಬೆಳವಣಿಗೆ ಹಂತ",
    "Tasks": "ಕೆಲಸಗಳು",
    "Task Checklist": "ಕೆಲಸಗಳ ಪಟ್ಟಿ",
    "Upcoming Tasks": "ಮುಂದಿನ ಕೆಲಸಗಳು",
    "Completed Tasks": "ಪೂರ್ಣಗೊಂಡ ಕೆಲಸಗಳು",
    "Pending Tasks": "ಬಾಕಿ ಕೆಲಸಗಳು",
    "Alerts": "ಎಚ್ಚರಿಕೆಗಳು",
    "Active Alerts": "ಸಕ್ರಿಯ ಎಚ್ಚರಿಕೆಗಳು",
    "Weather Alerts": "ಹವಾಮಾನ ಎಚ್ಚರಿಕೆಗಳು",
    "Acknowledge": "ದೃಢೀಕರಿಸಿ",
    "Acknowledged": "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    "Follow-up": "ಅನುಸರಣೆ",
    "Follow-ups": "ಅನುಸರಣೆಗಳು",
    "Add Follow-up": "ಅನುಸರಣೆ ಸೇರಿಸಿ",
    "Refresh Weather": "ಹವಾಮಾನ ನವೀಕರಿಸಿ",
    "Mark Resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ",
    "No advisory plans yet": "ಇನ್ನೂ ಯಾವುದೇ ಸಲಹಾ ಯೋಜನೆಗಳಿಲ್ಲ",
    "Upload Soil Photo": "ಮಣ್ಣಿನ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
    "Advisory Summary": "ಸಲಹಾ ಸಾರಾಂಶ",
    "Recommendations": "ಶಿಫಾರಸುಗಳು",
    "Progress": "ಪ್ರಗತಿ",
    "Activity Log": "ಚಟುವಟಿಕೆ ದಾಖಲೆ",
    "Data Sources": "ಮಾಹಿತಿ ಮೂಲಗಳು",
    "Save Advisory": "ಸಲಹೆ ಉಳಿಸಿ",
    "Kharif": "ಮುಂಗಾರು (Kharif)",
    "Rabi": "ಹಿಂಗಾರು (Rabi)",
    "Zaid": "ಬೇಸಿಗೆ (Zaid)",
    "Summer": "ಬೇಸಿಗೆ",
    "Black Soil": "ಕಪ್ಪು ಮಣ್ಣು",
    "Red Soil": "ಕೆಂಪು ಮಣ್ಣು",
    "Loamy Soil": "ಗೋಡು ಮಣ್ಣು",
    "Alluvial Soil": "ಮೆಕ್ಕಲು ಮಣ್ಣು",
    "Laterite Soil": "ಲ್ಯಾಟರೈಟ್ ಮಣ್ಣು",
    "Clay Loam": "ಜೇಡಿ ಗೋಡು ಮಣ್ಣು",
    "Sandy Loam": "ಮರಳು ಗೋಡು ಮಣ್ಣು",
    "Red Sandy Loam": "ಕೆಂಪು ಮರಳು ಗೋಡು ಮಣ್ಣು",
    "Borewell": "ಕೊಳವೆ ಬಾವಿ",
    "Canal": "ಕಾಲುವೆ",
    "Open Well": "ತೆರೆದ ಬಾವಿ",
    "Rainfed": "ಮಳೆಯಾಶ್ರಿತ",
    "Drip Irrigation": "ಹನಿ ನೀರಾವರಿ",
    "Sprinkler Irrigation": "ತುಂತುರು ನೀರಾವರಿ",
    "Flood Irrigation": "ಹರಿವು ನೀರಾವರಿ",

    /* Crops (shared fallback for dynamic cards/lists) */
    "Paddy": "ಭತ್ತ",
    "Paddy / Rice": "ಭತ್ತ (ಅಕ್ಕಿ)",
    "Groundnut": "ಕಡಲೆಕಾಯಿ",
    "Soybean": "ಸೋಯಾಬೀನ್",
    "Chickpea": "ಕಡಲೆ",
    "Bengal Gram": "ಕಡಲೆ",
    "Red Gram": "ತೊಗರಿ",
    "Toor Dal": "ತೊಗರಿ ಬೇಳೆ",
    "Green Gram": "ಹೆಸರುಕಾಳು",
    "Black Gram": "ಉದ್ದಿನಕಾಳು",
    "Ragi": "ರಾಗಿ",
    "Jowar": "ಜೋಳ",
    "Bajra": "ಸಜ್ಜೆ",
    "Onion": "ಈರುಳ್ಳಿ",
    "Garlic": "ಬೆಳ್ಳುಳ್ಳಿ",
    "Ginger": "ಶುಂಠಿ",
    "Turmeric": "ಅರಿಶಿನ",
    "Byadgi Chilli": "ಬ್ಯಾಡಗಿ ಮೆಣಸಿನಕಾಯಿ",
    "Chilli": "ಮೆಣಸಿನಕಾಯಿ",
    "Banana": "ಬಾಳೆ",
    "Pomegranate": "ದಾಳಿಂಬೆ",
    "Grapes": "ದ್ರಾಕ್ಷಿ",
    "Arecanut": "ಅಡಿಕೆ",
    "Coconut": "ತೆಂಗು",
    "Coffee": "ಕಾಫಿ",
    "Black Pepper": "ಕರಿ ಮೆಣಸು",
    "Cardamom": "ಏಲಕ್ಕಿ",
    "Sunflower": "ಸೂರ್ಯಕಾಂತಿ",
    "Mustard": "ಸಾಸಿವೆ",
    "Sesame": "ಎಳ್ಳು",
    "Safflower": "ಕುಸುಬಿ",
    "Brinjal": "ಬದನೆಕಾಯಿ",
    "Okra": "ಬೆಂಡೆಕಾಯಿ",
    "Cabbage": "ಎಲೆಕೋಸು",
    "Cauliflower": "ಹೂಕೋಸು",
    "Carrot": "ಕ್ಯಾರೆಟ್",
    "Cucumber": "ಸೌತೆಕಾಯಿ",
    "Papaya": "ಪಪ್ಪಾಯಿ",
    "Guava": "ಸೀಬೆಹಣ್ಣು",
    "Watermelon": "ಕಲ್ಲಂಗಡಿ",
    "Apple": "ಸೇಬು",
    "Sapota": "ಸಪೋಟ",

    /* Karnataka Districts */
    "Bagalkote": "ಬಾಗಲಕೋಟೆ",
    "Bagalkot": "ಬಾಗಲಕೋಟೆ",
    "Ballari": "ಬಳ್ಳಾರಿ",
    "Bellary": "ಬಳ್ಳಾರಿ",
    "Belagavi": "ಬೆಳಗಾವಿ",
    "Bengaluru": "ಬೆಂಗಳೂರು",
    "Bangalore": "ಬೆಂಗಳೂರು",
    "Bidar": "ಬೀದರ್",
    "Chamarajanagar": "ಚಾಮರಾಜನಗರ",
    "Chikkaballapura": "ಚಿಕ್ಕಬಳ್ಳಾಪುರ",
    "Chikkamagaluru": "ಚಿಕ್ಕಮಗಳೂರು",
    "Chitradurga": "ಚಿತ್ರದುರ್ಗ",
    "Dakshina Kannada": "ದಕ್ಷಿಣ ಕನ್ನಡ",
    "Davanagere": "ದಾವಣಗೆರೆ",
    "Dharwad": "ಧಾರವಾಡ",
    "Gadag": "ಗದಗ",
    "Hassan": "ಹಾಸನ",
    "Haveri": "ಹಾವೇರಿ",
    "Kalaburagi": "ಕಲಬುರಗಿ",
    "Kodagu": "ಕೊಡಗು",
    "Kolar": "ಕೋಲಾರ",
    "Koppal": "ಕೊಪ್ಪಳ",
    "Mandya": "ಮಂಡ್ಯ",
    "Mysuru": "ಮೈಸೂರು",
    "Mysore": "ಮೈಸೂರು",
    "Raichur": "ರಾಯಚೂರು",
    "Ramanagara": "ರಾಮನಗರ",
    "Shivamogga": "ಶಿವಮೊಗ್ಗ",
    "Tumakuru": "ತುಮಕೂರು",
    "Udupi": "ಉಡುಪಿ",
    "Uttara Kannada": "ಉತ್ತರ ಕನ್ನಡ",
    "Vijayapura": "ವಿಜಯಪುರ",
    "Yadgir": "ಯಾದಗಿರಿ",
    "Karnataka": "ಕರ್ನಾಟಕ"
  };

  /* Partial phrase / pattern replacements for dynamic sentences */
  const PARTIAL_KN = [
    ["APMC Yard", "APMC ಮಂಡಿ"],
    ["Grade-A Table Quality", "ಗ್ರೇಡ್-A ಉತ್ತಮ ಗುಣಮಟ್ಟ"],
    ["Rates -", "ದರಗಳು -"],
    ["(Hist: Yesterday)", "(ಇತಿಹಾಸ: ನಿನ್ನೆ)"],
    ["(Hist: 1 Week Ago)", "(ಇತಿಹಾಸ: 1 ವಾರದ ಹಿಂದೆ)"],
    ["(Hist: 1 Month Ago)", "(ಇತಿಹಾಸ: 1 ತಿಂಗಳ ಹಿಂದೆ)"],
    ["(Hist: 1 Year Ago)", "(ಇತಿಹಾಸ: 1 ವರ್ಷದ ಹಿಂದೆ)"],
    ["Showing ", "ತೋರಿಸಲಾಗುತ್ತಿದೆ: "],
    ["updates from official department publications and newly launched schemes.", "ಅಧಿಕೃತ ಇಲಾಖಾ ಪ್ರಕಟಣೆಗಳು ಮತ್ತು ಹೊಸ ಯೋಜನೆಗಳ ನವೀಕರಣಗಳು."],
    ["Search official news, sugarcane price, irrigation pipes, motors, solar pumps, schemes…", "ಅಧಿಕೃತ ಸುದ್ದಿ, ಕಬ್ಬು ದರ, ನೀರಾವರಿ ಪೈಪ್, ಮೋಟಾರ್, ಸೌರ ಪಂಪ್, ಯೋಜನೆ ಹುಡುಕಿ…"],
    ["Search any plant (e.g. Tomato, Rice, Mango, Rose, Cotton...)", "ಯಾವುದೇ ಸಸ್ಯವನ್ನು ಹುಡುಕಿ (ಉದಾ: ಟೊಮೇಟೊ, ಭತ್ತ, ಮಾವು, ಗುಲಾಬಿ, ಹತ್ತಿ...)"],
    ["Clear Crop / Plant Photos Only", "ಸ್ಪಷ್ಟ ಬೆಳೆ / ಸಸ್ಯ ಫೋಟೋಗಳು ಮಾತ್ರ"],
    ["min ago", "ನಿಮಿಷಗಳ ಹಿಂದೆ"],
    ["mins ago", "ನಿಮಿಷಗಳ ಹಿಂದೆ"],
    ["hour ago", "ಗಂಟೆ ಹಿಂದೆ"],
    ["hours ago", "ಗಂಟೆಗಳ ಹಿಂದೆ"],
    ["day ago", "ದಿನದ ಹಿಂದೆ"],
    ["days ago", "ದಿನಗಳ ಹಿಂದೆ"],
    ["just now", "ಈಗ ತಾನೇ"],
    ["per quintal", "ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್‌ಗೆ"],
    ["/ Quintal", "/ ಕ್ವಿಂಟಾಲ್"],
    ["/ Tonne", "/ ಟನ್"],
    ["/ acre", "/ ಎಕರೆ"],
    ["/ ha", "/ ha"],
    ["Subsidy", "ಸಬ್ಸಿಡಿ"],
    ["Scheme", "ಯೋಜನೆ"],
    ["Official", "ಅಧಿಕೃತ"],
    ["Department", "ಇಲಾಖೆ"],
    ["Irrigation", "ನೀರಾವರಿ"],
    ["Forecast", "ಮುನ್ಸೂಚನೆ"],
    ["Humidity", "ಆರ್ದ್ರತೆ"],
    ["Temperature", "ತಾಪಮಾನ"],
    ["Rainfall", "ಮಳೆ"],
    ["Wind", "ಗಾಳಿ"],
    ["Confidence", "ವಿಶ್ವಾಸಾರ್ಹತೆ"],
    ["Severity", "ತೀವ್ರತೆ"],
    ["Symptoms", "ಲಕ್ಷಣಗಳು"],
    ["Treatment", "ಚಿಕಿತ್ಸೆ"],
    ["Prevention", "ತಡೆಗಟ್ಟುವಿಕೆ"],
    ["Advisory", "ಸಲಹೆ"],
    ["Recommendation", "ಶಿಫಾರಸು"],
    ["Alerts", "ಎಚ್ಚರಿಕೆಗಳು"],
    ["Tasks", "ಕೆಲಸಗಳು"],
    ["Loading", "ಲೋಡ್ ಆಗುತ್ತಿದೆ"],
    ["Search", "ಹುಡುಕಿ"],
    ["Refresh", "ರಿಫ್ರೆಶ್"],
    ["Upload", "ಅಪ್‌ಲೋಡ್"],
    ["Download", "ಡೌನ್‌ಲೋಡ್"],
    ["Details", "ವಿವರಗಳು"],
    ["View", "ನೋಡಿ"],
    ["Submit", "ಸಲ್ಲಿಸಿ"],
    ["Cancel", "ರದ್ದುಮಾಡಿ"],
    ["Close", "ಮುಚ್ಚಿ"],
    ["January", "ಜನವರಿ"], ["February", "ಫೆಬ್ರವರಿ"], ["March", "ಮಾರ್ಚ್"],
    ["April", "ಏಪ್ರಿಲ್"], ["May", "ಮೇ"], ["June", "ಜೂನ್"],
    ["July", "ಜುಲೈ"], ["August", "ಆಗಸ್ಟ್"], ["September", "ಸೆಪ್ಟೆಂಬರ್"],
    ["October", "ಅಕ್ಟೋಬರ್"], ["November", "ನವೆಂಬರ್"], ["December", "ಡಿಸೆಂಬರ್"],
    ["Monday", "ಸೋಮವಾರ"], ["Tuesday", "ಮಂಗಳವಾರ"], ["Wednesday", "ಬುಧವಾರ"],
    ["Thursday", "ಗುರುವಾರ"], ["Friday", "ಶುಕ್ರವಾರ"], ["Saturday", "ಶನಿವಾರ"], ["Sunday", "ಭಾನುವಾರ"],
    ["Mon", "ಸೋಮ"], ["Tue", "ಮಂಗಳ"], ["Wed", "ಬುಧ"], ["Thu", "ಗುರು"], ["Fri", "ಶುಕ್ರ"], ["Sat", "ಶನಿ"], ["Sun", "ಭಾನು"]
  ];

  /* Sort exact keys once (case-insensitive map) */
  const EXACT_LOWER = new Map();
  Object.keys(EXACT_KN).forEach((k) => {
    EXACT_LOWER.set(k.toLowerCase(), EXACT_KN[k]);
  });

  /* Safe regexes for dynamic standalone words (avoid touching chemical formulas/IDs) */
  const SAFE_WORD_KN = {
    "Days": "ದಿನಗಳು", "days": "ದಿನಗಳು", "day": "ದಿನ",
    "Hours": "ಗಂಟೆಗಳು", "hours": "ಗಂಟೆಗಳು",
    "Weeks": "ವಾರಗಳು", "weeks": "ವಾರಗಳು",
    "Months": "ತಿಂಗಳು", "months": "ತಿಂಗಳು",
    "Acres": "ಎಕರೆ", "acres": "ಎಕರೆ", "acre": "ಎಕರೆ",
    "Hectares": "ಹೆಕ್ಟೇರ್", "hectares": "ಹೆಕ್ಟೇರ್",
    "Quintals": "ಕ್ವಿಂಟಾಲ್", "quintals": "ಕ್ವಿಂಟಾಲ್", "quintal": "ಕ್ವಿಂಟಾಲ್",
    "Tonne": "ಟನ್", "Tonnes": "ಟನ್", "tonnes": "ಟನ್",
    "Bags": "ಚೀಲಗಳು", "bags": "ಚೀಲಗಳು",
    "Plants": "ಸಸ್ಯಗಳು", "plants": "ಸಸ್ಯಗಳು",
    "Crops": "ಬೆಳೆಗಳು", "crops": "ಬೆಳೆಗಳು",
    "Crop": "ಬೆಳೆ", "crop": "ಬೆಳೆ",
    "Farmers": "ರೈತರು", "farmers": "ರೈತರು",
    "Farmer": "ರೈತ", "farmer": "ರೈತ",
    "Officer": "ಅಧಿಕಾರಿ", "officer": "ಅಧಿಕಾರಿ",
    "Market": "ಮಾರುಕಟ್ಟೆ", "Markets": "ಮಾರುಕಟ್ಟೆಗಳು",
    "Price": "ದರ", "Prices": "ದರಗಳು", "price": "ದರ", "prices": "ದರಗಳು",
    "Rate": "ದರ", "Rates": "ದರಗಳು",
    "Disease": "ರೋಗ", "Diseases": "ರೋಗಗಳು",
    "Healthy": "ಆರೋಗ್ಯಕರ",
    "Rain": "ಮಳೆ", "rain": "ಮಳೆ",
    "Soil": "ಮಣ್ಣು", "soil": "ಮಣ್ಣು",
    "Water": "ನೀರು", "water": "ನೀರು",
    "Seed": "ಬೀಜ", "Seeds": "ಬೀಜಗಳು",
    "News": "ಸುದ್ದಿ",
    "Alerts": "ಎಚ್ಚರಿಕೆಗಳು", "Alert": "ಎಚ್ಚರಿಕೆ"
  };

  function translateStringToKn(raw) {
    if (!raw) return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    // Skip strings that are purely numeric/symbols/URLs/emails
    if (/^[\d\s₹.,:%+\-/()•|—–#@!?]+$/.test(trimmed)) return raw;
    if (/^https?:\/\//i.test(trimmed) || /^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(trimmed)) return raw;
    // Skip strings already predominantly Kannada (> 50% Kannada chars)
    const knCount = (trimmed.match(/[\u0C80-\u0CFF]/g) || []).length;
    const enCount = (trimmed.match(/[A-Za-z]/g) || []).length;
    if (knCount > 0 && knCount >= enCount) return raw;

    // 1. Exact lookup
    const exact = EXACT_KN[trimmed] || EXACT_LOWER.get(trimmed.toLowerCase());
    if (exact) {
      return raw.replace(trimmed, exact);
    }

    // 2. Partial phrase replacements
    let out = raw;
    for (let i = 0; i < PARTIAL_KN.length; i++) {
      const [en, kn] = PARTIAL_KN[i];
      if (out.indexOf(en) !== -1) {
        out = out.split(en).join(kn);
      }
    }

    // 3. Safe standalone word matches (skip acronyms/chemical symbols)
    out = out.replace(/\b[A-Za-z]+\b/g, (w) => {
      if (w.length <= 2) return w; // preserve abbreviations/formulas like pH, EC, RH, N, P, K
      if (SAFE_WORD_KN[w]) return SAFE_WORD_KN[w];
      const exactW = EXACT_KN[w];
      if (exactW) return exactW;
      return w;
    });

    return out;
  }

  /* ------------------------------------------------------------
     Subtree Translator & Exact English Restorer
     ------------------------------------------------------------ */
  let mutating = false;

  function formatForLang(orig, lang) {
    if (!orig || !orig.trim()) return orig;
    if (lang === "en") {
      // Pure English: remove any baked-in Kannada parentheticals
      return stripKnForEn(orig);
    }
    const cleanEn = stripKnForEn(orig);
    const kn = translateStringToKn(cleanEn);
    if (lang === "kn") {
      return kn;
    }
    // lang === "both"
    if (!kn || kn === cleanEn || !_KN_CHAR_RE.test(kn)) {
      return orig;
    }
    if (orig.indexOf(kn) !== -1) return orig;
    const trimmedEn = cleanEn.trim();
    const trimmedKn = kn.trim();
    if (!trimmedEn || trimmedEn === trimmedKn) return trimmedKn || orig;
    if (trimmedEn.length > 44 || trimmedKn.length > 44 || trimmedEn.indexOf("\n") !== -1) {
      return trimmedEn + " | " + trimmedKn;
    }
    return trimmedEn + " / " + trimmedKn;
  }

  function shouldSkipElement(el) {
    if (!el || el.nodeType !== 1) return true;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.closest(".ag-lang-inline, .ag-fg-lang-toggle, [data-sa-no-i18n], #page-fertilizer, #page-cropmatch")) return true;
    if (el.classList && (el.classList.contains("fa-solid") || el.classList.contains("fa-regular") || el.classList.contains("fa-brands"))) return true;
    return false;
  }

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentElement;
    if (!parent || shouldSkipElement(parent)) return;
    const cur = node.nodeValue;
    if (!cur || !cur.trim()) return;

    if (!origTextMap.has(node)) {
      origTextMap.set(node, cur);
    }
    const orig = origTextMap.get(node);
    const next = formatForLang(orig, currentLang());
    if (next !== cur) {
      node.nodeValue = next;
    }
  }

  function restoreTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentElement;
    if (!parent || shouldSkipElement(parent)) return;
    if (origTextMap.has(node)) {
      const orig = origTextMap.get(node);
      const clean = stripKnForEn(orig);
      if (node.nodeValue !== clean) {
        node.nodeValue = clean;
      }
    } else if (node.nodeValue && _KN_CHAR_RE.test(node.nodeValue)) {
      const clean = stripKnForEn(node.nodeValue);
      if (clean !== node.nodeValue) {
        origTextMap.set(node, node.nodeValue);
        node.nodeValue = clean;
      }
    }
  }

  function translateAttrs(el) {
    if (!el || el.nodeType !== 1 || shouldSkipElement(el)) return;
    ["placeholder", "title", "aria-label"].forEach((attr) => {
      if (!el.hasAttribute(attr)) return;
      let saved = origAttrMap.get(el);
      if (!saved) {
        saved = {};
        origAttrMap.set(el, saved);
      }
      if (!(attr in saved)) {
        saved[attr] = el.getAttribute(attr);
      }
      const next = formatForLang(saved[attr], currentLang());
      if (next !== el.getAttribute(attr)) {
        el.setAttribute(attr, next);
      }
    });
  }

  function restoreAttrs(el) {
    if (!el || el.nodeType !== 1 || shouldSkipElement(el)) return;
    const saved = origAttrMap.get(el);
    if (!saved) return;
    Object.keys(saved).forEach((attr) => {
      const clean = stripKnForEn(saved[attr]);
      if (el.getAttribute(attr) !== clean) {
        el.setAttribute(attr, clean);
      }
    });
  }

  function walkSubtree(root, fnText, fnAttr) {
    if (!root) return;
    if (root.nodeType === 3) {
      fnText(root);
      return;
    }
    if (root.nodeType !== 1) return;
    if (fnText === translateTextNode && shouldSkipElement(root)) return;
    fnAttr(root);
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      null
    );
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 3) {
        fnText(node);
      } else if (node.nodeType === 1) {
        if (fnText === translateTextNode && shouldSkipElement(node)) continue;
        fnAttr(node);
      }
    }
  }

  function applyDomLanguage(lang) {
    mutating = true;
    try {
      const clean = normalizeLang(lang);
      document.documentElement.setAttribute("data-sa-lang", clean);
      document.body.classList.toggle("sa-lang-kn", clean === "kn");
      document.body.classList.toggle("sa-lang-both", clean === "both");
      TARGET_SELECTORS.forEach((sel) => {
        document.querySelectorAll(sel).forEach((el) => {
          if (clean === "kn" || clean === "both") {
            walkSubtree(el, translateTextNode, translateAttrs);
          } else {
            walkSubtree(el, restoreTextNode, restoreAttrs);
          }
        });
      });
    } finally {
      mutating = false;
    }
  }

  /* ------------------------------------------------------------
     Lightweight debounced MutationObserver for dynamic content
     ------------------------------------------------------------ */
  let obsTimer = null;
  let observer = null;

  function ensureObserver() {
    if (observer || typeof MutationObserver === "undefined") return;
    observer = new MutationObserver(() => {
      if (mutating) return;
      clearTimeout(obsTimer);
      obsTimer = setTimeout(() => {
        if (!mutating) {
          applyDomLanguage(currentLang());
        }
      }, 60);
    });
    const root = document.getElementById("pages") || document.body;
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    // Also watch body-level modals & toasts
    if (root !== document.body) {
      observer.observe(document.body, { childList: true, subtree: false });
    }
  }

  /* ------------------------------------------------------------
     Observer Callback Registry (for API re-fetching in modules)
     ------------------------------------------------------------ */
  const listeners = new Set();

  function onChange(cb) {
    if (typeof cb === "function") listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function addLangParam(url) {
    const l = currentLang();
    if (!url) return url;
    if (/[?&]lang=/.test(url)) {
      return url.replace(/([?&]lang=)[^&]*/i, "$1" + l);
    }
    const sep = url.indexOf("?") === -1 ? "?" : "&";
    return url + sep + "lang=" + l;
  }

  function apply(lang) {
    const clean = normalizeLang(lang);
    window.__saLang = clean;
    try { localStorage.setItem(STORAGE_KEY, clean); } catch (_) {}

    // Sync top-header common selector buttons
    const btnEn = document.getElementById("agLangEn");
    const btnKn = document.getElementById("agLangKn");
    const btnBoth = document.getElementById("agLangBoth");
    if (btnEn) btnEn.classList.toggle("active", clean === "en");
    if (btnKn) btnKn.classList.toggle("active", clean === "kn");
    if (btnBoth) btnBoth.classList.toggle("active", clean === "both");

    // Sync any inline module language toggles
    document.querySelectorAll("[data-fg-lang]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fgLang === clean);
    });

    ensureObserver();

    // Notify registered module refreshers (re-fetch ?lang=en|kn|both)
    listeners.forEach((cb) => {
      try { cb(clean); } catch (err) { console.warn("[saI18n listener]", err); }
    });

    // Apply DOM pass immediately + after microtasks for freshly rendered content
    applyDomLanguage(clean);
    setTimeout(() => applyDomLanguage(clean), 120);
    setTimeout(() => applyDomLanguage(clean), 450);
  }

  /* Export clean global helpers */
  window.saLang = currentLang;
  window.saIsKn = isKn;
  window.saIsBoth = isBoth;
  window.saIsEn = isEn;
  window.saT = t;
  window.saTL = tLine;
  window.saI18n = {
    VALID_LANGS,
    normalizeLang,
    getLang: currentLang,
    isKn,
    isBoth,
    isEn,
    t,
    tLine,
    stripKnForEn,
    apply,
    onChange,
    addLangParam,
    translateText: translateStringToKn,
    translateSubtree: (el) => {
      if (!el) return;
      mutating = true;
      try {
        if (isKn() || isBoth()) walkSubtree(el, translateTextNode, translateAttrs);
        else walkSubtree(el, restoreTextNode, restoreAttrs);
      } finally {
        mutating = false;
      }
    },
    refresh: () => applyDomLanguage(currentLang())
  };

  /* ------------------------------------------------------------
     Wrap window.api for ALL 10 modules (passes X-SA-Lang header,
     ?lang=en|kn|both on GET, and lang in JSON body on POST)
     ------------------------------------------------------------ */
  const LANG_AWARE_PREFIXES = [
    "/api/farmer/marketplace/listings",
    "/api/farmer/marketplace/cart",
    "/api/farmer/marketplace/orders",
    "/api/farmer/marketplace/my-purchase-requests",
    "/api/farmer/announcements",
    "/api/farmer/mandi/rates",
    "/api/farmer/agristore/market-prices",
    "/api/farmer/news",
    "/api/weather/forecast",
    "/api/farmer/disease/catalog",
    "/api/disease/catalog",
    "/api/farmer/disease/history",
    "/api/farmer/cropmatch/options",
    "/api/farmer/cropmatch",
    "/api/farmer/fertilizer/guide",
    "/api/farmer/fertilizer/analysis",
    "/api/farmer/fertilizer/timeline",
    "/api/community/conversations",
    "/api/farmer/advisories",
    "/api/farmer/home-overview",
    "/api/farmer/tasks"
  ];

  function installApiHook() {
    if (typeof window.api !== "function" || window.api.__saI18nWrapped) return;
    const origApi = window.api;
    const wrapped = function (path, options, retries) {
      let nextPath = path;
      const opts = (options && typeof options === "object") ? Object.assign({}, options) : {};
      const method = (opts.method ? String(opts.method) : "GET").toUpperCase();
      const lang = currentLang();
      opts.headers = Object.assign({}, opts.headers || {}, { "X-SA-Lang": lang });
      if (typeof path === "string") {
        const isTarget = LANG_AWARE_PREFIXES.some((pfx) => path.indexOf(pfx) === 0 || (path.indexOf(pfx) !== -1 && path.indexOf("http") === 0));
        if (isTarget) {
          nextPath = addLangParam(path);
          if (method === "POST" && typeof opts.body === "string") {
            try {
              const parsed = JSON.parse(opts.body);
              if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                parsed.lang = lang;
                opts.body = JSON.stringify(parsed);
              }
            } catch (_) {}
          }
        }
      }
      return origApi(nextPath, opts, retries);
    };
    wrapped.__saI18nWrapped = true;
    window.api = wrapped;
  }

  /* ------------------------------------------------------------
     Refresh currently visible module on language change
     ------------------------------------------------------------ */
  function refreshActiveModule() {
    const hash = (window.location.hash || "#home").replace(/^#/, "").split("?")[0];
    try {
      if (hash === "marketplace") {
        if (typeof window.refreshAgriStoreLang === "function") window.refreshAgriStoreLang();
        if (typeof window.loadMarketplace === "function") window.loadMarketplace();
        if (typeof window.loadAgriStoreMarketPrices === "function") window.loadAgriStoreMarketPrices(false);
      } else if (hash === "cropmatch") {
        if (typeof window.refreshCropMatchLang === "function") window.refreshCropMatchLang();
      } else if (hash === "fertilizer") {
        if (typeof window.refreshFertilizerGuideLang === "function") window.refreshFertilizerGuideLang();
      } else if (hash === "disease") {
        if (typeof window.dzLoadCatalog === "function") window.dzLoadCatalog(true);
      } else if (hash === "schemes" && typeof window.schemesFetchData === "function") {
        window.schemesFetchData();
      } else if (hash === "mandi") {
        if (typeof window.refreshApmcLivePricesLang === "function") window.refreshApmcLivePricesLang();
        if (typeof window.mandiFetchRates === "function") window.mandiFetchRates(false, true);
      } else if (hash === "news" && typeof window.saRefreshNews === "function") {
        window.saRefreshNews();
      } else if (hash === "weather" && typeof window.weatherInitPage === "function") {
        window.weatherInitPage();
      } else if (hash === "community_forum" && typeof window.maybeInitUnifiedCommunity === "function") {
        window.maybeInitUnifiedCommunity();
      } else if (hash === "advisory" && typeof window.maybeInitPersonalAdvisory === "function") {
        window.maybeInitPersonalAdvisory();
      }
    } catch (err) {
      console.warn("[saI18n refreshActiveModule]", err);
    }
  }

  installApiHook();

  /* Cross-tab language persistence sync */
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      const next = normalizeLang(e.newValue);
      if (next !== currentLang()) {
        if (typeof window.setFarmerLanguage === "function") {
          window.setFarmerLanguage(next, true);
        } else {
          apply(next);
        }
      }
    }
  });

  /* Auto-start observer and hashchange listener */
  window.addEventListener("hashchange", () => {
    const l = currentLang();
    setTimeout(() => applyDomLanguage(l), 150);
    setTimeout(() => applyDomLanguage(l), 600);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      installApiHook();
      ensureObserver();
      setTimeout(() => applyDomLanguage(currentLang()), 200);
      setTimeout(() => applyDomLanguage(currentLang()), 700);
    });
  } else {
    ensureObserver();
    setTimeout(() => applyDomLanguage(currentLang()), 200);
  }

  onChange(() => {
    setTimeout(refreshActiveModule, 40);
  });
})();
