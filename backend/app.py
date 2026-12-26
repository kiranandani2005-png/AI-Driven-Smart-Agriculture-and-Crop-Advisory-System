"""
Smart Agriculture - Flask REST API (Role-Based Access Control)
===============================================================
Roles: farmer | officer | admin  (completely separated)

Information flow:
  Admin/Officer -> central database (agri_info) -> Farmer dashboard
  (farmer-facing items only; internal/audit data is never exposed to farmers)

Every Officer/Admin change: saved immediately to DB + written to audit_log
(who, what, entity, exact date & time).
"""
import json
from flask import Flask, jsonify, request, send_from_directory, send_file, redirect, Response
from werkzeug.security import generate_password_hash
from database import get_conn, init_db, now, write_audit, verify_password
from auth import create_session, destroy_session, get_current_user, role_required, role_required_any_source
from mailer import send_account_email, send_transactional_email
from disease import pipeline as disease_pipeline
from advisory import advisory_bp
from features import features_bp
from community import community_bp
from management import management_bp
from mandi_sync import (
    resolve_google_price,
    sync_live_agmarknet_and_google,
    resolve_dynamic_fruit_or_crop,
    ensure_mandi_rates_current,
    get_dynamic_historical_periods,
    fetch_live_google_market_rate,
    update_commodity_with_google_live_rate,
    get_latest_live_mandi_records,
    get_real_price_comparison,
    build_live_mandi_record_dict,
    ensure_commodity_history_cached,
    get_mandi_data_summary,
    should_auto_sync,
    _parse_datagov_record,
    upsert_mandi_history_rows,
)
from mandi_forecast import predict_commodity_price
import os
from datetime import datetime, timedelta
import config

BASE = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.dirname(BASE)  # e:\Major\smart-agriculture (frontend root)

from flask.json.provider import DefaultJSONProvider
import numpy as np

class NumpyJSONProvider(DefaultJSONProvider):
    def default(self, obj):
        if hasattr(obj, "item"):
            return obj.item()
        if hasattr(obj, "tolist"):
            return obj.tolist()
        if isinstance(obj, (np.bool_, bool)):
            return bool(obj)
        if isinstance(obj, (np.integer, int)):
            return int(obj)
        if isinstance(obj, (np.floating, float)):
            return float(obj)
        return super().default(obj)

app = Flask(__name__, static_folder=None)
app.json_provider_class = NumpyJSONProvider
app.json = NumpyJSONProvider(app)
app.register_blueprint(advisory_bp)
# Direct Marketplace, AI Crop Match, Fertilizer Guide, Agriculture News
# and Community Forum live in the same Flask app and reuse the same
# sessions / role checks. Not a second application.
app.register_blueprint(features_bp)
app.register_blueprint(community_bp)
app.register_blueprint(management_bp)

# Idempotent schema safety net: CREATE TABLE IF NOT EXISTS only. Ensures
# tables declared in database.py exist in every deployment; never alters
# or drops existing rows.
init_db()


# ---------------- Serve frontend (single origin, dedicated direct role login routes) ----------------
@app.route("/")
def home():
    return redirect("/farmer-login")


@app.route("/favicon.ico")
def favicon():
    return send_from_directory(FRONTEND, "favicon.ico", mimetype="image/vnd.microsoft.icon")


@app.route("/farmer-login")
def farmer_login():
    return send_from_directory(FRONTEND, "login-farmer.html")


@app.route("/officer-login")
def officer_login():
    return send_from_directory(FRONTEND, "login-officer.html")


@app.route("/admin-login")
def admin_login():
    return send_from_directory(FRONTEND, "login-admin.html")


# ---------------- Legal & Compliance Pages ----------------
@app.route("/privacy-policy")
def privacy_policy():
    return send_from_directory(FRONTEND, "privacy-policy.html")


@app.route("/terms-conditions")
def terms_conditions():
    return send_from_directory(FRONTEND, "terms-conditions.html")


@app.route("/cookie-policy")
def cookie_policy():
    return send_from_directory(FRONTEND, "cookie-policy.html")


@app.route("/refund-policy")
def refund_policy():
    return send_from_directory(FRONTEND, "refund-policy.html")


@app.route("/contact-legal")
def contact_legal():
    return send_from_directory(FRONTEND, "contact-legal.html")


@app.route("/products")
def products_page():
    return send_from_directory(FRONTEND, "products.html")


def _resolve_local_product_image(title: str, category: str = "", existing: str = "") -> str:
    if existing and existing.startswith(("/images/", "images/")):
        return "/" + existing.lstrip("/")
    t = (title or "").lower()
    mapping = [
        ("kribhco", "urea_kribhco.jpg"),
        ("urea", "urea_iffco.jpg"),
        ("dap", "dap_iffco.jpg"),
        ("potash", "potash.jpg"),
        ("mop", "potash.jpg"),
        ("19:19:19", "npk_191919.jpg"),
        ("10:26:26", "npk_iffco.jpg"),
        ("npk", "npk.jpg"),
        ("ssp", "ssp_gromor.jpg"),
        ("single super phosphate", "ssp.jpg"),
        ("zinc", "zinc.jpg"),
        ("sulfur", "sulfur_fertilizer.jpg"),
        ("dharwad", "vermicompost_dharwad.jpg"),
        ("vermicompost", "vermicompost.jpg"),
        ("neem cake", "neem_cake.jpg"),
        ("bio-fertilizer", "bio_fertilizer_azogen.jpg"),
        ("trichoderma", "trichoderma.jpg"),
        ("neem oil", "neem_oil.jpg"),
        ("wheat", "wheat_seeds.jpg"),
        ("paddy", "paddy_seeds.jpg"),
        ("rhizomes", "turmeric_rhizomes.jpg"),
        ("turmeric fingers", "turmeric_fingers.jpg"),
        ("maize", "maize_seeds.jpg"),
        ("sprayer", "knapsack_sprayer.jpg"),
        ("cono weeder", "cono_weeder.jpg"),
        ("power tiller", "power_tiller.jpg"),
        ("drip irrigation", "drip_irrigation.jpg"),
        ("rain gun", "rain_gun.jpg"),
        ("gypsum", "gypsum.jpg"),
        ("jaggery", "jaggery.jpg"),
    ]
    for kw, fname in mapping:
        if kw in t:
            return f"/images/products/{fname}"
    c = (category or "").lower()
    if "seed" in c:
        return "/images/products/paddy_seeds.jpg"
    if "organic" in c:
        return "/images/products/vermicompost.jpg"
    if "bio" in c:
        return "/images/products/bio_fertilizer.jpg"
    if "tool" in c or "machin" in c:
        return "/images/products/power_tiller.jpg"
    if "irrig" in c:
        return "/images/products/drip_irrigation.jpg"
    return "/images/products/npk.jpg"


@app.route("/api/public/products", methods=["GET"])
def public_products():
    """Public read-only product catalog sourced from live DB or SEED_ITEMS fallback."""
    conn = get_conn()
    items = []
    source = "database"
    try:
        rows = conn.execute(
            """SELECT id, title, category, description, brand, package_size, composition,
                      seller_name, location_name, district, state, price_min, price_max,
                      price_unit, price_type, price_source, official_source_url,
                      availability, image_url, image_path, rating, verified
                 FROM marketplace_listings
                WHERE (deleted_at IS NULL) AND (status IN ('approved', 'published') OR status IS NULL)
                ORDER BY id ASC"""
        ).fetchall()
        for r in rows:
            img = _resolve_local_product_image(r["title"], r["category"], r["image_url"] or r["image_path"] or "")
            items.append({
                "id": r["id"],
                "title": r["title"],
                "category": r["category"],
                "description": r["description"] or "",
                "brand": r["brand"] or "",
                "package_size": r["package_size"] or r["price_unit"] or "",
                "composition": r["composition"] or "",
                "seller_name": r["seller_name"] or "",
                "location": ", ".join([x for x in [r["district"], r["state"]] if x]) or (r["location_name"] or ""),
                "price": float(r["price_min"] or 0),
                "price_max": float(r["price_max"] or r["price_min"] or 0),
                "price_unit": r["price_unit"] or "",
                "price_type": r["price_type"] or "",
                "price_source": r["price_source"] or "",
                "availability": r["availability"] or "available",
                "rating": float(r["rating"] or 4.7),
                "verified": bool(r["verified"]),
                "image": img,
            })
    except Exception:
        items = []
    finally:
        conn.close()

    if not items:
        source = "catalog"
        try:
            from seed_marketplace import SEED_ITEMS
            for idx, it in enumerate(SEED_ITEMS, start=1):
                items.append({
                    "id": idx,
                    "title": it["title"],
                    "category": it["category"],
                    "description": it.get("description", ""),
                    "brand": it.get("brand", ""),
                    "package_size": it.get("package_size") or it.get("price_unit", ""),
                    "composition": it.get("composition", ""),
                    "seller_name": it.get("seller_name", ""),
                    "location": ", ".join([x for x in [it.get("district"), it.get("state")] if x]),
                    "price": float(it.get("price_min", 0)),
                    "price_max": float(it.get("price_max", it.get("price_min", 0))),
                    "price_unit": it.get("price_unit", ""),
                    "price_type": it.get("price_type", ""),
                    "price_source": it.get("price_source", ""),
                    "availability": it.get("availability", "available"),
                    "rating": float(it.get("rating", 4.8)),
                    "verified": bool(it.get("verified", 1)),
                    "image": _resolve_local_product_image(it["title"], it["category"]),
                })
        except Exception as e:
            return jsonify({"status": "error", "error": str(e), "products": []}), 500

    return jsonify({
        "status": "success",
        "source": source,
        "count": len(items),
        "support_phone": config.SUPPORT_PHONE,
        "whatsapp_number": config.WHATSAPP_SUPPORT_NUMBER,
        "support_email": config.SUPPORT_EMAIL,
        "products": items,
    })


# ---------------- Public SEO & Metadata ----------------
@app.route("/robots.txt")
def robots_txt():
    content = (
        "User-agent: *\n"
        "Disallow: /dashboard.html\n"
        "Disallow: /officer-dashboard.html\n"
        "Disallow: /admin-dashboard.html\n"
        "Disallow: /api/\n"
        "Disallow: /backend/\n"
        "Disallow: /scripts/\n"
        "Allow: /\n"
        "Allow: /farmer-login\n"
        "Allow: /officer-login\n"
        "Allow: /admin-login\n"
        "Allow: /privacy-policy\n"
        "Allow: /terms-conditions\n"
        "Allow: /cookie-policy\n"
        "Allow: /refund-policy\n"
        "Allow: /contact-legal\n\n"
        f"Sitemap: {request.host_url.rstrip('/')}/sitemap.xml\n"
    )
    return Response(content, mimetype="text/plain")


@app.route("/sitemap.xml")
def sitemap_xml():
    base_url = request.host_url.rstrip("/")
    today = datetime.now().strftime("%Y-%m-%d")
    urls = [
        {"loc": f"{base_url}/", "priority": "1.0", "changefreq": "daily"},
        {"loc": f"{base_url}/farmer-login", "priority": "0.9", "changefreq": "weekly"},
        {"loc": f"{base_url}/officer-login", "priority": "0.7", "changefreq": "monthly"},
        {"loc": f"{base_url}/admin-login", "priority": "0.5", "changefreq": "monthly"},
        {"loc": f"{base_url}/privacy-policy", "priority": "0.6", "changefreq": "monthly"},
        {"loc": f"{base_url}/terms-conditions", "priority": "0.6", "changefreq": "monthly"},
        {"loc": f"{base_url}/cookie-policy", "priority": "0.5", "changefreq": "monthly"},
        {"loc": f"{base_url}/refund-policy", "priority": "0.6", "changefreq": "monthly"},
        {"loc": f"{base_url}/contact-legal", "priority": "0.8", "changefreq": "weekly"},
    ]
    xml_items = "\n".join([
        f"  <url>\n    <loc>{u['loc']}</loc>\n    <lastmod>{today}</lastmod>\n    <changefreq>{u['changefreq']}</changefreq>\n    <priority>{u['priority']}</priority>\n  </url>"
        for u in urls
    ])
    xml_body = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{xml_items}\n"
        '</urlset>'
    )
    return Response(xml_body, mimetype="application/xml")


@app.route("/api/public/config")
def public_config():
    """Safe public runtime configuration for frontend modules."""
    return jsonify({
        "razorpay_key_id": getattr(config, "RAZORPAY_KEY_ID", ""),
        "razorpay_configured": bool(getattr(config, "RAZORPAY_KEY_ID", "") and getattr(config, "RAZORPAY_KEY_SECRET", "")),
        "support_phone": getattr(config, "SUPPORT_PHONE", "+91 93804 48143"),
        "whatsapp_support_number": getattr(config, "WHATSAPP_SUPPORT_NUMBER", "919380448143"),
        "support_email": getattr(config, "SUPPORT_EMAIL", "support@smartagri.in"),
        "grievance_email": getattr(config, "GRIEVANCE_EMAIL", "grievance@smartagri.in"),
        "ga_measurement_id": getattr(config, "GA_MEASUREMENT_ID", "")
    })


@app.route("/<path:path>")
def static_files(path):
    full = os.path.normpath(os.path.join(FRONTEND, path))
    if not full.startswith(os.path.normpath(FRONTEND)):
        return jsonify({"error": "Forbidden"}), 403

    # Backend internals, scripts, git, caches, and backups are NEVER served.
    rel = full[len(os.path.normpath(FRONTEND)):].lstrip(os.sep).replace("\\", "/")
    low = rel.lower()

    forbidden_prefixes = ("backend", "scripts", ".git", "__pycache__", ".pytest_cache", "brain", "artifacts")
    for pref in forbidden_prefixes:
        if low == pref or low.startswith(f"{pref}/"):
            return jsonify({"error": "Forbidden"}), 403

    forbidden_extensions = (
        ".env", ".db", ".sqlite", ".sqlite3", ".keras", ".h5",
        ".zip", ".tar", ".gz", ".7z", ".rar", ".bak",
        ".py", ".pyc", ".pyo", ".ps1", ".sh", ".bat", ".cmd", ".log", ".sql"
    )
    if low.endswith(forbidden_extensions) or "/.env" in low:
        return jsonify({"error": "Forbidden"}), 403

    if low.endswith(".json") and any(term in low for term in ("disease", "model", "schema", "secret")):
        return jsonify({"error": "Forbidden"}), 403

    return send_from_directory(FRONTEND, path)


# ---------------- API Error Handlers & Security Headers ----------------
@app.before_request
def handle_options_preflight():
    if request.method == "OPTIONS":
        resp = app.make_default_options_response()
        origin = request.headers.get("Origin")
        if origin:
            resp.headers["Access-Control-Allow-Origin"] = origin
            resp.headers["Access-Control-Allow-Credentials"] = "true"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS, PATCH"
            resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With"
        return resp

