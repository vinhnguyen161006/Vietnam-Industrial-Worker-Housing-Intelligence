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
| 8. Administrative foundation and communes | `feature/phase-8-communes` | Not started |
| 9. Industrial parks, housing and price data | `feature/phase-9-parks-housing-data` | Not started |
| 10. Access, demand and gap | `feature/phase-10-demand-gap` | Not started |
| 11. Commune scoring and sensitivity | `feature/phase-11-commune-scoring` | Not started |
| 12. Hardening, documentation and demo | `feature/phase-12-hardening-demo` | Not started |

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
- [x] Check geographical accuracy: province count is 34, geometries are valid, codes match statistics. `backend/tests/test_geography.py`. Seven province areas differ from statistical areas by more than 2%; this is pinned in the test and documented, cause not verified.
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

- [ ] Reconcile the 34 province areas with Resolution 202/2025/QH15 and explain or fix the seven provinces that differ by more than 2% (Task 6 open item). Record the result in `docs/data_sources.md`.
- [x] Check the boundary release before importing (13 December 2026, decision D1): the pinned commit has ward polygons for the three localities (99, 114, 95) and release v5.2.0 keeps 34 units with unchanged codes.
- [ ] Re-pin to the v5.2.0 tag, count the 3,321 wards at import, and apply the identity mapping with `administrative_version` `2026-09-20` (Bắc Ninh becomes a city, 27 provinces and 7 cities). Update `province_mapping_2025.csv`, the tests that expect 6 cities or `2025-07-01`, and the docs listed under D1.
- [ ] Alembic migration for `communes` and `administrative_history`. Add confidence level to `data_sources` or the data tables as designed in `docs/database.md`.
- [ ] Import commune boundaries and codes nationwide. Pin the release version and record checksums.
- [ ] Load population and area for the 308 communes of Bắc Ninh, Hải Phòng and Đồng Nai from the official proposal documents (level A or B). Fallback: sum a WorldPop raster over the boundaries, labelled level C with its reference year.
- [ ] Checks: exactly 99, 114 and 95 communes; valid geometries; commune population reconciles with the province total (flag above 5%).
- [ ] Endpoints `/communes?province=` and per-province commune GeoJSON.
- [ ] Commune layer on the map, loaded by province on zoom (MapLibre GL JS with pg_tileserv tiles, or simplified GeoJSON per province as fallback). Communes outside the three localities show "no data".
- [ ] Commune search, density choropleth, top-communes chart and a two-area comparison.
- [ ] Tests for constraints, geography and API contract, plus Playwright specs for the commune layer.
- [ ] Update `docs/database.md`, `docs/data_sources.md`, `docs/api.md`, `docs/architecture.md`.

Exit criteria: the three localities show 99, 114 and 95 communes with sourced population, province totals reconcile or are flagged, and the map loads communes by province without slowing the province view.

Task 9. Industrial parks, housing and price data

Branch: `feature/phase-9-parks-housing-data`

- [ ] List about 30 industrial parks (the 10 largest per locality): name, status, area, occupancy, location point, source, confidence level. Park polygons only if time allows (cut first).
- [ ] Record province-level worker totals as level B anchors, with source and date. Enterprises only where a source gives worker counts.
- [ ] Enter about 30 housing projects and the official rent bands by hand in CSV files with source, date and licence. No scraping of listing sites.
- [ ] Keep both values when sources disagree and record the reason.
- [ ] Alembic migration for `industrial_parks` (point required, polygon optional), `enterprises`, `housing_projects`, `rental_prices`, `etl_runs`, `data_quality`.
- [ ] ETL Bronze and Silver steps as sub-steps of `python -m app.etl`. Re-running must not create duplicates. Log each step in `etl_runs`.
- [ ] Quality checks written to `data_quality`: commune counts, valid geometry, each park inside exactly one province, park overlap, weights sum.
- [ ] Parks and housing projects as map layers with detail panels.
- [ ] Attribution for OpenStreetMap, WorldPop and the boundary dataset on the UI.
- [ ] Tests and docs for every new table and endpoint.

Exit criteria: every park and project row has a source, access date and confidence level, and the quality checks run from the CLI and are stored.

Task 10. Access, demand and gap

Branch: `feature/phase-10-demand-gap`

