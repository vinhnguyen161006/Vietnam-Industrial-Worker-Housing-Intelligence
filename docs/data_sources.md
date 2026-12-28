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
| Access date | 13 December 2026 (`collection_date` of the `data_sources` row) |
| Checksums | sha256 of each file in `data/raw/boundaries/manifest.json` |
| Limitations | Repackaged from official sources; verify before publication. Point-on-surface of every Đồng Nai unit lies inside the province polygon |

Version check: the units JSON at release v5.2.0 (`62b1abd`) is byte-identical to the pinned file (sha256 `965c9a2a…`). The pin is unchanged. The 9-city flag in that file reflects 2026 changes and is not used.

## 5. Commune population

### 5.1 Primary source: Ministry of Home Affairs letter 2896/BNV-CQĐP

Since Task 21 the commune population of the 95 Đồng Nai units is the "population scale" of the Ministry of Home Affairs letter 2896/BNV-CQĐP of 27/05/2025, taken from the secondary table on thuvienphapluat.vn (updated 02/07/2026).

| Field | Value |
|---|---|
| Source | Letter 2896/BNV-CQĐP (27/05/2025) and the 2025 reorganisation project, as tabulated on thuvienphapluat.vn |
| File | `data/raw/commune_population/commune_population_cv2896.csv` (95 rows, git-ignored), imported with B |
| Reference date | 31/12/2024 (`population_year` 2024) |
| Definition | Population scale: permanent and temporary residents (Resolution 76/2025/UBTVQH15). It is not the NSO average population |
| Reconciliation | The 95 values add up to 4,491,408, equal to Resolution 202/2025/QH15; against the NSO 2025 province total 4,493,700 the deviation is 0.05% (`population_reconciliation`, pass) |
| Limitations | The signed PDF of the letter was not reachable, so the figures rest on a secondary table. Several rows of the same article's 2025 reference column are inconsistent (Biên Hòa and Bình Minh both 86,267) and that column is not used |

### 5.2 Secondary estimate: WorldPop

WorldPop stays in `communes.population_worldpop` as a reference estimate. Against the letter figures its median deviation per unit is 15.8% (34 units within 10%, 24 above 25%): the 62 communes are 13.1% low in total and the 33 wards 4.4% high, so the province total (-4.1%) hides larger errors per unit. It is not used for display.

Original WorldPop description:

No official per-commune population table was found. The 2025 reorganisation proposals of Bắc Ninh, Hải Phòng and Đồng Nai were searched. Only legal summaries and headline counts were found (Bắc Ninh 99 units, Hải Phòng 114, Đồng Nai 95). A third-party Bắc Ninh table was inconsistent and was not used.

Commune population for all units is a WorldPop estimate:

| Field | Value |
|---|---|
| Source | WorldPop R2025A, constrained 100 m population, Vietnam, reference year 2025 |
| URL | https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/VNM/v1/100m/constrained/vnm_pop_2025_CN_100m_R2025A_v1.tif |
| File | `data/raw/worldpop/vnm_pop_2025_CN_100m_R2025A_v1.tif` (git-ignored), sha256 `21f403884d5a2d3a0961f75ef66dea51c43fcc9e2e99d4e43cbcceafd6774540` |
| Access date | 13 December 2026 |
| Method | Sum of cells whose centre lies inside each commune polygon (`rasterio.mask`, no partial-cell weighting). Command: `python -m app.etl worldpop` |
| Output | `data/raw/commune_population/commune_population.csv` (3,319 rows for the whole country), of which the 95 Đồng Nai rows are imported with C |
| Licence | CC BY 4.0 (attribution shown in the UI) |
| Limitations | Estimate from a gridded model, not a census count. Reference date and method differ from NSO 2025 |

The 95 WorldPop sums add up to 4,305,832 against 4,493,700 (−4.2%). Resolution 1662/NQ-UBTVQH15 lists the 95 units without population.

## 7. Industrial parks

`data/raw/industrial_parks.csv` is entered by hand and is not in git. `python -m app.etl geocode` then fills missing coordinates and park areas. The loader validates the province code, a source name, URL and access date on every row, and coordinates inside Vietnam. See `backend/app/etl/parks.py` for the columns. All rows were accessed on 13 December 2026.

Parks are served by `/parks` and also stored as `industrial` points of interest, so they can be drawn, searched and used as buffer centres. The map carries one attribution line and estimates are marked "≈". Source and update date appear in the details of a point of interest or company and on the Data Sources page.

### 7.1 Industrial parks (33 imported)

| Locality | Imported | Area | Source of the list |
|---|---|---|---|
| Đồng Nai (75) | 33 | 11,667 ha | 32 from the official table (25 located through OpenStreetMap, 7 from OpenStreetMap) and 1 from OpenStreetMap |

