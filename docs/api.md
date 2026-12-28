# API reference

Base URL: `http://localhost:8010/api/v1`. Interactive reference (generated from the code): `http://localhost:8010/docs`.

The system covers one province, Đồng Nai (`province_code` 75, 95 communes and wards, 2025 structure). Every example below was run against the imported data. Response bodies are shortened with `…`.

## Conventions

- **Units.** Population in persons, area in km², density in persons/km², road length in km, distance in metres.
- **Paginated lists** return `items`, `total`, `page`, `page_size`. `page` starts at 1.
- **Errors** share one shape:

```json
{"error": {"code": "not_found", "message": "Commune 00000 not found", "details": null}}
```

| HTTP status | `error.code` | When |
|---|---|---|
| 404 | `not_found` | Unknown code, id or route |
| 405 | `method_not_allowed` | Wrong method on a known route |
| 413 | `payload_too_large` | Upload above 20 MB |
| 422 | `validation_error` | Bad parameter or body. `details` lists each problem with its `location`, `message` and `type` |
| 503 | `database_unavailable` | The database cannot be reached |

- **Access.** Every endpoint is public and none changes data. There is no sign-in.

## Endpoint index

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service and database status |
| GET | `/search` | Search communes, points of interest, companies and roads |
| GET | `/map/layers` | Record count, year and last update of each map dataset |
| GET | `/communes`, `/communes/{commune_code}` | Communes and wards |
| GET | `/communes/{commune_code}/statistics` | Counts and figures of one commune |
| GET | `/geojson/provinces`, `/geojson/communes` | Boundaries |
| GET | `/geojson/pois`, `/geojson/companies` | Point layers with filters |
| GET | `/tiles/roads/{z}/{x}/{y}.pbf` | Road vector tiles |
| GET | `/pois`, `/pois/{id}` | Points of interest |
| GET | `/companies`, `/companies/{id}` | Companies |
| GET | `/roads/{id}` | One road segment |
| GET | `/parks`, `/parks/{park_code}`, `/geojson/parks` | Industrial parks |
| GET | `/analytics/overview` | Dashboard figures |
| GET | `/analytics/population`, `/analytics/poi`, `/analytics/business` | Analysis pages |
| POST | `/analytics/compare` | Compare 2 to 5 communes |
| POST | `/spatial/buffer`, `/spatial/density`, `/spatial/market-gap`, `/spatial/isochrone`, `/spatial/route` | Spatial analysis |
| GET | `/spatial/target-groups`, `/spatial/market-gap/validation` | Business groups of the gap score, check against real chains |
| GET | `/communes/{commune_code}/grid` | 250 m grid (pilot commune) |
| GET | `/communes/{commune_code}/suggestions` | Up to five places to visit first inside one commune |
| GET | `/datasets`, `/datasets/{id}/quality`, `/datasets/{id}/history` | Catalog, quality, import history |
| GET | `/quality` | Import data quality checks |
| GET | `/data-sources` | Every registered data source with provenance |

## GET /health

Returns `ok` when the database answers, `degraded` otherwise. The HTTP status is 200 in both cases.

```bash
curl -s http://localhost:8010/api/v1/health
```

## GET /search

Parameters: `q` (1 to 100 characters, accent-insensitive, `%` and `_` are literal), `types` (repeat for several: `commune`, `poi`, `company`, `road`; default all). At most 8 results per type. Roads are grouped by name and carry the centroid. Each item has `type`, `id`, `name`, `subtitle` and `point`.

```bash
curl -s "http://localhost:8010/api/v1/search?q=bien%20hoa&types=commune"
```

```json
{"query":"bien hoa","items":[{"type":"commune","id":"26068","name":"Biên Hoà","subtitle":"ward","point":{"lat":10.934,"lng":106.803}}]}
```

## GET /map/layers

One item per dataset (`boundaries`, `roads`, `pois`, `population`, `companies`, `parks`, `housing`) with `records`, `year` and `updated`.

## Communes

`GET /communes` lists the 95 communes and wards (`q`, `sort` = `code`, `name`, `density`, `page`, `page_size` up to 500). `GET /communes/{commune_code}` returns one with its sources. Population is a WorldPop estimate.

