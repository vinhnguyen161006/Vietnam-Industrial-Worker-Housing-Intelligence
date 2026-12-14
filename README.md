# VIWHI: Vietnam Industrial Worker Housing Intelligence

A GIS-based market screening tool for foreign investors who look at worker housing locations in Vietnam. It shows the 34 provincial-level units and 3,321 communes and wards of the 2025 administrative structure on a map, and for every province it estimates worker housing demand around real industrial parks (hand-checked for Bắc Ninh, Hải Phòng and Đồng Nai, from OpenStreetMap elsewhere) and scores every commune and ward against the whole country. Estimates are marked "≈".

The commune score is a preliminary market screening score. It is not an investment feasibility assessment.

The interface is in Vietnamese and has three tabs:

- **Bản đồ** (`/`): a full-screen map with a search box for the 34 provinces and 3,321 communes and wards (accent-insensitive, so "kinh bac" finds Kinh Bắc), four layers (population, density, housing gap, investment score), a region selector, park and housing project overlays, a legend, and a floating panel that shows the country, the selected province or the selected commune. Province and commune panels include charts (population share, criteria radar).
- **Phân tích** (`/analytics`): a treemap of province population, a population and density scatter, a commune density box plot, supply against gap per park, and the top communes by gap. Every chart has a table view.
- **Chấm điểm** (`/scoring`): the three communes to look at first, weight presets and sliders, collapsed scenario assumptions, a ranking, and a commune detail with a criteria radar, a plain-language explanation and a sensitivity chart.

Old routes (`/map`, `/population`, `/explorer`, `/parks`, `/housing`, `/decision-support`, `/provinces/:code`) redirect to the matching tab. The province screening endpoints of Task 5 stay in the API, without a page.

The interface keeps text to a minimum: one attribution line in the map corner, estimates prefixed with "≈", and confidence levels kept in the database but not shown. Sources, levels and estimation methods are in `docs/data_sources.md`. The design tokens are in `frontend/src/index.css`, and the product context is in `PRODUCT.md`.

Screenshots (1440 × 900 desktop and 390 × 844 mobile) are in `docs/screenshots/`:

| Page | Desktop | Mobile |
|------|---------|--------|
| Map, national density | `map-desktop.png` | `map-mobile.png` |
| Map, Bắc Ninh scores with a commune selected | `map-province-desktop.png` | `map-province-mobile.png` |
| Map, Hải Phòng housing gap | `map-gap-desktop.png` | `map-gap-mobile.png` |
| Analysis | `analytics-desktop.png` | `analytics-mobile.png` |
| Scoring | `scoring-desktop.png` | `scoring-mobile.png` |
| Not found | `notfound-desktop.png` | `notfound-mobile.png` |

## Requirements

Versions used during development are in brackets.

- Docker Desktop, with Docker Compose [Docker 29]
- Python 3.11 [3.11.9]
- Node.js with npm [Node 24, npm 11]
- Git

Commands below use Windows paths, as in the development environment. On macOS or Linux, replace `.venv/Scripts/python` with `.venv/bin/python`, and `copy` with `cp`.

## Setup

Run each step from the repository root unless a step says otherwise.

1. Clone the repository and enter it:

   ```
   git clone https://github.com/vinhnguyen161006/Vietnam-Industrial-Worker-Housing-Intelligence.git
   cd Vietnam-Industrial-Worker-Housing-Intelligence
   ```

2. Start PostgreSQL 17 with PostGIS 3.5. It listens on host port **5433**, so it does not clash with a local PostgreSQL on 5432:

   ```
   docker compose up -d
   ```

3. Prepare the backend:

   ```
   cd backend
   python -m venv .venv
   .venv/Scripts/python -m pip install -r requirements.txt
   copy .env.example .env
   .venv/Scripts/python -m alembic upgrade head
   ```

4. Load the data. This downloads the pinned boundary dataset and the NSO Statistical Yearbook 2025 PDF, so it needs internet access. It then transforms, validates and imports them. See `data/README.md` and the next section first, because `import` needs files that are not in git:

   ```
   .venv/Scripts/python -m app.etl all
   .venv/Scripts/python -m app.etl worldpop
   .venv/Scripts/python -m app.etl geocode
   .venv/Scripts/python -m app.etl osmparks
   .venv/Scripts/python -m app.etl import
   ```

   `osmparks` downloads the OpenStreetMap Vietnam extract from Geofabrik (about 340 MB, once) and writes the industrial parks of every province to `data/raw/industrial_parks_osm.csv`. `import` then adds an estimated worker total (level D) for each province without a sourced one.

   `geocode` fills missing park and housing coordinates (and park areas) from OpenStreetMap through Nominatim, about one request per second. Responses are cached under `data/raw/nominatim/`, so a second run needs no network. Set `NOMINATIM_USER_AGENT` to identify your client if you run it often.

   For tests or a demo without the input CSV files, load the labelled synthetic set instead:

   ```
   .venv/Scripts/python -m app.etl mock
   .venv/Scripts/python -m app.etl import --mock
   ```

5. Start the API on port **8010**. Keep this terminal open. Swagger UI is at http://localhost:8010/docs:

   ```
   .venv/Scripts/python -m uvicorn app.main:app --reload --port 8010
   ```

