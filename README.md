# Envirometer

GenAI-powered urban air quality assistant helping families navigate winter smog and urban air pollution with live Open-Meteo and Google Air Quality telemetry, Indian CPCB NAQI scoring, deterministic indoor physics, emission swap calculators, and grounded LangGraph AI recommendations.

---

## Chosen Vertical

**Urban Environmental Health & Sustainable Living (Consumer Clean-Air Assistant)** — designed for urban Indian households (families with children, elderly residents, and daily commuters) making everyday decisions on window ventilation timing, outdoor exercise safety, indoor filtration, and lower-emission transport and cooking choices.

---

## Key Features & Approach

Envirometer strictly separates **live telemetry + deterministic physics engines** from **LLM narrative synthesis**, ensuring recommendations never fabricate pollutant or financial figures:

1. **Live Telemetry, CPCB NAQI & 40-City Interactive India Map**
   - Fetches live `current` and 48-hour `hourly` concentrations (`pm2_5`, `pm10`, `nitrogen_dioxide`, `ozone`) from Open-Meteo (`backend/app/aqi/client.py`), optionally enriched with hyperlocal Google Air Quality current conditions.
   - Computes official Indian CPCB NAQI sub-indices, dominant pollutant, and health bands (`Good` through `Severe`) via piecewise linear interpolation (`backend/app/shared/naqi.py`).
   - Renders a clipped Voronoi airshed **India Air Quality Map** (`IndiaAqiMapPanel.tsx`) across 40 Indian presets (`/aqi/india-map`), supports global/Indian city geocoding (`/aqi/preview`), arbitrary `(lat, lon)` spot sampling (`/aqi/point`), and updates dashboard city telemetry smoothly in place (`useDashboardData.ts`) without full-page reloads.
2. **Cleanest Window Finder & Daily Routine Planner (`backend/app/routines/`)**
   - Scans daytime hours (`06:00–20:00`) to pinpoint the lowest-PM2.5 continuous 2-hour cross-ventilation slot and tailors exercise, commute, and children's outdoor-play slots using household age/sensitivity flags.
   - Includes one-click Google Calendar (`TEMPLATE`) scheduling links for each daily slot.
3. **Indoor Air Lab & Tiered Interventions (`backend/app/indoor/`)**
   - Uses a single-zone steady-state mass-balance model (`compute_indoor_pm25`) across window opening (`closed`, `cracked`, `open`), HEPA purifier speed (`off`, `low`, `high`), cooking fuel (`induction`, `png`, `lpg`, `kerosene`, `biomass`), kitchen exhaust fan, and incense usage.
   - Pairs room simulations with budget-filtered interventions (`Free`, `Under ₹500`, `Premium`).
4. **Commute & Cooking Swap Calculator + What-If Simulator (`backend/app/swaps/`, `backend/app/simulator/`)**
   - Quantifies annual CO2e avoided (kg/year), personal PM2.5 inhalation reduction (µg/m³), projected NAQI band shift, and monthly rupee savings (`₹/mo`) across transit and stove transitions, plus simultaneous indoor + lifestyle What-If ripples.
5. **Grounded LangGraph + Gemini AI Air Advisor (`backend/app/advisor/`)**
   - Two-node LangGraph `StateGraph` (`retrieve` -> `synthesize`) fetches clinical air-quality guidance via semantic embeddings (`text-embedding-004`) or deterministic 16-term RAG fallback, then grounds replies exclusively in verified household telemetry (`POST /advisor/chat`).

---

## Architecture & Repository Layout