`GET /communes/{commune_code}/statistics` returns the figures the map panel and the comparison use: `population`, `population_year`, `area_km2`, `density`, `poi_counts` (by group), `poi_total`, `company_counts` (by industry), `company_total`, `companies_per_km2`, `companies_per_1000_people` (null without population), `road_km` (by class), `road_km_total`, `parks` and `medians` (the median of the 95 communes for `population`, `density`, `pois_per_km2`, `companies_per_km2` and `road_km_per_km2`). An unknown commune returns 404.

```bash
curl -s http://localhost:8010/api/v1/communes/26020/statistics
```

## Points of interest, companies and roads

### GET /pois and GET /pois/{id}

Parameters: `category` (`commercial`, `healthcare`, `education`, `transportation`, `financial`, `food`, `accommodation`, `public_services`, `religion`, `industrial`), `commune`, `q`, `bbox` (`minLng,minLat,maxLng,maxLat`), `source` (data source id), `park`, `page`, `page_size` (at most 500). An item carries `commune_name`, `source_name`, `source_url`, `source_date`, `verified_at`, `edited_at` and. A malformed or unordered `bbox` returns 422.

```bash
curl -s "http://localhost:8010/api/v1/pois?category=education&page_size=3"
```

### GET /companies and GET /companies/{id}

Parameters: `industry` (`manufacturing`, `logistics`, `retail`, `construction`, `real_estate`, `food_beverage`, `it`, `industrial_infrastructure`, `other_services`, `unknown`), `location_type` (`headquarters`, `operating_site`, `unknown`), `park`, `commune`, `q`, `source`, `bbox`, `page`, `page_size`. `address` and `tax_code` are null where the source has none; the interface shows a dash. `location_precision` is `exact`, `address` or `park`; for `park` the point is the industrial park, not the factory. `origin` is `manual` (official list), `osm` or `admin`.

```bash
curl -s "http://localhost:8010/api/v1/companies?industry=manufacturing&page_size=3"
```

### GET /roads/{id}

One road segment: `name`, `ref`, `road_class` (`national`, `provincial`, `inter_commune`, `local`, `alley`), `highway`, `length_m`, the communes it crosses, the source and `centroid`. The `id` is the feature id in the road tiles.

### GET /tiles/roads/{z}/{x}/{y}.pbf

Mapbox vector tile, layer `roads`, properties `name` and `road_class`, feature id = road id. The classes in a tile depend on the zoom: below 10 national, below 12 plus provincial, below 13 plus inter-commune, below 14 plus local, from 14 alleys too. Returns 204 for an empty tile and 422 outside the grid. Cached for a day.

### GET /geojson/pois and GET /geojson/companies

Point feature collections. `/geojson/pois` accepts `category`, `commune`, `bbox`. `/geojson/companies` accepts `industry`, `commune`, `location_type`, `bbox`.

## Analytics

### GET /analytics/overview

`kpis` (`population`, `population_year`, `communes`, `area_km2`, `pois`, `companies`, `road_km`), `top_population` and `top_density` (10 communes), `poi_groups`, `industries` and `insights` (computed, each with a `key`, `value` and a `link` to the page that explains it). Totals equal the table counts.

### GET /analytics/population

Filters: `year` (only years that exist, otherwise 404), `unit_type` (`ward`, `commune`, `special_zone`), `min_density`, `max_density`, `min_population`, `max_population`. Returns `total_population`, `average_density`, `units`, `highest_population`, `highest_density`, `rows` (with `population_rank` and `density_rank` computed over all communes before filtering), `by_unit_type` and.

### GET /analytics/poi

Filters: `group`, `commune`, `source`. Returns `total`, `groups`, `matrix` (one row per commune: `total`, `counts` by group, `per_km2`) and `sources`.

### GET /analytics/business

Filters: `industry`, `commune`, `location_type`. Returns `total`, `communes_covered`, `industries`, `matrix`, `top_by_count`, `top_by_density` and `location_types`.

### POST /analytics/compare

Body `{"communes": ["26020", "26041"]}` with 2 to 5 different codes. Fewer, more, a duplicate or an unknown code is rejected (422 or 404). Returns the figures of each commune and `insights`; an insight appears only when at least two communes have a value and the values differ.

```bash
curl -s -X POST http://localhost:8010/api/v1/analytics/compare \
  -H "Content-Type: application/json" -d '{"communes":["26020","26041"]}'
```

## Spatial analysis

