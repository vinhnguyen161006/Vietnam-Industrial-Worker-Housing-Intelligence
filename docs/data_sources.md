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

## 5. Commune population (all communes and wards, level C)

No official per-commune population table was found. The 2025 reorganisation proposals of Bắc Ninh, Hải Phòng and Đồng Nai were searched. Only legal summaries and headline counts were found (Bắc Ninh 99 units, Hải Phòng 114, Đồng Nai 95). A third-party Bắc Ninh table was inconsistent and was not used.

Commune population for all units is therefore a WorldPop estimate (level C, as allowed in `CLAUDE.md`):

| Field | Value |
|---|---|
| Source | WorldPop R2025A, constrained 100 m population, Vietnam, reference year 2025 |
| URL | https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/VNM/v1/100m/constrained/vnm_pop_2025_CN_100m_R2025A_v1.tif |
| File | `data/raw/worldpop/vnm_pop_2025_CN_100m_R2025A_v1.tif` (git-ignored), sha256 `21f403884d5a2d3a0961f75ef66dea51c43fcc9e2e99d4e43cbcceafd6774540` |
| Access date | 13 December 2026 |
| Method | Sum of cells whose centre lies inside each commune polygon (`rasterio.mask`, no partial-cell weighting). Command: `python -m app.etl worldpop` |
| Output | `data/raw/commune_population/commune_population.csv` (3,319 rows), imported with `confidence_level` C. Hoàng Sa (48) and Trường Sa (56) special zones have no raster cells and get no row, so their population stays `NULL` |
| Licence | CC BY 4.0 (attribution shown in the UI) |
| Limitations | Estimate from a gridded model, not a census count. Reference date and method differ from NSO 2025 |

Reconciliation with the NSO 2025 province totals (`data_quality`, check `population_reconciliation`, all 34 provinces): 32 are within 5%. Two are flagged `warn` and not corrected:

| Province | Commune sum (WorldPop) | NSO 2025 province total | Deviation | Status |
|---|---|---|---|---|
| Bắc Ninh (24) | 3,341,050 | 3,572,300 | −6.5% | warn (above 5%) |
| Điện Biên (11) | 630,580 | 667,400 | −5.5% | warn (above 5%) |

Both warnings are stored in `data_quality`. The Quality tab was removed, so the interface does not show them.

## 7. Industrial parks, housing, rents and worker totals

These files are entered by hand under `data/raw/` and are not in git. `python -m app.etl geocode` then fills missing coordinates and park areas. The loader validates province codes, levels A to D, a source name, URL and access date on every row, and coordinates inside Vietnam. See `backend/app/etl/parks.py` for the columns. All rows were accessed on 13 December 2026.

The interface does not show sources or levels. It shows one attribution line on the map and marks estimates with "≈". Levels stay in the database and feed the data confidence criterion.

### 7.1 Industrial parks (71 imported, plus 6 hand-entered below)

| Locality | Imported | Area | Source of the list |
|---|---|---|---|
| Bắc Ninh (24) | 22 | 5,611 ha | OpenStreetMap |
| Hải Phòng (31) | 17 | 3,309 ha | OpenStreetMap |
| Đồng Nai (75) | 32 | 10,844 ha | 25 from the official table, 7 from OpenStreetMap |

- **Đồng Nai official table**: Đồng Nai Industrial Zones Authority, https://dnieza.dongnai.gov.vn/Pages/kcn.aspx, level B. 32 parks with area and occupancy, no coordinates and no data date. Coordinates come from Nominatim. Seven parks had no OpenStreetMap match carrying their name (Ông Kèo, Agtex Long Bình, Tân Phú, Thạnh Phú, An Phước, Gò Dầu, Suối Tre) and are skipped at import; the `park_missing_location` check warns. The Nhơn Trạch parks are mapped in OpenStreetMap only as one cluster polygon, so they share its point (place_id 259118603); the row note says the location is approximate.
- **OpenStreetMap parks**: named polygons tagged `landuse=industrial` whose name starts with "Khu công nghiệp", found with Nominatim inside each province and checked to lie inside it, level C, `data_status` `derived`, licence ODbL. Clusters (cụm công nghiệp), duplicates, waste parks, extensions and ambiguous names were removed by hand. Hải Phòng parks named in the news but missing from OpenStreetMap (for example VSIP Hải Phòng) are not included. The lists are therefore incomplete for Bắc Ninh and Hải Phòng.
- **Estimates**: area of OpenStreetMap parks is the polygon area in EPSG:3405. Occupancy of OpenStreetMap parks is the province average: Bắc Ninh 0.86 and Hải Phòng 0.87 (VCCI, third quarter 2025), Đồng Nai 0.826 (mean of the official table).

