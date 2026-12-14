# National coverage: parks, demand and commune scores for all 34 provinces

Date: 13 December 2026. Branch: `feature/advanced-extensions` (or a new branch from it, see "Left to the builder").

## Intent

Today only Bắc Ninh, Hải Phòng and Đồng Nai have the full analysis: industrial parks (KCN), worker demand, housing gap and the commune investment score. All other provinces show population only. The user wants every one of the 34 provinces to have the same depth of information, and wants to pick any province in the Analytics and Scoring tabs. The project is a university final-term project, and an examiner will open arbitrary provinces. A province that shows nothing reads as an unfinished product.

## Decisions made by the user

- All 34 provinces get parks, demand, gap and scores, not only the three localities.
- Figures that cannot be found may be estimated reasonably. Every estimate carries "≈" in the UI, and its method is written in `docs/data_sources.md`.
- Scores are scaled and ranked over all communes in the country. The province selector only filters the list and the map. A commune's rank is its national rank.
- The API no longer uses port 8000, which belongs to another project. It runs on 8010. This change is already made in code and docs.

## Goals

1. Real industrial parks for every province, with a point, an area and a source.
2. A worker total for every province with parks: the sourced value where one exists, otherwise an estimate.
3. Demand, gap and allocation to communes for every province, with the existing model chain unchanged (`CLAUDE.md`, "Model chain").
4. The six-criterion commune score for every commune with data, scaled with the 5th and 95th percentiles over all scored communes in the country.
5. A province selector with all 34 provinces in the Map, Analytics and Scoring tabs, plus "Cả nước" where it makes sense.
6. More varied charts in Analytics, all driven by the selected province.
7. Scoring stays interactive: a slider change returns a new national ranking in about 2 seconds or less on the dev machine.

## Non-goals

- New criteria, new weights or a new model. The chain and the six criteria stay as they are.
- Scraping classified-ad or rental listing sites.
- Enterprise or factory tables.
- Industrial clusters (cụm công nghiệp, CCN). Only KCN are parks in this product.
- Economic zones (khu kinh tế) as separate entities.

## Anti-goals (would make this a failure even if it works)

- An invented park. Every park must be a real OpenStreetMap or official entity, traceable to its OSM id or source URL.
- An estimate shown as if it were data: a missing "≈", or an estimate stored with level A or B.
- Silently overwriting the 71 hand-checked parks and the three sourced worker rows with OSM or estimated values.
- A scoring tab that freezes for several seconds on every slider move.
- The three localities losing what they have today.

## Constraints

- Every rule in `CLAUDE.md` still applies: no code comments, no commits unless asked, nothing under `data/` committed, levels A to D, one attribution line on the map, Vietnamese UI strings and English code and docs.
- The Overpass API is permanently banned for this machine. Do not call it or any mirror.
- Real parks and real communes only. Other missing figures may be estimated (user decision above).
- Python dependencies: use what is installed. `pyogrio` already ships the GDAL `OSM` driver (checked), so it can read a `.osm.pbf` file with no new package.
- The ETL must stay idempotent and runnable from `python -m app.etl`.

## Data plan

### Parks (my call)

Source: the Geofabrik extract of Vietnam, `https://download.geofabrik.de/asia/vietnam-latest.osm.pbf` (about 336 MB, ODbL, updated daily). This is a file download, not the Overpass API.

- New ETL step `python -m app.etl osmparks`. It downloads the extract to `data/raw/osm/` if missing, records its sha256 and download date, and reads the `multipolygons` layer with `pyogrio` (OSM driver) and a filter on `landuse = 'industrial'`.
- Keep a polygon when its name starts with "Khu công nghiệp" or "KCN" (case-insensitive, accent-aware). Drop names that start with "Cụm công nghiệp" or "CCN".
- Point: `ST_PointOnSurface` of the polygon. Area: polygon area in EPSG:3405, in ha. Province: the province polygon that contains the point.
- Merge with the hand-entered `data/raw/industrial_parks.csv`. A CSV row always wins. An OSM polygon is the same park as a CSV row when they are in the same province and either the normalised names match or the CSV point lies inside the polygon. Matched OSM polygons are not added again.
- Output: `data/raw/industrial_parks_osm.csv`, with the same columns as `industrial_parks.csv`, confidence level C (area from OSM), `source_url` pointing to the OSM way or relation, and occupancy empty.
- Several OSM polygons that are parts of one park, such as phases I and II, stay separate rows when OSM names them separately. Do not merge them by guesswork.

### Worker totals (my call)

