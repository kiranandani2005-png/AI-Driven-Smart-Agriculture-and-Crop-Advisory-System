# -*- coding: utf-8 -*-
"""
Smart Agriculture - Centralized Language Utility (EN / KN / BOTH)
=================================================================
Single source of truth for resolving request language and shaping
API responses strictly into:
  - "en"   : 100% English (strips baked-in Kannada parentheticals)
  - "kn"   : 100% Kannada (delegates to module localizer)
  - "both" : Organized English + Kannada format
"""
import copy
import re

VALID_LANGS = ("en", "kn", "both")

_KN_RE = re.compile(r"[\u0C80-\u0CFF]")
_KN_PAREN_RE = re.compile(r"\s*\([^)]*[\u0C80-\u0CFF][^)]*\)")
_EN_PAREN_RE = re.compile(r"\s*\(([A-Za-z][^)]*)\)")
_URL_RE = re.compile(r"^https?://", re.I)

# Keys whose string values are technical/identifiers and must NEVER be modified
_SKIP_KEYS = frozenset({
    "id", "key", "crop_key", "status", "error_type", "role", "type", "code",
    "icon", "image", "image_url", "img", "url", "href", "link", "portal",
    "email", "phone", "mobile", "pincode", "password", "token", "hash",
    "filename", "stored_path", "mime", "unit", "currency", "source_mode",
    "engine", "model", "provider", "timestamp", "created_at", "updated_at",
    "last_updated", "retrieved_at", "generated_at", "date", "due_date",
    "start_date", "end_date", "planting_date", "sowing_date", "harvest_date",
    "scientific_name", "pathogen_scientific_name", "plant_name_scientific",
    "botanical_name", "color", "chip", "badge_class", "class", "slug",
    "order_number", "payment_id", "razorpay_order_id", "razorpay_payment_id",
    "latitude", "longitude", "lat", "lon", "coord", "coords", "area_unit",
    "severity_code", "priority", "category_en", "district_en", "state_en",
    "mandi_en", "name_en", "title_en", "core_crop", "core_crop_en",
    "core_crop_kn", "name_kn", "crop_name_kn", "title_kn", "local_name",
    "plant_name_local", "plant_name_hindi", "kannada_name", "hindi_name",
    "label_kn", "variety_en", "lang", "language", "raw",
})

# Keys that represent enum/status codes (only separate *_label field is localized)
_CODE_VALUE_PATTERNS = re.compile(r"^[a-z0-9_.:/-]+$")


def normalize_lang(val) -> str:
    """Normalize any language input to 'en', 'kn', or 'both'."""
    s = str(val or "").strip().lower()
    if s in ("kn", "kannada", "kn-in"):
        return "kn"
    if s in ("both", "bi", "bilingual", "en+kn", "en-kn", "all"):
        return "both"
    return "en"


def get_request_lang(req=None, body=None) -> str:
    """Resolve requested language from body, form, query args, or X-SA-Lang header."""
    if isinstance(body, dict) and body.get("lang"):
        return normalize_lang(body.get("lang"))
    if req is None:
        try:
            from flask import request as _flask_req
            req = _flask_req
        except Exception:
            return "en"
    try:
        val = (
            (req.form.get("lang") if req.form else None)
            or (req.args.get("lang") if req.args else None)
            or (req.headers.get("X-SA-Lang") if req.headers else None)
        )
        if not val and req.is_json:
            j = req.get_json(silent=True) or {}
            if isinstance(j, dict):
                val = j.get("lang")
        return normalize_lang(val)
    except Exception:
        return "en"


def has_kannada(text) -> bool:
    return isinstance(text, str) and bool(_KN_RE.search(text))


def strip_kn_for_en(text: str) -> str:
    """Convert strings with baked-in Kannada parentheticals into pure English."""
    if not isinstance(text, str) or not _KN_RE.search(text):
        return text
    # Case 1: "English text (ಕನ್ನಡ)" -> "English text"
    cleaned = _KN_PAREN_RE.sub("", text)
    if cleaned.strip() and not _KN_RE.search(cleaned):
        return re.sub(r"\s{2,}", " ", cleaned).strip()
    # Case 2: "ಕನ್ನಡ / English" or "English / ಕನ್ನಡ"
    if " / " in cleaned:
        en_parts = [p.strip() for p in cleaned.split(" / ") if p.strip() and not _KN_RE.search(p)]
        if en_parts:
            return " / ".join(en_parts)
    # Case 3: "ಕನ್ನಡ ಪಠ್ಯ (English text)" -> "English text"
    m = _EN_PAREN_RE.search(text)
    if m and m.group(1).strip() and not _KN_RE.search(m.group(1)):
        return m.group(1).strip()
    # Case 4: remove stray Kannada characters if English remains
    stripped = re.sub(r"[\u0C80-\u0CFF]+", "", cleaned)
    stripped = re.sub(r"\s*[•|/–—-]\s*$", "", stripped)
    stripped = re.sub(r"^\s*[•|/–—-]\s*", "", stripped)
    stripped = re.sub(r"\s{2,}", " ", stripped).strip()
    if stripped and re.search(r"[A-Za-z]", stripped):
        return stripped
    return text


