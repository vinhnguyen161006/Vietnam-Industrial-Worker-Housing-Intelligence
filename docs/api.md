# API reference

Base URL: `http://localhost:8010/api/v1`. Interactive reference (generated from the code): `http://localhost:8010/docs`.

The system covers one province, Đồng Nai (`province_code` 75, 95 communes and wards, 2025 structure). Every request example below was run against the imported data. Response bodies are shortened with `…`.

## Conventions

- **Units.** Population in persons, area in km², density in persons/km².
- **Paginated lists** return `items`, `total`, `page`, `page_size`. `page` starts at 1.
- **Errors** share one shape:

```json
{"error": {"code": "not_found", "message": "Commune 00000 not found", "details": null}}
```

| HTTP status | `error.code` | When |
|---|---|---|
| 404 | `not_found` | Unknown province or commune code, unknown route |
| 405 | `method_not_allowed` | Wrong method on a known route |
| 422 | `validation_error` | Bad parameter or body. `details` lists each problem with its `location`, `message` and `type` |
| 503 | `database_unavailable` | The database cannot be reached |

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service and database status |
| GET | `/geojson/provinces` | Province boundary as a GeoJSON FeatureCollection (one feature, Đồng Nai) |
| GET | `/data-sources` | Every registered data source with provenance |
| GET | `/communes` | Paginated list of the 95 communes and wards, filter by `q` |
| GET | `/communes/{commune_code}` | One commune or ward with its sources and label point |
| GET | `/geojson/communes` | Commune boundaries of one province as a GeoJSON FeatureCollection |
| GET | `/quality` | Import data quality checks, filter by `scope` and `status` |
| GET | `/parks` | Paginated industrial parks, filter by `province` and `status` |
| GET | `/parks/{park_code}` | One industrial park with its source |
| GET | `/housing-projects` | Housing projects, filter by `province` and `status` |
| GET | `/rental-prices` | Rent bands by province |
| GET | `/province-workers` | Sourced worker totals and out-of-province shares |
| GET | `/geojson/parks` | Parks of one locality as point features |
| GET | `/geojson/housing` | Housing projects of one locality as point features |
| GET | `/demand` | Park workers, demand, supply, gap and the gap allocated to communes |
| POST | `/score` | Scores of the 95 communes and wards of Đồng Nai |
| GET | `/communes/{commune_code}/breakdown` | One commune score criterion by criterion |
| POST | `/sensitivity` | Score and rank change for each weight moved by 10 points |

## GET /health

Returns `ok` when the database answers, `degraded` otherwise. The HTTP status is 200 in both cases.

```bash
curl -s http://localhost:8010/api/v1/health
```

```json
{"status":"ok","database":"ok","postgis_version":"3.5 USE_GEOS=1 USE_PROJ=1 USE_STATS=1"}
```

## GET /geojson/provinces

Returns a FeatureCollection with one MultiPolygon feature, the boundary of Đồng Nai. Each feature carries `province_code`, `province_name`, `unit_type`, population and density.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `tolerance` | float | 0.002 | 0 to 0.05 degrees. Simplification tolerance |
| `precision` | int | 5 | 3 to 7 decimal digits per coordinate |

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/geojson/provinces?tolerance=0.01"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/geojson/provinces?tolerance=5"
```

The first call returns `200`. The second returns `422` with `location` `["query","tolerance"]`.

## GET /communes

Paginated list of the 95 communes and wards of Đồng Nai in the 2025 structure. Commune population is a WorldPop estimate (level C); `population_status` is `loaded` for every commune.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `province` | string | none | Two digits. Unknown code returns 404 |
| `q` | string | none | Up to 100 characters. Matches name (accent-insensitive) or code |
| `page` | int | 1 | At least 1 |
| `page_size` | int | 50 | 1 to 500 |
| `sort` | string | `code` | `code`, `name`, or `density` (population per km² of GIS area, highest first; communes without population last) |

```bash
curl -s "http://localhost:8010/api/v1/communes?province=75&page_size=1"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/communes?province=99"
```

The first call returns `total` 95 with one item (`commune_code` 25195, `unit_type` `ward`, `population` 93445, `population_status` `loaded`). The second returns `404`.

## GET /communes/{commune_code}

One commune or ward, with `label_point`, `population_source` (null when no population is loaded) and `geometry_source`.

```bash
curl -s "http://localhost:8010/api/v1/communes/25210"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/communes/123"
```

The first call returns `200`. The second returns `422` (code must be five digits). An unknown five-digit code returns `404`.

## GET /communes/{commune_code}/nearest-park

The industrial park nearest to a commune or ward by straight-line distance, with both representative points. The browser asks the WeMap route API for the road between them. Parks are limited to 120 km, the same radius as `commune_access`.

```bash
curl -s "http://localhost:8010/api/v1/communes/25210/nearest-park"
```

The response has `commune_code`, `commune_name`, `park_code`, `park_name`, `straight_m`, `commune` and `park` (each `lat`, `lng`). A commune with no park inside 120 km, or an unknown code, returns `404`.

## GET /geojson/communes

Commune boundaries of one province as a FeatureCollection. `province` is required.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/geojson/communes?province=75"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/geojson/communes"
```

