# Data sources

Status values: `official` means published as is by a Vietnamese government body. `derived` means transformed by this project. `mock` means synthetic data for development only. No mock data is used.

Scope (Task 18): the application covers one province, Đồng Nai (`province_code` 75, 95 communes and wards). The raw national files stay under `data/raw/` and `transform` still builds the 34 provinces and 3,321 communes, but `import` keeps only province 75 and deletes every other province and its dependent rows. Sections below that describe other provinces document the raw files, not what the database holds.

## 1. Administrative structure (34 provincial-level units)

| Item | Value |
|---|---|
| Legal basis | National Assembly Resolution 202/2025/QH15 (12 June 2025) on reorganizing provincial-level units |
| Code list | Decision 19/2025/QD-TTg, Appendix 1 (province codes, effective 1 July 2025) |
| Structure | 34 units: 28 provinces and 6 cities |
| Source used for the mapping | Article 1 items 1-24 of Resolution 202/2025/QH15, read from the LuatVietnam English translation: https://english.luatvietnam.vn/co-cau-to-chuc/resolution-202-2025-qh15-reorganization-of-provincial-level-administrative-divisions-402728-d1.html |
| Limitation | The English translation was read, not the official Vietnamese gazette text. The thuvienphapluat.vn copy returned HTTP 403. Confirm the mapping against the Vietnamese text before publication. |

Mapping file: `data/processed/province_mapping_2025.csv`. Each of the 63 former units appears exactly once. Each of the 34 new units has at least one former unit.

## 2. Province boundaries

| Field | Value |
|---|---|
| Dataset | Province boundary GeoJSON, one file per unit |
| Publisher of the repackaged dataset | `thanglequoc/vietnamese-provinces-database` (GitHub) |
| URL | https://github.com/thanglequoc/vietnamese-provinces-database |
| Pinned commit | `8b78ba5118715e1fa81769286724db79346abf52` (2026-09-22) |
| Files used | `json/geojson/<code>_<codeName>/<code>_<codeName>.geojson` (34 files), plus `json/full_json_generated_data_vn_units.json` |
| Format | GeoJSON, one FeatureCollection with one MultiPolygon feature per file |
| Coordinate system | WGS 84 (EPSG:4326) |
| Fields used | `code`, `name`, `nameEn`, `areaKm2` (GIS area) |
| Statistical year | 2025 (structure as of 1 July 2025) |
| Licence | MIT (per the repository) |
| Checksums | `data/raw/boundaries/manifest.json` (SHA-256 for every file) |

Known limitations:

- The dataset repackages government data. Treat it as `derived` and verify it against an official source before publication.
- The repository has since been updated for later changes. The current file names and unit types in the source are for 2026 changes, not 2025. Under Resolution 39/2026/QH16 (effective 20 September 2026), Bắc Ninh, Quảng Ninh, Đồng Nai and Huế are described as "Thành phố". This project keeps the 2025 unit types from the mapping file. Re-check this when the next task updates the administrative version.
- The GIS area (`areaKm2`) differs from the statistical area by less than 1% for 25 units, and by 1–2% for two more (Hưng Yên, Vĩnh Long). Seven units exceed the 2% warning tolerance used in validation. These gaps are not explained yet and must be checked before publication:

  | Code | Unit | Statistical area (km²) | GIS area (km²) | Gap |
  |---|---|---|---|---|
  | 56 | Khánh Hòa | 8,547.7 | 12,292.1 | +43.8% |
  | 22 | Quảng Ninh | 6,218.5 | 5,641.5 | −9.3% |
  | 96 | Cà Mau | 7,944.4 | 7,614.3 | −4.2% |
  | 31 | Hải Phòng | 3,195.3 | 3,087.0 | −3.4% |
  | 37 | Ninh Bình | 3,943.9 | 3,830.1 | −2.9% |
  | 48 | Đà Nẵng | 11,839.9 | 12,186.0 | +2.9% |
  | 82 | Đồng Tháp | 5,935.7 | 5,814.5 | −2.0% |

  The statistical areas are derived from density (see section 3), so a gap can come from either source. The cause of each gap is not verified. Check the GIS polygon extent (for example islands or sea area included in one unit and not the other) against the official unit boundaries before using these areas in any analysis. `backend/tests/test_geography.py` pins these gaps with per-unit ceilings, so a regression fails the test.