6. In a second terminal, prepare and start the frontend on port **5173**:

   ```
   cd frontend
   npm install
   copy .env.example .env
   npm run dev
   ```

7. Open http://localhost:5173.

## Data files are not in git

Nothing under `data/` is committed. A fresh clone has only `data/README.md`. Before `import` works, copy these files from the project owner into `data/raw/` (same names):

| File | How to get it |
|---|---|
| `nso_population_2025_by_former_province.csv` | Hand transcription of the NSO Statistical Yearbook 2025 table. Not downloadable. Copy it from the project owner |
| `resolution_202_2025_province_area.csv` | Hand transcription of Resolution 202/2025/QH15. Copy it from the project owner. Only `tests/test_resolution_202.py` needs it |
| `industrial_parks.csv`, `housing_projects.csv`, `rental_prices.csv`, `province_workers.csv` | Hand-entered with source, access date and level, then completed by `geocode`. Optional: missing files are skipped with a warning. Columns are in `backend/app/etl/parks.py`, sources in `docs/data_sources.md` |
| `nominatim/` | Cache written by `geocode` |
| `commune_population/commune_population.csv` | Regenerated by `python -m app.etl worldpop` |
| `boundaries/`, `nso_statistical_yearbook_2025.pdf`, `worldpop/` | Regenerated by `download` and `worldpop` |

`python -m app.etl mock` creates a synthetic set under `data/mock/` so every screen runs without the optional files. It is labelled MOCK DATA everywhere it appears and is deleted by the next normal `import`.

## Tests

Backend, from `backend/` with the virtual environment active:

```
.venv/Scripts/python -m pytest
```

Tests that need no database run without the container. Tests that query the database skip their database checks when PostgreSQL is not reachable. A full run is meaningful only after steps 2 and 4.

End-to-end tests, from `frontend/`. They use Playwright, start the Vite dev server themselves, and need the API from step 5 running:

```
npx playwright install chromium
npm run test:e2e
```

The first command is needed once per machine.

Production build check, from `frontend/`:

```
npm run build
```

## Ports and environment

| Service | Address | Configured by |
|---|---|---|
| PostgreSQL / PostGIS | localhost:5433 | `docker-compose.yml`, `backend/.env` (`DATABASE_URL`) |
| FastAPI | http://localhost:8010, prefix `/api/v1` | `backend/.env` (`CORS_ORIGINS` must include the frontend origin) |
| Vite dev server | http://localhost:5173 | `frontend/.env` (`VITE_API_BASE_URL`, `VITE_WEMAP_ACCESS_TOKEN`) |

Configuration comes only from environment variables. Real `.env` files are git-ignored. Only `.env.example` is committed.

## Troubleshooting

- **`/api/v1/health` reports `degraded`.** The database container is not running or not reachable. Run `docker compose ps`, then `docker compose up -d`.
- **Port 5433 is already in use.** Stop the process that uses it, or change the left side of the port mapping in `docker-compose.yml` and the port in `DATABASE_URL`.
- **The map or tables show an error panel.** Check that the API is running on port 8010 and that `frontend/.env` points to it.
- **`app.etl` fails while downloading.** The boundary dataset and the NSO PDF are fetched from the internet. Re-run `download` when the network is available. `data/README.md` lists each step.
- **Browser errors in Playwright on first run.** Run `npx playwright install chromium` again.

## Limits of this MVP

- Parks: 22 in Bắc Ninh and 17 in Hải Phòng from OpenStreetMap (point and polygon area), 32 in Đồng Nai from the provincial park authority. Seven official Đồng Nai parks have no OpenStreetMap match and are skipped. Lists are incomplete for Bắc Ninh and Hải Phòng: only parks mapped in OpenStreetMap appear.
- Workers per park, occupancy where not published, rent bands converted to a 30 m² room, the Đồng Nai worker total and the out-of-province share of Hải Phòng and Đồng Nai are estimates. The interface marks them with "≈". The methods are in `docs/data_sources.md`.
- Only six worker housing projects are entered. Supply is therefore low and gaps are large.
- Enterprises, wages and detailed factory data are not in the database.
- The commune score uses level D assumptions (share who rent, distance threshold, persons per unit; the road factor is measured from WeMap routes, level C, unless the user overrides it) and a level C population (WorldPop). Starting weights are the team's choice. It is a screening score, not an investment feasibility assessment.
- Seven province areas differ from the statistical areas by more than 2%. All seven are coastal: the boundary polygons draw the sea, islands and reefs differently from the statistical natural area (Trường Sa reefs add 4,208 km² to Khánh Hòa). Analysis in `docs/data_sources.md`, section 6. Densities use the statistical area and are not affected.
- No authentication and no write endpoints in the API.

## Documentation

- `docs/architecture.md`: data flow, layers, conventions and extension points.
- `docs/api.md`: endpoints, parameters, errors and curl examples.
- `docs/database.md`: schema, constraints, and query rules.
- `docs/demo_script.md`: the demo walk-through.
- `docs/data_sources.md`: each dataset with source, year, unit, limitations and checksums.
- `data/README.md`: ETL steps and validation.
- `CLAUDE.md` and `worklog.md`: project rules and task history.
