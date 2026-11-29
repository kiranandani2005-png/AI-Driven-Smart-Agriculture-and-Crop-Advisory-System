# -*- coding: utf-8 -*-
"""
Smart Agriculture - AgriStore Kannada Localization Module
=========================================================
Accurate, farmer-friendly Kannada translations for all AgriStore products,
categories, descriptions, package sizes, price types, availability labels,
sellers, locations, cart items, and order statuses.

Preserves standard scientific terms, chemical formulas, grades, model codes,
and brand abbreviations (DAP 18:46:0, NPK 10:26:26, 19:19:19, HD-2967,
RNR-15048, DKC-9108, 10000 PPM, 16L 12V, 7 HP, 16mm, PMKSY, SRI, IFFCO,
KRIBHCO, KSSC, NSC, FPO, MRP, COD, kg, L, etc.).
Never mutates original English datasets or database records.
"""
import copy
import re

try:
    from fertilizer_kn import translate_state_kn
except Exception:
    def translate_state_kn(t): return t

CATEGORIES_KN = {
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
}

PRODUCTS_TITLE_KN = {
    "Neem Coated Urea (45 kg Bag)": "ಬೇವು ಲೇಪಿತ ಯೂರಿಯಾ (45 kg ಚೀಲ)",
    "Neem Coated Urea (45 kg Bag) - Belagavi RSK": "ಬೇವು ಲೇಪಿತ ಯೂರಿಯಾ (45 kg ಚೀಲ) - ಬೆಳಗಾವಿ RSK",
    "Di-Ammonium Phosphate (DAP 18:46:0) - 50 kg Bag": "ಡಿಎಪಿ (DAP 18:46:0) - 50 kg ಚೀಲ",
    "Di-Ammonium Phosphate (DAP 18:46:0) - PKPS Raibag": "ಡಿಎಪಿ (DAP 18:46:0) - PKPS ರಾಯಬಾಗ",
    "Muriate of Potash (MOP 0:0:60) - 50 kg Bag": "ಪೊಟ್ಯಾಶ್ (MOP 0:0:60) - 50 kg ಚೀಲ",
    "NPK Complex 10:26:26 (IFFCO) - 50 kg Bag": "NPK ಸಂಯುಕ್ತ ಗೊಬ್ಬರ 10:26:26 (IFFCO) - 50 kg ಚೀಲ",
    "Single Super Phosphate (SSP 16% Granular) - 50 kg Bag": "ಸಿಂಗಲ್ ಸೂಪರ್ ಫಾಸ್ಫೇಟ್ (SSP 16% ಕಾಳು) - 50 kg ಚೀಲ",
    "Water Soluble NPK 19:19:19 Foliar Grade - 1 kg Pouch": "ನೀರಿನಲ್ಲಿ ಕರಗುವ NPK 19:19:19 (ಎಲೆ ಸಿಂಪಡಣೆ) - 1 kg ಪ್ಯಾಕ್",
    "Zinc Sulphate Heptahydrate 21% - 5 kg Bag": "ಸತು ಸಲ್ಫೇಟ್ (ZnSO₄ 21%) - 5 kg ಚೀಲ",
    "Enriched Vermicompost (Organic Soil Conditioner) - 50 kg Bag": "ಸಮೃದ್ಧ ಎರೆಹುಳು ಗೊಬ್ಬರ (ಸಾವಯವ ಮಣ್ಣು ಸುಧಾರಕ) - 50 kg ಚೀಲ",
    "Enriched Vermicompost (Dharwad Agri Bio-Unit) - 50 kg Bag": "ಸಮೃದ್ಧ ಎರೆಹುಳು ಗೊಬ್ಬರ (ಧಾರವಾಡ ಬಯೋ-ಯೂನಿಟ್) - 50 kg ಚೀಲ",
    "Pure Cold-Pressed Neem Cake - 50 kg Bag": "ಶುದ್ಧ ಬೇವಿನ ಹಿಂಡಿ - 50 kg ಚೀಲ",
    "Liquid Bio-Fertilizer Consortium (Rhizobium + Azotobacter + PSB) - 1 Litre": "ದ್ರವ ಜೈವಿಕ ಗೊಬ್ಬರ ಮಿಶ್ರಣ (Rhizobium + Azotobacter + PSB) - 1 L",
    "Trichoderma viride 1% WP Bio-Fungicide - 1 kg Pack": "ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ (Trichoderma viride 1% WP) ಜೈವಿಕ ಶಿಲೀಂಧ್ರನಾಶಕ - 1 kg ಪ್ಯಾಕ್",
    "Neem Oil 10000 PPM Bio-Pesticide (EC Formulation) - 1 Litre": "ಬೇವಿನ ಎಣ್ಣೆ (10000 PPM EC) ಜೈವಿಕ ಕೀಟನಾಶಕ - 1 L",
    "Certified Wheat Seeds HD-2967 (Pusa Yashasvi) - 40 kg Bag": "ದೃಢೀಕೃತ ಗೋಧಿ ಬೀಜ HD-2967 (Pusa Yashasvi) - 40 kg ಚೀಲ",
    "Certified Paddy Seeds RNR-15048 (Telangana Sona) - 25 kg Bag": "ದೃಢೀಕೃತ ಭತ್ತದ ಬೀಜ RNR-15048 (Telangana Sona) - 25 kg ಚೀಲ",
    "Salem Turmeric Seed Rhizomes (Mother Rhizomes) - 50 kg Lot": "ಸೇಲಂ ಅರಿಶಿನ ಬೀಜ ಗಡ್ಡೆಗಳು (ತಾಯಿ ಗಡ್ಡೆ) - 50 kg",
    "Hybrid Maize Seeds DKC-9108 - 4 kg Bag": "ಸಂಕರಣ ಮೆಕ್ಕೆಜೋಳ ಬೀಜ DKC-9108 - 4 kg ಚೀಲ",
    "16L 12V Battery-Operated Knapsack Sprayer": "16L 12V ಬ್ಯಾಟರಿ ಚಾಲಿತ ನ್ಯಾಪ್‌ಸ್ಯಾಕ್ ಸ್ಪ್ರೇಯರ್",
    "Heavy Duty Rotary Cono Weeder for Paddy (SRI)": "ಭತ್ತಕ್ಕೆ ಹೆವಿ ಡ್ಯೂಟಿ ರೋಟರಿ ಕೋನೋ ವೀಡರ್ (SRI)",
    "7 HP Petrol Power Tiller / Cultivator (Rotavator Attachment Included)": "7 HP ಪೆಟ್ರೋಲ್ ಪವರ್ ಟಿಲ್ಲರ್ / ಕಲ್ಟಿವೇಟರ್ (ರೋಟವೇಟರ್ ಸಹಿತ)",
    "0.5 Acre Inline Drip Irrigation Kit 16mm (PMKSY Compliant)": "0.5 ಎಕರೆ ಇನ್‌ಲೈನ್ ಹನಿ ನೀರಾವರಿ ಕಿಟ್ 16mm (PMKSY ಮಾನ್ಯತೆ)",
    "Heavy Duty 1.5 Inch Rain Gun Sprinkler with Adjustable Tripod": "ಹೆವಿ ಡ್ಯೂಟಿ 1.5 ಇಂಚು ರೈನ್ ಗನ್ ಸ್ಪ್ರಿಂಕ್ಲರ್ (ಟ್ರೈಪಾಡ್ ಸಹಿತ)",
    "Agricultural Gypsum (Soil Amendment for Sodic & Heavy Clay Soils) - 50 kg Bag": "ಕೃಷಿ ಜಿಪ್ಸಂ (ಕ್ಷಾರ ಮತ್ತು ಭಾರೀ ಜೇಡಿ ಮಣ್ಣು ಸುಧಾರಕ) - 50 kg ಚೀಲ",
    "Organic Sugarcane Jaggery (Bella) - 50 kg Box": "ಸಾವಯವ ಕಬ್ಬಿನ ಬೆಲ್ಲ - 50 kg ಬಾಕ್ಸ್",
    "Dried Turmeric Fingers (Grade-A Salem Hand-Sorted) - 100 kg Lot": "ಒಣ ಅರಿಶಿನ ಗಡ್ಡೆಗಳು (ಗ್ರೇಡ್-A ಸೇಲಂ) - 100 kg",
}

