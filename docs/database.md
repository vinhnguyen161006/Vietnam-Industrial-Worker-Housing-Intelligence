# Database design

## Coordinate reference system

Geometries are stored in EPSG:4326 (WGS 84, longitude/latitude). The map library and GeoJSON both use this system, so the API can return geometry without reprojection. Areas are not computed in EPSG:4326. For area checks, use `ST_Area(geometry::geography)`, which returns square metres, and divide by 1,000,000 to get km2.

## Tables

### data_sources

Every dataset row points to a source. Unique on `(source_name, statistical_year)`.

| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| source_name | varchar(255) | |
| publisher | varchar(255) | |
| source_url | text | |
| data_description | text | |
| statistical_year | integer | Reference year of the data |
| administrative_version | varchar(32) | Example: `2025-07-01` |
| license | varchar(64) | Nullable |
| file_format | varchar(32) | |
| collection_date | date | Date the data was downloaded |
| data_status | varchar(16) | CHECK in `official`, `derived`, `mock`. The `mock` value stays allowed by the constraint but no step writes it any more |
| notes | text | Nullable |

### provinces

One row per provincial-level unit under the 2025 structure. Only Đồng Nai (`75`) is loaded.

| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| province_code | varchar(2) | UNIQUE. Official code from Decision 19/2025/QD-TTg |
| province_name | varchar(255) | |
| province_name_en | varchar(255) | |
| unit_type | varchar(16) | CHECK in `province`, `city` |
| administrative_version | varchar(16) | `2025-07-01` |
| geometry | geometry(MultiPolygon, 4326) | GiST index `idx_provinces_geometry` |
| geometry_source_id | integer FK | references `data_sources.id`, ON DELETE RESTRICT |
| created_at, updated_at | timestamptz | |

### population_statistics

One row per province, year and source.

| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| province_code | varchar(2) FK | references `provinces.province_code`, ON DELETE RESTRICT |
| statistical_year | integer | Indexed |
| population | bigint | Average population, persons. CHECK > 0 |
| area_km2 | numeric(12,2) | CHECK > 0 |
| population_density | numeric(12,2) | Persons per km2 |
| source_id | integer FK | references `data_sources.id` |
| created_at | timestamptz | |

Unique on `(province_code, statistical_year, source_id)`. Re-running the import updates this row and does not add a new one.

### communes

One row per commune or ward of the 2025 structure. Only the 95 communes and wards of Đồng Nai are loaded. Keyed on `commune_code`, the five-digit code from the boundary dataset.

| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| commune_code | varchar(5) | Unique |
| province_code | varchar(2) FK | references `provinces.province_code`, ON DELETE RESTRICT, indexed |
| commune_name, commune_name_en | varchar(255) | Vietnamese and English names |
| unit_type | varchar(16) | CHECK in `commune`, `ward`, `special_zone` |
| administrative_version | varchar(16) | `2025-07-01` |
| geometry | geometry(MultiPolygon, 4326) | GiST index `idx_communes_geometry` |
| gis_area_km2 | numeric(12,2) | Area of the boundary polygon, not a statistical area |
| population | bigint | Nullable. Letter 2896/BNV-CQĐP population scale at 31/12/2024. CHECK > 0 when set |
| population_year | integer | Reference year of `population` (2024 for the letter 2896/BNV-CQĐP figures) |
| population_worldpop | bigint | Nullable. WorldPop R2025A estimate kept beside `population` |
| population_source_id | integer FK | references `data_sources.id`, ON DELETE RESTRICT, nullable |
| geometry_source_id | integer FK | references `data_sources.id`, ON DELETE RESTRICT |
| created_at, updated_at | timestamptz | |

Population density for a commune is `population / gis_area_km2`, computed when read. Commune population is never summed into `population_statistics`.

### administrative_history

Records each change of unit type or code between two administrative versions, with the source. Empty under the current single version (`2025-07-01`). Unique on `(level, code, from_version, to_version)`. CHECK on `level` in `province`, `commune`.

### data_quality

Results of the import checks. One row per `(check_name, scope)`, overwritten on each import so the table always shows the last run.

| Column | Type | Notes |
|---|---|---|
| check_name | varchar(64) | `commune_count`, `population_reconciliation` and the park checks |
| scope | varchar(32) | `province:XX`, in practice `province:75` |
| status | varchar(8) | CHECK in `pass`, `warn`, `fail` |
| observed, expected, threshold | numeric | Nullable |
| message | text | Human-readable reason |
| run_at | timestamptz | |

