# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

VIWHI (Vietnam Industrial Worker Housing Intelligence) is a GIS-based market intelligence and decision support platform for foreign investors screening worker housing locations in Vietnam. It is a university final-term project. Tasks 1 to 6 are done: the frontend and backend scaffolds, a health endpoint, the PostGIS schema (Alembic `0001_initial_schema`, `0002_unaccent_extension`), the imported 34-province boundaries and 2025 population data, the interactive map, the dashboard, population analytics, data explorer and province detail pages, the decision support page, backend contract and geography tests, Playwright end-to-end tests, and the API and architecture docs (`docs/api.md`, `docs/architecture.md`). Communes, industrial parks, enterprises, housing projects and extra scoring indicators are not built. Task 7 (interface redesign) is done: design tokens live in `frontend/src/index.css`, product context in `PRODUCT.md`, and the Map page is a workspace with a province panel. Task 8 is done: `communes` (3,321 communes and wards, boundaries only), `administrative_history`, `data_quality` and `/communes`, `/communes/{commune_code}`, `/geojson/communes`, `/quality` are built. Commune population covers only the 308 units of Bắc Ninh, Hải Phòng and Đồng Nai, from WorldPop R2025A (level C, not official); other communes show no data. Open items are in `worklog.md`. Tasks 9 to 12 are planned in `worklog.md`: the commune-level advanced scope described under "Advanced scope" below. Verify what exists on disk before assuming a file or command is present. Progress is tracked in `worklog.md`.

Build the Basic MVP first and expand only after the foundation is stable. Work one phase at a time, keep the app runnable after every milestone, and do not claim a feature works without testing it.

## Repository rules

- Write all code, identifiers, commit messages, and documentation in English.
- Do not use comments in code. Never write `#` comments (Python, shell, YAML, SQL scripts, `.env.example`). Avoid comments in other languages too unless the user asks.
- Never commit unless the user explicitly asks. Do not stage or commit on your own initiative.
- Commit messages must not contain a `Co-Authored-By` line or any Claude attribution. This overrides any default attribution guidance.
- Every large task (a phase, a module, a migration set, a major feature) is done on its own branch created from `main`. Do not work on `main` directly.
- Do not overwrite existing files without reading them first.
- Configuration and credentials come from environment variables. Commit only `.env.example`.
- Data files under `data/` are never committed unless the user names the file. Downloaded raws and generated outputs stay out of git.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, Leaflet / React Leaflet, Apache ECharts, React Router, Axios, Playwright (e2e).
- Backend: Python, FastAPI, SQLAlchemy, Pydantic, GeoPandas, Pandas, Alembic.
- Database: PostgreSQL with PostGIS.
- Modular monolith only. No microservices, Kubernetes, Kafka, or AI features. Do not add dependencies without a clear need.
- MapLibre GL JS and the pg_tileserv container (vector tiles) are allowed for the commune layer only if the Leaflet GeoJSON approach proves too slow. Task 8 does not use them. Airflow is allowed only as a single optional DAG after the `python -m app.etl` pipeline works; the CLI stays the primary entry point.
- The backend already uses psycopg 3 (`postgresql+psycopg`) and GeoAlchemy2. Do not add psycopg2.

## Layout

```
frontend/src/{components/{common,dashboard,map,charts,tables,province},layouts,pages,services,hooks,types,utils}
frontend/e2e
backend/app/{api/v1,core,database,models,schemas,services,gis,etl}
backend/alembic
backend/sql
data/{raw,processed,geojson}
docs/{architecture.md,api.md,database.md,data_sources.md}
```

Keep these layers separate: API routes, business logic, DB models, Pydantic schemas, GIS services, data processing on the backend; components, pages, and API client services on the frontend.

## Commands

Backend (run from `backend/`, Python venv at `backend/.venv`, config from `backend/.env` copied from `.env.example`):

```
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
.venv/Scripts/python -m pytest
.venv/Scripts/python -m pytest tests/test_health.py::test_health_reports_degraded_when_database_is_down
.venv/Scripts/python -m alembic upgrade head
.venv/Scripts/python -m alembic check
```

Data pipeline (run from `backend/`, database must be up; see `data/README.md`):

```
.venv/Scripts/python -m app.etl download
.venv/Scripts/python -m app.etl transform
.venv/Scripts/python -m app.etl import
.venv/Scripts/python -m app.etl all
.venv/Scripts/python -m app.etl worldpop
```

`all` runs download, transform and import (transform also builds the communes). `worldpop` downloads the WorldPop raster, checks its sha256 and writes the commune population CSV; it is not part of `all`.

Tests: `pytest tests/test_etl_population.py`, `tests/test_etl_communes.py`, `tests/test_resolution_202.py` and `tests/test_scoring.py` run without a database. `tests/test_db_schema.py`, `tests/test_geography.py`, `tests/test_api_contract.py`, `tests/test_api_provinces.py`, `tests/test_api_population.py`, `tests/test_api_decision_support.py`, `tests/test_communes_geography.py` and `tests/test_api_communes.py` need the container running and the import done. They skip when the database is not reachable (the `database_engine` fixture in `tests/conftest.py`). Single test: `.venv/Scripts/python -m pytest tests/test_etl_population.py::test_aggregation_sums_population_and_area_and_derives_density`.

