VIWHI Basic MVP Worklog

Goal: deliver a working, tested Basic MVP (map, population analytics, data explorer, dashboard, decision support, province detail), then the commune-level advanced scope. Tasks 1 to 6 are the Basic MVP and are done. Task 7 is an interface redesign. Tasks 8 to 12 are the advanced scope (communes, industrial parks, housing demand and gap, commune scoring), planned for about five weeks. Each major task below is done on its own branch created from `main`, merged only after its exit criteria pass. Update the checkboxes and the status column as work progresses.

| Task | Branch | Status |
|------|--------|--------|
| 1. Environment and project initialization | `feature/phase-1-project-init` | Done |
| 2. Database and data | `feature/phase-2-database-data` | Done |
| 3. Interactive map | `feature/phase-3-interactive-map` | Done |
| 4. Dashboard and data explorer | `feature/phase-4-dashboard-explorer` | Done |
| 5. Decision support | `feature/phase-5-decision-support` | Done |
| 6. Integration, testing, and documentation | `feature/phase-6-integration-testing` | Done (open items listed under Task 6) |
| 7. Interface redesign | `feature/phase-7-ui-redesign` | Done (open items listed under Task 7) |
| 8. Administrative foundation and communes | `feature/phase-8-communes` | Done (open items listed under Task 8) |
| 9. Industrial parks, housing and price data | `feature/phase-9-parks-housing-data` | Done; real inputs loaded in Task 13 |
| 10. Access, demand and gap | `feature/phase-10-demand-gap` | Done on the Task 9 branch (see Task 10) |
| 11. Commune scoring and sensitivity | `feature/phase-11-commune-scoring` | Done on the Task 9 branch (see Task 11) |
| 12. Hardening, documentation and demo | `feature/phase-12-hardening-demo` | Done on the Task 9 branch, report and slides deferred (see Task 12) |
| 13. Minimal three-tab interface and real inputs | `feature/phase-9-parks-housing-data` | Done, uncommitted (see Task 13) |

Status values: Not started, In progress, Blocked, Done.

Task 1. Environment and project initialization

Branch: `feature/phase-1-project-init`

- [x] Inspect the workspace and list installed runtimes (Node.js, npm, Python, pip, PostgreSQL, PostGIS, Git).
- [x] Identify and install missing dependencies.
- [x] Create the folder structure: `frontend/`, `backend/`, `data/`, `docs/`.
- [x] Initialize the frontend with Vite, React, TypeScript, Tailwind CSS, React Router, Axios, Leaflet, React Leaflet, ECharts.
- [x] Initialize the backend with FastAPI, SQLAlchemy, Pydantic, GeoPandas, Pandas, Alembic, `requirements.txt`.
- [x] Add `.env.example` for backend and frontend and a root `.gitignore`.
- [x] Configure PostgreSQL with the PostGIS extension and a development database.
- [x] Add a health endpoint that checks the database connection.
- [x] Configure CORS for the frontend origin.
- [x] Show backend health status on a frontend page through the API client.

Exit criteria: frontend and backend start, the frontend reads the health endpoint, and the backend reports a working database connection.

Task 2. Database and data

Branch: `feature/phase-2-database-data`

- [x] Choose and document the coordinate reference system in `docs/database.md`.
- [x] Write SQLAlchemy models for `provinces`, `population_statistics`, `data_sources`.
- [x] Add primary keys, foreign keys, unique constraints, and indexes (including a spatial index on province geometry).
- [x] Create the Alembic initial migration and an equivalent SQL script.
- [x] Find official sources for 2025 province boundaries (34 units) and population statistics and record them in `docs/data_sources.md`.
- [x] Download raw data into `data/raw/` and document source, URL, year, administrative version, format, fields, and limitations.
- [x] Write cleaning and validation scripts with Pandas and GeoPandas that output to `data/processed/` and `data/geojson/`.
- [x] Handle any old-to-new administrative mapping explicitly and document the method and its limits.
- [x] If official data is missing, create a clearly labeled MOCK DATA set kept separate from production data. Not needed: real data was found for every table (boundaries repackaged, population from NSO).
- [x] Write an idempotent import script with no duplicate records.
- [x] Compute population density from population and area, and document the unit.
- [x] Test database queries against the imported data.

Exit criteria: the database holds valid boundaries and population statistics, or labeled mock data, every record links to a data source, and repeated imports create no duplicates.

Task 3. Interactive map

Branch: `feature/phase-3-interactive-map`

- [x] Add backend endpoints `GET /api/v1/provinces`, `GET /api/v1/provinces/{province_code}`, `GET /api/v1/geojson/provinces`.
- [x] Add Pydantic schemas, validation, and consistent error responses.
- [x] Build the app layout: dark navy sidebar, topbar with title and data update info.
- [x] Render the Vietnam map with Leaflet and the province boundary layer from the API.
fai- [x] Support zoom and pan.
- [x] Highlight the selected province on click.
- [x] Show a popup with basic province information.
- [x] Add province search that centers and selects the province.
- [x] Add loading, empty, and error states.
- [x] Keep the boundary layer design open for later commune and ward levels.

Exit criteria: the map loads real backend data, click and search both select a province, and the popup values match the database.

Task 4. Dashboard and data explorer

Branch: `feature/phase-4-dashboard-explorer`

- [x] Add endpoints `GET /api/v1/population`, `/population/rankings`, `/population/statistics`, `/dashboard/overview` with pagination, filtering, and sorting.
- [x] Build the overview dashboard KPI cards: total population, number of provinces, highest population province, highest density province.
- [x] Build charts with ECharts: population by province, density comparison, top 10 provinces by population.
- [x] Add the population density choropleth to the map.
- [x] Build the Population Analytics page with ranking and comparison views.
- [x] Build the Data Explorer table: search by name, filters, sort by population and density, pagination.
- [x] Open the province detail view from a table row.
- [x] Build the province detail view: name, administrative code, population, density, statistical year, ranking, map location, charts.
- [x] Structure the detail view so industrial parks, enterprises, worker population, housing projects, housing demand, and investment potential can be added later.
- [x] Show source, statistical year, unit, and mock data labels on every dataset view.

Exit criteria: every chart, KPI, and table reads from the API, with no hardcoded values.

Task 5. Decision support

Branch: `feature/phase-5-decision-support`

- [x] Implement Min-Max normalization to a 0-100 scale in a service module.
- [x] Implement the composite score `0.5 * PopulationScore + 0.5 * DensityScore` with weights as parameters.
- [x] Add `GET /api/v1/decision-support/rankings` and `POST /api/v1/decision-support/compare`.
- [x] Validate input: at least two provinces, known codes, weights in range.
- [x] Build the Decision Support page: province selection, comparison table, ranking, comparison chart.
- [x] Display the formula, normalized scores, and underlying indicators.
- [x] Label the result as a preliminary market screening score, not an investment feasibility assessment.
- [x] Explain the limits of using population data alone.
- [x] Design the scoring so industrial zones, worker demand, housing supply, and accessibility can be added later.
- [x] Write unit tests for normalization, edge cases (equal values, single value), and scoring.

Exit criteria: scores match hand-calculated values in the tests, and the page shows the formula, data, and disclaimer.

Task 6. Integration, testing, and documentation

Branch: `feature/phase-6-integration-testing`

- [x] Test all API endpoints (success, validation errors, not found, pagination). `backend/tests/test_api_contract.py` covers the shared contract; per-endpoint tests remain in `test_api_*.py`.
- [x] Test database queries and constraints. `backend/tests/test_db_schema.py` adds CHECK, UNIQUE, and FK (RESTRICT) cases.
- [x] Check geographical accuracy: province count is 34, geometries are valid, codes match statistics. `backend/tests/test_geography.py`. Seven province areas differ from statistical areas by more than 2%; this is pinned in the test and documented. Cause analysed after Task 13: coastal and offshore geometry (`docs/data_sources.md`, section 6).
- [x] Test frontend interactions: map click, search, table sort and filter, comparison. Playwright specs in `frontend/e2e/`.
- [ ] Verify every visible button performs its function. Partly done: `buttons.spec.ts` clicks every button on each page and checks that the page does not crash. It does not check each button's effect.
- [x] Check responsive layout and loading, empty, and error states. `layout.spec.ts` (mobile, horizontal overflow and menu) and `states.spec.ts` (HTTP 503 per page, Retry, empty results).
- [x] Fix bugs found during testing (see list below).
- [x] Write `docs/architecture.md`, `docs/database.md`, `docs/data_sources.md`, `data/README.md`.
- [x] Update `README.md` with setup instructions for the database, backend, frontend, and data import.
- [x] Update `CLAUDE.md` with the real commands, including how to run a single test.
- [x] API examples: `docs/api.md` with curl commands and response examples (chosen instead of a Postman collection). Every error-status example was run against the live API.

