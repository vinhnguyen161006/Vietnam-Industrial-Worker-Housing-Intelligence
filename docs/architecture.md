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
    N[Geofabrik<br/>OSM extract] -->|osmparks, osmlayers| M
    M --> F
```

- **Raw data** (`data/raw/`) is downloaded or transcribed. Large files are git-ignored and recreated by `download`.
- **ETL** (`backend/app/etl/`) cleans and validates, then writes `data/processed/` and `data/geojson/`, then imports into the database. Validation runs before and after transform. See `data/README.md`.
- **Database** holds only Đồng Nai (province code 75, 95 communes and wards): `data_sources`, `provinces`, `population_statistics`, `communes`, `data_quality`, `administrative_history`, `industrial_parks`, `roads`, `pois`, `poi_categories`, `companies`, `industry_categories`, `users` and `etl_runs`. `import` reads the national raw files, validates them against all province codes, then keeps only the focus province (`FOCUS_PROVINCE`, default 75). Schema and constraints are in `docs/database.md`.
- **API** serves everything under `/api/v1`. The frontend never reads files or the database directly.

## Backend layers

`backend/app/` is split by responsibility. A request flows top to bottom and each layer only calls the one below it.

| Layer | Package | Responsibility |
|---|---|---|
| Routes | `api/v1/` | HTTP parameters, status codes, `response_model`. No SQL |
| Services | `services/` | Business logic and SQL: `commune_service`, `stats_service`, `analytics_service`, `spatial_service` (buffer, density, market gap), `market_gap` (pure scoring functions), `search_service`, `poi_service`, `company_service`, `road_service`, `park_service`, `tile_service`, `dataset_service` (catalog and quality), `import_service` (administrator upload) |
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

- **Vector tiles.** `tile_service` builds road tiles with `ST_AsMVT` and `ST_TileEnvelope`; the classes shown depend on the zoom level.
- **Accent-insensitive search.** `name_matches` applies PostgreSQL `unaccent` to both sides, so `ha noi` matches `Hà Nội`. The extension is created by migration `0002_unaccent_extension`.
- **GeoJSON in the database.** `gis/geojson.py` builds the FeatureCollection with `json_build_object`, simplifies with `ST_SimplifyPreserveTopology` and rounds coordinates, so the response is small without client-side processing.

## Frontend layers

`frontend/src/` follows the same separation.

| Folder | Contents |
|---|---|
| `pages/` | One component per route: `DashboardPage`, `MapPage`, `PopulationPage`, `PoiPage`, `BusinessPage`, `ComparePage`, `SpatialPage`, `DataSourcesPage`, `AdminPage` and `NotFoundPage`. Every page is public except `/admin/data`, which `RequireAdmin` guards |
| `layouts/` | `AppLayout`: collapsible navy sidebar (drawer on mobile), header with `GlobalSearch` and Google sign-in, footer with the data date, the administrative version and the service status |
| `components/common/` | `StatusPanel` (loading, error with retry, empty), `PageHeader`, `FilterBar`, `GlobalSearch`, `RequireAdmin` |
| `components/charts/` | ECharts wrappers: `BarList`, `Donut`, `GroupedBars`, histograms. `ChartFrame` adds the title and the table view. `echarts.ts` registers only the chart types used |
| `components/tables/` | `DataTable` (sort, search, paging, CSV export through a Blob) and `MatrixTable` |
| `components/map/` | WeMap GL map (`ProvinceMap`, `compact` for dashboards), boundary, commune, point, cluster, heat, road tile and buffer layers, `MapDetails` (commune, point of interest, company and road details) and `MapClickPicker` |
| `services/` | Axios client and one module per API area. `api.ts` turns error bodies into `ApiError` with `status` |
| `hooks/` | `useAsync`, `useDebouncedValue`, `useUrlFilters` (filters kept in the URL), `useCommuneGeoJson` (cached), `useCommuneOptions` |
| `types/` | TypeScript types mirroring the API schemas |
| `utils/` | Number formatting (`vi-VN`), quantile classes, Vietnamese labels for API keys (`labels.ts`), CSV building, computed insight text |

Pages are loaded with `React.lazy`, so each route is its own chunk. Data flows one way: services fetch, hooks hold state, pages and components render. Charts read values from the API responses, never from constants.

State lives in the URL wherever a user would want to share or return to it: map selection, layers and filters, analytics filters and the compared communes.

The interface is in Vietnamese. The API keeps English keys and labels, and `utils/labels.ts` maps them. The map carries one attribution line. Point of interest and company details and the Data Sources page show the source and its date, and estimated figures are prefixed with "≈".

## Spatial analysis

`spatial_service` runs on PostGIS `geography`. A buffer uses `ST_DWithin` around a point, a point of interest, a company or a park and returns the points inside, the intersecting communes and an area-weighted population estimate (people assumed evenly spread, shown with "≈"). Density divides a count or the population by the commune area. The market gap score (`market_gap.py`, pure functions with unit tests) scales population density, road access and competition to 0 to 100 with min-max and applies user weights that sum to 1. It is a screening score, not a forecast. The worker-housing model of Tasks 9 to 18 (demand, gap, scoring, road calibration) was removed in Task 19.

## Administrator data management

`POST /datasets/import` takes the raw file as the request body, so no multipart dependency is needed. `import_service` reads CSV, GeoJSON, GeoPackage or zipped Shapefile, validates every row, and commits in one transaction only when no row has an error. Edited and uploaded rows carry `edited_at`, so a later `osmlayers` and `import` replaces only untouched OpenStreetMap rows. Administrators are the emails listed in `ADMIN_EMAILS`.

## Worker housing extension (Task 20)

Pure functions hold the model so it can be tested by hand: `services/demand_model.py` (park workers, demand, gap, distance weights, allocation) and `services/commune_scoring.py` (percentile scaling, six criteria, weights, sensitivity). `services/demand_service.py` and `services/scoring_service.py` load inputs with SQL (PostGIS `geography` distances) and call them. Slider scenarios are computed per request and never stored, so every response carries the parameters it used. Task 19 removed the model and Task 20 restored it as an extension: the sidebar group "Mở rộng" holds the pages `/extension/housing` (demand, gap, housing projects, rents, assumptions) and `/extension/scoring` (weights, scenario sliders, sensitivity), and the map has an optional housing project layer and a housing gap fill (`?ext=housing`, `?mode=gap`). The ETL step `housing` (also part of `import`) loads the three input files and rebuilds `commune_access`; `roadcal` measures the road factor `k`.

Chain: park workers `W_k` (level C) → demand `D_k = W_k * m * r` and gap `G_k = max(0, D_k - S_k)` → gap allocated to communes with `g(t) = max(0, 1 - t * k / T)` → six criteria (allocated gap, access, labour pool, rent, competing supply, data confidence) → weighted score and sensitivity. `r`, `T` and persons per unit are level D assumptions shown as sliders. `k` is measured for Đồng Nai from WeMap road routes (level C, `road_calibration`); the scoring screen switches to the measured value by default, and a manual `k` is level D.

## Conventions

- **Responses.** Lists use the `Page` shape. Lists carry source references where a row has a source.
- **Units.** Persons, km² and persons/km². Units are stated in every chart axis, table header or caption.
- **Administrative structure.** The 2025 structure (34 provincial units, of which only Đồng Nai is loaded). Codes are two digits from Decision 19/2025/QD-TTg. Old and new structures are never mixed without the explicit mapping in `data/processed/province_mapping_2025.csv`.
- **Coordinate system.** EPSG:4326 for storage and the web. The stored area is the statistical `area_km2`. `ST_Area(geometry::geography)` is used only for checks, because areas in degrees are meaningless.
- **No hardcoded numbers.** Charts, KPIs and tables read from the API. Constants in the frontend are styling only (colours, sizes).

## Extending the model

| Goal | Where to change |
|---|---|
| Add a table keyed by province (for example industrial parks) | New model with a foreign key to `provinces.province_code`, new Alembic migration, new service and route. Document in `docs/database.md` |
| Add a point of interest group or an industry | One entry in `backend/app/taxonomy.py` (and the keyword rule in `etl/industry.py` for industries), the Vietnamese label in `utils/labels.ts` and the type list in `frontend/src/types/market.ts` |
| Add commune or ward boundaries | Done in Task 8: `communes` table keyed on `commune_code`, served by `/communes` and `/geojson/communes?province=`. The province layer is unchanged |
| Change the focus province | Set `FOCUS_PROVINCE` in `backend/.env` and `FOCUS_PROVINCE` in `frontend/src/utils/focus.ts`, add the commune count to `EXPECTED_COMMUNE_COUNTS` in `etl/validation.py`, then run `import` |
| Add parks | Add rows to `data/raw/industrial_parks.csv`, run `python -m app.etl geocode` for missing coordinates, then `import` |
| Add points of interest or companies by hand | Use the administrator import at `/admin/data` |

## Known limits

- The boundary and population sources are `derived`. Seven province areas differ from the statistical areas by more than 2%. See `docs/data_sources.md`.
- The ECharts chunk is about 432 KB minified and loads only with pages that draw charts.
- Sign-in is Google only. The API is public and read-only apart from `POST /auth/google` and the administrator endpoints.
- Đồng Nai parks: 25 of the official table located through OpenStreetMap plus OpenStreetMap parks; seven official parks have no match and are skipped. Company points from the official lists sit at their park, not at the factory, and carry no tax code or address. Industries are keyword classes (level C). Population exists for 2025 only.
- The administrative version is 2025-07-01. Later changes are not applied.
- Commune population for the 95 communes and wards of Đồng Nai is a WorldPop estimate (level C). No official commune table was found (see `docs/data_sources.md`, section 5). Roads, points of interest and companies from OpenStreetMap and official project lists are level B or C and incomplete.
- Four commune label points lie outside their province polygon in the source data. Pinned in tests, cause not verified.