The first call returns `200`. The second returns `422`.

## GET /quality

Results of the last import checks. `scope` filters by `province:75`.

```bash
curl -s "http://localhost:8010/api/v1/quality?scope=province:75"
```

Returns `commune_count` (pass, observed 95), `population_reconciliation`, `park_count`, `park_inside_province`, `park_overlap`, `housing_inside_province` and the missing-location checks.

`status` (`pass`, `warn` or `fail`) filters by result. An unknown status returns 422.

## GET /data-sources

Every registered source with its provenance fields. Use it to show where each dataset came from.

```bash
curl -s http://localhost:8010/api/v1/data-sources
```

```json
[{"id":1,"source_name":"Vietnam province boundaries (GIS dataset, thanglequoc/vietnamese-provinces-database)","publisher":"…","source_url":"https://github.com/thanglequoc/vietnamese-provinces-database","statistical_year":2025,"administrative_version":"2025-07-01","data_status":"derived","collection_date":"…","data_description":"…","file_format":"…","license":"…","notes":"…"}]
```

`data_status` is one of `official`, `derived` or `mock`.

## Industrial parks, housing and rents

Every row carries `confidence_level`, a `source` object and `notes`.

```bash
curl -s "http://localhost:8010/api/v1/parks?province=75&page_size=1"
curl -s "http://localhost:8010/api/v1/parks/75-01"
curl -s "http://localhost:8010/api/v1/housing-projects?province=75&status=operating"
curl -s "http://localhost:8010/api/v1/rental-prices?province=75"
curl -s "http://localhost:8010/api/v1/province-workers?province=75"
curl -s "http://localhost:8010/api/v1/geojson/parks?province=75"
curl -s "http://localhost:8010/api/v1/geojson/housing?province=75"
```

The first call returns the park `75-01` (Lộc An - Bình Sơn, `area_ha` 497.77, `occupancy` 0.7395, `confidence_level` B) with `total` 33. Parks come from `industrial_parks.csv` (the official Đồng Nai table, located through OpenStreetMap) and `industrial_parks_osm.csv` (OpenStreetMap). Parks without a stored coordinate are not imported and are reported by the `park_missing_location` quality check. An unknown `park_code` returns 404.

## GET /demand

Workers, demand, supply and gap per park of Đồng Nai, and the gap allocated to each commune.

```bash
curl -s "http://localhost:8010/api/v1/demand?r=0.6&T=30&persons_per_unit=2.5"
curl -s "http://localhost:8010/api/v1/demand?workers=120000&m=0.5"
```

The first call returns `status` `ok`, `workers_total` 730000 (`workers_level` C), 33 parks, `total_demand` 315360 and `total_gap` 312205.

| Parameter | Range | Default | Meaning |
|---|---|---|---|
| `r` | 0 to 1 | 0.6 | Share of out-of-province workers who rent (level D) |
| `T` | above 0, up to 100 | 30 | Distance threshold in km (level D) |
| `k` | 1 to 3 | measured | Road tortuosity factor. Omitted: the measured value from WeMap road routes (level C, `road_calibration`), or 1.3 (level D) when none exists. Given: a user override (level D) |
| `persons_per_unit` | above 0, up to 10 | 2.5 | Persons per housing unit (level D) |
| `m` | 0 to 1 | 0.72 | Out-of-province share. Đồng Nai has no sourced share, so the default is the 0.72 derived for Bắc Ninh industrial parks, labelled level D |
| `workers` | above 0 | sourced total | Worker total override (level D) |

Model: `W_k = W_p * A_k * o_k / sum(A_j * o_j)`, `D_k = W_k * m * r`, `G_k = max(0, D_k - S_k)`, and the gap of park `k` goes to commune `i` with weight `g(t) = max(0, 1 - t * k / T)` normalised over the communes. A park with a gap and no commune inside `T` is listed in `unallocated_parks`. The sum of allocated gap never exceeds the total gap.

The response has `status` (`ok`, `no verified data` or `no parks`), `message`, `workers_total`, `workers_level`, `workers_source`, `share_origin`, `assumptions` (each with `level` and `origin`), `parks`, `communes`, `unallocated_parks`, `total_demand`, `total_supply`, `total_gap` and `total_allocated`. When no verified worker total exists and none is supplied, `status` is `no verified data`, `message` says why and the numbers are empty. Out-of-range parameters return 422.

## POST /score

Preliminary screening score for each of the 95 communes and wards of Đồng Nai. It is not an investment feasibility assessment.