@app.after_request
def set_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=(self)"
    origin = request.headers.get("Origin")
    if origin:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS, PATCH"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With"


    csp = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://www.googletagmanager.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
        "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; "
        "img-src 'self' data: blob: https://*.razorpay.com https://www.google-analytics.com; "
        "connect-src 'self' http://127.0.0.1:5000 http://localhost:5000 https://api.razorpay.com https://lumberjack.razorpay.com https://www.google-analytics.com https://analytics.google.com; "
        "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com; "
        "object-src 'none';"
    )
    if "Content-Security-Policy" not in response.headers:
        response.headers["Content-Security-Policy"] = csp

    path = request.path
    if path.startswith("/api/") or path.endswith(".html") or "login" in path or "dashboard" in path or path in ("/", "/index", "/products", "/contact-legal", "/privacy-policy", "/terms-conditions", "/refund-policy", "/cookie-policy", "/register"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    elif path.endswith((".css", ".js", ".png", ".jpg", ".jpeg", ".svg", ".ico", ".webp", ".woff2")):
        response.headers["Cache-Control"] = "public, max-age=3600"
    return response


@app.errorhandler(400)
def handle_400(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": getattr(e, "description", "Bad Request")}), 400
    return e


@app.errorhandler(404)
def handle_404(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": f"API endpoint not found: {request.path}"}), 404
    return e


@app.errorhandler(405)
def handle_405(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": f"Method {request.method} not allowed for {request.path}"}), 405
    return e


@app.errorhandler(500)
def handle_500(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Internal server error occurred on backend."}), 500
    return e


# ---------------- Validation helpers ----------------
import re

EMAIL_REGEX = re.compile(
    r"^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$"
)
# Allow English letters and Kannada script plus single spaces, dots, apostrophes, hyphens
FARMER_NAME_REGEX = re.compile(r"^[A-Za-z\u0C80-\u0CFF]+(?:[ .'-][A-Za-z\u0C80-\u0CFF]+)*\.?$")
SPECIAL_CHAR_REGEX = re.compile(r"[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>/?~`]")
COMMON_WEAK_PASSWORDS = {
    "password", "password1", "password@1", "password@123", "pass@123",
    "admin@123", "farmer@123", "welcome@123", "qwerty@123", "abc@1234",
    "abcd@1234", "12345678", "india@123", "smartagri@1", "smart@123",
    "test@1234", "user@1234", "login@123",
}


def is_email(v):
    s = (v or "").strip()
    if not s or ".." in s or len(s) > 120:
        return False
    return bool(EMAIL_REGEX.match(s))


def is_phone(v):
    s = (v or "").strip()
    if not re.match(r"^[6-9]\d{9}$", s):
        return False
    # Reject all-same-digit fake numbers such as 9999999999
    if re.match(r"^(\d)\1{9}$", s):
        return False
    return True


def validate_farmer_name(raw_name):
    cleaned = re.sub(r"\s+", " ", (raw_name or "").strip())
    if not cleaned:
        return False, "Full name is required.", cleaned
    if len(cleaned) < 3 or len(cleaned) > 50:
        return False, "Full name must be between 3 and 50 characters.", cleaned
    if re.search(r"\d", cleaned):
        return False, "Full name must contain letters only (no numbers).", cleaned
    if not FARMER_NAME_REGEX.match(cleaned):
        return False, "Full name may only contain letters, spaces, dots, hyphens, or apostrophes.", cleaned
    # Require at least 2 consecutive letters and disallow 4+ identical characters in a row
    letters_only = re.sub(r"[^A-Za-z\u0C80-\u0CFF]", "", cleaned)
    if len(letters_only) < 3:
        return False, "Full name must contain at least 3 letters.", cleaned
    if re.search(r"(.)\1{3,}", letters_only.lower()):
        return False, "Please enter a proper real full name (no repeated dummy characters).", cleaned
    low_words = letters_only.lower()
    if low_words in ("asdf", "asdfg", "asdfgh", "qwerty", "qwert", "test", "testing", "user", "admin", "farmer", "name", "abc", "abcd", "xyz", "demo", "null", "none", "fake", "sample"):
        return False, "Please enter your real full name, not a placeholder.", cleaned
    return True, "", cleaned


def validate_farmer_location(raw_loc):
    cleaned = re.sub(r"\s+", " ", (raw_loc or "").strip())
    if len(cleaned) < 3 or len(cleaned) > 120:
        return False, "Village / Taluk / District is required (3–120 characters).", cleaned
    if not re.search(r"[A-Za-z\u0C80-\u0CFF]{2,}", cleaned):
        return False, "Location must contain a valid place name (letters required).", cleaned
    return True, "", cleaned


def validate_strong_password(password, name="", email="", phone=""):
    if not password:
        return False, "Password is required."
    if re.search(r"\s", password):
        return False, "Password must not contain spaces."
    if len(password) < 8 or len(password) > 20:
        return False, "Password must be 8–20 characters long."
    if not re.search(r"[A-Z]", password):
        return False, "Password must include at least one uppercase letter (A–Z)."
    if not re.search(r"[a-z]", password):
        return False, "Password must include at least one lowercase letter (a–z)."
    if not re.search(r"\d", password):
        return False, "Password must include at least one number (0–9)."
    if not SPECIAL_CHAR_REGEX.search(password):
        return False, "Password must include at least one special character (e.g. @ # $ % ! *)."
    pw_low = password.lower()
    if pw_low in COMMON_WEAK_PASSWORDS or re.search(r"(.)\1{3,}", pw_low):
        return False, "Password is too common or weak. Choose a stronger password."
    for seq in ("12345", "23456", "34567", "45678", "56789", "qwerty", "asdfg", "abcde"):
        if seq in pw_low:
            return False, "Password must not contain simple keyboard or number sequences."
    for tok in re.split(r"[^A-Za-z0-9]+", (name or "").lower()):
        if len(tok) >= 3 and tok in pw_low:
            return False, "Password must not contain your name."
    email_local = (email or "").split("@")[0].lower()
    if len(email_local) >= 3 and email_local in pw_low:
        return False, "Password must not contain your email username."
    digits_phone = re.sub(r"\D", "", phone or "")
    if len(digits_phone) >= 6 and digits_phone[-6:] in pw_low:
        return False, "Password must not contain your mobile number."
    return True, ""


# ---------------- AUTH: Register ----------------
@app.route("/api/register", methods=["POST"])
def register():
    d = request.get_json(silent=True) or {}
    role = d.get("role", "farmer")
    name = (d.get("name") or "").strip()
    phone = (d.get("phone") or "").strip()
    email = (d.get("email") or "").strip().lower()
    password = d.get("password") or ""
    location = (d.get("location") or "").strip()

    if role not in ("farmer", "officer"):
        return jsonify({"error": "Invalid role. Only farmer can self-register."}), 400
    if role == "officer":
        return jsonify({"error": "Officer/Admin accounts are created ONLY by the Admin. "
                                 "Please contact the System Administrator."}), 403

    # Strict validation specifically for Farmer registration
    if role == "farmer":
        name_ok, name_err, name = validate_farmer_name(name)
        if not name_ok:
            return jsonify({"error": name_err}), 400

        clean_phone = re.sub(r"\s+", "", phone)
        if not is_phone(clean_phone):
            return jsonify({"error": "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."}), 400
        phone = clean_phone

        if not is_email(email):
            return jsonify({"error": "Enter a valid email address (e.g. ramesh@gmail.com)."}), 400

        pw_ok, pw_err = validate_strong_password(password, name=name, email=email, phone=phone)
        if not pw_ok:
            return jsonify({"error": pw_err}), 400

        loc_ok, loc_err, location = validate_farmer_location(location)
        if not loc_ok:
            return jsonify({"error": loc_err}), 400
    else:
        if len(name) < 3: return jsonify({"error": "Full name must be at least 3 characters."}), 400
        if not is_phone(phone): return jsonify({"error": "Enter a valid 10-digit mobile number."}), 400
        if not is_email(email): return jsonify({"error": "Enter a valid email address."}), 400
        if len(password) < 6: return jsonify({"error": "Password must be at least 6 characters."}), 400

    terms_accepted = bool(d.get("terms"))
    if not terms_accepted:
        return jsonify({"error": "You must review and affirmatively accept the Terms & Conditions and Privacy Policy to create an account."}), 400

    conn = get_conn()
    if conn.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
        conn.close()
        return jsonify({"error": "An account with this email already exists. Please login."}), 409
    if role == "farmer" and conn.execute("SELECT 1 FROM users WHERE role='farmer' AND phone=?", (phone,)).fetchone():
        conn.close()
        return jsonify({"error": "An account with this phone number already exists. Please login."}), 409

    # Farmers: instantly approved with secure bcrypt hash. Officers: pending Admin approval.
    approved = 1 if role == "farmer" else 0
    if role == "farmer":
        import bcrypt
        hashed_password = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    else:
        hashed_password = generate_password_hash(password)

    cur = conn.execute(
        "INSERT INTO users (role,name,email,phone,location,password,approved,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (role, name, email, phone, location or "-", hashed_password, approved, now()))
    new_user_id = cur.lastrowid

    # Record verifiable consent audit record (DPDP Act Section 6 compliance)
    ip_addr = request.headers.get("X-Forwarded-For", request.remote_addr) or ""
    user_agent = request.headers.get("User-Agent", "")[:250]
    conn.execute(
        "INSERT INTO consent_audit_log (user_id, user_identifier, consent_type, consent_version, action, ip_address, user_agent, timestamp) VALUES (?,?,?,?,?,?,?,?)",
        (new_user_id, email, "terms_and_privacy_v1", "v1.0", "granted", ip_addr, user_agent, now()))

    conn.commit()
    conn.close()
    msg = ("Account created successfully! You can login now." if approved
           else "Registration received. Your officer account is pending Admin approval.")
    return jsonify({"message": msg}), 201


# ---------------- AUTH: Login (role-specific) ----------------
@app.route("/api/login", methods=["POST"])
def login():
    d = request.get_json(silent=True) or {}
    role = d.get("role")
    raw_identifier = (d.get("email") or "").strip()
    email = raw_identifier.lower()
    password = d.get("password") or ""

    if role not in ("farmer", "officer", "admin"):
        return jsonify({"error": "Invalid role."}), 400
    if not email or not password:
        return jsonify({"error": "Email/username/phone and password are required."}), 400

    conn = get_conn()
    if role == "farmer":
        # Strict validation on farmer login inputs
        clean_id = raw_identifier
        # If farmer enters numeric identifier, validate exact 10-digit Indian mobile number
        if re.match(r"^\d+$", clean_id):
            if not is_phone(clean_id):
                conn.close()
                return jsonify({"error": "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."}), 400
        elif not is_email(email):
            conn.close()
            return jsonify({"error": "Enter a valid registered email address or 10-digit mobile number."}), 400
        # Login keeps 6–20 range so existing farmer accounts are never locked out
        if len(password) < 6 or len(password) > 20 or re.search(r"\s", password):
            conn.close()
            return jsonify({"error": "Password must be 6–20 characters long with no spaces."}), 400

        # Farmers can login with either registered email OR 10-digit phone number
        user = conn.execute("SELECT * FROM users WHERE role='farmer' AND (email=? OR phone=?)", (email, clean_id)).fetchone()
    else:
        user = conn.execute("SELECT * FROM users WHERE role=? AND LOWER(email)=?", (role, email)).fetchone()
        if not user and "@" not in email:
            matches = conn.execute(
                "SELECT * FROM users WHERE role=? AND INSTR(email, '@') > 1 AND LOWER(SUBSTR(email, 1, INSTR(email, '@') - 1)) = ?",
                (role, email)
            ).fetchall()
            if len(matches) == 1:
                user = matches[0]
    conn.close()

    if not user or not verify_password(password, user["password"]):
        return jsonify({"error": "Incorrect credentials for this portal. Please try again."}), 401
    if user["approved"] != 1:
        return jsonify({"error": "Your account is pending approval by an Administrator."}), 403

    token = create_session(user)
    if role in ("officer", "admin"):
        try:
            write_audit(user, "LOGIN", "session", user["id"], f"Logged in via {role} portal ({user['email']})")
        except Exception:
            pass
    return jsonify({"token": token, "user": {"id": user["id"], "role": user["role"],
                     "name": user["name"], "email": user["email"]}})


# ---------------- AUTH: Logout / Me ----------------
@app.route("/api/logout", methods=["POST"])
@role_required()
def logout(user):
    header = request.headers.get("Authorization", "")
    destroy_session(header[7:])
    return jsonify({"message": "Logged out successfully."})


@app.route("/api/me", methods=["GET"])
@role_required()
def me(user):
    return jsonify({"user": {"id": user["id"], "role": user["role"], "name": user["name"],
                             "email": user["email"], "location": user["location"]}})


# ============================================================
# DPDP ACT 2023 & GRIEVANCE REDRESSAL APIS
# ============================================================
import uuid

@app.route("/api/privacy/consent-log", methods=["POST"])
def privacy_consent_log():
    """
    Log affirmative consent or withdrawal events (Cookie consent, policy updates).
    Complies with Section 6 of the Digital Personal Data Protection Act, 2023.
    """
    d = request.get_json(silent=True) or {}
    consent_type = (d.get("consent_type") or "cookie_consent").strip()
    consent_version = (d.get("consent_version") or "v1.0").strip()
    raw_action = (d.get("action") or "granted").strip().lower()
    if raw_action in ("granted", "all_accepted", "accept_all"):
        action = "granted"
    elif raw_action in ("withdrawn", "revoke", "revoked"):
        action = "withdrawn"
    elif raw_action in ("rejected", "reject_all", "essential_only"):
        action = "rejected"
    else:
        action = "updated"
    user_id = None
    user_identifier = (d.get("user_identifier") or "").strip()

    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        current_u = get_current_user()
        if current_u:
            user_id = current_u["id"]
            user_identifier = current_u["email"]

    ip_addr = request.headers.get("X-Forwarded-For", request.remote_addr) or ""
    user_agent = request.headers.get("User-Agent", "")[:250]

    conn = get_conn()
    conn.execute(
        """INSERT INTO consent_audit_log
           (user_id, user_identifier, consent_type, consent_version, action, ip_address, user_agent, timestamp)
           VALUES (?,?,?,?,?,?,?,?)""",
        (user_id, user_identifier or "anonymous", consent_type, consent_version, action, ip_addr, user_agent, now())
    )
    conn.commit()
    conn.close()
    return jsonify({"logged": True, "message": "Consent status recorded successfully.", "action": action, "timestamp": now()})


@app.route("/api/user/privacy/export", methods=["GET"])
@role_required()
def privacy_export_data(user):
    """
    Data Principal Right to Access / Data Portability (DPDP Act, 2023 Sec 11).
    Returns an itemized machine-readable export of all data associated with the user.
    """
    conn = get_conn()
    # 1. User Account Profile
    u_row = conn.execute("SELECT id, role, name, email, phone, location, approved, created_at FROM users WHERE id=?", (user["id"],)).fetchone()
    profile = dict(u_row) if u_row else {}

    # 2. Personal Advisories
    advisories = [dict(r) for r in conn.execute(
        "SELECT id, crop_name, advisory_type, soil_type, water_supply, location_name, workflow_status, created_at FROM personal_advisories WHERE farmer_id=?",
        (user["id"],)).fetchall()]

    # 3. Disease Scans
    scans = [dict(r) for r in conn.execute(
        "SELECT id, filename, crop, condition, confidence, status, created_at FROM disease_scans WHERE user_id=?",
        (user["id"],)).fetchall()]

    # 4. Marketplace Orders
    orders = [dict(r) for r in conn.execute(
        "SELECT id, order_number, delivery_address, total_amount, payment_method, payment_status, order_status, created_at FROM marketplace_orders WHERE farmer_id=?",
        (user["id"],)).fetchall()]

    # 5. Community Forum Posts
    posts = [dict(r) for r in conn.execute(
        "SELECT id, category, title, created_at FROM forum_posts WHERE farmer_id=?",
        (user["id"],)).fetchall()]

    # 6. Community Farmer Conversations
    conversations = [dict(r) for r in conn.execute(
        "SELECT id, subject, category, crop_name, farming_location, status, created_at FROM community_conversations WHERE farmer_id=?",
        (user["id"],)).fetchall()]

    # 7. Recorded Consents
    consents = [dict(r) for r in conn.execute(
        "SELECT consent_type, consent_version, action, timestamp FROM consent_audit_log WHERE user_id=? ORDER BY timestamp DESC",
        (user["id"],)).fetchall()]

    conn.close()

    export_payload = {
        "export_metadata": {
            "entity": "Smart Agriculture Platform (Karnataka / India)",
            "purpose": "Data Principal Personal Data Access & Portability Export (DPDP Act 2023 Sec 11)",
            "exported_at": now(),
            "user_id": user["id"],
            "role": user["role"]
        },
        "account_profile": profile,
        "crop_advisories": advisories,
        "plant_disease_scans": scans,
        "marketplace_orders": orders,
        "community_forum_contributions": posts,
        "community_helpdesk_threads": conversations,
        "consent_history": consents
    }
    return jsonify(export_payload)


@app.route("/api/user/privacy/request", methods=["POST"])
def privacy_submit_request():
    """
    Submit a formal Data Principal request under DPDP Act 2023:
    Access summary, Correction, Erasure (Deletion), or Consent Withdrawal.
    """
    d = request.get_json(silent=True) or {}
    email = (d.get("email") or "").strip().lower()
    name = (d.get("name") or "").strip()
    req_type = (d.get("request_type") or "").strip().lower()
    details = (d.get("details") or "").strip()

    type_map = {
        "access_summary": "access_summary",
        "data_access": "access_summary",
        "access": "access_summary",
        "correction": "correction",
        "data_correction": "correction",
        "erasure": "erasure",
        "data_erasure": "erasure",
        "consent_withdrawal": "consent_withdrawal",
        "nomination": "nomination"
    }
    req_type = type_map.get(req_type, req_type)
    valid_types = {"access_summary", "correction", "erasure", "consent_withdrawal", "nomination"}
    if req_type not in valid_types:
        return jsonify({"error": f"Invalid request type. Must be one of: {', '.join(sorted(valid_types))}"}), 400

    user_id = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        current_u = get_current_user()
        if current_u:
            user_id = current_u["id"]
            email = email or current_u["email"]
            name = name or current_u["name"]

    if not email or not is_email(email):
        return jsonify({"error": "A valid registered email address is required to process your privacy request."}), 400

    ticket_number = f"DPDP-{uuid.uuid4().hex[:8].upper()}"
    conn = get_conn()
    conn.execute(
        """INSERT INTO privacy_requests
           (ticket_number, user_id, user_email, user_name, request_type, details, status, created_at)
           VALUES (?,?,?,?,?,?,?,?)""",
        (ticket_number, user_id, email, name, req_type, details, "received", now())
    )
    conn.commit()
    conn.close()

    return jsonify({
        "message": "Your Data Principal request has been recorded successfully.",
        "ticket_number": ticket_number,
        "request_type": req_type,
        "status": "received",
        "statutory_timeline": "Acknowledgment within 48 hours; resolution within 30 days as mandated by DPDP Rules 2025.",
        "support_email": "privacy@smartagri.in"
    }), 201


@app.route("/api/grievance/submit", methods=["POST"])
def grievance_submit():
    """
    Consumer & Grievance Submission endpoint under IT Rules 2021 & Consumer Protection (E-Commerce) Rules 2020.
    """
    d = request.get_json(silent=True) or {}

    # Honeypot spam trap
    if d.get("hp_website"):
        return jsonify({
            "message": "Grievance received and acknowledged successfully.",
            "ticket_number": f"GRV-{uuid.uuid4().hex[:8].upper()}",
            "status": "acknowledged",
            "acknowledged_at": now()
        }), 201

    name = (d.get("name") or "").strip()
    email = (d.get("email") or "").strip().lower()
    phone = (d.get("phone") or "").strip()
    raw_category = (d.get("category") or "other").strip()
    subject = (d.get("subject") or "").strip()
    description = (d.get("description") or d.get("details") or "").strip()

    if len(name) < 2:
        return jsonify({"error": "Please provide your full name."}), 400
    if not is_email(email):
        return jsonify({"error": "Please provide a valid email address for grievance correspondence."}), 400
    if len(subject) < 4:
        return jsonify({"error": "Please provide a subject summary (min 4 characters)."}), 400
    if len(description) < 10:
        return jsonify({"error": "Please provide complete details of your grievance (min 10 characters)."}), 400

    category_map = {
        "Consumer & Refund Issue": "refund_cancellation",
        "DPDP Privacy Request": "privacy_dpdp",
        "Agronomic Advisory Dispute": "advisory_accuracy",
        "Officer Misconduct": "content_moderation",
        "Platform Security & Bug": "other",
        "Other Statutory Grievance": "other",
    }
    category = category_map.get(raw_category, raw_category)
    valid_cats = {
        "privacy_dpdp", "marketplace_order", "refund_cancellation",
        "content_moderation", "advisory_accuracy", "accessibility", "other"
    }
    if category not in valid_cats:
        category = "other"

    user_id = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        current_u = get_current_user()
        if current_u:
            user_id = current_u["id"]

    conn = get_conn()
    # Duplicate prevention within 60 seconds
    recent = conn.execute(
        "SELECT ticket_number, status, created_at FROM grievance_tickets WHERE complainant_email = ? AND subject = ? AND created_at >= datetime('now', '-2 minutes')",
        (email, subject)
    ).fetchone()
    if recent:
        conn.close()
        return jsonify({
            "message": "Grievance already recorded recently. Your existing ticket reference is provided below.",
            "ticket_number": recent["ticket_number"],
            "status": recent["status"],
            "acknowledged_at": recent["created_at"],
            "redressal_timeline": "Mandatory acknowledgment within 48 hours; full resolution within 30 days.",
            "grievance_officer": {
                "name": getattr(config, "GRIEVANCE_OFFICER_NAME", "Nodal Grievance Redressal Officer"),
                "email": getattr(config, "GRIEVANCE_EMAIL", "grievance@smartagri.in"),
                "jurisdiction": "Karnataka, India"
            }
        }), 200

    ticket_number = f"GRV-{uuid.uuid4().hex[:8].upper()}"
    conn.execute(
        """INSERT INTO grievance_tickets
           (ticket_number, user_id, complainant_name, complainant_email, complainant_phone, category, subject, description, status, acknowledged_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (ticket_number, user_id, name, email, phone or None, category, subject, description, "acknowledged", now(), now(), now())
    )
    conn.commit()
    conn.close()

    # Optional transactional confirmation email
    try:
        mail_subj = f"Grievance Ticket Acknowledged [{ticket_number}] - Smart Agriculture"
        mail_body = (
            f"Dear {name},\n\n"
            f"We have formally received and registered your grievance under ticket number: {ticket_number}.\n\n"
            f"Subject: {subject}\n"
            f"Category: {category}\n"
            f"Status: Acknowledged\n\n"
            f"In accordance with Information Technology Rules 2021 and DPDP Rules, our Nodal Grievance Redressal Officer will review your matter and initiate resolution within 48 hours.\n"
            f"Final resolution is delivered within 30 days.\n\n"
            f"Regards,\n"
            f"Grievance Redressal Office\n"
            f"Smart Agriculture Platform"
        )
        send_transactional_email(email, mail_subj, mail_body)
    except Exception:
        pass

    return jsonify({
        "message": "Grievance received and acknowledged successfully.",
        "ticket_number": ticket_number,
        "status": "acknowledged",
        "acknowledged_at": now(),
        "redressal_timeline": "Mandatory acknowledgment within 48 hours; full resolution within 30 days as prescribed by law.",
        "grievance_officer": {
            "name": getattr(config, "GRIEVANCE_OFFICER_NAME", "Nodal Grievance Redressal Officer"),
            "email": getattr(config, "GRIEVANCE_EMAIL", "grievance@smartagri.in"),
            "jurisdiction": "Karnataka, India"
        }
    }), 201


@app.route("/api/grievance/track/<ticket_number>", methods=["GET"])
def grievance_track(ticket_number):
    """
    Public tracking of a Grievance or DPDP Request ticket status.
    """
    clean_ticket = (ticket_number or "").strip().upper()
    conn = get_conn()

    # Check grievance_tickets
    g_row = conn.execute(
        "SELECT ticket_number, category, subject, status, acknowledged_at, created_at, updated_at, resolution_notes FROM grievance_tickets WHERE ticket_number=?",
        (clean_ticket,)
    ).fetchone()

    if g_row:
        res = dict(g_row)
        res["type"] = "Grievance Ticket"
        conn.close()
        return jsonify({"ticket_type": "grievance", "data": res, "ticket": res})

    # Check privacy_requests
    p_row = conn.execute(
        "SELECT ticket_number, request_type, status, created_at, resolved_at, resolution_notes FROM privacy_requests WHERE ticket_number=?",
        (clean_ticket,)
    ).fetchone()
    conn.close()

    if p_row:
        p_res = dict(p_row)
        p_res["type"] = "DPDP Privacy Request"
        p_res["category"] = p_res.get("request_type")
        return jsonify({"ticket_type": "privacy_dpdp_request", "data": p_res, "ticket": p_res})

    return jsonify({"error": f"Ticket '{clean_ticket}' not found. Please verify the ticket reference."}), 404


# ============================================================
# FARMER APIs  (read-only, farmer-authorized information ONLY)
# ============================================================
_SCHEME_AI_CACHE = {}
_SCHEME_AI_CACHE_TTL_SEC = 3600

_SCHEME_ALIASES = {
    "pmfby": ["pradhan mantri fasal bima yojana", "fasal bima", "crop insurance"],
    "fasal bima": ["pmfby", "pradhan mantri fasal bima yojana", "crop insurance"],
    "crop insurance": ["pmfby", "pradhan mantri fasal bima yojana", "fasal bima"],
    "pm kisan": ["pmkisan", "pm-kisan", "pradhan mantri kisan samman nidhi", "samman nidhi"],
    "pmkisan": ["pm-kisan", "pradhan mantri kisan samman nidhi"],
    "pm-kisan": ["pradhan mantri kisan samman nidhi", "samman nidhi"],
    "pmkmy": ["pm-kmy", "pradhan mantri kisan maandhan yojana", "maandhan", "farmer pension"],
    "maandhan": ["pm-kmy", "pradhan mantri kisan maandhan yojana", "pension"],
    "kcc": ["kisan credit card", "crop loan", "interest subvention"],
    "kusum": ["pm-kusum", "pm kusum", "solar pump", "solar agriculture"],
    "pmksy": ["krishi sinchayee", "micro irrigation", "drip", "sprinkler"],
    "drip": ["pmksy", "micro-irrigation", "micro irrigation", "sprinkler"],
    "smam": ["agricultural mechanization", "tractor", "yantra dhare", "farm machinery"],
    "tractor": ["smam", "mechanization", "yantra dhare"],
    "pkvy": ["paramparagat krishi vikas yojana", "organic farming"],
    "bhoomi": ["pahani", "rtc", "land record", "land records"],
    "pahani": ["bhoomi", "rtc", "land record"],
    "rtc": ["bhoomi", "pahani", "land record"],
    "raitha siri": ["millet", "siri dhanya"],
    "vidya nidhi": ["scholarship", "raitha vidya nidhi", "student"],
    "scholarship": ["raitha vidya nidhi", "vidya nidhi"],
    "soil health": ["soil health card", "soil test", "soil testing"],
    "aif": ["agriculture infrastructure fund", "cold storage", "warehouse", "godown"],
    "nhm": ["national horticulture mission", "polyhouse", "greenhouse", "midh"],
    "midh": ["national horticulture mission", "polyhouse", "nhm"],
    "nlm": ["national livestock mission", "dairy", "cattle", "livestock", "goat", "sheep"],
    "pmmsy": ["matsya sampada", "fisheries", "fish", "aquaculture"],
    "smsp": ["seeds and planting material", "seed subsidy", "certified seed"],
    "enam": ["e-nam", "national agriculture market"],
    "rkvy": ["rashtriya krishi vikas yojana"],
    "nfsm": ["national food security mission"],
    "ganga kalyana": ["ganga kalyana yojana", "kmdc"],
    "yashaswini": ["yashasvini", "cooperative farmers health"],
    "yashasvini": ["yashaswini", "cooperative farmers health"],
}

_EXTRA_VERIFIED_SCHEMES = [
    {
        "kw": ["enam", "e-nam", "national agriculture market", "online mandi"],
        "title": "e-NAM (Electronic National Agriculture Market)",
        "category": "Market Access & e-NAM",
        "content": (
            "Department: Ministry of Agriculture & Farmers Welfare (SFAC), Government of India\n"
            "Objective: Pan-India electronic trading portal linking existing APMC mandis for transparent online bidding and better price discovery for farmers.\n"
            "Eligibility: All farmers, FPOs, traders, and commission agents registered at linked APMC yards.\n"
            "Benefits: Transparent real-time auction prices, wider buyer reach across states, and direct online payment settlement into farmer bank accounts.\n"
            "Documents: Aadhaar Card, Bank Account Passbook with IFSC, Mobile Number, and Mandi Registration.\n"
            "Process: Register online at e-NAM portal or at the helpdesk of your nearest linked APMC yard.\n"
            "Portal: https://enam.gov.in\n"
            "Deadline: Open Year-Round\n"
            "State: All India & Karnataka"
        ),
    },
    {
        "kw": ["rkvy", "rashtriya krishi vikas"],
        "title": "Rashtriya Krishi Vikas Yojana (RKVY-RAFTAAR)",
        "category": "Financial Subsidy",
        "content": (
            "Department: Ministry of Agriculture & Farmers Welfare, Government of India & Karnataka Agriculture Dept\n"
            "Objective: Holistic agricultural development, agri-infrastructure creation, and farmer income enhancement through state-level agricultural projects.\n"
            "Eligibility: Farmers, FPOs, agri-startups, and cooperatives participating in approved state RKVY projects.\n"
            "Benefits: Financial grant and subsidy support for farm infrastructure, value addition, seed systems, and agri-entrepreneurship (up to ₹25 Lakh for eligible startups).\n"
            "Documents: Aadhaar Card, Land Pahani RTC / Project Proposal, Bank Account Details, FRUITS ID.\n"
            "Process: Apply through the official RKVY portal or contact your District Joint Director of Agriculture / RSK.\n"
            "Portal: https://rkvy.da.gov.in\n"
            "Deadline: Annual State Action Plan Window\n"
            "State: All India & Karnataka"
        ),
    },
    {
        "kw": ["ganga kalyana", "kmdc", "borewell scheme"],
        "title": "Karnataka Ganga Kalyana Scheme (Borewell & Irrigation Assistance)",
        "category": "Irrigation & Water",
        "content": (
            "Department: Social Welfare / Minorities / Backward Classes Development Corporations, Government of Karnataka\n"
            "Objective: Providing free/subsidized borewells, pump sets, and electricity connections to small and marginal farmers from eligible communities.\n"
            "Eligibility: Small and marginal farmers in Karnataka belonging to eligible SC/ST/OBC/Minority categories owning dry agricultural land.\n"
            "Benefits: Subsidized individual or community borewell drilling, submersible pump set installation, and energization assistance (subsidy up to ₹2.0–₹3.5 Lakh depending on corporation & region).\n"
            "Documents: Aadhaar Card, Caste & Income Certificate, Land Pahani RTC, Bank Passbook, BPL/Ration Card.\n"
            "Process: Apply online through Seva Sindhu or the respective Karnataka Development Corporation portal.\n"
            "Portal: https://sevasindhu.karnataka.gov.in\n"
            "Deadline: Annual Corporation Application Window\n"
            "State: Karnataka (India)"
        ),
    },
    {
        "kw": ["drone didi", "namo drone", "agri drone"],
        "title": "Namo Drone Didi Scheme (Agricultural Drone Subsidy)",
        "category": "Mechanization & Tractors",
        "content": (
            "Department: Ministry of Agriculture & Farmers Welfare, Government of India\n"
            "Objective: Equipping Women Self-Help Groups (SHGs) with agricultural drones for rental spraying of nano fertilizers and pesticides.\n"
            "Eligibility: Registered Women SHGs under NRLM in selected agricultural clusters.\n"
            "Benefits: 80% Central Financial Assistance up to ₹8 Lakh on drone package cost; remaining funded via Agriculture Infrastructure Fund (AIF) loan with 3% interest subvention.\n"
            "Documents: SHG Registration, Bank Account Details, Member Aadhaar Cards, Cluster Approval.\n"
            "Process: Selection and nomination through State Rural Livelihood Mission (SRLM) & Lead Fertilizer Companies.\n"
            "Portal: https://agrimachinery.nic.in\n"
            "Deadline: Phased Cluster Rollout Window\n"
            "State: All India & Karnataka"
        ),
    },
    {
        "kw": ["nfsm", "national food security mission"],
        "title": "National Food Security Mission (NFSM)",
        "category": "Seeds & Planting Material",
        "content": (
            "Department: Department of Agriculture & Farmers Welfare, Government of India\n"
            "Objective: Increasing production of rice, wheat, pulses, coarse cereals, and nutri-cereals through improved seeds, demonstrations, and farm inputs.\n"
            "Eligibility: Farmers cultivating notified crops in NFSM-covered districts of Karnataka and India.\n"
            "Benefits: Subsidized high-yielding certified seeds, micronutrients, bio-fertilizers, crop demonstrations, and farm implements.\n"
            "Documents: Aadhaar Card, Land Pahani RTC, Bank Passbook, FRUITS ID.\n"
            "Process: Apply through local Raitha Samparka Kendra (RSK) or District Agriculture Office.\n"
            "Portal: https://nfsm.gov.in\n"
            "Deadline: Kharif & Rabi Season Windows\n"
            "State: All India & Karnataka"
        ),
    },
    {
        "kw": ["pranam", "pm-pranam", "pm pranam", "natural farming"],
        "title": "PM-PRANAM (Natural & Alternative Fertilizer Promotion)",
        "category": "Organic Cluster",
        "content": (
            "Department: Department of Fertilizers & Ministry of Agriculture, Government of India\n"
            "Objective: Encouraging states and farmers to adopt balanced fertilizer use, nano fertilizers, bio-fertilizers, and organic/natural farming alternatives.\n"
            "Eligibility: States, FPOs, cooperatives, and farmers adopting approved organic and bio-input packages.\n"
            "Benefits: Grant incentives supporting organic manure, bio-fertilizers, soil restoration, and local value-chain assets.\n"
            "Documents: Aadhaar Card, Land Pahani RTC, FRUITS ID (via state implementing agencies).\n"
            "Process: Participate through state Agriculture Department / RSK organic & bio-input programs.\n"
            "Portal: https://fert.gov.in/\n"
            "Deadline: Ongoing Implementation Cycle\n"
            "State: All India & Karnataka"
        ),
    },
    {
        "kw": ["myscheme", "all scheme", "central scheme", "yojana portal"],
        "title": "myScheme (National Portal for Government Schemes)",
        "category": "Government Schemes",
        "content": (
            "Department: Digital India Corporation, Ministry of Electronics & IT (MeitY), Government of India\n"
            "Objective: Single unified national discovery platform helping citizens and farmers check eligibility and apply for Central and State government schemes.\n"
            "Eligibility: All Indian citizens and farmers looking for verified government welfare and subsidy schemes.\n"
            "Benefits: Instant eligibility checker and direct links to official Central and State application portals across agriculture, credit, insurance, and education.\n"
            "Documents: Varies by selected scheme (typically Aadhaar, Land Record, Bank Account).\n"
            "Process: Open myScheme portal, choose Agriculture & Rural category, answer simple eligibility questions, and follow the official apply link.\n"
            "Portal: https://www.myscheme.gov.in\n"
            "Deadline: Open 24/7 Year-Round\n"
            "State: All India & Karnataka"
        ),
    },
]


def _norm_scheme_text(text):
    import re
    return re.sub(r"[^a-z0-9\s]", " ", (text or "").lower()).strip()


def _expand_scheme_query_terms(q):
    qn = " ".join(_norm_scheme_text(q).split())
    expanded = [qn] if qn else []
    for key, alts in _SCHEME_ALIASES.items():
        kn = " ".join(_norm_scheme_text(key).split())
        if kn and (kn == qn or kn in qn or qn in kn):
            expanded.append(kn)
            expanded.extend([" ".join(_norm_scheme_text(a).split()) for a in alts])
    dedup = []
    for t in expanded:
        if t and t not in dedup:
            dedup.append(t)
    return dedup


def _score_scheme_row(q, row):
    import re
    qn = " ".join(_norm_scheme_text(q).split())
    if not qn:
        return 1
    title_n = " ".join(_norm_scheme_text(row["title"]).split())
    cat_n = " ".join(_norm_scheme_text(row["category"]).split())
    content_n = " ".join(_norm_scheme_text(row["content"]).split())
    title_words = set(title_n.split())
    all_words = title_words | set(cat_n.split()) | set(content_n.split())
    expanded = _expand_scheme_query_terms(q)

    def _has_phrase(hay, phrase):
        return bool(re.search(r"\b" + re.escape(phrase) + r"\b", hay))

    best = 0
    for term in expanded:
        if term == title_n:
            best = max(best, 100)
        elif _has_phrase(title_n, term):
            best = max(best, 92 if term == qn else 80)
        tokens = [tok for tok in term.split() if len(tok) >= 2]
        if tokens:
            title_hits = sum(1 for tok in tokens if tok in title_words)
            all_hits = sum(1 for tok in tokens if tok in all_words)
            if title_hits == len(tokens):
                best = max(best, 88 if term == qn else 76)
            elif all_hits == len(tokens):
                best = max(best, 64 if term == qn else 54)
            elif title_hits > 0 and len(tokens) >= 2 and (title_hits / len(tokens)) >= 0.65:
                best = max(best, 42)
            elif len(tokens) == 1 and tokens[0] in all_words and len(tokens[0]) >= 4:
                best = max(best, 35)
    return best


def _sanitize_scheme_portal(url, state_hint=""):
    from urllib.parse import urlparse
    raw = (url or "").strip()
    if raw and not raw.startswith(("http://", "https://")) and "." in raw and " " not in raw:
        raw = "https://" + raw
    dead_replacements = {
        "agricoop.nic.in": "https://agriwelfare.gov.in",
        "bhoomionline.karnataka.gov.in": "https://landrecords.karnataka.gov.in",
        "horticulture.karnataka.gov.in": "https://horticulturedir.karnataka.gov.in",
        "kredlinfo.in": "https://kredl.karnataka.gov.in",
        "pmkmy.gov.in": "https://maandhan.in",
        "fert.nic.in": "https://fert.gov.in/",
    }
    raw_low = raw.lower()
    for old_host, new_url in dead_replacements.items():
        if old_host in raw_low:
            return new_url
    trusted_suffixes = (".gov.in", ".nic.in", "udyamimitra.in", "nabard.org", "vikaspedia.in", "iffco.in", "maandhan.in")
    try:
        parsed = urlparse(raw)
        host = (parsed.hostname or "").lower()
        if parsed.scheme in ("http", "https") and host and any(host == s.lstrip(".") or host.endswith(s) for s in trusted_suffixes):
            return raw
    except Exception:
        pass
    if "karnataka" in (state_hint or "").lower():
        return "https://raitamitra.karnataka.gov.in"
    return "https://www.myscheme.gov.in"


def _ai_resolve_government_scheme(q):
    """
    Uses Gemini AI (JSON mode + model fallback) to dynamically identify any real
    Indian Central or Karnataka government agricultural scheme not found in DB,
    validating portal URLs to trusted official government domains only.
    """
    import hashlib
    import json
    import urllib.request

    clean_q = (q or "").strip()
    if len(clean_q) < 3:
        return None

    api_key = getattr(config, "GEMINI_API_KEY", "")
    if not api_key:
        return None

    cache_key = " ".join(_norm_scheme_text(clean_q).split())
    now_ep = datetime.now().timestamp()
    cached = _SCHEME_AI_CACHE.get(cache_key)
    if cached and (now_ep - cached[0]) < _SCHEME_AI_CACHE_TTL_SEC:
        return cached[1]

    models = []
    for m in (
        getattr(config, "GEMINI_MODEL", "gemini-flash-lite-latest"),
        "gemini-flash-lite-latest",
        "gemini-3.5-flash-lite",
        "gemini-3-flash-preview",
    ):
        if m and m not in models:
            models.append(m)

    prompt = (
        f"You are an official Indian agriculture & farmer welfare scheme expert. "
        f"The farmer searched for: \"{clean_q}\". "
        f"Return STRICT JSON with keys:\n"
        f"- is_valid_scheme (boolean: true ONLY if this refers to a real Central India or State government agricultural, irrigation, crop insurance, credit, livestock, fisheries, land record, subsidy, farmer health insurance, cooperative welfare, scholarship, pension, or rural farmer welfare scheme/program — accept alternate regional spellings like Yashaswini/Yashasvini)\n"
        f"- title (string: exact official English scheme name)\n"
        f"- category (string: one short category like 'Crop Insurance', 'Financial Subsidy', 'Irrigation & Water', 'Credit & Crop Loans', 'Mechanization & Tractors', 'Soil Health', 'Organic Cluster', 'Seeds & Planting Material', 'Livestock & Dairy', 'Fisheries & Aquaculture', 'Bhoomi Land Records (RTC)', 'Solar & Energy', 'Horticulture & Polyhouse', 'Market Access & e-NAM', 'Government Schemes')\n"
        f"- department (string: official Ministry / Department name)\n"
        f"- objective (string: 1-2 clear sentences)\n"
        f"- eligibility (string: who can apply in plain simple language)\n"
        f"- benefits (string: exact key subsidy %, grant amount, or benefit in simple language)\n"
        f"- documents (string: comma-separated required documents)\n"
        f"- process (string: 1-2 short clear sentences on how to apply online or at RSK/CSC)\n"
        f"- portal (string: exact official https:// deep-link page URL where THAT specific scheme is published/applied — NOT a generic ministry homepage; only .gov.in/.nic.in/official scheme domain)\n"
        f"- deadline (string: e.g. 'Open Year-Round' or 'Seasonal Window')\n"
        f"- state (string: e.g. 'All India & Karnataka' or 'Karnataka (India)')\n"
        f"- helpline (string: official helpline number if known, else '1800-180-1551 (Kisan Call Centre)')\n"
        f"Rules: Set is_valid_scheme=false for gibberish, shopping products, phones, movies, or unrelated non-scheme queries. Respond JSON only."
    )

    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1,
            "maxOutputTokens": 550,
        },
    }

    parsed = None
    for model_name in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5.5) as resp:
                payload = json.loads(resp.read().decode("utf-8", errors="replace"))
            txt = payload["candidates"][0]["content"]["parts"][0]["text"]
            data = json.loads(txt)
            if isinstance(data, dict):
                parsed = data
                break
        except Exception:
            continue

    if not parsed:
        return None

    if not parsed.get("is_valid_scheme"):
        _SCHEME_AI_CACHE[cache_key] = (now_ep, None)
        return None

    title = (parsed.get("title") or clean_q.title()).strip()
    state = (parsed.get("state") or "All India & Karnataka").strip()
    portal = _sanitize_scheme_portal(parsed.get("portal"), state)
    content = (
        f"Department: {(parsed.get('department') or 'Ministry of Agriculture & Farmers Welfare').strip()}\n"
        f"Objective: {(parsed.get('objective') or '').strip()}\n"
        f"Eligibility: {(parsed.get('eligibility') or '').strip()}\n"
        f"Benefits: {(parsed.get('benefits') or '').strip()}\n"
        f"Documents: {(parsed.get('documents') or 'Aadhaar Card, Land Record (Pahani RTC), Bank Passbook').strip()}\n"
        f"Process: {(parsed.get('process') or 'Apply via the official government portal or visit your nearest RSK/CSC.').strip()}\n"
        f"Portal: {portal}\n"
        f"Deadline: {(parsed.get('deadline') or 'Open / Seasonal Window').strip()}\n"
        f"State: {state}\n"
        f"Helpline: {(parsed.get('helpline') or '1800-180-1551 (Kisan Call Centre)').strip()}"
    )
    h = hashlib.sha1(cache_key.encode("utf-8")).hexdigest()[:10]
    rec = {
        "id": f"ai_{h}",
        "title": title,
        "category": (parsed.get("category") or "Government Schemes").strip(),
        "content": content,
        "created_at": now(),
        "updated_at": now(),
        "author_name": "Verified Official Portal Lookup",
        "source_mode": "ai_resolved",
        "portal_url": portal,
    }
    _SCHEME_AI_CACHE[cache_key] = (now_ep, rec)
    return rec


def resolve_dynamic_scheme_query(q, conn, user_id):
    """
    Dynamically matches/adds verified official Government of India / Karnataka
    agricultural scheme records when a farmer searches for a term not yet in DB.
    """
    if not q or len(q) < 2:
        return None

    q_low = " ".join(_norm_scheme_text(q).split())
    admin_row = conn.execute("SELECT id FROM users WHERE role='admin' ORDER BY id ASC LIMIT 1").fetchone()
    admin_id = admin_row["id"] if admin_row else 1
    now_str = now()

    for item in _EXTRA_VERIFIED_SCHEMES:
        if any(k in q_low for k in item["kw"]):
            exists = conn.execute("SELECT id FROM agri_info WHERE title=?", (item["title"],)).fetchone()
            if not exists:
                cur = conn.execute(
                    "INSERT INTO agri_info (title, category, content, audience, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (item["title"], item["category"], item["content"], 'farmer', 'published', admin_id, now_str)
                )
                conn.commit()
                return cur.lastrowid
            return exists["id"]

    return None


@app.route("/api/farmer/announcements", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_announcements(user):
    """Farmers receive ONLY published, farmer-facing info created/updated
    by Admin or Officers. Supports dynamic search, alias matching, and
    safe live official scheme lookup when no DB record matches."""
    q = request.args.get("q", "").strip()
    category = request.args.get("category", "").strip()
    include_market = request.args.get("include_market", "false").lower() == "true"

    conn = get_conn()

    base_query = """
        SELECT a.id, a.title, a.category, a.content, a.created_at,
               COALESCE(a.updated_at, a.created_at) AS updated_at,
               CASE WHEN a.updated_by IS NOT NULL THEN au.name ELSE cu.name END AS author_name
        FROM agri_info a
        JOIN users cu ON cu.id = a.created_by
        LEFT JOIN users au ON au.id = a.updated_by
        WHERE a.audience='farmer' AND a.status='published'
    """
    params = []
    if not include_market:
        base_query += " AND a.category NOT IN ('Market Price', 'APMC / Mandi Rates', 'Crop Advisory', 'Fertilizer Guide', 'Fertilizer & Nutrient Guide', 'fertilizer')"
    base_query += " AND (a.deleted_at IS NULL OR a.deleted_at = '')"
    if category and category.upper() != "ALL":
        base_query += " AND LOWER(a.category) = LOWER(?)"
        params.append(category)

    base_query += " ORDER BY a.id DESC, COALESCE(a.updated_at, a.created_at) DESC"
    all_rows = conn.execute(base_query, params).fetchall()

    search_mode = "db"
    results = []

    if q:
        scored = []
        for r in all_rows:
            sc = _score_scheme_row(q, r)
            if sc > 0:
                scored.append((sc, r))
        scored.sort(key=lambda x: (-x[0], -x[1]["id"]))
        top_score = scored[0][0] if scored else 0
        results = [dict(r) for _, r in scored]

        if top_score < 80:
            added_id = resolve_dynamic_scheme_query(q, conn, user["id"])
            if added_id:
                row_new = conn.execute(
                    """SELECT a.id, a.title, a.category, a.content, a.created_at,
                              COALESCE(a.updated_at, a.created_at) AS updated_at,
                              CASE WHEN a.updated_by IS NOT NULL THEN au.name ELSE cu.name END AS author_name
                       FROM agri_info a
                       JOIN users cu ON cu.id = a.created_by
                       LEFT JOIN users au ON au.id = a.updated_by
                       WHERE a.id=?""",
                    (added_id,),
                ).fetchone()
                if row_new:
                    new_dict = dict(row_new)
                    results = [x for x in results if x["id"] != new_dict["id"]]
                    results.insert(0, new_dict)
                    top_score = 95
                    search_mode = "db_verified"

        if top_score < 70 and len(q) >= 3:
            ai_rec = _ai_resolve_government_scheme(q)
            if ai_rec:
                ai_title_n = _norm_scheme_text(ai_rec["title"])
                if not any(_norm_scheme_text(x["title"]) == ai_title_n for x in results):
                    results.insert(0, ai_rec)
                    search_mode = "ai_resolved" if len(results) == 1 else "db_plus_ai"
    else:
        results = [dict(r) for r in all_rows]

    conn.close()
    payload = {"announcements": results, "search_mode": search_mode, "query": q}
    from sa_lang import get_request_lang, localize_payload
    from sa_kn import localize_announcements_kn
    payload = localize_payload(payload, get_request_lang(request), localize_announcements_kn)
    return jsonify(payload)


@app.route("/api/farmer/summary", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_summary(user):
    """Counts of farmer-facing info only (no internal figures)."""
    conn = get_conn()
    total = conn.execute("SELECT COUNT(*) c FROM agri_info WHERE audience='farmer' AND status='published'").fetchone()["c"]
    cats = conn.execute("SELECT category, COUNT(*) c FROM agri_info WHERE audience='farmer' AND status='published' GROUP BY category").fetchall()
    conn.close()
    return jsonify({"total": total, "categories": [dict(r) for r in cats]})


# ============================================================
# OFFICER APIs  (full CRUD on the agricultural info assigned
# to the Officer role; all changes saved + audited)
# ============================================================
@app.route("/api/officer/info", methods=["GET"])
@role_required("officer")
def officer_list(user):
    conn = get_conn()
    rows = conn.execute("""
        SELECT a.*, cu.name AS created_by_name, au.name AS updated_by_name
        FROM agri_info a
        JOIN users cu ON cu.id = a.created_by
        LEFT JOIN users au ON au.id = a.updated_by
        ORDER BY a.id DESC, COALESCE(a.updated_at, a.created_at) DESC""").fetchall()
    conn.close()
    return jsonify({"info": [dict(r) for r in rows]})


@app.route("/api/officer/info", methods=["POST"])
@role_required("officer")
def officer_create(user):
    d = request.get_json(silent=True) or {}
    title = (d.get("title") or "").strip()
    category = (d.get("category") or "").strip()
    content = (d.get("content") or "").strip()
    audience = d.get("audience", "farmer")
    status = d.get("status", "published")
    if len(title) < 3 or len(content) < 3 or category == "":
        return jsonify({"error": "Title, category and content are required (min 3 characters)."}), 400
    if audience not in ("farmer", "internal") or status not in ("published", "draft"):
        return jsonify({"error": "Invalid audience or status."}), 400

    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO agri_info (title,category,content,audience,status,created_by,created_at) VALUES (?,?,?,?,?,?,?)",
        (title, category, content, audience, status, user["id"], now()))
    new_id = cur.lastrowid
    conn.commit()
    conn.close()
    write_audit(user, "CREATE", "agri_info", new_id, f"Created '{title}' (audience={audience}, status={status})")
    return jsonify({"message": "Information saved to the central database.", "id": new_id}), 201


@app.route("/api/officer/info/<int:info_id>", methods=["PUT"])
@role_required("officer")
def officer_update(user, info_id):
    d = request.get_json(silent=True) or {}
    conn = get_conn()
    row = conn.execute("SELECT * FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close(); return jsonify({"error": "Record not found."}), 404
    title = (d.get("title") or row["title"]).strip()
    category = (d.get("category") or row["category"]).strip()
    content = (d.get("content") or row["content"]).strip()
    audience = d.get("audience", row["audience"])
    status = d.get("status", row["status"])
    if audience not in ("farmer", "internal") or status not in ("published", "draft"):
        conn.close(); return jsonify({"error": "Invalid audience or status."}), 400
    conn.execute(
        "UPDATE agri_info SET title=?, category=?, content=?, audience=?, status=?, updated_by=?, updated_at=? WHERE id=?",
        (title, category, content, audience, status, user["id"], now(), info_id))
    conn.commit()
    conn.close()
    write_audit(user, "UPDATE", "agri_info", info_id, f"Updated '{title}' (audience={audience}, status={status})")
    return jsonify({"message": "Update saved to the central database and reflected to farmers immediately."})


@app.route("/api/officer/info/<int:info_id>", methods=["DELETE"])
@role_required("officer")
def officer_delete(user, info_id):
    conn = get_conn()
    row = conn.execute("SELECT title FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close(); return jsonify({"error": "Record not found."}), 404
    conn.execute("DELETE FROM agri_info WHERE id=?", (info_id,))
    conn.commit()
    conn.close()
    write_audit(user, "DELETE", "agri_info", info_id, f"Deleted '{row['title']}'")
    return jsonify({"message": "Record deleted from the central database."})


# ============================================================
# ADMIN APIs  (complete system-level access & visibility)
# ============================================================
@app.route("/api/admin/info", methods=["GET"])
@role_required("admin")
def admin_list_info(user):
    conn = get_conn()
    rows = conn.execute("""
        SELECT a.*, cu.name AS created_by_name, cu.role AS created_by_role,
               au.name AS updated_by_name, au.role AS updated_by_role
        FROM agri_info a
        JOIN users cu ON cu.id = a.created_by
        LEFT JOIN users au ON au.id = a.updated_by
        ORDER BY a.created_at DESC""").fetchall()
    conn.close()
    return jsonify({"info": [dict(r) for r in rows]})


@app.route("/api/admin/info", methods=["POST"])
@role_required("admin")
def admin_create_info(user):
    d = request.get_json(silent=True) or {}
    title = (d.get("title") or "").strip()
    category = (d.get("category") or "").strip()
    content = (d.get("content") or "").strip()
    audience = d.get("audience", "farmer")
    status = d.get("status", "published")
    if len(title) < 3 or len(content) < 3 or category == "":
        return jsonify({"error": "Title, category and content are required (min 3 characters)."}), 400
    if audience not in ("farmer", "internal") or status not in ("published", "draft"):
        return jsonify({"error": "Invalid audience or status."}), 400
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO agri_info (title,category,content,audience,status,created_by,created_at) VALUES (?,?,?,?,?,?,?)",
        (title, category, content, audience, status, user["id"], now()))
    new_id = cur.lastrowid
    conn.commit(); conn.close()
    write_audit(user, "CREATE", "agri_info", new_id, f"Created '{title}' (audience={audience}, status={status})")
    return jsonify({"message": "Information saved to the central database.", "id": new_id}), 201


@app.route("/api/admin/info/<int:info_id>", methods=["PUT"])
@role_required("admin")
def admin_update_info(user, info_id):
    d = request.get_json(silent=True) or {}
    conn = get_conn()
    row = conn.execute("SELECT * FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close(); return jsonify({"error": "Record not found."}), 404
    title = (d.get("title") or row["title"]).strip()
    category = (d.get("category") or row["category"]).strip()
    content = (d.get("content") or row["content"]).strip()
    audience = d.get("audience", row["audience"])
    status = d.get("status", row["status"])
    if audience not in ("farmer", "internal") or status not in ("published", "draft"):
        conn.close(); return jsonify({"error": "Invalid audience or status."}), 400
    conn.execute(
        "UPDATE agri_info SET title=?, category=?, content=?, audience=?, status=?, updated_by=?, updated_at=? WHERE id=?",
        (title, category, content, audience, status, user["id"], now(), info_id))
    conn.commit(); conn.close()
    write_audit(user, "UPDATE", "agri_info", info_id, f"Updated '{title}' (audience={audience}, status={status})")
    return jsonify({"message": "Update saved to the central database and reflected to farmers immediately."})


@app.route("/api/admin/info/<int:info_id>", methods=["DELETE"])
@role_required("admin")
def admin_delete_info(user, info_id):
    conn = get_conn()
    row = conn.execute("SELECT title FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close(); return jsonify({"error": "Record not found."}), 404
    conn.execute("DELETE FROM agri_info WHERE id=?", (info_id,))
    conn.commit(); conn.close()
    write_audit(user, "DELETE", "agri_info", info_id, f"Deleted '{row['title']}'")
    return jsonify({"message": "Record deleted from the central database."})


# -------- Admin: user management --------
@app.route("/api/admin/users", methods=["GET"])
@role_required("admin")
def admin_users(user):
    """Full user visibility. Password hashes/credentials are NEVER returned."""
    conn = get_conn()
    rows = conn.execute("SELECT id, role, name, email, phone, location, approved, created_at FROM users ORDER BY created_at DESC").fetchall()
    conn.close()
    return jsonify({"users": [dict(r) for r in rows]})


@app.route("/api/admin/users/<int:user_id>/approval", methods=["POST"])
@role_required("admin")
def admin_approve(user, user_id):
    d = request.get_json(silent=True) or {}
    approved = 1 if d.get("approved") else 0
    conn = get_conn()
    row = conn.execute("SELECT name, role FROM users WHERE id=?", (user_id,)).fetchone()
    if not row or row["role"] == "admin":
        conn.close(); return jsonify({"error": "User not found or cannot modify an Admin account."}), 404
    conn.execute("UPDATE users SET approved=? WHERE id=?", (approved, user_id))
    if not approved:  # revoking approval also kills their sessions
        conn.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
    conn.commit(); conn.close()
    write_audit(user, "APPROVE" if approved else "REVOKE", "user", user_id,
                f"{'Approved' if approved else 'Revoked approval for'} '{row['name']}' ({row['role']})")
    return jsonify({"message": f"User '{row['name']}' {'approved' if approved else 'suspended'}."})


@app.route("/api/admin/users/<int:user_id>", methods=["DELETE"])
@role_required("admin")
def admin_delete_user(user, user_id):
    conn = get_conn()
    row = conn.execute("SELECT name, role FROM users WHERE id=?", (user_id,)).fetchone()
    if not row:
        conn.close(); return jsonify({"error": "User not found."}), 404
    if row["role"] == "admin" or user_id == user["id"]:
        conn.close(); return jsonify({"error": "Admin accounts cannot be deleted."}), 403
    conn.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
    conn.execute("DELETE FROM users WHERE id=?", (user_id,))
    conn.commit(); conn.close()
    write_audit(user, "DELETE", "user", user_id, f"Deleted user '{row['name']}' ({row['role']})")
    return jsonify({"message": f"User '{row['name']}' deleted."})


# -------- Admin: create Officer/Admin accounts (Admin ONLY) --------
@app.route("/api/admin/accounts", methods=["POST"])
@role_required("admin")
def admin_create_account(user):
    """Only the Admin may create Admin/Officer accounts. On successful
    creation, a formal welcome email is automatically sent from the single
    official Gmail account (smartagriculturebec@gmail.com) to the new
    user's registered Gmail address."""
    d = request.get_json(silent=True) or {}
    role = d.get("role") or "officer"
    name = (d.get("name") or "").strip()
    identifier = (d.get("username") or d.get("email") or "").strip().lower()
    email = identifier
    phone = (d.get("phone") or "").strip()
    location = (d.get("location") or "").strip()
    password = (d.get("password") or "").strip()
    import secrets as _secrets
    if not password:
        password = _secrets.token_hex(4)  # auto-generate 8-char initial password

    if role not in ("officer", "admin"):
        return jsonify({"error": "Invalid role. Admin can create only Officer or Admin accounts."}), 400
    if len(name) < 3:
        return jsonify({"error": "Full name must be at least 3 characters."}), 400
    if not (is_email(email) or re.match(r"^[a-z0-9_.-]{3,50}$", email)):
        return jsonify({"error": "Enter a valid username (min 3 letters/digits/._-) or email address."}), 400
    if phone and not is_phone(phone):
        return jsonify({"error": "Enter a valid 10-digit mobile number (or leave blank)."}), 400
    if len(password) < 6:
        return jsonify({"error": "Initial password must be at least 6 characters."}), 400

    conn = get_conn()
    if conn.execute("SELECT 1 FROM users WHERE LOWER(email)=?", (email,)).fetchone():
        conn.close()
        return jsonify({"error": "An account with this username/email already exists."}), 409

    # Step 1: create the account in the central database (approved immediately,
    # since it was created by the Admin himself)
    conn.execute(
        "INSERT INTO users (role,name,email,phone,location,password,approved,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (role, name, email, phone or "", location or "-", generate_password_hash(password), 1, now()))
    new_id = conn.execute("SELECT id FROM users WHERE LOWER(email)=?", (email,)).fetchone()["id"]
    conn.commit()
    conn.close()

    # Step 2 (ONLY after successful creation): send welcome email if Gmail address
    if email.endswith("@gmail.com"):
        try:
            sent, detail = send_account_email(email, name, role, email, password)
        except Exception as mail_err:
            sent, detail = False, f"Account created; welcome email pending ({mail_err})."
    else:
        sent, detail = False, f"Account ready — sign in immediately on the {role.capitalize()} Portal using username '{email}'."

    # Step 3: audit trail - who created the account and email delivery status
    from email_config import SENDER_EMAIL as _official_sender
    email_note = f"welcome email {'SENT' if sent else 'PENDING'} via {_official_sender}" if email.endswith("@gmail.com") else "username login enabled"
    write_audit(user, "CREATE_ACCOUNT", "user", new_id,
                f"Created {role} account '{name}' ({email}); {email_note}")

    conn_s = get_conn()
    counts = {
        "users_total": conn_s.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
        "farmers": conn_s.execute("SELECT COUNT(*) c FROM users WHERE role='farmer'").fetchone()["c"],
        "officers": conn_s.execute("SELECT COUNT(*) c FROM users WHERE role='officer'").fetchone()["c"],
        "pending_officers": conn_s.execute("SELECT COUNT(*) c FROM users WHERE role='officer' AND approved=0").fetchone()["c"],
        "audit_events": conn_s.execute("SELECT COUNT(*) c FROM audit_log").fetchone()["c"],
    }
    conn_s.close()

    return jsonify({
        "message": f"{role.capitalize()} account created successfully in the central database.",
        "id": new_id,
        "username": email,
        "email": email,
        "role": role,
        "email_sent": sent,
        "email_detail": detail,
        "initial_password": password,
        "counts": counts,
    }), 201


@app.route("/api/admin/farmers/<int:farmer_id>/history", methods=["GET"])
@role_required("admin")
def admin_farmer_history(user, farmer_id):
    """Admin-only complete conversation & interaction history for a single farmer."""
    conn = get_conn()
    farmer_row = conn.execute(
        "SELECT id, role, name, email, phone, location, approved, created_at FROM users WHERE id=? AND role='farmer'",
        (farmer_id,)
    ).fetchone()
    if not farmer_row:
        conn.close()
        return jsonify({"error": "Farmer not found."}), 404

    # 1. Community Helpdesk conversations & messages (with officers/admin)
    convs = []
    conv_rows = conn.execute(
        """SELECT c.*, o.name AS assigned_officer_name
             FROM community_conversations c
             LEFT JOIN users o ON o.id = c.assigned_officer_id
            WHERE c.farmer_id=?
            ORDER BY c.last_message_at DESC, c.id DESC""",
        (farmer_id,)
    ).fetchall()
    for c in conv_rows:
        cd = dict(c)
        msgs = conn.execute(
            """SELECT id, conversation_id, sender_id, sender_role, sender_name,
                      message_text, image_path, document_name, created_at
                 FROM community_messages
                WHERE conversation_id=?
                ORDER BY created_at ASC, id ASC""",
            (cd["id"],)
        ).fetchall()
        cd["messages"] = [dict(m) for m in msgs]
        convs.append(cd)

    # 2. Personal Advisories + follow-ups (farmer <-> system) + officer guidance + alerts
    advisories = []
    adv_rows = conn.execute(
        """SELECT id, crop_name, crop_stage, advisory_type, soil_type, water_supply,
                  location_name, farmer_question, status, workflow_status, created_at, updated_at
             FROM personal_advisories
            WHERE farmer_id=?
            ORDER BY created_at DESC, id DESC""",
        (farmer_id,)
    ).fetchall()
    for a in adv_rows:
        ad = dict(a)
        followups = conn.execute(
            """SELECT id, farmer_message, system_response, created_at
                 FROM advisory_followups
                WHERE advisory_id=?
                ORDER BY created_at ASC, id ASC""",
            (ad["id"],)
        ).fetchall()
        guidance = conn.execute(
            """SELECT g.id, g.guidance_type, g.content, g.status, g.created_at,
                      u.name AS officer_name, u.role AS officer_role, u.email AS officer_email
                 FROM officer_advisory_guidance g
                 LEFT JOIN users u ON u.id = g.officer_id
                WHERE g.advisory_id=?
                ORDER BY g.created_at ASC, g.id ASC""",
            (ad["id"],)
        ).fetchall()
        alerts = conn.execute(
            """SELECT id, event_type, category, severity, title, message, status, created_at
                 FROM advisory_alerts
                WHERE advisory_id=? AND status != 'deleted'
                ORDER BY created_at DESC, id DESC""",
            (ad["id"],)
        ).fetchall()
        ad["followups"] = [dict(f) for f in followups]
        ad["officer_guidance"] = [dict(g) for g in guidance]
        ad["alerts"] = [dict(al) for al in alerts]
        advisories.append(ad)

    # 3. Community Forum posts created by farmer + all replies (and posts the farmer replied to)
    forum_posts = []
    post_rows = conn.execute(
        """SELECT p.id, p.farmer_id, u.name AS farmer_name, p.category, p.title, p.content, p.status, p.created_at
             FROM forum_posts p
             LEFT JOIN users u ON u.id = p.farmer_id
            WHERE p.farmer_id=?
            ORDER BY p.created_at DESC, p.id DESC""",
        (farmer_id,)
    ).fetchall()
    for p in post_rows:
        pd = dict(p)
        replies = conn.execute(
            """SELECT id, post_id, user_id, author_name AS user_name, author_role AS user_role,
                      content, is_official, created_at
                 FROM forum_replies
                WHERE post_id=?
                ORDER BY created_at ASC, id ASC""",
            (pd["id"],)
        ).fetchall()
        pd["replies"] = [dict(r) for r in replies]
        forum_posts.append(pd)

    # 4. Replies this farmer wrote on other forum threads
    farmer_forum_replies = [dict(r) for r in conn.execute(
        """SELECT r.id, r.post_id, r.content, r.created_at,
                  p.title AS post_title, p.category AS post_category, u.name AS post_author
             FROM forum_replies r
             JOIN forum_posts p ON p.id = r.post_id
             LEFT JOIN users u ON u.id = p.farmer_id
            WHERE r.user_id=? AND p.farmer_id != ?
            ORDER BY r.created_at DESC, r.id DESC""",
        (farmer_id, farmer_id)
    ).fetchall()]

    # 5. Disease detection scans
    disease_scans = [dict(r) for r in conn.execute(
        """SELECT id, filename, status, crop, condition, confidence, symptoms, reason, created_at
             FROM disease_scans
            WHERE user_id=?
            ORDER BY created_at DESC, id DESC""",
        (farmer_id,)
    ).fetchall()]

    # 6. Crop recommendation evaluations
    crop_matches = [dict(r) for r in conn.execute(
        """SELECT id, location_name, agro_climatic_zone, soil_type, water_supply, season,
                  top_crops_summary, status, created_at
             FROM crop_match_evaluations
            WHERE farmer_id=?
            ORDER BY created_at DESC, id DESC""",
        (farmer_id,)
    ).fetchall()]

    conn.close()
    return jsonify({
        "farmer": dict(farmer_row),
        "community_conversations": convs,
        "personal_advisories": advisories,
        "forum_posts": forum_posts,
        "forum_replies_elsewhere": farmer_forum_replies,
        "disease_scans": disease_scans,
        "crop_match_evaluations": crop_matches,
    })


@app.route("/api/admin/officers/<int:officer_id>/activity", methods=["GET"])
@role_required("admin")
def admin_officer_activity(user, officer_id):
    """Admin-only login history, audit events, and farmer interactions for an officer."""
    conn = get_conn()
    officer_row = conn.execute(
        "SELECT id, role, name, email, phone, location, approved, created_at FROM users WHERE id=? AND role='officer'",
        (officer_id,)
    ).fetchone()
    if not officer_row:
        conn.close()
        return jsonify({"error": "Officer not found."}), 404

    cur_ts = now()
    # 1. Login / session history (never expose session tokens!)
    sess_rows = conn.execute(
        "SELECT created_at, expires_at FROM sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 100",
        (officer_id,)
    ).fetchall()
    sessions = [
        {
            "logged_in_at": s["created_at"],
            "expires_at": s["expires_at"],
            "active": bool(s["expires_at"] and s["expires_at"] >= cur_ts),
        }
        for s in sess_rows
    ]

    # 2. Permanent audit log events (includes LOGIN, CREATE, UPDATE, DELETE, REPLY, etc.)
    audit_logs = [dict(r) for r in conn.execute(
        """SELECT id, action, entity, entity_id, details, timestamp
             FROM audit_log
            WHERE user_id=?
            ORDER BY timestamp DESC, id DESC
            LIMIT 250""",
        (officer_id,)
    ).fetchall()]

    # 3. Officer interactions with farmers across all channels
    interactions = []

    # 3a. Community Helpdesk messages sent by officer
    comm_msgs = conn.execute(
        """SELECT m.id, m.conversation_id, m.message_text, m.created_at,
                  c.subject, c.crop_name, c.farming_location, c.farmer_id,
                  u.name AS farmer_name, u.location AS farmer_location, u.phone AS farmer_phone
             FROM community_messages m
             JOIN community_conversations c ON c.id = m.conversation_id
             LEFT JOIN users u ON u.id = c.farmer_id
            WHERE m.sender_id=?
            ORDER BY m.created_at DESC, m.id DESC""",
        (officer_id,)
    ).fetchall()
    for m in comm_msgs:
        interactions.append({
            "channel": "Community Helpdesk",
            "farmer_id": m["farmer_id"],
            "farmer_name": m["farmer_name"] or "Farmer",
            "farmer_location": m["farmer_location"] or m["farming_location"] or "—",
            "topic": m["subject"] or (m["crop_name"] or "Inquiry"),
            "response": m["message_text"],
            "timestamp": m["created_at"],
            "ref_id": m["conversation_id"],
        })

    # 3b. Personal Advisory officer guidance
    guid_rows = conn.execute(
        """SELECT g.id, g.advisory_id, g.farmer_id, g.guidance_type, g.content, g.status, g.created_at,
                  a.crop_name, a.location_name,
                  u.name AS farmer_name, u.location AS farmer_location
             FROM officer_advisory_guidance g
             LEFT JOIN personal_advisories a ON a.id = g.advisory_id
             LEFT JOIN users u ON u.id = g.farmer_id
            WHERE g.officer_id=?
            ORDER BY g.created_at DESC, g.id DESC""",
        (officer_id,)
    ).fetchall()
    for g in guid_rows:
        interactions.append({
            "channel": f"Personal Advisory ({g['guidance_type'] or 'guidance'})",
            "farmer_id": g["farmer_id"],
            "farmer_name": g["farmer_name"] or "Farmer",
            "farmer_location": g["farmer_location"] or g["location_name"] or "—",
            "topic": g["crop_name"] or f"Advisory #{g['advisory_id']}",
            "response": g["content"],
            "timestamp": g["created_at"],
            "ref_id": g["advisory_id"],
        })

    # 3c. Official replies on Community Forum posts
    forum_rows = conn.execute(
        """SELECT r.id, r.post_id, r.content, r.created_at,
                  p.title AS post_title, p.category, p.farmer_id,
                  u.name AS farmer_name, u.location AS farmer_location
             FROM forum_replies r
             JOIN forum_posts p ON p.id = r.post_id
             LEFT JOIN users u ON u.id = p.farmer_id
            WHERE r.user_id=?
            ORDER BY r.created_at DESC, r.id DESC""",
        (officer_id,)
    ).fetchall()
    for r in forum_rows:
        interactions.append({
            "channel": "Community Forum",
            "farmer_id": r["farmer_id"],
            "farmer_name": r["farmer_name"] or "Farmer",
            "farmer_location": r["farmer_location"] or "—",
            "topic": r["post_title"] or r["category"] or "Forum Thread",
            "response": r["content"],
            "timestamp": r["created_at"],
            "ref_id": r["post_id"],
        })

    # 3d. Advisory activity log entries authored by officer
    adv_act = conn.execute(
        """SELECT l.id, l.advisory_id, l.farmer_id, l.action, l.details, l.created_at,
                  u.name AS farmer_name, u.location AS farmer_location
             FROM advisory_activity_log l
             LEFT JOIN users u ON u.id = l.farmer_id
            WHERE l.actor_id=?
            ORDER BY l.created_at DESC, l.id DESC
            LIMIT 100""",
        (officer_id,)
    ).fetchall()
    for l in adv_act:
        interactions.append({
            "channel": f"Advisory Action ({l['action']})",
            "farmer_id": l["farmer_id"],
            "farmer_name": l["farmer_name"] or "Farmer",
            "farmer_location": l["farmer_location"] or "—",
            "topic": f"Advisory #{l['advisory_id']}" if l["advisory_id"] else l["action"],
            "response": l["details"] or l["action"],
            "timestamp": l["created_at"],
            "ref_id": l["advisory_id"],
        })

    interactions.sort(key=lambda x: x.get("timestamp") or "", reverse=True)

    # 4. Content updates in agri_info created/updated by this officer
    info_updates = [dict(r) for r in conn.execute(
        """SELECT id, title, category, audience, status, created_at, updated_at,
                  CASE WHEN updated_by=? THEN 'updated' ELSE 'created' END AS change_type
             FROM agri_info
            WHERE created_by=? OR updated_by=?
            ORDER BY COALESCE(updated_at, created_at) DESC
            LIMIT 100""",
        (officer_id, officer_id, officer_id)
    ).fetchall()]

    login_events = [a for a in audit_logs if (a.get("action") or "").upper() == "LOGIN"]
    distinct_farmers = len({i["farmer_id"] for i in interactions if i.get("farmer_id")})

    conn.close()
    return jsonify({
        "officer": dict(officer_row),
        "summary": {
            "active_sessions": sum(1 for s in sessions if s["active"]),
            "total_logins": max(len(sessions), len(login_events)),
            "farmer_interactions": len(interactions),
            "distinct_farmers": distinct_farmers,
            "audit_events": len(audit_logs),
            "info_updates": len(info_updates),
        },
        "sessions": sessions,
        "audit_logs": audit_logs,
        "farmer_interactions": interactions,
        "info_updates": info_updates,
    })


# -------- Admin: audit & monitoring --------
@app.route("/api/admin/audit", methods=["GET"])
@role_required("admin")
def admin_audit(user):
    """Exactly WHO (Officer/Admin) added or updated WHAT and the exact DATE/TIME."""
    conn = get_conn()
    rows = conn.execute("SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT 500").fetchall()
    conn.close()
    return jsonify({"audit": [dict(r) for r in rows]})


@app.route("/api/admin/stats", methods=["GET"])
@role_required("admin")
def admin_stats(user):
    conn = get_conn()
    s = {
        "users_total":      conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
        "farmers":          conn.execute("SELECT COUNT(*) c FROM users WHERE role='farmer'").fetchone()["c"],
        "officers":         conn.execute("SELECT COUNT(*) c FROM users WHERE role='officer'").fetchone()["c"],
        "pending_officers": conn.execute("SELECT COUNT(*) c FROM users WHERE role='officer' AND approved=0").fetchone()["c"],
        "info_total":       conn.execute("SELECT COUNT(*) c FROM agri_info").fetchone()["c"],
        "farmer_facing":    conn.execute("SELECT COUNT(*) c FROM agri_info WHERE audience='farmer' AND status='published'").fetchone()["c"],
        "internal":         conn.execute("SELECT COUNT(*) c FROM agri_info WHERE audience='internal'").fetchone()["c"],
        "audit_events":     conn.execute("SELECT COUNT(*) c FROM audit_log").fetchone()["c"],
    }
    conn.close()
    return jsonify(s)


# ============================================================
# FARMER DISEASE DETECTOR APIs (farmer role only)
# ============================================================
@app.route("/api/farmer/disease/status", methods=["GET"])
@app.route("/api/farmer/disease/engines", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_disease_status(user):
    """Which analysis engines are available (never returns secret keys)."""
    import config
    return jsonify({"engines": config.provider_status()})


@app.route("/api/farmer/disease/catalog", methods=["GET"])
@app.route("/api/disease/catalog", methods=["GET"])
def farmer_disease_catalog():
    """Authoritative Indian crop pathology catalog with specimen images, symptoms, and ICAR treatments."""
    try:
        from disease.icar_catalog import get_indian_disease_catalog
        from sa_lang import get_request_lang, localize_payload
        from sa_kn import localize_disease_catalog_kn
        cat_payload = get_indian_disease_catalog()
        cat_payload = localize_payload(cat_payload, get_request_lang(request), localize_disease_catalog_kn)
        return jsonify(cat_payload)
    except Exception as exc:
        return jsonify({"status": "error", "error": str(exc)}), 500


@app.route("/api/farmer/disease/detect", methods=["POST"])
@role_required("farmer", "officer", "admin")
def farmer_disease_detect(user):
    """Multi-photo crop pathology analysis using 4 engines:
    MobileNetV2, OpenCV, Google Gemini, OpenAI."""
    try:
        file1 = (request.files or {}).get("image") or (request.files or {}).get("image1")
        file2 = (request.files or {}).get("image2")
        user_crop = (request.form.get("crop_name") or "").strip()
        state = (request.form.get("state") or "").strip()
        season = (request.form.get("season") or "").strip()
        plant_group = (request.form.get("plant_group") or "").strip()

        from sa_lang import get_request_lang, localize_payload
        req_lang = get_request_lang(request)
        if not file1 and not file2:
            _no_photo = {
                "en": "No photo provided. Upload at least 1 photo.",
                "kn": "ಯಾವುದೇ ಫೋಟೋ ಒದಗಿಸಲಾಗಿಲ್ಲ. ಕನಿಷ್ಠ 1 ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
                "both": "No photo provided. Upload at least 1 photo.\nಯಾವುದೇ ಫೋಟೋ ಒದಗಿಸಲಾಗಿಲ್ಲ. ಕನಿಷ್ಠ 1 ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
            }[req_lang]
            return jsonify({"status": "error", "reason": _no_photo}), 400

        verdict1, verdict2 = None, None
        payload_primary = None
        file_primary = None

        if file1 and getattr(file1, "filename", ""):
            ok1, payload1 = disease_pipeline.validate_upload(file1, lang=req_lang)
            if not ok1:
                return jsonify({"status": "error", "error_type": "not_a_plant", "error": payload1, "reason": payload1, "detail": payload1}), 422
            verdict1 = disease_pipeline.run_detection(
                user["id"], file1.filename or "plant_photo_1.jpg", payload1["bytes"], payload1["mime"], user_crop=user_crop, state=state, season=season, plant_group=plant_group, lang=req_lang)
            if verdict1.get("status") == "error" and verdict1.get("error_type") == "not_a_plant":
                return jsonify(verdict1), 422
            verdict1["photo_label"] = "Photo 1 (Primary)"
            file_primary = file1
            payload_primary = payload1

        if file2 and getattr(file2, "filename", ""):
            ok2, payload2 = disease_pipeline.validate_upload(file2, lang=req_lang)
            if not ok2:
                return jsonify({"status": "error", "error_type": "not_a_plant", "error": payload2, "reason": payload2, "detail": payload2}), 422
            verdict2 = disease_pipeline.run_detection(
                user["id"], file2.filename or "plant_photo_2.jpg", payload2["bytes"], payload2["mime"], user_crop=user_crop, state=state, season=season, plant_group=plant_group, lang=req_lang)
            if verdict2.get("status") == "error" and verdict2.get("error_type") == "not_a_plant":
                return jsonify(verdict2), 422
            verdict2["photo_label"] = "Photo 2 (Secondary)"
            if not file_primary:
                file_primary = file2
                payload_primary = payload2

        if not verdict1 and not verdict2:
            return jsonify({"status": "error", "reason": "Invalid image upload. Could not process photo(s)."}), 400

        # Combine verdicts from Photo 1 and Photo 2 independently
        verdict = disease_pipeline.combine_verdicts(verdict1, verdict2, user_crop=user_crop, state=state, season=season, plant_group=plant_group)

        img_bytes = payload_primary["bytes"] if payload_primary else b""
        img_mime = payload_primary["mime"] if payload_primary else "image/jpeg"
        filename_str = file_primary.filename if file_primary else "plant_photo.jpg"

        extra_imgs = []
        if file1 and file2 and payload2 and payload_primary is not payload2:
            extra_imgs.append((payload2["mime"], payload2["bytes"]))
        scan_id = disease_pipeline.store_scan(
            user["id"], filename_str, img_mime, img_bytes, verdict, extra_images=extra_imgs)

        write_audit(user, "DISEASE_SCAN", "disease_scan", scan_id,
                    f"Multi-photo analysis -> {verdict.get('status')} ({verdict.get('crop') or 'n/a'} - {verdict.get('condition') or 'n/a'})")

        response = dict(verdict)
        response["scan_id"] = scan_id
        clean_resp = disease_pipeline.sanitize_for_json(response)
        from sa_kn import localize_disease_result_kn
        clean_resp = localize_payload(clean_resp, req_lang, localize_disease_result_kn)
        return jsonify(clean_resp)
    except Exception as exc:
        import traceback
        traceback.print_exc()
        return jsonify({"status": "error", "error": f"Pathology analysis error: {exc}"}), 500



@app.route("/api/disease/scan-image/<filename>", methods=["GET"])
@role_required_any_source("farmer", "officer", "admin")
def serve_disease_scan_image(user, filename):
    """Serve actual farmer-uploaded leaf scan photograph securely (accepts ?token= for <img> tags)."""
    import re
    m = re.fullmatch(r"scan_(\d+)_slot([12])\.(jpg|jpeg|png|webp)", str(filename or "").strip(), flags=re.IGNORECASE)
    if not m:
        return jsonify({"error": "Invalid scan image filename."}), 400
    scan_id = int(m.group(1))
    ext = m.group(3).lower()
    conn = get_conn()
    row = conn.execute("SELECT user_id FROM disease_scans WHERE id=?", (scan_id,)).fetchone()
    conn.close()
    if not row:
        return jsonify({"error": "Scan record not found."}), 404
    if user["role"] == "farmer" and int(row["user_id"]) != int(user["id"]):
        return jsonify({"error": "Access denied."}), 403
    scan_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads", "disease_scans")
    fpath = os.path.join(scan_dir, filename)
    if not os.path.isfile(fpath):
        return jsonify({"error": "Scan image file not found."}), 404
    mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(ext, "image/jpeg")
    return send_file(fpath, mimetype=mime, conditional=True)


@app.route("/api/farmer/disease/history", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_disease_history(user):
    """The farmer's own past scan verdicts (latest first)."""
    try:
        limit = max(1, min(50, int(request.args.get("limit", 20))))
    except (TypeError, ValueError):
        limit = 20
    return jsonify({"scans": disease_pipeline.get_history(user["id"], limit)})


@app.route("/api/farmer/disease/history/<int:scan_id>", methods=["DELETE"])
@role_required("farmer", "officer", "admin")
def farmer_disease_delete(user, scan_id):
    """Permanently delete a scan record owned by the authenticated farmer."""
    deleted = disease_pipeline.delete_scan(user["id"], scan_id)
    if not deleted:
        return jsonify({"error": "Scan record not found or unauthorized access"}), 404
    write_audit(user, "DELETE_DISEASE_SCAN", "disease_scan", scan_id, f"Deleted scan record #{scan_id}")
    return jsonify({"success": True, "message": f"Scan record #{scan_id} deleted successfully"})


# ============================================================
# FARMER APMC / MANDI RATES API
# ============================================================
def parse_mandi_record(row):
    """
    Parse structured key-value pairs or text from agri_info content.
    Example content format:
    'Commodity: Wheat | Variety: Lokwan Grade-A | Mandi: Rajkot APMC Yard | District: Rajkot | State: Gujarat | Min Price: ₹2250/Quintal | Max Price: ₹2600/Quintal | Modal Price: ₹2480/Quintal | Arrival: 450 Quintals | Season: Rabi / Winter'
    """
    d = dict(row)
    content = d.get("content") or ""

    data = {
        "id": d["id"],
        "title": d["title"],
        "category": d["category"],
        "commodity": d["title"].split("Rates")[0].split("(")[0].strip(),
        "variety": "Standard",
        "mandi": "Central APMC Mandi",
        "district": "Karnataka",
        "state": "Karnataka",
        "min_price": None,
        "max_price": None,
        "modal_price": None,
        "google_price": None,
        "unit": "Quintal",
        "arrival": "Available",
        "season": "All-Season Crop",
        "source": "Official APMC Market Advisory",
        "created_at": d["created_at"],
        "updated_at": d.get("updated_at") or d["created_at"],
        "raw_content": content
    }

    parts = [p.strip() for p in content.split("|") if ":" in p]
    for p in parts:
        k, v = p.split(":", 1)
        k = k.strip().lower()
        v = v.strip()

        if "commodity" in k:
            data["commodity"] = v
        elif "variety" in k:
            data["variety"] = v
        elif "mandi" in k:
            data["mandi"] = v
        elif "district" in k:
            data["district"] = v
        elif "state" in k:
            data["state"] = v
        elif "min price" in k:
            nums = re.findall(r"\d+", v.replace(",", ""))
            if nums: data["min_price"] = int(nums[0])
        elif "max price" in k:
            nums = re.findall(r"\d+", v.replace(",", ""))
            if nums: data["max_price"] = int(nums[0])
        elif "modal price" in k:
            nums = re.findall(r"[\d\.]+", v.replace(",", ""))
            if nums: data["modal_price"] = float(nums[0])
        elif "google price" in k or "google market" in k:
            nums = re.findall(r"[\d\.]+", v.replace(",", ""))
            if nums: data["google_price"] = float(nums[0])
        elif "arrival date" in k:
            data["arrival_date"] = v[:10]
        elif "arrival" in k:
            data["arrival"] = v
        elif "unit" in k:
            data["unit"] = v
        elif "season" in k:
            data["season"] = v
        elif "source" in k:
            data["source"] = v

    if not data.get("arrival_date"):
        data["arrival_date"] = str(d.get("created_at") or "")[:10]

    src_low = str(data.get("source") or "").lower()
    data["is_live"] = any(tok in src_low for tok in ("data.gov.in", "agmarknet live", "ceda ashoka"))
    data["data_status"] = "agmarknet_live" if data["is_live"] else "offline_reference"

    if data.get("modal_price"):
        data["per_kg_price"] = round(float(data["modal_price"]) / 100.0, 2)
        data["google_price"] = data["per_kg_price"]
    elif not data.get("google_price"):
        data["per_kg_price"] = resolve_google_price(data.get("commodity"), data.get("modal_price"))
        data["google_price"] = data["per_kg_price"]
    else:
        data["per_kg_price"] = data["google_price"]
    today_search_date = data.get("arrival_date") or datetime.now().strftime("%d %b %Y")
    data["google_search_query"] = f"{data.get('commodity', 'Crop')} {data.get('variety', '')} {data.get('mandi', 'APMC')} APMC mandi rate quintal {today_search_date} Agmarknet"

    return data


def compute_mandi_net_changes(records):
    """
    Compute APMC / Mandi Net Change STRICTLY from real historical observations
    stored in mandi_price_history or earlier real non-synthetic agri_info rows.
    Never fabricates prior prices with hardcoded percentage multipliers.
    """
    def _clean_str(s):
        if not s:
            return ""
        return re.sub(r"\s+", " ", s.lower().strip())

    # Batch-avoid repeated empty DB hits when history table is empty
    conn = get_conn()
    try:
        for r in records:
            cur_price = r.get("modal_price")
            if cur_price is None or cur_price <= 0:
                r["current_price"] = None
                r["previous_price"] = None
                r["prev_price"] = None
                r["net_change"] = None
                r["net_change_percent"] = None
                r["prev_period_label"] = "PREVIOUS RECORDED DAY"
                r["periods"] = {}
                continue

            # Keep authentic precomputed periods from get_latest_live_mandi_records()
            if r.get("is_live") and r.get("periods"):
                r["current_price"] = float(cur_price)
                continue

            periods_dict = get_real_price_comparison(
                r.get("commodity"),
                r.get("mandi") or "",
                r.get("variety") or "",
                current_price=float(cur_price),
                current_date=r.get("arrival_date") or r.get("created_at"),
                conn=conn,
            )

            # Fallback only to real earlier non-(Hist agri_info rows if no live history exists yet
            if periods_dict.get("DAY", {}).get("prev_price") is None:
                c_norm = _clean_str(r.get("commodity"))
                m_norm = _clean_str(r.get("mandi"))
                v_norm = _clean_str(r.get("variety"))
                r_date = str(r.get("arrival_date") or r.get("created_at") or "2099")[:10]
                real_cands = [
                    x for x in records
                    if x.get("id") != r.get("id")
                    and "(Hist" not in (x.get("title") or "")
                    and x.get("modal_price") is not None
                    and _clean_str(x.get("commodity")) == c_norm
                    and _clean_str(x.get("mandi")) == m_norm
                    and _clean_str(x.get("variety")) == v_norm
                    and str(x.get("arrival_date") or x.get("created_at") or "")[:10] < r_date
                ]
                if real_cands:
                    real_cands.sort(key=lambda x: str(x.get("arrival_date") or x.get("created_at") or ""), reverse=True)
                    prev_p = float(real_cands[0]["modal_price"])
                    diff = round(float(cur_price) - prev_p, 2)
                    pct = round((diff / prev_p) * 100.0, 2) if prev_p > 0 else None
                    periods_dict["DAY"] = {
                        "current_price": float(cur_price),
                        "prev_price": prev_p,
                        "previous_price": prev_p,
                        "net_change": diff,
                        "net_change_percent": pct,
                        "prev_period_label": "PREVIOUS RECORDED DAY",
                        "prev_timestamp": str(real_cands[0].get("arrival_date") or real_cands[0].get("created_at") or "")[:10],
                        "is_estimated": False,
                    }

            day_p = periods_dict.get("DAY", {})
            r["current_price"] = float(cur_price)
            r["previous_price"] = day_p.get("prev_price")
            r["prev_price"] = day_p.get("prev_price")
            r["net_change"] = day_p.get("net_change")
            r["net_change_percent"] = day_p.get("net_change_percent")
            r["prev_period_label"] = day_p.get("prev_period_label") or "PREVIOUS RECORDED DAY"
            r["periods"] = periods_dict
    finally:
        conn.close()

    return records


_AGRISTORE_CORE_CROPS = [
    ("Paddy (Rice)", "ಭತ್ತ (ಅಕ್ಕಿ)", ["paddy", "rice", "sona masuri"], "/images/crops/paddy.jpg"),
    ("Maize", "ಮೆಕ್ಕೆಜೋಳ", ["maize", "corn"], "/images/crops/maize.jpg"),
    ("Ragi", "ರಾಗಿ", ["ragi", "finger millet"], "/images/crops/ragi.jpg"),
    ("Jowar", "ಜೋಳ", ["jowar", "sorghum"], "/images/crops/jowar.jpg"),
    ("Wheat", "ಗೋಧಿ", ["wheat"], "/images/crops/wheat.jpg"),
    ("Red Chilli", "ಕೆಂಪು ಮೆಣಸಿನಕಾಯಿ", ["chilli", "chili"], "/images/crops/chilli.jpg"),
    ("Onion", "ಈರುಳ್ಳಿ", ["onion"], "/images/crops/onion.jpg"),
    ("Tomato", "ಟೊಮೇಟೊ", ["tomato"], "/images/crops/tomato.jpg"),
    ("Potato", "ಆಲೂಗಡ್ಡೆ", ["potato"], "/images/crops/potato.jpg"),
    ("Cotton", "ಹತ್ತಿ", ["cotton", "kapas"], "/images/crops/cotton.jpg"),
    ("Groundnut", "ಕಡಲೆಕಾಯಿ", ["groundnut", "peanut"], "/images/crops/groundnut.jpg"),
    ("Turmeric", "ಅರಿಶಿಣ", ["turmeric"], "/images/crops/turmeric.jpg"),
    ("Sugarcane", "ಕಬ್ಬು", ["sugarcane"], "/images/crops/sugarcane.jpg"),
    ("Soybean", "ಸೋಯಾಬೀನ್", ["soybean", "soya"], "/images/crops/soybean.jpg"),
    ("Sunflower", "ಸೂರ್ಯಕಾಂತಿ", ["sunflower"], "/images/crops/sunflower.jpg"),
    ("Pulses", "ಬೇಳೆಕಾಳುಗಳು", ["bengal gram", "green gram", "red gram", "toor", "black gram", "chickpea", "pulse", "dal"], "/images/crops/bengal_gram.jpg"),
]


def _match_core_crop(commodity_name: str):
    low = (commodity_name or "").lower()
    for label, label_kn, keys, img in _AGRISTORE_CORE_CROPS:
        if any(k in low for k in keys):
            return label, label_kn, img
    return None, None, None


def _district_priority_key(district: str, mandi: str) -> int:
    d = (district or "").lower()
    m = (mandi or "").lower()
    if "gokak" in d or "gokak" in m:
        return 0
    if "belagav" in d or "belgaum" in d or "bailhongal" in m or "belagav" in m:
        return 1
    if "bagalkot" in d or "bagalkot" in m:
        return 2
    return 3


def _fetch_datagov_agmarknet(district_filter: str = ""):
    """Fetch live AGMARKNET rates from data.gov.in if DATA_GOV_API_KEY is configured."""
    if not config.DATA_GOV_API_KEY:
        return None, "DATA_GOV_API_KEY is not configured"
    import requests as _requests
    url = f"https://api.data.gov.in/resource/{config.DATA_GOV_RESOURCE_ID}"
    params = {
        "api-key": config.DATA_GOV_API_KEY,
        "format": "json",
        "limit": 200,
        "filters[state]": "Karnataka",
    }
    if district_filter and district_filter.lower() not in ("all", "gokak"):
        params["filters[district]"] = district_filter
    try:
        resp = _requests.get(url, params=params, timeout=10)
        if resp.status_code != 200:
            return None, f"data.gov.in returned HTTP {resp.status_code}"
        payload = resp.json()
        raw_records = payload.get("records") or []
        if not raw_records:
            return None, "data.gov.in returned 0 records for the selected filter"
        out = []
        for idx, rec in enumerate(raw_records, start=1):
            comm = (rec.get("commodity") or "").strip()
            label, label_kn, img = _match_core_crop(comm)
            if not label:
                continue
            try:
                mn = float(rec.get("min_price") or 0)
                mx = float(rec.get("max_price") or 0)
                md = float(rec.get("modal_price") or 0)
            except (TypeError, ValueError):
                continue
            if md <= 0:
                continue
            out.append({
                "id": f"gov-{idx}",
                "core_crop": label,
                "core_crop_kn": label_kn,
                "commodity": comm,
                "variety": (rec.get("variety") or "Standard").strip(),
                "min_price": mn,
                "max_price": mx,
                "modal_price": md,
                "current_price": md,
                "prev_price": None,
                "net_change": None,
                "net_change_percent": None,
                "mandi": (rec.get("market") or "").strip(),
                "district": (rec.get("district") or "").strip(),
                "state": (rec.get("state") or "Karnataka").strip(),
                "source": "data.gov.in (AGMARKNET Live API)",
                "updated_at": (rec.get("arrival_date") or now()).strip(),
                "image": img,
                "is_live": True,
            })
        if not out:
            return None, "No matching agricultural commodities returned by data.gov.in"
        return out, None
    except Exception as exc:
        return None, f"AGMARKNET API request failed: {exc}"


@app.route("/api/farmer/agristore/market-prices", methods=["GET"])
@role_required("farmer", "officer", "admin")
def agristore_market_prices(user):
    """Return live AGMARKNET rates (persisted in mandi_price_history) or honest offline fallback records."""
    req_district = (request.args.get("district") or "").strip()
    req_market = (request.args.get("market") or "").strip()
    req_crop = (request.args.get("crop") or "").strip()
    force_refresh = request.args.get("refresh") in ("1", "true", "yes")

    source_mode = "offline_reference"
    warning = None
    sync_meta = None

    if config.DATA_GOV_API_KEY:
        if force_refresh or should_auto_sync("data_gov") or (req_district and req_district.lower() not in ("all", "gokak")):
            sync_meta = sync_live_agmarknet_and_google(
                force=force_refresh,
                district=req_district if req_district.lower() not in ("all", "gokak") else "",
                fetch_historical=force_refresh,
            )
            if not sync_meta.get("live_synced"):
                warning = f"Live AGMARKNET API unavailable ({sync_meta.get('message')}). Showing cached records."
        live_rows = get_latest_live_mandi_records(
            state=config.DATA_GOV_DEFAULT_STATE,
            district=req_district if req_district.lower() not in ("all", "gokak") else None,
        )
        if not live_rows and req_district and req_district.lower() not in ("all", "gokak"):
            live_rows = get_latest_live_mandi_records(state=config.DATA_GOV_DEFAULT_STATE)
    else:
        live_rows = []
        warning = (
            "Offline reference snapshot shown — real-time prices require DATA_GOV_API_KEY in backend/.env "
            "(free key: https://data.gov.in/)."
        )

    all_items = []
    if live_rows:
        source_mode = "agmarknet_live"
        for r in live_rows:
            label, label_kn, img = _match_core_crop(r.get("commodity") or "")
            if not label:
                continue
            md = float(r.get("modal_price") or 0)
            all_items.append({
                "id": r.get("id"),
                "core_crop": label,
                "core_crop_kn": label_kn,
                "commodity": r.get("commodity") or label,
                "variety": r.get("variety") or "Standard",
                "min_price": float(r.get("min_price") or md),
                "max_price": float(r.get("max_price") or md),
                "modal_price": md,
                "current_price": md,
                "per_kg_price": round(md / 100.0, 2),
                "prev_price": r.get("prev_price"),
                "net_change": r.get("net_change"),
                "net_change_percent": r.get("net_change_percent"),
                "mandi": r.get("mandi") or "",
                "district": r.get("district") or "",
                "state": r.get("state") or config.DATA_GOV_DEFAULT_STATE,
                "source": r.get("source") or "data.gov.in (AGMARKNET Live API)",
                "arrival_date": r.get("arrival_date") or "",
                "updated_at": r.get("updated_at") or r.get("arrival_date") or "",
                "periods": r.get("periods") or {},
                "image": img,
                "is_live": True,
            })
    else:
        conn = get_conn()
        rows = conn.execute(
            """SELECT * FROM agri_info
                WHERE audience='farmer' AND status='published'
                  AND category IN ('Market Price', 'APMC / Mandi Rates')
                  AND title NOT LIKE '%(Hist%'
                ORDER BY COALESCE(updated_at, created_at) DESC"""
        ).fetchall()
        conn.close()

        parsed = compute_mandi_net_changes([parse_mandi_record(r) for r in rows])
        for r in parsed:
            label, label_kn, img = _match_core_crop(r.get("commodity") or r.get("title") or "")
            if not label:
                continue
            md = float(r.get("modal_price") or r.get("current_price") or 0)
            all_items.append({
                "id": r.get("id"),
                "core_crop": label,
                "core_crop_kn": label_kn,
                "commodity": r.get("commodity") or label,
                "variety": r.get("variety") or "Standard",
                "min_price": float(r.get("min_price") or 0),
                "max_price": float(r.get("max_price") or 0),
                "modal_price": md,
                "current_price": md,
                "per_kg_price": round(md / 100.0, 2),
                "prev_price": float(r["prev_price"]) if r.get("prev_price") is not None else None,
                "net_change": float(r["net_change"]) if r.get("net_change") is not None else None,
                "net_change_percent": float(r["net_change_percent"]) if r.get("net_change_percent") is not None else None,
                "mandi": r.get("mandi") or "",
                "district": r.get("district") or "",
                "state": r.get("state") or "Karnataka",
                "source": r.get("source") or "Offline Reference Snapshot",
                "arrival_date": r.get("arrival_date") or str(r.get("created_at") or "")[:10],
                "updated_at": r.get("updated_at") or r.get("created_at") or "",
                "periods": r.get("periods") or {},
                "image": img,
                "is_live": False,
            })

    # Priority ordering: Gokak -> Belagavi -> Bagalkote -> Other Karnataka -> Other
    all_items.sort(key=lambda x: (
        _district_priority_key(x.get("district"), x.get("mandi")),
        0 if (x.get("state") or "").lower() == "karnataka" else 1,
        x.get("core_crop") or "",
        -(x.get("modal_price") or 0),
    ))

    # Build available districts & markets lists (prioritized)
    dist_set = sorted(
        {x["district"] for x in all_items if x.get("district")},
        key=lambda d: (_district_priority_key(d, d), d),
    )
    markets_set = sorted(
        {x["mandi"] for x in all_items if x.get("mandi")},
        key=lambda m: (_district_priority_key(m, m), m),
    )

    # Apply district/market filter with honest Gokak fallback note
    gokak_notice = None
    filtered = all_items
    if req_district and req_district.lower() != "all":
        if req_district.lower() == "gokak":
            direct = [x for x in filtered if "gokak" in ((x.get("district") or "") + " " + (x.get("mandi") or "")).lower()]
            if direct:
                filtered = direct
            else:
                gokak_notice = "No direct Gokak APMC feed is currently published. Showing nearest Belagavi and Bagalkote APMC rates instead."
                filtered = [x for x in filtered if _district_priority_key(x.get("district"), x.get("mandi")) <= 2]
        else:
            filtered = [x for x in filtered if req_district.lower() in (x.get("district") or "").lower()]

    if req_market and req_market.lower() != "all":
        filtered = [x for x in filtered if req_market.lower() in (x.get("mandi") or "").lower()]

    if req_crop and req_crop.lower() != "all":
        filtered = [
            x for x in filtered
            if req_crop.lower() == (x.get("core_crop") or "").lower()
            or req_crop.lower() in (x.get("commodity") or "").lower()
        ]

    # Build one best-priority card per each of the 16 requested commodities
    featured = []
    for label, label_kn, _keys, img in _AGRISTORE_CORE_CROPS:
        matches = [x for x in filtered if x.get("core_crop") == label]
        if matches:
            featured.append(matches[0])
        elif not req_crop or req_crop.lower() == "all":
            any_match = [x for x in all_items if x.get("core_crop") == label]
            if any_match:
                entry = dict(any_match[0])
                entry["is_fallback_market"] = True
                featured.append(entry)

    compare_crop = req_crop if (req_crop and req_crop.lower() != "all") else (featured[0]["core_crop"] if featured else "Paddy (Rice)")
    compare_rows = [x for x in all_items if (x.get("core_crop") or "").lower() == compare_crop.lower()]
    compare_rows.sort(key=lambda x: -(x.get("modal_price") or 0))
    best_price = compare_rows[0]["modal_price"] if compare_rows else 0
    for r in compare_rows:
        r["is_best"] = bool(best_price and r["modal_price"] == best_price)

    latest_ts = max((x.get("updated_at") or "" for x in all_items), default="")
    latest_arrival = max((x.get("arrival_date") or "" for x in all_items), default="")

    payload = {
        "status": "success",
        "source_mode": source_mode,
        "live_api_configured": bool(config.DATA_GOV_API_KEY),
        "providers": config.market_api_status(),
        "warning": warning,
        "gokak_notice": gokak_notice,
        "last_updated": latest_ts or now(),
        "last_arrival_date": latest_arrival,
        "total_records": len(all_items),
        "districts": dist_set,
        "markets": markets_set,
        "crops": [{"name": label, "name_kn": label_kn, "image": img} for label, label_kn, _, img in _AGRISTORE_CORE_CROPS],
        "featured": featured,
        "comparison": {
            "crop": compare_crop,
            "best_price": best_price,
            "best_market": compare_rows[0]["mandi"] if compare_rows else "",
            "markets": compare_rows[:10],
        },
    }
    from sa_lang import get_request_lang, localize_payload
    from sa_kn import localize_market_prices_kn
    payload = localize_payload(payload, get_request_lang(request), localize_market_prices_kn)
    return jsonify(payload)


@app.route("/api/farmer/mandi/status", methods=["GET"])
@app.route("/api/officer/mandi/status", methods=["GET"])
@role_required("farmer", "officer", "admin")
def mandi_status(user):
    """Return live market API configuration flags, sync state, and stored history coverage (never exposes keys)."""
    return jsonify({"status": "success", **get_mandi_data_summary(), "timestamp": now()})


@app.route("/api/farmer/mandi/predict", methods=["GET"])
@app.route("/api/officer/mandi/predict", methods=["GET"])
@role_required("farmer", "officer", "admin")
def mandi_predict_price(user):
    """Run statistical + optional AI-explained price prediction from real AGMARKNET history."""
    commodity = (request.args.get("commodity") or request.args.get("q") or "").strip()
    if not commodity:
        return jsonify({"status": "error", "error": "Query parameter 'commodity' is required."}), 400
    market = (request.args.get("market") or request.args.get("mandi") or "").strip()
    district = (request.args.get("district") or "").strip()
    state = (request.args.get("state") or config.DATA_GOV_DEFAULT_STATE).strip()
    try:
        horizon = int(request.args.get("horizon") or 7)
    except (ValueError, TypeError):
        horizon = 7
    refresh_live = request.args.get("refresh", "0").lower() in ("1", "true", "yes")
    include_ai = request.args.get("ai", "1").lower() not in ("0", "false", "no")

    result = predict_commodity_price(
        commodity=commodity,
        market=market,
        district=district,
        state=state,
        horizon_days=horizon,
        refresh_live=refresh_live,
        include_ai=include_ai,
    )
    return jsonify({**result, "timestamp": now()})


@app.route("/api/farmer/mandi/rates", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_mandi_rates(user):
    """Fetch real live AGMARKNET rates (when DATA_GOV_API_KEY configured) or honest offline fallback records."""
    force_refresh = (request.args.get("refresh") or request.args.get("sync") or "").lower() in ("1", "true", "yes")
    sync_meta = None
    warning = None
    source_mode = "offline_reference"

    if config.DATA_GOV_API_KEY:
        if force_refresh or should_auto_sync("data_gov"):
            sync_meta = sync_live_agmarknet_and_google(force=force_refresh, fetch_historical=force_refresh)
            if not sync_meta.get("live_synced"):
                warning = f"Live AGMARKNET API unavailable ({sync_meta.get('message')}). Showing cached records."
        records = get_latest_live_mandi_records(state=config.DATA_GOV_DEFAULT_STATE)
        if not records:
            records = get_latest_live_mandi_records()
        if records:
            source_mode = "agmarknet_live"
            # Also include genuine officer-added custom records
            conn = get_conn()
            off_rows = conn.execute(
                """SELECT a.* FROM agri_info a
                     JOIN users u ON a.created_by = u.id
                    WHERE u.role = 'officer' AND a.audience='farmer' AND a.status='published'
                      AND a.category IN ('Market Price', 'APMC / Mandi Rates')
                      AND a.title NOT LIKE '%(Hist%'
                    ORDER BY a.created_at DESC"""
            ).fetchall()
            conn.close()
            if off_rows:
                off_parsed = compute_mandi_net_changes([parse_mandi_record(r) for r in off_rows])
                records = off_parsed + records
    else:
        records = []
        warning = (
            "Real-time AGMARKNET sync requires DATA_GOV_API_KEY in backend/.env "
            "(free key: https://data.gov.in/). Showing last stored database reference rows."
        )

    if not records:
        ensure_mandi_rates_current()
        conn = get_conn()
        rows = conn.execute(
            """SELECT * FROM agri_info
                WHERE audience='farmer' AND status='published'
                  AND category IN ('Market Price', 'APMC / Mandi Rates')
                  AND title NOT LIKE '%(Hist%'
                ORDER BY created_at DESC"""
        ).fetchall()
        conn.close()
        records = compute_mandi_net_changes([parse_mandi_record(r) for r in rows])

    q_filter = (request.args.get("q") or "").strip().lower()
    mandi_filter = (request.args.get("mandi") or "").strip()
    if q_filter and len(q_filter) >= 2:
        has_match = any(
            (q_filter in (r.get("commodity") or "").lower() or
             q_filter in (r.get("variety") or "").lower() or
             q_filter in (r.get("title") or "").lower()) and
            (not mandi_filter or mandi_filter.upper() == "ALL" or mandi_filter.lower() in (r.get("mandi") or "").lower())
            for r in records
        )
        if not has_match:
            new_row = resolve_dynamic_fruit_or_crop(q_filter, mandi_name=mandi_filter, user_id=user["id"])
            if new_row:
                new_rec = new_row if (new_row.get("is_live") or new_row.get("is_ai_estimate")) else compute_mandi_net_changes([parse_mandi_record(new_row)])[0]
                records.insert(0, new_rec)

    commodities = sorted(list(set(r["commodity"] for r in records if r.get("commodity"))))
    markets = sorted(list(set(r["mandi"] for r in records if r.get("mandi"))))
    latest_arrival = max((str(r.get("arrival_date") or "") for r in records if r.get("arrival_date")), default="")
    latest_synced = max((str(r.get("synced_at") or r.get("updated_at") or "") for r in records), default="")

    req_id = request.args.get("id") or request.args.get("record_id")
    if req_id and str(req_id).isdigit():
        target = next((r for r in records if r["id"] == int(req_id)), None)
        if target:
            return jsonify({
                "status": "success",
                "source_mode": source_mode,
                "live_api_configured": bool(config.DATA_GOV_API_KEY),
                "warning": warning,
                "record": target,
                "records": [target],
                "commodities": [target.get("commodity")],
                "markets": [target.get("mandi")],
                "total": 1,
                "timestamp": now()
            })

    mandi_payload = {
        "status": "success",
        "source_mode": source_mode,
        "live_api_configured": bool(config.DATA_GOV_API_KEY),
        "providers": config.market_api_status(),
        "warning": warning,
        "last_arrival_date": latest_arrival,
        "last_synced_at": latest_synced,
        "sync_info": sync_meta,
        "records": records,
        "commodities": commodities,
        "markets": markets,
        "total": len(records),
        "timestamp": now()
    }
    from sa_lang import get_request_lang, localize_payload
    from sa_kn import localize_mandi_rates_kn
    mandi_payload = localize_payload(mandi_payload, get_request_lang(request), localize_mandi_rates_kn)
    return jsonify(mandi_payload)


@app.route("/api/farmer/mandi/sync", methods=["POST"])
@app.route("/api/officer/mandi/sync", methods=["POST"])
@role_required("farmer", "officer", "admin")
def mandi_sync_rates(user):
    """Trigger real live sync with official data.gov.in AGMARKNET API (daily + historical)."""
    result = sync_live_agmarknet_and_google(force=True, fetch_historical=True)
    return jsonify({
        "status": result.get("status", "error"),
        "live_synced": bool(result.get("live_synced")),
        "message": result.get("message", ""),
        "result": result,
        "providers": config.market_api_status(),
        "timestamp": now()
    })


@app.route("/api/farmer/mandi/dynamic-lookup", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_mandi_dynamic_lookup(user):
    """Fast commodity resolver: official AGMARKNET/CEDA live API -> DB cache -> Gemini AI fallback (honestly tagged)."""
    query = request.args.get("q", "").strip()
    mandi = request.args.get("mandi", "").strip()
    if not query or len(query) < 2:
        return jsonify({"status": "error", "message": "Search query must be at least 2 characters."}), 400

    row = resolve_dynamic_fruit_or_crop(query, mandi_name=mandi, user_id=user["id"])
    if not row:
        msg = (
            f"No live AGMARKNET or agricultural market record found for '{query}'."
            + (" Add DATA_GOV_API_KEY in backend/.env to query live Government of India rates." if not config.DATA_GOV_API_KEY else "")
        )
        return jsonify({"status": "not_found", "message": msg, "live_api_configured": bool(config.DATA_GOV_API_KEY)}), 404

    record = row if (row.get("is_live") or row.get("is_ai_estimate")) else compute_mandi_net_changes([parse_mandi_record(row)])[0]
    return jsonify({
        "status": "success",
        "record": record,
        "is_live": bool(record.get("is_live")),
        "is_ai_estimate": bool(record.get("is_ai_estimate")),
        "timestamp": now()
    })


@app.route("/api/farmer/mandi/google-live-rate", methods=["GET", "POST"])
@app.route("/api/officer/mandi/google-live-rate", methods=["GET", "POST"])
@role_required("farmer", "officer", "admin")
def mandi_google_live_rate(user):
    """
    Official API-only live market rate lookup (route name kept for backwards compatibility).
    Queries data.gov.in AGMARKNET / optional CEDA APIs — never scrapes Google HTML.
    """
    commodity = (request.args.get("q") or request.args.get("commodity") or "").strip()
    mandi = (request.args.get("mandi") or "").strip()
    district = (request.args.get("district") or "").strip()
    rec_id = request.args.get("record_id") or request.args.get("id")

    if not commodity and rec_id:
        rid_str = str(rec_id)
        if rid_str.isdigit() and int(rid_str) >= 1000000:
            hid = int(rid_str) - 1000000
            conn = get_conn()
            hrow = conn.execute("SELECT commodity, market, district FROM mandi_price_history WHERE id=?", (hid,)).fetchone()
            conn.close()
            if hrow:
                commodity = hrow["commodity"]
                mandi = mandi or hrow["market"]
                district = district or hrow["district"]
        else:
            conn = get_conn()
            row = conn.execute("SELECT * FROM agri_info WHERE id=?", (rec_id,)).fetchone()
            conn.close()
            if row:
                parsed = parse_mandi_record(row)
                commodity = parsed.get("commodity", "")
                if not mandi:
                    mandi = parsed.get("mandi", "")

    if not commodity:
        return jsonify({"status": "error", "message": "Commodity parameter 'q' is required."}), 400

    if not config.DATA_GOV_API_KEY and not config.CEDA_API_KEY:
        return jsonify({
            "status": "not_configured",
            "live_google": False,
            "live_synced": False,
            "message": "Live API keys are not configured. Add DATA_GOV_API_KEY in backend/.env (free at https://data.gov.in/) to fetch official real-time APMC rates.",
        }), 200

    updated = update_commodity_with_google_live_rate(commodity, mandi=mandi, record_id=rec_id, district=district)
    if updated:
        return jsonify({
            "status": "success",
            "message": f"Live AGMARKNET rate updated for {updated['commodity']} ({updated['mandi']}, arrival date {updated['arrival_date']}).",
            "record": updated,
            "live_google": True,
            "live_synced": True,
            "timestamp": now()
        })

    return jsonify({
        "status": "not_found",
        "live_google": False,
        "live_synced": False,
        "message": f"No live AGMARKNET record returned for '{commodity}' ({mandi or 'All Markets'}) right now.",
    }), 404


@app.route("/api/farmer/mandi/rates/<int:rate_id>", methods=["GET"])
@app.route("/api/farmer/mandi/trade/<int:rate_id>", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_mandi_rate_detail(user, rate_id):
    """Fetch APMC / Mandi record by ID (supports both live mandi_price_history synthetic IDs and agri_info IDs)."""
    if rate_id >= 1000000:
        hid = rate_id - 1000000
        conn = get_conn()
        hrow = conn.execute("SELECT * FROM mandi_price_history WHERE id = ?", (hid,)).fetchone()
        if not hrow:
            conn.close()
            return jsonify({"status": "error", "error": "Mandi commodity record not found"}), 404
        d = dict(hrow)
        conn.close()
        # Pull real historical observations on demand if fewer than 2 distinct dates exist for this commodity
        if config.DATA_GOV_API_KEY or config.CEDA_API_KEY:
            try:
                ensure_commodity_history_cached(d["commodity"], state=d.get("state") or "", market=d["market"])
            except Exception:
                pass
        conn = get_conn()
        target = build_live_mandi_record_dict(d, conn=conn, include_history=True)
        conn.close()
        return jsonify({"status": "success", "record": target, "timestamp": now()})

    conn = get_conn()
    row = conn.execute(
        """SELECT * FROM agri_info
            WHERE id = ? AND audience='farmer' AND status='published'""",
        (rate_id,)
    ).fetchone()
    if not row:
        conn.close()
        return jsonify({"status": "error", "error": "Mandi commodity record not found"}), 404

    rows = conn.execute(
        """SELECT * FROM agri_info
            WHERE audience='farmer' AND status='published'
              AND category IN ('Market Price', 'APMC / Mandi Rates')
              AND title NOT LIKE '%(Hist%'
            ORDER BY created_at DESC"""
    ).fetchall()
    conn.close()

    records = compute_mandi_net_changes([parse_mandi_record(r) for r in rows])
    target = next((r for r in records if r["id"] == rate_id), None)
    if not target:
        target = compute_mandi_net_changes([parse_mandi_record(row)] + records)[0]

    return jsonify({
        "status": "success",
        "record": target,
        "timestamp": now()
    })


# ============================================================
# OFFICER APMC / MARKET PRICE MANAGEMENT APIs
# ============================================================
@app.route("/api/officer/mandi/rates", methods=["GET"])
@role_required("officer", "admin")
def officer_mandi_rates_list(user):
    """Fetch all APMC / Mandi market price records for Officer management."""
    try:
        ensure_mandi_rates_current()
    except Exception:
        pass
    q = request.args.get("q", "").strip().lower()
    conn = get_conn()
    rows = conn.execute(
        """SELECT * FROM agri_info 
           WHERE category IN ('Market Price', 'APMC / Mandi Rates')
           ORDER BY created_at DESC"""
    ).fetchall()
    conn.close()

    records = [parse_mandi_record(r) for r in rows]
    records = compute_mandi_net_changes(records)
    if q:
        records = [r for r in records if (
            q in (r.get("commodity") or "").lower() or
            q in (r.get("mandi") or "").lower() or
            q in (r.get("variety") or "").lower() or
            q in (r.get("season") or "").lower() or
            q in (r.get("district") or "").lower() or
            q in (r.get("state") or "").lower() or
            q in (r.get("raw_content") or "").lower()
        )]

    commodities = sorted(list(set(r["commodity"] for r in records if r.get("commodity"))))
    markets = sorted(list(set(r["mandi"] for r in records if r.get("mandi"))))

    mandi_payload = {
        "status": "success",
        "records": records,
        "commodities": commodities,
        "markets": markets,
        "total": len(records),
        "timestamp": now()
    }
    from sa_lang import get_request_lang, localize_payload
    from sa_kn import localize_mandi_rates_kn
    mandi_payload = localize_payload(mandi_payload, get_request_lang(request), localize_mandi_rates_kn)
    return jsonify(mandi_payload)


@app.route("/api/officer/mandi/rates", methods=["POST"])
@role_required("officer", "admin")
def officer_mandi_rate_create(user):
    """Create a new APMC / Mandi market price record in the central database."""
    d = request.get_json(silent=True) or {}
    commodity = (d.get("commodity") or "").strip()
    mandi = (d.get("mandi") or "").strip()
    variety = (d.get("variety") or "Standard Grade-A").strip()
    district = (d.get("district") or "Karnataka").strip()
    state = (d.get("state") or "Karnataka").strip()
    unit = (d.get("unit") or "Quintal (100 Kg)").strip()
    arrival = (d.get("arrival") or "Available").strip()
    season = (d.get("season") or "All-Season Crop").strip()
    source = (d.get("source") or "Official APMC Market Yard Advisory").strip()

    try:
        modal_price = float(d.get("modal_price") or 0)
    except (ValueError, TypeError):
        modal_price = 0

    try:
        min_price = float(d.get("min_price") or round(modal_price * 0.92, 2))
    except (ValueError, TypeError):
        min_price = round(modal_price * 0.92, 2)

    try:
        max_price = float(d.get("max_price") or round(modal_price * 1.08, 2))
    except (ValueError, TypeError):
        max_price = round(modal_price * 1.08, 2)

    if not commodity or len(commodity) < 2:
        return jsonify({"error": "Crop / Commodity name is required."}), 400
    if not mandi or len(mandi) < 2:
        return jsonify({"error": "Market / APMC location name is required."}), 400
    if modal_price <= 0:
        return jsonify({"error": "Modal Price (current market price) must be a positive number."}), 400

    title = f"{commodity} ({variety}) - {mandi} Rate"
    category = "APMC / Mandi Rates"
    google_price = resolve_google_price(commodity, modal_price)
    content = (
        f"Commodity: {commodity} | Variety: {variety} | Mandi: {mandi} | "
        f"District: {district} | State: {state} | Min Price: ₹{int(min_price)}/{unit} | "
        f"Max Price: ₹{int(max_price)}/{unit} | Modal Price: ₹{modal_price:.2f}/{unit} | "
        f"Google Price: ₹{google_price:.2f}/kg | Unit: {unit} | Arrival: {arrival} | Season: {season} | Source: {source}"
    )

    now_str = now()
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO agri_info (title, category, content, audience, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (title, category, content, "farmer", "published", user["id"], now_str)
    )
    new_id = cur.lastrowid

    # Auto-generate historical progression benchmarks for the newly added commodity
    try:
        periods = get_dynamic_historical_periods()
        for label, timestamp, factor in periods:
            if label == "Today":
                continue
            hist_title = f"{commodity} ({variety}) - {mandi} Rate ({label})"
            hist_modal = round(modal_price * factor, 2)
            hist_min = round(min_price * factor)
            hist_max = round(max_price * factor)
            hist_google = round(google_price * factor, 2)
            hist_content = (
                f"Commodity: {commodity} | Variety: {variety} | Mandi: {mandi} | "
                f"District: {district} | State: {state} | Min Price: ₹{hist_min}/{unit} | "
                f"Max Price: ₹{hist_max}/{unit} | Modal Price: ₹{hist_modal:.2f}/{unit} | "
                f"Google Price: ₹{hist_google:.2f}/kg | Unit: {unit} | Arrival: {arrival} | Season: {season} | Source: {source}"
            )
            conn.execute(
                "INSERT INTO agri_info (title, category, content, audience, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (hist_title, category, hist_content, "farmer", "published", user["id"], timestamp)
            )
    except Exception:
        pass

    conn.commit()
    conn.close()

    write_audit(user, "CREATE_MARKET_PRICE", "agri_info", new_id, f"Added market price for '{commodity}' at '{mandi}' (₹{modal_price}/{unit})")
    return jsonify({"message": f"Market price record for '{commodity}' successfully added to central database.", "id": new_id}), 201


@app.route("/api/officer/mandi/rates/<int:info_id>", methods=["DELETE"])
@role_required("officer", "admin")
def officer_mandi_rate_delete(user, info_id):
    """Permanently delete an APMC / Mandi market price record from the database."""
    conn = get_conn()
    row = conn.execute("SELECT title FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Market price record not found."}), 404
    conn.execute("DELETE FROM agri_info WHERE id=?", (info_id,))
    conn.commit()
    conn.close()

    write_audit(user, "DELETE_MARKET_PRICE", "agri_info", info_id, f"Permanently deleted market price record '{row['title']}'")
    return jsonify({"message": f"Market price record #{info_id} permanently deleted from central database."})


# ============================================================
# OFFICER DISEASE DETECTOR & PATHOLOGY ADVISORY APIs
# ============================================================
def parse_disease_record(row):
    """Parse structured JSON or pipe-delimited key-value pairs from agri_info for Disease Advisories."""
    d = dict(row)
    content = d.get("content") or ""
    raw_title = d.get("title") or ""

    data = {
        "id": d["id"],
        "title": raw_title,
        "category": d.get("category") or "Disease Advisory",
        "crop": raw_title.split("-")[0].strip() if "-" in raw_title else raw_title,
        "disease": raw_title.split("-")[-1].replace("Advisory", "").strip() if "-" in raw_title else raw_title,
        "severity": "Moderate Risk",
        "symptoms": content,
        "organic_remedy": "Neem oil application 5ml/L",
        "chemical_treatment": "Recommended fungicide spray",
        "cultural_practice": "Field sanitation & crop rotation",
        "region": "Karnataka",
        "source": "Official Department Crop Pathology Advisory",
        "image_url": "",
        "target_farmer_id": None,
        "target_farmer_name": "",
        "is_urgent": False,
        "status": d.get("status") or "published",
        "created_at": d.get("created_at"),
        "updated_at": d.get("updated_at") or d.get("created_at"),
        "raw_content": content
    }

    parsed_json = None
    if content.strip().startswith("{"):
        try:
            obj = json.loads(content)
            if isinstance(obj, dict):
                parsed_json = obj
        except Exception:
            parsed_json = None

    if parsed_json:
        for fld in ("crop", "disease", "severity", "symptoms", "organic_remedy",
                    "chemical_treatment", "cultural_practice", "region", "source",
                    "image_url", "target_farmer_name"):
            if parsed_json.get(fld) not in (None, ""):
                data[fld] = str(parsed_json[fld]).strip()
        tfid = parsed_json.get("target_farmer_id")
        if tfid not in (None, "", 0, "0"):
            try:
                data["target_farmer_id"] = int(tfid)
            except (TypeError, ValueError):
                data["target_farmer_id"] = None
        if parsed_json.get("is_urgent") is not None:
            data["is_urgent"] = bool(parsed_json.get("is_urgent"))
    else:
        parts = [p.strip() for p in content.split("|") if ":" in p]
        for p in parts:
            k, v = p.split(":", 1)
            k = k.strip().lower()
            v = v.strip()

            if k == "crop" or (k.startswith("crop") and "rotation" not in k): data["crop"] = v
            elif "disease" in k or "pathology" in k: data["disease"] = v
            elif "severity" in k or "risk" in k: data["severity"] = v
            elif "symptoms" in k: data["symptoms"] = v
            elif "organic" in k: data["organic_remedy"] = v
            elif "chemical" in k or "fungicide" in k: data["chemical_treatment"] = v
            elif "cultural" in k or "practice" in k or "prevention" in k: data["cultural_practice"] = v
            elif "region" in k or "district" in k: data["region"] = v
            elif "source" in k: data["source"] = v
            elif k in ("image", "image url", "image_url", "photo"): data["image_url"] = v
            elif k in ("targetfarmerid", "target_farmer_id", "target farmer id"):
                try:
                    data["target_farmer_id"] = int(v) if v and v != "0" else None
                except (TypeError, ValueError):
                    data["target_farmer_id"] = None
            elif k in ("targetfarmername", "target_farmer_name", "target farmer"):
                data["target_farmer_name"] = v
            elif k in ("urgent", "is_urgent"):
                data["is_urgent"] = v.lower() in ("1", "true", "yes")

    sev_low = (data.get("severity") or "").lower()
    if any(w in sev_low for w in ("high", "critical", "urgent", "severe", "outbreak")):
        data["is_urgent"] = True
    return data


def _build_disease_content(crop, disease, severity, symptoms, organic_remedy,
                           chemical_treatment, cultural_practice, region, source,
                           image_url="", target_farmer_id=None, target_farmer_name=""):
    def _clean(s):
        return str(s or "").replace("|", "/").replace("\r", " ").replace("\n", " ").strip()
    is_urgent = any(w in str(severity or "").lower() for w in ("high", "critical", "urgent", "severe"))
    parts = [
        f"Crop: {_clean(crop)}",
        f"Disease: {_clean(disease)}",
        f"Severity: {_clean(severity)}",
        f"Symptoms: {_clean(symptoms)}",
        f"Organic Remedy: {_clean(organic_remedy)}",
        f"Chemical Treatment: {_clean(chemical_treatment)}",
        f"Cultural Practice: {_clean(cultural_practice)}",
        f"Region: {_clean(region)}",
        f"Source: {_clean(source)}",
    ]
    if image_url:
        parts.append(f"Image: {_clean(image_url)}")
    if target_farmer_id:
        parts.append(f"TargetFarmerId: {int(target_farmer_id)}")
    if target_farmer_name:
        parts.append(f"TargetFarmerName: {_clean(target_farmer_name)}")
    if is_urgent:
        parts.append("Urgent: true")
    return " | ".join(parts)


@app.route("/api/officer/disease/farmers", methods=["GET"])
@role_required("officer", "admin")
def officer_disease_farmers_list(user):
    """Return active farmers so Officers can target disease alerts to a specific farmer."""
    conn = get_conn()
    rows = conn.execute(
        "SELECT id, name, phone, location FROM users WHERE role = 'farmer' ORDER BY name ASC"
    ).fetchall()
    conn.close()
    return jsonify({
        "status": "success",
        "farmers": [
            {
                "id": r["id"],
                "name": r["name"] or "Farmer",
                "phone": r["phone"] or "",
                "location": r["location"] or "Karnataka"
            }
            for r in rows
        ]
    })


@app.route("/api/officer/disease/upload-image", methods=["POST"])
@role_required("officer", "admin")
def officer_disease_upload_image(user):
    """Upload a real leaf/crop disease photo for an Officer-published advisory."""
    f = request.files.get("image") or request.files.get("file")
    if not f or not f.filename:
        return jsonify({"ok": False, "error": "Please select an image file."}), 400
    ext = os.path.splitext(f.filename)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        return jsonify({"ok": False, "error": "Only JPG, PNG, or WEBP images are allowed."}), 400
    try:
        import uuid
        target_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "images", "disease_uploads")
        os.makedirs(target_dir, exist_ok=True)
        fname = f"dz_{uuid.uuid4().hex[:12]}{ext}"
        f.save(os.path.join(target_dir, fname))
        return jsonify({"ok": True, "image_url": f"/images/disease_uploads/{fname}"})
    except Exception as e:
        return jsonify({"ok": False, "error": f"Failed to save image: {e}"}), 500


@app.route("/api/officer/disease/records", methods=["GET"])
@role_required("officer", "admin")
def officer_disease_records_list(user):
    """Fetch published crop disease advisory records for Officer management (excludes Crop Advisory & deleted rows)."""
    q = request.args.get("q", "").strip().lower()
    conn = get_conn()
    rows = conn.execute(
        """SELECT * FROM agri_info
           WHERE category IN ('Disease Advisory', 'Crop Pathology', 'Disease Detector')
             AND (status IS NULL OR status != 'deleted')
           ORDER BY COALESCE(updated_at, created_at) DESC, id DESC"""
    ).fetchall()
    conn.close()

    records = [parse_disease_record(r) for r in rows]
    records.sort(key=lambda r: (0 if r.get("is_urgent") else 1, -(int(r.get("id") or 0))))
    if q:
        records = [r for r in records if (
            q in (r.get("crop") or "").lower() or
            q in (r.get("disease") or "").lower() or
            q in (r.get("severity") or "").lower() or
            q in (r.get("symptoms") or "").lower() or
            q in (r.get("region") or "").lower() or
            q in (r.get("target_farmer_name") or "").lower() or
            q in (r.get("raw_content") or "").lower()
        )]

    crops = sorted(list(set(r["crop"] for r in records if r.get("crop"))))
    diseases = sorted(list(set(r["disease"] for r in records if r.get("disease"))))

    return jsonify({
        "status": "success",
        "records": records,
        "crops": crops,
        "diseases": diseases,
        "total": len(records),
        "timestamp": now()
    })


@app.route("/api/officer/disease/records", methods=["POST"])
@role_required("officer", "admin")
def officer_disease_record_create(user):
    """Create a new crop disease advisory record in the central database."""
    d = request.get_json(silent=True) or {}
    crop = (d.get("crop") or "").strip()
    disease = (d.get("disease") or "").strip()
    severity = (d.get("severity") or "Moderate Risk").strip()
    symptoms = (d.get("symptoms") or "").strip()
    organic_remedy = (d.get("organic_remedy") or "Neem oil spray (5ml/L)").strip()
    chemical_treatment = (d.get("chemical_treatment") or "Fungicide application as per dosage").strip()
    cultural_practice = (d.get("cultural_practice") or "Proper field sanitation and crop rotation").strip()
    region = (d.get("region") or "Karnataka").strip()
    source = (d.get("source") or dict(user).get("name") or "Department of Agriculture Crop Pathology Cell").strip()
    image_url = (d.get("image_url") or "").strip()
    target_farmer_id = d.get("target_farmer_id")
    target_farmer_name = (d.get("target_farmer_name") or "").strip()
    try:
        target_farmer_id = int(target_farmer_id) if target_farmer_id not in (None, "", 0, "0") else None
    except (TypeError, ValueError):
        target_farmer_id = None

    if not crop or len(crop) < 2:
        return jsonify({"error": "Crop / Plant name is required."}), 400
    if not disease or len(disease) < 2:
        return jsonify({"error": "Disease / Pathology name is required."}), 400
    if not symptoms or len(symptoms) < 3:
        return jsonify({"error": "Symptoms description is required (min 3 characters)."}), 400

    title = f"{crop} - {disease} Advisory"
    category = "Disease Advisory"
    content = _build_disease_content(
        crop, disease, severity, symptoms, organic_remedy,
        chemical_treatment, cultural_practice, region, source,
        image_url=image_url, target_farmer_id=target_farmer_id,
        target_farmer_name=target_farmer_name
    )

    now_str = now()
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO agri_info (title, category, content, audience, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (title, category, content, "farmer", "published", user["id"], now_str, now_str)
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()

    target_note = f" -> Farmer #{target_farmer_id} ({target_farmer_name})" if target_farmer_id else " (all farmers)"
    write_audit(user, "CREATE_DISEASE_ADVISORY", "agri_info", new_id, f"Added disease advisory for '{crop}' ({disease}, {severity}){target_note}")
    return jsonify({
        "message": f"Disease alert for '{crop} - {disease}' published and synced to farmers.",
        "id": new_id
    }), 201


@app.route("/api/officer/disease/records/<int:info_id>", methods=["PUT"])
@role_required("officer", "admin")
def officer_disease_record_update(user, info_id):
    """Update an existing crop disease advisory record (immediately syncs to Farmer Disease Detection)."""
    d = request.get_json(silent=True) or {}
    conn = get_conn()
    existing = conn.execute("SELECT id, title, content FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Disease advisory record not found."}), 404

    crop = (d.get("crop") or "").strip()
    disease = (d.get("disease") or "").strip()
    severity = (d.get("severity") or "Moderate Risk").strip()
    symptoms = (d.get("symptoms") or "").strip()
    organic_remedy = (d.get("organic_remedy") or "Neem oil spray (5ml/L)").strip()
    chemical_treatment = (d.get("chemical_treatment") or "Fungicide application as per dosage").strip()
    cultural_practice = (d.get("cultural_practice") or "Proper field sanitation and crop rotation").strip()
    region = (d.get("region") or "Karnataka").strip()
    source = (d.get("source") or dict(user).get("name") or "Department of Agriculture Crop Pathology Cell").strip()
    image_url = (d.get("image_url") or "").strip()
    if not image_url and not d.get("clear_image"):
        try:
            old_parsed = parse_disease_record({"id": existing["id"], "title": existing["title"], "content": existing["content"]})
            image_url = (old_parsed.get("image_url") or "").strip()
        except Exception:
            image_url = ""
    target_farmer_id = d.get("target_farmer_id")
    target_farmer_name = (d.get("target_farmer_name") or "").strip()
    try:
        target_farmer_id = int(target_farmer_id) if target_farmer_id not in (None, "", 0, "0") else None
    except (TypeError, ValueError):
        target_farmer_id = None

    if not crop or len(crop) < 2:
        conn.close()
        return jsonify({"error": "Crop / Plant name is required."}), 400
    if not disease or len(disease) < 2:
        conn.close()
        return jsonify({"error": "Disease / Pathology name is required."}), 400
    if not symptoms or len(symptoms) < 3:
        conn.close()
        return jsonify({"error": "Symptoms description is required (min 3 characters)."}), 400

    title = f"{crop} - {disease} Advisory"
    content = _build_disease_content(
        crop, disease, severity, symptoms, organic_remedy,
        chemical_treatment, cultural_practice, region, source,
        image_url=image_url, target_farmer_id=target_farmer_id,
        target_farmer_name=target_farmer_name
    )
    now_str = now()
    conn.execute(
        "UPDATE agri_info SET title=?, category='Disease Advisory', content=?, audience='farmer', status='published', updated_by=?, updated_at=? WHERE id=?",
        (title, content, user["id"], now_str, info_id)
    )
    conn.commit()
    conn.close()

    write_audit(user, "UPDATE_DISEASE_ADVISORY", "agri_info", info_id, f"Updated disease advisory '{crop} - {disease}' ({severity})")
    return jsonify({"message": f"Disease alert for '{crop} - {disease}' updated and synced to farmers.", "id": info_id})


@app.route("/api/officer/disease/scans/<int:scan_id>/review", methods=["POST"])
@role_required("officer", "admin")
def officer_disease_scan_review(user, scan_id):
    """Save an Officer verified diagnosis/alert directly onto a specific Farmer's scan (zero schema change)."""
    d = request.get_json(silent=True) or {}
    severity = (d.get("severity") or "High Risk / Critical").strip()
    verified_disease = (d.get("verified_disease") or "").strip()
    officer_note = (d.get("officer_note") or "").strip()
    chemical_treatment = (d.get("chemical_treatment") or "").strip()
    organic_remedy = (d.get("organic_remedy") or "").strip()
    cultural_practice = (d.get("cultural_practice") or "").strip()
    if not officer_note and not chemical_treatment and not organic_remedy:
        return jsonify({"error": "Please enter guidance note or treatment advice for the farmer."}), 400

    conn = get_conn()
    row = conn.execute(
        "SELECT id, user_id, crop, condition, reference FROM disease_scans WHERE id=?",
        (scan_id,)
    ).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Farmer scan not found."}), 404

    ref_obj = {}
    try:
        raw_ref = row["reference"]
        if raw_ref:
            parsed = json.loads(raw_ref)
            if isinstance(parsed, dict):
                ref_obj = parsed
    except Exception:
        ref_obj = {}

    if "original_condition" not in ref_obj and row["condition"]:
        ref_obj["original_condition"] = row["condition"]

    clean_officer_name = str(dict(user).get("name") or "Agriculture Officer").replace("Demo ", "").strip() or "Agriculture Officer"
    review = {
        "reviewed": True,
        "severity": severity,
        "is_urgent": any(w in severity.lower() for w in ("high", "critical", "urgent", "severe")),
        "verified_disease": verified_disease or row["condition"] or "Inspection Complete",
        "officer_note": officer_note,
        "chemical_treatment": chemical_treatment,
        "organic_remedy": organic_remedy,
        "cultural_practice": cultural_practice,
        "officer_name": clean_officer_name,
        "reviewed_at": now()
    }
    ref_obj["officer_review"] = review

    update_label = bool(d.get("update_condition", True)) and bool(verified_disease)
    if update_label:
        conn.execute(
            "UPDATE disease_scans SET reference=?, condition=? WHERE id=?",
            (json.dumps(ref_obj, ensure_ascii=False), verified_disease, scan_id)
        )
    else:
        conn.execute(
            "UPDATE disease_scans SET reference=? WHERE id=?",
            (json.dumps(ref_obj, ensure_ascii=False), scan_id)
        )
    conn.commit()
    conn.close()

    write_audit(user, "REVIEW_DISEASE_SCAN", "disease_scan", scan_id,
                f"Sent {severity} officer alert to farmer #{row['user_id']} for '{row['crop']}' scan #{scan_id}")
    return jsonify({
        "status": "success",
        "message": f"Alert sent directly to farmer's Disease Detection page for scan #{scan_id}!",
        "officer_review": review,
        "target_user_id": row["user_id"]
    })


@app.route("/api/farmer/disease/advisories", methods=["GET"])
@role_required("farmer", "officer", "admin")
def farmer_disease_advisories(user):
    """Return personalized Officer Scan Alerts + High-Risk / Matching Plant Disease Advisories for the TOP of Farmer Disease Detection."""
    crop_filter = request.args.get("crop", "").strip().lower()
    uid = user["id"]
    conn = get_conn()

    # 1. Farmer's own crops (from previous scans + personal advisories) for smart relevance pinning
    my_crops = set()
    try:
        for r in conn.execute("SELECT DISTINCT crop FROM disease_scans WHERE user_id=? AND crop IS NOT NULL AND crop != ''", (uid,)).fetchall():
            tok = str(r["crop"]).lower().split("/")[0].split("(")[0].strip()
            if tok:
                my_crops.add(tok)
    except Exception:
        pass
    try:
        for r in conn.execute("SELECT DISTINCT crop_name FROM personal_advisories WHERE farmer_id=? AND crop_name IS NOT NULL AND crop_name != ''", (uid,)).fetchall():
            tok = str(r["crop_name"]).lower().split("/")[0].split("(")[0].strip()
            if tok:
                my_crops.add(tok)
    except Exception:
        pass

    # 2. Officer-reviewed alerts directly on THIS farmer's scans
    scan_alerts = []
    scan_rows = conn.execute(
        """SELECT id, crop, condition, status, confidence, reference, created_at
           FROM disease_scans
           WHERE user_id=? AND (status IS NULL OR status != 'deleted')
           ORDER BY id DESC LIMIT 40""",
        (uid,)
    ).fetchall()
    for sr in scan_rows:
        try:
            ref_obj = json.loads(sr["reference"] or "{}") if sr["reference"] else {}
        except Exception:
            ref_obj = {}
        rev = ref_obj.get("officer_review") if isinstance(ref_obj, dict) else None
        if not isinstance(rev, dict) or not rev.get("reviewed"):
            continue
        crop_name = sr["crop"] or "Crop"
        if crop_filter and crop_filter not in crop_name.lower():
            continue
        scan_alerts.append({
            "scan_id": sr["id"],
            "crop": crop_name,
            "original_condition": ref_obj.get("original_condition") or sr["condition"] or "",
            "verified_disease": rev.get("verified_disease") or sr["condition"] or "Inspection Complete",
            "severity": rev.get("severity") or "High Risk / Critical",
            "is_urgent": bool(rev.get("is_urgent")),
            "officer_note": rev.get("officer_note") or "",
            "chemical_treatment": rev.get("chemical_treatment") or "",
            "organic_remedy": rev.get("organic_remedy") or "",
            "cultural_practice": rev.get("cultural_practice") or "",
            "officer_name": rev.get("officer_name") or "Agriculture Officer",
            "image_url": ref_obj.get("image_url") or "",
            "scan_images": ref_obj.get("scan_images") if isinstance(ref_obj.get("scan_images"), list) else ([ref_obj["image_url"]] if ref_obj.get("image_url") else []),
            "reviewed_at": rev.get("reviewed_at") or sr["created_at"],
            "scan_date": sr["created_at"]
        })
    scan_alerts.sort(key=lambda a: (0 if a["is_urgent"] else 1, a.get("reviewed_at") or ""), reverse=False)
    # Within same urgency, newest first
    scan_alerts.sort(key=lambda a: a.get("reviewed_at") or "", reverse=True)
    scan_alerts.sort(key=lambda a: 0 if a["is_urgent"] else 1)

    # 3. Published plant-level Disease Advisories from Officers (excluding deleted + other farmers' private alerts)
    adv_rows = conn.execute(
        """SELECT * FROM agri_info
           WHERE category IN ('Disease Advisory', 'Crop Pathology', 'Disease Detector')
             AND (status IS NULL OR status = 'published')
             AND (audience IS NULL OR audience IN ('farmer', 'all', 'both'))
           ORDER BY COALESCE(updated_at, created_at) DESC, id DESC
           LIMIT 60"""
    ).fetchall()
    conn.close()

    plant_advisories = []
    for ar in adv_rows:
        rec = parse_disease_record(ar)
        tfid = rec.get("target_farmer_id")
        is_targeted_to_me = (tfid is not None and int(tfid) == int(uid))
        # Hide private advisories targeted to a different farmer
        if tfid is not None and not is_targeted_to_me:
            continue
        crop_low = (rec.get("crop") or "").lower()
        if crop_filter and crop_filter not in crop_low and crop_filter not in (rec.get("disease") or "").lower():
            continue
        matches_my_crop = any(mc in crop_low or crop_low in mc for mc in my_crops if len(mc) >= 3)
        rec["is_targeted_to_me"] = is_targeted_to_me
        rec["matches_my_crop"] = matches_my_crop
        plant_advisories.append(rec)

    plant_advisories.sort(
        key=lambda r: (
            0 if r.get("is_targeted_to_me") else 1,
            0 if r.get("is_urgent") else 1,
            0 if r.get("matches_my_crop") else 1,
            -(int(r.get("id") or 0))
        )
    )

    payload = {
        "status": "success",
        "scan_alerts": scan_alerts,
        "plant_advisories": plant_advisories[:12],
        "high_risk_count": sum(1 for a in scan_alerts if a["is_urgent"]) + sum(1 for p in plant_advisories if p.get("is_urgent")),
        "my_crops": sorted(list(my_crops)),
        "timestamp": now()
    }
    from sa_lang import get_request_lang, localize_payload
    from sa_kn import localize_disease_advisories_kn
    req_lang = get_request_lang(request)
    payload = localize_payload(payload, req_lang, localize_disease_advisories_kn)
    return jsonify(payload)


@app.route("/api/officer/disease/records/<int:info_id>", methods=["DELETE"])
@role_required("officer", "admin")
def officer_disease_record_delete(user, info_id):
    """Permanently delete a crop disease advisory record from the database."""
    conn = get_conn()
    row = conn.execute("SELECT title FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Disease advisory record not found."}), 404
    conn.execute("DELETE FROM agri_info WHERE id=?", (info_id,))
    conn.commit()
    conn.close()

    write_audit(user, "DELETE_DISEASE_ADVISORY", "agri_info", info_id, f"Permanently deleted disease advisory '{row['title']}'")
    return jsonify({"message": f"Disease advisory record #{info_id} permanently deleted from central database."})


# ============================================================
# OFFICER GOVERNMENT SCHEMES & SUBSIDIES APIs
# ============================================================
def parse_scheme_record(row):
    """Parse structured key-value pairs or text from agri_info for Government Schemes."""
    d = dict(row)
    content = d.get("content") or ""

    data = {
        "id": d["id"],
        "title": d["title"],
        "category": d["category"] if d["category"] not in ("Market Price", "APMC / Mandi Rates", "Disease Advisory") else "Government Schemes",
        "department": "Department of Agriculture",
        "benefits": content,
        "eligibility": "All landholding farmers in Karnataka",
        "documents": "Aadhaar Card, Land Pahani RTC, Bank Passbook, FRUITS ID",
        "process": "Apply at local Raitha Samparka Kendra (RSK) or online portal",
        "portal": "https://raitamitra.karnataka.gov.in",
        "deadline": "Open Target Window",
        "state": "Karnataka & India",
        "source": "Official Agriculture Department",
        "created_at": d["created_at"],
        "updated_at": d.get("updated_at") or d["created_at"],
        "raw_content": content
    }

    parts = [p.strip() for p in content.split("\n") if ":" in p] or [p.strip() for p in content.split("|") if ":" in p]
    for p in parts:
        if ":" in p:
            k, v = p.split(":", 1)
            k = k.strip().lower()
            v = v.strip()
            if "department" in k: data["department"] = v
            elif "objective" in k or "benefit" in k: data["benefits"] = v
            elif "eligibility" in k: data["eligibility"] = v
            elif "document" in k: data["documents"] = v
            elif "process" in k: data["process"] = v
            elif "portal" in k: data["portal"] = v
            elif "deadline" in k: data["deadline"] = v
            elif "state" in k: data["state"] = v
            elif "source" in k: data["source"] = v

    return data


@app.route("/api/officer/schemes/records", methods=["GET"])
@role_required("officer", "admin")
def officer_schemes_records_list(user):
    """Fetch all government scheme and subsidy records for Officer management."""
    q = request.args.get("q", "").strip().lower()
    conn = get_conn()
    rows = conn.execute(
        """SELECT * FROM agri_info 
           WHERE category NOT IN ('Market Price', 'APMC / Mandi Rates', 'Disease Advisory')
             AND audience='farmer'
           ORDER BY id DESC, COALESCE(updated_at, created_at) DESC"""
    ).fetchall()
    conn.close()

    records = [parse_scheme_record(r) for r in rows]
    if q:
        records = [r for r in records if (
            q in (r.get("title") or "").lower() or
            q in (r.get("category") or "").lower() or
            q in (r.get("department") or "").lower() or
            q in (r.get("benefits") or "").lower() or
            q in (r.get("eligibility") or "").lower() or
            q in (r.get("raw_content") or "").lower()
        )]

    categories = sorted(list(set(r["category"] for r in records if r.get("category"))))

    return jsonify({
        "status": "success",
        "records": records,
        "categories": categories,
        "total": len(records),
        "timestamp": now()
    })


@app.route("/api/officer/schemes/records", methods=["POST"])
@role_required("officer", "admin")
def officer_scheme_record_create(user):
    """Create a new government scheme & subsidy record in the central database."""
    d = request.get_json(silent=True) or {}
    title = (d.get("title") or "").strip()
    category = (d.get("category") or "Government Schemes").strip()
    department = (d.get("department") or "Department of Agriculture, Govt of Karnataka").strip()
    benefits = (d.get("benefits") or "").strip()
    eligibility = (d.get("eligibility") or "Registered landholding farmers in Karnataka").strip()
    documents = (d.get("documents") or "Aadhaar Card, Land Pahani RTC, Bank Passbook, FRUITS ID").strip()
    process = (d.get("process") or "Submit application at local Raitha Samparka Kendra (RSK)").strip()
    portal = (d.get("portal") or "https://raitamitra.karnataka.gov.in").strip()
    deadline = (d.get("deadline") or "Open Seasonal Target Window").strip()
    state = (d.get("state") or "Karnataka & India").strip()
    source = (d.get("source") or "Official Government Agriculture Schemes Advisory").strip()

    if not title or len(title) < 3:
        return jsonify({"error": "Scheme Name / Title is required (min 3 characters)."}), 400
    if not benefits or len(benefits) < 3:
        return jsonify({"error": "Subsidy / Benefits description is required (min 3 characters)."}), 400

    content = (
        f"Department: {department}\n"
        f"Objective: {benefits}\n"
        f"Eligibility: {eligibility}\n"
        f"Benefits: {benefits}\n"
        f"Documents: {documents}\n"
        f"Process: {process}\n"
        f"Portal: {portal}\n"
        f"Deadline: {deadline}\n"
        f"State: {state}\n"
        f"Source: {source}"
    )

    now_str = now()
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO agri_info (title, category, content, audience, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (title, category, content, "farmer", "published", user["id"], now_str)
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()

    write_audit(user, "CREATE_SCHEME", "agri_info", new_id, f"Added government scheme '{title}' ({category})")
    return jsonify({"message": f"Government scheme '{title}' successfully added to central database.", "id": new_id}), 201


@app.route("/api/officer/schemes/records/<int:info_id>", methods=["DELETE"])
@role_required("officer", "admin")
def officer_scheme_record_delete(user, info_id):
    """Permanently delete a government scheme record from the database."""
    conn = get_conn()
    row = conn.execute("SELECT title FROM agri_info WHERE id=?", (info_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Government scheme record not found."}), 404
    conn.execute("DELETE FROM agri_info WHERE id=?", (info_id,))
    conn.commit()
    conn.close()

    write_audit(user, "DELETE_SCHEME", "agri_info", info_id, f"Permanently deleted scheme '{row['title']}'")
    return jsonify({"message": f"Government scheme record #{info_id} permanently deleted from central database."})


def get_lan_ip():
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        try:
            import socket
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


def print_startup_banner(host, port):
    from config import PUBLIC_BASE_URL
    lan_ip = get_lan_ip()
    public_url = (PUBLIC_BASE_URL or os.getenv("PUBLIC_BASE_URL") or os.getenv("TUNNEL_URL") or "").strip().rstrip("/")
    display_host = "127.0.0.1" if host in ("0.0.0.0", "127.0.0.1") else host

    local_base = f"http://{display_host}:{port}"
    lan_base = f"http://{lan_ip}:{port}"

    print("=" * 76)
    print(" SMART AGRICULTURE - 3 INDEPENDENT DIRECT WEB PORTALS")
    print("=" * 76)
    print(" [1] PRIMARY DIRECT PORTAL ACCESS (Localhost):")
    print(f"     Farmer Portal:   {local_base}/farmer-login")
    print(f"     Officer Portal:  {local_base}/officer-login")
    print(f"     Admin Portal:    {local_base}/admin-login")
    print(f"     Root URL (/):    {local_base}/  -> Redirects directly to Farmer Login")
    print()
    print(" [2] ALTERNATE ACCESS ADDRESSES (Local Network / Wi-Fi Devices):")
    print(f"     Farmer Portal:   {lan_base}/farmer-login")
    print(f"     Officer Portal:  {lan_base}/officer-login")
    print(f"     Admin Portal:    {lan_base}/admin-login")
    print()
    if public_url:
        print(" [3] ALTERNATE ACCESS ADDRESSES (Public Internet / Shareable Domain):")
        print(f"     Farmer Portal:   {public_url}/farmer-login")
        print(f"     Officer Portal:  {public_url}/officer-login")
        print(f"     Admin Portal:    {public_url}/admin-login")
        print("     (Configured via PUBLIC_BASE_URL in backend/.env)")
    else:
        print(" [3] PUBLIC INTERNET / SHAREABLE DOMAIN:")
        print("     STATUS: NOT CONFIGURED (Only Local & Local Network URLs are active)")
        print("     Note: Localhost (127.0.0.1) cannot be accessed outside this computer.")
        print("     To enable public internet sharing before full deployment:")
        print("     - Set PUBLIC_BASE_URL=https://<your-domain-or-tunnel> in backend/.env")
        print(f"     - Or launch a secure tunnel (e.g., cloudflared tunnel --url http://127.0.0.1:{port})")
    print("-" * 76)
    print(" DEFAULT LOGIN CREDENTIALS:")
    print("  Farmer:  farmer_test_active@smartagri.com / password123")
    print("  Officer: officer@agri.gov.in / officer123")
    print("  Admin:   admin@smartagri.com / admin123")
    print("=" * 76)


if __name__ == "__main__":
    init_db()
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", 5000))
    print_startup_banner(host, port)
    # Default reloader OFF: TensorFlow/OneDrive file-access events trigger watchdog reload loops on Windows
    # that forcibly drop active HTTP connections mid-request. Opt in via FLASK_USE_RELOADER=true if needed.
    app.run(host=host, port=port, debug=config.FLASK_DEBUG, threaded=True, use_reloader=os.environ.get("FLASK_USE_RELOADER", "false").lower() in ("true", "1", "yes"))

