# National Coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every one of the 34 provinces gets real industrial parks, a worker total (sourced or estimated), demand, gap and national commune scores, and the UI lets the user pick any province.

**Architecture:** A new ETL step reads the Geofabrik OSM extract into `data/raw/industrial_parks_osm.csv`. The import merges it with the hand-entered parks, appends estimated worker totals, and builds a Gold table `commune_access` of commune–park distances. Scoring loops over all provinces, reads distances from that table, and caches the per-scenario inputs. The frontend replaces the three-locality controls with a 34-province selector.

**Tech Stack:** FastAPI, SQLAlchemy 2, GeoAlchemy2, Alembic, PostGIS, pandas, pyogrio (GDAL OSM driver), React 19, ECharts, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-national-coverage-design.md`

## Global Constraints

- `CLAUDE.md` rules: no code comments, no commits or staging unless the user asks, nothing under `data/` in git, English code and docs, Vietnamese UI strings.
- No Overpass API. Parks come only from the Geofabrik file or the hand-entered CSV.
- Hand-entered rows in `industrial_parks.csv` and `province_workers.csv` always win over generated rows.
- Generated worker totals: level D, `data_status = 'derived'`, formula in the row notes.
- Estimates carry "≈" in the UI. No source or level badges.
- API port 8010.
- `POST /score` with default parameters answers in about 2 s or less after the first call.

## Review Focus

- A province with parks but whose OSM areas are all tiny (for example one 5 ha polygon): the estimate must stay positive and the UI must not divide by zero. Covered by `test_estimate_skips_provinces_without_parks` and `test_estimate_scales_with_area`.
- A province with no park at all: its communes still get a score, with gap and access 0, never an error. Covered by `test_score_includes_communes_of_provinces_without_parks`.
- An OSM polygon whose point falls outside every province, such as an offshore polygon: dropped, never assigned to the nearest province. Covered by `test_osm_park_outside_provinces_is_dropped`.
- A CSV park that is also in OSM under a slightly different name: not duplicated. Covered by `test_csv_point_inside_osm_polygon_is_merged`.
- The province filter must not change ranks. Covered by `test_province_filter_keeps_national_rank`.

---

### Task 1: OSM park extraction

**Files:**
- Create: `backend/app/etl/osm_parks.py`
- Modify: `backend/app/etl/paths.py` (add `OSM_PBF_PATH = RAW_DIR / "osm" / "vietnam-latest.osm.pbf"`, `PARKS_OSM_PATH = RAW_DIR / "industrial_parks_osm.csv"`)
- Modify: `backend/app/etl/__main__.py` (step `osmparks`)
- Test: `backend/tests/test_etl_osm_parks.py`

**Interfaces:**
- Produces:
  - `is_park_name(name: str) -> bool`
  - `select_parks(polygons: gpd.GeoDataFrame, provinces: gpd.GeoDataFrame, csv_parks: pd.DataFrame, retrieved: date) -> pd.DataFrame`, which returns `PARK_COLUMNS` rows.
  - `run() -> None`

- [ ] Tests:
  - `is_park_name("Khu công nghiệp Quế Võ")`, `is_park_name("KCN VSIP")` and `is_park_name("khu cong nghiep Tan Tao")` are True.
  - `is_park_name("Cụm công nghiệp Đông Thọ")`, `is_park_name("CCN Phú Lâm")` and `is_park_name("Nhà máy X")` are False.
  - `test_osm_park_outside_provinces_is_dropped`.
  - `test_csv_point_inside_osm_polygon_is_merged`, which also checks that a CSV row with the same normalised name is merged.
  - `test_selected_park_has_area_point_and_source`: `area_ha` is computed in EPSG:3405, the point lies inside its polygon, `confidence_level == "C"`, `source_url` is `https://www.openstreetmap.org/way/<id>`, and `park_code == "<province>-osm-<osm_id>"`.
- [ ] Implement:
  - Read the file with `pyogrio.read_dataframe(path, layer="multipolygons", where="landuse = 'industrial'", columns=["osm_id", "osm_way_id", "name"])`.
  - Province: a spatial join of the `representative_point()` within the province polygons.
  - Name normalisation: lowercase, strip accents (`unicodedata` NFD, `đ` to `d`), drop the "khu cong nghiep" or "kcn" prefix, collapse spaces.
  - Status `operating`. `row_notes` says the area is from the OSM polygon.
- [ ] Run `pytest tests/test_etl_osm_parks.py -q`: pass. Then `python -m app.etl osmparks`: prints the count per province.

### Task 2: Estimated worker totals and import wiring

**Files:**
- Create: `backend/app/etl/worker_estimates.py`
- Modify: `backend/app/etl/__main__.py` (`load_into_database` concatenates `load_parks(PARKS_PATH)` and `load_parks(PARKS_OSM_PATH)`, then appends `estimate_worker_totals(parks, workers)` to `workers`)
- Test: `backend/tests/test_worker_estimates.py`

