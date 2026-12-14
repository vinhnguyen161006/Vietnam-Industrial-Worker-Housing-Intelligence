# Architecture

VIWHI is a modular monolith: one FastAPI service, one PostgreSQL/PostGIS database, one React single-page app. There are no microservices, queues or background workers. Layers are separated so that a new indicator, a new table or a new boundary level can be added without rewriting the others.

## Data flow

```mermaid
flowchart LR
    subgraph Sources
        A[Boundary GeoJSON<br/>pinned commit]
        B[NSO Statistical Yearbook 2025<br/>PDF table]
    end
    subgraph ETL [backend/app/etl]
        C[download] --> D[transform<br/>Pandas / GeoPandas]
        D --> E[validate]
        E --> F[import]
    end
    A --> C
    B --> C
    D --> G[(data/processed<br/>data/geojson)]
    F --> H[(PostgreSQL 17 + PostGIS 3.5)]
    H --> I[FastAPI<br/>/api/v1]
    I -->|JSON| J[React SPA<br/>Vite dev :5173]
    J -->|WeMap GL JS| K[WeMap vector basemap]
    L[Nominatim<br/>OpenStreetMap] -->|geocode| M[data/raw CSV files]
    N[Geofabrik<br/>OSM extract] -->|osmparks| M
    M --> F
```

- **Raw data** (`data/raw/`) is downloaded or transcribed. Large files are git-ignored and recreated by `download`.
- **ETL** (`backend/app/etl/`) cleans and validates, then writes `data/processed/` and `data/geojson/`, then imports into the database. Validation runs before and after transform. See `data/README.md`.
- **Database** holds `data_sources`, `provinces`, `population_statistics`, `communes`, `data_quality`, `administrative_history`, `industrial_parks`, `housing_projects`, `rental_prices`, `province_workers` and `etl_runs`. Schema and constraints are in `docs/database.md`.
- **API** serves everything under `/api/v1`. The frontend never reads files or the database directly.

## Backend layers

`backend/app/` is split by responsibility. A request flows top to bottom and each layer only calls the one below it.

| Layer | Package | Responsibility |
|---|---|---|
| Routes | `api/v1/` | HTTP parameters, status codes, `response_model`. No SQL |
| Services | `services/` | Business logic and SQL. `population_service` resolves years and builds rankings. `scoring` holds the pure min-max and composite functions. `decision_support_service` combines them |
| Schemas | `schemas/` | Pydantic request and response models. The shared `Page` and `ErrorResponse` live in `schemas/common.py` |
| Models | `models/` | SQLAlchemy 2.0 ORM tables |
| GIS | `gis/` | Builds GeoJSON from PostGIS inside the database |
| Core | `core/` | Settings from environment variables, CORS, error handlers in `errors.py` |
| Database | `database/` | Engine, session and `get_db` dependency |
| ETL | `etl/` | Download, transform, validate and import. Run with `python -m app.etl` |

Errors raised anywhere in the service layer map to one response shape through handlers registered in `core/errors.py`:

- `LookupError` becomes 404 `not_found`.
- `InvalidRequestError` becomes 422 `validation_error`.
- `OperationalError` becomes 503 `database_unavailable`.
- FastAPI's own validation errors become 422 `validation_error` with a list of `details`.

## Key query patterns

- **Year resolution.** Every population endpoint takes an optional `year`. `population_service.resolve_year` returns the latest year when none is given, and raises `LookupError` when the year has no rows.
- **One row per province and year.** `province_service.population_subquery(year)` uses `DISTINCT ON (province_code)` ordered by `source_id` descending, then adds `rank()` window columns for population and density. Ranks are computed before any search or filter, so they stay stable.
- **Accent-insensitive search.** `name_matches` applies PostgreSQL `unaccent` to both sides, so `ha noi` matches `Hà Nội`. The extension is created by migration `0002_unaccent_extension`.
- **GeoJSON in the database.** `gis/geojson.py` builds the FeatureCollection with `json_build_object`, simplifies with `ST_SimplifyPreserveTopology` and rounds coordinates, so the response is small without client-side processing.

## Frontend layers

`frontend/src/` follows the same separation.

| Folder | Contents |
|---|---|
| `pages/` | One component per route: `MapPage` (`/`), `AnalyticsPage` (`/analytics`), `ScoringPage` (`/scoring`), `NotFoundPage`. Old routes redirect in `App.tsx` |
| `layouts/` | `AppLayout`: blue top bar with the three tabs and a mobile menu. The map route is full-bleed; the other routes sit in a centred column |
| `components/common/` | `StatusPanel` (loading, error with retry, empty) |
| `components/charts/` | ECharts wrappers: treemap, scatter, box plot, stacked bars, lollipop, donut, radar, tornado. `ChartFrame` adds the title and the table view. `echarts.ts` registers only the chart types used |
| `components/map/` | WeMap GL map, boundary, commune and point layers, choropleth ramps and legend, `MapInfoPanel`, the floating panel for the country, a province or a commune, and `PlaceSearch`, the combobox that finds provinces and communes and writes `province` and `commune` to the URL |
| `services/` | Axios client and one module per API area. `api.ts` turns error bodies into `ApiError` with `status` |
| `hooks/` | `useAsync` (data, loading, error and status), `useDebouncedValue` |
| `types/` | TypeScript types mirroring the API schemas |
| `utils/` | Number formatting (`vi-VN`), quantile classes, Vietnamese labels for API keys (`labels.ts`), the plain-language score explanation (`scoringText.ts`) |