Processed outputs:

- `data/processed/provinces_2025.geojson`: full-precision geometry, with `gis_area_km2`.
- `data/geojson/provinces_2025.geojson`: simplified for web display (tolerance 0.001 degree, topology preserved), without `gis_area_km2`.

## 3. Population and population density

| Field | Value |
|---|---|
| Dataset | Statistical Yearbook of Vietnam 2025, table "Population and population density in 2025 by province" |
| Publisher | General Statistics Office of Vietnam (NSO) |
| URL | https://nso.gov.vn/wp-content/uploads/2026/07/NG-TOAN-QUOC-2025_WM.pdf |
| Local copy | `data/raw/nso_statistical_yearbook_2025.pdf`, SHA-256 `f2d3905fa309fd72038fabd698d22ee8c7b2f02407373390a4c3a57e50888d56`. Not committed (too large). |
| Table location | PDF pages 102-103 (printed pages 101-102) |
| Transcribed extract | `data/raw/nso_population_2025_by_former_province.csv`, 63 rows |
| Statistical year | 2025 |
| Administrative structure in source | 63 former provinces (old structure) |
| Units | Average population in thousand persons; density in persons per km2 |
| Area reference | 31/12/2023, Decision 3411/QD-BTNMT (dated 24 October 2024), as stated in the NSO note |
| Fields used | Province name, average population, population density |
| Status | `derived` |

Method:

1. Transcribe the 63 former-province rows from the PDF into the raw CSV. Check that the sum is within 0.1 thousand of the national total (102,345.3 thousand). The sum is 102,345.2 thousand.
2. Derive former-unit area as `population / density`. The NSO table gives density as a whole number, so each derived area has a rounding error below 0.1%.
3. Aggregate the former units into the 34 new units using the mapping file. Population is summed. Area is summed. Density is recalculated as total population divided by total area.

Results: total population is 102,345,200 persons. Derived total area is 331,322 km2, against an official national area of about 331,212 km2 (difference below 0.1%).

Known limitations:

- Population is the 2025 average, from NSO. Other sources give different figures for merged units. For example, Resolution 202 lists Lâm Đồng at 3,872,999 people, while the sum of its three former units in the NSO table is 3,356,400. The two figures use different bases and dates, so this project uses the NSO figure only.
- Area is derived from density, not measured. Use the GIS area (`gis_area_km2`) for mapping.
- The NSO table is a PDF. The transcription was checked against the national total only, not line by line against a second copy.

## 4. Commune and ward boundaries (3,321 units)

| Field | Value |
|---|---|
| Source | `thanglequoc/vietnamese-provinces-database`, same pinned commit as section 2 (`8b78ba5118715e1fa81769286724db79346abf52`) |
| File pattern | `json/geojson/<province_folder>/wards/<ward_code>_<codename>.geojson`, one MultiPolygon feature per file, downloaded to `data/raw/boundaries/wards/<province_code>/` |
| Index | `json/full_json_generated_data_vn_units.json`, field `Wards` per province |
| Counts | 3,321 units in the raw files (2,599 communes, 709 wards, 13 special administrative regions). Imported: Đồng Nai 95 (62 communes, 33 wards) |
| Structure | 2025 (`administrative_version` `2025-07-01`). Unit types follow the source file |
| Licence | MIT |
| Confidence | A (boundaries) |
| Access date | 13 December 2026 (`collection_date` of the `data_sources` row) |
| Checksums | sha256 of each file in `data/raw/boundaries/manifest.json` |
| Limitations | Repackaged from official sources; verify before publication. Point-on-surface of every Đồng Nai unit lies inside the province polygon |

Version check: the units JSON at release v5.2.0 (`62b1abd`) is byte-identical to the pinned file (sha256 `965c9a2a…`). The pin is unchanged. The 9-city flag in that file reflects 2026 changes and is not used.

## 5. Commune population (all communes and wards, level C)

No official per-commune population table was found. The 2025 reorganisation proposals of Bắc Ninh, Hải Phòng and Đồng Nai were searched. Only legal summaries and headline counts were found (Bắc Ninh 99 units, Hải Phòng 114, Đồng Nai 95). A third-party Bắc Ninh table was inconsistent and was not used.

