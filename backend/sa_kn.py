# -*- coding: utf-8 -*-
"""
Smart Agriculture - Shared Backend Kannada Localization Module
==============================================================
Provides non-mutating deep-copy Kannada localizers for:
  1. Farmers Community and Advisory Forum
  2. APMC Market Rate and Intelligence
  3. Government Agriculture Schemes
  4. Weather and Agriculture News
  5. Disease Detector (Catalog & Detection Results)
  6. Personal Advisory System

Reuses crops, months, states, districts, and agronomic phrase helpers
from `fertilizer_kn.py`. Original English API responses stay 100%
unchanged whenever `lang != "kn"`.
"""
import copy
import json
import os
import re
import threading
import urllib.request

# Thread-safe in-memory cache for auto-translated Officer/Admin English -> Kannada text.
# ONLY invoked inside localize_*_kn() functions (never called when lang == "en").
_AUTO_KN_CACHE = {}
_AUTO_KN_LOCK = threading.Lock()
_KN_CHAR_RE = re.compile(r"[\u0C80-\u0CFF]")


def _auto_tr_en_to_kn(text, fallback=""):
    """Translate free-form English text (e.g. Officer updates/replies) to Kannada
    via Gemini ONLY when Kannada/Both mode is requested. Cached in memory."""
    if not isinstance(text, str):
        return text
    s = text.strip()
    if len(s) < 3 or _KN_CHAR_RE.search(s):
        return text
    if s.startswith("http://") or s.startswith("https://"):
        return text
    # Skip strings with no letters (numbers, dates, punctuation)
    if not re.search(r"[A-Za-z]{2,}", s):
        return text
    # Cap length for fast response
    if len(s) > 1200:
        return fallback or text
    with _AUTO_KN_LOCK:
        cached = _AUTO_KN_CACHE.get(s)
    if cached is not None:
        return cached
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "").strip()
    if not api_key or not model:
        try:
            env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
            if os.path.exists(env_path):
                with open(env_path, "r", encoding="utf-8") as ef:
                    for line in ef:
                        ls = line.strip()
                        if not api_key and ls.startswith("GEMINI_API_KEY="):
                            api_key = ls.split("=", 1)[1].strip().strip('"').strip("'")
                        elif not model and ls.startswith("GEMINI_MODEL="):
                            model = ls.split("=", 1)[1].strip().strip('"').strip("'")
        except Exception:
            pass
    if not api_key:
        return fallback or text
    model = model or "gemini-flash-lite-latest"
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        payload = {
            "contents": [{
                "parts": [{
                    "text": (
                        "Translate the following agriculture text into clear, simple, farmer-friendly Kannada. "
                        "Keep numbers, units, chemical names, acronyms (PM-KISAN, APMC, MSP, NPK), and URLs intact. "
                        "Return ONLY the Kannada translation with no extra commentary:\n\n" + s
                    )
                }]
            }],
            "generationConfig": {"temperature": 0.1, "maxOutputTokens": 1024},
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        out = (
            (((data.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [{}])[0]
            .get("text", "")
            .strip()
        )
        if out and _KN_CHAR_RE.search(out):
            with _AUTO_KN_LOCK:
                if len(_AUTO_KN_CACHE) < 2000:
                    _AUTO_KN_CACHE[s] = out
            return out
    except Exception:
        pass
    return fallback or text

try:
    from fertilizer_kn import (
        CROPS_KN,
        MONTHS_KN,
        STATES_KN,
        DISTRICTS_KN,
        translate_dates_kn,
        translate_state_kn,
        translate_agronomic_kn,
        translate_crop_name_kn,
    )
except Exception:
    CROPS_KN, MONTHS_KN, STATES_KN, DISTRICTS_KN = {}, {}, {}, {}
    def translate_dates_kn(t): return t
    def translate_state_kn(t): return t
    def translate_agronomic_kn(t): return t
    def translate_crop_name_kn(k, f=""): return f or k


# ============================================================
# SHARED DICTIONARIES
# ============================================================
COMMODITIES_KN = {
    "Byadgi Chilli": "ಬ್ಯಾಡಗಿ ಮೆಣಸಿನಕಾಯಿ",
    "Green Chilli": "ಹಸಿರು ಮೆಣಸಿನಕಾಯಿ",
    "Chilli": "ಮೆಣಸಿನಕಾಯಿ",
    "Pomegranate": "ದಾಳಿಂಬೆ",
    "Tomato": "ಟೊಮೇಟೊ",
    "Onion": "ಈರುಳ್ಳಿ",
    "Potato": "ಆಲೂಗಡ್ಡೆ",
    "Garlic": "ಬೆಳ್ಳುಳ್ಳಿ",
    "Ginger": "ಶುಂಠಿ",
    "Turmeric": "ಅರಿಶಿನ",
    "Paddy": "ಭತ್ತ",
    "Rice": "ಅಕ್ಕಿ",
    "Wheat": "ಗೋಧಿ",
    "Maize": "ಮೆಕ್ಕೆಜೋಳ",
    "Jowar": "ಜೋಳ",
    "Ragi": "ರಾಗಿ",
    "Bajra": "ಸಜ್ಜೆ",
    "Sugarcane": "ಕಬ್ಬು",
    "Cotton": "ಹತ್ತಿ",
    "Groundnut": "ಕಡಲೆಕಾಯಿ",
    "Soybean": "ಸೋಯಾಬೀನ್",
    "Sunflower": "ಸೂರ್ಯಕಾಂತಿ",
    "Bengal Gram": "ಕಡಲೆ",
    "Chickpea": "ಕಡಲೆ",
    "Red Gram": "ತೊಗರಿ",
    "Tur": "ತೊಗರಿ",
    "Green Gram": "ಹೆಸರುಕಾಳು",
    "Black Gram": "ಉದ್ದಿನಕಾಳು",
    "Banana": "ಬಾಳೆ",
    "Mango": "ಮಾವು",
    "Grapes": "ದ್ರಾಕ್ಷಿ",
    "Coconut": "ತೆಂಗು",
    "Copra": "ಕೊಬ್ಬರಿ",
    "Arecanut": "ಅಡಿಕೆ",
    "Coffee": "ಕಾಫಿ",
    "Black Pepper": "ಕರಿ ಮೆಣಸು",
    "Pepper": "ಮೆಣಸು",
    "Cardamom": "ಏಲಕ್ಕಿ",
    "Coriander": "ಕೊತ್ತಂಬರಿ",
    "Cumin": "ಜೀರಿಗೆ",
    "Mustard": "ಸಾಸಿವೆ",
    "Sesame": "ಎಳ್ಳು",
    "Safflower": "ಕುಸುಬಿ",
    "Castor": "ಔಡಲ",
    "Brinjal": "ಬದನೆಕಾಯಿ",
    "Okra": "ಬೆಂಡೆಕಾಯಿ",
    "Cabbage": "ಎಲೆಕೋಸು",
    "Cauliflower": "ಹೂಕೋಸು",
    "Carrot": "ಕ್ಯಾರೆಟ್",
    "Beetroot": "ಬೀಟ್ರೂಟ್",
    "Beans": "ಹುರುಳಿಕಾಯಿ",
    "Peas": "ಬಟಾಣಿ",
    "Papaya": "ಪಪ್ಪಾಯಿ",
    "Guava": "ಸೀಬೆಹಣ್ಣು",
    "Sapota": "ಸಪೋಟ",
    "Watermelon": "ಕಲ್ಲಂಗಡಿ",
    "Muskmelon": "ಖರ್ಬೂಜ",
    "Lemon": "ನಿಂಬೆ",
    "Lime": "ನಿಂಬೆ",
    "Apple": "ಸೇಬು",
    "Orange": "ಕಿತ್ತಳೆ",
}

NEWS_CATEGORIES_KN = {
    "Price Alerts & Sugarcane": "ಬೆಲೆ ಎಚ್ಚರಿಕೆ ಮತ್ತು ಕಬ್ಬು",
    "Irrigation, Pipes & Motors": "ನೀರಾವರಿ, ಪೈಪ್ ಮತ್ತು ಮೋಟಾರ್‌ಗಳು",
    "Government Schemes": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು",
    "Market Price": "ಮಾರುಕಟ್ಟೆ ದರ",
    "APMC / Mandi Rates": "ಎಪಿಎಂಸಿ / ಮಂಡಿ ದರಗಳು",
    "Subsidy / Scheme": "ಸಬ್ಸಿಡಿ / ಯೋಜನೆ",
    "Weather Advisory": "ಹವಾಮಾನ ಸಲಹೆ",
    "Pest & Disease Alert": "ಕೀಟ ಮತ್ತು ರೋಗ ಎಚ್ಚರಿಕೆ",
    "Policy & MSP": "ನೀತಿ ಮತ್ತು MSP",
    "Other": "ಇತರೆ",
}

NEWS_BADGES_KN = {
    "⚡ Urgent Price Update": "⚡ ತುರ್ತು ದರ ನವೀಕರಣ",
    "🏛 Newly Launched Government Scheme": "🏛 ಹೊಸದಾಗಿ ಪ್ರಾರಂಭಿಸಲಾದ ಸರ್ಕಾರಿ ಯೋಜನೆ",
    "💧 Irrigation & Pipes Subsidy": "💧 ನೀರಾವರಿ ಮತ್ತು ಪೈಪ್‌ಗಳ ಸಬ್ಸಿಡಿ",
    "⚡ Solar & Motors Subsidy": "⚡ ಸೌರ ಮತ್ತು ಮೋಟಾರ್ ಸಬ್ಸಿಡಿ",
    "💧 Irrigation & Farm Ponds": "💧 ನೀರಾವರಿ ಮತ್ತು ಕೃಷಿ ಹೊಂಡಗಳು",
    "🏛 Government Scheme": "🏛 ಸರ್ಕಾರಿ ಯೋಜನೆ",
    "URGENT UPDATE": "ತುರ್ತು ಮಾಹಿತಿ",
    "ADVISORY": "ಸಲಹೆ",
    "Official Publication": "ಅಧಿಕೃತ ಪ್ರಕಟಣೆ",
}

COMMUNITY_STATUS_KN = {
    "open": "ತೆರೆದಿದೆ",
    "in_progress": "ಪ್ರಗತಿಯಲ್ಲಿದೆ",
    "waiting_officer": "ಅಧಿಕಾರಿ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ",
    "waiting_farmer": "ರೈತರ ಪ್ರತಿಕ್ರಿಯೆಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ",
    "answered": "ಉತ್ತರಿಸಲಾಗಿದೆ",
    "resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
    "closed": "ಮುಚ್ಚಲಾಗಿದೆ",
}

COMMUNITY_PRIORITY_KN = {
    "low": "ಕಡಿಮೆ",
    "normal": "ಸಾಮಾನ್ಯ",
    "medium": "ಮಧ್ಯಮ",
    "high": "ಹೆಚ್ಚು",
    "urgent": "ತುರ್ತು",
    "critical": "ಗಂಭೀರ",
}

COMMUNITY_CATEGORY_KN = {
    "Crop Disease & Pest": "ಬೆಳೆ ರೋಗ ಮತ್ತು ಕೀಟ",
    "Crop Protection": "ಬೆಳೆ ಸಂರಕ್ಷಣೆ",
    "Fertilizer & Nutrient Management": "ರಸಗೊಬ್ಬರ ಮತ್ತು ಪೋಷಕಾಂಶ ನಿರ್ವಹಣೆ",
    "Fertilizer and Nutrient Management": "ರಸಗೊಬ್ಬರ ಮತ್ತು ಪೋಷಕಾಂಶ ನಿರ್ವಹಣೆ",
    "Soil Health": "ಮಣ್ಣಿನ ಆರೋಗ್ಯ",
    "Irrigation & Water Management": "ನೀರಾವರಿ ಮತ್ತು ನೀರು ನಿರ್ವಹಣೆ",
    "Market & Pricing": "ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಬೆಲೆ",
    "Government Schemes & Subsidies": "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಸಬ್ಸಿಡಿಗಳು",
    "Seeds & Varieties": "ಬೀಜಗಳು ಮತ್ತು ತಳಿಗಳು",
    "Weather & Climate": "ಹವಾಮಾನ",
    "General Farming": "ಸಾಮಾನ್ಯ ಕೃಷಿ",
    "Machinery & Equipment": "ಯಂತ್ರೋಪಕರಣಗಳು",
}

# Exact translations for seeded News & Schemes headlines (preserving ₹, FRP, MSP, PM-KUSUM, etc.)
NEWS_TITLES_KN = {
    "Karnataka Govt Cabinet Approves Sugarcane FRP Hike to ₹3,400/Tonne for 2026-27 Season":
        "2026-27ನೇ ಸಾಲಿಗೆ ಕಬ್ಬು FRP ದರವನ್ನು ಟನ್‌ಗೆ ₹3,400 ಕ್ಕೆ ಏರಿಸಲು ಕರ್ನಾಟಕ ಸಚಿವ ಸಂಪುಟ ಅನುಮೋದನೆ",
    "Karnataka Cabinet Approves Sugarcane FRP Hike to ₹3,400/Tonne (+ Recovery Incentive)":
        "ಕಬ್ಬು FRP ದರವನ್ನು ಟನ್‌ಗೆ ₹3,400 (+ ಇಳುವರಿ ಪ್ರೋತ್ಸಾಹಧನ) ಕ್ಕೆ ಏರಿಸಲು ಕರ್ನಾಟಕ ಸಂಪುಟ ಅನುಮೋದನೆ",
    "PM-KUSUM Component-B: 80% Subsidy for 3HP, 5HP & 7.5HP Solar Irrigation Pumps":
        "PM-KUSUM ಘಟಕ-B: 3HP, 5HP ಮತ್ತು 7.5HP ಸೌರ ನೀರಾವರಿ ಪಂಪ್‌ಗಳಿಗೆ 80% ಸಬ್ಸಿಡಿ",
    "Karnataka Micro-Irrigation Scheme: 90% Subsidy on Drip, Sprinkler Systems & HDPE Delivery Pipes":
        "ಕರ್ನಾಟಕ ಸೂಕ್ಷ್ಮ ನೀರಾವರಿ ಯೋಜನೆ: ಹನಿ, ತುಂತುರು ನೀರಾವರಿ ಮತ್ತು HDPE ಪೈಪ್‌ಗಳಿಗೆ 90% ಸಬ್ಸಿಡಿ",
    "Karnataka Submersible Pump Motor Subsidy & Free 7-Hour Daytime Power Energization":
        "ಕರ್ನಾಟಕ ಸಬ್‌ಮರ್ಸಿಬಲ್ ಪಂಪ್ ಮೋಟಾರ್ ಸಬ್ಸಿಡಿ ಮತ್ತು ಹಗಲು 7 ಗಂಟೆ ಉಚಿತ ವಿದ್ಯುತ್ ಪೂರೈಕೆ",
    "Krishi Bhagya Scheme: 80%-90% Subsidy for Farm Ponds (Krishi Honda) & Water Delivery Pipes":
        "ಕೃಷಿ ಭಾಗ್ಯ ಯೋಜನೆ: ಕೃಷಿ ಹೊಂಡ ಮತ್ತು ನೀರು ಪೂರೈಕೆ ಪೈಪ್‌ಗಳಿಗೆ 80%-90% ಸಬ್ಸಿಡಿ",
    "Karnataka Farm Machinery & Equipment Subsidy (Krishi Yantra Dhare Program)":
        "ಕರ್ನಾಟಕ ಕೃಷಿ ಯಂತ್ರೋಪಕರಣ ಸಬ್ಸಿಡಿ (ಕೃಷಿ ಯಂತ್ರಧಾರೆ ಯೋಜನೆ)",
    "Cabinet Approves MSP Hike for Rabi Crops 2026-27 (Wheat, Gram, Mustard, Safflower)":
        "2026-27ನೇ ಹಿಂಗಾರು ಬೆಳೆಗಳ (ಗೋಧಿ, ಕಡಲೆ, ಸಾಸಿವೆ, ಕುಸುಬಿ) MSP ಹೆಚ್ಚಳಕ್ಕೆ ಸಂಪುಟ ಅನುಮೋದನೆ",
    "Central Fertilizer Subsidy Notification: Direct Subsidy on Nano Urea, DAP & MOP Supplies":
        "ಕೇಂದ್ರ ರಸಗೊಬ್ಬರ ಸಬ್ಸಿಡಿ ಅಧಿಸೂಚನೆ: ನ್ಯಾನೋ ಯೂರಿಯಾ, DAP ಮತ್ತು MOP ಮೇಲೆ ನೇರ ಸಬ್ಸಿಡಿ",
}

DISEASE_TERMS_KN = [
    ("Spray ", "ಸಿಂಪಡಿಸಿ: "),
    ("Apply ", "ಬಳಸಿ: "),
    ("Seed treatment with ", "ಬೀಜೋಪಚಾರ: "),
    ("Avoid excessive ", "ಅತಿಯಾದ ಬಳಕೆಯನ್ನು ತಪ್ಪಿಸಿ: "),
    ("Avoid ", "ತಪ್ಪಿಸಿ: "),
    ("No chemical fungicides required", "ರಾಸಾಯನಿಕ ಶಿಲೀಂಧ್ರನಾಶಕಗಳ ಅಗತ್ಯವಿಲ್ಲ"),
    ("healthy", "ಆರೋಗ್ಯಕರ"),
    ("Healthy", "ಆರೋಗ್ಯಕರ"),
    ("spindle-shaped", "ಕಣ್ಣಿನ ಆಕಾರದ"),
    ("water-soaked", "ನೀರಿನಲ್ಲಿ ನೆನೆದಂತೆ"),
    ("yellow", "ಹಳದಿ"),
    ("brown", "ಕಂದು"),
    ("dark brown", "ಕಡು ಕಂದು"),
    ("spots", "ಚುಕ್ಕೆಗಳು"),
    ("lesions", "ಮಚ್ಚೆಗಳು"),
    ("margins", "ಅಂಚುಗಳು"),
    ("leaves", "ಎಲೆಗಳು"),
    ("leaf", "ಎಲೆ"),
    ("stem", "ಕಾಂಡ"),
    ("fruit", "ಹಣ್ಣು"),
    ("fruits", "ಹಣ್ಣುಗಳು"),
    ("roots", "ಬೇರುಗಳು"),
    ("root", "ಬೇರು"),
    ("wilt", "ಸೊರಗು ರೋಗ"),
    ("blight", "ಕರಗು ರೋಗ"),
    ("rust", "ತುಕ್ಕು ರೋಗ"),
    ("rot", "ಕೊಳೆ ರೋಗ"),
    ("powdery mildew", "ಬೂದು ರೋಗ"),
    ("downy mildew", "ತುಪ್ಪಟೆ ರೋಗ"),
    ("mildew", "ಬೂದು ರೋಗ"),
    ("blast", "ಬೆಂಕಿ ರೋಗ"),
    ("anthracnose", "ಅಂತ್ರಾಕ್ನೋಸ್ (ಕೊಳೆ ರೋಗ)"),
    ("mosaic", "ಮೊಸಾಯಿಕ್ (ಚುಕ್ಕೆ ವೈರಸ್)"),
    ("leaf curl", "ಎಲೆ ಮುರುಟು ರೋಗ"),
    ("fungal", "ಶಿಲೀಂಧ್ರ"),
    ("fungus", "ಶಿಲೀಂಧ್ರ"),
    ("bacterial", "ಬ್ಯಾಕ್ಟೀರಿಯಾ"),
    ("bacterium", "ಬ್ಯಾಕ್ಟೀರಿಯಾ"),
    ("viral", "ವೈರಸ್"),
    ("high humidity", "ಹೆಚ್ಚಿನ ಆರ್ದ್ರತೆ"),
    ("poor drainage", "ಕಳಪೆ ಬಸಿಕಾಲುವೆ"),
    ("infected", "ರೋಗಗ್ರಸ್ತ"),
    ("resistant varieties", "ರೋಗ ನಿರೋಧಕ ತಳಿಗಳು"),
    ("at 10-day interval", "10 ದಿನಗಳ ಅಂತರದಲ್ಲಿ"),
    ("twice at", "2 ಬಾರಿ"),
    ("g/litre", "g/L"),
    ("ml/litre", "ml/L"),
    ("g/kg seed", "g/kg ಬೀಜಕ್ಕೆ"),
    ("foliar spray of", "ಎಲೆ ಸಿಂಪಡಣೆ:"),
    ("Foliar spray of", "ಎಲೆ ಸಿಂಪಡಣೆ:"),
    ("Neem seed kernel extract", "ಬೇವಿನ ಬೀಜದ ಕಷಾಯ"),
    ("Neem oil", "ಬೇವಿನ ಎಣ್ಣೆ"),
    ("Cow urine", "ಗೋಮೂತ್ರ"),
    ("Cow dung extract", "ಸಗಣಿ ದ್ರಾವಣ"),
    ("Jeevamrutha", "ಜೀವಾಮೃತ"),
    ("Panchagavya", "ಪಂಚಗವ್ಯ"),
    ("Vermiwash", "ವರ್ಮಿವಾಶ್"),
    ("field drainage", "ಹೊಲದ ಬಸಿಕಾಲುವೆ"),
    ("certified pathogen-free seeds", "ದೃಢೀಕೃತ ರೋಗರಹಿತ ಬೀಜಗಳು"),
    ("soil microbial health", "ಮಣ್ಣಿನ ಸೂಕ್ಷ್ಮಾಣು ಆರೋಗ್ಯ"),
    ("low confidence", "ಕಡಿಮೆ ವಿಶ್ವಾಸಾರ್ಹತೆ"),
    ("high confidence", "ಹೆಚ್ಚಿನ ವಿಶ್ವಾಸಾರ್ಹತೆ"),
    ("moderate confidence", "ಮಧ್ಯಮ ವಿಶ್ವಾಸಾರ್ಹತೆ"),
    ("severity", "ತೀವ್ರತೆ"),
    ("Severity", "ತೀವ್ರತೆ"),
    ("Critical", "ಗಂಭೀರ"),
    ("Severe", "ತೀವ್ರ"),
    ("Moderate", "ಮಧ್ಯಮ"),
    ("Mild", "ಸೌಮ್ಯ"),
    ("Low", "ಕಡಿಮೆ"),
    ("High", "ಹೆಚ್ಚು"),
]

WEATHER_CONDITIONS_KN = {
    "Clear sky": "ಸ್ಪಷ್ಟ ಆಕಾಶ",
    "Mainly clear": "ಹೆಚ್ಚಾಗಿ ಸ್ಪಷ್ಟ ಆಕಾಶ",
    "Partly cloudy": "ಭಾಗಶಃ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Overcast": "ದಟ್ಟ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Fog": "ಮಂಜು",
    "Depositing rime fog": "ದಟ್ಟ ಮಂಜು",
    "Light drizzle": "ಲಘು ತುಂತುರು ಮಳೆ",
    "Moderate drizzle": "ಸಾಧಾರಣ ತುಂತುರು ಮಳೆ",
    "Dense drizzle": "ದಟ್ಟ ತುಂತುರು ಮಳೆ",
    "Slight rain": "ಲಘು ಮಳೆ",
    "Light rain": "ಲಘು ಮಳೆ",
    "Moderate rain": "ಸಾಧಾರಣ ಮಳೆ",
    "Heavy rain": "ಭಾರೀ ಮಳೆ",
    "Slight rain showers": "ಲಘು ಮಳೆ ಸಿಂಚನ",
    "Moderate rain showers": "ಸಾಧಾರಣ ಮಳೆ ಸಿಂಚನ",
    "Violent rain showers": "ಭಾರೀ ಮಳೆ ಸಿಂಚನ",
    "Thunderstorm": "ಗುಡುಗು ಸಹಿತ ಮಳೆ",
    "Thunderstorm with slight hail": "ಆಲಿಕಲ್ಲು ಸಹಿತ ಗುಡುಗು ಮಳೆ",
    "Sunny": "ಬಿಸಿಲು",
    "Cloudy": "ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Rain": "ಮಳೆ",
    "Few clouds": "ಕೆಲವು ಮೋಡಗಳು",
    "Scattered clouds": "ಚದುರಿದ ಮೋಡಗಳು",
    "Broken clouds": "ಭಾಗಶಃ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Overcast clouds": "ದಟ್ಟ ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
    "Mist": "ಮಂಜು",
    "Haze": "ಮಸುಕಾದ ವಾತಾವರಣ",
    "Smoke": "ಹೊಗೆ ಮಂಜು",
    "Dust": "ಧೂಳು",
    "Light intensity drizzle": "ಲಘು ತುಂತುರು ಮಳೆ",
    "Heavy intensity drizzle": "ಭಾರೀ ತುಂತುರು ಮಳೆ",
    "Heavy intensity rain": "ಭಾರೀ ಮಳೆ",
    "Very heavy rain": "ಅತಿ ಭಾರೀ ಮಳೆ",
    "Light intensity shower rain": "ಲಘು ಮಳೆ ಸಿಂಚನ",
    "Shower rain": "ಮಳೆ ಸಿಂಚನ",
    "Heavy intensity shower rain": "ಭಾರೀ ಮಳೆ ಸಿಂಚನ",
    "Thunderstorm with light rain": "ಲಘು ಮಳೆ ಸಹಿತ ಗುಡುಗು",
    "Thunderstorm with rain": "ಮಳೆ ಸಹಿತ ಗುಡುಗು",
    "Thunderstorm with heavy rain": "ಭಾರೀ ಮಳೆ ಸಹಿತ ಗುಡುಗು",
}


def _tr_commodity_kn(name):
    if not name or not isinstance(name, str):
        return name
    out = name
    for en, kn in sorted(COMMODITIES_KN.items(), key=lambda x: -len(x[0])):
        if en.lower() in out.lower():
            out = re.sub(re.escape(en), kn, out, flags=re.IGNORECASE)
    return out


def _tr_mandi_title_kn(title):
    if not title or not isinstance(title, str):
        return title
    out = title
    out = _tr_commodity_kn(out)
    out = translate_state_kn(out)
    out = out.replace("Bagalkote", "ಬಾಗಲಕೋಟೆ").replace("Kalaburgi", "ಕಲಬುರಗಿ")
    repls = [
        ("Grade-A Table Quality", "ಗ್ರೇಡ್-A ಉತ್ತಮ ಗುಣಮಟ್ಟ"),
        ("APMC Yard", "APMC ಮಂಡಿ"),
        ("APMC", "APMC"),
        ("Rates", "ದರಗಳು"),
        ("Hist: Yesterday", "ಇತಿಹಾಸ: ನಿನ್ನೆ"),
        ("Hist: 1 Week Ago", "ಇತಿಹಾಸ: 1 ವಾರದ ಹಿಂದೆ"),
        ("Hist: 1 Month Ago", "ಇತಿಹಾಸ: 1 ತಿಂಗಳ ಹಿಂದೆ"),
        ("Hist: 1 Year Ago", "ಇತಿಹಾಸ: 1 ವರ್ಷದ ಹಿಂದೆ"),
    ]
    for en, kn in repls:
        out = out.replace(en, kn)
    return out


def _tr_disease_text_kn(text):
    if not text or not isinstance(text, str):
        return text
    out = text
    for en, kn in sorted(DISEASE_TERMS_KN, key=lambda x: -len(x[0])):
        if en in out:
            out = out.replace(en, kn)
    out = translate_dates_kn(out)
    return out


def _tr_news_text_kn(text):
    if not text or not isinstance(text, str):
        return text
    if text in NEWS_TITLES_KN:
        return NEWS_TITLES_KN[text]
    out = text
    for en, kn in NEWS_TITLES_KN.items():
        if en in out:
            out = out.replace(en, kn)
    out = translate_state_kn(out)
    out = translate_dates_kn(out)
    for en, kn in [
        ("Subsidy", "ಸಬ್ಸಿಡಿ"),
        ("subsidy", "ಸಬ್ಸಿಡಿ"),
        ("Scheme", "ಯೋಜನೆ"),
        ("scheme", "ಯೋಜನೆ"),
        ("Karnataka Govt", "ಕರ್ನಾಟಕ ಸರ್ಕಾರ"),
        ("Karnataka Government", "ಕರ್ನಾಟಕ ಸರ್ಕಾರ"),
        ("Central Government", "ಕೇಂದ್ರ ಸರ್ಕಾರ"),
        ("Government of India", "ಭಾರತ ಸರ್ಕಾರ"),
        ("Department of Agriculture", "ಕೃಷಿ ಇಲಾಖೆ"),
        ("Horticulture Department", "ತೋಟಗಾರಿಕೆ ಇಲಾಖೆ"),
        ("Agriculture Dept", "ಕೃಷಿ ಇಲಾಖೆ"),
        ("Tonne", "ಟನ್"),
        ("tonne", "ಟನ್"),
        ("Quintal", "ಕ್ವಿಂಟಾಲ್"),
        ("quintal", "ಕ್ವಿಂಟಾಲ್"),
        ("Solar Irrigation Pumps", "ಸೌರ ನೀರಾವರಿ ಪಂಪ್‌ಗಳು"),
        ("Drip, Sprinkler Systems", "ಹನಿ ಮತ್ತು ತುಂತುರು ನೀರಾವರಿ ವ್ಯವಸ್ಥೆ"),
        ("HDPE Delivery Pipes", "HDPE ಪೂರೈಕೆ ಪೈಪ್‌ಗಳು"),
        ("Farm Ponds", "ಕೃಷಿ ಹೊಂಡಗಳು"),
        ("Water Delivery Pipes", "ನೀರು ಪೂರೈಕೆ ಪೈಪ್‌ಗಳು"),
        ("Farm Machinery", "ಕೃಷಿ ಯಂತ್ರೋಪಕರಣಗಳು"),
        ("Sugarcane FRP Hike", "ಕಬ್ಬು FRP ದರ ಹೆಚ್ಚಳ"),
        ("MSP Hike", "MSP ಬೆಂಬಲ ಬೆಲೆ ಹೆಚ್ಚಳ"),
        ("Rabi Crops", "ಹಿಂಗಾರು ಬೆಳೆಗಳು"),
        ("Kharif Crops", "ಮುಂಗಾರು ಬೆಳೆಗಳು"),
        ("Newly Launched", "ಹೊಸದಾಗಿ ಪ್ರಾರಂಭಿಸಲಾದ"),
        ("Eligibility:", "ಅರ್ಹತೆ:"),
        ("Benefits:", "ಲಾಭಗಳು:"),
        ("Documents Required:", "ಬೇಕಾಗುವ ದಾಖಲೆಗಳು:"),
        ("How to Apply:", "ಅರ್ಜಿ ಸಲ್ಲಿಸುವ ವಿಧಾನ:"),
        ("Apply at:", "ಅರ್ಜಿ ಸಲ್ಲಿಸುವ ಸ್ಥಳ:"),
        ("Official Portal:", "ಅಧಿಕೃತ ಪೋರ್ಟಲ್:"),
        ("Deadline:", "ಕೊನೆಯ ದಿನಾಂಕ:"),
        ("Helpline:", "ಸಹಾಯವಾಣಿ:"),
    ]:
        if en in out:
            out = out.replace(en, kn)
    return out


# ============================================================
# 1. DISEASE DETECTOR LOCALIZERS
# ============================================================
def localize_disease_catalog_kn(catalog_resp):
    d = copy.deepcopy(catalog_resp)
    crops = d.get("crops") or d.get("catalog") or {}
    if isinstance(crops, dict):
        for ck, cv in crops.items():
            if not isinstance(cv, dict):
                continue
            if cv.get("kannada_name"):
                cv["common_name"] = cv["kannada_name"]
            if cv.get("category"):
                cv["category"] = translate_agronomic_kn(cv["category"])
            diseases = cv.get("diseases") or {}
            if isinstance(diseases, dict):
                for dk, dv in diseases.items():
                    if not isinstance(dv, dict):
                        continue
                    if dv.get("kannada"):
                        dv["condition"] = dv["kannada"]
                    if isinstance(dv.get("symptoms"), list):
                        dv["symptoms"] = [_tr_disease_text_kn(s) for s in dv["symptoms"]]
                    for fld in ("cause", "chemical_treatment", "organic_treatment", "cultural_prevention"):
                        if dv.get(fld):
                            dv[fld] = _tr_disease_text_kn(dv[fld])
    return d


def localize_disease_result_kn(verdict):
    d = copy.deepcopy(verdict)
    if d.get("crop"):
        d["crop_en"] = d["crop"]
        d["crop"] = translate_crop_name_kn(d["crop"].lower().split()[0], d["crop"])
    if d.get("kannada_condition") or d.get("kannada"):
        d["condition"] = d.get("kannada_condition") or d.get("kannada")
    elif d.get("condition"):
        d["condition"] = _tr_disease_text_kn(d["condition"])
    if d.get("photo_label"):
        d["photo_label"] = (
            d["photo_label"]
            .replace("Photo 1 (Primary)", "ಫೋಟೋ 1 (ಮುಖ್ಯ)")
            .replace("Photo 2 (Secondary)", "ಫೋಟೋ 2 (ಎರಡನೇ)")
        )
    if d.get("severity"):
        d["severity"] = _tr_disease_text_kn(str(d["severity"]))
    if d.get("summary"):
        d["summary"] = _tr_disease_text_kn(d["summary"])
    if d.get("reason"):
        d["reason"] = _tr_disease_text_kn(d["reason"])
    if d.get("message"):
        d["message"] = _tr_disease_text_kn(d["message"])
    if isinstance(d.get("symptoms"), list):
        d["symptoms"] = [_tr_disease_text_kn(s) for s in d["symptoms"]]
    for fld in ("cause", "chemical_treatment", "organic_treatment", "cultural_prevention", "treatment", "prevention", "recommendation"):
        if isinstance(d.get(fld), str):
            d[fld] = _tr_disease_text_kn(d[fld])
        elif isinstance(d.get(fld), list):
            d[fld] = [_tr_disease_text_kn(x) if isinstance(x, str) else x for x in d[fld]]
    if isinstance(d.get("guidance"), dict):
        g = d["guidance"]
        if isinstance(g.get("symptoms"), list):
            g["symptoms"] = [_tr_disease_text_kn(s) for s in g["symptoms"]]
        for fld in ("cause", "chemical_treatment", "organic_treatment", "cultural_prevention", "treatment", "prevention"):
            if isinstance(g.get(fld), str):
                g[fld] = _tr_disease_text_kn(g[fld])
    return d


def localize_disease_advisories_kn(payload):
    """Translate Officer Disease Alerts & Plant Advisories into Kannada ONLY when Kannada/Both mode is requested."""
    d = copy.deepcopy(payload)
    for a in (d.get("scan_alerts") or []):
        if not isinstance(a, dict):
            continue
        if a.get("crop"):
            a["crop_en"] = a["crop"]
            a["crop"] = translate_crop_name_kn(str(a["crop"]).lower().split()[0], a["crop"])
        for fld in ("verified_disease", "severity", "officer_note", "chemical_treatment", "organic_remedy", "cultural_practice"):
            if a.get(fld):
                a[fld] = _auto_tr_en_to_kn(str(a[fld]), _tr_disease_text_kn(str(a[fld])))
    for p in (d.get("plant_advisories") or []):
        if not isinstance(p, dict):
            continue
        if p.get("crop"):
            p["crop_en"] = p["crop"]
            p["crop"] = translate_crop_name_kn(str(p["crop"]).lower().split()[0], p["crop"])
        for fld in ("disease", "severity", "symptoms", "chemical_treatment", "organic_remedy", "cultural_practice"):
            if p.get(fld):
                p[fld] = _auto_tr_en_to_kn(str(p[fld]), _tr_disease_text_kn(str(p[fld])))
    return d


# ============================================================
# 2. GOVERNMENT SCHEMES / ANNOUNCEMENTS LOCALIZER
# ============================================================
def localize_announcements_kn(payload):
    d = copy.deepcopy(payload)
    items = d.get("announcements") or []
    for a in items:
        if not isinstance(a, dict):
            continue
        cat = a.get("category", "")
        a["category_en"] = cat
        a["category"] = NEWS_CATEGORIES_KN.get(cat, _tr_news_text_kn(cat))
        if a.get("title"):
            a["title"] = _auto_tr_en_to_kn(a["title"], _tr_news_text_kn(a["title"]))
        if a.get("content"):
            a["content"] = _auto_tr_en_to_kn(a["content"], _tr_news_text_kn(a["content"]))
        if a.get("summary"):
            a["summary"] = _auto_tr_en_to_kn(a["summary"], _tr_news_text_kn(a["summary"]))
        if a.get("badge"):
            a["badge"] = NEWS_BADGES_KN.get(a["badge"], _tr_news_text_kn(a["badge"]))
    return d


# ============================================================
# 3. AGRICULTURE NEWS & ALERTS LOCALIZER
# ============================================================
def localize_news_kn(payload):
    d = copy.deepcopy(payload)
    for lst_key in ("news", "featured_alerts"):
        for item in d.get(lst_key) or []:
            if not isinstance(item, dict):
                continue
            cat = item.get("category", "")
            item["category_en"] = cat
            item["category"] = NEWS_CATEGORIES_KN.get(cat, _tr_news_text_kn(cat))
            if item.get("title"):
                item["title"] = _auto_tr_en_to_kn(item["title"], _tr_news_text_kn(item["title"]))
            if item.get("summary"):
                item["summary"] = _auto_tr_en_to_kn(item["summary"], _tr_news_text_kn(item["summary"]))
            if item.get("content"):
                item["content"] = _auto_tr_en_to_kn(item["content"], _tr_news_text_kn(item["content"]))
            if item.get("badge"):
                item["badge"] = NEWS_BADGES_KN.get(item["badge"], _tr_news_text_kn(item["badge"]))
            if item.get("highlight"):
                item["highlight"] = _tr_news_text_kn(item["highlight"])
            if item.get("source"):
                item["source"] = _tr_news_text_kn(item["source"])
    if isinstance(d.get("news_wire"), list):
        d["news_wire"] = [_tr_news_text_kn(w) for w in d["news_wire"]]
    if isinstance(d.get("categories"), list):
        new_cats = []
        for c in d["categories"]:
            if isinstance(c, str):
                new_cats.append({"value": c, "label": NEWS_CATEGORIES_KN.get(c, _tr_news_text_kn(c))})
            elif isinstance(c, dict):
                nc = dict(c)
                raw_n = nc.get("name") or nc.get("label") or ""
                if raw_n:
                    nc["value"] = nc.get("value") or raw_n
                    nc["name"] = NEWS_CATEGORIES_KN.get(raw_n, _tr_news_text_kn(raw_n))
                new_cats.append(nc)
            else:
                new_cats.append(c)
        d["categories"] = new_cats
    if d.get("source_note"):
        d["source_note"] = _tr_news_text_kn(d["source_note"])
    return d


# ============================================================
# 4. APMC MANDI RATES & INTELLIGENCE LOCALIZER
# ============================================================
def localize_mandi_rates_kn(payload):
    d = copy.deepcopy(payload)
    def _loc_rec(r):
        if not isinstance(r, dict):
            return r
        if r.get("commodity"):
            r["commodity_en"] = r["commodity"]
            r["commodity"] = _tr_commodity_kn(r["commodity"])
        if r.get("mandi"):
            r["mandi_en"] = r["mandi"]
            r["mandi"] = translate_state_kn(r["mandi"]).replace("Bagalkote", "ಬಾಗಲಕೋಟೆ").replace("APMC Yard", "APMC ಮಂಡಿ")
        if r.get("title"):
            r["title"] = _tr_mandi_title_kn(r["title"])
        if r.get("variety"):
            r["variety"] = _tr_mandi_title_kn(r["variety"])
        if r.get("trend"):
            t_low = str(r["trend"]).lower()
            if "up" in t_low or "rise" in t_low or "bull" in t_low:
                r["trend_label"] = "ಏರಿಕೆ"
            elif "down" in t_low or "fall" in t_low or "bear" in t_low:
                r["trend_label"] = "ಇಳಿಕೆ"
            else:
                r["trend_label"] = "ಸ್ಥಿರ"
        if r.get("unit"):
            r["unit_label"] = str(r["unit"]).replace("Quintal", "ಕ್ವಿಂಟಾಲ್").replace("quintal", "ಕ್ವಿಂಟಾಲ್")
        return r

    if d.get("record"):
        _loc_rec(d["record"])
    for r in d.get("records") or []:
        _loc_rec(r)
    if isinstance(d.get("commodities"), list):
        d["commodities_en"] = list(d["commodities"])
    if isinstance(d.get("markets"), list):
        d["markets_en"] = list(d["markets"])
    return d


def localize_market_prices_kn(payload):
    d = copy.deepcopy(payload)
    def _kn_place(val):
        if not val or not isinstance(val, str):
            return val
        return translate_state_kn(val).replace("Bagalkote", "ಬಾಗಲಕೋಟೆ").replace("Kalaburgi", "ಕಲಬುರಗಿ").replace("APMC Yard", "APMC ಮಂಡಿ")

    if d.get("gokak_notice"):
        d["gokak_notice"] = (
            "ಪ್ರಸ್ತುತ ನೇರ ಗೋಕಾಕ APMC ದರ ಲಭ್ಯವಿಲ್ಲ. ಹತ್ತಿರದ ಬೆಳಗಾವಿ ಮತ್ತು ಬಾಗಲಕೋಟೆ APMC ದರಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ."
        )
    if d.get("warning"):
        if "DATA_GOV_API_KEY" in d["warning"]:
            d["warning"] = (
                "ಆಫ್‌ಲೈನ್ ಉಲ್ಲೇಖ ದರಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ — ನೈಜ-ಸಮಯದ ದರಗಳಿಗೆ "
                "backend/.env ನಲ್ಲಿ DATA_GOV_API_KEY ಸೇರಿಸಿ (ಉಚಿತ ಕೀ: https://data.gov.in/)."
            )
        else:
            d["warning"] = "ನೇರ AGMARKNET API ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಸಂಗ್ರಹಿಸಿದ ದಾಖಲೆಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ."

    for item in d.get("featured") or []:
        if not isinstance(item, dict):
            continue
        item["mandi_en"] = item.get("mandi", "")
        item["mandi"] = _kn_place(item.get("mandi", ""))
        item["district_en"] = item.get("district", "")
        item["district"] = _kn_place(item.get("district", ""))
        item["state_en"] = item.get("state", "")
        item["state"] = _kn_place(item.get("state", ""))
        if item.get("variety"):
            item["variety"] = _tr_mandi_title_kn(item["variety"])

    cmp_obj = d.get("comparison") or {}
    if cmp_obj.get("best_market"):
        cmp_obj["best_market_en"] = cmp_obj["best_market"]
        cmp_obj["best_market"] = _kn_place(cmp_obj["best_market"])
    for r in cmp_obj.get("markets") or []:
        if not isinstance(r, dict):
            continue
        r["mandi_en"] = r.get("mandi", "")
        r["mandi"] = _kn_place(r.get("mandi", ""))
        r["district_en"] = r.get("district", "")
        r["district"] = _kn_place(r.get("district", ""))
        r["state_en"] = r.get("state", "")
        r["state"] = _kn_place(r.get("state", ""))
    return d


# ============================================================
# 5. WEATHER FORECAST LOCALIZER
# ============================================================
def localize_weather_kn(payload):
    d = copy.deepcopy(payload)
    def _loc_cond(val):
        if not isinstance(val, str):
            return val
        if val in WEATHER_CONDITIONS_KN:
            return WEATHER_CONDITIONS_KN[val]
        low = val.strip().lower()
        for k, v in WEATHER_CONDITIONS_KN.items():
            if k.lower() == low:
                return v
        return translate_agronomic_kn(val)

    def _loc_weather_obj(obj):
        if not isinstance(obj, dict):
            return
        if isinstance(obj.get("location"), str):
            obj["location"] = translate_state_kn(obj["location"]).replace("Bagalkote", "ಬಾಗಲಕೋಟೆ")
        elif isinstance(obj.get("location"), dict) and obj["location"].get("name"):
            obj["location"]["name"] = translate_state_kn(obj["location"]["name"]).replace("Bagalkote", "ಬಾಗಲಕೋಟೆ")
        for k in ("condition", "weather_desc", "summary", "description", "label"):
            if isinstance(obj.get(k), str):
                obj[k] = _loc_cond(obj[k])
        if isinstance(obj.get("current"), dict):
            for k in ("condition", "weather_desc", "label", "summary"):
                if isinstance(obj["current"].get(k), str):
                    obj["current"][k] = _loc_cond(obj["current"][k])
        if isinstance(obj.get("days"), list):
            for day in obj["days"]:
                if isinstance(day, dict):
                    if isinstance(day.get("condition"), str):
                        day["condition"] = _loc_cond(day["condition"])
                    for slot in (day.get("intervals") or []):
                        if isinstance(slot, dict) and isinstance(slot.get("condition"), str):
                            slot["condition"] = _loc_cond(slot["condition"])
        if isinstance(obj.get("daily"), dict) and isinstance(obj["daily"].get("condition"), list):
            obj["daily"]["condition"] = [_loc_cond(c) for c in obj["daily"]["condition"]]
        if isinstance(obj.get("hourly"), dict) and isinstance(obj["hourly"].get("condition"), list):
            obj["hourly"]["condition"] = [_loc_cond(c) for c in obj["hourly"]["condition"]]
        if isinstance(obj.get("advisories"), list):
            for adv in obj["advisories"]:
                if isinstance(adv, dict):
                    for fld in ("title", "message", "recommendation", "text"):
                        if isinstance(adv.get(fld), str):
                            adv[fld] = translate_agronomic_kn(adv[fld])
        if isinstance(obj.get("alerts"), list):
            for al in obj["alerts"]:
                if isinstance(al, dict):
                    for fld in ("title", "message", "severity"):
                        if isinstance(al.get(fld), str):
                            al[fld] = translate_agronomic_kn(al[fld])

    _loc_weather_obj(d)
    if isinstance(d.get("data"), dict):
        _loc_weather_obj(d["data"])
    if isinstance(d.get("provider"), str):
        d["provider"] = d["provider"].replace(
            "Google Weather & Karnataka AgroMet IMD Engine",
            "ಗೂಗಲ್ ಹವಾಮಾನ ಮತ್ತು ಕರ್ನಾಟಕ ಅಗ್ರೋಮೆಟ್ IMD ಎಂಜಿನ್",
        )
    WMO_KN = {
        0: "ಸ್ಪಷ್ಟ ಆಕಾಶ", 1: "ಮುಖ್ಯವಾಗಿ ಸ್ಪಷ್ಟ", 2: "ಭಾಗಶಃ ಮೋಡ", 3: "ಮೋಡ ಕವಿದ ವಾತಾವರಣ",
        45: "ಮಂಜು", 48: "ದಟ್ಟ ಮಂಜು", 51: "ತುಂತುರು ಮಳೆ", 53: "ಮಧ್ಯಮ ತುಂತುರು ಮಳೆ",
        55: "ಭಾರಿ ತುಂತುರು ಮಳೆ", 61: "ಸಣ್ಣ ಮಳೆ", 63: "ಮಧ್ಯಮ ಮಳೆ", 65: "ಭಾರಿ ಮಳೆ",
        80: "ಸಣ್ಣ ಮಳೆ ಸುರಿತ", 81: "ಮಧ್ಯಮ ಮಳೆ ಸುರಿತ", 82: "ಭಾರಿ ಮಳೆ ಸುರಿತ",
        95: "ಗುಡುಗು ಸಹಿತ ಮಳೆ", 96: "ಗುಡುಗು-ಆಲಿಕಲ್ಲು ಮಳೆ", 99: "ತೀವ್ರ ಗುಡುಗು-ಆಲಿಕಲ್ಲು ಮಳೆ",
    }
    cur = d.get("data", {}).get("current") if isinstance(d.get("data"), dict) else None
    if isinstance(cur, dict) and cur.get("weather_code") is not None:
        try:
            code = int(cur["weather_code"])
            if code in WMO_KN:
                cur["condition_label"] = WMO_KN[code]
        except Exception:
            pass
    return d


# ============================================================
# 6. COMMUNITY FORUM LOCALIZER
# ============================================================
def localize_community_kn(payload):
    d = copy.deepcopy(payload)
    def _loc_conv(c):
        if not isinstance(c, dict):
            return c
        if c.get("category"):
            c["category_en"] = c["category"]
            c["category_label"] = COMMUNITY_CATEGORY_KN.get(c["category"], translate_agronomic_kn(c["category"]))
        if c.get("status"):
            c["status_label"] = COMMUNITY_STATUS_KN.get(str(c["status"]).lower(), c["status"])
        if c.get("priority"):
            c["priority_label"] = COMMUNITY_PRIORITY_KN.get(str(c["priority"]).lower(), c["priority"])
        for fld in ("subject", "title", "message", "message_text", "body", "content", "last_message", "last_message_preview"):
            if isinstance(c.get(fld), str) and c[fld].strip():
                c[fld] = _auto_tr_en_to_kn(c[fld], translate_agronomic_kn(c[fld]))
        return c

    if isinstance(d.get("conversation"), dict):
        _loc_conv(d["conversation"])
    for c in d.get("conversations") or []:
        _loc_conv(c)
    for m in d.get("messages") or []:
        if isinstance(m, dict):
            for fld in ("message_text", "body", "message", "content", "text"):
                if isinstance(m.get(fld), str) and m[fld].strip():
                    m[fld] = _auto_tr_en_to_kn(m[fld], translate_agronomic_kn(m[fld]))
    return d


# ============================================================
# 7. PERSONAL ADVISORY LOCALIZER
# ============================================================
def localize_advisory_kn(payload):
    d = copy.deepcopy(payload)
    STATUS_KN = {
        "active": "ಸಕ್ರಿಯ",
        "draft": "ಕರಡು",
        "pending_officer": "ಅಧಿಕಾರಿ ಪರಿಶೀಲನೆ ಬಾಕಿ",
        "officer_reviewed": "ಅಧಿಕಾರಿ ಪರಿಶೀಲಿಸಿದ್ದಾರೆ",
        "resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
        "closed": "ಮುಚ್ಚಲಾಗಿದೆ",
        "completed": "ಪೂರ್ಣಗೊಂಡಿದೆ",
        "pending": "ಬಾಕಿ ಇದೆ",
    }

    def _loc_adv(a):
        if not isinstance(a, dict):
            return a
        if a.get("crop_name"):
            a["crop_name_kn"] = translate_crop_name_kn(a["crop_name"].lower().split()[0], a["crop_name"])
        if a.get("location_name"):
            a["location_name"] = translate_state_kn(a["location_name"])
        if a.get("status"):
            a["status_label"] = STATUS_KN.get(str(a["status"]).lower(), a["status"])
        for fld in ("summary", "recommendation", "current_stage_name", "officer_note"):
            if isinstance(a.get(fld), str) and a[fld].strip():
                a[fld] = _auto_tr_en_to_kn(a[fld], translate_agronomic_kn(a[fld]))
        return a

    if isinstance(d.get("advisory"), dict):
        _loc_adv(d["advisory"])
    for a in d.get("advisories") or []:
        _loc_adv(a)
    for t in d.get("tasks") or []:
        if isinstance(t, dict):
            for fld in ("title", "description", "stage_name", "category"):
                if isinstance(t.get(fld), str):
                    t[fld] = translate_agronomic_kn(t[fld])
    for al in d.get("alerts") or []:
        if isinstance(al, dict):
            for fld in ("title", "message", "recommendation", "severity"):
                if isinstance(al.get(fld), str):
                    al[fld] = translate_agronomic_kn(al[fld])
    return d


# ============================================================
# 8. CROP ADVISOR (AI CROP MATCH) LOCALIZER
# ============================================================
CROPMATCH_SEASONS_KN = {
    "Kharif (Monsoon)": "ಖರೀಫ್ (ಮುಂಗಾರು)",
    "Rabi (Winter)": "ರಬಿ (ಚಳಿಗಾಲ)",
    "Summer / Zaid (Pre-Monsoon)": "ಬೇಸಿಗೆ / ಜೈದ್ (ಪೂರ್ವ ಮುಂಗಾರು)",
    "Year-Round / Perennial": "ವರ್ಷಪೂರ್ತಿ / ಬಹುವಾರ್ಷಿಕ",
    "Kharif": "ಖರೀಫ್",
    "Rabi": "ರಬಿ",
    "Summer": "ಬೇಸಿಗೆ",
    "Zaid": "ಜೈದ್",
    "Perennial": "ಬಹುವಾರ್ಷಿಕ",
}

CROPMATCH_DURATIONS_KN = {
    "All Durations": "ಎಲ್ಲಾ ಅವಧಿಗಳು",
    "Early-Maturing Crops (<90 days)": "ಶೀಘ್ರ ಬೆಳೆಗಳು (90 ದಿನಗಳ ಒಳಗೆ)",
    "Short Duration (90–110 days)": "ಅಲ್ಪಾವಧಿ ಬೆಳೆಗಳು (90–110 ದಿನಗಳು)",
    "Medium Duration (110–140 days)": "ಮಧ್ಯಮ ಅವಧಿ ಬೆಳೆಗಳು (110–140 ದಿನಗಳು)",
    "Long Duration (>140 days / Perennial)": "ದೀರ್ಘಾವಧಿ ಬೆಳೆಗಳು (>140 ದಿನಗಳು / ಬಹುವಾರ್ಷಿಕ)",
}

CROPMATCH_SOILS_KN = {
    "Red Soil": "ಕೆಂಪು ಮಣ್ಣು",
    "Black Soil (Regur)": "ಕಪ್ಪು ಮಣ್ಣು (ರೆಗೂರ್)",
    "Black Soil (Regur / Vertisol)": "ಕಪ್ಪು ಮಣ್ಣು (ರೆಗೂರ್ / ವರ್ಟಿಸೋಲ್)",
    "Red Soil (Alfisol)": "ಕೆಂಪು ಮಣ್ಣು (ಆಲ್ಫಿಸೋಲ್)",
    "Red Loamy Soil": "ಕೆಂಪು ಗೋಡು ಮಣ್ಣು",
    "Red Sandy Loam": "ಕೆಂಪು ಮರಳು ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು",
    "Alluvial Soil": "ಮೆಕ್ಕಲು ಮಣ್ಣು",
    "Laterite Soil": "ಲ್ಯಾಟರೈಟ್ ಮಣ್ಣು",
    "Clay Loam": "ಜೇಡಿ ಗೋಡು ಮಣ್ಣು",
    "Clayey Soil": "ಜೇಡಿ ಮಣ್ಣು",
    "Sandy Loam": "ಮರಳು ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು",
    "Medium Black Soil": "ಮಧ್ಯಮ ಕಪ್ಪು ಮಣ್ಣು",
    "Deep Black Soil": "ಆಳವಾದ ಕಪ್ಪು ಮಣ್ಣು",
    "Loamy Soil": "ಗೋಡು ಮಣ್ಣು",
    "Clay Soil": "ಜೇಡಿ ಮಣ್ಣು",
    "Sandy Soil": "ಮರಳು ಮಣ್ಣು",
    "Saline Soil": "ಉಪ್ಪು ಮಣ್ಣು",
    "Alkaline Soil": "ಕ್ಷಾರೀಯ ಮಣ್ಣು",
    "Forest/Hill Soil": "ಅರಣ್ಯ / ಗುಡ್ಡಗಾಡು ಮಣ್ಣು",
}

CROPMATCH_WATER_KN = {
    "Rainfall / Rain-fed": "ಮಳೆಯಾಶ್ರಿತ (ಮುಂಗಾರು ಅವಲಂಬಿತ)",
    "Irrigated (Canal / Borewell)": "ನೀರಾವರಿ (ಕಾಲುವೆ / ಬೋರ್‌ವೆಲ್)",
    "Drip Irrigation": "ಹನಿ ನೀರಾವರಿ",
    "Drip / Micro-Irrigation": "ಹನಿ / ಸೂಕ್ಷ್ಮ ನೀರಾವರಿ",
    "Sprinkler": "ತುಂತುರು ನೀರಾವರಿ",
    "Canal": "ಕಾಲುವೆ ನೀರಾವರಿ",
    "Canal Irrigation": "ಕಾಲುವೆ ನೀರಾವರಿ",
    "River": "ನದಿ ನೀರಾವರಿ",
    "Farm Pond": "ಕೃಷಿ ಹೊಂಡ",
    "Open Well": "ತೆರೆದ ಬಾವಿ",
    "Borewell": "ಬೋರ್‌ವೆಲ್",
    "Both Canal and Borewell": "ಕಾಲುವೆ ಮತ್ತು ಬೋರ್‌ವೆಲ್ ಎರಡೂ",
    "Rainfed (Monsoon Dependent)": "ಮಳೆಯಾಶ್ರಿತ (ಮುಂಗಾರು ಅವಲಂಬಿತ)",
    "Rainfed": "ಮಳೆಯಾಶ್ರಿತ",
    "Limited / Protective Irrigation": "ಸೀಮಿತ / ರಕ್ಷಣಾತ್ಮಕ ನೀರಾವರಿ",
    "Other": "ಇತರೆ",
}

CROPMATCH_EXACT_KN = {
    "DECISION-SUPPORT NOTICE: Recommendations are based on verified ICAR and State Agricultural University (UAS) Package of Practices matched to your local agro-climatic zone, soil, and water supply. Market prices reflect available APMC recordings. Always consult your local Agriculture Officer or Krishi Vigyan Kendra (KVK) for farm-specific micro-planning.":
        "ನಿರ್ಧಾರ-ಬೆಂಬಲ ಸೂಚನೆ: ಈ ಶಿಫಾರಸುಗಳು ನಿಮ್ಮ ಸ್ಥಳೀಯ ಕೃಷಿ-ಹವಾಮಾನ ವಲಯ, ಮಣ್ಣು ಮತ್ತು ನೀರಿನ ಲಭ್ಯತೆಗೆ ಹೊಂದಿಕೆಯಾಗುವ ದೃಢೀಕೃತ ICAR ಮತ್ತು ರಾಜ್ಯ ಕೃಷಿ ವಿಶ್ವವಿದ್ಯಾಲಯಗಳ (UAS) ಪದ್ಧತಿಗಳ ಮೇಲೆ ಆಧಾರಿತವಾಗಿವೆ. ಮಾರುಕಟ್ಟೆ ದರಗಳು ಲಭ್ಯವಿರುವ APMC ದಾಖಲೆಗಳನ್ನು ಪ್ರತಿಬಿಂಬಿಸುತ್ತವೆ. ನಿಮ್ಮ ಹೊಲಕ್ಕೆ ನಿಖರ ಯೋಜನೆಗಾಗಿ ಸ್ಥಳೀಯ ಕೃಷಿ ಅಧಿಕಾರಿ ಅಥವಾ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ಅವರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    "Sugarcane is a 12-14 month annual crop leaving wide open furrows during the first 80-90 days. Growing maize (sweet corn), groundnut, or coriander between rows generates interim income within the first 3 months without reducing sugarcane yield, easily offsetting early weeding, fertilizer, and labor costs.":
        "ಕಬ್ಬು ವಾರ್ಷಿಕ ಬೆಳೆಯಾಗಿದ್ದು (12-14 ತಿಂಗಳು), ಮೊದಲ 80-90 ದಿನಗಳಲ್ಲಿ ಕಬ್ಬಿನ ಸಾಲುಗಳ ನಡುವೆ ವಿಶಾಲವಾದ ಖಾಲಿ ಜಾಗವಿರುತ್ತದೆ. ಈ ಹಂತದಲ್ಲಿ ಮೆಕ್ಕೆಜೋಳ, ಶೇಂಗಾ ಅಥವಾ ಕೊತ್ತಂಬರಿ ಬೆಳೆಯುವುದರಿಂದ ಕಬ್ಬಿನ ಇಳುವರಿಗೆ ಯಾವುದೇ ಧಕ್ಕೆಯಾಗದೆ ಮೊದಲ 3 ತಿಂಗಳಲ್ಲೇ ಹೆಚ್ಚುವರಿ ಆದಾಯ ಬರುತ್ತದೆ ಮತ್ತು ಕಳೆ ಕೀಳುವಿಕೆ, ರಸಗೊಬ್ಬರ ಹಾಗೂ ಕೂಲಿ ಖರ್ಚನ್ನು ಸುಲಭವಾಗಿ ಭರಿಸಬಹುದು.",
    "Turmeric takes 40-50 days to sprout and 8-9 months to harvest. Growing maize, green chilli, or coriander along bed borders shields young turmeric shoots from harsh sunlight and provides steady income within 3 months.":
        "ಅರಿಶಿನ ಮೊಳಕೆ ಬರಲು 40-50 ದಿನಗಳು ಮತ್ತು ಕೊಯ್ಲಿಗೆ 8-9 ತಿಂಗಳು ಬೇಕಾಗುತ್ತದೆ. ಇದರ ಸಾಲುಗಳ ಬದಿಯಲ್ಲಿ ಮೆಕ್ಕೆಜೋಳ, ಹಸಿರು ಮೆಣಸಿನಕಾಯಿ ಅಥವಾ ಕೊತ್ತಂಬರಿ ಬೆಳೆಯುವುದರಿಂದ ಬಿಸಿಲಿನ ತಾಪದಿಂದ ಚಿಗುರುಗಳನ್ನು ಕಾಪಾಡಬಹುದು ಮತ್ತು 3 ತಿಂಗಳೊಳಗೆ ನಿರಂತರ ಆದಾಯ ಪಡೆಯಬಹುದು.",
    "Intercropping green gram or black gram during the early cotton growth stage fixes atmospheric nitrogen into the soil and delivers the first cash harvest within 65 days.":
        "ಹತ್ತಿಯ ಆರಂಭಿಕ ಬೆಳವಣಿಗೆಯ ಹಂತದಲ್ಲಿ ಹೆಸರು ಅಥವಾ ಉದ್ದು ಬೆಳೆಯುವುದರಿಂದ ಮಣ್ಣಿಗೆ ಸಾರಜನಕ ಸಿಗುತ್ತದೆ ಮತ್ತು 65 ದಿನಗಳಲ್ಲಿ ಮೊದಲ ಫಸಲಿನ ಆದಾಯ ಲಭ್ಯವಾಗುತ್ತದೆ.",
    "Utilizing the inter-row space of sapota and pomegranate orchards during the first 3-4 years with groundnut, vegetables, watermelon, or pulses recovers orchard maintenance expenses.":
        "ಸಪೋಟ ಮತ್ತು ದಾಳಿಂಬೆ ಗಿಡಗಳ ನಡುವಿನ ಜಾಗದಲ್ಲಿ ಮೊದಲ 3-4 ವರ್ಷ ಶೇಂಗಾ, ತರಕಾರಿ, ಕಲ್ಲಂಗಡಿ ಅಥವಾ ದ್ವಿದಳ ಧಾನ್ಯಗಳನ್ನು ಬೆಳೆಯುವುದರಿಂದ ತೋಟ ನಿರ್ವಹಣೆಯ ಖರ್ಚು ಮರುಪಾವತಿಯಾಗುತ್ತದೆ.",
    "Growing green gram or soybean in Kharif followed by Bengal gram or jowar in Rabi yields two harvests per year and boosts total farm income.":
        "ಖರೀಫ್‌ನಲ್ಲಿ ಹೆಸರು ಅಥವಾ ಸೋಯಾಬೀನ್ ಬೆಳೆದ ನಂತರ ರಬಿಯಲ್ಲಿ ಕಡಲೆ ಅಥವಾ ಜೋಳ ಬೆಳೆಯುವುದರಿಂದ ವರ್ಷಕ್ಕೆ 2 ಫಸಲು ಪಡೆದು ಆದಾಯ ಹೆಚ್ಚಿಸಬಹುದು.",
    "Sugarcane Intercropping & Maximum Profit Strategy": "ಕಬ್ಬಿನ ಬೆಳೆಯ ಜೊತೆಗೆ ಅಧಿಕ ಆದಾಯದ ಮಿಶ್ರ ಬೆಳೆ ಸೂತ್ರ",
    "Turmeric High-Return Multi-Crop System": "ಅರಿಶಿನದ ಜೊತೆಗೆ ಲಾಭದಾಯಕ ಮಿಶ್ರ ಬೆಳೆ ಸೂತ್ರ",
    "Cotton & Pulse Relay Intercropping": "ಹತ್ತಿ ಮತ್ತು ಕಾಳುಬೇಳೆ ಮಿಶ್ರ ಬೆಳೆ ಪದ್ಧತಿ",
    "Orchard Floor Utilization & Intercrop Matrix": "ತೋಟಗಾರಿಕೆ ಬೆಳೆಗಳಲ್ಲಿ ಅಂತರ ಬೆಳೆ ಸೂತ್ರ",
    "Double Cropping & Soil Health Rotation Strategy": "ದ್ವಿ-ಬೆಳೆ ಮತ್ತು ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ಸೂತ್ರ",
    "100% Covers Initial Weeding & Basal Fertilizer Costs": "ಆರಂಭಿಕ ಕಳೆ ಕೀಳುವಿಕೆ ಮತ್ತು ಮೂಲ ಗೊಬ್ಬರ ವೆಚ್ಚವನ್ನು 100% ಭರಿಸುತ್ತದೆ",
    "75 – 100 Days (Early Interim Cash Flow)": "75 – 100 ದಿನಗಳು (ತ್ವರಿತ ಮಧ್ಯಂತರ ಆದಾಯ)",
}


def localize_cropmatch_options_kn(payload):
    d = copy.deepcopy(payload)
    if isinstance(d.get("soil_types"), list):
        d["soil_types"] = [
            {"id": s, "name": CROPMATCH_SOILS_KN.get(s, translate_agronomic_kn(s))}
            if isinstance(s, str) else s
            for s in d["soil_types"]
        ]
    if isinstance(d.get("water_supply_types"), list):
        d["water_supply_types"] = [
            {"id": w, "name": CROPMATCH_WATER_KN.get(w, translate_agronomic_kn(w))}
            if isinstance(w, str) else w
            for w in d["water_supply_types"]
        ]
    if isinstance(d.get("seasons"), list):
        d["seasons"] = [
            {"id": s, "name": CROPMATCH_SEASONS_KN.get(s, translate_agronomic_kn(s))}
            if isinstance(s, str) else s
            for s in d["seasons"]
        ]
    if isinstance(d.get("duration_preferences"), list):
        for dp in d["duration_preferences"]:
            if isinstance(dp, dict) and dp.get("name"):
                dp["name"] = CROPMATCH_DURATIONS_KN.get(dp["name"], translate_agronomic_kn(dp["name"]))
    if d.get("metric_label"):
        d["metric_label"] = "ತಳಿಗಳು ಮತ್ತು ಪ್ರಭೇದಗಳು"
    if d.get("description"):
        d["description"] = "ಕರ್ನಾಟಕದ ಎಲ್ಲಾ ಕೃಷಿ-ಹವಾಮಾನ ವಲಯಗಳಲ್ಲಿ 90+ ಬೆಳೆ ಕುಟುಂಬಗಳು ಮತ್ತು 35,000+ ದೃಢೀಕೃತ ತಳಿಗಳನ್ನು ಒಳಗೊಂಡ ICAR ಮತ್ತು ರಾಜ್ಯ ಕೃಷಿ ವಿಶ್ವವಿದ್ಯಾಲಯಗಳ ಸಮಗ್ರ ಡೇಟಾಬೇಸ್."
    return d


def _tr_crop_text_kn(val):
    if not isinstance(val, str) or not val.strip():
        return val
    # Only strip baked-in Kannada parentheticals inside English text (never wipe already-Kannada strings!)
    s = re.sub(r"\s*\([^)]*[\u0C80-\u0CFF][^)]*\)", "", val).strip()
    if not s:
        return val.strip()
    # If string is already mostly Kannada, leave it intact
    kn_cnt = len(re.findall(r"[\u0C80-\u0CFF]", s))
    en_cnt = len(re.findall(r"[A-Za-z]", s))
    if kn_cnt > 0 and kn_cnt >= en_cnt:
        return s

    if s in CROPMATCH_EXACT_KN:
        return CROPMATCH_EXACT_KN[s]
    # Apply exact soil/water/season dictionaries FIRST (before partial word replacements!)
    if s in CROPMATCH_SOILS_KN:
        return CROPMATCH_SOILS_KN[s]
    if s in CROPMATCH_WATER_KN:
        return CROPMATCH_WATER_KN[s]
    if s in CROPMATCH_SEASONS_KN:
        return CROPMATCH_SEASONS_KN[s]
    for ek, ev in CROPMATCH_EXACT_KN.items():
        if ek in s:
            s = s.replace(ek, ev)
    for k, v in sorted(CROPMATCH_SOILS_KN.items(), key=lambda x: -len(x[0])):
        if k in s:
            s = s.replace(k, v)
    for k, v in sorted(CROPMATCH_WATER_KN.items(), key=lambda x: -len(x[0])):
        if k in s:
            s = s.replace(k, v)
    for k, v in sorted(CROPMATCH_SEASONS_KN.items(), key=lambda x: -len(x[0])):
        if k in s:
            s = s.replace(k, v)

    # Structured sentence/template translations used by crop_recommendation_engine.py
    s = re.sub(
        r"Common District Crop #(\d+)",
        r"ಜಿಲ್ಲೆಯ ಪ್ರಮುಖ ಬೆಳೆ #\1",
        s,
    )
    s = re.sub(
        r"Common Taluk Crop #(\d+)",
        r"ತಾಲೂಕಿನ ಪ್ರಮುಖ ಬೆಳೆ #\1",
        s,
    )
    s = re.sub(
        r"Common Village Crop #(\d+)",
        r"ಗ್ರಾಮದ ಪ್ರಮುಖ ಬೆಳೆ #\1",
        s,
    )
    s = re.sub(
        r"District Majority Rank #(\d+)",
        r"ಜಿಲ್ಲೆಯ ಪ್ರಮುಖ ಶ್ರೇಣಿ #\1",
        s,
    )
    s = re.sub(
        r"(\d+)% High Confidence — Cross-Validated via (\d+) Sources",
        r"\1% ಹೆಚ್ಚಿನ ವಿಶ್ವಾಸಾರ್ಹತೆ — \2 ಮೂಲಗಳಿಂದ ದೃಢೀಕರಿಸಲಾಗಿದೆ",
        s,
    )
    s = re.sub(
        r"(\d+)% Moderate Confidence — Cross-Validated via (\d+) Sources",
        r"\1% ಮಧ್ಯಮ ವಿಶ್ವಾಸಾರ್ಹತೆ — \2 ಮೂಲಗಳಿಂದ ದೃಢೀಕರಿಸಲಾಗಿದೆ",
        s,
    )
    s = re.sub(
        r"Authentic local cultivation confirmed in ([^()]+?) \((.+?)\)\.",
        r"\1 ಪ್ರದೇಶದಲ್ಲಿ ದೃಢೀಕೃತ ಸ್ಥಳೀಯ ಬೆಳೆ (\2).",
        s,
    )
    s = re.sub(
        r"Widely cultivated commercial/staple crop in ([^()]+?) \((.+?)\) with verified regional yield performance\.",
        r"\1 ಜಿಲ್ಲೆಯಲ್ಲಿ ವ್ಯಾಪಕವಾಗಿ ಬೆಳೆಯುವ ವಾಣಿಜ್ಯ/ಪ್ರಮುಖ ಬೆಳೆ (\2) — ದೃಢೀಕೃತ ಇಳುವರಿ ದಾಖಲೆ ಇದೆ.",
        s,
    )
    s = re.sub(
        r"Agro-climatically aligned with ([^.]+)\.",
        r"\1 ಕೃಷಿ-ಹವಾಮಾನ ವಲಯಕ್ಕೆ ಸೂಕ್ತವಾಗಿದೆ.",
        s,
    )
    s = re.sub(
        r"Strong alternative option in ([^()]+?) with (?:excellent|good|high) adaptation to your field conditions\.",
        r"\1 ಜಿಲ್ಲೆಗೆ ಉತ್ತಮ ಪರ್ಯಾಯ ಬೆಳೆ — ನಿಮ್ಮ ಹೊಲದ ಪರಿಸ್ಥಿತಿಗೆ ಚೆನ್ನಾಗಿ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.",
        s,
    )
    s = re.sub(
        r"Optimal match for (.+?) soil\.",
        r"\1 ಗೆ ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆ.",
        s,
    )
    s = re.sub(
        r"Tolerant to (.+?) with organic matter supplementation\.",
        r"ಸಾವಯವ ಗೊಬ್ಬರದೊಂದಿಗೆ \1 ನಲ್ಲಿಯೂ ಚೆನ್ನಾಗಿ ಬೆಳೆಯುತ್ತದೆ.",
        s,
    )
    s = re.sub(
        r"Field soil pH not tested; regional benchmark \(([^)]+)\) referenced\.",
        r"ಮಣ್ಣಿನ pH ಪರೀಕ್ಷಿಸಲಾಗಿಲ್ಲ; ಪ್ರಾದೇಶಿಕ ಮಾನದಂಡ (\1) ಬಳಸಲಾಗಿದೆ.",
        s,
    )
    s = re.sub(
        r"Rapid (.+?) lifecycle supports quick crop turnaround and moisture conservation\.",
        r"ತ್ವರಿತ \1 ಜೀವಿತಾವಧಿಯು ಬೇಗನೆ ಬೆಳೆ ಪರಿವರ್ತನೆ ಮತ್ತು ತೇವಾಂಶ ಸಂರಕ್ಷಣೆಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ.",
        s,
    )
    s = re.sub(
        r"Thrives under rainfed conditions \(([^)]+) water requirement\)\.",
        r"ಮಳೆಯಾಶ್ರಿತ ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ಚೆನ್ನಾಗಿ ಬೆಳೆಯುತ್ತದೆ (\1 ನೀರಿನ ಅವಶ್ಯಕತೆ).",
        s,
    )
    s = re.sub(
        r"Highly responsive to assured (.+?) command\.",
        r"\1 ನೀರಾವರಿ ಸೌಲಭ್ಯದಲ್ಲಿ ಅತ್ಯುತ್ತಮ ಇಳುವರಿ ನೀಡುತ್ತದೆ.",
        s,
    )
    s = re.sub(
        r"Cultivated across ([^()]+?) \((.+?)\) with verified regional yield performance\.",
        r"\1 ಜಿಲ್ಲೆಯಲ್ಲಿ ಬೆಳೆಯಲಾಗುವ ಬೆಳೆ (\2) — ದೃಢೀಕೃತ ಇಳುವರಿ ದಾಖಲೆ ಇದೆ.",
        s,
    )
    s = re.sub(
        r"Local Village Crop #(\d+)",
        r"ಗ್ರಾಮದ ಸ್ಥಳೀಯ ಬೆಳೆ #\1",
        s,
    )
    s = re.sub(
        r"Highly Suitable for Rabi \(Winter\) — Suited for residual soil moisture & cool winter development\.",
        r"ರಬಿ (ಚಳಿಗಾಲ) ಋತುವಿಗೆ ಅತ್ಯಂತ ಸೂಕ್ತ — ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು ಚಳಿಗಾಲದ ಬೆಳವಣಿಗೆಗೆ ಉತ್ತಮ.",
        s,
    )
    s = re.sub(
        r"Suitable for Summer / Pre-Monsoon — Cultivated under protective / borewell irrigation\.",
        r"ಬೇಸಿಗೆ / ಪೂರ್ವ ಮುಂಗಾರಿಗೆ ಸೂಕ್ತ — ರಕ್ಷಣಾತ್ಮಕ / ಬೋರ್‌ವೆಲ್ ನೀರಾವರಿಯಲ್ಲಿ ಬೆಳೆಯಬಹುದು.",
        s,
    )
    s = re.sub(
        r"Year-Round / Perennial Crop — Sustainable multi-season plantation lifecycle under assured water\.",
        r"ವರ್ಷಪೂರ್ತಿ / ಬಹುವಾರ್ಷಿಕ ಬೆಳೆ — ಖಚಿತ ನೀರಾವರಿಯಲ್ಲಿ ನಿರಂತರ ಇಳುವರಿ ನೀಡುತ್ತದೆ.",
        s,
    )
    s = re.sub(
        r"Documented (Kharif|Rabi|Summer|Zaid|Perennial) Crop in (.+)",
        r"\2 ಜಿಲ್ಲೆಯಲ್ಲಿ ದಾಖಲಾದ \1 ಬೆಳೆ",
        s,
    )
    s = re.sub(
        r"Highly Suitable for (.+?) — Optimal sowing during onset of monsoon\.",
        r"\1 ಋತುವಿಗೆ ಅತ್ಯಂತ ಸೂಕ್ತ — ಮುಂಗಾರು ಆರಂಭದಲ್ಲಿ ಉತ್ತಮ ಬಿತ್ತನೆ.",
        s,
    )
    s = re.sub(
        r"Exact village-level micro-survey statistics are unavailable for '([^']+)'\. Recommendations are scientifically aggregated and cross-validated from verified ([^ ]+) District crop production census records from DES Karnataka and ICAR-KVK\. Fabricated village statistics are never substituted\.",
        r"'\1' ಗ್ರಾಮದ ಸೂಕ್ಷ್ಮ ಸಮೀಕ್ಷೆ ಅಂಕಿಅಂಶಗಳು ಲಭ್ಯವಿಲ್ಲ. DES ಕರ್ನಾಟಕ ಮತ್ತು ICAR-KVK ದೃಢೀಕೃತ \2 ಜಿಲ್ಲಾ ಬೆಳೆ ಉತ್ಪಾದನಾ ದಾಖಲೆಗಳಿಂದ ಶಿಫಾರಸುಗಳನ್ನು ಸಂಗ್ರಹಿಸಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ.",
        s,
    )

    PHRASE_REPL = (
        ("1 row in between 2 sugarcane furrows", "ಕಬ್ಬಿನ 2 ಸಾಲುಗಳ ನಡುವೆ 1 ಸಾಲು"),
        ("At sugarcane planting time or within 10 days", "ಕಬ್ಬು ನಾಟಿ ಮಾಡಿದ 0-10 ದಿನಗಳಲ್ಲಿ"),
        ("Sweet Corn", "ಸಿಹಿ ಜೋಳ"),
        ("Gokak", "ಗೋಕಾಕ"),
        ("Not provided (regional norm referenced)", "ನೀಡಲಾಗಿಲ್ಲ (ಪ್ರಾದೇಶಿಕ ಮಾನದಂಡ ಬಳಸಲಾಗಿದೆ)"),
        ("Highly Suitable", "ಅತ್ಯಂತ ಸೂಕ್ತ"),
        ("Moderately Suitable", "ಮಧ್ಯಮವಾಗಿ ಸೂಕ್ತ"),
        ("Marginally Suitable", "ಕಡಿಮೆ ಸೂಕ್ತ"),
        ("Alternative Crop", "ಪರ್ಯಾಯ ಬೆಳೆ"),
        ("Alternative", "ಪರ್ಯಾಯ"),
        ("Common Crop", "ಸ್ಥಳೀಯ ಬೆಳೆ"),
        ("Northern Dry Zone (Zone 3)", "ಉತ್ತರ ಒಣ ವಲಯ (ವಲಯ 3)"),
        ("Northern Transition Zone (Zone 8)", "ಉತ್ತರ ಸಂಕ್ರಮಣ ವಲಯ (ವಲಯ 8)"),
        ("North Eastern Dry Zone (Zone 2)", "ಈಶಾನ್ಯ ಒಣ ವಲಯ (ವಲಯ 2)"),
        ("North Eastern Transition Zone (Zone 1)", "ಈಶಾನ್ಯ ಸಂಕ್ರಮಣ ವಲಯ (ವಲಯ 1)"),
        ("Central Dry Zone (Zone 4)", "ಮಧ್ಯ ಒಣ ವಲಯ (ವಲಯ 4)"),
        ("Eastern Dry Zone (Zone 5)", "ಪೂರ್ವ ಒಣ ವಲಯ (ವಲಯ 5)"),
        ("Southern Dry Zone (Zone 6)", "ದಕ್ಷಿಣ ಒಣ ವಲಯ (ವಲಯ 6)"),
        ("Southern Transition Zone (Zone 7)", "ದಕ್ಷಿಣ ಸಂಕ್ರಮಣ ವಲಯ (ವಲಯ 7)"),
        ("Hilly Zone (Zone 9)", "ಮಲೆನಾಡು / ಗುಡ್ಡಗಾಡು ವಲಯ (ವಲಯ 9)"),
        ("Coastal Zone (Zone 10)", "ಕರಾವಳಿ ವಲಯ (ವಲಯ 10)"),
        ("Early-Maturing Catch Crop", "ಶೀಘ್ರ ಬೆಳೆಯುವ ಮಧ್ಯಂತರ ಬೆಳೆ"),
        ("Short Duration Legume", "ಅಲ್ಪಾವಧಿ ದ್ವಿದಳ ಧಾನ್ಯ"),
        ("Medium Duration Cereal", "ಮಧ್ಯಮ ಅವಧಿ ಧಾನ್ಯ"),
        ("Short Duration", "ಅಲ್ಪಾವಧಿ"),
        ("Medium Duration", "ಮಧ್ಯಮ ಅವಧಿ"),
        ("Long Duration", "ದೀರ್ಘಾವಧಿ"),
        ("Early Catch", "ಶೀಘ್ರ ಬೆಳೆ"),
        ("All Durations", "ಎಲ್ಲಾ ಅವಧಿಗಳು"),
        ("Requires well-distributed rainfall during flowering and pod development; sensitive to waterlogging.",
         "ಹೂವು ಮತ್ತು ಕಾಯಿ ಬೆಳೆಯುವ ಹಂತದಲ್ಲಿ ಸಮಾನ ಮಳೆ ಅಗತ್ಯವಿದೆ; ನೀರು ನಿಲ್ಲುವುದಕ್ಕೆ ಸೂಕ್ಷ್ಮವಾಗಿದೆ."),
        ("Tolerates moderate moisture stress; needs clear sunshine during pod setting and maturity.",
         "ಮಧ್ಯಮ ನೀರಿನ ಕೊರತೆಯನ್ನು ಸಹಿಸಿಕೊಳ್ಳುತ್ತದೆ; ಕಾಯಿ ಕಟ್ಟುವ ಮತ್ತು ಪಕ್ವವಾಗುವ ಸಮಯದಲ್ಲಿ ಸ್ಪಷ್ಟ ಬಿಸಿಲು ಅಗತ್ಯವಿದೆ."),
        ("Adequate moisture at tasseling and silking is critical; avoid severe waterlogging.",
         "ಹೂವು ಮತ್ತು ತೆನೆ ಬರುವ ಹಂತದಲ್ಲಿ ಸಾಕಷ್ಟು ತೇವಾಂಶ ಅತ್ಯಗತ್ಯ; ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ."),
        ("Field soil pH was not provided; standard regional soil pH range assumed.",
         "ಮಣ್ಣಿನ pH ಮೌಲ್ಯವನ್ನು ನೀಡಲಾಗಿಲ್ಲ; ಪ್ರಾದೇಶಿಕ ಮಾನದಂಡದ pH ವ್ಯಾಪ್ತಿಯನ್ನು ಬಳಸಲಾಗಿದೆ."),
        ("Optimal match for your selected soil, water availability, and cultivation season.",
         "ನಿಮ್ಮ ಆಯ್ಕೆಯ ಮಣ್ಣು, ನೀರಿನ ಲಭ್ಯತೆ ಮತ್ತು ಬೆಳೆಯ ಋತುವಿಗೆ ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆ."),
        ("Optimal match for", "ಉತ್ತಮ ಹೊಂದಾಣಿಕೆ:"),
        ("District Average", "ಜಿಲ್ಲಾ ಸರಾಸರಿ"),
        ("Belagavi Census", "ಬೆಳಗಾವಿ ಗಣತಿ"),
        ("Census", "ಗಣತಿ"),
        ("Tonnes", "ಟನ್"),
        ("Moderate", "ಮಧ್ಯಮ"),
        ("Very High", "ಅತಿ ಹೆಚ್ಚು"),
        ("High", "ಹೆಚ್ಚು"),
        ("Low", "ಕಡಿಮೆ"),
        ("Medium Black", "ಮಧ್ಯಮ ಕಪ್ಪು"),
        ("Deep Black", "ಆಳವಾದ ಕಪ್ಪು"),
        ("Black", "ಕಪ್ಪು"),
        ("Red Sandy Loam", "ಕೆಂಪು ಮರಳು ಗೋಡು"),
        ("Red Loamy", "ಕೆಂಪು ಗೋಡು"),
        ("Clay Loam", "ಜೇಡಿ ಗೋಡು"),
        ("Sandy Loam", "ಮರಳು ಗೋಡು"),
        ("Alluvial", "ಮೆಕ್ಕಲು"),
        ("Loamy", "ಗೋಡು"),
        ("Laterite", "ಲ್ಯಾಟರೈಟ್"),
        ("days", "ದಿನಗಳು"),
        ("Day ", "ದಿನ "),
        ("APMC Yard", "APMC ಮಾರುಕಟ್ಟೆ"),
        ("Official APMC / Agmarknet Advisory", "ಅಧಿಕೃತ APMC / ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ ಸಲಹೆ"),
        ("Sow ", "ಬಿತ್ತನೆ: "),
        ("Integrated Fall Armyworm management via pheromone traps and biopesticides.",
         "ಫೆರೋಮೋನ್ ಬಲೆ ಮತ್ತು ಜೈವಿಕ ಕೀಟನಾಶಕಗಳ ಮೂಲಕ ಸಮಗ್ರ ಸೈನಿಕ ಹುಳು ನಿರ್ವಹಣೆ."),
        ("Timely weed control at 20 and 40 DAS.",
         "ಬಿತ್ತನೆಯ 20 ಮತ್ತು 40 ದಿನಗಳ ನಂತರ ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಕಳೆ ನಿಯಂತ್ರಣ ಮಾಡಿ."),
        ("with Bradyrhizobium seed inoculation.",
         "— ಬ್ರಾಡಿರೈಜೋಬಿಯಂ ಬೀಜೋಪಚಾರದೊಂದಿಗೆ ಬಿತ್ತಿ."),
        ("with Rhizobium seed treatment.",
         "— ರೈಜೋಬಿಯಂ ಬೀಜೋಪಚಾರದೊಂದಿಗೆ ಬಿತ್ತಿ."),
        ("1 protective spray against pod borers at flowering.",
         "ಹೂವು ಬಿಡುವ ಹಂತದಲ್ಲಿ ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು ನಿಯಂತ್ರಣಕ್ಕೆ 1 ರಕ್ಷಣಾತ್ಮಕ ಸಿಂಪರಣೆ ಮಾಡಿ."),
        ("Spacing ", "ಅಂತರ: "),
        (" at ", " ಅಂತರದಲ್ಲಿ: "),
        (" or ", " ಅಥವಾ "),
        (" and ", " ಮತ್ತು "),
        ("Major cultivation across ", "ಪ್ರಮುಖ ಬೆಳೆ ಪ್ರದೇಶಗಳು: "),
        ("Directorate of Economics & Statistics (DES) Karnataka", "ಕರ್ನಾಟಕ ಆರ್ಥಿಕ ಮತ್ತು ಸಾಂಖ್ಯಿಕ ನಿರ್ದೇಶನಾಲಯ (DES)"),
        ("District Agronomic Survey", "ಜಿಲ್ಲಾ ಕೃಷಿ ಸಮೀಕ್ಷೆ"),
        ("Optimal", "ಉತ್ತಮ"),
        ("Suitable", "ಸೂಕ್ತ"),
        ("selected soil", "ಆಯ್ಕೆ ಮಾಡಿದ ಮಣ್ಣು"),
        ("water availability", "ನೀರಿನ ಲಭ್ಯತೆ"),
        ("cultivation season", "ಬೆಳೆ ಋತು"),
        (" soil.", " ಮಣ್ಣು."),
    )
    for en_p, kn_p in PHRASE_REPL:
        if en_p in s:
            s = s.replace(en_p, kn_p)

    s = translate_dates_kn(s)
    s = translate_state_kn(s)
    s = translate_agronomic_kn(s)
    for en_c, kn_c in COMMODITIES_KN.items():
        s = re.sub(rf"\b{re.escape(en_c)}\b", kn_c, s)
    # Clean unit abbreviations in Kannada prose
    s = re.sub(r"\b(\d[\d,]*)\s+Ha\b", r"\1 ಹೆ.", s)
    return s


def localize_cropmatch_kn(payload):
    d = copy.deepcopy(payload)
    seen_crops = set()
    # Top-level notes & notices
    for fld in ("location_note", "disclaimer", "summary", "note", "message", "recommendation_summary", "agro_climatic_summary"):
        if isinstance(d.get(fld), str):
            d[fld] = _tr_crop_text_kn(d[fld])

    if isinstance(d.get("field_conditions"), dict):
        fc = d["field_conditions"]
        for fld in ("location_display", "agro_climatic_zone", "soil_type", "water_availability", "cultivation_season", "duration_preference", "soil_ph"):
            if isinstance(fc.get(fld), str):
                fc[fld] = _tr_crop_text_kn(fc[fld])

    if isinstance(d.get("location"), dict):
        for fld in ("name", "location_detail", "district", "taluk", "village", "agro_climatic_zone", "granularity_notice", "data_source", "note"):
            if isinstance(d["location"].get(fld), str):
                d["location"][fld] = _tr_crop_text_kn(d["location"][fld]).replace("Bagalkote", "ಬಾಗಲಕೋಟೆ")

    if isinstance(d.get("zone"), dict):
        for fld in ("name", "description", "rainfall_mm"):
            if isinstance(d["zone"].get(fld), str):
                d["zone"][fld] = _tr_crop_text_kn(d["zone"][fld])
        if isinstance(d["zone"].get("primary_soils"), list):
            d["zone"]["primary_soils"] = [_tr_crop_text_kn(x) for x in d["zone"]["primary_soils"]]
    elif isinstance(d.get("zone"), str):
        d["zone"] = _tr_crop_text_kn(d["zone"])

    if isinstance(d.get("environmental"), dict):
        if isinstance(d["environmental"].get("summary"), str):
            d["environmental"]["summary"] = _tr_crop_text_kn(d["environmental"]["summary"])

    if isinstance(d.get("satellite"), dict):
        if isinstance(d["satellite"].get("message"), str):
            d["satellite"]["message"] = _tr_crop_text_kn(d["satellite"]["message"])

    def _loc_crop_rec(c):
        if not isinstance(c, dict):
            return c
        cid = id(c)
        if cid in seen_crops:
            return c
        seen_crops.add(cid)
        cname = c.get("crop_name") or c.get("name") or c.get("crop") or ""
        if cname:
            from sa_lang import strip_kn_for_en
            clean_en = strip_kn_for_en(str(cname)).strip()
            key_guess = str(c.get("crop_key") or clean_en.lower().split()[0])
            kn_name = c.get("name_kn") or translate_crop_name_kn(key_guess, "")
            if not kn_name or kn_name == clean_en:
                kn_name = COMMODITIES_KN.get(clean_en, "")
            if not kn_name or kn_name == clean_en:
                # Handle "Green Gram / Moong Bean" or "Maize / Corn"
                first_part = clean_en.split("/")[0].strip()
                kn_name = COMMODITIES_KN.get(first_part, _tr_crop_text_kn(clean_en))
            if c.get("crop_name"):
                c["crop_name_en"] = clean_en
                c["crop_name"] = kn_name
            if c.get("name"):
                c["name_en"] = clean_en
                c["name"] = kn_name
        for fld in (
            "summary", "reason", "match_summary", "suitability_label", "crop_type_label",
            "duration", "crop_duration", "duration_label", "duration_category",
            "sowing_window", "harvest_window", "expected_harvest_window",
            "season", "best_season", "current_season_suitability",
            "water_requirement", "water_note", "compatible_soil",
            "soil_compatibility", "soil_note", "ph_note", "market_note",
            "local_evidence", "why_suitable", "practical_recommendation",
            "environmental_considerations", "confidence_level",
            "agronomic_note", "recommendation", "caution", "tip", "yield_estimate",
            "locality_district",
        ):
            if isinstance(c.get(fld), str):
                c[fld] = _tr_crop_text_kn(c[fld])
        for lfld in ("reasons", "match_reasons", "highlights", "tips", "warnings", "suitable_varieties", "benefits"):
            if isinstance(c.get(lfld), list):
                c[lfld] = [_tr_crop_text_kn(x) if isinstance(x, str) else x for x in c[lfld]]
            elif isinstance(c.get(lfld), str):
                c[lfld] = _tr_crop_text_kn(c[lfld])
        lce = c.get("local_cultivation_evidence")
        if isinstance(lce, dict):
            for fld in ("area_display", "production_display", "yield_display", "majority_share_label", "prominence_notes", "status_tag", "data_source"):
                if isinstance(lce.get(fld), str):
                    lce[fld] = _tr_crop_text_kn(lce[fld])
        mi = c.get("market_info")
        if isinstance(mi, dict):
            for fld in ("market", "source"):
                if isinstance(mi.get(fld), str):
                    mi[fld] = _tr_crop_text_kn(mi[fld])
        vs = c.get("verified_source")
        if isinstance(vs, dict):
            for fld in ("name", "external_source"):
                if isinstance(vs.get(fld), str):
                    vs[fld] = _tr_crop_text_kn(vs[fld])
        return c

    for list_key in ("recommended_crops", "recommendations", "crops", "alternatives", "results"):
        if isinstance(d.get(list_key), list):
            d[list_key] = [_loc_crop_rec(x) for x in d[list_key]]

    ic = d.get("intercropping_advisory")
    if isinstance(ic, dict):
        for fld in ("strategy_title", "primary_crop", "why_income_increases"):
            if isinstance(ic.get(fld), str):
                ic[fld] = _tr_crop_text_kn(ic[fld])
        fs = ic.get("financial_summary")
        if isinstance(fs, dict):
            for fld in ("additional_net_income", "payback_window", "weeding_fertilizer_cost_offset"):
                if isinstance(fs.get(fld), str):
                    fs[fld] = _tr_crop_text_kn(fs[fld])
        for rec in ic.get("recommended_intercrops") or []:
            if isinstance(rec, dict):
                for fld in ("intercrop_name", "spacing", "sowing_time", "harvest_window", "additional_income", "agronomic_benefit"):
                    if isinstance(rec.get(fld), str):
                        rec[fld] = _tr_crop_text_kn(rec[fld])
    return d