`population_reconciliation` compares the sum of commune population with the province total and warns when the deviation is above 5%. It also warns when no verified commune population is loaded for a locality.

### industrial_parks

| Column | Type | Notes |
|---|---|---|
| park_code | varchar | UNIQUE, for example `75-01` |
| province_code | varchar(2) FK | references `provinces.province_code` |
| name | varchar | |
| status | varchar | CHECK in `operating`, `planned` |
| area_ha | numeric | CHECK above 0 |
| occupancy | numeric | Nullable, CHECK 0 to 1. Missing means 1 in the model, labelled |
| location | geometry(Point, 4326) | NOT NULL, GiST index |
| boundary | geometry(MultiPolygon, 4326) | Nullable, not filled yet |
| notes | text | Per-row caveats |
| source_id | integer FK | references `data_sources.id` |

### etl_runs

One row per ETL step and run: `step` (`roads`, `pois`, `companies`, `upload` and the other ETL steps), `started_at`, `finished_at`, `status` CHECK in `success`, `failed`, `rows`, `message`, and since `0014` `dataset`, `file_name`, `user_email`, `rows_ok`, `rows_failed`. The Data Sources and admin pages read the import history from here.

### roads (migration `0008_roads`)

OpenStreetMap highways inside Đồng Nai, one LineString per row. `osm_id` (bigint), `name` (nullable), `highway`, `ref` (nullable), `road_class` CHECK in `national`, `provincial`, `inter_commune`, `local`, `alley` (rules in `docs/data_sources.md`), `commune_code` (nullable, commune that contains the line midpoint), `length_m`, `geometry` LineString 4326 (GiST), `source_id` (C). Served as vector tiles at `/tiles/roads/{z}/{x}/{y}.pbf`.

### poi_categories and industry_categories (migration `0012_categories`)

Lookup tables filled by `import` from `backend/app/taxonomy.py`: `code` (primary key), `name_vi`, `group_order`, and `color` for points of interest or `keywords` for industries. Ten point of interest groups: `commercial`, `healthcare`, `education`, `transportation`, `financial`, `food`, `accommodation`, `public_services`, `religion`, `industrial`. Ten industries: `manufacturing`, `logistics`, `retail`, `construction`, `real_estate`, `food_beverage`, `it`, `industrial_infrastructure`, `other_services`, `unknown`.

### pois (migrations `0009_pois`, `0012_categories`)

Points of interest inside Đồng Nai. `osm_type` CHECK in `node`, `way`, `relation` and `osm_id` (nullable: an industrial park point has none), `name` (nullable), `category` (foreign key to `poi_categories`), `subtype`, `park_code` (nullable foreign key to `industrial_parks`, ON DELETE SET NULL), `commune_code` (nullable), `geometry` Point 4326 (GiST), `source_id` (C), and the audit columns `verified_at`, `verified_by`, `edited_at`. Unique on `(osm_type, osm_id)`. Industrial parks are also stored here as `industrial` points.

### companies (migration `0010_companies`)

Companies with coordinates. `name`, `industry` (free text) and `address` (nullable), `industry_code` (foreign key to `industry_categories`, default `unknown`, keyword class), `location_type` CHECK in `headquarters`, `operating_site`, `unknown`, `tax_code` (nullable, empty for every current source), the audit columns `verified_at`, `verified_by`, `edited_at`, `park_code` (nullable), `commune_code` (nullable), `origin` CHECK in `manual`, `osm`, `admin`, `osm_type` and `osm_id` (nullable), `location_precision` CHECK in `exact`, `address`, `park`, `geometry` Point 4326 (GiST), `source_url`, `access_date`, `source_id`. A manual row wins over an OpenStreetMap row with the same folded name within 300 m. A later import replaces only rows with `origin` `manual` or `osm` and `edited_at` null, so administrator edits and uploads survive.

### users (migration `0006_users`)

Unused since sign-in was removed (Task 23). Former Google sign-in accounts: `google_sub` (unique), `email`, `name`, `picture`, `created_at`, `last_login_at`.

## Worker housing extension tables (migration `0016_housing_extension`)

Migration `0011_drop_housing` removed these tables in Task 19; `0016` recreates them with the same definitions for the Task 20 extension.

### housing_projects

