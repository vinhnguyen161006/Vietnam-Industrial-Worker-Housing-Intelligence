# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

VIWHI (Vietnam Industrial Worker Housing Intelligence) is a GIS-based market intelligence and decision support platform for foreign investors screening worker housing locations in Vietnam. It is a university final-term project. Tasks 1 to 6 are done: the frontend and backend scaffolds, a health endpoint, the PostGIS schema (Alembic `0001_initial_schema`, `0002_unaccent_extension`), the imported 34-province boundaries and 2025 population data, the interactive map, the dashboard, population analytics, data explorer and province detail pages, the decision support page, backend contract and geography tests, Playwright end-to-end tests, and the API and architecture docs (`docs/api.md`, `docs/architecture.md`). Communes, industrial parks, enterprises, housing projects and extra scoring indicators are not built. Task 7 (interface redesign) is done: design tokens live in `frontend/src/index.css`, product context in `PRODUCT.md`, and the Map page is a workspace with a province panel. Task 8 is done: `communes` (3,321 communes and wards, boundaries only), `administrative_history`, `data_quality` and `/communes`, `/communes/{commune_code}`, `/geojson/communes`, `/quality` are built. Commune population covers all 3,321 communes and wards, from WorldPop R2025A; the two offshore special zones (Hoàng Sa, Trường Sa) have no residential cells and show no data. Tasks 9 to 12 are built on branch `feature/phase-9-parks-housing-data` (uncommitted until the user asks): `industrial_parks`, `housing_projects`, `rental_prices`, `province_workers`, `etl_runs`, the `/parks`, `/housing-projects`, `/rental-prices`, `/province-workers`, `/demand`, `/score`, `/sensitivity` endpoints, the Industrial Parks, Housing and Commune Scoring pages, a housing gap map layer, and `docs/demo_script.md`. Task 13 (same branch) replaced the eight pages with three Vietnamese tabs (Bản đồ, Phân tích, Chấm điểm, see "Interface" below) and loaded real inputs: 71 parks (Bắc Ninh 22 and Hải Phòng 17 from OpenStreetMap, Đồng Nai 32: 25 of the official table located through OpenStreetMap plus 7 OpenStreetMap parks; 7 official parks have no match and are skipped), 6 housing projects, 3 rent bands and 3 worker totals, all listed in `docs/data_sources.md`. The MOCK DATA set is kept for tests only. Gold tables (`commune_access`, `housing_demand`, `investment_scores`, `score_details`) were not built: demand and scores are computed per request. The report and slides are deferred. Google sign-in is built on branch `feature/google-login`: `POST /auth/google` verifies the Google ID token (`GOOGLE_CLIENT_ID`), upserts `users` (migration `0006_users`) and returns an own HS256 JWT (`JWT_SECRET`, 7 days) kept in the browser's localStorage and sent as a Bearer header; `GET /auth/me` reads it. Signed-out visitors see only the bare map on `/` (no layer panel, no info panel, no park, housing, demand or score requests) and `/analytics` and `/scoring` redirect to `/`; the API itself stays public. Playwright specs mint a valid token from `JWT_SECRET` (environment or `backend/.env`). Open items are in `worklog.md`. Verify what exists on disk before assuming a file or command is present. Progress is tracked in `worklog.md`.

Task 17 (branch `feature/dong-nai-market-research`, checkpoint commit `d7dda5f`): the final-term brief changed to one province, Đồng Nai (`focus_province` 75), with six layers on a WeMap map: province boundary, 95 communes and wards, streets and alleys (`roads`, PostGIS vector tiles at `/tiles/roads/{z}/{x}/{y}.pbf`), points of interest (`pois`), commune population (WorldPop; official figures were not available), and companies (`companies`: official project lists plus OpenStreetMap). ETL steps `osmlayers` (needs the Geofabrik file) and `companylists`; `import` loads roads, points of interest and companies. See `docs/data_sources.md` section 9 and `worklog.md` Task 17.