```text
envirometer/
├── .github/workflows/ci.yml      # Automated backend + frontend CI checks
├── .env.example                  # Documented runtime configuration variables
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI factory, CORS, security headers, router wiring
│   │   ├── config.py             # Pydantic Settings + production secret validation
│   │   ├── database.py           # Async SQLAlchemy engine, PostgreSQL/SQLite normalization
│   │   ├── auth/                 # Signup, login, Google OAuth, demo session, JWT rotation
│   │   ├── profiles/             # Household profile ORM/CRUD & 40-city + live geocoding
│   │   ├── aqi/                  # Open-Meteo/Google AQ clients, 120s cache, CPCB NAQI map
│   │   ├── routines/             # Cleanest Window Finder & 4-slot daily scheduler
│   │   ├── indoor/               # Mass-balance room PM2.5 simulator & tiered hacks
│   │   ├── swaps/                # Commute/cooking CO2e, PM2.5 & monthly INR engine
│   │   ├── simulator/            # Concurrent What-If ripple evaluator
│   │   ├── advisor/              # LangGraph workflow & clinical RAG knowledge base
│   │   └── shared/               # CPCB NAQI math, LLMClient, HTTP pool, CSRF/rate limits
│   ├── tests/
│   │   ├── integration/          # End-to-end API flow & security header tests
│   │   └── unit/                 # Engines, LLM client, OAuth/CSRF, geocoding & edge tests
│   └── pyproject.toml            # Ruff, mypy --strict, complexipy & pytest-asyncio config
└── frontend/
    ├── next.config.mjs           # Strict Content-Security-Policy & security response headers
    ├── .eslintrc.json            # Next core-web-vitals, sonarjs, jsx-a11y/strict
    └── src/
        ├── app/                  # App Router pages (/, /dashboard, /onboarding, /login, /signup)
        ├── features/             # Domain UI panels, Voronoi India map, auth & dashboard hooks
        └── shared/               # API client (CSRF + token refresh), contracts, options & UI primitives
```

---

## API Endpoints Overview