Pages are loaded with `React.lazy`, so each route is its own chunk. Data flows one way: services fetch, hooks hold state, pages and components render. Charts read values from the API responses, never from constants.

State lives in the URL wherever a user would want to share or return to it: map province, commune, layer and overlays.

The interface is in Vietnamese. The API keeps English keys and labels, and `utils/labels.ts` maps them. Sources and confidence levels are not shown: the map carries one attribution line, and estimated figures are prefixed with "≈".

## Demand and scoring model

Pure functions hold the model so it can be tested by hand: `services/demand_model.py` (park workers, demand, gap, distance weights, allocation) and `services/commune_scoring.py` (percentile scaling, six criteria, weights, sensitivity). `services/demand_service.py` and `services/scoring_service.py` load inputs with SQL (PostGIS `geography` distances) and call them. Slider scenarios are computed per request and never stored, so every response carries the parameters it used. The province screening score in `services/scoring.py` is separate and unchanged.

Chain: park workers `W_k` (level C) → demand `D_k = W_k * m * r` and gap `G_k = max(0, D_k - S_k)` → gap allocated to communes with `g(t) = max(0, 1 - t * k / T)` → six criteria (allocated gap, access, labour pool, rent, competing supply, data confidence) → weighted score and sensitivity. `r`, `T` and persons per unit are level D assumptions shown as sliders. `k` is measured per province from WeMap road routes (level C, `road_calibration`); the scoring screen switches to the measured value by default, and a manual `k` is level D.

## Conventions

- **Responses.** Lists use the `Page` shape. Statistics and rankings carry `meta` with source, statistical year, administrative version, units and `has_mock_data`.
- **Units.** Persons, km² and persons/km². Units are stated in every chart axis, table header or caption.
- **Administrative structure.** 34 units under the 2025 structure. Codes are two digits from Decision 19/2025/QD-TTg. Old and new structures are never mixed without the explicit mapping in `data/processed/province_mapping_2025.csv`.
- **Coordinate system.** EPSG:4326 for storage and the web. The stored area is the statistical `area_km2`. `ST_Area(geometry::geography)` is used only for checks, because areas in degrees are meaningless.
- **No hardcoded numbers.** Charts, KPIs and tables read from the API. Constants in the frontend are styling only (colours, sizes).

## Extending the model

| Goal | Where to change |
|---|---|
| Add a table keyed by province (for example industrial parks) | New model with a foreign key to `provinces.province_code`, new Alembic migration, new service and route. Document in `docs/database.md` |
| Add a scoring indicator (industrial zones, worker demand, housing supply, accessibility) | One entry in `INDICATORS` in `services/scoring.py`, one weight field in `ScoreWeights`, a column source in `decision_support_service.score_provinces`. The weights must still sum to 1 |
| Add commune or ward boundaries | Done in Task 8: `communes` table keyed on `commune_code`, served by `/communes` and `/geojson/communes?province=`. The province layer is unchanged |
| Add a population year | Import with a new `statistical_year`. Every population endpoint accepts `year` and the rankings and overview use the latest year unless told otherwise |
| Replace mock data | Mock rows must carry `data_status = 'mock'`. The API surfaces this through `has_mock_data`. A normal `import` deletes them |
| Add parks or housing projects | Add rows to the CSV files in `data/raw/`, run `python -m app.etl geocode` for missing coordinates, then `import` |

## Known limits

- The boundary and population sources are `derived`. Seven province areas differ from the statistical areas by more than 2%. See `docs/data_sources.md`.
- The ECharts chunk is about 432 KB minified and loads only with pages that draw charts.
- The MVP has no authentication and no write endpoints.
- Park lists for Bắc Ninh and Hải Phòng come from OpenStreetMap and are incomplete. Only six housing projects are entered. The Đồng Nai worker total is a lower-bound proxy. Other provinces take their parks from the OpenStreetMap extract and a level D worker estimate; six provinces have no park in the data. See `docs/data_sources.md`, section 7.
- The commune score ranks communes under level D assumptions and a level C population. It is a screening score, not a feasibility assessment.
- The administrative version is 2025-07-01. Later changes are not applied.
- Commune population for the 3,319 communes and wards with residential cells is a WorldPop estimate (level C). Hoàng Sa and Trường Sa show `no data`. Demand, gap and score cover every province; outside the three localities parks come from OpenStreetMap and worker totals are level D estimates. No official commune table was found (see `docs/data_sources.md`, section 5).
- Four commune label points lie outside their province polygon in the source data. Pinned in tests, cause not verified.
