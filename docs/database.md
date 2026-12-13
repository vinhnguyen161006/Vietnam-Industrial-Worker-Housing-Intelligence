# Database design

## Coordinate reference system

Geometries are stored in EPSG:4326 (WGS 84, longitude/latitude). Leaflet and GeoJSON both use this system, so the API can return geometry without reprojection. Areas are not computed in EPSG:4326. For area checks, use `ST_Area(geometry::geography)`, which returns square metres, and divide by 1,000,000 to get km2.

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
| data_status | varchar(16) | CHECK in `official`, `derived`, `mock` |
| notes | text | Nullable |
| confidence_level | varchar(1) | Nullable. CHECK in `A`, `B`, `C`, `D` (see Confidence levels) |

### provinces

One row per provincial-level unit (34 rows under the 2025 structure).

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

One row per commune or ward of the 2025 structure (3,321 rows). Keyed on `commune_code`, the five-digit code from the boundary dataset.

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
| population | bigint | Nullable. Null until a verified commune population is loaded. CHECK > 0 when set |
| population_year | integer | Reference year of `population` |
| population_source_id | integer FK | references `data_sources.id`, ON DELETE RESTRICT, nullable |
| geometry_source_id | integer FK | references `data_sources.id`, ON DELETE RESTRICT |
| confidence_level | varchar(1) | Level of `population`. CHECK in `A`, `B`, `C`, `D`. Nullable |
| created_at, updated_at | timestamptz | |

Population density for a commune is `population / gis_area_km2`, computed when read. Commune population is never summed into `population_statistics`.

### administrative_history

Records each change of unit type or code between two administrative versions, with the source. Empty under the current single version (`2025-07-01`). Unique on `(level, code, from_version, to_version)`. CHECK on `level` in `province`, `commune`.

### data_quality

Results of the import checks. One row per `(check_name, scope)`, overwritten on each import so the table always shows the last run.

| Column | Type | Notes |
|---|---|---|
| check_name | varchar(64) | `commune_total`, `commune_count`, `population_reconciliation` |
| scope | varchar(32) | `national` or `province:XX` |
| status | varchar(8) | CHECK in `pass`, `warn`, `fail` |
| observed, expected, threshold | numeric | Nullable |
| message | text | Human-readable reason |
| run_at | timestamptz | |

`population_reconciliation` compares the sum of commune population with the province total and warns when the deviation is above 5%. It also warns when no verified commune population is loaded for a locality.

### Confidence levels

| Level | Meaning |
|---|---|
| A | Official at the level needed (boundaries, codes, province areas) |
| B | Published by an authority at an aggregate level |
| C | Estimated by allocation (for example WorldPop sums) |
| D | User assumption |

## Relationships

```
data_sources 1 --- * provinces               (geometry_source_id)
data_sources 1 --- * population_statistics   (source_id)
provinces    1 --- * population_statistics   (province_code)
```

`province_code` is the stable key for future tables (communes, industrial parks, enterprises, housing projects). Those tables should reference it rather than the surrogate `id`.

## Migrations

- `backend/alembic/versions/0001_initial_schema.py` creates the PostGIS extension and the three tables.
- `backend/alembic/versions/0002_unaccent_extension.py` enables `unaccent`, so province search ignores Vietnamese diacritics on the server (`ha noi` matches `Hà Nội`).
- `backend/sql/001_initial_schema.sql` is an offline SQL script of the initial schema.
- `alembic check` reports no drift between the models and the migrations.
- `alembic/env.py` ignores reflected tables that are not in the models (PostGIS and Tiger system tables). Without this filter, autogenerate tries to drop them.

## Map queries

- `GET /api/v1/geojson/provinces` builds the FeatureCollection inside PostGIS. Geometry is simplified with `ST_SimplifyPreserveTopology` (`tolerance`, degrees, default 0.002, about 200 m) and rounded to `precision` decimal digits (default 5, about 1 m).
- Each feature carries the latest population row per province (`DISTINCT ON`, ordered by `statistical_year` and then `source_id`, both descending) and `label_point` from `ST_PointOnSurface`, which always lies inside the province.
- Area is the statistical `area_km2`. `ST_Area` is used only for checks. For seven provinces the two differ by more than 2%, and for 25 units by less than 1%. Hưng Yên and Vĩnh Long are between 1% and 2%. The cause is not verified. See `docs/data_sources.md`.

## Ranking and statistics queries

- A year is always resolved to a concrete value before a query runs. Without a `year` parameter the latest imported year is used. An unknown year returns 404 `not_found`.
- Each province contributes one row per year. If several sources exist for the same province and year, the row with the highest `source_id` is picked (`DISTINCT ON`).
- `population_rank` and `density_rank` use `rank()` over all provinces in that year, before any search or filter. A province keeps the same rank whatever the list shows.
- `national_density` is total population divided by total area. It is not the mean of province densities.
- Median uses `percentile_cont(0.5)`. Min, max and mean use plain aggregates.
- Null values sort last in every direction.

## Decision support scoring

Scoring is computed in Python (`backend/app/services/scoring.py`) from the same year-resolved rows as the rankings. No table stores scores.

- Each indicator is min-max scaled to 0–100 across all provinces of the resolved year: `(value − min) / (max − min) × 100`. The national min and max are returned with the response so the calculation can be checked by hand.
- If all values are equal, or only one value exists, every score is 0.
- A null indicator value gives a null score and a null composite. The province ranks last.
- `Score = Σ weight × IndicatorScore`. Weights are `population_weight` and `density_weight`, each in [0, 1], and must sum to 1 within 1e-6. Default is 0.5 and 0.5.
- `compare` uses the national scale, not a rescale over the selected provinces, so a province has the same score and rank in both views.
- Ranks use competition ranking: equal scores share a rank and the next rank is skipped.
- Adding an indicator (industrial zones, worker demand, housing supply, accessibility) means adding one entry to `INDICATORS`, one weight field in `ScoreWeights`, and one column source in the population subquery or a new table keyed by `province_code`.
