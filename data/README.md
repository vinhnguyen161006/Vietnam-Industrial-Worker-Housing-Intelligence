# Data pipeline

Run every command from `backend/` with the virtual environment active and `backend/.env` configured. The database must be running (`docker compose up -d` at the repository root).

```
.venv/Scripts/python -m app.etl download
.venv/Scripts/python -m app.etl transform
.venv/Scripts/python -m app.etl import
.venv/Scripts/python -m app.etl all
```

`all` runs download, transform and import in that order.

| Step | Reads | Writes |
|---|---|---|
| download | Pinned boundary commit, NSO PDF | `data/raw/boundaries/` (province GeoJSON, units JSON, 3,321 ward GeoJSON under `wards/<province_code>/`, `manifest.json`), `data/raw/nso_statistical_yearbook_2025.pdf` |
| transform | `data/raw/boundaries/`, `data/raw/nso_population_2025_by_former_province.csv`, `data/processed/province_mapping_2025.csv` | `data/processed/provinces_2025.geojson`, `data/processed/population_2025.csv`, `data/geojson/provinces_2025.geojson`, `data/processed/communes_2025.geojson` (git-ignored, about 190 MB) |
| import | Processed files and optional `data/raw/commune_population/commune_population.csv` (after validation) | `data_sources`, `provinces`, `population_statistics`, `communes`, `data_quality` |

`import` is idempotent. Re-running it updates existing rows and creates no duplicates. After each import it prints every check that is not `pass`. Commune population is only loaded from the optional CSV. Without it, all communes show `no data`.

Folders:

- `raw/`: downloaded or transcribed source files. Large files and the boundary download are git-ignored and recreated by `download`. The NSO transcription CSV is committed.
- `processed/`: outputs of `transform`, plus the curated mapping file. Committed.
- `geojson/`: simplified boundaries for the web frontend. Committed.

Validation runs at transform and again before import. It checks: 34 unique codes that match the expected set, valid MultiPolygon geometries in EPSG:4326, positive population and area, density equal to population divided by area, and a national total within 1 thousand persons of the NSO figure. Area differences above 2% between GIS and statistical areas are printed as warnings.

See `docs/data_sources.md` for sources, limitations and checksums, and `docs/database.md` for the schema.