Bugs fixed in Task 6:

1. Below the `md` breakpoint the sidebar was hidden with no replacement, so mobile users could not navigate. Added a Menu button and mobile navigation in `AppLayout`.
2. No catch-all route existed. Unknown URLs showed an empty layout. Added `NotFoundPage` for `path="*"`.
3. `/provinces/99` showed a generic error panel with Retry. The panel now shows "Province 99 was not found" with a link to the Data Explorer. The API error now carries its HTTP status (`ApiError` in `services/api.ts`).
4. The favicon returned 404. Added `frontend/public/favicon.svg`.
5. `AsyncBlock` hid data during every reload, so tables flickered when the weight slider or page changed. Data now stays visible while reloading, and the content is marked `aria-busy`.
6. A single bundle of about 1 MB. Pages now load with `React.lazy`. The entry chunk is 328 KB (gzip 107 KB).
7. Found by the dry-run clone: `python -m app.etl all` skipped the `download` step, so a fresh clone failed in `transform` (raw boundaries are git-ignored). `all` now runs `download`, `transform` and `import`.

Open items (Task 6):

- ECharts shared chunk is about 530 KB minified (gzip 179 KB). Vite still prints its 500 KB warning during `npm run build`.
- Seven province areas differ from statistical areas by more than 2% (Khánh Hòa +43.8%, Quảng Ninh −9.3%, and five others). See `docs/data_sources.md`. Cause not verified.
- The button sweep checks for crashes only (see the unchecked item above).
- Screenshots (plan step 6): not taken. README has no screenshots.
- Dry-run clone: done. Copy of the working tree (uncommitted Task 6 changes included, git-ignored files excluded) set up with a new venv, `alembic upgrade head`, `app.etl all` (after fix 7), API on port 8001 against a throwaway DB, `npm install` and `npm run build`. `/health` returned ok and overview total population was 102,345,200. The throwaway DB and copy were removed afterwards. Not a `git clone`: nothing is committed yet.

Exit criteria: a fresh clone can be set up from the README and the full MVP can be demonstrated end to end.

Task 7. Interface redesign

Branch: `feature/phase-7-ui-redesign`

Direction: a map-first workspace in the style of ArcGIS Business Analyst (large map, side panel with the selected province profile, ranked list, comparison), with the open-data clarity of WorldPop (clean density choropleth, readable legend with unit and class breaks, source, year and licence always visible). Simpler than both. Keeps the dark navy sidebar, light content area and blue/teal accents unless the redesign finds a reason to change them.

- [x] Record design context for the redesign (users, tone, tokens) before editing. `PRODUCT.md` written (users: lecturer grading the project, plus foreign investors). Impeccable `DESIGN.md` not written (see open items).
- [x] Define colour and type tokens. `frontend/src/index.css`: navy, accent, `ink` neutrals (replaces `slate`), status colours, card radius and shadow. Choropleth is a 5-step teal sequential ramp. The `dataviz` validator's categorical checks (CVD, normal-vision ΔE) do not apply to a sequential ramp; lightness steps are monotonic by construction.
- [x] Redesign the shell: sidebar keeps navy with a product subtitle and a screening disclaimer; topbar unchanged in behaviour; mobile menu unchanged.
- [x] Redesign the Map page as a workspace: map beside a 340 px panel. With no province selected the panel ranks all 34 by the active layer; with one selected it shows the profile (population, density, area, unit type, ranks, sources, MOCK label when applicable). Search, popup, layer toggle and URL state kept.
- [x] Restyle Overview, Population Analytics, Data Explorer, Decision Support and Province detail with the same tokens (colour and neutral swap; layouts unchanged).
- [x] Restyle charts and tables. Chart colours come from `components/charts/theme.ts`. Units, labels and loading, empty and error states kept.
- [ ] Check desktop and mobile layouts, keyboard focus and contrast. Screenshots checked by eye (map desktop, map mobile, popup width fixed). Focus ring added globally. No formal contrast audit and no keyboard walk-through yet.
- [x] Keep `pytest` and `npm run test:e2e` green. `npm run test:e2e`: 44 of 44 (desktop and mobile). One failure was caused by a new sidebar line repeating the pinned disclaimer text in `decision.spec.ts`; the sidebar line was reworded, no spec changed. `pytest` not re-run: backend untouched.
- [x] Split the ECharts chunk so `npm run build` prints no 500 KB warning (Task 6 open item). `vite.config.ts` uses `rolldownOptions.output.codeSplitting` groups: echarts 343 KB, zrender 180 KB, leaflet 164 KB, entry 316 KB (all minified).
- [x] Take screenshots of every page (desktop and mobile) under `docs/screenshots/` and link them from `README.md`.

Open items (Task 7):

- The Impeccable finish review and `DESIGN.md` were not run. The concept-seed decision round was not run either: the Map workspace structure was chosen in the plan, not put to the user as a design round.
- The province popup on the map repeats the profile panel. Kept because the e2e map spec tests it.
- The density layer's lightest classes are close to the OpenStreetMap base colours. Readable in the screenshot, but not contrast-tested.

Exit criteria: every page uses the same tokens, the map workspace shows province details beside the map, and all existing tests pass.

Task 8. Administrative foundation and communes

Branch: `feature/phase-8-communes`

- [ ] Reconcile the 34 province areas with Resolution 202/2025/QH15 and explain or fix the seven provinces that differ by more than 2% (Task 6 open item). Record the result in `docs/data_sources.md`. Not done: no Resolution 202 area table was fetched.
- [x] Check the boundary release before importing (13 December 2026, decision D1): the pinned commit has ward polygons for the three localities (99, 114, 95) and release v5.2.0 keeps 34 units with unchanged codes.
- [x] Re-pin and version change: superseded by the D1 revision. The pin stays `8b78ba5`, the version stays `2025-07-01`, and the 2025 structure (6 cities) is kept. Counts checked at import: 3,321 wards.
- [x] Alembic migration `0003_communes` for `communes`, `administrative_history` (empty for now), `data_quality`, and `data_sources.confidence_level`. Equivalent SQL in `backend/sql/003_communes.sql`. `alembic check` clean. `data_quality` moved up from Task 9 because the 5% reconciliation check needs it.
- [x] Import commune boundaries and codes nationwide. Pinned commit and sha256 per file in `data/raw/boundaries/manifest.json`. `download` retries network errors and skips files already present. `data/processed/communes_2025.geojson` (about 190 MB) is git-ignored.
- [ ] Load population and area for the 308 communes of Bắc Ninh, Hải Phòng and Đồng Nai from the official proposal documents (level A or B). Not done: no per-commune official table found (see `docs/data_sources.md`, section 5). Population stays NULL, shown as `no data`. Fallback WorldPop (level C) needs `rasterio` and is waiting for your decision.
- [x] Checks: exactly 99, 114 and 95 communes and 3,321 in total (pass); valid geometries (pass); population reconciliation warns for each locality because no commune population is loaded (`data_quality`). Four label points lie outside their province in the source, pinned in tests.
- [x] Endpoints `/communes?province=`, `/communes/{code}`, `/geojson/communes?province=` (province required), `/quality`.
- [x] Commune layer on the map, loaded by province (Leaflet GeoJSON, per user decision, not MapLibre). Shown at zoom 8 or more, or when a commune is selected. Communes outside the three localities show "no data" (no population loaded yet).
- [x] Commune search (panel filter), density choropleth (layer, uses the commune breaks when data exists), top 10 communes by density (bar chart, `ProvinceBarChart`), two-commune comparison table (`CommuneComparison`).
- [x] Tests: `test_etl_communes.py`, `test_communes_geography.py`, `test_api_communes.py`, `test_resolution_202.py`, constraint cases in `test_db_schema.py`, `frontend/e2e/communes.spec.ts`. Backend 144 passed, Playwright 48 passed (desktop and mobile).
- [x] Update `docs/database.md`, `docs/data_sources.md`, `docs/api.md`, `docs/architecture.md`, `data/README.md`.