| Domain | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| Health | `GET /health` | Public | Liveness status probe |
| Auth | `POST /auth/signup`, `POST /auth/login` | Public | Account creation & password sign-in (with 5-attempt lockout) |
| Auth | `POST /auth/google`, `POST /auth/demo` | Public | Google OAuth2 ID token exchange & 1-click Demo Household |
| Auth | `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | Cookie / Bearer | JWT rotation (double-submit CSRF guarded), sign-out, profile |
| Profile | `GET /profiles/cities` | Public | 40 Indian regional city presets with coordinates |
| Profile | `GET /profiles/me`, `PUT /profiles/me` | Bearer | Read/update household sensitivity, city, fuel, commute & budget |
| AQI | `GET /aqi/preview`, `/aqi/india-map`, `/aqi/point` | Public | Live city summary, 40-city India map feed, exact coordinate lookup |
| AQI | `GET /aqi/forecast` | Bearer | Current NAQI + 48h hourly pollutant trajectory |
| Routines | `GET /routines/daily-plan` | Bearer | Cleanest Window Finder + 4 personalized daily routine slots |
| Indoor | `POST /indoor/simulate` | Bearer | Steady-state room PM2.5 projection & budget-tiered hacks |
| Swaps | `POST /swaps/compare` | Bearer | Commute & cooking CO2e, PM2.5, NAQI, and INR comparison |
| Simulator | `POST /simulator/what-if` | Bearer | Combined indoor mitigation + lifestyle swap ripple evaluation |
| Advisor | `POST /advisor/chat` | Bearer | Telemetry-grounded LangGraph + RAG Q&A with health disclaimer |

---

## Google Technologies Integrated (8 Tools)

1. **Google Gemini API (`gemini-2.5-flash`)** — Grounded conversational Air Advisor replies and concise 2-sentence daily routine narratives ([llm_client.py](backend/app/shared/llm_client.py), [graph.py](backend/app/advisor/graph.py)).
2. **Google Gemini Embeddings (`text-embedding-004`)** — Semantic RAG retrieval (`:embedContent`) over curated clinical air-quality guidance with offline deterministic vector fallback ([knowledge.py](backend/app/advisor/knowledge.py)).
3. **Google Air Quality API (`airquality.googleapis.com`)** — Hyperlocal live `PM2.5`, `PM10`, `NO2`, and `O3` `currentConditions` enrichment via `x-goog-api-key` headers paired with Open-Meteo 48h forecasts ([client.py](backend/app/aqi/client.py)).
4. **Google Maps Geocoding API (`maps.googleapis.com`)** — City, neighborhood, and PIN coordinate resolution when `GOOGLE_MAPS_API_KEY` is configured, seamlessly backed by Open-Meteo Geocoding ([cities.py](backend/app/profiles/cities.py)).
5. **Google Maps Transit & Location Links** — Direct route inspection (`transit`/`bicycling`) in `SwapAdvisorPanel` and coordinate links in `CityInspectorCard`.
6. **Google Calendar Quick-Add** — One-click `TEMPLATE` links scheduling cross-ventilation windows and commute/exercise slots directly into Google Calendar (`DailyPlanPanel`).
7. **Google Identity / OAuth 2.0 (`POST /auth/google`)** — Verifies Google ID tokens against `oauth2.googleapis.com/tokeninfo` with trusted `iss`, `email_verified`, and `aud` checks ([auth/router.py](backend/app/auth/router.py), [auth/service.py](backend/app/auth/service.py)).
8. **Google Fonts (`next/font/google`) & Google Antigravity** — Build-time self-hosted `Plus Jakarta Sans`, `Newsreader`, and `IBM Plex Mono` typography plus Antigravity agentic engineering.

---

## Security & Accessibility Standards

- **Authentication & Session Security:** `bcrypt` password hashing (cost factor 12), HS256 JWT access/refresh tokens (`pyjwt`), `HttpOnly` refresh cookies (`Path=/auth`, `SameSite=Lax`, `Secure` in production), and constant-time double-submit `X-CSRF-Token` verification (`hmac.compare_digest`) enforced on cookie-based `/auth/refresh` ([security.py](backend/app/shared/security.py), [api.ts](frontend/src/shared/api.ts)).
- **Abuse & Input Protection:** Per-account 5-attempt login lockout with 5-minute cooldown in both API and UI (`AuthFormCard.tsx`), sliding-window per-IP rate limiting across auth, AQI/map, profile city, and advisor endpoints, `bleach` HTML tag stripping on text inputs, and production `JWT_SECRET` length/placeholder startup guards ([config.py](backend/app/config.py)).
- **Hardened HTTP Headers:** Both FastAPI (`main.py`) and Next.js (`next.config.mjs`) enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS, and restrictive CSP rules without open `img-src https:` wildcards.
- **WCAG Accessibility:** Keyboard skip-to-content link, roving `ArrowLeft`/`ArrowRight`/`Home`/`End` focus across 24-hour forecast chart bars (`AqiForecastPanel.tsx`), keyboard-navigable Voronoi divisions with `CityDivisionGrid` (`aria-pressed`), `aria-invalid`/`aria-describedby` auth error bindings, `aria-live` telemetry updates, `prefers-reduced-motion` support, and automated `jest-axe` + `jsx-a11y/strict` enforcement.

---

## Assumptions Made

- **Ambient Exposure Proxy:** City-center Open-Meteo/Google AQ readings approximate residential neighborhood air; when live `pm2_5` responses omit optional `pm10`, `no2`, or `o3` fields, calibrated fill values (`1.45 * pm25`, `36.0`, `42.0`) apply, whereas upstream outages fail transparently with HTTP `502` rather than synthetic fallback numbers.
- **Single-Zone Indoor Room:** Indoor PM2.5 mass balance models one well-mixed living/sleeping zone at steady state (`penetration = 0.78`, natural `deposition = 0.20`).
- **Annualized Swap Calendars:** Commute metrics assume `260` commuting days/year (`22` days/month); cooking fuel transitions assume `365` days/year (`30` days/month).
- **Short-TTL Telemetry Caching:** Live air quality payloads are cached in memory for `120` seconds per coordinate (`?refresh=true` bypasses cache).
- **Non-Diagnostic Scope:** All outputs carry an explicit health disclaimer and provide informational guidance rather than clinical diagnosis.

---

## Local Setup & Verification

Copy [`.env.example`](.env.example) to `.env` if customizing API keys. Leave `LLM_API_KEY=` blank to exercise deterministic grounded AI synthesis offline, or supply a Gemini / OpenAI / OpenAI-compatible API key.

### 1. Backend (Isolated Virtual Environment)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 3. Quality, Security, Type & Test Gates (Mirrored in `.github/workflows/ci.yml`)
```powershell
# Backend
cd backend
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\mypy.exe app
.\.venv\Scripts\complexipy.exe app --max-complexity-allowed 15
.\.venv\Scripts\pytest.exe

# Frontend
cd frontend
npm run typecheck
npm run lint
npm run knip
npm test
npm run build
```