### POST /spatial/buffer

Body: `center` (exactly one of `point` `{lat,lng}`, `poi_id`, `company_id`, `park_code`) and `radius_km` (1, 3, 5 or 10). The centre must lie inside Đồng Nai (422 otherwise). Distances are straight-line (PostGIS geography). The response has the buffer `polygon`, the points of interest and companies inside it (counts by group and the nearest 1,000 of each), the intersecting communes with `area_share`, `center_commune` (the commune that contains the centre, or null), `near_road` (the nearest named road, or null), and `estimated_population`. `population_method` is `area_weighted`: each commune's population times the share of its area inside the buffer, which assumes people are spread evenly. The figure is an estimate and the interface shows it with "≈".

```bash
curl -s -X POST http://localhost:8010/api/v1/spatial/buffer \
  -H "Content-Type: application/json" -d '{"center":{"park_code":"<code from /parks>"},"radius_km":3}'
```

### POST /spatial/density

Body `{"metric": "population" | "poi" | "business", "group"?, "industry"?}`. Returns `rows` (value per km² for each commune, highest first), five quantile `breaks` and the `unit`.

### POST /spatial/market-gap

Body `{"target_groups": ["cafe"], "weights": {"population": 0.4, "accessibility": 0.3, "competition": 0.3}}`. The groups come from `GET /spatial/target-groups`; an unknown code returns 422. The weights default to those values and must sum to 1, otherwise 422. Each commune gets three inputs: population density, kilometres of national, provincial and inter-commune road per km², and existing target points per 10,000 people (inverted). Each input is min-max scaled to 0 to 100 across the ranked communes. The score is the weighted sum. A screening score, not a revenue forecast.

Optional `customer` (`resident`, `worker`, `student`, `traveller`; default `resident`) replaces population density with companies, education points or transport points per km². Each row carries the input in `customer_value`; `population_score` is always the score of the chosen input.

Communes without a population figure or with fewer than 100 points of interest are not ranked and do not affect the scaling. They are listed in `insufficient` with `poi_total` and `reason` (`no_population` or `few_pois`).

Each row also has `top5_count`, `scenarios`, `best_rank` and `worst_rank`: the score is ranked again under seven weightings (the chosen one, and each weight times 0.8 or 1.2, rescaled to sum to 1).

### GET /spatial/target-groups

The 12 business groups with `code`, `label` and `count`. A group joins every spelling of one kind of place in the two sources (for example `tạp hóa`, `tạp hoá`, `convenience`, `supermarket`).

### GET /spatial/market-gap/validation

Compares the score with the location of real chain stores. For each chain: `stores`, the number of communes with a store, and the share of stores inside the top 10 and top 20 communes ranked by the model, by population density, by total population, by the model without the competition input (`no_competition`), and expected at random. The stores of the chain itself are left out of the competition input. Method and results are in `docs/data_sources.md`, section 10.

### POST /spatial/isochrone

Body: `center` (as for the buffer) and `mode` (`walk` or `motorbike`). Returns three bands (5, 10 and 15 minutes), each with `polygon`, area, `estimated_population` (area-weighted) and the counts of points of interest and companies. Returns 422 when the centre is outside Đồng Nai or has no usable road within 300 m. Speeds are assumptions, see `docs/data_sources.md`, section 10.

```bash
curl -s -X POST http://localhost:8010/api/v1/spatial/isochrone \
  -H "Content-Type: application/json" -d '{"center":{"point":{"lat":10.95,"lng":106.85}},"mode":"motorbike"}'
```

### POST /spatial/route

Body: `start` and `end` (each `lat`, `lng`) and `mode` (`walk` or `motorbike`). Returns the fastest way on the OpenStreetMap roads of the province: `distance_m`, `straight_m`, `access_m` (the way from both places to their nearest road, at walking speed), `minutes`, `line` (GeoJSON LineString) and `steps` (`name` or null, `road_class`, `distance_m`). Returns 422 when a place is outside Đồng Nai, has no usable road within 300 m, or when no road joins the two places inside the province.

```bash
curl -s -X POST http://localhost:8010/api/v1/spatial/route \
  -H "Content-Type: application/json" -d '{"start":{"lat":10.95,"lng":106.85},"end":{"lat":10.93,"lng":107.24},"mode":"motorbike"}'
```

### GET /communes/{commune_code}/suggestions

