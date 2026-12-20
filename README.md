# SMARTAgri — AI-Driven Smart Agriculture & Micro-Crop Advisory System

An integrated full-stack smart agriculture platform built for farmers, agricultural officers, and administrators. Combines **AI-based plant disease detection**, **personalized crop & fertilizer recommendations (FAO-56 & ICAR-backed)**, **real-time weather & MOSDAC agromet alerts**, **live APMC mandi market prices**, **bilingual English/Kannada support**, **direct AgriStore marketplace**, and a **unified farmer community forum**.

> Switch to any individual member branch to inspect **only that member's assigned code, modules, and diary work**. The `main` branch merges all four branches into the complete, latest integrated project (1381 project files).

## Team Members & Role Branches

| Member | GitHub | Branch | Responsibility | Project Files | Diary Log |
|--------|--------|--------|----------------|--------------|-----------|
| **Kiran Muttappa Andani** | `kiranandani2005-png` | [`Kiran`](../../tree/Kiran) | Backend, MySQL Database, Weather API & System Integration | 101 | [`docs/kiran_diary.md`](docs/kiran_diary.md) |
| **Mahadev Ramappa Naik** | `Mahadevnaik017` | [`Mahadev`](../../tree/Mahadev) | Project Lead; AI/ML, Plant-Disease Detection & System Methodology | 873 | [`docs/mahadev_diary.md`](docs/mahadev_diary.md) |
| **Mallikarjun Vaddarganvi** | `Mallikarjunyv` | [`Mallikarjun`](../../tree/Mallikarjun) | Frontend/UI, Dashboard, APMC Market Prices & Commodity Information | 246 | [`docs/mallikarjun_diary.md`](docs/mallikarjun_diary.md) |
| **Panchakshari Jogi** | `Panchakshari99` | [`Panchakshari`](../../tree/Panchakshari) | Crop Recommendation, Testing, Validation & Documentation | 161 | [`docs/panchakshari_diary.md`](docs/panchakshari_diary.md) |

## System Modules

1. **Backend & System Integration (`Kiran`)** — Flask REST API (`backend/app.py`), RBAC authentication, MySQL/SQLite persistence (`backend/database.py`), OpenWeather & MOSDAC satellite agromet integration, payment gateway, community & marketplace APIs, bilingual runtime helpers (`sa_lang.py`, `sa_kn.py`, `agristore_kn.py`).
2. **AI/ML Plant-Disease Detection (`Mahadev`)** — Transfer-learning MobileNetV2 pipeline (`backend/disease/`), upgraded training workflow (`train_upgraded.py`), multi-provider vision fusion (OpenCV, Gemini, OpenAI), ICAR pathology catalog, PlantVillage dataset & reference imagery, system architecture diagrams.
3. **Frontend/UI & APMC Market Prices (`Mallikarjun`)** — Responsive Farmer/Officer/Admin dashboards, landing & auth pages, dedicated AgriStore catalog (`products.html`), mobile home view (`smart-agri-mobile-home.html`), live APMC mandi sync & commodity-image mapping, Kannada UI localization (`js/sa-i18n.js`).
4. **Crop Recommendation, Testing & Validation (`Panchakshari`)** — Soil/climate crop recommendation engine (`backend/crop_recommendation_engine.py`), FAO-56 water requirement calculator, Karnataka crop & fertilizer catalogs (`fertilizer_kn.py`), advisory datasets, soil sample verification assets, automated unit/API/E2E test suites (`scripts/test_*.py`, `backend/*test*.py`).

## Project Timeline

- **Weeks 1–14 (20 July 2026 – 25 October 2026):** Structured development following the daily project progress reports in `docs/`.
- **Latest Updates (November–December 2026):** Kannada bilingual support, upgraded disease model training pipeline, AgriStore products catalog, mobile home interface, refreshed visual assets, and dashboard refinements.

## Quick Start

```bash
# 1. Install backend dependencies
pip install -r backend/requirements.txt

# 2. Configure environment variables
cp backend/.env.example backend/.env

# 3. Run the integrated application
python run_production.py
```

> **Note:** Raw bulk dataset archives under `backend/disease/data/raw/` (14,000+ files) are excluded via `.gitignore` to keep the repository lightweight.