Commune population for all units is a WorldPop estimate (level C, as allowed in `CLAUDE.md`):

| Field | Value |
|---|---|
| Source | WorldPop R2025A, constrained 100 m population, Vietnam, reference year 2025 |
| URL | https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/VNM/v1/100m/constrained/vnm_pop_2025_CN_100m_R2025A_v1.tif |
| File | `data/raw/worldpop/vnm_pop_2025_CN_100m_R2025A_v1.tif` (git-ignored), sha256 `21f403884d5a2d3a0961f75ef66dea51c43fcc9e2e99d4e43cbcceafd6774540` |
| Access date | 13 December 2026 |
| Method | Sum of cells whose centre lies inside each commune polygon (`rasterio.mask`, no partial-cell weighting). Command: `python -m app.etl worldpop` |
| Output | `data/raw/commune_population/commune_population.csv` (3,319 rows for the whole country), of which the 95 Đồng Nai rows are imported with `confidence_level` C |
| Licence | CC BY 4.0 (attribution shown in the UI) |
| Limitations | Estimate from a gridded model, not a census count. Reference date and method differ from NSO 2025 |

Reconciliation with the NSO 2025 province total (`data_quality`, check `population_reconciliation`, province 75): the 95 commune values add up to 4,305,832 against 4,493,700 (−4.2%), within the 5% threshold, so the check passes. The Resolution 1662/NQ-UBTVQH15 on the Đồng Nai rearrangement lists the 95 units but gives no per-unit population; the official figures are in project 379/ĐA-CP, which was not obtained. WorldPop is therefore kept and shown with "≈".

## 7. Industrial parks, housing, rents and worker totals

These files are entered by hand under `data/raw/` and are not in git. `python -m app.etl geocode` then fills missing coordinates and park areas. The loader validates province codes, levels A to D, a source name, URL and access date on every row, and coordinates inside Vietnam. See `backend/app/etl/parks.py` for the columns. All rows were accessed on 13 December 2026.

The interface does not show sources or levels. It shows one attribution line on the map and marks estimates with "≈". Levels stay in the database and feed the data confidence criterion.

### 7.1 Industrial parks (33 imported)

| Locality | Imported | Area | Source of the list |
|---|---|---|---|
| Đồng Nai (75) | 33 | 11,667 ha | 32 from the official table (25 located through OpenStreetMap, 7 from OpenStreetMap) and 1 from OpenStreetMap |

- **Đồng Nai official table**: Đồng Nai Industrial Zones Authority, https://dnieza.dongnai.gov.vn/Pages/kcn.aspx, level B. 32 parks with area and occupancy, no coordinates and no data date. Coordinates come from Nominatim. Seven parks had no OpenStreetMap match carrying their name (Ông Kèo, Agtex Long Bình, Tân Phú, Thạnh Phú, An Phước, Gò Dầu, Suối Tre) and are skipped at import; the `park_missing_location` check warns. The Nhơn Trạch parks are mapped in OpenStreetMap only as one cluster polygon, so they share its point (place_id 259118603); the row note says the location is approximate.
- **OpenStreetMap parks**: named polygons tagged `landuse=industrial` whose name starts with "Khu công nghiệp", level C, `data_status` `derived`, licence ODbL; see 7.5.
- **Estimates**: occupancy of OpenStreetMap parks is the Đồng Nai average 0.826 (mean of the official table).

### 7.2 Worker and social housing projects (2)

Only projects named in a news article or official page with a unit count are entered, with the URL, the article date and the quoted fragment in `data/raw/housing_projects.csv`. Level B, `data_status` `official`. Coordinates are approximate, as the row note states.

| Code | Project | Units | Status | Source |
|---|---|---|---|---|
| 75-H01 | Nhà ở xã hội Trung tâm dịch vụ KCN Bàu Xéo | 624 | operating | VnEconomy 23/08/2025, https://vneconomy.vn/dong-nai-dong-loat-khoi-cong-nhieu-du-an-nha-o-xa-hoi.htm |
| 75-H02 | iDT Long Thành | 638 | under construction | CafeLand 19/05/2025, https://cafeland.vn/tin-tuc/khoi-cong-hon-600-can-nha-o-xa-hoi-tai-dong-nai-138507.html |