- **Four parks outside OpenStreetMap names**: Tằng Loỏng (1,100 ha) and Đông Phố Mới (100 ha) in Lào Cai from Báo Lào Cai, Gia Lách (100 ha, occupancy 0.7753) in Hà Tĩnh from Báo Hà Tĩnh, Mai Sơn phase 1 (63.74 ha) in Sơn La from CafeLand. Nominatim returned no polygon by name, so each park sits at the point on surface of its commune (Tằng Loỏng, Lào Cai, Nghi Xuân, Chiềng Mung), stated in the row note and approximate. Level B. Đồng Bành (Lạng Sơn, about 162 ha) is not entered: the province is still looking for an infrastructure investor. Lai Châu has no park in the data. Two planned parks, with `status` `planned` and not operating: Thanh An (Điện Biên, 104.6 ha, groundbreaking 07/12/2026, Điện Biên provincial portal, level A, `data_status` `official`) and VSIP Lạng Sơn (599.76 ha, groundbreaking 14/06/2024, Hữu Lũng commune portal, level A, `data_status` `official`). The phase dates in both articles are plans; current status was not verified. Thanh An's planning figure is 107 ha (article of 17/09/2026); both figures are kept in the row notes. Nominatim found no park polygon for either, so their coordinates are the point on surface of the commune (Thanh An 03352, Hữu Lũng 06385), approximate. Hữu Lũng as the commune for the 2024 communes Hồ Sơn and Hòa Thắng is an assumed mapping, not verified.

### 7.2 Worker and social housing projects (101)

Only projects named in a news article or official page with a unit count are entered, one row each, with the URL, the article date and the quoted fragment in `data/raw/housing_projects.csv`. Level B, `data_status` `official`. Coordinates are the point on surface of the commune or ward named in the article, or the point of the industrial park named in it; the row note says which, and the location is approximate. Projects whose article gives no place, or only a unit total, are skipped (Sơn La 1,498 units over three investors, Cao Bằng 200 planned units, Điện Biên about 300 units, Đồng Tháp Bình Thành 2 whose 828 units mix commercial and social housing, Quảng Ngãi HUD Phú Mỹ 294). Statuses follow the article: `planned` when approved or announced and not started.

| Province | Projects | Units | Of which not planned |
|---|---|---|---|
| Hà Nội (01) | 12 | 19,051 | 2,385 |
| Tuyên Quang (08) | 2 | 867 | 0 |
| Lào Cai (15) | 3 | 2,045 | 2,045 |
| Thái Nguyên (19) | 3 | 2,197 | 2,197 |
| Quảng Ninh (22) | 3 | 2,572 | 1,978 |
| Bắc Ninh (24) | 2 | 3,511 | 3,511 |
| Phú Thọ (25) | 6 | 5,174 | 4,134 |
| Hải Phòng (31) | 2 | 3,979 | 3,979 |
| Hưng Yên (33) | 4 | 17,170 | 16,200 |
| Ninh Bình (37) | 2 | 1,667 | 0 |
| Thanh Hoá (38) | 4 | 4,350 | 4,350 |
| Nghệ An (40) | 2 | 397 | 89 |
| Hà Tĩnh (42) | 2 | 2,409 | 2,409 |
| Quảng Trị (44) | 1 | 560 | 560 |
| Huế (46) | 2 | 2,134 | 2,134 |
| Đà Nẵng (48) | 2 | 1,173 | 1,173 |
| Quảng Ngãi (51) | 2 | 7,209 | 1,209 |
| Gia Lai (52) | 2 | 1,512 | 966 |
| Khánh Hoà (56) | 1 | 772 | 772 |
| Đắk Lắk (66) | 2 | 848 | 158 |
| Lâm Đồng (68) | 5 | 2,037 | 2,037 |
| Đồng Nai (75) | 2 | 1,262 | 1,262 |
| Hồ Chí Minh (79) | 5 | 7,031 | 6,229 |
| Tây Ninh (80) | 14 | 9,279 | 1,397 |
| Đồng Tháp (82) | 2 | 414 | 0 |
| Vĩnh Long (86) | 1 | 323 | 0 |
| An Giang (91) | 4 | 2,776 | 2,776 |
| Cần Thơ (92) | 4 | 4,631 | 0 |
| Cà Mau (96) | 5 | 4,132 | 1,241 |