PRICE_TYPES_KN = {
    "statutory_mrp": "ಸರ್ಕಾರಿ ನಿಗದಿತ MRP",
    "retail_price": "ಚಿಲ್ಲರೆ ದರ",
    "fpo_price": "FPO ದರ",
    "subsidized_price": "ಸಬ್ಸಿಡಿ ದರ",
    "wholesale_price": "ಸಗಟು ದರ",
    "seller_price": "ಮಾರಾಟಗಾರರ ದರ",
    "farmer_direct": "ರೈತರಿಂದ ನೇರ ದರ",
}

AVAILABILITY_KN = {
    "available": "ಲಭ್ಯವಿದೆ",
    "in_stock": "ಲಭ್ಯವಿದೆ",
    "limited": "ಸೀಮಿತ ದಾಸ್ತಾನು",
    "low_stock": "ಕಡಿಮೆ ದಾಸ್ತಾನು",
    "out_of_stock": "ದಾಸ್ತಾನು ಇಲ್ಲ",
    "unavailable": "ಲಭ್ಯವಿಲ್ಲ",
}

ORDER_STATUS_KN = {
    "pending": "ಬಾಕಿ ಇದೆ",
    "pending_payment": "ಪಾವತಿ ಬಾಕಿ ಇದೆ",
    "placed": "ಆರ್ಡರ್ ಆಗಿದೆ",
    "confirmed": "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    "processing": "ಸಿದ್ಧವಾಗುತ್ತಿದೆ",
    "packed": "ಪ್ಯಾಕ್ ಆಗಿದೆ",
    "shipped": "ರವಾನಿಸಲಾಗಿದೆ",
    "dispatched": "ಕಳುಹಿಸಲಾಗಿದೆ",
    "out_for_delivery": "ವಿತರಣೆಗೆ ಹೊರಟಿದೆ",
    "delivered": "ತಲುಪಿಸಲಾಗಿದೆ",
    "cancelled": "ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ",
    "failed": "ವಿಫಲವಾಗಿದೆ",
}

