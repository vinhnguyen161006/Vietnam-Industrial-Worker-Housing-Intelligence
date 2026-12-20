# API reference

Base URL: `http://localhost:8010/api/v1`. Interactive reference (generated from the code): `http://localhost:8010/docs`.

Every request example below was run against the imported 2025 data. Response bodies are shortened with `…`.

## Conventions

- **Units.** Population in persons, area in km², density in persons/km². National figures use the same units.
- **Years.** Population endpoints take `year`. Without it the latest imported year is used. An unknown year returns 404.
- **Paginated lists** return `items`, `total`, `page`, `page_size`. `page` starts at 1.
- **Dataset metadata.** Population, ranking, statistics, overview and decision-support responses include `meta`: `statistical_year`, `administrative_version`, `units`, `sources` and `has_mock_data`.
- **Errors** share one shape:

```json
{"error": {"code": "not_found", "message": "Province 99 not found", "details": null}}
```

| HTTP status | `error.code` | When |
|---|---|---|
| 404 | `not_found` | Unknown province code, unknown year, unknown route |
| 405 | `method_not_allowed` | Wrong method on a known route |
| 422 | `validation_error` | Bad parameter or body. `details` lists each problem with its `location`, `message` and `type` |
| 503 | `database_unavailable` | The database cannot be reached |

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service and database status |
| GET | `/provinces` | Paginated list of the 34 units with latest population |
| GET | `/provinces/{province_code}` | One unit with ranks, label point and sources |
| GET | `/geojson/provinces` | Boundaries as a GeoJSON FeatureCollection |
| GET | `/population` | Filtered, sorted, paginated population table |
| GET | `/population/rankings` | Top or bottom N provinces by one metric |
| GET | `/population/statistics` | National totals and min, median, mean, max |
| GET | `/dashboard/overview` | Headline national KPIs (no page uses it since the three-tab redesign) |
| GET | `/decision-support/rankings` | Preliminary screening scores for all provinces (Task 5 model, no page) |
| POST | `/decision-support/compare` | Scores for 2 to 5 selected provinces |
| GET | `/data-sources` | Every registered data source with provenance |
| GET | `/communes` | Paginated list of the 3,321 communes and wards, filter by `province` and `q` |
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
| POST | `/score` | Commune scores for the 308 communes of the three localities |
| GET | `/communes/{commune_code}/breakdown` | One commune score criterion by criterion |
| POST | `/score/provinces` | Per-province mean, median and top-100 count of commune scores |
| POST | `/sensitivity` | Score and rank change for each weight moved by 10 points |

## GET /health

Returns `ok` when the database answers, `degraded` otherwise. The HTTP status is 200 in both cases.

```bash
curl -s http://localhost:8010/api/v1/health
```

```json
{"status":"ok","database":"ok","postgis_version":"3.5 USE_GEOS=1 USE_PROJ=1 USE_STATS=1"}
```

## GET /provinces

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `q` | string | none | Max 100 characters. Matches the Vietnamese or English name, accents ignored, or the code fragment |
| `page` | int | 1 | ≥ 1 |
| `page_size` | int | 50 | 1 to 100 |

```bash
curl -s "http://localhost:8010/api/v1/provinces?q=ha%20noi&page_size=2"
```

```json
{"items":[{"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","unit_type":"city","administrative_version":"2025-07-01","statistical_year":2025,"population":8857500,"area_km2":3360.2,"population_density":2636.0}],"total":1,"page":1,"page_size":2}
```

## GET /provinces/{province_code}

`province_code` is two digits. Any other format returns 422. Unknown codes return 404.

```bash
curl -s http://localhost:8010/api/v1/provinces/01
```

```json
{"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","unit_type":"city","administrative_version":"2025-07-01","statistical_year":2025,"population":8857500,"area_km2":3360.2,"population_density":2636.0,"population_rank":2,"density_rank":1,"province_count":34,"label_point":{"lat":20.974098,"lng":105.673651},"population_source":{…},"geometry_source":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8010/api/v1/provinces/99
```

Returns `404` with `"message": "Province 99 not found"`.

## GET /geojson/provinces

Returns a FeatureCollection with 34 MultiPolygon features. Each feature carries `province_code`, `province_name`, `unit_type`, population and density.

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

Paginated list of the 3,321 communes and wards of the 2025 structure. Commune population is a WorldPop estimate (level C) for every commune except Hoàng Sa and Trường Sa, whose `population` is `null` and `population_status` is `no data`.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `province` | string | none | Two digits. Unknown code returns 404 |
| `q` | string | none | Up to 100 characters. Matches name (accent-insensitive) or code |
| `page` | int | 1 | At least 1 |
| `page_size` | int | 50 | 1 to 500 |
| `sort` | string | `code` | `code`, `name`, or `density` (population per km² of GIS area, highest first; communes without population last) |

