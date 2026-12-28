# Dong Nai Market Intelligence

A geospatial market research platform for Đồng Nai (2025 structure, 95 communes and wards). It shows population, points of interest, companies, industrial parks and roads on a map, with analysis pages on top.

Live site: https://viwhi.vercel.app (Vietnamese interface, no sign-in).

## Pages

| Page | Path |
|---|---|
| Overview | `/dashboard` |
| Map, with directions, surroundings of a point, distance and place suggestions | `/map` |
| Population, points of interest, companies | `/analytics/population`, `/analytics/poi`, `/analytics/business` |
| Compare two to four communes | `/compare` |
| Spatial analysis: buffer, density, market gap, place suggestions, site comparison, travel time, directions, 250 m grid (pilot), field checklist, saved plans | `/spatial-analysis` |
| Printable site report | `/report` |
| Data sources | `/data-sources` |
| Worker housing and location scoring (extension) | `/extension/housing`, `/extension/scoring` |

## Stack

React, TypeScript, Vite, Tailwind CSS, WeMap GL JS and ECharts; FastAPI and SQLAlchemy; PostgreSQL with PostGIS.

## Setup

You need Docker, Python 3.11, Node.js 24 and a WeMap access token. On macOS or Linux, use `.venv/bin/python` instead of `.venv/Scripts/python`.

Database (port 5433), from the repository root:

```
docker compose up -d
```

Backend, from `backend/`. Copy `.env.example` to `.env` first:

```
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m alembic upgrade head
```

Data, from `backend/`. Read "Data files are not in git" first:

```
.venv/Scripts/python -m app.etl download
.venv/Scripts/python -m app.etl transform
.venv/Scripts/python -m app.etl osmparks
.venv/Scripts/python -m app.etl osmlayers
.venv/Scripts/python -m app.etl import
.venv/Scripts/python -m app.etl grid
```

API (port 8010, Swagger at http://localhost:8010/docs), from `backend/`:

```
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8010
```

Frontend (http://localhost:5173), from `frontend/`. Copy `.env.example` to `.env` and set `VITE_WEMAP_ACCESS_TOKEN`:

```
npm install
npm run dev
```

## Data files are not in git

Nothing under `data/` is committed except `data/README.md`. The steps above download the boundaries and the OpenStreetMap extract. The transcribed and collected files in `data/raw/` (population, parks, companies, housing) must be copied from the project owner. All pipeline steps are in `data/README.md`.

## Tests

```
cd backend && .venv/Scripts/python -m pytest
cd frontend && npx playwright install chromium && npm run test:e2e
```

The end-to-end tests need the API running and the data imported.

## Limits

- Companies: 3,190, about 6% of the active companies of the province, mostly inside industrial parks. Most are placed at their park, not at the factory.
- OpenStreetMap and WeMap data are incomplete in rural communes.
- Figures marked "≈", the housing model and the market gap score are screening estimates, not official data or forecasts.

## Documentation

`docs/architecture.md`, `docs/api.md`, `docs/database.md`, `docs/data_sources.md`, `docs/demo_script.md`, `data/README.md`, and the task history in `worklog.md`.
