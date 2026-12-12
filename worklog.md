VIWHI Basic MVP Worklog

Goal: deliver a working, tested Basic MVP (map, population analytics, data explorer, dashboard, decision support, province detail). Each major task below is done on its own branch created from `main`, merged only after its exit criteria pass. Update the checkboxes and the status column as work progresses.

| Task | Branch | Status |
|------|--------|--------|
| 1. Environment and project initialization | `feature/phase-1-project-init` | Done |
| 2. Database and data | `feature/phase-2-database-data` | Done |
| 3. Interactive map | `feature/phase-3-interactive-map` | Not started |
| 4. Dashboard and data explorer | `feature/phase-4-dashboard-explorer` | Not started |
| 5. Decision support | `feature/phase-5-decision-support` | Not started |
| 6. Integration, testing, and documentation | `feature/phase-6-integration-testing` | Not started |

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

- [ ] Add backend endpoints `GET /api/v1/provinces`, `GET /api/v1/provinces/{province_code}`, `GET /api/v1/geojson/provinces`.
- [ ] Add Pydantic schemas, validation, and consistent error responses.
- [ ] Build the app layout: dark navy sidebar, topbar with title and data update info.
- [ ] Render the Vietnam map with Leaflet and the province boundary layer from the API.
- [ ] Support zoom and pan.
- [ ] Highlight the selected province on click.
- [ ] Show a popup with basic province information.
- [ ] Add province search that centers and selects the province.
- [ ] Add loading, empty, and error states.
- [ ] Keep the boundary layer design open for later commune and ward levels.

Exit criteria: the map loads real backend data, click and search both select a province, and the popup values match the database.

Task 4. Dashboard and data explorer

Branch: `feature/phase-4-dashboard-explorer`

- [ ] Add endpoints `GET /api/v1/population`, `/population/rankings`, `/population/statistics`, `/dashboard/overview` with pagination, filtering, and sorting.
- [ ] Build the overview dashboard KPI cards: total population, number of provinces, highest population province, highest density province.
- [ ] Build charts with ECharts: population by province, density comparison, top 10 provinces by population.
- [ ] Add the population density choropleth to the map.
- [ ] Build the Population Analytics page with ranking and comparison views.
- [ ] Build the Data Explorer table: search by name, filters, sort by population and density, pagination.
- [ ] Open the province detail view from a table row.
- [ ] Build the province detail view: name, administrative code, population, density, statistical year, ranking, map location, charts.
- [ ] Structure the detail view so industrial parks, enterprises, worker population, housing projects, housing demand, and investment potential can be added later.
- [ ] Show source, statistical year, unit, and mock data labels on every dataset view.

Exit criteria: every chart, KPI, and table reads from the API, with no hardcoded values.

Task 5. Decision support

Branch: `feature/phase-5-decision-support`

- [ ] Implement Min-Max normalization to a 0-100 scale in a service module.
- [ ] Implement the composite score `0.5 * PopulationScore + 0.5 * DensityScore` with weights as parameters.
- [ ] Add `GET /api/v1/decision-support/rankings` and `POST /api/v1/decision-support/compare`.
- [ ] Validate input: at least two provinces, known codes, weights in range.
- [ ] Build the Decision Support page: province selection, comparison table, ranking, comparison chart.
- [ ] Display the formula, normalized scores, and underlying indicators.
- [ ] Label the result as a preliminary market screening score, not an investment feasibility assessment.
- [ ] Explain the limits of using population data alone.
- [ ] Design the scoring so industrial zones, worker demand, housing supply, and accessibility can be added later.
- [ ] Write unit tests for normalization, edge cases (equal values, single value), and scoring.

Exit criteria: scores match hand-calculated values in the tests, and the page shows the formula, data, and disclaimer.

Task 6. Integration, testing, and documentation

Branch: `feature/phase-6-integration-testing`

- [ ] Test all API endpoints (success, validation errors, not found, pagination).
- [ ] Test database queries and constraints.
- [ ] Check geographical accuracy: province count is 34, geometries are valid, codes match statistics.
- [ ] Test frontend interactions: map click, search, table sort and filter, comparison.
- [ ] Verify every visible button performs its function.
- [ ] Check responsive layout and loading, empty, and error states.
- [ ] Fix bugs found during testing.
- [ ] Write `docs/architecture.md`, `docs/database.md`, `docs/data_sources.md`, `data/README.md`.
- [ ] Update `README.md` with setup instructions for the database, backend, frontend, and data import.
- [ ] Update `CLAUDE.md` with the real commands, including how to run a single test.
- [ ] Add a Postman collection or documented Swagger examples for the API.

Exit criteria: a fresh clone can be set up from the README and the full MVP can be demonstrated end to end.

Deferred after the MVP

- Commune and ward boundaries.
- Industrial parks, enterprises, factories.
- Housing projects, housing demand, candidate sites.
- Extended investment scoring and worker population data.
