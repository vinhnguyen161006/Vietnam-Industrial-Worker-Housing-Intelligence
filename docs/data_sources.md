# Data sources

Status values: `official` means published as is by a Vietnamese government body. `derived` means transformed by this project. `mock` means synthetic data for development only. No mock data is used in the current dataset.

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
| Counts | 3,321 units in total: 2,599 communes, 709 wards, 13 special administrative regions. Bắc Ninh 99, Hải Phòng 114, Đồng Nai 95 |
| Structure | 2025 (`administrative_version` `2025-07-01`). Unit types follow the source file |
| Licence | MIT |
| Confidence | A (boundaries) |
| Access date | 13 December 2026 (`collection_date` of the `data_sources` row) |
| Checksums | sha256 of each file in `data/raw/boundaries/manifest.json` |
| Limitations | Repackaged from official sources; verify before publication. Point-on-surface of 4 units lies outside its province polygon in the source: 06709 Móng Cái 2 and 06886 Hải Lạng (province 22), 21607 Nhơn Châu (province 52, point in 66), 30811 Sơn Hải (province 91). Cause not verified. They are kept, pinned in `tests/test_communes_geography.py`, not corrected silently |

Version check: the units JSON at release v5.2.0 (`62b1abd`) is byte-identical to the pinned file (sha256 `965c9a2a…`). The pin is unchanged. The 9-city flag in that file reflects 2026 changes and is not used.

## 5. Commune population (308 units of three localities, level C)

No official per-commune population table was found. The 2025 reorganisation proposals of Bắc Ninh, Hải Phòng and Đồng Nai were searched. Only legal summaries and headline counts were found (Bắc Ninh 99 units, Hải Phòng 114, Đồng Nai 95). A third-party Bắc Ninh table was inconsistent and was not used.

Commune population for the 308 units is therefore a WorldPop estimate (level C, as allowed in `CLAUDE.md`):

| Field | Value |
|---|---|
| Source | WorldPop R2025A, constrained 100 m population, Vietnam, reference year 2025 |
| URL | https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/VNM/v1/100m/constrained/vnm_pop_2025_CN_100m_R2025A_v1.tif |
| File | `data/raw/worldpop/vnm_pop_2025_CN_100m_R2025A_v1.tif` (git-ignored), sha256 `21f403884d5a2d3a0961f75ef66dea51c43fcc9e2e99d4e43cbcceafd6774540` |
| Access date | 13 December 2026 |
| Method | Sum of cells whose centre lies inside each commune polygon (`rasterio.mask`, no partial-cell weighting). Command: `python -m app.etl worldpop` |
| Output | `data/raw/commune_population/commune_population.csv` (308 rows), imported with `confidence_level` C |
| Licence | CC BY 4.0 (attribution shown in the UI) |
| Limitations | Estimate from a gridded model, not a census count. Reference date and method differ from NSO 2025 |

Reconciliation with the NSO 2025 province totals (`data_quality`, check `population_reconciliation`):

| Locality | Commune sum (WorldPop) | NSO 2025 province total | Deviation | Status |
|---|---|---|---|---|
| Bắc Ninh (24) | 3,341,050 | 3,572,300 | −6.5% | warn (above 5%) |
| Hải Phòng (31) | 4,127,026 | 4,149,900 | −0.6% | pass |
| Đồng Nai (75) | 4,305,832 | 4,493,700 | −4.2% | pass |

The Bắc Ninh warning is shown in the UI and is not corrected.

## 6. Area reconciliation with Resolution 202/2025/QH15

Source: Resolution 202/2025/QH15, Article 1 paragraphs 1 to 23, as printed in the LuatVietnam English translation (https://english.luatvietnam.vn/co-cau-to-chuc/resolution-202-2025-qh15-reorganization-of-provincial-level-administrative-divisions-402728-d1.html, accessed 13 December 2026). Stored in `data/raw/resolution_202_2025_province_area.csv` (23 rows). The figures were checked against the page text. The English translation is not the official Vietnamese text. The Vietnamese text was not read.

The resolution gives a natural area and population only for the 23 merged units. The other 11 units are listed as unchanged without figures, so they cannot be reconciled with this source.

Result (GIS area from the boundary polygons vs resolution area, and NSO 2025 area vs resolution area):

| Finding | Detail |
|---|---|
| NSO area vs resolution | Within 0.3% for all 23 merged units. Checked by `tests/test_resolution_202.py` (tolerance 1%) |
| GIS area vs resolution | Above 2% for six merged units: Khánh Hòa (56) +43.7%, Cà Mau (96) −4.1%, Hải Phòng (31) −3.4%, Ninh Bình (37) −2.9%, Đà Nẵng (48) +2.8%, Đồng Tháp (82) −2.1%. Quảng Ninh (22, unchanged unit, no resolution figure) differs from NSO by −9.3% and is not reconciled |
| Conclusion | The NSO and resolution areas agree. The differences come from the boundary polygons (dataset pinned at `8b78ba5`), not from the statistics. Polygons were not corrected. The cause in the polygons is not verified |

The seven GIS gaps above 2% are pinned in `tests/test_geography.py` (`KNOWN_AREA_GAPS`).

## Summary

| Dataset | Year | Status | Used in table |
|---|---|---|---|
| Province codes (QD 19/2025) | 2025 | official | `provinces.province_code` |
| Mapping 63 to 34 units (Resolution 202/2025) | 2025 | official | mapping file, population aggregation |
| Province boundaries | 2025 | derived | `provinces.geometry` |
| Population and density (NSO 2025) | 2025 | derived | `population_statistics` |
| Commune and ward boundaries (3,321) | 2025 | derived | `communes.geometry` |
| Commune population (WorldPop R2025A, 308 units) | 2025 | derived, level C | `communes.population` |

## Map display

- Basemap: OpenStreetMap standard tiles (`tile.openstreetmap.org`), attribution shown on the map. The CARTO basemap was dropped because it now requires an API key and shows a watermark.
- Density choropleth: five classes from quantile breaks computed on the API values in the browser, so the classes adapt to the data and no thresholds are hardcoded. Colours are a single blue ramp validated as an ordinal ramp (one hue, monotone lightness, lightest step above 2:1 against the map surface). Provinces without density show a grey "No data" class.