PAYMENT_STATUS_KN = {
    "pending": "ಬಾಕಿ ಇದೆ",
    "paid": "ಪಾವತಿಯಾಗಿದೆ",
    "captured": "ಪಾವತಿಯಾಗಿದೆ",
    "cod": "ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ (COD)",
    "cod_pending": "ವಿತರಣೆ ವೇಳೆ ಪಾವತಿ (COD)",
    "failed": "ವಿಫಲವಾಗಿದೆ",
    "refunded": "ಮರುಪಾವತಿಯಾಗಿದೆ",
}

DESC_REPLACEMENTS_KN = [
    ("High-nitrogen", "ಹೆಚ್ಚಿನ ಸಾರಜನಕದ (N)"),
    ("Slow-release", "ನಿಧಾನವಾಗಿ ಬಿಡುಗಡೆಯಾಗುವ"),
    ("Water soluble", "ನೀರಿನಲ್ಲಿ ಕರಗುವ"),
    ("Water-soluble", "ನೀರಿನಲ್ಲಿ ಕರಗುವ"),
    ("Cold-pressed", "ಶೀತ-ಒತ್ತಿದ ಶುದ್ಧ"),
    ("Organic", "ಸಾವಯವ"),
    ("organic", "ಸಾವಯವ"),
    ("Certified", "ದೃಢೀಕೃತ"),
    ("certified", "ದೃಢೀಕೃತ"),
    ("High-yielding", "ಅಧಿಕ ಇಳುವರಿ"),
    ("high-yielding", "ಅಧಿಕ ಇಳುವರಿ"),
    ("soil conditioner", "ಮಣ್ಣು ಸುಧಾರಕ"),
    ("soil amendment", "ಮಣ್ಣು ಸುಧಾರಕ"),
    ("bio-fungicide", "ಜೈವಿಕ ಶಿಲೀಂಧ್ರನಾಶಕ"),
    ("bio-pesticide", "ಜೈವಿಕ ಕೀಟನಾಶಕ"),
    ("bio-fertilizer", "ಜೈವಿಕ ಗೊಬ್ಬರ"),
    ("Bio-fertilizer", "ಜೈವಿಕ ಗೊಬ್ಬರ"),
    ("suitable for", "ಇದಕ್ಕೆ ಸೂಕ್ತ:"),
    ("Suitable for", "ಇದಕ್ಕೆ ಸೂಕ್ತ:"),
    ("Recommended for", "ಶಿಫಾರಸು ಮಾಡಲಾಗುತ್ತದೆ:"),
    ("recommended for", "ಶಿಫಾರಸು ಮಾಡಲಾಗುತ್ತದೆ:"),
    ("ideal for", "ಇದಕ್ಕೆ ಆದರ್ಶ:"),
    ("Ideal for", "ಇದಕ್ಕೆ ಆದರ್ಶ:"),
    ("Improves", "ಸುಧಾರಿಸುತ್ತದೆ:"),
    ("improves", "ಸುಧಾರಿಸುತ್ತದೆ"),
    ("Increases", "ಹೆಚ್ಚಿಸುತ್ತದೆ:"),
    ("Promotes", "ಉತ್ತೇಜಿಸುತ್ತದೆ:"),
    ("Prevents", "ತಡೆಯುತ್ತದೆ:"),
    ("Controls", "ನಿಯಂತ್ರಿಸುತ್ತದೆ:"),
    ("Effective against", "ಇದರ ವಿರುದ್ಧ ಪರಿಣಾಮಕಾರಿ:"),
    ("seed treatment", "ಬೀಜೋಪಚಾರ"),
    ("soil application", "ಮಣ್ಣಿಗೆ ಬಳಕೆ"),
    ("foliar spray", "ಎಲೆ ಸಿಂಪಡಣೆ"),
    ("drip irrigation", "ಹನಿ ನೀರಾವರಿ"),
    ("sprinkler irrigation", "ತುಂತುರು ನೀರಾವರಿ"),
    ("root development", "ಬೇರು ಬೆಳವಣಿಗೆ"),
    ("flowering", "ಹೂಬಿಡುವಿಕೆ"),
    ("fruit setting", "ಕಾಯಿ ಕಟ್ಟುವಿಕೆ"),
    ("crop yield", "ಬೆಳೆ ಇಳುವರಿ"),
    ("soil fertility", "ಮಣ್ಣಿನ ಫಲವತ್ತತೆ"),
    ("soil health", "ಮಣ್ಣಿನ ಆರೋಗ್ಯ"),
    ("water retention", "ನೀರು ಹಿಡಿದಿಟ್ಟುಕೊಳ್ಳುವ ಸಾಮರ್ಥ್ಯ"),
    ("drought tolerance", "ಬರ ಸಹಿಷ್ಣುತೆ"),
    ("disease resistance", "ರೋಗ ನಿರೋಧಕ ಶಕ್ತಿ"),
    ("all crops", "ಎಲ್ಲಾ ಬೆಳೆಗಳು"),
    ("paddy", "ಭತ್ತ"),
    ("sugarcane", "ಕಬ್ಬು"),
    ("maize", "ಮೆಕ್ಕೆಜೋಳ"),
    ("wheat", "ಗೋಧಿ"),
    ("cotton", "ಹತ್ತಿ"),
    ("vegetables", "ತರಕಾರಿಗಳು"),
    ("fruits", "ಹಣ್ಣುಗಳು"),
    ("pulses", "ಬೇಳೆಕಾಳುಗಳು"),
    ("oilseeds", "ಎಣ್ಣೆಕಾಳುಗಳು"),
    ("turmeric", "ಅರಿಶಿನ"),
    ("farmers", "ರೈತರಿಗೆ"),
    ("basal dose", "ಮೂಲ ಗೊಬ್ಬರ"),
    ("top dressing", "ಮೇಲು ಗೊಬ್ಬರ"),
    ("balanced nutrition", "ಸಮತೋಲಿತ ಪೋಷಣೆ"),
    ("nitrogen", "ಸಾರಜನಕ (N)"),
    ("phosphorus", "ರಂಜಕ (P)"),
    ("potassium", "ಪೊಟ್ಯಾಸಿಯಮ್ (K)"),
    ("zinc", "ಸತು (Zn)"),
    ("sulphur", "ಗಂಧಕ (S)"),
    ("calcium", "ಕ್ಯಾಲ್ಸಿಯಂ (Ca)"),
    ("micronutrients", "ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶಗಳು"),
    ("fungal diseases", "ಶಿಲೀಂಧ್ರ ರೋಗಗಳು"),
    ("root rot", "ಬೇರು ಕೊಳೆ ರೋಗ"),
    ("sucking pests", "ರಸ ಹೀರುವ ಕೀಟಗಳು"),
    ("aphids", "ಹೇನುಗಳು"),
    ("thrips", "ಥ್ರಿಪ್ಸ್"),
    ("whitefly", "ಬಿಳಿ ನೊಣ"),
    ("per acre", "ಪ್ರತಿ ಎಕರೆಗೆ"),
    ("per hectare", "ಪ್ರತಿ ಹೆಕ್ಟೇರಿಗೆ"),
    ("kg Bag", "kg ಚೀಲ"),
    ("kg Pack", "kg ಪ್ಯಾಕ್"),
    ("kg Pouch", "kg ಪ್ಯಾಕ್"),
    ("kg Box", "kg ಬಾಕ್ಸ್"),
    ("kg Lot", "kg ಲಾಟ್"),
    ("Litre Bottle", "L ಬಾಟಲ್"),
    ("Unit Box", "ಘಟಕ ಬಾಕ್ಸ್"),
    ("Complete 0.5 Acre Kit", "ಪೂರ್ಣ 0.5 ಎಕರೆ ಕಿಟ್"),
    ("1 Set (Gun + MS Tripod)", "1 ಸೆಟ್ (ಗನ್ + ಟ್ರೈಪಾಡ್)"),
    ("1 Machine Unit", "1 ಯಂತ್ರ"),
    ("1 Unit", "1 ಘಟಕ"),
    ("Raitha Samparka Kendra", "ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ"),
    ("APMC Yard", "APMC ಮಂಡಿ"),
    ("Market Yard", "ಮಾರುಕಟ್ಟೆ ಪ್ರಾಂಗಣ"),
    ("Station Road", "ಸ್ಟೇಷನ್ ರಸ್ತೆ"),
    ("College Road", "ಕಾಲೇಜು ರಸ್ತೆ"),
    ("Main Road", "ಮುಖ್ಯ ರಸ್ತೆ"),
    ("Raibag", "ರಾಯಬಾಗ"),
    ("Gokak", "ಗೋಕಾಕ"),
    ("Mudhol", "ಮುಧೋಳ"),
    ("Handigund", "ಹಂದಿಗುಂದ"),
    ("Bagalkote", "ಬಾಗಲಕೋಟೆ"),
    ("Bagalkot", "ಬಾಗಲಕೋಟೆ"),
]