```bash
curl -s "http://localhost:8010/api/v1/communes?province=24&page_size=1"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/communes?province=99"
```

The first call returns `total` 99 with one item (`commune_code` 07210, `unit_type` `ward`, `population` 123090, `population_status` `loaded`). The second returns `404`.

## GET /communes/{commune_code}

One commune or ward, with `label_point`, `population_source` (null when no population is loaded) and `geometry_source`.

```bash
curl -s "http://localhost:8010/api/v1/communes/07210"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/communes/123"
```

The first call returns `200`. The second returns `422` (code must be five digits). An unknown five-digit code returns `404`.

## GET /communes/{commune_code}/nearest-park

The industrial park nearest to a commune or ward by straight-line distance, with both representative points. The browser asks the WeMap route API for the road between them. Parks are limited to 120 km, the same radius as `commune_access`.

```bash
curl -s "http://localhost:8010/api/v1/communes/04123/nearest-park"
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

Results of the last import checks. `scope` filters by `national` or `province:XX`.

```bash
curl -s "http://localhost:8010/api/v1/quality?scope=province:24"
```

Returns `commune_count` (pass, observed 99) and `population_reconciliation` (warn, no verified commune population loaded).

`status` (`pass`, `warn` or `fail`) filters by result. An unknown status returns 422.

## GET /population

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `q` | string | none | Max 100 characters, same matching as `/provinces` |
| `unit_type` | `province` or `city` | none | Filter |
| `year` | int | latest | 1900 to 2100 |
| `sort_by` | `province_code`, `province_name`, `population`, `population_density`, `area_km2` | `province_code` | Other values return 422 |
| `order` | `asc` or `desc` | `asc` | |
| `page` | int | 1 | ≥ 1 |
| `page_size` | int | 20 | 1 to 100 |

Null values sort last in both directions. Ranks (`population_rank`, `density_rank`) are computed over all provinces before any filter, so a province keeps its rank whatever the list shows.

```bash
curl -s "http://localhost:8010/api/v1/population?sort_by=population&order=desc&page_size=2"
```

```json
{"items":[{"province_code":"79","province_name":"Hồ Chí Minh","province_name_en":"Ho Chi Minh","unit_type":"city","…":"…","population":13803700,"area_km2":6771.25,"population_density":2038.57,"population_rank":1,"density_rank":2},{"province_code":"01", …}],"total":34,"page":1,"page_size":2,"meta":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/population?sort_by=foo"
```

Returns `422`.

## GET /population/rankings

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `metric` | `population`, `population_density`, `area_km2` | `population` | |
| `order` | `asc` or `desc` | `desc` | |
| `limit` | int | 10 | 1 to 100 |
| `year` | int | latest | 1900 to 2100 |

```bash
curl -s "http://localhost:8010/api/v1/population/rankings?metric=population_density&limit=2"
```

```json
{"metric":"population_density","order":"desc","items":[{"rank":1,"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","value":2636.0},{"rank":2,"province_code":"79","province_name":"Hồ Chí Minh","province_name_en":"Ho Chi Minh","value":2038.57}],"meta":{…}}
```

## GET /population/statistics

Totals and distribution across the 34 units for the chosen year.

```bash
curl -s http://localhost:8010/api/v1/population/statistics
```

```json
{"province_count":34,"total_population":102345200,"total_area_km2":331321.56,"national_density":308.8999098036361,"population":{"min":501200.0,"max":13803700.0,"mean":3010152.94,"median":2918350.0,"min_province":{…},"max_province":{…}},"population_density":{…},"meta":{…}}
```

`national_density` is total population divided by total area. It is not the mean of province densities.

## GET /dashboard/overview

| Parameter | Type | Default |
|---|---|---|
| `year` | int | latest |

```bash
curl -s http://localhost:8010/api/v1/dashboard/overview
```

```json
{"province_count":34,"total_population":102345200,"national_density":308.8999098036361,"top_population":{"rank":1,"province_code":"79","province_name":"Hồ Chí Minh","value":13803700.0,…},"top_density":{"rank":1,"province_code":"01","province_name":"Hà Nội","value":2636.0,…},"meta":{…}}
```

## GET /decision-support/rankings

Preliminary market screening scores. Each indicator is min-max scaled to 0–100 across all 34 units, then combined as `Score = population_weight × PopulationScore + density_weight × DensityScore`.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `population_weight` | float | 0.5 | 0 to 1 |
| `density_weight` | float | 0.5 | 0 to 1. The two weights must sum to 1 |
| `year` | int | latest | 1900 to 2100 |

```bash
curl -s "http://localhost:8010/api/v1/decision-support/rankings?population_weight=0.6&density_weight=0.4"
```

```json
{"weights":{"population_weight":0.6,"density_weight":0.4},"indicators":[{"key":"population","label":"Population","unit":"persons","weight":0.6,"min":501200.0,"max":13803700.0},{"key":"population_density","label":"Population density","unit":"persons/km²","weight":0.4,"min":55.0,"max":2636.0}],"items":[{"rank":1,"province_code":"79","…":"…","score":90.74110809763658,"indicators":{"population":{"value":13803700.0,"score":100.0,"contribution":60.0},"population_density":{…}}}],"province_count":34,"meta":{…}}
```

The result is preliminary. It is not an investment feasibility assessment. Population alone does not capture industrial demand, housing supply or accessibility.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8010/api/v1/decision-support/rankings?population_weight=0.9&density_weight=0"
```

Returns `422` because the weights do not sum to 1.

## POST /decision-support/compare

Body fields:

| Field | Type | Rules |
|---|---|---|
| `province_codes` | list of two-digit strings | 2 to 5 unique codes. Unknown codes return 422 with the code named in `details` |
| `weights` | object | Same rules as the rankings endpoint. Default 0.5 and 0.5 |
| `year` | int or null | Optional. Same rules as the rankings endpoint |

Scores use the national scale, so the same province has the same score here as in the rankings.

```bash
curl -s -X POST http://localhost:8010/api/v1/decision-support/compare \
  -H "Content-Type: application/json" \
  -d '{"province_codes":["79","01"],"weights":{"population_weight":0.5,"density_weight":0.5}}'
```

```json
{"weights":{"population_weight":0.5,"density_weight":0.5},"indicators":[…],"items":[{"rank":1,"province_code":"79","…":"…","score":88.42638512204573,…},{"rank":2,"province_code":"01","…":"…","score":81.41…,…}],"province_count":34,"meta":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8010/api/v1/decision-support/compare \
  -H "Content-Type: application/json" -d '{"province_codes":["79","99"]}'
```

Returns `422` because `99` is not a province.

## GET /data-sources

Every registered source with its provenance fields. Use it to show where each dataset came from.

```bash
curl -s http://localhost:8010/api/v1/data-sources
```

```json
[{"id":1,"source_name":"Vietnam province boundaries (GIS dataset, thanglequoc/vietnamese-provinces-database)","publisher":"…","source_url":"https://github.com/thanglequoc/vietnamese-provinces-database","statistical_year":2025,"administrative_version":"2025-07-01","data_status":"derived","collection_date":"…","data_description":"…","file_format":"…","license":"…","notes":"…"}]
```

`data_status` is one of `official`, `derived` or `mock`. Mock data must be labelled as such in the UI.

## Industrial parks, housing and rents

Every row carries `confidence_level`, a `source` object and `notes`. Rows from the MOCK DATA set (`python -m app.etl import --mock`) have `source.data_status` equal to `mock`. The example below comes from the real data set.

```bash
curl -s "http://localhost:8010/api/v1/parks?province=24&page_size=1"
curl -s "http://localhost:8010/api/v1/parks/75-01"
curl -s "http://localhost:8010/api/v1/housing-projects?province=24&status=operating"
curl -s "http://localhost:8010/api/v1/rental-prices?province=24"
curl -s "http://localhost:8010/api/v1/province-workers?province=24"
curl -s "http://localhost:8010/api/v1/geojson/parks?province=24"
curl -s "http://localhost:8010/api/v1/geojson/housing?province=24"
```

```json
{"items":[{"park_code":"24-01","name":"Gia Bình I","province_code":"24","status":"operating","area_ha":316.7,"occupancy":0.86,"latitude":21.062051,"longitude":106.149764,"notes":"Occupancy is a province average (estimate). Coordinates from OpenStreetMap via Nominatim (ODbL), place_id 237803931. Area estimated from the OpenStreetMap polygon.","confidence_level":"C","source":{"source_name":"OpenStreetMap - named industrial land use (Khu công nghiệp)","publisher":"OpenStreetMap contributors","source_url":"https://www.openstreetmap.org/","…":"…","data_status":"derived","license":"ODbL 1.0"}}],"total":22,"page":1,"page_size":1}
```

Every province code is valid for the GeoJSON routes. Parks come from `industrial_parks.csv` (three localities, hand-checked) and from `industrial_parks_osm.csv` (OpenStreetMap, all provinces). Parks without a stored coordinate are not imported and are reported by the `park_missing_location` quality check. An unknown `park_code` returns 404.

## GET /demand

Workers, demand, supply and gap per park, and the gap allocated to each commune.

```bash
curl -s "http://localhost:8010/api/v1/demand?province=24&r=0.6&T=30&persons_per_unit=2.5"
curl -s "http://localhost:8010/api/v1/demand?province=75&workers=120000&m=0.5"
```

| Parameter | Range | Default | Meaning |
|---|---|---|---|
| `province` | two-digit code | required | Any of the 34 provinces. A province with no park returns `no parks` |
| `r` | 0 to 1 | 0.6 | Share of out-of-province workers who rent (level D) |
| `T` | above 0, up to 100 | 30 | Distance threshold in km (level D) |
| `k` | 1 to 3 | measured per province | Road tortuosity factor. Omitted: the measured value from WeMap road routes (level C, `road_calibration`), or the national median of measured provinces, or 1.3 (level D) when neither exists. Given: a user override (level D) |
| `persons_per_unit` | above 0, up to 10 | 2.5 | Persons per housing unit (level D) |
| `m` | 0 to 1 | sourced share | Out-of-province share. Without a source, the Bắc Ninh value is borrowed and labelled level D |
| `workers` | above 0 | sourced total | Province worker total override (level D) |

Model: `W_k = W_p * A_k * o_k / sum(A_j * o_j)`, `D_k = W_k * m * r`, `G_k = max(0, D_k - S_k)`, and the gap of park `k` goes to commune `i` with weight `g(t) = max(0, 1 - t * k / T)` normalised over the communes. A park with a gap and no commune inside `T` is listed in `unallocated_parks`. The sum of allocated gap never exceeds the total gap.

The response has `status` (`ok`, `no verified data` or `no parks`), `message`, `workers_total`, `workers_level`, `workers_source`, `share_origin`, `assumptions` (each with `level` and `origin`), `parks`, `communes`, `unallocated_parks`, `total_demand`, `total_supply`, `total_gap` and `total_allocated`. When no verified worker total exists and none is supplied, `status` is `no verified data`, `message` says why and the numbers are empty. Out-of-range parameters return 422.

## GET /demand/provinces

The default scenario of `/demand` for each of the 34 provinces, in one call. Accepts `r`, `T`, `k` and `persons_per_unit`.

```bash
curl -s "http://localhost:8010/api/v1/demand/provinces"
```

Each item has `province_code`, `province_name`, `status`, `parks`, `workers_total`, `workers_level`, `total_demand`, `total_supply` and `total_gap`.

## POST /score

Preliminary screening score for every commune and ward of the country. It is not an investment feasibility assessment.

```bash
curl -s -X POST http://localhost:8010/api/v1/score \
  -H "Content-Type: application/json" \
  -d '{"top_n": 5, "weights": {"allocated_gap": 30, "access": 15, "labour_pool": 20, "rent": 10, "competition": 15, "confidence": 10}, "scenario": {"r": 0.6, "T": 30, "persons_per_unit": 2.5}}'
```

| Field | Notes |
|---|---|
| `weights` | Any non-negative numbers. They are rescaled to sum to 1 and the response returns the rescaled values. All zero or a negative value returns 422. Default 30, 15, 20, 10, 15, 10 (team choice, not sourced) |
| `scenario` | `r`, `T`, `persons_per_unit`, optional `k`, `m` and `workers` (a map from province code to total). Same ranges as `/demand`. Omit `k` (or send `null`) to use the measured road factor of each province |
| `top_n` | 1 to 400, default 10. The map asks for 400 to colour every commune |
| `province` | Limits the returned items to one province. Scaling and ranks still use every commune of the country |
| `commune` | Returns that commune as `selected` even when outside the top N |

Each item has `rank`, `score` (0 to 100), `confidence` (0.25 to 1), `missing` and one `criteria` entry per criterion with `raw`, `scaled`, `weight`, `contribution`, `no_spread` and `missing`. The contributions add up to the score. Criteria are scaled with the 5th and 95th percentile over all scored communes, clipped to 0 to 100. The response also has `total` (communes scored) and `histogram`, the national count of communes per 5-point score band (20 bins). Competing supply is inverted (lower is better). A criterion with no spread scores 50 and is marked `no_spread`. A commune missing a criterion has its weights renormalised over the other criteria.

## POST /score/provinces

Per-province summary of the commune scores, for the Analytics tab. It takes the same body as `POST /score` (`weights`, `scenario`; `top_n`, `province` and `commune` are ignored) and scores every commune of the country first.

```bash
curl -s -X POST http://localhost:8010/api/v1/score/provinces -H "Content-Type: application/json" -d '{}'
```

Each of the 34 items has `province_code`, `communes` (communes scored), `mean_score`, `median_score`, `max_score`, `top_100` (communes of the province in the national top 100), `criteria` (mean scaled value 0 to 100 per criterion, null when no commune of the province has the criterion) and `histogram` (20 bins of 5 points). The response also returns the rescaled `weights`.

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