**Interfaces:**
- Produces:
  - `CALIBRATION_PROVINCE = "24"`
  - `estimate_worker_totals(parks: pd.DataFrame, workers: pd.DataFrame, retrieved: date) -> pd.DataFrame`, which returns `WORKER_COLUMNS` rows for provinces that have parks and no row in `workers`. Each row has `out_of_province_share` empty (the demand service then borrows Bắc Ninh's share), level `D`, `data_status` `derived`, and the density and summed area in `notes`.

- [ ] Tests:
  - `test_estimate_scales_with_area`: a province with twice Bắc Ninh's effective area gets twice the workers.
  - `test_estimate_skips_provinces_without_parks`.
  - `test_existing_rows_are_kept`: provinces 24, 31 and 75 get no generated row.
  - `test_occupancy_defaults_to_one`.
  - `test_calibration_missing_returns_empty`: no Bắc Ninh row means no estimates.
- [ ] Implement: `d = W_24 / Σ(A_k × o_k over 24)`. For each other province, `W_p = round(d × Σ A_k × o_k)`, with a missing `o` set to 1.
- [ ] Run the tests, then `python -m app.etl import`. Check with psql: `select count(*) from province_workers` gives 3 plus the number of provinces with parks.

### Task 3: Gold table `commune_access`

**Files:**
- Create: `backend/alembic/versions/0005_commune_access.py` and `backend/app/models/commune_access.py`. Register the model in `app/models/__init__.py`.
- Modify: `backend/app/etl/import_data.py` (`build_commune_access(session) -> int`, called after the parks upsert)
- Modify: `backend/app/services/demand_service.py` (`COMMUNE_PARK_DISTANCE_SQL` reads the table)
- Test: `backend/tests/test_api_demand.py` (DB) and `tests/test_db_schema.py`

**Interfaces:**
- Produces: the table `commune_access(commune_code varchar(5) FK communes, park_code varchar(32) FK industrial_parks ON DELETE CASCADE, metres numeric(12,1), PK (commune_code, park_code))`.
  - Built by `DELETE` then `INSERT ... SELECT` over pairs in the same province with `ST_DWithin(..., 120000)` on `geography`, from `ST_PointOnSurface(c.geometry)`.
  - The 120 km cap is 60 km × the maximum `k` of 2.
- [ ] Test `test_commune_access_matches_live_distance`: for 5 random pairs, the stored metres equal a live `ST_Distance` within 1 m.
- [ ] Run `alembic upgrade head`, then `alembic check` (clean), then `python -m app.etl import`, then `pytest -q`.

### Task 4: National scoring

**Files:**
- Modify: `backend/app/services/scoring_service.py` (drop `LOCALITY_CODES`, loop over `select(Province.province_code)`, cache `gather`)
- Modify: `backend/app/services/demand_service.py` (a province with no parks returns status `no parks`)
- Test: `backend/tests/test_api_scoring.py`

**Interfaces:**
- Consumes: `commune_access`, estimated workers.
- Produces:
  - `gather_cached(db, scenario) -> tuple[...]`, keyed on the scenario field values plus `max(etl_runs.id)`, with up to 32 entries.
  - In a province with no parks, communes get `allocated_gap = 0.0` and `access = 0.0`.
  - The `commune_sensitivity` error message changes from "308 scored communes" to "scored communes".
- [ ] Tests:
  - `test_score_covers_all_provinces`: `total` is at least 3000.
  - `test_score_includes_communes_of_provinces_without_parks`.
  - `test_province_filter_keeps_national_rank`: the ranks of province 38 in the filtered response equal its ranks in the unfiltered one with `top_n` 400 paged by province.
  - `test_default_score_is_fast`: a second call takes under 2 s.
- [ ] Run `pytest -q`: all pass. Update tests that pinned `total == 308`.

### Task 5: Frontend province selection and charts

**Files:**
- Modify: `frontend/src/pages/MapPage.tsx`, `components/map/MapInfoPanel.tsx`, `pages/AnalyticsPage.tsx`, `pages/ScoringPage.tsx`, `components/charts/AnalyticsCharts.tsx`, `utils/localities.ts`
- Test: `frontend/e2e/map.spec.ts`, `analytics.spec.ts`, `scoring.spec.ts`

**Interfaces:**
- Consumes: `fetchProvinces`, and `/demand` and `/score` for any province.
- Produces:
  - `LOCALITIES` stays, but only as the highlight list.
  - The new hook `useProvinceOptions(): { code: string; name: string }[]` lists the three localities first, then the others by name.
- [ ] Map: remove `isLocality` gating for parks, housing, demand and score. The communeOnly message becomes "Chọn một tỉnh, thành phố để xem lớp này." The panel note becomes "Chưa có dữ liệu nhà ở công nhân của tỉnh này." when `/housing-projects` is empty.
- [ ] Analytics: a province `<select aria-label="Tỉnh, thành phố">` replaces the three buttons. Add `ProvinceGapRanking` (horizontal bars, 34 provinces, selected highlighted), `ScoreDistribution` (national histogram with the selected province's communes overlaid) and `ParkWorkersScatter` (area against ≈ workers). Each gets a `ChartFrame` with a table. Use the dataviz skill and run the palette validator.
- [ ] Scoring: the filter `<select>` has "Cả nước" plus 34 provinces. Ranks show `hạng N/total`.
- [ ] e2e tests:
  - choose province 38 on the map and the score layer shows a legend;
  - Analytics with province 38 shows the park chart;
  - Scoring filtered to 38 lists only communes of 38.
- [ ] Run `npx tsc -b`, `npm run build` and `npm run test:e2e`: all pass.

### Task 6: Docs and full verification

- [ ] Update `CLAUDE.md` (scope, coverage, interface, the `osmparks` command), `docs/data_sources.md` (OSM extract and worker estimate method), `docs/api.md`, `docs/database.md` (`commune_access`), `README.md` and `worklog.md` (Task 16).
- [ ] Run backend `pytest -q`, `alembic check`, frontend `tsc`, build and e2e. Grep for comments in the changed files. Check `git status`: nothing staged.