- **Đồng Nai official table**: Đồng Nai Industrial Zones Authority, https://dnieza.dongnai.gov.vn/Pages/kcn.aspx. 32 parks with area and occupancy, no coordinates and no data date. Coordinates come from Nominatim. Seven parks had no Nominatim match carrying their name (Ông Kèo, Agtex Long Bình, Tân Phú, Thạnh Phú, An Phước, Gò Dầu, Suối Tre). Four were later located by hand: An Phước and Gò Dầu from their WeMap venues, Thạnh Phú from the OpenStreetMap point "Khu công nghiệp Thạnh Phú" in the Geofabrik extract, and Ông Kèo from the WeMap venue of the park police post ("Đồn Công An Khu Công Nghiệp Ông Kèo", ward Đại Phước), an approximate point. Agtex Long Bình, Tân Phú and Suối Tre have no located source and are skipped at import; the `park_missing_location` check warns. Nhơn Trạch III publishes occupancy per stage only (stage 1, 337 ha, 100%; stage 2, 360.49 ha, 85.07%); the stored 0.9228 is their area-weighted combination, computed by the project team. The Nhơn Trạch parks are mapped in OpenStreetMap only as one cluster polygon, so they share its point (place_id 259118603); the row note says the location is approximate.
- **OpenStreetMap parks**: named polygons tagged `landuse=industrial` whose name starts with "Khu công nghiệp", `data_status` `derived`, licence ODbL; see 7.5.
- **Estimates**: occupancy of OpenStreetMap parks is the Đồng Nai average 0.826 (mean of the official table), kept for reference; no analysis page uses it.

### 7.5 Parks from the OpenStreetMap extract

- **Source**: Geofabrik Vietnam extract, https://download.geofabrik.de/asia/vietnam-latest.osm.pbf, licence ODbL 1.0, stored in `data/raw/osm/` (not in git). Read with pyogrio (GDAL OSM driver, layer `multipolygons`).
- **Filter** (`backend/app/etl/osm_parks.py`, `python -m app.etl osmparks`): only the focus province; `landuse=industrial`; name starts with "Khu công nghiệp" or "KCN" (clusters, "Cụm công nghiệp", are excluded); waste treatment parks are dropped; parts with the same normalised name are merged; parks under 10 ha are dropped; a polygon is skipped when its normalised name, or its name without "mở rộng", matches a park in `industrial_parks.csv`, or when a CSV park point lies inside it.
- **Output**: `data/raw/industrial_parks_osm.csv`, `data_status` `derived`, code `<province>-osm-<w|r><osm id>`, the OSM object URLs in the row notes. Area is the polygon area in EPSG:3405 (gross, includes roads and green space). Occupancy is empty.

The Overpass API was not used: it answered that the client was permanently banned. Nominatim search, one request every 1.2 seconds with a generic User-Agent and a local cache, located the parks of 7.1.

Removed in Task 18: the other provinces' parks, housing, rent and worker rows, the national estimate of worker totals and rents, and the MOCK DATA set. Removed in Task 19: the Đồng Nai housing projects, the rent band and the worker total (sources on news and secondary sites), together with the demand and scoring model that used them.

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
| Commune population (WorldPop R2025A, 95 communes and wards) | 2025 | derived | `communes.population` |
| Đồng Nai industrial parks (33) | 2026 | official table, OpenStreetMap | `industrial_parks` |
| Roads, points of interest, companies | 2026 | OpenStreetMap, official lists | `roads`, `pois`, `companies` (section 9) |

## Map display

- Basemap: WeMap vector style `wemap://osm-bright/style.json`, served by `apis.wemap.asia` and drawn with `wemap-gl-js` 0.0.4 (a Mapbox GL JS fork), with the key in `VITE_WEMAP_ACCESS_TOKEN`. It replaces the Esri World Light Gray Canvas. Licence: the package declares "SEE LICENSE IN LICENSE.txt" but ships no licence file, and its README only says the copyright belongs to WeMap. The WeMap terms of service for the key were not found or reviewed, so the basemap licence is unconfirmed. No project data derives from the basemap.
- Attribution: one control in the map corner. The SDK adds the credit carried by the basemap style, followed by "KCN: © OpenStreetMap · Ranh giới: MIT · Dân số xã: WorldPop (CC BY 4.0) · Chỉ đường: WeMap, GraphHopper". The exact basemap wording comes from WeMap's style and was not checked in a live browser. It is the only source text in the interface.
- Controls: scale, geolocation, fullscreen and the WeMap style switcher (`WeStyleSelector`, six styles). Each style change re-adds the data layers.
- Global search: `/search` finds communes, points of interest, companies and named roads in the database, accent-insensitively. Nothing is sent to an outside geocoder.
- Choropleths: five classes from quantile breaks computed on the API values in the browser, so no thresholds are hardcoded. Population and density use one teal sequential hue. Units without data show a grey class.