Task 18 (same branch, uncommitted): everything unrelated to Đồng Nai was removed, code and data. The database holds only province 75 (1 province, 95 communes, 33 parks, 2 housing projects); `import` reads the national raw files, validates them, then keeps only `FOCUS_PROVINCE` (`keep_province`, `purge_other_provinces`, `purge_unused_sources`). Removed: the endpoints `/provinces*`, `/population*`, `/dashboard/overview`, `/decision-support/*`, `/demand/provinces`, `/score/provinces`, the `province` filter of `/demand` and `POST /score`, the MOCK DATA set (`mock` step, `--mock`, `data/mock/`), the worker estimates for other provinces (`worker_estimates.py`) and their tests, the national province screening score, the province select, province pages, and the old redirect routes (they show the not-found page). Kept and scoped to Đồng Nai: the Phân tích and Chấm điểm tabs (analysis unit: the 95 communes and wards), the demand and scoring model, `/communes`, `/parks`, `/quality`, auth. The out-of-province share without a sourced value is the default 0.72 (`DEFAULT_OUT_OF_PROVINCE_SHARE`, the Bắc Ninh share). The national boundary and population files stay in `data/raw/` only as inputs of `transform`.

Task 19 (supersedes the tabs, the sign-in gate and the scoring described above; branch `feature/market-intelligence`, created from checkpoint commit `049afa6`, uncommitted): the project became "Dong Nai Market Intelligence", a general geospatial market research platform (SRS v1.0 from the user). The worker-housing model was removed completely (demand, gap, scoring, sensitivity, road calibration, housing projects, rent bands, worker totals; migration `0011_drop_housing`). New: point of interest groups and industries (`poi_categories`, `industry_categories`, `backend/app/taxonomy.py`, `etl/industry.py`, migrations `0012` to `0014`), five road classes, statistics, analytics, search, spatial analysis (buffer, density, market gap), dataset catalog and quality, administrator import, edit, delete and verify (`ADMIN_EMAILS`), and a sidebar interface with nine public pages (see "Interface"). Only `/admin/data` needs sign-in, and only for emails in `ADMIN_EMAILS`. The admin import takes a raw request body (no `python-multipart`). The only new frontend dependency is `@fontsource-variable/inter`. Details are in `worklog.md` Task 19.

Task 20 (branch `feature/housing-extension`, created from the uncommitted Task 19 state, uncommitted): the user asked to restore the worker housing model and the old analyses as an extension, and to enlarge the point markers on the map. Restored from checkpoint `049afa6`: migration `0016_housing_extension` (tables `housing_projects`, `rental_prices`, `province_workers`, `road_calibration`, `commune_access`), models, `demand_model`, `demand_service`, `commune_scoring`, `scoring_service`, `route_service`, the endpoints `/demand`, `/score`, `/sensitivity`, `/housing-projects`, `/rental-prices`, `/province-workers`, `/geojson/housing`, `/communes/{code}/breakdown` and `/communes/{code}/nearest-park`, the ETL steps `housing` (also run by `import`) and `roadcal`, and two pages in a sidebar group "Mở rộng": `/extension/housing` and `/extension/scoring`. The map has a housing project layer (`?ext=housing`) and a housing gap fill (`?mode=gap`). The model is a screening tool and every demand figure is an estimate. Point markers on the map are larger (zoom-scaled radius, wider white outline, clusters split from zoom 13).

Task 21 (branch `feature/commune-population-cv2896`, uncommitted): commune population is now the 95 figures of the Ministry of Home Affairs letter 2896/BNV-CQĐP, file `data/raw/commune_population/commune_population_cv2896.csv`, merged over WorldPop by `merge_commune_population`. WorldPop stays in `communes.population_worldpop` (migration `0017`) as a reference; per unit it deviates 15.8% at the median. Commune population figures no longer carry "≈"; density and buffer population still do.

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