- [ ] `commune_access`: straight-line and estimated distance from each commune to each park (PostGIS `geography`, tortuosity factor `k` as a parameter).
- [ ] Workers per park by area times occupancy (`W_k`), documented as level C. Handle Đồng Nai, which has no verified total, as an explicit level D assumption.
- [ ] `housing_demand` per park and scenario: demand `D_k = W_k * m_p * r` and gap `G_k = max(0, D_k - S_k)`. Supply `S_k` in persons from project units and an assumed persons per unit, with shared projects split by the same distance weights.
- [ ] Allocate each park gap to communes (`U_i`). Report parks with no commune inside the threshold as unallocated.
- [ ] Verify that the sum of `U_i` never exceeds the total gap. Cross-check the Long Bình cluster for plausibility only.
- [ ] Endpoints `/parks` and `/demand?scenario=`. Industrial Parks and Housing screens: demand, supply, gap, rents, a scenario slider for `r`.
- [ ] Unit tests with hand-calculated values. Reference case from the plan: `W = 40,000`, `m = 0.64`, `r = 0.6`, `S = 5,000` gives `D = 15,360`, `G = 10,360`; two communes at 10 km and 20 km with `T = 30 km` get weights 2/3 and 1/3, so `U` is about 6,907 and 3,453.
- [ ] Update docs.

Exit criteria: scenario changes move demand and gap as the formulas say, allocated gap never exceeds total gap, and every assumption is labelled level D in the UI.

Task 11. Commune scoring and sensitivity

Branch: `feature/phase-11-commune-scoring`

- [ ] Compute the six criteria per commune: allocated gap, access, labour pool, reference rent, competing supply, data confidence (A 1.0, B 0.75, C 0.5, D 0.25 averaged over the inputs used).
- [ ] Scale with the 5th and 95th percentile bounds over the 308 communes, invert lower-is-better criteria, weighted sum with weights summing to 1. Keep the existing province `min_max` and its tests unchanged.
- [ ] Tables `investment_scores` and `score_details`. Endpoints `POST /score`, `/communes/{code}/breakdown`, `/sensitivity`, `/quality`.
- [ ] Scoring screen: top N ranking, weight sliders that call the API on release, contribution chart per criterion, data confidence next to every score, tornado chart for sensitivity, optional two-commune comparison.
- [ ] Sources and quality tab listing the checks, including the failed ones.
- [ ] Label the score as a preliminary screening score. List the level D assumptions next to it.
- [ ] Unit tests: scaling and clipping, weights sum to 100%, direction of lower-is-better criteria, sensitivity rescaling.
- [ ] Feature freeze at the end of this task.

Exit criteria: changing a weight changes the ranking, weights always sum to 100%, and every score can be explained criterion by criterion.

Task 12. Hardening, documentation and demo

Branch: `feature/phase-12-hardening-demo`

- [ ] Replace the crash-only button sweep with tests that check each button's effect (Task 6 open item).
- [ ] Re-run all tests on a clean clone following `README.md`.
- [ ] Update `README.md`, `docs/`, screenshots and `CLAUDE.md` commands for the new tables, endpoints and scripts.
- [ ] Write the report and slides. Prepare the demo script: national map, Bắc Ninh parks and workers, gap layer with scenario `r`, weight sliders and top 10, one commune breakdown with sensitivity, optional two-commune comparison, then the Sources and quality tab with failed checks.
- [ ] Rehearse the demo twice on a clean machine without editing code. Record a backup video.
- [ ] Optional, only if time remains: one-page PDF report, growth chart (needs two or more reference years), labour structure chart, a single Airflow DAG over the CLI steps, OSRM routing.

Exit criteria: the demo script runs end to end from a fresh clone and every limit of the data is stated in the UI or the report.

Decisions made (planning, 13 December 2026)