- Keep the three rows in `province_workers.csv` as they are: Bắc Ninh 568,000 (B), Hải Phòng 297,000 (B, includes economic zones) and Đồng Nai 730,000 (C, lower bound).
- For every other province with at least one park: `W_p ≈ d × Σ_k A_k × o_k`.
  - `d` is the worker density per hectare, calibrated on Bắc Ninh as 568,000 divided by `Σ A_k × o_k` over its parks.
  - Use Bắc Ninh only: it is the one total that counts KCN workers alone and is not a lower bound.
  - Occupancy `o_k` is the published rate when there is one, otherwise 1, as level D (existing rule).
- Out-of-province share for those provinces: borrow Bắc Ninh's 0.72 as a level D default. `CLAUDE.md` already allows this.
- Store these as level D rows with `data_status = 'estimated'` and the formula in `notes`. They are generated by the ETL, not typed by hand, so a change to the parks changes them on the next run.
- A province with no park gets no worker row. Its communes keep population, labour pool and data confidence. Gap and access are 0, because there is no park demand.

### Housing supply and rent

- Housing projects: no new research in this pass (my call, to keep the scope bounded). The six real projects stay. Other provinces have supply 0. A later pass may add real projects with a name, a unit count and a source; never estimated ones.
  - The UI says once, in the province panel, "Chưa có dữ liệu nhà ở công nhân của tỉnh này" when a province has no project. The gap there may be overstated.
- Rent: a province with no official band has the rent criterion missing for its communes. The existing model then renormalises the weights over the other five criteria. No rent is invented.

## Model and performance

- `scoring_service.LOCALITY_CODES` goes away. `gather` runs over every province that has communes.
- Scaling bounds (5th and 95th percentiles) are computed over all scored communes in the country. `ScoreRequest.province` keeps filtering the returned items only.
- Performance: today 308 communes take about 1.5 s per `POST /score`. Ten times more communes with the current per-request distance queries would be far too slow.
  - Build the planned Gold table `commune_access` at import: one row per commune and park pair within 60 km × the maximum tortuosity of 2, with the straight-line distance in metres.
  - The model reads that table and applies `k` and `T` in Python.
  - The national default scenario may be cached in memory per parameter set.
- `/demand?province=` accepts any of the 34 codes.
- `top_n` stays at most 400: the map only colours one province at a time, and the largest province has under 170 communes. The Scoring list pages through the national ranking.

## Interface

- **Map:** the "Khu vực" selector lists all 34 provinces (the three localities first, then the rest, as today). The gap and score layers, park and housing overlays, and the province panel analysis work for any province. "Chọn một trong ba địa phương" messages become "Chọn một tỉnh, thành phố".
- **Analytics:** the three locality buttons become one province `<select>` with all 34. Charts, each a different form, with "Xem bảng" (build with the dataviz skill):
  - Existing, now per selected province: supply against gap per park (stacked bars), top 10 communes by gap (lollipop).
  - Existing, national: population treemap, population and density log scatter, commune density box plot.
  - New: national ranking of the 34 provinces by estimated housing gap (bars, selected province highlighted). This is not a population or density bar chart, so the `CLAUDE.md` rule against repeated population bars is respected.
  - New: distribution of national commune scores with the selected province's communes overlaid (histogram or strip plot).
  - New: park size against estimated workers for the selected province (scatter).
- **Scoring:** the filter becomes "Cả nước" plus 34 provinces. The top three cards show the top three of the filter. The ranking shows national rank, and the commune detail is unchanged.
- The three localities stay highlighted in orange where they are highlighted today.
- Estimates keep "≈". No source or level badges.

## Tests and docs

- Backend: an ETL test for the OSM park filter and the merge on a small fixture with no network. A demand test for the worker estimate formula. A scoring test that the scaling uses all provinces and that the province filter does not change ranks.
- Update the tests that pin "only three localities", for example the e2e test "commune layers ask for a locality at national level".
- Docs: `CLAUDE.md` (scope, coverage, interface), `docs/data_sources.md` (OSM extract, worker estimate method, the level D defaults), `docs/api.md`, `docs/database.md` (`commune_access`) and `worklog.md`.

## Left to the builder

- Park code format for OSM parks, for example `<province>-osm-<id>`.
- The exact name normalisation for matching CSV and OSM parks.
- Whether `commune_access` is a table built by Alembic or by the ETL (schema changes go through Alembic).
- Chart details within the dataviz rules.
- Whether to branch again from `feature/advanced-extensions` (recommended: `feature/national-coverage`).