def _strip_kn_recursive(obj, parent_key=""):
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if k in _SKIP_KEYS or k.endswith("_kn") or k.endswith("_id") or k.endswith("_key"):
                out[k] = v
            else:
                out[k] = _strip_kn_recursive(v, k)
        return out
    if isinstance(obj, list):
        return [_strip_kn_recursive(x, parent_key) for x in obj]
    if isinstance(obj, str):
        if parent_key in _SKIP_KEYS or _URL_RE.match(obj):
            return obj
        return strip_kn_for_en(obj)
    return obj


def _combine_bilingual_str(en_val: str, kn_val: str) -> str:
    en_s = strip_kn_for_en(en_val).strip()
    kn_s = str(kn_val).strip()
    if not en_s:
        return kn_s
    if not kn_s or en_s == kn_s:
        return en_s
    # Avoid double-combining if either already contains the other
    if kn_s in en_s:
        return en_s
    if en_s in kn_s:
        return kn_s
    # Skip technical codes / URLs
    if _URL_RE.match(en_s) or _CODE_VALUE_PATTERNS.match(en_s):
        return en_s
    if "\n" in en_s or "\n" in kn_s or len(en_s) > 48 or len(kn_s) > 48:
        return f"{en_s}\n{kn_s}"
    return f"{en_s} / {kn_s}"


def _merge_bilingual(en_obj, kn_obj, parent_key=""):
    if isinstance(en_obj, dict) and isinstance(kn_obj, dict):
        out = {}
        for k in kn_obj.keys():
            if k not in en_obj:
                if (
                    k.endswith("_label")
                    and isinstance(kn_obj[k], str)
                    and _KN_RE.search(kn_obj[k])
                ):
                    base_k = k[:-6]
                    en_base = en_obj.get(base_k) or en_obj.get(base_k + "_en")
                    if isinstance(en_base, str) and en_base.strip():
                        en_pretty = en_base.replace("_", " ").title() if _CODE_VALUE_PATTERNS.match(en_base) else en_base
                        out[k] = _combine_bilingual_str(en_pretty, kn_obj[k])
                        continue
                out[k] = kn_obj[k]
                continue
            if (
                k in _SKIP_KEYS
                or k.endswith("_en")
                or k.endswith("_kn")
                or k.endswith("_id")
                or k.endswith("_key")
                or k.endswith("_url")
                or k.endswith("_at")
            ):
                out[k] = kn_obj[k]
            else:
                out[k] = _merge_bilingual(en_obj[k], kn_obj[k], k)
        return out
    if isinstance(en_obj, list) and isinstance(kn_obj, list):
        if len(en_obj) == len(kn_obj):
            return [_merge_bilingual(a, b, parent_key) for a, b in zip(en_obj, kn_obj)]
        return kn_obj
    if isinstance(en_obj, str) and isinstance(kn_obj, dict) and "id" in kn_obj and "name" in kn_obj:
        # Option item converted from string -> {id, name} in KN localizer
        return {"id": kn_obj["id"], "name": _combine_bilingual_str(en_obj, kn_obj["name"])}
    if isinstance(en_obj, str) and isinstance(kn_obj, str):
        if parent_key in _SKIP_KEYS:
            return kn_obj
        # Only merge if the Kannada localizer actually changed it into Kannada
        if _KN_RE.search(kn_obj) or _KN_RE.search(en_obj):
            return _combine_bilingual_str(en_obj, kn_obj)
        return en_obj
    return kn_obj


def localize_payload(payload, lang: str, kn_localizer=None):
    """
    Shape any API response payload cleanly for 'en', 'kn', or 'both'.
      - en   : strips baked-in Kannada parentheticals -> 100% English
      - kn   : runs kn_localizer(payload) -> 100% Kannada
      - both : merges clean EN + KN -> organized bilingual strings
    """
    norm = normalize_lang(lang)
    if norm == "en":
        return _strip_kn_recursive(copy.deepcopy(payload))
    if kn_localizer is None:
        return payload
    en_clean = _strip_kn_recursive(copy.deepcopy(payload))
    kn_out = kn_localizer(copy.deepcopy(payload))
    if norm == "kn":
        return kn_out
    return _merge_bilingual(en_clean, kn_out)