```bash
curl -s -X POST http://localhost:8010/api/v1/score \
  -H "Content-Type: application/json" \
  -d '{"top_n": 5, "weights": {"allocated_gap": 30, "access": 15, "labour_pool": 20, "rent": 10, "competition": 15, "confidence": 10}, "scenario": {"r": 0.6, "T": 30, "persons_per_unit": 2.5}}'
```

| Field | Notes |
|---|---|
| `weights` | Any non-negative numbers. They are rescaled to sum to 1 and the response returns the rescaled values. All zero or a negative value returns 422. Default 30, 15, 20, 10, 15, 10 (team choice, not sourced) |
| `scenario` | `r`, `T`, `persons_per_unit`, optional `k`, `m` and `workers` (a number). Same ranges as `/demand`. Omit `k` (or send `null`) to use the measured road factor |
| `top_n` | 1 to 400, default 10 |
| `commune` | Returns that commune as `selected` even when outside the top N |

Each item has `rank`, `score` (0 to 100), `confidence` (0.25 to 1), `missing` and one `criteria` entry per criterion with `raw`, `scaled`, `weight`, `contribution`, `no_spread` and `missing`. The contributions add up to the score. Criteria are scaled with the 5th and 95th percentile over all scored communes, clipped to 0 to 100. The response also has `total` (communes scored) and `histogram`, the count of communes per 5-point score band (20 bins). Competing supply is inverted (lower is better). A criterion with no spread scores 50 and is marked `no_spread`. A commune missing a criterion has its weights renormalised over the other criteria.

## GET /communes/{commune_code}/breakdown

The `selected` entry of `/score` for one commune with the default weights and scenario. Returns 404 for an unknown commune code.

```bash
curl -s http://localhost:8010/api/v1/communes/25195/breakdown
```

## POST /sensitivity

Moves each weight by plus and minus 10 points, rescales the others, and reports the new score, the change, the rank and whether the commune stays in the top N.

```bash
curl -s -X POST http://localhost:8010/api/v1/sensitivity \
  -H "Content-Type: application/json" \
  -d '{"commune": "25195", "top_n": 10}'
```

The body is the `/score` body with `commune` required. Directions are `minus` and `plus`. An unknown commune returns 404.

## POST /auth/google

Exchanges a Google ID token (from Google Identity Services) for an API token. The server checks the signature, the audience (`GOOGLE_CLIENT_ID`) and `email_verified`, creates or updates the row in `users`, and returns an HS256 JWT valid for `JWT_TTL_HOURS` (default 168). An invalid credential returns 401. A server without `GOOGLE_CLIENT_ID` and `JWT_SECRET` returns 503.

```bash
curl -s -X POST http://localhost:8010/api/v1/auth/google \
  -H "Content-Type: application/json" \
  -d '{"credential": "<google id token>"}'
```

The response holds `access_token`, `token_type` and `user` (`email`, `name`, `picture`).

## GET /auth/me

Returns the user of the token, or 401 when the token is missing, expired or forged.

```bash
curl -s http://localhost:8010/api/v1/auth/me -H "Authorization: Bearer <access_token>"
```

Only the web interface hides the Phân tích and Chấm điểm tabs from signed-out visitors. Every data endpoint stays public.

## Đồng Nai market layers

All of these cover the focus province only (`focus_province`, default 75).

### GET /tiles/roads/{z}/{x}/{y}.pbf

Mapbox vector tile, layer `roads`, properties `name` and `road_class` (`major`, `secondary`, `street`, `alley`). Returns 204 for an empty tile and 422 for `z` outside 0 to 22 or `x`, `y` outside the grid. Cached for a day.

```bash
curl -s -o tile.pbf -w "%{http_code} %{size_download}\n" http://localhost:8010/api/v1/tiles/roads/14/13054/7692.pbf
```

### GET /pois

Parameters: `category` (education, health, finance, food, shopping, accommodation, public, religion, transport, leisure), `commune` (five digits), `q` (name, accent-insensitive), `page`, `page_size` (at most 500).

```bash
curl -s "http://localhost:8010/api/v1/pois?category=health&page_size=5"
```

### GET /companies

Parameters: `park` (park code), `commune`, `q`, `page`, `page_size`. Each item has `origin` (`manual` or `osm`) and `location_precision` (`exact`, `address`, `park`).

```bash
curl -s "http://localhost:8010/api/v1/companies?q=amata&page_size=5"
```

### GET /geojson/pois and GET /geojson/companies

Point feature collections for the whole province. `/geojson/pois` accepts `category`.

```bash
curl -s "http://localhost:8010/api/v1/geojson/pois?category=finance"
```

### GET /communes/{commune_code}/market and GET /market/summary

Market profile of one commune or of the whole province: `population`, `area_km2`, `density`, `poi_counts` (by category), `poi_total`, `companies`, `parks` and `road_km` (by class). A commune outside the focus province returns 404.

```bash
curl -s http://localhost:8010/api/v1/market/summary
```
