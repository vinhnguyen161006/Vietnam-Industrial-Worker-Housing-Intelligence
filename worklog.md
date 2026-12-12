VIWHI Basic MVP Worklog

Goal: deliver a working, tested Basic MVP (map, population analytics, data explorer, dashboard, decision support, province detail). Each major task below is done on its own branch created from `main`, merged only after its exit criteria pass. Update the checkboxes and the status column as work progresses.

| Task | Branch | Status |
|------|--------|--------|
| 1. Environment and project initialization | `feature/phase-1-project-init` | Done |
| 2. Database and data | `feature/phase-2-database-data` | Done |
| 3. Interactive map | `feature/phase-3-interactive-map` | Done |
| 4. Dashboard and data explorer | `feature/phase-4-dashboard-explorer` | Done |
| 5. Decision support | `feature/phase-5-decision-support` | Done |
| 6. Integration, testing, and documentation | `feature/phase-6-integration-testing` | Done (open items listed under Task 6) |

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
- [x] Support zoom and pan.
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

Deferred after the MVP

- Commune and ward boundaries.
- Industrial parks, enterprises, factories.
- Housing projects, housing demand, candidate sites.
- Extended investment scoring and worker population data.