def _tr_pkg_kn(pkg):
    if not pkg or not isinstance(pkg, str):
        return pkg
    out = pkg
    for en, kn in [
        ("Complete 0.5 Acre Kit", "ಪೂರ್ಣ 0.5 ಎಕರೆ ಕಿಟ್"),
        ("1 Set (Gun + MS Tripod)", "1 ಸೆಟ್ (ಗನ್ + ಟ್ರೈಪಾಡ್)"),
        ("1 Machine Unit", "1 ಯಂತ್ರ"),
        ("1 Litre Bottle", "1 L ಬಾಟಲ್"),
        ("1 Unit Box", "1 ಘಟಕ ಬಾಕ್ಸ್"),
        ("1 Unit", "1 ಘಟಕ"),
        ("Bag", "ಚೀಲ"),
        ("Pack", "ಪ್ಯಾಕ್"),
        ("Pouch", "ಪ್ಯಾಕ್"),
        ("Box", "ಬಾಕ್ಸ್"),
        ("Lot", "ಲಾಟ್"),
        ("Bottle", "ಬಾಟಲ್"),
    ]:
        out = out.replace(en, kn)
    return out


def _tr_desc_kn(text):
    if not text or not isinstance(text, str):
        return text
    out = text
    for en, kn in sorted(DESC_REPLACEMENTS_KN, key=lambda x: -len(x[0])):
        if en in out:
            out = out.replace(en, kn)
    out = translate_state_kn(out)
    return out