## 9. Đồng Nai market research layers (Task 17, branch feature/dong-nai-market-research)

The final-term brief was changed to one province, Đồng Nai (`province_code` 75, the 2025 structure that includes the former Bình Phước: 95 communes and wards), with six layers on a WeMap map. The focus province is the `focus_province` setting (default `75`).

| Layer | Table | Source | Level | Count |
|-------|-------|--------|-------|-------|
| Province boundary | `provinces` | MIT boundary dataset (section 1) | A | 1 |
| Communes and wards | `communes` | MIT boundary dataset (section 4) | A | 95 |
| Streets and alleys | `roads` | OpenStreetMap, Geofabrik Vietnam extract | C | 163,865 lines (every one inside a commune; 422 clipped segments outside all communes are dropped) |
| Points of interest | `pois` | OpenStreetMap, Geofabrik Vietnam extract, plus WeMap venues (section 14) | C | 57,722 (4,040 OpenStreetMap and park points, 53,682 WeMap) |
| Population by commune | `communes.population` | Letter 2896/BNV-CQĐP (section 5.1) | B | 95 |
| Population estimate by commune | `communes.population_worldpop` | WorldPop R2025A (section 5.2) | C | 95 |
| Companies | `companies` | Dong Nai industrial zone authority lists, plus OpenStreetMap | B and C | 3,190 (2,588 official lists, 251 OpenStreetMap, 351 directory) |

### 9.1 Roads and alleys

`python -m app.etl osmlayers` reads `data/raw/osm/vietnam-latest.osm.pbf` (layer `lines`, `highway` tagged), clips to the province polygon and writes `data/processed/dong_nai_osm.gpkg`. `import` loads it into `roads`. Classes (Task 19, five): `national` (motorway, trunk, or a `ref` starting with QL, CT or AH; 2,031), `provincial` (primary, secondary, or a `ref` starting with ĐT, DT or TL; 1,948), `inter_commune` (tertiary, unclassified; 4,059), `local` (residential, living_street; 74,198), `alley` (service, track, path, footway, pedestrian; 82,051). A `_link` suffix is ignored and a `ref` never turns an alley into a larger class. Other `highway` values are dropped. Licence ODbL 1.0. Limitation: alley coverage depends on community mapping and is thin in rural communes. `GET /tiles/roads/{z}/{x}/{y}.pbf` serves Mapbox vector tiles built by PostGIS (`ST_AsMVT`): below zoom 10 only `national`, below 12 adds `provincial`, below 13 `inter_commune`, below 14 `local`, from 14 all classes.

### 9.2 Points of interest

Same file, layers `points` and `multipolygons` (polygons reduced to a representative point). Ten groups from the tags (`POI_RULES`, `backend/app/etl/osm_layers.py`; the first matching rule wins):

| Group | Tags |
|---|---|
| `education` | amenity school, kindergarten, college, university |
| `healthcare` | amenity hospital, clinic, doctors, pharmacy, dentist |
| `financial` | amenity bank, atm |
| `food` | amenity restaurant, cafe, fast_food |
| `commercial` | any shop tag, amenity marketplace |
| `accommodation` | tourism hotel, guest_house, motel |
| `public_services` | amenity townhall, police, post_office, fire_station; leisure park, sports_centre, stadium; tourism attraction |
| `religion` | amenity place_of_worship |
| `transportation` | amenity bus_station, fuel; highway bus_stop; railway station; aeroway aerodrome |
| `industrial` | the 33 industrial parks of `industrial_parks` and the "Cụm công nghiệp" polygons of OpenStreetMap |

Counts: transportation 1,222, commercial 860, education 511, religion 493, food 352, public_services 278, healthcare 150, financial 90, accommodation 48, industrial 36. About 89% carry a name. Coverage of food and shops is below the real number of businesses.

### 9.3 Companies

Two inputs, merged by `merge_companies` in `backend/app/etl/companies.py`.