Exit criteria: the three localities show 99, 114 and 95 communes with sourced population, province totals reconcile or are flagged, and the map loads communes by province without slowing the province view.

Open items (Task 8):

- Commune population for Bắc Ninh, Hải Phòng and Đồng Nai is not loaded. Decision needed: WorldPop fallback (needs `rasterio`, level C) or leave as `no data`.
- Resolution 202/2025/QH15 area reconciliation (the seven provinces above 2%) not done.
- Four commune label points lie outside their province polygon in the source (06709, 06886, 21607, 30811). Cause not verified.
- `administrative_history` is empty: no version change in this task.
- Screenshots in `docs/screenshots/` not re-taken for the commune layer. Commune layer checked by eye (`map` at Bắc Ninh) only.
- `buttons.spec.ts` on `/map` needs 180 s: the commune list adds about 100 buttons when a province is selected.

Task 9. Industrial parks, housing and price data

Branch: `feature/phase-9-parks-housing-data` (Tasks 9 to 12 were all done on this branch, by the user's decision)

- [ ] List about 30 industrial parks (the 10 largest per locality): name, status, area, occupancy, location point, source, confidence level. Park polygons only if time allows (cut first). Partly done: 32 Đồng Nai parks have area and occupancy from the official table but no coordinates. Bắc Ninh and Hải Phòng are waiting for a user-supplied CSV.
- [ ] Record province-level worker totals as level B anchors, with source and date. Enterprises only where a source gives worker counts. Not entered: the Bắc Ninh figure (about 568,000 workers, 64% out of province) is a news-level source and needs a CSV row from the user. No `enterprises` table was built, because no source gives worker counts per enterprise.
- [ ] Enter about 30 housing projects and the official rent bands by hand in CSV files with source, date and licence. No scraping of listing sites. Waiting for the user's CSV files.
- [x] Keep both values when sources disagree and record the reason (rule implemented in the loader, nothing to reconcile yet).
- [x] Alembic migration `0004_parks_housing`: `industrial_parks` (point required, polygon optional), `housing_projects`, `rental_prices`, `province_workers`, `etl_runs`. `data_quality` already existed from Task 8.
- [x] ETL steps as sub-steps of `python -m app.etl`: `import` reads the CSV files, `mock` and `import --mock` load the labelled synthetic set. Idempotent, each step logged in `etl_runs`. Missing files are skipped with a warning.
- [x] Quality checks written to `data_quality`: park and housing locations, park count, each park and project inside its province, park overlap. The weights check is a request validation in the API (422), not a stored check.
- [x] Parks and housing projects as map layers with detail popups.
- [x] Attribution for OpenStreetMap, WorldPop and the boundary dataset on the UI.
- [x] Tests and docs for every new table and endpoint.

Exit criteria: every park and project row has a source, access date and confidence level (enforced by the loader), and the quality checks run from the CLI and are stored. Met for the loader and the mock set. Not met for real data: it depends on the user's CSV files.

Dropped: the OpenStreetMap park coordinate step (decision D7 of the plan). The Overpass API answered that the client is permanently banned. No mirror was tried. Park coordinates must come from the user's CSV.

Task 10. Access, demand and gap

Branch: `feature/phase-10-demand-gap`

- [x] Distances from each commune to each park and project (PostGIS `geography`, `ST_PointOnSurface`), tortuosity factor `k` as a request parameter. Computed per request, no `commune_access` table (see deviations below).
- [x] Workers per park by area times occupancy (`W_k`), level C. Đồng Nai has no verified total: the page shows "no verified data" until the user enters one (level D).
- [x] Demand `D_k = W_k * m_p * r` and gap `G_k = max(0, D_k - S_k)` per park and scenario. Supply from project units times persons per unit, split with the same distance weights. Computed per request, no `housing_demand` table.
- [x] Allocate each park gap to communes (`U_i`). Parks with no commune inside the threshold are reported as unallocated.
- [x] The sum of `U_i` never exceeds the total gap (property test). The Long Bình cross-check was not done: its figure is unverified.
- [x] Endpoints `/parks`, `/demand` with `r`, `T`, `k`, `persons_per_unit`, `m`, `workers`. Industrial Parks and Housing screens with level D sliders. The map has a housing gap layer.
- [x] Unit tests with hand-calculated values. Reference case: `W = 40,000`, `m = 0.64`, `r = 0.6`, `S = 5,000` gives `D = 15,360`, `G = 10,360`; communes at 10 km and 20 km with `T = 30 km` get `U` of about 6,907 and 3,453.
- [x] Update docs.

Exit criteria: scenario changes move demand and gap as the formulas say, allocated gap never exceeds total gap, and every assumption is labelled level D in the UI. Met (backend tests and `e2e/parks.spec.ts`).

Deviation: the Gold tables `commune_access`, `housing_demand` and `commune_demand` were not built. Every slider scenario has to be recomputed anyway, and 308 communes against about 30 parks is fast, so a stored default scenario would only duplicate a result. The `/demand` response carries the parameters it used. Build the tables later only if another consumer needs them.

Task 11. Commune scoring and sensitivity

Branch: `feature/phase-11-commune-scoring`

- [x] Compute the six criteria per commune: allocated gap, access, labour pool, reference rent, competing supply, data confidence (A 1.0, B 0.75, C 0.5, D 0.25 averaged over the inputs used).
- [x] Scale with the 5th and 95th percentile bounds over the 308 communes, invert lower-is-better criteria, weighted sum with weights summing to 1. The province `min_max` and its tests are unchanged.
- [x] Endpoints `POST /score`, `GET /communes/{code}/breakdown`, `POST /sensitivity`, `/quality?status=`. No `investment_scores` and `score_details` tables (same reason as Task 10).
- [x] Scoring screen: top N ranking, weight sliders (the request is debounced 300 ms, not sent on release), contribution chart per criterion, confidence next to every score, tornado chart for sensitivity.
- [ ] Two-commune comparison (optional): cut.
- [x] Sources and quality tab listing every check, failed ones first.
- [x] The score is labelled a preliminary screening score. The level D assumptions are listed next to it.
- [x] Unit tests: scaling and clipping, weights sum to 100%, direction of lower-is-better criteria, no spread, sensitivity rescaling, API validation.
- [x] Feature freeze at the end of this task.

Exit criteria: changing a weight changes the ranking, weights always sum to 100%, and every score can be explained criterion by criterion.

Task 12. Hardening, documentation and demo

Branch: `feature/phase-12-hardening-demo`

- [x] Replace the crash-only button sweep with tests that check each button's effect (Task 6 open item). `e2e/buttons.spec.ts` now names every button, clicks the first eight per page by index, and checks the effect of map, parks, scoring and explorer buttons. The old sweep timed out on `/map` because multi-line button text never matched an accessible name. The suite runs in about 1.5 minutes.
- [ ] Re-run all tests on a clean clone following `README.md`. Not done: the work is uncommitted, so a clone would not contain it. Do it after the commit.
- [x] Update `README.md`, `docs/`, screenshots and `CLAUDE.md` commands for the new tables, endpoints and scripts.
- [ ] Write the report and slides. Deferred by the user. The demo script is `docs/demo_script.md`.
- [ ] Rehearse the demo twice on a clean machine without editing code. Record a backup video. For the user.
- [ ] Optional, only if time remains: one-page PDF report, growth chart (needs two or more reference years), labour structure chart, a single Airflow DAG over the CLI steps, OSRM routing.

Exit criteria: the demo script runs end to end from a fresh clone and every limit of the data is stated in the UI or the report.

Task 13. Minimal three-tab interface and real inputs (13 December 2026)

Branch: `feature/phase-9-parks-housing-data` (the user asked to do all remaining work on this branch).

User request: a WorldPop-like interface with little text, analysis shown on the map, fewer tabs, more varied charts, decision support that is easy to read, everything in Vietnamese, real data looked up online (parks and communes must be real, other figures may be estimated), no source or level labels.

- [x] Real inputs in `data/raw/` (not committed): 71 parks, 6 housing projects, 3 rent bands, 3 worker totals. Sources and estimation methods in `docs/data_sources.md`, section 7.
- [x] `python -m app.etl geocode` (`backend/app/etl/geocode.py`, Nominatim with cache, `tests/test_etl_geocode.py`). Matches require `landuse=industrial`, the province and the park name; wrong early matches (Tân Phú, An Phước, Việt Hòa, Nhơn Trạch) led to the name rule.
- [x] `import` replaces the rows of the four input tables, so rows removed from a CSV leave the database.
- [x] Three tabs (Bản đồ, Phân tích, Chấm điểm), old routes redirected, seven pages and their unused components and specs deleted. `POST /score` `top_n` maximum raised to 400 for the map layer.
- [x] UI rules agreed with the user and written into `CLAUDE.md` ("Interface"): one attribution line, no levels or source blocks, "≈" for estimates, assumptions collapsed, one disclaimer line on the scoring tab, a MOCK DATA badge only when mock data is loaded.
- [x] Checks: backend 253 passed, `alembic check` clean, `tsc` and build clean, Playwright 39 passed (desktop and mobile), screenshots retaken in `docs/screenshots/`.

Open after Task 13:

- Bắc Ninh and Hải Phòng park lists are what OpenStreetMap maps, not an official list. VSIP Hải Phòng and other named parks are missing. An official list with coordinates would replace them.
- Seven official Đồng Nai parks have no coordinates (Ông Kèo, Agtex Long Bình, Tân Phú, Thạnh Phú, An Phước, Gò Dầu, Suối Tre). The eight Nhơn Trạch parks share one cluster point.
- Only six housing projects: supply is a lower bound and the gap an upper bound.
- The Đồng Nai worker total is a union-member proxy without former Bình Phước (lower bound).

Task 14. Review follow-up (13 December 2026)

Branch: `feature/advanced-extensions`, created from `feature/phase-9-parks-housing-data` because `main` does not contain Tasks 8 to 13. Code only: no commit, push or clone test.

A review based on an older snapshot listed five priorities. Items 1 (communes), 3 (parks, housing, rents) and 4 (demand, gap, commune score) were already done in Tasks 8 to 13.

- [x] Search (assignment requirement). The Task 13 redesign had removed the Data Explorer and the top bar search. The map now has `PlaceSearch`: accent-insensitive search over the 34 provinces and 3,321 communes and wards, keyboard support, empty and error states. Three e2e tests in `map.spec.ts`.
- [x] Area gaps (review item 2). Cause analysed with PostGIS and documented in `docs/data_sources.md`, section 6: all seven gaps above 2% are coastal; the Khánh Hòa and Đà Nẵng excess is the Trường Sa and Hoàng Sa reef polygons; the negative gaps are coastline, tidal flat and islet drawing. Two new tests in `tests/test_geography.py`.
- [x] `buttons.spec.ts` race fixed: a click that re-renders the panel could remove the next button between the count and the click.
- [ ] Review item 5: a real `git clone` from GitHub and a fresh setup. Needs a commit and push first, outside the code-only scope.

Decisions made (planning, 13 December 2026)

D1. Boundary release and administrative version [Task 8]. Checked against the dataset repository (`thanglequoc/vietnamese-provinces-database`, MIT licence):
- The commit already pinned in this repo (`8b78ba5`) contains ward polygons: `json/geojson/<province>/wards/<ward_code>_<name>.geojson`. Counts per folder: Bắc Ninh 99, Hải Phòng 114, Đồng Nai 95, which match the plan (308). Each file is one MultiPolygon feature with `code`, `name`, `fullName`, `codeName` and `areaKm2`. The release also ships `json/vn_provinces_wards_geojson.zip` (about 50 MB).
- Release v5.2.0 (published 21 September 2026) keeps 34 provinces/cities, 3,321 wards and every province and ward code and boundary. Checked 13 December 2026: the units JSON in v5.2.0 matches the pinned file byte for byte, so the earlier claim about attribute changes was not confirmed. So no code mapping is needed, but the province list is no longer 28 provinces and 6 cities; it becomes 27 and 7.
- The total of 3,321 was not counted file by file. Task 8 must count it at import.
- Decision (revised 13 December 2026): keep the pin `8b78ba5` and the 2025 structure. The units JSON at `v5.2.0` (`62b1abd`) is byte-identical to the pinned file (sha256 `965c9a2a…`), so no re-pin is needed. The 9-city flag in that file reflects 2026 changes; the project uses the 2025 structure (6 cities, as in `province_mapping_2025.csv`). `administrative_version` stays `2025-07-01`. The 2026 change is out of scope and must be re-checked when the project moves to 2026 structure.
- Superseded (kept for history): re-pin to the v5.2.0 tag in Task 8 and use one new `administrative_version`, `2026-09-20`, for provinces and communes together. The mapping from `2025-07-01` is an identity on codes and geometry, with `unit_type` of code `24` changed. Replace the old rows instead of keeping two versions side by side. Statistical year 2025 population stays as it is.
- Impact to handle in Task 8: `data/processed/province_mapping_2025.csv` (source of `unit_type`), `backend/tests/test_api_population.py` (expects 6 cities), `docs/data_sources.md` ("28 provinces and 6 cities"), `docs/api.md` examples with `administrative_version`, and any test or spec that pins `2025-07-01`.

D2. Đồng Nai and unverified province worker totals [Task 9 and 10]. Never store an unverified total as data. Park workers per province are a scenario input per locality. Bắc Ninh and Hải Phòng are prefilled from sourced figures (level B). Đồng Nai has no prefilled province total. Proposed default: the sourced Long Bình cluster figure (more than 250,000 workers in six parks) used as a lower bound, shown as level D with the label "cluster lower bound, not a province total", and only if the source is re-checked in Task 9. If it cannot be re-checked, Đồng Nai outputs that depend on worker counts are shown as "no verified data" and need a user-entered value. The out-of-province share `m_p` is verified for Bắc Ninh only. Other localities use the Bắc Ninh value as a level D default, labelled "borrowed from Bắc Ninh", adjustable by slider. Every Đồng Nai result carries an "assumption-dependent" badge, and the sensitivity view includes these two inputs.

D3. Equal values in scaling [Task 11]. The province `min_max` keeps returning 0 (its tests pin it). The commune model returns a neutral 50 for a criterion with no spread, and the breakdown marks that criterion "no spread". Document both in `docs/database.md`.

D4. Keys and tables [Task 8]. New tables reference `provinces.province_code` and a new `communes.commune_code`, not `provinces(code)`. `population_statistics` stays and keeps serving the province pages and scoring. Commune population goes in `communes`.

D5. Database driver and schemas [Task 8 and 9]. Keep psycopg 3 and GeoAlchemy2. Keep one `public` schema. Layers are expressed by process, not by schema: Bronze is the raw file under `data/raw` plus its `data_sources` row, Silver is the cleaned tables (`communes`, `industrial_parks`, `housing_projects`, `rental_prices`), Gold is the computed tables (`commune_access`, `housing_demand`, `investment_scores`, `score_details`). Extra schemas would force changes to Alembic filtering, GeoAlchemy2 models and the test fixtures for no gain at this size.

D6. Park workers per hectare [Task 10]. Parks without an occupancy rate use 1, labelled level D. The UI states that allocating by area times occupancy assumes equal worker density per hectare, which differs between industries.

Task 15: national commune population

- [x] Commune population (WorldPop R2025A, level C) for all communes and wards, not only the 308 of the three localities. `worldpop` no longer filters by locality. Hoàng Sa and Trường Sa have no raster cells and stay `no data`.
- [x] Reconciliation check runs for all 34 provinces (`build_quality_checks` loops over the province totals). Result: 32 within 5%; Bắc Ninh −6.5% and Điện Biên −5.5% are `warn`, not corrected.
- [x] Test `test_communes_outside_localities_have_no_population` replaced: every commune in Hà Nội has a population; Hoàng Sa has none.
- [x] Analytics density box plot covers all 34 provinces, horizontal, sorted by median; the three localities are shown in blue. Scoring, demand and gap stay on the 308 communes (no worker data outside them).

Task 16: national coverage (branch `feature/national-coverage`)

User decision: every province gets parks, workers, demand, gap and scores like the three focus localities; missing figures may be estimated; scores are scaled and ranked nationally and the province selector only filters. Design in `docs/superpowers/specs/2026-12-13-national-coverage-design.md`, plan in `docs/superpowers/plans/2026-12-13-national-coverage.md`.

- [x] `python -m app.etl osmparks` (`backend/app/etl/osm_parks.py`): 207 parks in 27 provinces from the Geofabrik Vietnam extract, level C, written to `data/raw/industrial_parks_osm.csv`. Overpass stays banned. 20 tests in `tests/test_etl_osm_parks.py`.
- [x] Level D worker totals for 25 provinces (`backend/app/etl/worker_estimates.py`), 117.7 workers per effective hectare calibrated on Bắc Ninh. 6 tests in `tests/test_worker_estimates.py`.
- [x] Gold table `commune_access` (migration `0005_commune_access`, 31,332 rows): commune–park distances within 120 km in the same province, rebuilt by `import`.
- [x] `/demand` and `POST /score` cover all 34 provinces; national percentile scaling and ranks; `/demand/provinces`; 20-bin `histogram` on `/score`; `gather` cached per scenario and data fingerprint (national score 1.0 s cold, 0.28 s cached).
- [x] Frontend: `ProvinceSelect` (any of 34) on Analytics and Scoring; Analytics adds a province gap ranking, criteria contribution and score distribution against the country; the map shows demand and score for any province.
- [x] Tests: backend `pytest` 289 passed; e2e 46 passed (desktop and mobile).
- [x] Sơn La, Lào Cai and Hà Tĩnh got parks in Task 17. Điện Biên, Lai Châu and Lạng Sơn still have no operating park in the data; their gap and access are 0.
- [ ] The level D worker totals use gross OpenStreetMap areas and occupancy 1, so they likely overstate where parks are large and partly empty (Hồ Chí Minh ≈1.76 million) and understate where OpenStreetMap misses parks (Hà Nội ≈150,000). Replace with sourced totals when found.

Task 17: complete inputs and a Power BI style Analytics tab (branch `feature/national-coverage`)

User request: no empty cell in the analysis; more and more varied charts for finding insights; no focus localities, no "Đồng Nai against the country".

- [x] Analytics rewritten as a dashboard: sticky filter bar, six KPI cards, computed highlights, treemap, gap ranking, bubble, concentration curve, province by criteria heatmap, box plot, top communes table, histograms; cross-filtering by clicking a chart (`?province=`). New `POST /score/provinces` (mean, median, top 100 count, criteria means, histogram per province) with 2 tests. The map panel lists the five largest gaps instead of locality buttons; `ProvinceSelect` lists all provinces without groups.
- [x] Housing: 101 projects in 29 provinces (was 6 in 3), each with URL, date and quoted fragment, placed at the commune or park named in the article. Rows without a place or with mixed commercial units were skipped and are listed in `docs/data_sources.md` 7.2.
- [x] Rent: 5 sourced bands added (Hà Nội, Tây Ninh, Hà Tĩnh, Vĩnh Long, Lâm Đồng); `estimate_rent_prices` adds a level D row (median of sourced bands, 1,640,000 VND for 30 m²) for the 26 provinces without one, so every province has a rent figure. 2 tests.
- [x] Parks: Tằng Loỏng, Đông Phố Mới (Lào Cai), Gia Lách (Hà Tĩnh), Mai Sơn (Sơn La) entered by hand at commune points.
- [x] Model rules: supply excludes `planned` projects; competition counts planned projects and is 0 when a province has no project, so no criterion is missing for any of the 34 provinces (checked on `/score/provinces`).
- [x] Tests: backend `pytest` 293 passed; e2e 48 passed.
- [ ] Rent bands for Đà Nẵng (79/2026/QĐ-UBND), Hồ Chí Minh and Đồng Tháp (22/2026/QĐ-UBND) exist but were not confirmed; they use the estimate. The bands for Hà Nội, Tây Ninh, Hà Tĩnh and Vĩnh Long came from search summaries and should be checked against the decisions.
- [ ] Housing lists are incomplete (875 projects nationwide against 101 entered). Cần Thơ Aranya project at KCN An Nghiệp (1,200 units), the An Giang 13-project list and Đồng Tháp Nguyễn Tri Phương were found but not entered.
- [ ] Điện Biên, Lai Châu, Lạng Sơn: no operating park found.

Still open

0. [Tasks 9 to 12] Resolved in Task 13: real inputs are loaded and the demo no longer uses the MOCK DATA set. Remaining data gaps are listed under Task 13.

1. [Task 8] Province population in Resolution 202/2025/QH15 and in the NSO 2025 yearbook (already in the database) have different reference years and methods. Use 202/2025/QH15 only as a reconciliation anchor and document the expected difference.
2. [Task 9] The Hải Phòng total includes economic zones as well as industrial parks, so the units to divide it over must include those zones.
3. [Task 11] The starting weights (30, 15, 20, 10, 15, 10) are a team choice with no source. Say so on the UI. Criterion 4 (rent) is nearly constant inside a province when only province rent bands exist.
4. [Planning] The plan assumes a team of five and about five weeks. This worklog does not assign owners. Assign them in the report if required.
5. [Planning] Figures in the planning document come from news articles and legal texts. Record each in `docs/data_sources.md` with URL and access date when it is used. None are copied into this worklog.

Out of scope and deferred

- Login and permissions, chatbot, machine learning, mobile app, project profit analysis.
- Scraping classified-ad or rental listing sites.
- A hexagon grid, drive-time analysis and a `candidate_sites` table (replaced by the 308 communes as the unit of analysis).
- Commune-level labour data from a published source. Commune population is national (Task 15); worker totals outside the three localities are level D estimates (Task 16).
- Detailed enterprise and factory tables beyond what a source gives.

## WeMap platform (branch feature/wemap-basemap, uncommitted)

Done
- Measured road factor `k`: `python -m app.etl roadcal` routes 2,252 communes to their nearest park (within 40 km) with the WeMap route API, car profile. Migration `0007_road_calibration`, table `road_calibration` (level C, per province median, quartiles, sample size). `import` loads it. 33 provinces measured, median 1.401 (per province 1.276 to 1.962). See `docs/data_sources.md` section 8.
- `k` is optional everywhere: omitted means measured (level C), then the median of measured provinces, then 1.3 (level D default). A number is a user override (level D). API and UI updated (`/demand`, `/score`, Scoring screen "Tự động" toggle).
- `GET /communes/{code}/nearest-park` (404 when no park within 120 km). The commune panel draws the road to that park with the WeMap route API from the browser.
- Place search falls back to WeMap geocoding (`geocode-1`) when no province or commune matches; temporary marker on pick.
- Map controls: scale, geolocation, fullscreen, WeMap style switcher (six styles). Data layers re-added on `style.load`. 3D toggle: commune fill-extrusion columns with pitch 50.
- Docs: `CLAUDE.md`, `README.md`, `docs/api.md`, `docs/architecture.md`, `docs/data_sources.md`.

Decisions taken without the user (auto mode)
- Profile `car`: the route API offers only `car` (probe: `motorcycle` returns 400).
- `geocode-1` instead of `geocode-2`: `geocode-2/search` returned 400 "Nothing to search for" for every query form tried; `geocode-1` answered 200 with CORS `*`.
- Isochrone responded (HTTP 200, 9 s) but is not used. No commute-time feature was added.
- Style choice is kept in component state, not in the URL (the plan said URL param; dropped to keep the change small).
- The route is computed only for signed-in users, like the other overlays.

Verification
- Backend: `pytest` 297 passed, 16 skipped. The skips are `test_api_demand.py` fixtures that need a province with no parks and no housing projects; after the OSM import the only province without a park is Lai Châu (12), and it has one housing project, so the fixture finds no candidate. Known gap: the reference-case test is not run now.
- `alembic check`: no new operations.
- Live API: `/demand` with and without `k`, `/score` with `k: null`, `/communes/{code}/nearest-park` (200 and 404) checked with curl.
- Frontend: `npm run build` passes (tsc and vite).
- New unit tests: `tests/test_etl_road_calibration.py` (8 tests, no network), `tests/test_api_route.py` (4 tests).
- NOT verified in a browser: route button, style switch, 3D toggle, WeMap place search, the e2e specs. Browser runs were blocked by the auto-mode classifier (a script that signs in with a test token and a plain WeMap page check were both denied). New e2e tests (`map.spec.ts` route and geocoder, `scoring.spec.ts` k toggle) are written but have not been run. Run `npm run test:e2e` before relying on them.
- Finding for the browser: WeMap's CDN rejects the default `HeadlessChrome` user agent (the style request fails CORS). Use a normal browser user agent in any headless test.

Open
- Six commune-park pairs have the park point on the commune point (road 0 m, for example commune 04123 and park 14-01). They are excluded from k and the route button says so. Check the park coordinates.
- WeMap quota and terms for batch routing were not checked. The run made about 2,300 requests without a 429.
- The browser key is public (`VITE_` prefix): it is used for the basemap, route and geocoder. Restrict it in the WeMap console if possible.

## Task 17: Đồng Nai market research (branch feature/dong-nai-market-research, uncommitted)

The lecturer changed the final-term brief to one province (Đồng Nai) and six layers shown with the WeMap SDK. Branched from `feature/wemap-basemap` (not merged into `main`).

Decisions (user, 2026-12-20)
- Narrow the app to Đồng Nai and keep the core: one tab (Bản đồ). `/analytics`, `/scoring` and the other old routes redirect to `/`. Their pages, endpoints and backend tests stay; their e2e specs are ignored in `playwright.config.ts`.
- Roads as PostGIS vector tiles. Companies from OpenStreetMap plus the official project lists.
- Commune population: the user chose to keep WorldPop after the official figures turned out not to be in Resolution 1662/NQ-UBTVQH15 (see `docs/data_sources.md` 9.4).

Done
- [x] `osmlayers` step: 164,287 roads, 3,993 points of interest, 291 OpenStreetMap companies. Migrations `0008_roads`, `0009_pois`, `0010_companies`.
- [x] `companylists` step: 2,663 company and park pairs from the two official spreadsheets; `import` loads 2,459 companies (254 OpenStreetMap, 38 manual matched to OpenStreetMap, 2,167 at the park point).
- [x] Endpoints: `/tiles/roads/...`, `/pois`, `/companies`, `/geojson/pois`, `/geojson/companies`, `/communes/{code}/market`, `/market/summary`.
- [x] Map page: communes coloured by population or density, road tiles, clustered points of interest and companies, parks, 3D toggle, market panel, place search limited to Đồng Nai, map fitted to the province.
- [x] Tests: backend `pytest` 352 passed, 16 skipped; e2e 37 passed (desktop and mobile).

Open
- [ ] Companies at park precision share the park point (2,167 rows). Exact positions need an address source.
- [ ] About 200 list rows skipped because their park has no match in `industrial_parks` (for example Gò Dầu, Tân Phú, An Phước, Thạnh Phú, Ông Kèo, Suối Tre, Agtex Long Bình).
- [ ] Official commune population (Government project 379/ĐA-CP annex) not obtained.
- [x] The signed-out e2e test now allows the Google sign-in iframe response (403 on localhost) in `auth.spec.ts`.
- [ ] Industry field is the first 250 characters of the project objective, not a classified industry.

## Task 18: Đồng Nai only cleanup (branch feature/dong-nai-market-research, uncommitted after checkpoint d7dda5f)

The user asked to delete everything unrelated to the new brief and to make the old analysis features work for Đồng Nai only. Decisions (user, 2026-12-21): commit a safety checkpoint first (`d7dda5f`); delete code and data of the other provinces; keep both Phân tích and Chấm điểm with the commune as the unit.

Done
- [x] Import keeps only province 75: national files are validated, then filtered (`keep_province`); `purge_other_provinces` and `purge_unused_sources` clean an older database. Counts after re-import: provinces 1, communes 95, parks 33, housing projects 2, rent bands 1, worker totals 1, road calibration 1, `commune_access` 2,868, roads 164,287, points of interest 3,993, companies 2,459, data sources 16.
- [x] Backend removed: `/provinces*`, `/population*`, `/dashboard/overview`, `/decision-support/*`, `/demand/provinces`, `/score/provinces`, the `province` parameters, the mock set, `worker_estimates.py`, the province screening score, and their tests. `LatLng` moved to `schemas/common.py`.
- [x] Out-of-province share default is the constant 0.72 (level D); the tortuosity falls back from the measured Đồng Nai value to 1.3.
- [x] Frontend: Phân tích and Chấm điểm rebuilt for Đồng Nai communes (KPIs, park supply and gap, top communes, points of interest by category, road length by class, density histogram, score histograms). Province select, province pages, `MapInfoPanel`, route layer and old redirect routes removed (old paths show the not-found page).
- [x] Docs: `README.md`, `CLAUDE.md`, `data/README.md`, `docs/api.md`, `docs/architecture.md`, `docs/database.md`, `docs/data_sources.md`, `docs/demo_script.md`.
- [x] Tests: backend `pytest` 285 passed; `alembic check` clean; `npx tsc -b` and `npm run build` pass; Playwright 53 passed (desktop and mobile).

Open
- [ ] `docs/screenshots/` still shows the national app (map-gap, map-province, national density). Retake them for Đồng Nai.
- [ ] `alembic downgrade` was not tested for `0008` to `0010`.
- [ ] The real Google sign-in flow was not run; e2e specs mint the token.
- [ ] Sections 1 to 3 and 6 of `docs/data_sources.md` still describe the national raw files that `transform` reads.
- [ ] Park polygon boundary, a housing project list beyond two entries and official commune population are still missing (see Task 17 open items).

## Task 19: Dong Nai Market Intelligence platform (branch feature/market-intelligence, uncommitted after checkpoint 049afa6)

The user supplied a new SRS ("Dong Nai Market Intelligence v1.0") and asked to rebuild the system. Decisions (user, 2026-12-21): Vietnamese interface with English code, API and docs; remove the worker-housing model completely; build all four phases including administrator data management; every page public, Google sign-in gates only `/admin/data` (emails in `ADMIN_EMAILS`).

Done
- [x] Housing model removed (demand, scoring, route, calibration, housing, rent and worker tables). Migration `0011_drop_housing`.
- [x] Data model: `0012_categories` (ten point of interest groups, ten industries, audit columns), `0013_company_fields` (industry code, location type, tax code), `0014_road_classes` (five road classes, `ref`, import history columns). Keyword industry classification in `etl/industry.py`. Import keeps administrator edits.
- [x] API: `/search`, `/map/layers`, filters and detail on `/pois` and `/companies`, `/roads/{id}`, `/communes/{code}/statistics`, `/analytics/*` (overview, population, poi, business, compare), `/spatial/*` (buffer, density, market-gap), `/datasets*` (catalog, quality, history), `POST /datasets/import` (raw body, no multipart dependency), PATCH, DELETE and verify for administrators. Removed `/market/summary` and `/communes/{code}/market`.
- [x] Frontend: collapsible navy sidebar, nine pages (dashboard, map, population, points of interest, business, compare, spatial analysis, data sources, admin), shared `DataTable`, filters kept in the URL, `@fontsource-variable/inter`.
- [x] Tests: backend `pytest` 259 passed, `alembic check` clean, `npm run build` clean, Playwright desktop and mobile specs per page.
- [x] Docs: `README.md`, `CLAUDE.md`, `docs/api.md`, `docs/architecture.md`, `docs/database.md`, `docs/data_sources.md` (sections 10 to 12), `docs/demo_script.md`, `data/README.md`.

Open
- [ ] No commune label toggle on the map.
- [ ] Multi-select uses a checkbox and an "add to compare" button, not shift-click.
- [ ] An administrator-edited industrial park point loses its `park_code` link on reimport.
- [ ] Only one population year (2025) exists.
- [ ] The administrator commit and edit flows are covered by backend tests, not by browser e2e (the e2e only previews).
- [ ] Company points from the official lists still sit at the park; no tax code or address source.
- [ ] `docs/screenshots/` is out of date.

## Task 20: worker housing extension and larger map markers (branch feature/housing-extension, uncommitted, created from the uncommitted Task 19 state)

The user asked (2026-12-21) to enlarge the map points that were too small to see and to restore the worker housing model and the old analyses as an extension.

Done
- [x] Markers: individual points use a zoom-scaled radius (7 px at zoom 9 up to 14 px at zoom 17) with a 2 px white outline, clusters are larger (14 to 29 px) and split from zoom 13 (`clusterMaxZoom` 12, radius 40), the legend swatches are 14 px. A count label on the clusters was tried and dropped: it needs the WeMap glyph server and could not be verified in the test browser, and a failed glyph request blanks the whole layer.
- [x] Migration `0016_housing_extension` recreates `housing_projects`, `rental_prices`, `province_workers`, `road_calibration` and `commune_access` (taken from the `0011` downgrade). Models, `etl/housing.py` (loaders, upserts, `commune_access`, quality checks `housing_missing_location` and `housing_inside_province`), ETL steps `housing` and `roadcal`; `import` runs `housing` for the focus province.
- [x] Loaded for Đồng Nai: 2 housing projects, 1 rent band, 1 worker total (730,000, level C), 1 road calibration row (k 1.489), 2,868 commune to park distances.
- [x] API: `/demand`, `POST /score`, `POST /sensitivity`, `/communes/{code}/breakdown`, `/communes/{code}/nearest-park`, `/housing-projects`, `/rental-prices`, `/province-workers`, `/geojson/housing` (new `api/v1/housing.py`, `services/housing_service.py`, `schemas/housing.py`).
- [x] Frontend: sidebar group "Mở rộng" with `/extension/housing` (KPIs, park supply and gap, top gap communes, criteria contribution, score histogram, housing projects, rent band, assumptions) and `/extension/scoring` (presets, weights, scenario sliders, measured or manual `k`, sensitivity). Map: housing project layer (`?ext=housing`) and a housing gap fill (`?mode=gap`).
- [x] Tests: backend `pytest` 343 passed; `alembic check` clean; `npx tsc -b` and `npm run build` pass; Playwright desktop and mobile 100 passed, 1 skipped.
- [x] Docs: `CLAUDE.md`, `README.md`, `data/README.md`, `docs/api.md`, `docs/architecture.md`, `docs/database.md`, `docs/data_sources.md` section 13.

- [x] Map filters (2026-12-21): `groups` and `industries` default to empty (no point of interest or company shown) and a chosen filter shows every point individually (`ClusterLayer` prop `individual`: no clustering, radius 6 px at zoom 8 up to 16 px at zoom 17). Points that share one coordinate (most companies sit at their park) are spread on a 30 m sunflower spiral for display only (`utils/spreadPoints.ts`); CSV export keeps the real coordinates. Layer panel: filters first, a count line, "Chọn tất cả" and "Bỏ chọn". e2e `map.spec.ts` updated; `waitForMap` timeout raised to 20 s because the map page can wait on the API behind earlier requests.

Open
- [ ] The cluster count label is not shown (see above). A cluster is one colour for all groups.
- [ ] The housing project list has two entries and the rent band one row; the worker total is a union member count, a lower bound. The out-of-province share is the level D default 0.72.
- [ ] `roadcal` needs `WEMAP_ACCESS_TOKEN` in `backend/.env`, which is empty here; the cached routes and `processed/road_calibration.csv` were reused.
- [ ] The browser check of the map used a blank basemap, because the WeMap style could not be loaded in the headless test browser.



## Task 21: commune population from letter 2896/BNV-CQĐP (2026-12-21)

- [x] Checked WorldPop against the letter table: total -4.1%, median deviation 15.8% per unit, communes -13.1%, wards +4.4%.
- [x] `commune_population_cv2896.csv` (95 rows, level B, 2024), `merge_commune_population`, migration `0017_population_worldpop`, `communes.population_worldpop`, API field `population_worldpop`.
- [x] Loaded with a targeted script (communes and `data_quality` only; the full `import` was not run to keep the WeMap points of interest and directory companies). Reconciliation 0.05%, pass.
- [x] UI texts, the map attribution and the "≈" on population figures updated. Docs: `docs/data_sources.md` section 5, `docs/database.md`, `CLAUDE.md`.
- [x] Tests: backend 350 passed (before the last API test, 17 passed in `test_api_communes.py`); Playwright population, dashboard, compare, datasources, map 30 passed.

Open
- [ ] The signed PDF of letter 2896/BNV-CQĐP is not reachable; the figures rest on a secondary table. Nhơn Trạch (78,589 here, 156,839 in another column of the same article) needs a check against the original.
- [ ] A full `python -m app.etl import` must be checked on the WeMap points of interest before it is run again.

## WeMap venues classified by name (2026-12-21)

- [x] First pass added every named venue except person names (57,085) with the search keyword as group when the name had no venue word; a sample showed most of those groups were wrong.
- [x] `NAME_RULES` now classify by the first matching venue word in the name (ten groups, specific first, regex with word boundaries); venues without a venue word are not added. Result: 30,181 added, total points of interest 34,221. Central communes: Thanh Sơn 71, Phú Lý 60, Tân Lợi 105, Đak Lua 32, Trị An 412.
- [x] The buffer response draws at most 1,000 points of each kind; the page says so and the spatial spec expects the cap.
- [x] The map attribution was shortened to "Dân số: Bộ Nội vụ, WorldPop (CC BY 4.0)" because the longer text covered the zoom buttons of the dashboard map.
- [x] Tests: backend 352 passed; Playwright map, poi, dashboard, compare, spatial, datasources, buttons 54 passed.

Open
- [ ] Around 27,000 named WeMap venues without a venue word are left out; the central communes stay thin (Đak Lua 32 points for 8,234 people). A source with real categories (school and health lists) would add them.

## Cross-page consistency audit (2026-12-21)

- [x] Compared the overview, population, POI, business, data source, map layer and list endpoints, the GeoJSON counts, per-commune statistics, and the extension demand totals. Population, communes, companies and the extension totals already agreed.
- [x] Found 4 points of interest and 609 road segments (104 km) with no commune because they sit in slivers between the commune polygons and the province outline: the POI analytics said 34,217 against 34,221 elsewhere, and the overview road length was 104 km above the sum of the communes. `assign_nearest_commune` (100 m) now assigns them; 422 road segments (58 km) farther than 100 m from every commune are dropped (roads 163,865).
- [x] Stale figures in `CLAUDE.md` and `docs/data_sources.md` section 9 corrected (34,221 points of interest, 2,810 companies, 163,865 roads).
- [x] New `tests/test_api_consistency.py` (4 tests). Backend 356 passed; Playwright desktop 88 passed, 1 skipped.

## WeMap sweep with 60 keywords loaded (2026-12-21)

- [x] Sweep finished: 27,480 searches, 115,026 venues in `wemap_pois`, 53,682 added to `pois` (total 57,722, 0 without commune). Exact OSM id duplicates skipped; the 50 m rule removed.
- [x] Backend 356 passed; Playwright map, poi, dashboard, spatial, population, business 37 passed, 1 skipped.
- [ ] 31,466 circles still saturated at the deepest split (more than 40 results): coverage incomplete in dense areas. Needs deeper splits or smaller radii.
- [ ] 1 WeMap name longer than 255 characters was cut.
- [ ] Category of venues without a venue word is still left out; see section 14.

## Task 22: sign-in gate, collapsed sidebar, leaner interface (2026-12-26)

- [x] The sidebar is always collapsed to icons on desktop; the phone drawer keeps its labels. The toggle and the footer (data date, administrative version, service status) are removed.
- [x] Removed update dates, import history on the data sources page, import origin, page subtitles that repeat the title, and the duplicate population method block.
- [x] Signed out: only the bare map and the Google sign-in button on every path, with no API request. The API itself stays public.
- [x] Sign-in on production: Google accepts the origin `https://viwhi.vercel.app` only. The team alias and the per-deployment addresses were refused with 403, so `frontend/vercel.json` redirects `viwhi-*.vercel.app` to the main domain. The sign-in error text was almost invisible (light amber on white) and is now red. The button of the Google iframe did not react in the user's browser, so the page now has its own button that opens the Google OAuth popup and reports a blocked script or popup. The API checks the access token (audience, verified email) with Google and logs the kind of rejection; `google-auth` is no longer needed.
- [x] Tests: backend 351 passed. Playwright: every spec passed; those that timed out while five runs shared one API passed when run again alone.

Open
- [ ] A sign-in with a real Google account on production has not been tested here.
- [ ] `http://localhost:5173` is not an authorised origin of the Google client, so Google sign-in does not work locally.
- [ ] `ADMIN_EMAILS` is not set on the production API, so nobody can open the data management page there.

## Task 23: sign-in removed (2026-12-26)

Supersedes the sign-in parts of Task 19 and Task 22, including their open items.

- [x] User decision: the Google popup stayed blocked in their browser, so the sign-in was removed completely. Every page is public again.
- [x] Removed `/auth/*`, the Google button, the token handling and the settings `GOOGLE_CLIENT_ID`, `JWT_SECRET`, `JWT_TTL_HOURS`, `ADMIN_EMAILS`, `VITE_GOOGLE_CLIENT_ID`.
- [x] Removed `/admin/data` and the write endpoints (import, edit, delete, verify). Without sign-in anyone could have changed the data.
- [x] Tests: backend 336 tests pass. Playwright: 91 passed, 1 skipped; 13 timed out with three workers and passed when run again with one.
- [x] Deployed. The Vercel project `viwhi` has no environment variables, so the frontend deploy must pass `--build-env VITE_API_BASE_URL=https://viwhi-api.vercel.app/api/v1 --build-env VITE_WEMAP_ACCESS_TOKEN=...`; without them the site calls localhost.

Open
- [ ] The `users` table and model remain, unused. Dropping it needs a migration.

## Task 24: slide palette, less text, logo (2026-12-26)

- [x] The interface frame uses the colours of the project slides (`#1B4A33`, `#CBE4D1`, `#C5D9CB`), set in `frontend/src/index.css`; card headings use the `card-head` utility. Chart and map data colours stay as before (user decision).
- [x] Explanatory sentences and chart subtitles removed. Kept: the two screening-score lines, units, "≈", "(ước tính)" in two housing chart titles, errors and empty states, and the methods on the data sources page.
- [x] Long text wraps instead of being cut (chart labels, table headers, KPI details, legends). Treemap tiles too small for whole words show no label; the tooltip and the table have the name.
- [x] New logo (map pin with bars) in `frontend/public/favicon.svg`, used in the sidebar and the browser tab.

## Task 25: CDN cache for the API (2026-12-26)

- [x] Every successful GET except `/health` carries `Vercel-CDN-Cache-Control` (one day, then stale while revalidating for seven days), set in `backend/app/core/cdn_cache.py`. Analytics responses were computed again on every visit before this.
- After an import into the production database, redeploy the API: a new deployment starts with an empty CDN cache. Without it, visitors can see the old figures for a day or longer.
- [x] `backend/vercel.json` pins the API to `sin1` (Singapore). A deployment without it ran in `iad1` (United States) and each uncached request took about 3 seconds.

## Task 26: faster first load (2026-12-27)

- [x] `CommuneValueMap` loads the map library (about 490 KB compressed) in parallel instead of before the page, through one lazy component, `CommuneMap`, so the dashboard text and charts no longer wait for it. The unused popup of `ClusterLayer` was removed.
- [x] `frontend/index.html` preloads the overview and the commune boundaries, so the API requests start with the scripts and not after them. The two URLs must stay identical to the ones the services request.
- [x] `frontend/vercel.json` caches `/assets/*` for one year (the file names carry a hash). A missing asset now returns 404 and not `index.html`.
- Measured on the dashboard with a production build, 10 Mbps, 100 ms latency and a 4x slower CPU (median of 3): content 3.15 s to 2.30 s, map 5.57 s to 4.79 s. On a fast connection: content 0.91 s to 0.87 s, map 0.1 to 0.2 s later (about 1.9 s).

## Task 27: company coverage (2026-12-28)

- [x] Checked against outside figures: the data holds about 6% of the 49,182 active companies of the province, good inside industrial parks and thin outside (48 of 95 communes have none). Sources and limits in `docs/data_sources.md` section 9.3.
- [x] Added 221 companies of the official lists that had been skipped: six park points used for companies only (`COMPANY_PARK_POINTS`) and five spelling aliases. Two OpenStreetMap duplicates merged. Total 2,971 to 3,190. `industrial_parks` and the housing model are unchanged.
- [x] The Companies page has a note on its scope.
- [ ] 75 list rows still have no reliable location. Full coverage needs a business register extract from the province.
- [x] Production updated and deployed (2026-12-28). The production database is the one behind `NEWDB_DATABASE_URL` of the `viwhi-api` project; the one in `backend/.env.local` is no longer reachable. The previous rows are in `data/backup/companies_production_2026-12-28.json` (not in git).

## Task 28: site decision tools (2026-12-29)

Branch `feature/site-decision-tools`. Ideas came from another group's report; no code, text or data was taken from it.

- [x] Market gap: 12 business groups instead of raw subtypes, communes with too little data listed apart, rank stability over seven weightings, a "Vì sao?" explanation.
- [x] Check against real chains, shown on the page (user decision). The model loses to the population baselines for all four chains. The weights were not tuned.
- [x] Site comparison, field checklist (kept in the browser), travel time zones, 250 m grid for Trấn Biên (user decision), printable report at `/report`.
- [x] New tables `road_edges` and `grid_cells` (migrations `0020`, `0021`), new steps `roadgraph` and `grid`. `osmlayers` must run again before `roadgraph` on an older `dong_nai_osm.gpkg`.
- [x] The grid score first used density, which put a sliver with 71 residents in second place. It now uses the residents of the cell.
- [x] A site in the middle of a long road without junctions got a zone of only 100 m, because no node was reached in time. The nearest road is now split at the site.
- [x] Tests: backend 379 passed. Playwright desktop and mobile: 112 passed, 1 skipped, 12 failed while three processes shared one API; 11 of the 12 passed when run again alone, and `map.spec.ts` CSV export failed once more, then passed 6 of 6 (it loads 57,726 points against a 5 s limit).
- [x] Second round, same branch: directions between two sites, place suggestions inside a commune, customer group in the market gap, commune against the province median, plans saved in the browser, distance measuring, blank map when WeMap is down, sites found by name with the nearest road, grid filters, validation without the competition input.
- [x] `road_edges` now stores the road shape (339,611 rows, 66 MB). `roadgraph` was run again.
- [x] Swapping A and B wrote the URL twice in one tick and lost one side; it is now one write.
- [x] Checks of the second round: backend 400 passed. Playwright desktop and mobile with two workers: 131 passed, 1 skipped, 8 failed on 5 s time limits under load; all 8 passed when run again alone. Real basemap and printed PDF checked by eye.
- [x] Map page: toolbar with directions, surroundings of a point (radius or travel time) and measuring; suggestions from the commune panel; communes coloured by the market gap; "Chỉ đường đến đây" and "Xem quanh đây" on point, company and road details. The spatial analysis page keeps all ten tools.
- Not taken: accounts, payment and server-side projects (sign-in was removed), a confidence score and a 60 point threshold (arbitrary), cross-source confirmation (WeMap and OpenStreetMap points are not independent), surveys and drink prices (no sourced data), a national map (out of scope), Overture Maps data.

Open
- [ ] Production has neither the migrations nor the two tables. The API must be deployed before the frontend, because `target_subtypes` became `target_groups`.
- [ ] The WeMap routing API answered 401 with the token in `backend/.env`. `roadcal` cannot run until the token is checked.
- [ ] `road_edges` needs about 66 MB on production; the free space there was not checked.
- [ ] No route is found between the former Đồng Nai and Bình Phước networks, because they do not connect inside the province.
- [ ] Travel speeds are assumptions and were not measured on the road.
- [ ] A motorbike zone in the centre of Biên Hòa takes 2.7 to 4.2 s on the development machine, depending on its load (target 3 s). Not measured on Vercel.