### 7.3 Rent (1 sourced row, level C)

Published price per m² per month, converted to the monthly rent of a 30 m² room (the conversion is an estimate).

| Locality | VND per m² per month | 30 m² room, VND per month | Source |
|---|---|---|---|
| Đồng Nai | 25,000 to 90,000 (buildings up to 7 storeys) | 750,000 to 2,700,000 | Decision 68/2024/QĐ-UBND, via https://thuviennhadat.vn/bat-dong-san/gia-thue-nha-o-xa-hoi-tai-dong-nai-hien-nay-la-bao-nhieu-24156.html |

### 7.4 Worker total

| Locality | Workers in parks | Out-of-province share | Level | Source |
|---|---|---|---|---|
| Đồng Nai | 730,000 | none; default 0.72, level D | C | Đại biểu Nhân dân 08/09/2025, https://daibieunhandan.vn/print/10385980.html. Union members at 32 parks used as a proxy for workers; parks of former Bình Phước are not included, so it is a lower bound |

The out-of-province share has no Đồng Nai source. `/demand` uses 0.72 as a level D default: the share derived for Bắc Ninh industrial parks (1 − 0.279 local share, https://www.quanlynhanuoc.vn/?p=59160, older data). A user value (`m`) overrides it.

Workers per park are allocated from the total by area × occupancy (level C). The total is a model input labelled with its level, not a reconciled official count.

### 7.5 Parks from the OpenStreetMap extract (level C)

- **Source**: Geofabrik Vietnam extract, https://download.geofabrik.de/asia/vietnam-latest.osm.pbf, licence ODbL 1.0, stored in `data/raw/osm/` (not in git). Read with pyogrio (GDAL OSM driver, layer `multipolygons`).
- **Filter** (`backend/app/etl/osm_parks.py`, `python -m app.etl osmparks`): only the focus province; `landuse=industrial`; name starts with "Khu công nghiệp" or "KCN" (clusters, "Cụm công nghiệp", are excluded); waste treatment parks are dropped; parts with the same normalised name are merged; parks under 10 ha are dropped; a polygon is skipped when its normalised name, or its name without "mở rộng", matches a park in `industrial_parks.csv`, or when a CSV park point lies inside it.
- **Output**: `data/raw/industrial_parks_osm.csv`, `data_status` `derived`, code `<province>-osm-<w|r><osm id>`, the OSM object URLs in the row notes. Area is the polygon area in EPSG:3405 (gross, includes roads and green space). Occupancy is empty and the model uses 1 (level D).

The Overpass API was not used: it answered that the client was permanently banned. Nominatim search, one request every 1.2 seconds with a generic User-Agent and a local cache, located the parks of 7.1.

Removed in Task 18: the other provinces' parks, housing, rent and worker rows, the national estimate of worker totals and rents (level D), and the MOCK DATA set.

## 6. Area reconciliation with Resolution 202/2025/QH15

Source: Resolution 202/2025/QH15, Article 1 paragraphs 1 to 23, as printed in the LuatVietnam English translation (https://english.luatvietnam.vn/co-cau-to-chuc/resolution-202-2025-qh15-reorganization-of-provincial-level-administrative-divisions-402728-d1.html, accessed 13 December 2026). Stored in `data/raw/resolution_202_2025_province_area.csv` (23 rows). The figures were checked against the page text. The English translation is not the official Vietnamese text. The Vietnamese text was not read.

The resolution gives a natural area and population only for the 23 merged units. The other 11 units are listed as unchanged without figures, so they cannot be reconciled with this source.

Result (GIS area from the boundary polygons vs resolution area, and NSO 2025 area vs resolution area):

| Finding | Detail |
|---|---|
| NSO area vs resolution | Within 0.3% for all 23 merged units. Checked by `tests/test_resolution_202.py` (tolerance 1%) |
| GIS area vs resolution | Above 2% for six merged units: Khánh Hòa (56) +43.7%, Cà Mau (96) −4.1%, Hải Phòng (31) −3.4%, Ninh Bình (37) −2.9%, Đà Nẵng (48) +2.8%, Đồng Tháp (82) −2.1%. Quảng Ninh (22, unchanged unit, no resolution figure) differs from NSO by −9.3% and is not reconciled |
| Conclusion | The NSO and resolution areas agree. The differences come from the boundary polygons (dataset pinned at `8b78ba5`), not from the statistics. Polygons were not corrected |

Cause of the polygon gaps (analysed 13 December 2026 with PostGIS on the imported polygons):

| Evidence | Measured |
|---|---|
| Inland provinces | Every province without a coastline is within ±0.5% of its statistical area |
| Provinces above 2% | All seven are coastal: Khánh Hòa, Quảng Ninh, Cà Mau, Hải Phòng, Đà Nẵng, Ninh Bình, Đồng Tháp. The two next largest (Vĩnh Long −1.6%, Hưng Yên +1.3%) are coastal too |
| Khánh Hòa +43.8% (+3,744 km²) | The Trường Sa special zone polygon is 4,208 km² in 140 parts; its largest part is 231.7 km². The dataset draws reef and atoll outlines, not emergent land (the Trường Sa township land area is about 4 km² per Wikipedia, not verified). Without that polygon the province is 8,084 km², below the statistical 8,548 km² |
| Đà Nẵng +2.9% (+346 km²) | The Hoàng Sa special zone polygon is 634 km² in 46 parts. Secondary sources give about 305 km² for the zone (not verified). Without the polygon the city is 11,552 km², below the statistical 11,840 km² |
| Quảng Ninh −9.3%, Cà Mau −4.2%, Hải Phòng −3.4%, Ninh Bình −2.9%, Đồng Tháp −2.0% | The polygons are smaller than the statistical natural area, which also counts coastal water surface, tidal flats and islets. In Quảng Ninh the province polygon (5,642 km²) is even smaller than the sum of its own commune polygons (5,823 km²), so the province outline is more generalised than the commune outlines and drops islets |

Conclusion: the gaps are a property of how the boundary dataset draws the sea, islands and reefs, not an error in the statistics. Population density uses the statistical area, so densities are not affected. The commune polygons are used only for distance and maps. No official per-zone area for Trường Sa or Hoàng Sa was found in the Resolution 1667/NQ-UBTVQH15 summaries, so the reef explanation is pinned by measurements, not by an official figure.

The database now holds Đồng Nai only: its GIS area (12,731 km²) is within 0.1% of the statistical area (12,724 km²), checked by `tests/test_geography.py`. The coastal and offshore gaps above concern other provinces and are kept as the record of the raw boundary file.

## Summary

| Dataset | Year | Status | Used in table |
|---|---|---|---|
| Province codes (QD 19/2025) | 2025 | official | `provinces.province_code` |
| Mapping 63 to 34 units (Resolution 202/2025) | 2025 | official | mapping file, population aggregation |
| Đồng Nai boundary | 2025 | derived | `provinces.geometry` |
| Population and density (NSO 2025) | 2025 | derived | `population_statistics` |
| Đồng Nai commune and ward boundaries (95) | 2025 | derived | `communes.geometry` |
| Commune population (WorldPop R2025A, 95 communes and wards) | 2025 | derived, level C | `communes.population` |
| Đồng Nai industrial parks (33) | 2026 | official table level B, OpenStreetMap level C | `industrial_parks` |
| Worker and social housing projects (2) | 2025 | news, level B | `housing_projects` |
| Rent band (1) | 2024 to 2025 | official decision via secondary site, level C | `rental_prices` |
| Worker total (1) | 2025 | news, level C | `province_workers` |
| Roads, points of interest, companies | 2026 | OpenStreetMap level C, official lists level B | `roads`, `pois`, `companies` (section 9) |

## 8. Road distance factor k (WeMap routing, level C)

- **Source.** WeMap route API `https://apis.wemap.asia/v2/route-api/route`, profile `car` (GraphHopper routing on OpenStreetMap data). Accessed by `python -m app.etl roadcal` on 14/12/2026. Licence: WeMap API terms of use for the responses, ODbL for the OpenStreetMap data. Only the road distance in metres is kept. The key is read from `WEMAP_ACCESS_TOKEN` and is never written to the cache.
- **Method.** Each commune and ward whose nearest park (by straight line from `ST_PointOnSurface` to the park point, `commune_access`) lies within 40 km gets one route to that park. The ratio is road distance divided by straight-line distance. Ratios outside 1 to 3 are excluded (they come from routes that snap to a far road or from identical points). Per province the factor `k` is the median of the valid ratios, with the 25th and 75th percentiles and the sample size stored beside it.
- **Result of the run.** 2,252 communes and wards routed across the country; 2,143 valid ratios; 60 with no route returned (HTTP 400 or an empty path, cached as no route); 49 excluded by the range. Only the Đồng Nai calibration is imported into `road_calibration`. Six pairs have a straight distance under 100 m and a road distance of 0 m, because the park point sits on the commune point (for example commune 04123 and park 14-01). They are excluded, and the map shows no route for those communes. The park coordinates behind them should be checked.
- **Use.** `/demand`, `/score` and `/sensitivity` use `k` from this table when the request omits `k`, labelled level C ("measured from WeMap road routes"). With no measurement, 1.3 (level D default). A value sent by the user is a level D override. The Scoring screen shows the automatic mode by default.
- **Files.** `data/raw/wemap_routes/` (one JSON per commune-park pair with `road_m`, not committed), `data/processed/road_ratios.csv` (every pair with straight and road distance and ratio), `data/processed/road_calibration.csv` (per province). The `import` step loads the calibration into `road_calibration` with its own `data_sources` row (confidence C).
- **Limits.** Routes run from the representative point of the commune, not its boundary, and to the park point, not its gate. The sample covers only communes within 40 km of a park. The API quota and terms for batch use were not checked; the run made about 2,300 requests with a 0.2 s pause and retried 429 and 5xx responses up to three times. A 401 or 403 stops the run.

## Map display

- Basemap: WeMap vector style `wemap://osm-bright/style.json`, served by `apis.wemap.asia` and drawn with `wemap-gl-js` 0.0.4 (a Mapbox GL JS fork), with the key in `VITE_WEMAP_ACCESS_TOKEN`. It replaces the Esri World Light Gray Canvas. Licence: the package declares "SEE LICENSE IN LICENSE.txt" but ships no licence file, and its README only says the copyright belongs to WeMap. The WeMap terms of service for the key were not found or reviewed, so the basemap licence is unconfirmed. No project data derives from the basemap.
- Attribution: one control in the map corner. The SDK adds the credit carried by the basemap style, followed by "KCN: © OpenStreetMap · Ranh giới: MIT · Dân số xã: WorldPop (CC BY 4.0) · Chỉ đường: WeMap, GraphHopper". The exact basemap wording comes from WeMap's style and was not checked in a live browser. It is the only source text in the interface.
- Controls: scale, geolocation, fullscreen and the WeMap style switcher (`WeStyleSelector`, six styles). Each style change re-adds the data layers. The 3D toggle draws commune columns (fill-extrusion, pitch 50) from the active layer value.
- Commune route: the browser asks the WeMap route API (`https://apis.wemap.asia/v2/route-api/route`, car profile, GraphHopper on OpenStreetMap data) for the road from a commune's representative point to its nearest park. The figures are shown with "≈". The browser sends the same public key as the basemap (`VITE_WEMAP_ACCESS_TOKEN`). Route results are not stored.
- Place search: when no province or commune matches, the search queries the WeMap geocoder (`https://apis.wemap.asia/geocode-1/search`, Vietnamese labels, country `vn`) and places a temporary marker. Results are not stored.
- Choropleths: five classes from quantile breaks computed on the API values in the browser, so no thresholds are hardcoded. Each layer uses one sequential hue: teal for population and density, orange for housing gap, blue for the investment score. Units without data show a grey class.

## 9. Đồng Nai market research layers (Task 17, branch feature/dong-nai-market-research)

The final-term brief was changed to one province, Đồng Nai (`province_code` 75, the 2025 structure that includes the former Bình Phước: 95 communes and wards), with six layers on a WeMap map. The focus province is the `focus_province` setting (default `75`).

| Layer | Table | Source | Level | Count |
|-------|-------|--------|-------|-------|
| Province boundary | `provinces` | MIT boundary dataset (section 1) | A | 1 |
| Communes and wards | `communes` | MIT boundary dataset (section 4) | A | 95 |
| Streets and alleys | `roads` | OpenStreetMap, Geofabrik Vietnam extract | C | 164,287 lines |
| Points of interest | `pois` | OpenStreetMap, Geofabrik Vietnam extract | C | 3,993 |
| Population by commune | `communes.population` | WorldPop R2025A (section 5) | C | 95 |
| Companies | `companies` | Dong Nai industrial zone authority lists, plus OpenStreetMap | B and C | 2,459 |

### 9.1 Roads and alleys

`python -m app.etl osmlayers` reads `data/raw/osm/vietnam-latest.osm.pbf` (layer `lines`, `highway` tagged), clips to the province polygon and writes `data/processed/dong_nai_osm.gpkg`. `import` loads it into `roads`. Classes: `major` (motorway, trunk, primary and links; 2,921), `secondary` (secondary, tertiary; 3,071), `street` (residential, unclassified, living_street; 76,244), `alley` (service, track, path, footway, pedestrian; 82,051). Other `highway` values are dropped. Licence ODbL 1.0. Limitation: alley coverage depends on community mapping and is thin in rural communes. `GET /tiles/roads/{z}/{x}/{y}.pbf` serves Mapbox vector tiles built by PostGIS (`ST_AsMVT`): below zoom 10 only `major`, below 12 adds `secondary`, below 14 adds `street`, from 14 all classes.

### 9.2 Points of interest

Same file, layers `points` and `multipolygons` (polygons reduced to a representative point). Ten categories from the tags: education, health, finance, food, shopping, accommodation, public, religion, transport, leisure (the exact tag rules are in `poi_category`, `backend/app/etl/osm_layers.py`). Counts: transport 1,211, shopping 860, education 511, religion 493, food 352, health 150, leisure 146, public 132, finance 90, accommodation 48. About 89% carry a name. Coverage of food and shops is below the real number of businesses.

### 9.3 Companies

Two inputs, merged by `merge_companies` in `backend/app/etl/companies.py`.

- Official lists: the authority publishes two spreadsheets of investment projects in industrial parks, `QLDN-25-NN.xlsx` (foreign-invested) and `QLDN-25-VN.xlsx` (domestic), at `https://dnieza.dongnai.gov.vn/Shared%20Documents/`, linked from `https://dnieza.dongnai.gov.vn/Pages/gioithieu.aspx?CatID=74`. They are saved unchanged in `data/raw/dnieza/`. `python -m app.etl companylists` reads them (standard library only) and writes `data/raw/dong_nai_companies.csv` with company name, park and the first 250 characters of the project objective. 2,663 unique company and park pairs across 63 park names. The lists carry no street address and no coordinates. Park names are matched to `industrial_parks` by normalised name plus six documented aliases (`PARK_ALIASES`). Rows whose park is not in `industrial_parks` (about 200) are skipped, never placed by guess. Statistical year: the file name says 2025; the lists carry no date.
- OpenStreetMap: features with a name and `office=company|it|logistics|industrial`, `man_made=works`, `craft`, `building=industrial`, or `landuse=industrial` whose name is not a park ("Khu công nghiệp", "KCN", "Cụm công nghiệp"). 291 extracted, 254 kept after merging. Level C.

`location_precision` records how a point was found: `exact` (OpenStreetMap point, or a manual row matched by the same folded name to an OpenStreetMap feature: 38 rows plus the 254 OpenStreetMap rows), `address` (Nominatim result inside the province; no row has this value yet because the lists carry no address) or `park` (the park point: 2,167 rows). Companies at `park` precision share the park's point; the map clusters them and the popup says "Theo khu công nghiệp". Never read their position as the factory location. `python -m app.etl geocode` also fills empty coordinates of the company CSV from Nominatim (cache in `data/raw/nominatim/`), accepting only points inside the province.

### 9.4 Population by commune

The brief asks for population by commune and ward. The 2025 resolution that rearranged the commune units of Đồng Nai (Nghị quyết 1662/NQ-UBTVQH15, 16/06/2025) lists the 95 units but gives no population or area per unit; the figures sit in Government project 379/ĐA-CP of 09/05/2025, which was not obtained. The map therefore keeps the WorldPop R2025A commune sums (level C, "≈" in the interface). Replacing them with official figures needs the project annex or the provincial statistics office table.