def _tr_title_kn(title):
    if not title or not isinstance(title, str):
        return title
    if title in PRODUCTS_TITLE_KN:
        return PRODUCTS_TITLE_KN[title]
    return _tr_desc_kn(title)


def _localize_listing_kn(item):
    if not isinstance(item, dict):
        return item
    it = dict(item)
    if it.get("title"):
        it["title_en"] = it["title"]
        it["title"] = _tr_title_kn(it["title"])
    if it.get("category"):
        it["category_en"] = it["category"]
        it["category_kn"] = CATEGORIES_KN.get(it["category"], it["category"])
    if it.get("description"):
        it["description_en"] = it["description"]
        it["description"] = _tr_desc_kn(it["description"])
    if it.get("package_size"):
        it["package_size"] = _tr_pkg_kn(it["package_size"])
    if it.get("price_type"):
        it["price_type_label"] = PRICE_TYPES_KN.get(it["price_type"], it["price_type"])
    if it.get("availability"):
        it["availability_label"] = AVAILABILITY_KN.get(str(it["availability"]).lower(), it["availability"])
    if it.get("seller_name"):
        it["seller_name"] = _tr_desc_kn(it["seller_name"])
    if it.get("location_name"):
        it["location_name"] = _tr_desc_kn(it["location_name"])
    if it.get("district"):
        it["district_en"] = it["district"]
        it["district"] = _tr_desc_kn(it["district"])
    if it.get("state"):
        it["state"] = translate_state_kn(it["state"])
    return it