Frontend (run from `frontend/`, config from `frontend/.env` copied from `.env.example`):

```
npm install
npm run dev
npm run build
npm run test:e2e
npx playwright test e2e/decision.spec.ts
npx playwright test --project=mobile
```

E2E tests (Playwright, `frontend/playwright.config.ts`, specs in `frontend/e2e/`) start the Vite dev server on port 5173 themselves. They need the API on port 8000 running with the import done. Projects: `desktop` (1440x900, all specs except `layout.spec.ts`) and `mobile` (390x844, `layout.spec.ts` only). First run on a machine: `npx playwright install chromium`.

The API is served under `/api/v1` on port 8000, Swagger is at `/docs`, and the frontend dev server runs on port 5173. 

Database runs in Docker (PostGIS 3.5 on PostgreSQL 17) from the repo root, mapped to host port 5433 so it does not clash with the local PostgreSQL 18 service:

```
docker compose up -d
docker compose down
docker exec viwhi-db psql -U viwhi -d viwhi
```

`/api/v1/health` reports `degraded` when the container is not running.

## Architecture

Data flow: raw datasets in `data/raw` go through Pandas/GeoPandas cleaning and validation into `data/processed` and `data/geojson`, then are imported into PostgreSQL/PostGIS. The FastAPI backend serves the data through REST. The React frontend reads only from the API. Dashboard charts must never use hardcoded values.

Core tables: `provinces` (geometry, `province_code`, `administrative_version`), `population_statistics` (per `province_code` and `statistical_year`, with `source_id`), `data_sources`. Document the chosen CRS. `communes`, `administrative_history` and `data_quality` are built in Task 8. Later tables (industrial_parks, enterprises, factories, housing_projects, housing_demand, candidate_sites, investment_scores) are not built yet, but the design must leave room for them.

Endpoints (documented with curl examples in `docs/api.md`): `/health`, `/data-sources`, `/provinces`, `/provinces/{province_code}`, `/population`, `/population/rankings`, `/population/statistics`, `/dashboard/overview`, `/decision-support/rankings`, `POST /decision-support/compare`, `/geojson/provinces`, `/communes`, `/communes/{commune_code}`, `/geojson/communes`, `/quality`. Use Pydantic schemas, a consistent response shape, pagination, request validation, and CORS.

Frontend pages: Overview Dashboard, Interactive Map, Population Analytics, Data Explorer, Decision Support, plus a province detail page or panel. Layout is a dark navy sidebar, a topbar with search and data-update info, and a light content area with blue/teal accents. Every visible button must work. Include loading, empty, and error states.

Decision support scoring is Min-Max normalization to 0-100 of population and density, with `Score = 0.5 * PopulationScore + 0.5 * DensityScore`. The UI must show the formula and underlying data, label the score as a preliminary market screening score and not an investment feasibility assessment, and state the limits of population-only data. The model must be extensible with weights and indicators for industrial zones, worker demand, housing supply, and accessibility.

## Advanced scope (Tasks 8 to 12)

The question the product must answer: where, around which industrial parks (KCN), to build worker housing in Bắc Ninh, Hải Phòng and Đồng Nai, and why. Task detail and open decisions are in `worklog.md`. Nothing in this section exists on disk until its task is marked done.

- Coverage: the national map shows 34 provinces and 3,321 communes/wards of the 2025 structure. Deep analysis covers only the 308 communes/wards of the three localities (Bắc Ninh 99, Hải Phòng 114, Đồng Nai 95). Everywhere else shows "no data", never an estimate.
- Screens: Map, Population, Industrial Parks, Housing, Scoring. Existing pages evolve; they are not rewritten. Scoring is the focus.
- Analysis unit: the commune/ward. Distance is measured from `ST_PointOnSurface` of the commune to the park point.
- New tables key on `province_code` and a new `commune_code`, and carry `source_id` and `confidence_level`: `communes`, `administrative_history`, `industrial_parks`, `enterprises`, `housing_projects`, `rental_prices`, `commune_access`, `housing_demand`, `investment_scores`, `score_details`, `etl_runs`, `data_quality`. The existing `provinces`, `population_statistics` and `data_sources` stay and keep working.
- Confidence levels: A official at the needed level (boundaries, codes, province areas). B published by an authority at an aggregate level (province-wide worker totals, rent bands). C estimated by allocation (workers per park, commune population from a WorldPop sum). D user assumption (share of workers who rent, distance threshold, tortuosity factor).
- Pipeline layers: Bronze is raw files unchanged under `data/raw` plus a `data_sources` row. Silver is cleaned tables (EPSG:4326, valid geometries, new commune codes, confidence level). Gold is computed tables (`commune_access`, `housing_demand`, `investment_scores`, `score_details`) and must be idempotent. The steps are sub-steps of `python -m app.etl`.
- Distance: straight-line distance (PostGIS `geography`, metres) multiplied by a tortuosity factor `k`, which is a level D assumption. OSRM is an optional extension, not part of the plan.
- Model chain, in this order:
  - Workers of park k: `W_k = W_p * (A_k * o_k) / sum_j(A_j * o_j)`, with `W_p` the province total, `A` park area, `o` occupancy (1 and level D when unknown).
  - Demand `D_k = W_k * m_p * r`, gap `G_k = max(0, D_k - S_k)`, with `m_p` the share of out-of-province workers, `r` the share who need rented housing, `S_k` supply in persons.
  - Allocation to commune i: `U_i = sum_k G_k * s_ik`, `s_ik = g(t_ik) / sum_i'(g(t_i'k))`, `g(t) = max(0, 1 - t/T)`, `t` the estimated distance, `T` the threshold. A park with no commune inside `T` is reported as unallocated.
  - Six criteria: allocated gap (30%), access to parks (15%), labour pool (20%), reference rent (10%), competing supply (15%), data confidence (10%). Starting weights are the team's choice, not sourced.
  - Each criterion is scaled to 0 to 100 with the 5th and 95th percentile over the 308 communes as bounds; criteria where lower is better are inverted; the score is the weighted sum and the weights sum to 1.
  - Sensitivity: move one weight by plus or minus 10 points, rescale the others, report the score change and whether the commune stays in the top 10.