Query `group` (a target group code). Returns up to five `sites` at least 400 m apart, each with `rank`, `point`, `road_name`, `road_class`, `score`, the three input scores, `attractors`, `companies`, `existing`, `poi_total` and `road_m`, plus `candidates` (places compared) and `insufficient` (true when the commune has fewer than 100 points of interest; `sites` is then empty). Scores compare places inside one commune only. An unknown commune returns 404, an unknown group 422. The method is in `docs/data_sources.md`, section 10.

### GET /communes/{commune_code}/grid

Query `group` (a target group code). Returns the 250 m cells of a pilot commune (only Trấn Biên, `26041`; other communes return 404): `polygon`, `centre`, estimated `population`, `poi_total`, `existing_500m` (points of the group within 500 m of the cell centre), `road_m` (distance to the nearest inter-commune or larger road), `school_m` (distance to the nearest education point), `score` and `rank`. Cells with fewer than 10 residents have no score.

## Datasets

### GET /datasets

Seven datasets (`boundaries`, `roads`, `pois`, `population`, `companies`, `parks`, `housing`; `housing` also lists the sources of the rent band and the worker total): `records`, `sources`, `source_urls`, `year`, `updated`, `coverage` and `status`.

### GET /datasets/{id}/quality

Computed on request:

| Metric | Formula |
|---|---|
| `completeness` | rows with every required field / rows |
| `coordinate_validity` | rows with valid geometry inside the Vietnam bounds / rows |
| `geographic_coverage` | rows inside the Đồng Nai boundary (roads: with a commune) / rows |
| `duplicate_rate` | rows with the same folded name within 50 m of an earlier row / rows (points of interest and companies) |
| `verification_rate` | rows verified by an administrator / rows (points of interest and companies) |

A metric that does not apply returns `value` null. `optional_fields` gives the fill rate of fields such as road name or company address.

### GET /datasets/{id}/history

Import runs from `etl_runs` for that dataset, newest first: `status`, `rows_ok`, `rows_failed`, `file_name`, `user_email`, `message`.

## Worker housing extension (Task 20)

The pages under "Mở rộng" (`/extension/housing`, `/extension/scoring`) and the housing layer of the map use these endpoints. They are public. The model is a screening tool, not an investment appraisal.

### Housing projects, rents and worker totals

Every row carries a `source` object and `notes`.

```bash
curl -s "http://localhost:8010/api/v1/housing-projects?province=75&status=operating"
curl -s "http://localhost:8010/api/v1/rental-prices?province=75"
curl -s "http://localhost:8010/api/v1/province-workers?province=75"
curl -s "http://localhost:8010/api/v1/housing-stock?province=75"
curl -s "http://localhost:8010/api/v1/geojson/housing?province=75"
```

The housing project list has `status` filtering; the geojson route needs `province`. `/housing-stock` returns province-level figures on where workers live: `category` is one of `rental_rooms`, `rental_room_places`, `social_housing_persons`, `own_home_share`, `social_housing_units_completed`, `social_housing_unmet`, with `year`, `value`, `unit` (`rooms`, `persons`, `share`, `units`) and `source`. These figures have no location and do not enter `/demand`. Rows come from `housing_projects.csv`, `rental_prices.csv`, `province_workers.csv` and `housing_stock.csv`; only Đồng Nai rows are loaded by `python -m app.etl import` or `python -m app.etl housing`.

### GET /demand

Workers, demand, supply and gap per park of Đồng Nai, and the gap allocated to each commune.

```bash
curl -s "http://localhost:8010/api/v1/demand?r=0.6&T=30&persons_per_unit=2.5"
curl -s "http://localhost:8010/api/v1/demand?workers=120000&m=0.5"
```

The first call returns `status` `ok`, `workers_total` 1200000, 37 parks, `total_demand` 360000 and `total_gap` 340177.

| Parameter | Range | Default | Meaning |
|---|---|---|---|
| `r` | 0 to 1 | 0.6 | Share of out-of-province workers who rent |
| `T` | above 0, up to 100 | 30 | Distance threshold in km |
| `k` | 1 to 3 | measured | Road tortuosity factor. Omitted: the measured value from WeMap road routes, or 1.3 when none exists. Given: a user override |
| `persons_per_unit` | above 0, up to 10 | 2.5 | Persons per housing unit |
| `m` | 0 to 1 | 0.5 | Out-of-province share. The Đồng Nai default is the sourced lower bound 0.5; 0.72 (Bắc Ninh) applies only when a province has no sourced share |
| `workers` | above 0 | sourced total | Worker total override |