D1. Boundary release and administrative version [Task 8]. Checked against the dataset repository (`thanglequoc/vietnamese-provinces-database`, MIT licence):
- The commit already pinned in this repo (`8b78ba5`) contains ward polygons: `json/geojson/<province>/wards/<ward_code>_<name>.geojson`. Counts per folder: Bắc Ninh 99, Hải Phòng 114, Đồng Nai 95, which match the plan (308). Each file is one MultiPolygon feature with `code`, `name`, `fullName`, `codeName` and `areaKm2`. The release also ships `json/vn_provinces_wards_geojson.zip` (about 50 MB).
- Release v5.2.0 (published 21 September 2026) keeps 34 provinces/cities, 3,321 wards and every province and ward code and boundary. It changes attributes only: Bắc Ninh `unit_type` becomes city (province code `24`), and 12 Bắc Ninh wards change from commune to ward. So no code mapping is needed, but the province list is no longer 28 provinces and 6 cities; it becomes 27 and 7.
- The total of 3,321 was not counted file by file. Task 8 must count it at import.
- Decision: re-pin to the v5.2.0 tag in Task 8 and use one new `administrative_version`, `2026-09-20`, for provinces and communes together. The mapping from `2025-07-01` is an identity on codes and geometry, with `unit_type` of code `24` changed. Replace the old rows instead of keeping two versions side by side. Statistical year 2025 population stays as it is.
- Impact to handle in Task 8: `data/processed/province_mapping_2025.csv` (source of `unit_type`), `backend/tests/test_api_population.py` (expects 6 cities), `docs/data_sources.md` ("28 provinces and 6 cities"), `docs/api.md` examples with `administrative_version`, and any test or spec that pins `2025-07-01`.

D2. Đồng Nai and unverified province worker totals [Task 9 and 10]. Never store an unverified total as data. Park workers per province are a scenario input per locality. Bắc Ninh and Hải Phòng are prefilled from sourced figures (level B). Đồng Nai has no prefilled province total. Proposed default: the sourced Long Bình cluster figure (more than 250,000 workers in six parks) used as a lower bound, shown as level D with the label "cluster lower bound, not a province total", and only if the source is re-checked in Task 9. If it cannot be re-checked, Đồng Nai outputs that depend on worker counts are shown as "no verified data" and need a user-entered value. The out-of-province share `m_p` is verified for Bắc Ninh only. Other localities use the Bắc Ninh value as a level D default, labelled "borrowed from Bắc Ninh", adjustable by slider. Every Đồng Nai result carries an "assumption-dependent" badge, and the sensitivity view includes these two inputs.

D3. Equal values in scaling [Task 11]. The province `min_max` keeps returning 0 (its tests pin it). The commune model returns a neutral 50 for a criterion with no spread, and the breakdown marks that criterion "no spread". Document both in `docs/database.md`.

D4. Keys and tables [Task 8]. New tables reference `provinces.province_code` and a new `communes.commune_code`, not `provinces(code)`. `population_statistics` stays and keeps serving the province pages and scoring. Commune population goes in `communes`.

D5. Database driver and schemas [Task 8 and 9]. Keep psycopg 3 and GeoAlchemy2. Keep one `public` schema. Layers are expressed by process, not by schema: Bronze is the raw file under `data/raw` plus its `data_sources` row, Silver is the cleaned tables (`communes`, `industrial_parks`, `housing_projects`, `rental_prices`), Gold is the computed tables (`commune_access`, `housing_demand`, `investment_scores`, `score_details`). Extra schemas would force changes to Alembic filtering, GeoAlchemy2 models and the test fixtures for no gain at this size.

D6. Park workers per hectare [Task 10]. Parks without an occupancy rate use 1, labelled level D. The UI states that allocating by area times occupancy assumes equal worker density per hectare, which differs between industries.

Still open

1. [Task 8] Province population in Resolution 202/2025/QH15 and in the NSO 2025 yearbook (already in the database) have different reference years and methods. Use 202/2025/QH15 only as a reconciliation anchor and document the expected difference.
2. [Task 9] The Hải Phòng total includes economic zones as well as industrial parks, so the units to divide it over must include those zones.
3. [Task 11] The starting weights (30, 15, 20, 10, 15, 10) are a team choice with no source. Say so on the UI. Criterion 4 (rent) is nearly constant inside a province when only province rent bands exist.
4. [Planning] The plan assumes a team of five and about five weeks. This worklog does not assign owners. Assign them in the report if required.
5. [Planning] Figures in the planning document come from news articles and legal texts. Record each in `docs/data_sources.md` with URL and access date when it is used. None are copied into this worklog.

Out of scope and deferred

- Login and permissions, chatbot, machine learning, mobile app, project profit analysis.
- Scraping classified-ad or rental listing sites.
- A hexagon grid, drive-time analysis and a `candidate_sites` table (replaced by the 308 communes as the unit of analysis).
- Commune-level population, labour and worker data outside Bắc Ninh, Hải Phòng and Đồng Nai.
- Detailed enterprise and factory tables beyond what a source gives.
