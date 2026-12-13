# API reference

Base URL: `http://localhost:8000/api/v1`. Interactive reference (generated from the code): `http://localhost:8000/docs`.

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
| GET | `/dashboard/overview` | Headline KPIs for the overview page |
| GET | `/decision-support/rankings` | Preliminary screening scores for all provinces |
| POST | `/decision-support/compare` | Scores for 2 to 5 selected provinces |
| GET | `/data-sources` | Every registered data source with provenance |
| GET | `/communes` | Paginated list of the 3,321 communes and wards, filter by `province` and `q` |
| GET | `/communes/{commune_code}` | One commune or ward with its sources and label point |
| GET | `/geojson/communes` | Commune boundaries of one province as a GeoJSON FeatureCollection |
| GET | `/quality` | Import data quality checks, filter by `scope` |

## GET /health

Returns `ok` when the database answers, `degraded` otherwise. The HTTP status is 200 in both cases.

```bash
curl -s http://localhost:8000/api/v1/health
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
curl -s "http://localhost:8000/api/v1/provinces?q=ha%20noi&page_size=2"
```

```json
{"items":[{"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","unit_type":"city","administrative_version":"2025-07-01","statistical_year":2025,"population":8857500,"area_km2":3360.2,"population_density":2636.0}],"total":1,"page":1,"page_size":2}
```

## GET /provinces/{province_code}

`province_code` is two digits. Any other format returns 422. Unknown codes return 404.

```bash
curl -s http://localhost:8000/api/v1/provinces/01
```

```json
{"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","unit_type":"city","administrative_version":"2025-07-01","statistical_year":2025,"population":8857500,"area_km2":3360.2,"population_density":2636.0,"population_rank":2,"density_rank":1,"province_count":34,"label_point":{"lat":20.974098,"lng":105.673651},"population_source":{…},"geometry_source":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/api/v1/provinces/99
```

Returns `404` with `"message": "Province 99 not found"`.

## GET /geojson/provinces

Returns a FeatureCollection with 34 MultiPolygon features. Each feature carries `province_code`, `province_name`, `unit_type`, population and density.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `tolerance` | float | 0.002 | 0 to 0.05 degrees. Simplification tolerance |
| `precision` | int | 5 | 3 to 7 decimal digits per coordinate |

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/geojson/provinces?tolerance=0.01"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/geojson/provinces?tolerance=5"
```

The first call returns `200`. The second returns `422` with `location` `["query","tolerance"]`.

## GET /communes

Paginated list of the 3,321 communes and wards of the 2025 structure. Commune population is `null` until a verified source is loaded; `population_status` is then `no data`.

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `province` | string | none | Two digits. Unknown code returns 404 |
| `q` | string | none | Up to 100 characters. Matches name (accent-insensitive) or code |
| `page` | int | 1 | At least 1 |
| `page_size` | int | 50 | 1 to 500 |
| `sort` | string | `code` | `code`, `name`, or `density` (population per km² of GIS area, highest first; communes without population last) |

```bash
curl -s "http://localhost:8000/api/v1/communes?province=24&page_size=1"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/communes?province=99"
```

The first call returns `total` 99 with one item (`commune_code` 07210, `unit_type` `ward`, `population_status` `no data`). The second returns `404`.

## GET /communes/{commune_code}

One commune or ward, with `label_point`, `population_source` (null when no population is loaded) and `geometry_source`.

```bash
curl -s "http://localhost:8000/api/v1/communes/07210"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/communes/123"
```

The first call returns `200`. The second returns `422` (code must be five digits). An unknown five-digit code returns `404`.

## GET /geojson/communes

Commune boundaries of one province as a FeatureCollection. `province` is required.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/geojson/communes?province=75"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/geojson/communes"
```

The first call returns `200`. The second returns `422`.

## GET /quality

Results of the last import checks. `scope` filters by `national` or `province:XX`.

```bash
curl -s "http://localhost:8000/api/v1/quality?scope=province:24"
```

Returns `commune_count` (pass, observed 99) and `population_reconciliation` (warn, no verified commune population loaded).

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
curl -s "http://localhost:8000/api/v1/population?sort_by=population&order=desc&page_size=2"
```

```json
{"items":[{"province_code":"79","province_name":"Hồ Chí Minh","province_name_en":"Ho Chi Minh","unit_type":"city","…":"…","population":13803700,"area_km2":6771.25,"population_density":2038.57,"population_rank":1,"density_rank":2},{"province_code":"01", …}],"total":34,"page":1,"page_size":2,"meta":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/population?sort_by=foo"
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
curl -s "http://localhost:8000/api/v1/population/rankings?metric=population_density&limit=2"
```

```json
{"metric":"population_density","order":"desc","items":[{"rank":1,"province_code":"01","province_name":"Hà Nội","province_name_en":"Hanoi","value":2636.0},{"rank":2,"province_code":"79","province_name":"Hồ Chí Minh","province_name_en":"Ho Chi Minh","value":2038.57}],"meta":{…}}
```

## GET /population/statistics

Totals and distribution across the 34 units for the chosen year.

```bash
curl -s http://localhost:8000/api/v1/population/statistics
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
curl -s http://localhost:8000/api/v1/dashboard/overview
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
curl -s "http://localhost:8000/api/v1/decision-support/rankings?population_weight=0.6&density_weight=0.4"
```

```json
{"weights":{"population_weight":0.6,"density_weight":0.4},"indicators":[{"key":"population","label":"Population","unit":"persons","weight":0.6,"min":501200.0,"max":13803700.0},{"key":"population_density","label":"Population density","unit":"persons/km²","weight":0.4,"min":55.0,"max":2636.0}],"items":[{"rank":1,"province_code":"79","…":"…","score":90.74110809763658,"indicators":{"population":{"value":13803700.0,"score":100.0,"contribution":60.0},"population_density":{…}}}],"province_count":34,"meta":{…}}
```

The result is preliminary. It is not an investment feasibility assessment. Population alone does not capture industrial demand, housing supply or accessibility.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8000/api/v1/decision-support/rankings?population_weight=0.9&density_weight=0"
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
curl -s -X POST http://localhost:8000/api/v1/decision-support/compare \
  -H "Content-Type: application/json" \
  -d '{"province_codes":["79","01"],"weights":{"population_weight":0.5,"density_weight":0.5}}'
```

```json
{"weights":{"population_weight":0.5,"density_weight":0.5},"indicators":[…],"items":[{"rank":1,"province_code":"79","…":"…","score":88.42638512204573,…},{"rank":2,"province_code":"01","…":"…","score":81.41…,…}],"province_count":34,"meta":{…}}
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8000/api/v1/decision-support/compare \
  -H "Content-Type: application/json" -d '{"province_codes":["79","99"]}'
```

Returns `422` because `99` is not a province.

## GET /data-sources

Every registered source with its provenance fields. Use it to show where each dataset came from.

```bash
curl -s http://localhost:8000/api/v1/data-sources
```

```json
[{"id":1,"source_name":"Vietnam province boundaries (GIS dataset, thanglequoc/vietnamese-provinces-database)","publisher":"…","source_url":"https://github.com/thanglequoc/vietnamese-provinces-database","statistical_year":2025,"administrative_version":"2025-07-01","data_status":"derived","collection_date":"…","data_description":"…","file_format":"…","license":"…","notes":"…"}]
```

`data_status` is one of `official`, `derived` or `mock`. Mock data must be labelled as such in the UI.
