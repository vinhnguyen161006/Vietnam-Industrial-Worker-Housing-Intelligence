# Data pipeline

Run every command from `backend/` with the virtual environment active and `backend/.env` configured. The database must be running (`docker compose up -d` at the repository root).

```
.venv/Scripts/python -m app.etl download
.venv/Scripts/python -m app.etl transform
.venv/Scripts/python -m app.etl import
.venv/Scripts/python -m app.etl all
```

`all` runs download, transform and import in that order. The pipeline reads the national raw files, validates them against all 34 province codes, and `import` keeps only the focus province (`FOCUS_PROVINCE`, default 75, Đồng Nai). Every other province is dropped before the database is written, and a re-import also deletes rows of other provinces left by an older import. More steps are outside `all`:

```
.venv/Scripts/python -m app.etl worldpop
.venv/Scripts/python -m app.etl geocode
.venv/Scripts/python -m app.etl osmparks
.venv/Scripts/python -m app.etl osmlayers
.venv/Scripts/python -m app.etl companylists
.venv/Scripts/python -m app.etl housing
.venv/Scripts/python -m app.etl roadcal
.venv/Scripts/python -m app.etl roadgraph
.venv/Scripts/python -m app.etl grid
```

`worldpop` downloads the WorldPop raster and writes the commune population CSV. `roadgraph` builds the road graph for travel times from the `osmlayers` output (also part of `import`). `grid` builds the 250 m grid of the pilot commune from the WorldPop raster (not part of `import`). `geocode` needs the province boundaries written by `transform`. It fills empty `latitude` and `longitude` and empty `area_ha` in `industrial_parks.csv` from Nominatim (OpenStreetMap, ODbL), then writes the file back in place. A park match must be tagged `landuse=industrial`, lie inside its province and carry the park name; anything else is skipped with a warning, never guessed. Park area is the OpenStreetMap polygon area in EPSG:3405. Responses are cached under `raw/nominatim/`, and requests are spaced 1.2 seconds apart. `osmparks` reads `raw/osm/vietnam-latest.osm.pbf` (downloaded from Geofabrik if missing) and writes `raw/industrial_parks_osm.csv`: named `landuse=industrial` polygons starting with "Khu công nghiệp" or "KCN", at least 10 ha, inside a province, and not already in `industrial_parks.csv`. `import` reads both park files. Run `import` afterwards. `import` replaces the park rows, so a row deleted from the CSV also leaves the database. For points of interest, companies and roads it replaces only rows loaded from the files; rows edited or uploaded by an administrator (`edited_at` set, or `origin` `admin`) are kept. `osmlayers` reads the same Geofabrik file, clips highways, points of interest and company features to the Đồng Nai polygon and writes `processed/dong_nai_osm.gpkg`. `housing` (also part of `import`) loads `raw/housing_projects.csv`, `raw/rental_prices.csv` and `raw/province_workers.csv` for the focus province, rebuilds `commune_access` and loads `processed/road_calibration.csv`. `roadcal` measures the road factor `k` from WeMap routes (needs `WEMAP_ACCESS_TOKEN`; cached routes in `raw/wemap_routes/` are reused). `companylists` reads the two official spreadsheets in `raw/dnieza/` and writes `raw/dong_nai_companies.csv`; the OpenStreetMap companies are merged in at `import`.

| Step | Reads | Writes |
|---|---|---|
| download | Pinned boundary commit, NSO PDF | `data/raw/boundaries/` (province GeoJSON, units JSON, 3,321 ward GeoJSON under `wards/<province_code>/`, `manifest.json`), `data/raw/nso_statistical_yearbook_2025.pdf` |
| transform | `data/raw/boundaries/`, `data/raw/nso_population_2025_by_former_province.csv`, `data/processed/province_mapping_2025.csv` | `data/processed/provinces_2025.geojson`, `data/processed/population_2025.csv`, `data/geojson/provinces_2025.geojson`, `data/processed/communes_2025.geojson` (git-ignored, about 190 MB) |
| osmlayers | `data/raw/osm/vietnam-latest.osm.pbf`, province boundary | `data/processed/dong_nai_osm.gpkg` |
| import | Processed files, optional `data/raw/commune_population/commune_population.csv`, the hand-entered CSV files below, `dong_nai_osm.gpkg` (after validation) | `data_sources`, `provinces`, `population_statistics`, `communes`, `data_quality`, `industrial_parks`, `poi_categories`, `industry_categories`, `roads`, `pois`, `companies`, `etl_runs`. Only Đồng Nai rows are written |

`import` is idempotent. Re-running it updates existing rows and creates no duplicates. After each import it prints every check that is not `pass`. Commune population is only loaded from the optional CSV. Without it, all communes show `no data`.

Hand-entered files in `data/raw/`, read by `import` (missing files are skipped with a warning):

| File | Content |
|---|---|
| `industrial_parks.csv` | Parks with area, occupancy, coordinates and source |
| `dong_nai_companies.csv` | Output of `companylists`: company name, park and project objective |
| `industrial_parks_osm.csv` | Output of `osmparks` |
| `commune_population/commune_population.csv` | Output of `worldpop` |

Every row needs a source name, URL, access date, level A to D and a province code. Rows without coordinates are skipped and reported by a quality check. Each source and estimation method is listed in `docs/data_sources.md`.

Folders:

- `raw/`: downloaded or transcribed source files. Nothing under `data/` is committed. See `README.md`, section Data files are not in git.
- `processed/`: outputs of `transform`, plus the curated mapping file. Generated by `transform`.
- `geojson/`: simplified boundaries for the web frontend. Generated by `transform`.

Validation runs at transform and again before import. It checks: 34 unique codes that match the expected set, 95 communes for Đồng Nai, valid MultiPolygon geometries in EPSG:4326, positive population and area, density equal to population divided by area, and a national total within 1 thousand persons of the NSO figure. Area differences above 2% between GIS and statistical areas are printed as warnings.

See `docs/data_sources.md` for sources, limitations and checksums, and `docs/database.md` for the schema.