Rules that follow from these data:

- **Supply** `S_k` in the demand model counts only projects that are `under_construction` or `operating`. A `planned` project is not supply yet.
- **Competition** (scoring criterion 5) counts every project within the threshold, planned included, because an announced project still competes for the same tenants. A province with no project in the data gets 0 competing units, meaning no competitor is known, not that none exists.
- Lists come from news search and are incomplete (the Ministry of Construction reported 875 social housing projects nationwide at the end of July 2026). Supply is a lower bound and gaps are an upper bound.
- Bắc Ninh, Hải Phòng and Đồng Nai rows below were entered first and keep their codes.

| Code | Project | Units | Status | Source |
|---|---|---|---|---|
| 24-H01 | NOXH Vân Trung, rental block | 283 | operating | CafeLand 15/06/2026, https://cafeland.vn/tin-tuc/bac-ninh-dua-vao-van-hanh-283-can-ho-cho-thue-dai-han-tai-du-an-nha-o-xa-hoi-van-trung-152438.html |
| 24-H02 | NOXH Vân Trung, project 1 | 3,228 | under construction | Tiền Phong 12/09/2026, https://tienphong.vn/thu-phu-cong-nghiep-phia-bac-co-them-khu-nha-o-xa-hoi-hon-3200-can-post1875733.tpo |
| 31-H01 | Tràng Duệ | 2,500 | operating | Báo Đầu tư 07/12/2025, https://baodautu.vn/hai-phong-thuc-day-nguon-cung-nha-o-xa-hoi-bao-dam-an-sinh-cho-nguoi-lao-dong-d452963.html |
| 31-H02 | Tân Phú Hưng, extension | 1,479 | under construction | same article |
| 75-H01 | Bàu Xéo | 624 | operating | VnEconomy 23/08/2025, https://vneconomy.vn/dong-nai-dong-loat-khoi-cong-nhieu-du-an-nha-o-xa-hoi.htm |
| 75-H02 | iDT Long Thành | 638 | under construction | CafeLand 19/05/2025, https://cafeland.vn/tin-tuc/khoi-cong-hon-600-can-nha-o-xa-hoi-tai-dong-nai-138507.html |

The six rows above are the first entries; the other 95 follow the same format in the CSV file.

### 7.3 Rent (8 sourced rows, level C; 26 estimated rows, level D)

Published prices per m² per month, converted to the monthly rent of a 30 m² room (the conversion is an estimate).

| Locality | VND per m² per month | 30 m² room, VND per month | Source |
|---|---|---|---|
| Bắc Ninh | 106,000 (worker social housing, phường Nếnh) | 3,180,000 | Notice 78/TB-SXD (29/08/2025) of the Bắc Ninh Department of Construction, via https://thuvienphapluat.vn/phap-luat-nha-dat/gia-cho-thue-nha-o-xa-hoi-phuong-nenh-tinh-bac-ninh-la-bao-nhieu-7726.html |
| Hải Phòng | 32,300 to 71,600 (buildings under 5 storeys) | 969,000 to 2,148,000 | Decision 4708/QĐ-UBND (13/12/2024), via https://diendandoanhnghiep.vn/print/10152273.html |
| Đồng Nai | 25,000 to 90,000 (buildings up to 7 storeys) | 750,000 to 2,700,000 | Decision 68/2024/QĐ-UBND, via https://thuviennhadat.vn/bat-dong-san/gia-thue-nha-o-xa-hoi-tai-dong-nai-hien-nay-la-bao-nhieu-24156.html |
| Hà Nội | 48,000 to 198,000 | 1,440,000 to 5,940,000 | Decision 27/2025/QĐ-UBND (effective 14/04/2025), via https://tienphong.vn/gia-thue-nha-xa-hoi-o-ha-noi-cao-nhat-198000-dongm2-post1731138.tpo |
| Tây Ninh | 16,000 to 80,000 (housing built by households and individuals, not project-based) | 480,000 to 2,400,000 | via https://thuviennhadat.vn/du-an-tinh-tay-ninh |
| Hà Tĩnh | 22,900 to 138,100 (projects without public funds) | 687,000 to 4,143,000 | via https://vneconomy.vn/ha-tinh-cong-bo-quy-dinh-khung-gia-thue-nha-o-xa-hoi.htm |
| Vĩnh Long | 8,000 to 36,000 (social housing on public assets) | 240,000 to 1,080,000 | CafeLand 30/09/2026, https://cafeland.vn/tin-tuc/vinh-long-chot-gia-thue-thue-mua-nha-o-xa-hoi-danh-sach-tung-khu-va-muc-gia-cu-the-155446.html |
| Lâm Đồng | from 42,344 (Sông Cà Ty apartment block, Phan Thiết; one value, not a band) | 1,270,000 | CafeLand 07/05/2026 teaser, https://cafeland.vn/tin-tuc/lam-dong-se-hoan-thanh-hon-2000-can-nha-o-xa-hoi-trong-nam-nay-151276.html |