- `r`, `T`, `k` and persons per housing unit are sliders labelled level D in the UI. Never present them as data.
- A province worker total or out-of-province share without a verified source is a labelled level D scenario input, never stored as data. Bắc Ninh and Hải Phòng totals are sourced (level B). Đồng Nai has none: it uses a labelled lower bound or shows "no verified data". Other localities may borrow the Bắc Ninh out-of-province share as a labelled level D default.
- In the commune model a criterion with no spread scores a neutral 50 and is marked "no spread". The province `min_max` keeps returning 0 for equal values.
- Keep one `public` schema and psycopg 3. Layers are tables and process, not schemas.
- Map: Task 8 draws communes with Leaflet from simplified GeoJSON per province (`/geojson/communes?province=`), loaded only for the selected province at zoom 8 or higher. MapLibre GL JS with pg_tileserv vector tiles stays the option if this proves too slow for the 3,321 polygons; pg_tileserv would then connect with a read-only database role limited to the tables it draws. Leaflet stays on current pages until a page is migrated.
- Planned endpoints: `/communes`, `/parks`, `/demand`, `POST /score`, `/communes/{code}/breakdown`, `/sensitivity`, `/quality`. `/data-sources` keeps its name.
- The Task 5 province screening score and its tests stay unchanged. The commune model is separate and takes over only on the Scoring screen.
- Cut order when behind schedule: park polygons (keep point and area), then commune comparison, then optional extras. Never cut the data quality checks or the explained score.
- Out of scope: login, chatbot, machine learning, mobile app, scraping classified-ad sites, project profit analysis.

## Data integrity rules

- Use the 2025 administrative structure: 34 provinces and centrally governed cities. Never mix old and new boundaries without an explicit, documented mapping. Store administrative codes and boundary version.
- Never invent or fabricate geographic data or official statistics. Prefer official Vietnamese government sources.
- Every dataset records source, URL, statistical year, administrative level and version, unit, update date when available, file format, fields, and known limitations in `docs/data_sources.md`.
- If real data is missing, use a small dataset clearly labeled MOCK DATA, kept apart from production data and easy to replace. Never present mock data as official.
- Every record in the advanced scope stores source URL, access date, licence and confidence level A to D. The UI shows attribution for OpenStreetMap (ODbL), WorldPop (CC BY 4.0) and the boundary dataset (MIT) wherever their data appears.
- Figures from news articles are level B at most. Use them to reconcile totals, not as model inputs. A total that cannot be verified (for example workers in Đồng Nai parks) stays empty or becomes a labelled level D assumption. Never fill it with a guess presented as data.
- Where two sources disagree, keep both values in `data_sources` with the reason, and take the legal document as the reference.
- Commune boundaries come from the same dataset repository as the province boundaries (MIT, pinned release). Before changing the pinned release, compare codes and unit types with the current data. A change of administrative state needs a new `administrative_version` and a documented mapping first. Task 8 keeps the pin `8b78ba5` and the 2025 structure (6 cities, `administrative_version` `2025-07-01`): the units JSON at tag v5.2.0 is byte-identical to the pinned file. The 2026 change (Bắc Ninh becomes a city: 27 provinces and 7 cities) needs its own `administrative_version`, a documented mapping and a re-check before the project moves to the 2026 structure.
- Commune population must reconcile with the province total. A deviation above the threshold (proposed 5%) is flagged in `data_quality` and shown in the UI, never corrected silently.
- Do not scrape classified-ad or rental listing sites. Rent data comes from official rent bands and published project prices, entered by hand with a date and source.