- Frontend: React, TypeScript, Vite, Tailwind CSS, WeMap GL JS (`wemap-gl-js`, a Mapbox GL JS fork), Apache ECharts, React Router, Axios, Playwright (e2e).
- Backend: Python, FastAPI, SQLAlchemy, Pydantic, GeoPandas, Pandas, Alembic.
- Database: PostgreSQL with PostGIS.
- Modular monolith only. No microservices, Kubernetes, Kafka, or AI features. Do not add dependencies without a clear need.
- The map uses WeMap GL JS with a WeMap vector basemap and the `VITE_WEMAP_ACCESS_TOKEN` key (user decision, replaces Leaflet and the Esri basemap). The pg_tileserv container (vector tiles) is allowed for the commune layer only if per-province GeoJSON proves too slow. Airflow is allowed only as a single optional DAG after the `python -m app.etl` pipeline works; the CLI stays the primary entry point.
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
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8010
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
.venv/Scripts/python -m app.etl geocode
.venv/Scripts/python -m app.etl osmparks
.venv/Scripts/python -m app.etl osmlayers
.venv/Scripts/python -m app.etl companylists
.venv/Scripts/python -m app.etl housing
.venv/Scripts/python -m app.etl roadcal
```

`all` runs download, transform and import (transform also builds the communes). `worldpop` downloads the WorldPop raster, checks its sha256 and writes the commune population CSV; it is not part of `all`. `geocode` (`backend/app/etl/geocode.py`, needs `transform` output) fills empty coordinates in `industrial_parks.csv` and empty park areas from Nominatim, writes the CSV files back, and caches responses in `data/raw/nominatim/`; a park match must be `landuse=industrial`, inside its province and carry the park name, otherwise it is skipped, never guessed. Overpass stays banned. `osmparks` (`backend/app/etl/osm_parks.py`) downloads the Geofabrik Vietnam extract to `data/raw/osm/` if missing, keeps polygons tagged `landuse=industrial` whose name starts with "Khu công nghiệp" or "KCN" (not "Cụm công nghiệp"), drops those under 10 ha or outside every province, merges same-name parts, skips any park already in `industrial_parks.csv` (same normalised name or CSV point inside the polygon) and writes `data/raw/industrial_parks_osm.csv`.  `import` reads both park files, then keeps only the focus province (`FOCUS_PROVINCE`, default 75: the national raw files are validated first, then filtered by `keep_province`), replaces the park rows, loads roads, points of interest and companies (rows edited or uploaded by an administrator are kept), and fills the two category tables. `import` also reads the hand-entered `data/raw/industrial_parks.csv` (a missing file is skipped with a warning). `osmlayers` (`backend/app/etl/osm_layers.py`) clips highways, points of interest and company features of the Geofabrik file to the Đồng Nai polygon and writes `data/processed/dong_nai_osm.gpkg`; `companylists` (`backend/app/etl/companies.py`) turns the official spreadsheets in `data/raw/dnieza/` into `data/raw/dong_nai_companies.csv`. There is no mock step any more. A fresh clone has no `data/` files: see the README section "Data files are not in git".

Tests: `pytest tests/test_etl_population.py`, `tests/test_etl_communes.py`, `tests/test_resolution_202.py`, `tests/test_etl_focus.py`, `tests/test_etl_osm_layers.py`, `tests/test_etl_companies.py`, `tests/test_etl_parks.py`, `tests/test_etl_geocode.py`, `tests/test_etl_industry.py`, `tests/test_etl_osm_parks.py`, `tests/test_etl_validation.py`, `tests/test_market_gap.py`, `tests/test_etl_housing.py`, `tests/test_demand_model.py`, `tests/test_commune_scoring.py` and `tests/test_etl_road_calibration.py` run without a database or network. `tests/test_db_schema.py`, `tests/test_geography.py`, `tests/test_api_contract.py`, `tests/test_communes_geography.py`, `tests/test_api_communes.py`, `tests/test_api_parks.py`, `tests/test_api_pois.py`, `tests/test_api_companies.py`, `tests/test_api_tiles.py`, `tests/test_api_analytics.py`, `tests/test_api_search.py`, `tests/test_api_spatial.py`, `tests/test_api_datasets.py`, `tests/test_api_admin.py`, `tests/test_api_housing.py`, `tests/test_api_demand.py`, `tests/test_api_scoring.py`, `tests/test_api_route.py` and `tests/test_auth.py` need the container running and the import done. They skip when the database is not reachable (the `database_engine` fixture in `tests/conftest.py`). Single test: `.venv/Scripts/python -m pytest tests/test_etl_population.py::test_aggregation_sums_population_and_area_and_derives_density`.

Frontend (run from `frontend/`, config from `frontend/.env` copied from `.env.example`):

```
npm install
npm run dev
npm run build
npm run test:e2e
npx playwright test e2e/admin.spec.ts
npx playwright test --project=mobile
```

E2E tests (Playwright, `frontend/playwright.config.ts`, specs in `frontend/e2e/`) start the Vite dev server on port 5173 themselves. They need the API on port 8010 running with the import done. Specs: `navigation`, `dashboard`, `map`, `population`, `poi`, `business`, `compare`, `spatial`, `datasources`, `admin`, `housing`, `buttons`, `states`, `layout`; they need the Đồng Nai import done (parks, roads, points of interest, companies). Admin specs mint a token for an email in `ADMIN_EMAILS` (set `ADMIN_EMAILS=e2e@example.com` in `backend/.env`); they only preview imports. Selectors use the Vietnamese labels. Projects: `desktop` (1440x900, all specs except `layout.spec.ts`) and `mobile` (390x844, `layout.spec.ts` only). First run on a machine: `npx playwright install chromium`.

The API is served under `/api/v1` on port 8010, Swagger is at `/docs`, and the frontend dev server runs on port 5173. 

Database runs in Docker (PostGIS 3.5 on PostgreSQL 17) from the repo root, mapped to host port 5433 so it does not clash with the local PostgreSQL 18 service:

```
docker compose up -d
docker compose down
docker exec viwhi-db psql -U viwhi -d viwhi
```

`/api/v1/health` reports `degraded` when the container is not running.

## Architecture

Data flow: raw datasets in `data/raw` go through Pandas/GeoPandas cleaning and validation into `data/processed` and `data/geojson`, then are imported into PostgreSQL/PostGIS. The FastAPI backend serves the data through REST. The React frontend reads only from the API. Dashboard charts must never use hardcoded values.

Core tables: `provinces` (geometry, `province_code`, `administrative_version`), `population_statistics` (per `province_code` and `statistical_year`, with `source_id`), `data_sources`, `communes`, `administrative_history`, `data_quality`, `industrial_parks`, `roads`, `pois`, `poi_categories`, `companies`, `industry_categories`, `users`, `etl_runs`, and for the Task 20 extension `housing_projects`, `rental_prices`, `province_workers`, `road_calibration`, `commune_access`. Document the chosen CRS. Only Đồng Nai rows are loaded.

Endpoints (documented with curl examples in `docs/api.md`): `/health`, `/data-sources`, `POST /auth/google`, `/auth/me`, `/search`, `/map/layers`, `/geojson/provinces`, `/geojson/communes`, `/geojson/parks`, `/geojson/pois`, `/geojson/companies`, `/communes`, `/communes/{commune_code}`, `/communes/{commune_code}/statistics`, `/quality`, `/parks`, `/parks/{park_code}`, `/pois`, `/pois/{id}`, `/companies`, `/companies/{id}`, `/roads/{id}`, `/tiles/roads/{z}/{x}/{y}.pbf`, `/analytics/overview|population|poi|business`, `POST /analytics/compare`, `POST /spatial/buffer|density|market-gap`, `/datasets`, `/datasets/{id}/quality`, `/datasets/{id}/history`, the extension endpoints `/demand`, `POST /score`, `POST /sensitivity`, `/housing-projects`, `/rental-prices`, `/province-workers`, `/geojson/housing`, `/communes/{commune_code}/breakdown`, `/communes/{commune_code}/nearest-park`, and for administrators `POST /datasets/import`, PATCH, DELETE and `POST …/verify` on points of interest and companies. Use Pydantic schemas, a consistent response shape, pagination, request validation, and CORS.

## Interface

The interface is in Vietnamese, with a collapsible navy sidebar (`#17324D`, Inter font) in `frontend/src/layouts/AppLayout.tsx`, a header with `GlobalSearch` (`/search`) and Google sign-in, and nine pages, all public except the last:

