# VIWHI: Vietnam Industrial Worker Housing Intelligence

A GIS-based market research tool for Đồng Nai province (2025 structure, 95 communes and wards). It draws six layers on a WeMap map: the province boundary, communes and wards, streets and alleys, points of interest, population by commune, and companies with coordinates. Around the industrial parks it also estimates worker housing demand and scores every commune and ward. Estimates are marked "≈".

The commune score is a preliminary market screening score. It is not an investment feasibility assessment.

The interface is in Vietnamese. After Google sign-in it has three tabs; a signed-out visitor sees only the bare map:

- **Bản đồ** (`/`): a full-screen WeMap map with a search box for the communes of Đồng Nai (accent-insensitive, so "bien hoa" finds Biên Hòa), layers for roads, points of interest by category, companies and parks, a population or density colouring of the communes, a floating panel with the market profile of the province or the selected commune, and a 3D toggle.
- **Phân tích** (`/analytics`): KPI cards, supply against gap per park, top communes by gap, points of interest by category, road length by class, density histogram, top communes table and score distributions. Every chart has a table view.
- **Chấm điểm** (`/scoring`): the three communes to look at first, weight presets and sliders, collapsed scenario assumptions, a ranking of the 95 communes, and a commune detail with a criteria radar, a plain-language explanation and a sensitivity chart.

Other paths show a not-found page. Before Task 18 the app covered all 34 provinces; that code, data and the province screening score were removed.

The interface keeps text to a minimum: one attribution line in the map corner, estimates prefixed with "≈", and confidence levels kept in the database but not shown. Sources, levels and estimation methods are in `docs/data_sources.md`. The design tokens are in `frontend/src/index.css`, and the product context is in `PRODUCT.md`.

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

4. Load the data. This downloads the pinned boundary dataset and the NSO Statistical Yearbook 2025 PDF, so it needs internet access. It then transforms and validates the national files and imports only Đồng Nai. See `data/README.md` and the next section first, because `import` needs files that are not in git:

   ```
   .venv/Scripts/python -m app.etl all
   .venv/Scripts/python -m app.etl worldpop
   .venv/Scripts/python -m app.etl geocode
   .venv/Scripts/python -m app.etl osmparks
   .venv/Scripts/python -m app.etl osmlayers
   .venv/Scripts/python -m app.etl companylists
   .venv/Scripts/python -m app.etl import
   ```

   `osmparks` downloads the OpenStreetMap Vietnam extract from Geofabrik (about 340 MB, once) and writes the industrial parks to `data/raw/industrial_parks_osm.csv`. `osmlayers` clips roads, points of interest and company features to Đồng Nai. `companylists` turns the two official project spreadsheets in `data/raw/dnieza/` into `data/raw/dong_nai_companies.csv`.

   `geocode` fills missing park and housing coordinates (and park areas) from OpenStreetMap through Nominatim, about one request per second. Responses are cached under `data/raw/nominatim/`, so a second run needs no network. Set `NOMINATIM_USER_AGENT` to identify your client if you run it often.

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
| `dong_nai_companies.csv`, `dnieza/` | Written by `companylists` from the two official spreadsheets saved in `dnieza/` |
| `osm/vietnam-latest.osm.pbf` | Downloaded from Geofabrik by `osmparks` or `osmlayers` |
| `industrial_parks.csv`, `housing_projects.csv`, `rental_prices.csv`, `province_workers.csv` | Hand-entered with source, access date and level, then completed by `geocode`. Optional: missing files are skipped with a warning. Columns are in `backend/app/etl/parks.py`, sources in `docs/data_sources.md` |
| `nominatim/` | Cache written by `geocode` |
| `commune_population/commune_population.csv` | Regenerated by `python -m app.etl worldpop` |
| `boundaries/`, `nso_statistical_yearbook_2025.pdf`, `worldpop/` | Regenerated by `download` and `worldpop` |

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

- Parks: 25 of the 32 official Đồng Nai parks are located through OpenStreetMap, plus the OpenStreetMap parks not in the table. Seven official parks have no match and are skipped.
- Workers per park, occupancy where not published, rent bands converted to a 30 m2 room, the Đồng Nai worker total and the out-of-province share are estimates. The interface marks them with "≈". The methods are in `docs/data_sources.md`.
- Only two worker housing projects are entered for Đồng Nai. Supply is therefore low and gaps are large.
- Commune population is a WorldPop estimate (level C). The official per-commune figures were not available.
- Roads, points of interest and OpenStreetMap companies are level C and incomplete in rural communes. Companies from the official lists are placed at their park point, not at the factory.
- The commune score uses level D assumptions (share who rent, distance threshold, persons per unit; the road factor is measured from WeMap routes, level C, unless the user overrides it) and a level C population. Starting weights are the team's choice. It is a screening score, not an investment feasibility assessment.
- The API is public and read-only apart from `POST /auth/google`. Only the interface asks for sign-in.

## Documentation

- `docs/architecture.md`: data flow, layers, conventions and extension points.
- `docs/api.md`: endpoints, parameters, errors and curl examples.
- `docs/database.md`: schema, constraints, and query rules.
- `docs/demo_script.md`: the demo walk-through.
- `docs/data_sources.md`: each dataset with source, year, unit, limitations and checksums.
- `data/README.md`: ETL steps and validation.
- `CLAUDE.md` and `worklog.md`: project rules and task history.