Bands for Hà Nội, Tây Ninh, Hà Tĩnh and Vĩnh Long were read from search result summaries of the linked pages, not from the decisions themselves; check them against the decisions before quoting them.

**Estimated rent (26 provinces, level D).** For every province without a sourced row, `import` adds one row (`backend/app/etl/worker_estimates.py`, `estimate_rent_prices`): the median of the band midpoints of the eight sourced provinces, rounded to 10,000 VND, which is 1,640,000 VND for a 30 m² room. Min and max are equal, `data_status` `derived`, level D, the method is in the notes. The interface marks the figure with "≈". The decisions of Đà Nẵng (79/2026/QĐ-UBND, effective 10/06/2026), Hồ Chí Minh and Đồng Tháp (22/2026/QĐ-UBND) exist but their figures were not confirmed, so those provinces use the estimate until a sourced row is added to `rental_prices.csv`.

### 7.4 Province worker totals

| Locality | Workers in parks | Out-of-province share | Level | Source |
|---|---|---|---|---|
| Bắc Ninh | 568,000 | 0.72 | B | Nhân Dân, https://nhandan.vn/lang-nghe-dong-hanh-cung-nguoi-lao-dong-post959029.html. The share is 1 − 0.279 local share from https://www.quanlynhanuoc.vn/?p=59160 (older data) |
| Hải Phòng | 297,000 (parks and economic zones) | none, the model uses the Bắc Ninh share as a level D default | B | Báo Đầu tư 07/12/2025, same article as 7.2 |
| Đồng Nai | 730,000 | none, Bắc Ninh share as a level D default | C | Đại biểu Nhân dân 08/09/2025, https://daibieunhandan.vn/print/10385980.html. Union members at 32 parks used as a proxy for workers; parks of former Bình Phước are not included, so it is a lower bound |
| Thái Nguyên | 111,074 (workers in industrial parks, KCN only) | none, Bắc Ninh share as a level D default | A | Thai Nguyen provincial portal, 12/11/2026, https://thainguyen.gov.vn/thong-tin-ho-tro-doanh-nghiep/doanh-thu-cua-cac-doanh-nghiep-trong-khu-cong-nghiep-dat-tren-33-7-ty-usd-306675. The article does not say whether the pre-merger Bắc Kạn area is included |
| Ninh Bình | 222,000 (workers in 20 operating industrial zones) | none, Bắc Ninh share as a level D default | B | BNEWS (TTXVN), 25/06/2026, https://bnews.vn/ninh-binh-tang-toc-xay-dung-nha-o-cho-cong-nhan-nguoi-thu-nhap-thap/426332.html (reached through link.gov.vn). News source, not checked against the provincial portal. Merged province |

Workers per park are allocated from the province total by area × occupancy (level C). These totals are model inputs labelled with their level, not reconciled official counts.

### 7.5 National parks from the OpenStreetMap extract (207 parks, level C)