- Official lists: the authority publishes two spreadsheets of investment projects in industrial parks, `QLDN-25-NN.xlsx` (foreign-invested) and `QLDN-25-VN.xlsx` (domestic), at `https://dnieza.dongnai.gov.vn/Shared%20Documents/`, linked from `https://dnieza.dongnai.gov.vn/Pages/gioithieu.aspx?CatID=74`. They are saved unchanged in `data/raw/dnieza/`. `python -m app.etl companylists` reads them (standard library only) and writes `data/raw/dong_nai_companies.csv` with company name, park and the first 250 characters of the project objective. 2,663 unique company and park pairs across 63 park names. The lists carry no street address and no coordinates. Park names are matched to `industrial_parks` by normalised name plus the documented aliases (`PARK_ALIASES`). Rows whose park has no known location (75) are skipped, never placed by guess. Statistical year: the file name says 2025; the lists carry no date.
- OpenStreetMap: features with a name and `office=company|it|logistics|industrial`, `man_made=works`, `craft`, `building=industrial`, or `landuse=industrial` whose name is not a park ("Khu công nghiệp", "KCN", "Cụm công nghiệp"). 291 extracted, 251 kept after merging. Level C.

Coverage (checked 2026-12-28): 3,190 rows are about 6% of the 49,182 active companies counted in the 2026 Economic Census review of the province (https://baophapluat.vn/dong-nai-day-nhanh-tong-dieu-tra-kinh-te-nam-2026.html). The chairman of the city reported about 35,000 active out of more than 80,000 registered (https://danviet.vn/tp-dong-nai-muon-but-pha-kinh-te-bai-toan-hang-chuc-nghin-doanh-nghiep-chua-hoat-dong-duoc-dat-ra-d1466972.html); the difference is not explained. Both are press figures, used only for reconciliation. 48 of the 95 communes have no company row, which means no data and not zero companies. The Companies page says so.

Parks used for companies only: six parks of the lists have a point in `COMPANY_PARK_POINTS` (`backend/app/etl/companies.py`) and no row in `industrial_parks`, or a row without coordinates, so the housing demand and scoring model does not change. Their companies have `location_precision` `park` and an empty `park_code`.

| Park | Rows in the list | Point |
|---|---|---|
| Chơn Thành I | 41 | OpenStreetMap way 597919509, `name:vi` "Khu Công Nghiệp Chơn Thành I" |
| Minh Hưng - Hàn Quốc | 69 | WeMap venue with the park name, `node/30031164` |
| Nam Đồng Phú | 24 | WeMap venue with the park name, `node/7386476` |
| Minh Hưng III | 43 | Approximate: OpenStreetMap node 7301006185 (Dongwha, a company of this park) |
| Suối Tre | 23 | Approximate: unnamed industrial polygon, OpenStreetMap way 714064294, surrounded by four WeMap venues of companies of this park |
| Tân Phú | 4 | Approximate: OpenStreetMap way 1327150180 (Chang Shin Đồng Nai, a company of this park) |

Still skipped, no reliable location: Agtex Long Bình (11), Chơn Thành II (10), Việt Kiều (4), "DN TRONG KTT" (28), rows without a park and rows with an address outside the province.

Industry: `classify_industry` in `backend/app/etl/industry.py` folds the project objective (accents and case removed) and applies the keyword groups in a fixed order; the first group with a match wins, no match gives `unknown`. Order: `industrial_infrastructure`, `real_estate`, `it`, `food_beverage`, `manufacturing`, `logistics`, `construction`, `retail`, `other_services`. OpenStreetMap companies use their tags (`office=logistics` and `office=it` map to the same groups, `man_made=works` to `manufacturing`), otherwise `unknown`. Result with the directory included: manufacturing 2,042, unknown 348, construction 230, real_estate 230, food_beverage 132, logistics 63, it 50, industrial_infrastructure 49, retail 26, other_services 20. `location_type` is `operating_site` for the 2,588 official rows (projects inside a park) and `unknown` for the OpenStreetMap and directory rows. `tax_code` and `address` are empty for every source; the interface shows a dash.

`location_precision` records how a point was found: `exact` (OpenStreetMap point, or a manual row matched by the same folded name to an OpenStreetMap feature: 41 rows plus the 251 OpenStreetMap rows), `address` (Nominatim result inside the province; no row has this value yet because the lists carry no address) or `park` (the park point: 2,547 rows). Companies at `park` precision share the park's point; the map clusters them and the popup says "Theo khu công nghiệp". Never read their position as the factory location. `python -m app.etl geocode` also fills empty coordinates of the company CSV from Nominatim (cache in `data/raw/nominatim/`), accepting only points inside the province.

Company directory (Task 20): `data/raw/dong_nai_companies_directory.json` holds 351 companies listed on yellowpages.vn (name, address, tax code when listed, listing URL, industry group), collected on 2026-12-21. The project team typed the coordinates, so `location_precision` is `exact` but unverified, and the coordinates are unverified. The industry is the group of the listing, matched to the platform list without keyword rules (construction 174, manufacturing 55, IT 46, logistics 35, industrial infrastructure 23, food and beverage 18). Two companies are listed under two groups and appear twice. Tax codes: 114 of 351. The licence of the directory has not been checked. `import` loads the file with the other company layers (`load_companies`).

### 9.4 Population by commune

The brief asks for population by commune and ward. The 2025 resolution that rearranged the commune units of Đồng Nai (Nghị quyết 1662/NQ-UBTVQH15, 16/06/2025) lists the 95 units but gives no population or area per unit; the figures sit in Government project 379/ĐA-CP of 09/05/2025, which was not obtained. Since Task 21 the interface shows the letter 2896/BNV-CQĐP figures. Replacing them with the project annex or the provincial statistics office table would raise them to.

## 10. Spatial analysis methods (Tasks 19 and 28)

- **Buffer.** Points inside the radius use `ST_DWithin` on `geography` (metres). The population estimate adds, for each commune that intersects the buffer, its population times the share of its area inside the buffer (`ST_Intersection` area over commune area, both on `geography`). It assumes people are spread evenly over a commune, which overstates rural land and understates built-up land, so it is an estimate.
- **Density.** Population, points of interest or companies divided by the statistical commune area in km². Quantile breaks are computed on the API values.
- **Market gap.** Three inputs per commune: population density (persons per km²), road access (km of national, provincial and inter-commune road per km²) and competition (target points per 10,000 people, inverted). Each input is scaled to 0 to 100 with min-max over the ranked communes (a constant input scores 0). Score = weighted sum, default weights 0.4, 0.3, 0.3, which are the team's choice and must sum to 1. It is a screening score, not a revenue forecast.
- **Business groups.** The two sources name the same kind of place in several ways (`tạp hóa`, `tạp hoá`, `convenience`). `TARGET_GROUPS` in `backend/app/taxonomy.py` joins them into 12 groups. General words such as `cửa hàng` belong to no group, unless the name is that of a known chain.
- **Not enough data.** A commune with fewer than 100 points of interest (the median is 435) is not ranked: a low count there says more about the sources than about the market. The threshold is the team's choice. 8 of 95 communes are set aside: Bù Gia Mập, Đak Lua, Phú Trung, Thanh Sơn, Lộc Thạnh, Xuân Quế, Hưng Phước and Phú Lý.
- **Customer group.** The first input can follow another group: companies per km² for workers, education points per km² for students, transport points per km² for travellers. These are counts of places, not of people. Companies in the data are mostly inside industrial parks, so the worker input favours park communes.
- **Median comparison.** The commune panel shows each figure beside the median of the 95 communes.
- **Rank stability.** The ranking is repeated under seven weightings: the chosen one, and each weight times 0.8 or 1.2, rescaled to sum to 1. It measures sensitivity to the weights only, not to errors in the data.

### 10.1 Check against real chains

`GET /spatial/market-gap/validation` asks how many stores of a chain lie in the 20 communes with the highest score. Stores closer than 100 m to each other count once, because both sources can hold the same store. The chain is left out of its own competition input. The weights are the defaults and were not tuned to the result.

| Chain | Stores | Model | Model without competition | Population density | Total population | Random |
|---|---|---|---|---|---|---|
| Bách Hóa Xanh | 185 | 38.4% | 47.0% | 43.2% | 48.7% | 21.1% |
| Điện Máy Xanh | 85 | 37.7% | 48.2% | 50.6% | 58.8% | 21.1% |
| Thế Giới Di Động | 64 | 50.0% | 65.6% | 64.1% | 67.2% | 21.1% |
| Pharmacy chains | 14 | 57.1% | 92.9% | 78.6% | 92.9% | 21.1% |

The model beats chance and loses to both population baselines for all four. It shows where a kind of place may be missing; it does not predict where a chain will open. Limits: the sources cover populated communes better, which favours the baselines; existing stores are where competition is already high, which the score counts against a commune; 14 pharmacies are a small sample. The column without competition keeps the other two weights and drops the penalty: it rises for all four, so most of the loss comes from that penalty. The score keeps it, because its purpose is to find places with little supply.

### 10.2 Travel time

- Speeds are assumptions of the team: walking 4.5 km/h; motorbike 40, 35, 30, 20 and 10 km/h for national, provincial, inter-commune, local and alley roads. Traffic, lights and turns are not counted.
- Motorways are closed to both modes. One-way streets bind motorbikes only. OpenStreetMap access tags are respected. Roads that cross without a shared node (a bridge) are not joined.
- The site is attached to the nearest usable road within 300 m; the way to it counts at walking speed. The zone is the reached road plus 100 m on each side.
- Roads outside the province are not in the data, so zones near the border are too small. The road graph has two large parts that do not connect inside the province (63% and 36% of the nodes); a zone never crosses from one to the other.
- Distance check against 33 WeMap routes stored in `road_calibration` and its cache: median absolute deviation 8.1%, median signed deviation +6.3%, 28 of 33 within 20%. The largest gaps are Chơn Thành (+51%), Tân Khai (-46%) and Long Thành (+40%). Eight other pairs could not be compared (no road within 300 m, or no path). The WeMap profile is for cars and may use motorways, so part of the gap is expected.

Directions use the same graph, speeds and rules. Edge shapes are simplified to 0.00001 degrees; lengths are measured before that. The former Đồng Nai and Bình Phước networks do not connect inside the province, so a route between them (for example Biên Hòa to Đồng Xoài) is reported as not found.

### 10.3 250 m grid (pilot: Trấn Biên)

WorldPop R2025A pixels (about 100 m) are split into 5 by 5 points, summed into 250 m cells (EPSG:32648) and scaled so that the cells add up to the population of letter 2896/BNV-CQĐP. The distribution inside the ward is modelled, not surveyed. The score uses the residents of the cell, the distance to the nearest inter-commune or larger road, and the points of the chosen group within 500 m of the cell centre. It uses residents and not density, because a sliver of a cell at the ward border can have a high density with few people. Cells with fewer than 10 residents are not ranked.

### 10.4 Places suggested inside a commune

Candidates are points every 150 m along the roads of the commune, without alleys and motorways. Three inputs within 400 m, with the default weights 0.4, 0.3 and 0.3 (the team's choice): places that draw people (education, health, transport, finance and public service points, plus companies with their own location), distance to the nearest inter-commune or larger road, and existing points of the chosen group (inverted). Companies placed at the centre of their park are left out, because many share one point. A candidate with fewer than 10 points of interest within 400 m is not compared, and a commune with fewer than 100 is not scored. The five best places are at least 400 m apart. No rent, land or planning data is used: the list says where to look first, not where to open.

## 11. Data quality formulas (Task 19)

Computed live by `GET /datasets/{id}/quality`:

| Metric | Formula |
|---|---|
| Completeness | rows with every required field / rows. The required fields of each dataset are listed in `DATASETS` in `backend/app/services/dataset_service.py` (for example a company needs name, industry code and geometry) |
| Coordinate validity | rows with a valid geometry inside the Vietnam bounds / rows |
| Geographic coverage | rows inside the Đồng Nai boundary / rows (roads: rows with a commune) |
| Duplicate rate | rows with the same folded name within 50 m of an earlier row / rows (points of interest, companies) |
| Verification rate | rows with `verified_at` / rows (points of interest, companies) |

## 12. Administrator uploads (Task 19)

Each upload creates a `data_sources` row named "Administrator upload - <file>" and its rows carry `edited_at`. An upload never claims an official source. Rows must lie inside Đồng Nai and pass the checks in `docs/api.md` (`POST /datasets/import`).

## 13. Worker housing extension (Task 20)

The extension restores the worker housing inputs and the demand and scoring model of Tasks 9 to 18 for Đồng Nai. The files are entered by hand under `data/raw/` (not in git) and loaded by `python -m app.etl housing` or `import`. Every row carries a source, URL, access date (13 December 2026) and to D. The model is a screening tool: its demand figures are estimates and the interface prefixes them with "≈". Loaded rows: 2 housing projects, 1 rent band, 1 worker total, 1 road calibration row, and 2,868 commune to park distances in `commune_access`.

### 13.1 Worker and social housing projects (2)

Only projects named in a news article or official page with a unit count are entered, with the URL, the article date and the quoted fragment in `data/raw/housing_projects.csv`. `data_status` `official`. Coordinates are approximate, as the row note states.

| Code | Project | Units | Status | Source |
|---|---|---|---|---|
| 75-H01 | Nhà ở xã hội Trung tâm dịch vụ KCN Bàu Xéo | 624 | operating | VnEconomy 23/08/2025, https://vneconomy.vn/dong-nai-dong-loat-khoi-cong-nhieu-du-an-nha-o-xa-hoi.htm |
| 75-H02 | iDT Long Thành | 638 | under construction | CafeLand 19/05/2025, https://cafeland.vn/tin-tuc/khoi-cong-hon-600-can-nha-o-xa-hoi-tai-dong-nai-138507.html |

### 13.2 Rent (1 sourced row)

Published price per m² per month, converted to the monthly rent of a 30 m² room (the conversion is an estimate).

| Locality | VND per m² per month | 30 m² room, VND per month | Source |
|---|---|---|---|
| Đồng Nai | 25,000 to 90,000 (buildings up to 7 storeys) | 750,000 to 2,700,000 | Decision 68/2024/QĐ-UBND, via https://thuviennhadat.vn/bat-dong-san/gia-thue-nha-o-xa-hoi-tai-dong-nai-hien-nay-la-bao-nhieu-24156.html |

### 13.3 Worker total

| Locality | Workers in parks | Out-of-province share | Source |
|---|---|---|---|
| Đồng Nai | 1,200,000 | 0.5 (lower bound) | Nhân Dân 27/01/2026, https://nhandan.vn/cham-lo-tet-cho-cong-nhan-o-dong-nai-post939336.html: "Đồng Nai hiện có 43 khu công nghiệp đang hoạt động, thu hút hơn 1,2 triệu lao động". The article does not state whether former Bình Phước is included; 43 operating parks matches the merged province. The database holds 37 of these parks, so the per-park allocation is an upper estimate |

The out-of-province share 0.5 comes from "chiếm hơn 50% là lao động ngoài tỉnh" (618,000 workers in 31 parks; Nhân Dân special report, https://special.nhandan.vn/Cau-chuyen-tu-cai-noi-cong-nghiep/index.html, published 10/02/2023, statement of the Deputy Chairwoman of the provincial People's Committee). It is a lower bound and replaces the Bắc Ninh default 0.72. A user value (`m`) overrides it. The previous total, 730,000 union members at the 32 former Đồng Nai parks (Đại biểu Nhân dân 08/09/2025, https://daibieunhandan.vn/print/10385980.html), is kept here for reconciliation only.

Workers per park are allocated from the total by area × occupancy. The total is a model input labelled with its level, not a reconciled official count.

### 13.3a Where workers live (`housing_stock.csv`, table `housing_stock`)

Province-level figures, transcribed by hand on 2026-12-25. They have no location, so they are shown on the housing page ("Đã có chỗ ở" and the panel "Chỗ ở hiện có của công nhân") but do not enter the per-park demand and gap model, whose supply is social housing near parks only.

| Category | Value | Year | Source |
|---|---|---|---|
| `rental_rooms` | 150,000 rooms | 2026 | Lao Động 01/10/2026 (Công đoàn Việt Nam repost), https://congdoanvietnam.vn/cham-lo-doan-vien/dong-nai-xay-hang-nghin-nha-o-xa-hoi-mo-co-hoi-an-cu-cho-cong-nhan-45664.tld: "Thống kê của Công đoàn Đồng Nai ... khoảng 150.000 phòng trọ, đáp ứng chỗ ở cho 450.000 công nhân lao động" |
| `rental_room_places` | 450,000 persons | 2026 | same |
| `social_housing_persons` | 26,400 persons | 2024 | VietnamPlus 21/05/2024, https://www.vietnamplus.vn/dong-nai-go-vuong-ve-xay-dung-nha-o-de-cong-nhan-som-co-chon-an-cu-post954532.vnp: "các dự án nhà ở xã hội hiện nay mới đáp ứng được khoảng 26.400 người (6,5% nhu cầu)" (provincial Party Committee leadership) |
| `social_housing_unmet` | 384,200 persons | 2024 | same article and speaker: "còn khoảng 384.200 công nhân hiện nay đang thuê trọ có nhu cầu thuê, thuê mua nhà ở xã hội" (26,400 + 384,200 is 410,600; the article gives a need of 410,000) |
| `own_home_share` | 0.30 | 2024 | same article: "khoảng 30% số lao động có nhà ở, còn lại đang phải thuê nhà trọ" (narration, no named source) |
| `social_housing_units_completed` | 2,214 units | 2026 | Dân Trí 20/12/2026, https://dantri.com.vn/bat-dong-san/dong-nai-hoan-thanh-hon-3000-can-nha-o-xa-hoi-trong-nam-2026-20261220141007373.htm (Department of Construction, units completed in 2026 up to 20/12; year-end forecast 3,055) |

Limitations: the rental room figures carry no survey date and appear unchanged since 2021 (VnEconomy 21/11/2021, Thanh Niên 28/12/2021, dongnai.gov.vn 20/11/2024), so they most likely describe Đồng Nai before the 2025 merger, without former Bình Phước. The 2024 figures are also pre-merger. The housing page shows "Đã có nhà ở xã hội" (26,400), "Chưa có nhà ở xã hội" (384,200), "Đang ở trọ tư nhân" (450,000) and "Chưa có nơi ở" as "—" with a note: no source counts workers without any housing, and subtracting the pre-merger rental room count from the model demand would give a misleading 0. No source gives the capacity of company dormitories in Đồng Nai.

### 7.5 Parks from the OpenStreetMap extract

- **Source**: Geofabrik Vietnam extract, https://download.geofabrik.de/asia/vietnam-latest.osm.pbf, licence ODbL 1.0, stored in `data/raw/osm/` (not in git). Read with pyogrio (GDAL OSM driver, layer `multipolygons`).
- **Filter** (`backend/app/etl/osm_parks.py`, `python -m app.etl osmparks`): only the focus province; `landuse=industrial`; name starts with "Khu công nghiệp" or "KCN" (clusters, "Cụm công nghiệp", are excluded); waste treatment parks are dropped; parts with the same normalised name are merged; parks under 10 ha are dropped; a polygon is skipped when its normalised name, or its name without "mở rộng", matches a park in `industrial_parks.csv`, or when a CSV park point lies inside it.
- **Output**: `data/raw/industrial_parks_osm.csv`, `data_status` `derived`, code `<province>-osm-<w|r><osm id>`, the OSM object URLs in the row notes. Area is the polygon area in EPSG:3405 (gross, includes roads and green space). Occupancy is empty and the model uses 1.

The Overpass API was not used: it answered that the client was permanently banned. Nominatim search, one request every 1.2 seconds with a generic User-Agent and a local cache, located the parks of 7.1.

Removed in Task 18: the other provinces' parks, housing, rent and worker rows, the national estimate of worker totals and rents, and the MOCK DATA set.

### 13.4 Road distance factor k (WeMap routing)

- **Source.** WeMap route API `https://apis.wemap.asia/v2/route-api/route`, profile `car` (GraphHopper routing on OpenStreetMap data). Accessed by `python -m app.etl roadcal` on 14/12/2026. Licence: WeMap API terms of use for the responses, ODbL for the OpenStreetMap data. Only the road distance in metres is kept. The key is read from `WEMAP_ACCESS_TOKEN` and is never written to the cache.
- **Method.** Each commune and ward whose nearest park (by straight line from `ST_PointOnSurface` to the park point, `commune_access`) lies within 40 km gets one route to that park. The ratio is road distance divided by straight-line distance. Ratios outside 1 to 3 are excluded (they come from routes that snap to a far road or from identical points). Per province the factor `k` is the median of the valid ratios, with the 25th and 75th percentiles and the sample size stored beside it.
- **Result of the run.** 2,252 communes and wards routed across the country; 2,143 valid ratios; 60 with no route returned (HTTP 400 or an empty path, cached as no route); 49 excluded by the range. Only the Đồng Nai calibration is imported into `road_calibration`. Six pairs have a straight distance under 100 m and a road distance of 0 m, because the park point sits on the commune point (for example commune 04123 and park 14-01). They are excluded, and the map shows no route for those communes. The park coordinates behind them should be checked.
- **Use.** `/demand`, `/score` and `/sensitivity` use `k` from this table when the request omits `k`, labelled ("measured from WeMap road routes"). With no measurement, 1.3. A value sent by the user is a override. The Scoring screen shows the automatic mode by default.
- **Files.** `data/raw/wemap_routes/` (one JSON per commune-park pair with `road_m`, not committed), `data/processed/road_ratios.csv` (every pair with straight and road distance and ratio), `data/processed/road_calibration.csv` (per province). The `import` step loads the calibration into `road_calibration` with its own `data_sources` row.
- **Limits.** Routes run from the representative point of the commune, not its boundary, and to the park point, not its gate. The sample covers only communes within 40 km of a park. The API quota and terms for batch use were not checked; the run made about 2,300 requests with a 0.2 s pause and retried 429 and 5xx responses up to three times. A 401 or 403 stops the run.

## 14. WeMap venues added to points of interest

| Field | Value |
|---|---|
| Source | WeMap `geocode-1/search` venues for ten groups of keywords (60 keywords, 27,480 searches), kept in `wemap_pois` (115,026 rows). 31,466 circles still saturated (more than 40 results at the deepest split), so coverage is incomplete |
| Added to `pois` | 53,682 venues (command `python -m app.etl wemappois`, function `add_missing_pois`) |
| Rule | The venue is not the same OpenStreetMap object as an existing point (id match, 269 venues), lies inside a commune polygon (nearest commune within 100 m otherwise), has a name that contains a venue word (`NAME_RULES` in `backend/app/etl/wemap_pois.py`), and the name does not look like a person name (a surname from a list of 48, followed by one to three words) |
| Category | The first matching venue word in the name, groups checked from the most specific (health, education, finance, religion, lodging, public services, transport, industry, food, shops). `subtype` holds the matched word |
| Left out | About 27,000 named venues without a venue word (for example "Nhà Ông Nghi", "Điểu Diên"), about 19,000 person-like names, venues without a name |
| Limitations | The group follows the name, so a misleading name gives a wrong group (a shop named after a bank, "Bệnh Xá Công An" under public services). The person-name filter is a heuristic. A sample of 40 added venues showed no clear mismatch. Licence terms of WeMap unverified, underlying records ODbL |

The buffer analysis draws at most 1,000 points of interest and 1,000 companies nearest to the centre; its counts and tables include every point.