- **Tổng quan** (`/dashboard`): KPI cards that link to the analysis pages, a small map, top 10 communes by population or density, point of interest and industry structure, computed insights.
- **Bản đồ** (`/map`): WeMap map on `osm-bright` fitted to Đồng Nai. Layer panel (boundaries, roads in five classes, ten point of interest groups, population or density, companies by industry, parks; no point of interest group or industry is selected by default, and a chosen filter shows every matching point individually, without clusters, with large markers; stacked company points at one park are spread around it for display only), details panel (commune tabs, point of interest, company, road), multi-select, CSV export. State lives in URL params.
- **Dân số**, **Điểm quan tâm**, **Doanh nghiệp** (`/analytics/population|poi|business`): filters in the URL, a view switcher (`?view=`, `components/common/ViewSwitcher.tsx`) with views per module (population: overview, distribution, ranking, comparison; points of interest: overview, structure, map, coverage, list; companies: overview, industries, geography, concentration, list), charts in `ChartFrame` with "Xem bảng" (treemap, histogram, box plot, scatter, heat matrix in `charts/AnalyticsCharts.tsx`), per-commune matrix and directory. Spatial analysis, housing (supply and demand, parks, shortage, scenario) and scoring (ranking, breakdown, scenario) use the same switcher.
- **So sánh khu vực** (`/compare?communes=`): two to five communes in three views (side by side, multi-metric with small multiples, radar and difference chart, map), indicator table, computed insights, CSV.
- **Phân tích không gian** (`/spatial-analysis`): buffer (1, 3, 5, 10 km), density and market gap with weights.
- **Nguồn dữ liệu** (`/data-sources`): dataset cards, catalog, quality indicators with formulas, import history.
- **Quản lý dữ liệu** (`/admin/data`, `RequireAdmin`): import wizard with preview, record tables with edit, delete and verify.
- **Mở rộng** (sidebar group, public): **Nhà ở công nhân** (`/extension/housing`: demand, supply and gap per park and commune, housing projects, rent band, assumptions) and **Chấm điểm vị trí** (`/extension/scoring`: five criteria, weights, scenario sliders, sensitivity).