- **Source**: Geofabrik Vietnam extract, https://download.geofabrik.de/asia/vietnam-latest.osm.pbf, licence ODbL 1.0, accessed 13 December 2026, 335,602,969 bytes, stored in `data/raw/osm/` (not in git). Read with pyogrio (GDAL OSM driver, layer `multipolygons`).
- **Filter** (`backend/app/etl/osm_parks.py`): `landuse=industrial`; name starts with "Khu công nghiệp" or "KCN" (clusters, "Cụm công nghiệp", are excluded); waste treatment parks ("chất thải") are dropped; geometries made valid; parts with the same normalised name in the same province are merged (roman numerals I to VI read as 1 to 6); the province is the one containing the polygon's representative point; parks under 10 ha are dropped.
- **No duplicates with 7.1**: a polygon is skipped when its normalised name, or its name without "mở rộng", matches a park in `industrial_parks.csv`, or when a CSV park point lies inside it.
- **Output**: `data/raw/industrial_parks_osm.csv`, 207 parks in 27 provinces, `data_status` `derived`, code `<province>-osm-<w|r><osm id>`, the OSM object URLs in the row notes. Area is the polygon area in EPSG:3405 (gross, includes roads and green space). Occupancy is empty and the model uses 1 (level D).
- **Limits**: OpenStreetMap is incomplete and uneven. Six provinces had no polygon named as a park: Điện Biên (11), Lai Châu (12), Sơn La (14), Lào Cai (15), Lạng Sơn (20), Hà Tĩnh (42; Vũng Áng is mapped as an economic zone, not under a park name). Sơn La, Lào Cai and Hà Tĩnh now have parks from the hand-entered rows of 7.1; Điện Biên, Lai Châu and Lạng Sơn still have none. Hà Nội has only 11 parks, fewer than the official count. Their gap and access are 0.

| Province | Parks | Area (ha) | Province | Parks | Area (ha) |
|---|---|---|---|---|---|
| Hồ Chí Minh (79) | 47 | 14,914 | Quảng Trị (44) | 7 | 523 |
| Tây Ninh (80) | 28 | 6,991 | Thái Nguyên (19) | 6 | 1,143 |
| Ninh Bình (37) | 18 | 3,436 | Quảng Ninh (22) | 6 | 1,035 |
| Hưng Yên (33) | 17 | 3,106 | Thanh Hoá (38), Gia Lai (52), Lâm Đồng (68), Vĩnh Long (86) | 5 each | 537, 1,204, 1,167, 702 |
| Phú Thọ (25) | 13 | 2,330 | Đắk Lắk (66), Đồng Tháp (82), Cần Thơ (92) | 4 each | 425, 867, 720 |
| Hà Nội (01) | 11 | 1,271 | Nghệ An (40), Huế (46), Quảng Ngãi (51), Khánh Hoà (56) | 2 each | 306, 857, 468, 224 |
| Đà Nẵng (48) | 8 | 1,614 | Cao Bằng (04), Tuyên Quang (08), An Giang (91), Cà Mau (96), Hải Phòng (31), Đồng Nai (75) | 1 each | 56, 106, 71, 63, 323 extra, 823 extra |

### 7.6 Estimated worker totals (28 provinces, level D)

No published worker total was found for the provinces outside the three focus localities. `import` fills one for every province that has located parks and no row in `province_workers.csv` (`backend/app/etl/worker_estimates.py`):

- `W_p = d × Σ_k (A_k × o_k)`, with `A_k` the park area and `o_k` its occupancy (1 when unknown).
- `d` is calibrated on Bắc Ninh, the only province with a sourced total and sourced occupancy: 568,000 workers / 4,826 effective ha = 117.7 workers per hectare.
- Rows carry level D, `data_status` `derived`, year 2025, the source name "VIWHI estimate: Bắc Ninh workers per hectare x park area" and the method in the notes. The out-of-province share is the Bắc Ninh 0.72 (level D default). The interface shows these totals with "≈" and never as published figures.
- Examples: Hồ Chí Minh ≈1,755,473; Tây Ninh ≈822,899; Hà Nội ≈149,604; Thanh Hoá ≈63,185; Lạng Sơn ≈70,595 and Điện Biên ≈12,312 (both from planned parks only).
- The sum includes every park in the CSV, planned ones too. Thanh An and VSIP Lạng Sơn are `planned`, so the estimates for Điện Biên and Lạng Sơn count parks that are not yet operating and are likely overstated.
- **Limits**: worker density differs between industries; OpenStreetMap areas are gross and occupancy 1 assumes full parks, so totals are likely overstated where large parks are partly empty (Hồ Chí Minh, Tây Ninh), and understated where OpenStreetMap misses parks (Hà Nội). Replace an estimate by adding a sourced row to `province_workers.csv`; the estimate is then skipped.