Model: `W_k = W_p * A_k * o_k / sum(A_j * o_j)`, `D_k = W_k * m * r`, `G_k = max(0, D_k - S_k)`, and the gap of park `k` goes to commune `i` with weight `g(t) = max(0, 1 - t * k / T)` normalised over the communes. A park with a gap and no commune inside `T` is listed in `unallocated_parks`. The sum of allocated gap never exceeds the total gap.

The response has `status` (`ok`, `no verified data` or `no parks`), `message`, `workers_total`, `workers_level`, `workers_source`, `share_origin`, `assumptions` (each with `level` and `origin`), `parks`, `communes`, `unallocated_parks`, `total_demand`, `total_supply`, `total_gap` and `total_allocated`. When no verified worker total exists and none is supplied, `status` is `no verified data`, `message` says why and the numbers are empty. Out-of-range parameters return 422.

### POST /score

Preliminary screening score for each of the 95 communes and wards of Đồng Nai. It is not an investment feasibility assessment.

```bash
curl -s -X POST http://localhost:8010/api/v1/score \
  -H "Content-Type: application/json" \
  -d '{"top_n": 5, "weights": {"allocated_gap": 30, "access": 15, "labour_pool": 20, "rent": 10, "competition": 15}, "scenario": {"r": 0.6, "T": 30, "persons_per_unit": 2.5}}'
```

| Field | Notes |
|---|---|
| `weights` | Any non-negative numbers. They are rescaled to sum to 1 and the response returns the rescaled values. All zero or a negative value returns 422. Default 30, 15, 20, 10, 15, 10 (team choice, not sourced) |
| `scenario` | `r`, `T`, `persons_per_unit`, optional `k`, `m` and `workers` (a number). Same ranges as `/demand`. Omit `k` (or send `null`) to use the measured road factor |
| `top_n` | 1 to 400, default 10 |
| `commune` | Returns that commune as `selected` even when outside the top N |

Each item has `rank`, `score` (0 to 100), `missing` and one `criteria` entry per criterion with `raw`, `scaled`, `weight`, `contribution`, `no_spread` and `missing`. The contributions add up to the score. Criteria are scaled with the 5th and 95th percentile over all scored communes, clipped to 0 to 100. The response also has `total` (communes scored) and `histogram`, the count of communes per 5-point score band (20 bins). Competing supply is inverted (lower is better). A criterion with no spread scores 50 and is marked `no_spread`. A commune missing a criterion has its weights renormalised over the other criteria.

### GET /communes/{commune_code}/breakdown

The `selected` entry of `/score` for one commune with the default weights and scenario. Returns 404 for an unknown commune code.

```bash
curl -s http://localhost:8010/api/v1/communes/25195/breakdown
```

### POST /sensitivity

Moves each weight by plus and minus 10 points, rescales the others, and reports the new score, the change, the rank and whether the commune stays in the top N.

```bash
curl -s -X POST http://localhost:8010/api/v1/sensitivity \
  -H "Content-Type: application/json" \
  -d '{"commune": "25195", "top_n": 10}'
```

The body is the `/score` body with `commune` required. Directions are `minus` and `plus`. An unknown commune returns 404.

### GET /communes/{commune_code}/nearest-park

The industrial park nearest to a commune or ward by straight-line distance, with both representative points. The browser asks the WeMap route API for the road between them. Parks are limited to 120 km, the same radius as `commune_access`.

```bash
curl -s "http://localhost:8010/api/v1/communes/25210/nearest-park"
```

The response has `commune_code`, `commune_name`, `park_code`, `park_name`, `straight_m`, `commune` and `park` (each `lat`, `lng`). A commune with no park inside 120 km, or an unknown code, returns `404`.

## Other endpoints

- `GET /quality` returns the import checks (`scope`, `status` filters).
- `GET /data-sources` lists every registered source with provenance.
- `GET /parks`, `GET /parks/{park_code}`, `GET /geojson/parks?province=75` return the industrial parks.
- `GET /geojson/provinces` and `GET /geojson/communes?province=75` return boundaries.
