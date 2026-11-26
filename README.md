now do the testing part# Envirometer

GenAI-powered urban air quality assistant helping families navigate winter smog and urban air pollution with live Open-Meteo telemetry, Indian CPCB NAQI scoring, deterministic indoor physics, emission swap calculators, and grounded AI recommendations.

## Chosen Vertical

**Urban Environmental Health & Sustainable Living (Consumer Clean-Air Assistant)** — built for urban Indian households (families with children, elderly residents, and daily commuters) making everyday decisions around window ventilation, exercise safety, indoor filtration, and lower-emission transport/cooking choices.

## Approach & Logic

Envirometer separates **live telemetry + deterministic physics** from **LLM narrative synthesis** so recommendations never hallucinate air-quality numbers:

1. **Live Telemetry & Dynamic Geocoding (`backend/app/aqi/`, `backend/app/profiles/cities.py`)**:
   - Fetches live `current` and 48-hour `hourly` concentrations (`pm2_5`, `pm10`, `nitrogen_dioxide`, `ozone`) from Open-Meteo.
   - Maps any city worldwide via 40 Indian regional presets plus live Open-Meteo Geocoding lookup (`resolve_city_coordinates`), and supports arbitrary coordinate inspection (`/aqi/point`).
   - Computes Indian CPCB NAQI sub-indices, dominant pollutant, and health bands (`Good` through `Severe`) via piecewise linear interpolation (`backend/app/shared/naqi.py`).
2. **Context-Aware Decision Engines**:
   - **Cleanest Window Finder (`backend/app/routines/window_finder.py`)**: Scans daytime hours (`06:00–20:00`) to locate the lowest-PM2.5 2-hour cross-ventilation window and adapts exercise/outdoor-play advice based on whether children or elderly residents live in the household.
   - **Indoor PM2.5 Mass-Balance Model (`backend/app/indoor/simulator.py`)**: Evaluates steady-state room PM2.5 across window state, purifier CADR rate, cooking fuel, kitchen exhaust fan, and incense usage, paired with budget-tiered interventions (`Free`, `Under ₹500`, `Premium`).
   - **Commute & Cooking Swap Calculator (`backend/app/swaps/calculator.py`) & What-If Simulator (`backend/app/simulator/`)**: Quantifies annual CO2e saved (kg), PM2.5 exposure avoided (µg/m³), and monthly INR cost impact from profile-specific transitions.
3. **Grounded LangGraph AI Advisor (`backend/app/advisor/graph.py`, `knowledge.py`)**:
   - Retrieves relevant clinical air-quality guidance via cosine similarity over a 16-term vocabulary and passes only verified live telemetry to Gemini / OpenAI-compatible models (or deterministic grounded synthesis if `LLM_API_KEY` is blank).

## How the Solution Works

1. **Public Live Preview & Interactive India Map (`frontend/src/app/page.tsx`, `IndiaAqiMapPanel.tsx`)**:
   - Visitors can inspect live city metrics immediately via `/aqi/preview` or launch a 1-click Demo Household (`/auth/demo`).
   - On the dashboard, the **India Air Quality Map** concurrently fetches live Open-Meteo NAQI across 40 Indian cities (`/aqi/india-map`), renders clipped Voronoi city-wise divisions color-graded by CPCB NAQI band, updates hover telemetry in real time, lets users pin any Indian city/town dynamically, or sample exact coordinates (`/aqi/point`).
2. **Personalized Household Context & In-Place React Updates**:
   - Authenticated users set household size, kids/elderly sensitivity, city, commute mode/distance, cooking fuel, and clean-air budget.
   - Switching cities on the dashboard updates only city-dependent sections smoothly in place (`useDashboardData.ts`) without full-page reloads while keeping active tabs, chat history, and control selections intact.

## Assumptions Made

- **Ambient Exposure Proxy:** Outdoor city-center Open-Meteo readings approximate residential neighborhood ambient air; if a live `pm2_5` reading omits optional `pm10`, `no2`, or `o3` fields, calibrated fill values (`1.45 * pm25`, `36.0`, `42.0`) are used, whereas full Open-Meteo outages return HTTP `502` rather than synthetic fake data.
- **Single-Zone Indoor Room:** Indoor PM2.5 calculations model one well-mixed living/sleeping zone at steady state (`penetration = 0.78`, natural `deposition = 0.20`).
- **Annualized Swap Calendars:** Commute comparisons assume `260` working days/year (`22` commuting days/month); cooking fuel comparisons assume `365` days/year (`30` days/month).
- **Short-TTL Caching:** Live Open-Meteo responses are cached in memory for `120` seconds per coordinate (`?refresh=true` bypasses cache).
- **Non-Diagnostic Scope:** All recommendations carry a health disclaimer and do not replace medical advice.

## Architecture, Security & Quality

### Google Technologies Integrated (8 Tools)
1. **Google Gemini API (`gemini-2.5-flash`)** — Grounded routine summaries and conversational AI Air Advisor replies ([llm_client.py](backend/app/shared/llm_client.py)).
2. **Google Gemini Embeddings (`text-embedding-004`)** — Semantic clinical RAG vector retrieval via `:embedContent` with offline fallback ([knowledge.py](backend/app/advisor/knowledge.py)).
3. **Google Air Quality API (`airquality.googleapis.com`)** — Hyperlocal live `PM2.5`, `PM10`, `NO2`, `O3` currentConditions readings when `GOOGLE_MAPS_API_KEY` is configured, paired with Open-Meteo 48h forecasts ([client.py](backend/app/aqi/client.py)).
4. **Google Maps Geocoding API (`maps.googleapis.com`)** — Global city, PIN code, and neighborhood coordinate lookup when `GOOGLE_MAPS_API_KEY` is configured ([cities.py](backend/app/profiles/cities.py)).
5. **Google Maps Transit & Location Links** — Direct transit route checks in `SwapAdvisorPanel` and coordinate links in `IndiaAqiMapPanel`.
6. **Google Calendar Quick-Add** — One-click `TEMPLATE` links scheduling cleanest window airing and commute/exercise slots directly into Google Calendar (`DailyPlanPanel`).
7. **Google Identity / OAuth 2.0 (`POST /auth/google`)** — Verifies Google ID tokens against `oauth2.googleapis.com/tokeninfo` with audience checking ([auth/router.py](backend/app/auth/router.py), [auth/service.py](backend/app/auth/service.py)).
8. **Google Fonts (`next/font/google`) & Google Antigravity** — `Plus Jakarta Sans`, `Newsreader`, and `IBM Plex Mono` typography plus Antigravity agentic engineering.

- **Backend (`backend/`)**: Domain-sliced FastAPI (`auth/`, `profiles/`, `aqi/`, `routines/`, `indoor/`, `swaps/`, `advisor/`, `simulator/`) with `pyjwt` HS256 auth + HttpOnly refresh & CSRF cookies, 5-attempt login lockout cooldown, `bcrypt`, `bleach` HTML sanitization, per-IP sliding-window rate limiting, HTTP security headers, `ruff`, `mypy --strict`, `complexipy`, and `pytest` (`unit` + `integration`).
- **Frontend (`frontend/`)**: Next.js 14 App Router, strict TypeScript, feature-sliced components, ESLint + `sonarjs` + `jsx-a11y/strict`, `knip`, and `vitest` + `jest-axe`.

## Local Setup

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

Leave `LLM_API_KEY=` blank in `.env` for deterministic grounded AI answers, or supply a Gemini / OpenAI / OpenAI-compatible API key for LLM-generated replies.
