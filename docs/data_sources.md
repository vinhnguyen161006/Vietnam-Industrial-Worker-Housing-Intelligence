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

## Summary

| Dataset | Year | Status | Used in table |
|---|---|---|---|
| Province codes (QD 19/2025) | 2025 | official | `provinces.province_code` |
| Mapping 63 to 34 units (Resolution 202/2025) | 2025 | official | mapping file, population aggregation |
| Province boundaries | 2025 | derived | `provinces.geometry` |
| Population and density (NSO 2025) | 2025 | derived | `population_statistics` |

## Map display

- Basemap: OpenStreetMap standard tiles (`tile.openstreetmap.org`), attribution shown on the map. The CARTO basemap was dropped because it now requires an API key and shows a watermark.
- Density choropleth: five classes from quantile breaks computed on the API values in the browser, so the classes adapt to the data and no thresholds are hardcoded. Colours are a single blue ramp validated as an ordinal ramp (one hue, monotone lightness, lightest step above 2:1 against the map surface). Provinces without density show a grey "No data" class.