`project_code` (UNIQUE), `province_code` FK, `commune_code` FK (nullable, ON DELETE SET NULL, assigned with `ST_Contains` at import), `name`, `units` (above 0), `status` CHECK in `planned`, `under_construction`, `operating`, `rent_vnd_month` (nullable, above 0), `location` Point 4326 (GiST), `notes`, `source_id`.

### rental_prices

`province_code`, `unit_type`, `min_vnd` (above 0), `max_vnd` (at least `min_vnd`), `effective_date`, `source_id`. Unique on `(province_code, unit_type, effective_date, source_id)`.

### province_workers

`province_code`, `year`, `workers` (above 0), `out_of_province_share` (nullable, 0 to 1), `source_id`. Unique on `(province_code, year, source_id)`. A province total without a verified source is never stored here. It is a scenario input in the UI.

### etl_runs

One row per ETL step and run: `step`, `started_at`, `finished_at`, `status` CHECK in `success`, `failed`, `rows`, `message`.

### roads (migration `0008_roads`)

OpenStreetMap highways inside Đồng Nai, one LineString per row. `osm_id` (bigint), `name` (nullable), `highway`, `road_class` CHECK in `major`, `secondary`, `street`, `alley`, `commune_code` (nullable, commune that contains the line midpoint), `length_m`, `geometry` LineString 4326 (GiST), `source_id` (C). Served as vector tiles at `/tiles/roads/{z}/{x}/{y}.pbf`.

### pois (migration `0009_pois`)

OpenStreetMap points of interest inside Đồng Nai. `osm_type` CHECK in `node`, `way`, `relation`, `osm_id`, `name` (nullable), `category` CHECK in `education`, `health`, `finance`, `food`, `shopping`, `accommodation`, `public`, `religion`, `transport`, `leisure`, `subtype`, `commune_code` (nullable), `geometry` Point 4326 (GiST), `source_id` (C). Unique on `(osm_type, osm_id)`.

### companies (migration `0010_companies`)

Companies with coordinates. `name`, `industry` and `address` (nullable), `park_code` (nullable), `commune_code` (nullable), `origin` CHECK in `manual`, `osm`, `osm_type` and `osm_id` (nullable), `location_precision` CHECK in `exact`, `address`, `park`, `geometry` Point 4326 (GiST), `source_url`, `access_date`, `source_id`. A manual row wins over an OpenStreetMap row with the same folded name within 300 m.

### users (migration `0006_users`)

Unused since sign-in was removed (Task 23). Former Google sign-in accounts: `google_sub` (unique), `email`, `name`, `picture`, `created_at`, `last_login_at`.

### road_calibration (migration `0007_road_calibration`)

Median, quartiles and count of road to straight-line ratios per province, from WeMap routes. Only the Đồng Nai row is loaded.

### Commune scoring and scenarios

Scores and the demand model are computed in Python (`services/demand_model.py`, `services/commune_scoring.py`) from the tables above and the request parameters. Results are not stored: they change with every slider. `scoring_service.gather_cached` keeps up to 32 gathered scenarios in memory, keyed on the scenario and a fingerprint of the input tables (row counts and maximum ids), so a weight change does not hit the database again.

### commune_access (Gold, migration `0005_commune_access`)

| Column | Type | Notes |
|---|---|---|
| `commune_code` | varchar(5), FK `communes.commune_code` ON DELETE CASCADE | Part of the primary key |
| `park_code` | varchar(32), FK `industrial_parks.park_code` ON DELETE CASCADE | Part of the primary key, indexed |
| `metres` | numeric(12,1), at least 0 | `ST_Distance` on `geography` between `ST_PointOnSurface` of the commune and the park point |

Rebuilt by `import` (delete, then insert) for every commune and park of the same province within 120 km, which covers the slider maximum (T 100 km at k 1). Computing these distances per request made `POST /score` slow. The planned `housing_demand`, `investment_scores` and `score_details` tables were not built.

### Data quality checks added with parks

| Check | Status rule |
|---|---|
| `housing_missing_location` and `housing_inside_province` | written by the `housing` ETL step: warn when rows lack a coordinate, fail when a project point is outside the province |
| `park_missing_location` | warn when rows lack a coordinate |
| `park_count` | warn below 10 parks in a locality |
| `park_inside_province` | fail when a park point is outside its province |
| `park_overlap` | warn when two parks lie within 50 m |

### Analytics are computed per request