### 7.7 Mock data

`data/mock/` holds a synthetic set (10 parks and 5 housing projects per locality, 3 rent bands, 3 worker totals) labelled `MOCK DATA - synthetic placeholder, not real`, `data_status` `mock`, level D, seeded with 42. It is used by tests and is not loaded for the demo. A normal `import` deletes it.

The Overpass API was not used: it answered that the client was permanently banned. Nominatim search, one request every 1.2 seconds with a generic User-Agent and a local cache, located the parks of 7.1; the national parks of 7.5 come from the Geofabrik extract file.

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

The seven GIS gaps above 2% are pinned in `tests/test_geography.py` (`KNOWN_AREA_GAPS`). `test_positive_area_gaps_come_from_offshore_special_zones` checks that the Khánh Hòa and Đà Nẵng excess disappears without the special zone polygons, and `test_area_gaps_above_two_percent_are_exactly_the_known_coastal_set` fails if any other province crosses 2%.

## Summary

| Dataset | Year | Status | Used in table |
|---|---|---|---|
| Province codes (QD 19/2025) | 2025 | official | `provinces.province_code` |
| Mapping 63 to 34 units (Resolution 202/2025) | 2025 | official | mapping file, population aggregation |
| Province boundaries | 2025 | derived | `provinces.geometry` |
| Population and density (NSO 2025) | 2025 | derived | `population_statistics` |
| Commune and ward boundaries (3,321) | 2025 | derived | `communes.geometry` |
| Commune population (WorldPop R2025A, 3,319 communes and wards) | 2025 | derived, level C | `communes.population` |
| Đồng Nai industrial parks (25 located of 32) | undated | official table, level B | `industrial_parks` |
| Bắc Ninh, Hải Phòng and extra Đồng Nai parks (46) | 2026 | OpenStreetMap, level C | `industrial_parks` |
| Worker and social housing projects (101, 29 provinces) | 2025 to 2026 | news and provincial pages, level B | `housing_projects` |
| Rent bands (8 provinces sourced, 26 estimated at level D) | 2024 to 2026 | official decisions via secondary sites, level C; estimates level D | `rental_prices` |
| National parks from the Geofabrik extract (207, 27 provinces) | 2026 | OpenStreetMap, level C | `industrial_parks` |
| Province worker totals (3) | 2025 | news, level B (Đồng Nai C) | `province_workers` |
| Estimated worker totals (25 provinces) | 2025 | VIWHI estimate, level D | `province_workers` |
| MOCK DATA set | n/a | mock, level D | all new tables, only with `import --mock` |

## 8. Road distance factor k (WeMap routing, level C)

- **Source.** WeMap route API `https://apis.wemap.asia/v2/route-api/route`, profile `car` (GraphHopper routing on OpenStreetMap data). Accessed by `python -m app.etl roadcal` on 14/12/2026. Licence: WeMap API terms of use for the responses, ODbL for the OpenStreetMap data. Only the road distance in metres is kept. The key is read from `WEMAP_ACCESS_TOKEN` and is never written to the cache.
- **Method.** Each commune and ward whose nearest park (by straight line from `ST_PointOnSurface` to the park point, `commune_access`) lies within 40 km gets one route to that park. The ratio is road distance divided by straight-line distance. Ratios outside 1 to 3 are excluded (they come from routes that snap to a far road or from identical points). Per province the factor `k` is the median of the valid ratios, with the 25th and 75th percentiles and the sample size stored beside it.
- **Result of the run.** 2,252 communes and wards routed; 2,143 valid ratios; 60 with no route returned (HTTP 400 or an empty path, cached as no route); 49 excluded by the range. National median of the valid ratios 1.401. Province medians run from 1.276 to 1.962 across 33 provinces with a park inside 40 km. Six pairs have a straight distance under 100 m and a road distance of 0 m, because the park point sits on the commune point (for example commune 04123 and park 14-01). They are excluded, and the map shows no route for those communes. The park coordinates behind them should be checked.
- **Use.** `/demand`, `/demand/provinces`, `/score`, `/score/provinces`, `/sensitivity` and the map use `k` from this table when the request omits `k`, labelled level C ("measured from WeMap road routes"). A province with no measurement uses the median of the measured provinces (level C); with no measurement at all, 1.3 (level D default). A value sent by the user is a level D override. The Scoring screen shows the automatic mode by default.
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