Any other path shows the not-found page. Every visible button must work. Include loading, empty, and error states.

UI rules, agreed with the user and overriding older wording elsewhere in this file:

- Every visible string is Vietnamese (labels in `utils/labels.ts`, numbers in `vi-VN`). Code, identifiers, API keys, docs and commits stay in English.
- The map carries exactly one attribution line (WeMap basemap, OpenStreetMap, MIT boundaries, WorldPop). Point of interest and company details and the Data Sources page show the source and its update date (Task 19, as the SRS asks). Licences are in `docs/data_sources.md`.
- Estimated figures (buffer population, OpenStreetMap areas) are prefixed with "≈". Fields without a source (tax code, address) show "—", never a guess.
- The market gap score is a screening score, not a revenue forecast; say so next to it.

## Scope and models (Tasks 8 to 19)

Since Task 19 the product is a market research platform for Đồng Nai, not a worker housing screening tool. Task detail and open decisions are in `worklog.md`.

- Coverage: Đồng Nai only: 95 communes and wards of the 2025 structure, commune population (letter 2896/BNV-CQĐP) and density, 33 parks, 57,722 points of interest (4,040 OpenStreetMap and park points, 53,682 WeMap venues), 2,810 companies (2,459 from the official lists and OpenStreetMap, 351 from the directory), 163,865 road segments.
- Analysis unit: the commune or ward.
- Pipeline layers: Bronze is raw files under `data/raw` plus a `data_sources` row. Silver is cleaned tables (EPSG:4326, valid geometries, 2025 commune codes). Statistics and analytics are computed per request. The steps are sub-steps of `python -m app.etl`.
- Spatial analysis: buffer uses PostGIS `geography` (metres); its population is area-weighted. The market gap score scales population density, road access and competition to 0 to 100 with min-max and applies weights that sum to 1 (defaults 0.4, 0.3, 0.3, the team's choice).
- Administrator data: only emails in `ADMIN_EMAILS`. Imports validate every row (columns, coordinates inside Đồng Nai, codes, duplicates), commit in one transaction only with zero errors, and are logged in `etl_runs`. Edited and uploaded rows survive a later `import`.
- Keep one `public` schema and psycopg 3.
- Map: communes are WeMap GL fill and line layers from simplified GeoJSON (`/geojson/communes?province=75`). WeMap zoom levels are one below the old Leaflet ones. Roads are PostGIS vector tiles from FastAPI; no pg_tileserv. Map layers expose feature counts as `data-<layer>-features` attributes on the `data-testid="map"` container for Playwright, and the specs stub `apis.wemap.asia` with a blank style.
- Extension (Task 20): the worker-housing demand and scoring model of Tasks 9 to 18, scoped to Đồng Nai. Chain: park workers to demand `D = W * m * r` and gap `max(0, D - S)`, gap allocated to communes with `g(t) = max(0, 1 - t * k / T)`, five criteria (allocated gap, access, labour pool, rent, competing supply) scaled with the 5th and 95th percentile, weighted score and a plus or minus 10 point sensitivity. `r`, `T` and persons per unit are assumptions; `k` is measured from WeMap routes. Details in `docs/api.md` and `docs/architecture.md`.
- Out of scope: chatbot, machine learning, mobile app, scraping classified-ad sites, project profit analysis.

## Data integrity rules

- Use the 2025 administrative structure: 34 provinces and centrally governed cities. Never mix old and new boundaries without an explicit, documented mapping. Store administrative codes and boundary version.
- Never invent or fabricate geographic data or official statistics. Prefer official Vietnamese government sources.
- Every dataset records source, URL, statistical year, administrative level and version, unit, update date when available, file format, fields, and known limitations in `docs/data_sources.md`.
- Never present estimated or uploaded data as official.
- Every record in the advanced scope stores source URL, access date, licence. The UI credits OpenStreetMap (ODbL), WorldPop (CC BY 4.0), the boundary dataset (MIT) and the WeMap basemap in the single map attribution line.
- Parks and communes shown must be real entities. Other missing figures may be estimated, with the method in `docs/data_sources.md` and a "≈" in the UI.
- Figures from news articles are at most. Use them to reconcile totals, not as model inputs. A total that cannot be verified (for example workers in Đồng Nai parks) stays empty or becomes a labelled assumption. Never fill it with a guess presented as data.
- Where two sources disagree, keep both values in `data_sources` with the reason, and take the legal document as the reference.
- Commune boundaries come from the same dataset repository as the province boundaries (MIT, pinned release). Before changing the pinned release, compare codes and unit types with the current data. A change of administrative state needs a new `administrative_version` and a documented mapping first. Task 8 keeps the pin `8b78ba5` and the 2025 structure (6 cities, `administrative_version` `2025-07-01`): the units JSON at tag v5.2.0 is byte-identical to the pinned file. The 2026 change (Bắc Ninh becomes a city: 27 provinces and 7 cities) needs its own `administrative_version`, a documented mapping and a re-check before the project moves to the 2026 structure.
- Commune population must reconcile with the province total. A deviation above the threshold (proposed 5%) is flagged in `data_quality` and shown in the UI, never corrected silently.
- Do not scrape classified-ad or rental listing sites. Rent data comes from official rent bands and published project prices, entered by hand with a date and source.