Population, point of interest, company and road statistics, buffers, density and the market gap score are computed from the tables above on every request. Nothing is stored for them. The quality figures of `/datasets/{id}/quality` are also computed live.


### road_edges (migration `0020_road_edges`)

Road graph for travel times and directions, built by `python -m app.etl roadgraph` from the same OpenStreetMap roads as `roads`. `source_node` and `target_node` (node numbers, valid within one load only), `length_m` (along the road), `road_class`, `oneway` (edges are stored in the travel direction), `motorbike` and `walk` (who may use the edge), `geometry` LineString 4326 (GiST; the road shape, simplified to 0.00001 degrees), `source_id`. Connected parts with fewer than 50 nodes are dropped. About 340,000 rows, 66 MB.

### grid_cells (migration `0021_grid_cells`)

250 m cells of the pilot communes, built by `python -m app.etl grid`: `commune_code`, `population` (estimate), `geometry` MultiPolygon 4326 clipped to the commune, `source_id`. The cells of a commune add up to its official population.

## Relationships

```
data_sources 1 --- * provinces               (geometry_source_id)
data_sources 1 --- * population_statistics   (source_id)
provinces    1 --- * population_statistics   (province_code)
```

```
provinces    1 --- * industrial_parks        (province_code)
data_sources 1 --- * industrial_parks        (source_id)
industrial_parks 1 --- * companies, pois     (park_code)
poi_categories 1 --- * pois                  (category)
industry_categories 1 --- * companies        (industry_code)
communes     1 --- * roads, pois, companies  (commune_code, set with spatial queries)
```

`province_code` and `commune_code` are the stable keys. New tables should reference them rather than the surrogate `id`.

## Migrations

- `backend/alembic/versions/0001_initial_schema.py` creates the PostGIS extension and the three tables.
- `backend/alembic/versions/0002_unaccent_extension.py` enables `unaccent`, so province search ignores Vietnamese diacritics on the server (`ha noi` matches `Hà Nội`).
- `backend/alembic/versions/0003_communes.py` adds `communes`, `administrative_history`, `data_quality`.
- `backend/alembic/versions/0004_parks_housing.py` adds `industrial_parks`, `housing_projects`, `rental_prices`, `province_workers` and `etl_runs`. Offline SQL: `backend/sql/004_parks_housing.sql`.
- `0005_commune_access` adds the Gold distance table, `0006_users` the sign-in table, `0007_road_calibration` the tortuosity table, `0008_roads`, `0009_pois` and `0010_companies` the three Đồng Nai market layers. Task 19: `0011_drop_housing` drops `commune_access`, `road_calibration`, `housing_projects`, `rental_prices` and `province_workers` (the downgrade recreates them empty), `0012_categories` adds the two category tables and the point of interest audit columns, `0013_company_fields` the company industry, location type, tax code and audit columns, `0014_road_classes` the road `ref`, the five road classes and the `etl_runs` import columns, `0015_wemap_pois` the `wemap_pois` comparison table. Task 20: `0016_housing_extension` recreates the five housing model tables (the data comes back from `python -m app.etl housing`). Task 28: `0020_road_edges` and `0021_grid_cells` add the road graph and the 250 m grid.
- `backend/sql/001_initial_schema.sql` is an offline SQL script of the initial schema.
- `alembic check` reports no drift between the models and the migrations.
- `alembic/env.py` ignores reflected tables that are not in the models (PostGIS and Tiger system tables). Without this filter, autogenerate tries to drop them.

## Map queries

- `GET /api/v1/geojson/provinces` builds the FeatureCollection inside PostGIS. Geometry is simplified with `ST_SimplifyPreserveTopology` (`tolerance`, degrees, default 0.002, about 200 m) and rounded to `precision` decimal digits (default 5, about 1 m).
- Each feature carries the latest population row per province (`DISTINCT ON`, ordered by `statistical_year` and then `source_id`, both descending) and `label_point` from `ST_PointOnSurface`, which always lies inside the province.
- Area is the statistical `area_km2`. `ST_Area` is used only for checks. See `docs/data_sources.md`, section 6, for the area reconciliation of the national raw files.
- `GET /api/v1/tiles/roads/{z}/{x}/{y}.pbf` builds Mapbox vector tiles in PostGIS with `ST_AsMVT`, `ST_AsMVTGeom` and `ST_TileEnvelope`. The road classes returned depend on the zoom level, and a tile with no road returns 204.