def localize_marketplace_list_kn(payload):
    d = copy.deepcopy(payload)
    d["listings"] = [_localize_listing_kn(x) for x in d.get("listings") or []]
    if isinstance(d.get("categories"), list):
        new_cats = []
        for c in d["categories"]:
            if isinstance(c, dict):
                nc = dict(c)
                raw = nc.get("name", "")
                nc["value"] = raw
                nc["label_kn"] = CATEGORIES_KN.get(raw, raw)
                new_cats.append(nc)
            else:
                new_cats.append(c)
        d["categories"] = new_cats
    if isinstance(d.get("nearby_sellers"), list):
        d["nearby_sellers"] = [_localize_listing_kn(x) for x in d["nearby_sellers"]]
    if d.get("recommended_for_crop") and isinstance(d["recommended_for_crop"].get("items"), list):
        d["recommended_for_crop"]["items"] = [
            _localize_listing_kn(x) for x in d["recommended_for_crop"]["items"]
        ]
    d["note"] = (
        "ಈ ಉತ್ಪನ್ನಗಳನ್ನು ಕೃಷಿ ಅಧಿಕಾರಿಗಳು/ನಿರ್ವಾಹಕರು ಮತ್ತು ದೃಢೀಕೃತ ಮಾರಾಟಗಾರರು ಪ್ರಕಟಿಸಿದ್ದಾರೆ. "
        "ನೇರ ಮಾರಾಟಗಾರರ ಸಂಪರ್ಕ ಮತ್ತು ಅಧಿಕೃತ ಖರೀದಿ ವಿನಂತಿಗಳು ಲಭ್ಯವಿವೆ."
    )
    return d


def localize_marketplace_detail_kn(payload):
    d = copy.deepcopy(payload)
    if d.get("listing"):
        d["listing"] = _localize_listing_kn(d["listing"])
    if isinstance(d.get("alternatives"), list):
        d["alternatives"] = [_localize_listing_kn(x) for x in d["alternatives"]]
    return d


def localize_marketplace_cart_kn(payload):
    d = copy.deepcopy(payload)
    d["items"] = [_localize_listing_kn(x) for x in d.get("items") or []]
    return d


def localize_marketplace_orders_kn(payload):
    d = copy.deepcopy(payload)
    def _loc_order(o):
        if not isinstance(o, dict):
            return o
        no = dict(o)
        if no.get("order_status"):
            no["order_status_label"] = ORDER_STATUS_KN.get(str(no["order_status"]).lower(), no["order_status"])
        if no.get("status"):
            no["status_label"] = ORDER_STATUS_KN.get(str(no["status"]).lower(), no["status"])
        if no.get("payment_status"):
            no["payment_status_label"] = PAYMENT_STATUS_KN.get(str(no["payment_status"]).lower(), no["payment_status"])
        if no.get("payment_method"):
            pm = str(no["payment_method"]).lower()
            no["payment_method_label"] = "ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ (COD)" if pm == "cod" else "ಆನ್‌ಲೈನ್ ಪಾವತಿ (Razorpay)"
        if isinstance(no.get("items"), list):
            no["items"] = [_localize_listing_kn(it) for it in no["items"]]
        if isinstance(no.get("status_history"), list):
            for h in no["status_history"]:
                if isinstance(h, dict) and h.get("status"):
                    h["status_label"] = ORDER_STATUS_KN.get(str(h["status"]).lower(), h["status"])
        return no

    if d.get("order"):
        d["order"] = _loc_order(d["order"])
    if isinstance(d.get("orders"), list):
        d["orders"] = [_loc_order(o) for o in d["orders"]]
    if isinstance(d.get("items"), list):
        d["items"] = [_localize_listing_kn(it) for it in d["items"]]
    return d
