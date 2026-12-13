import hashlib
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import rasterio
from rasterio.mask import mask
from shapely.geometry.base import BaseGeometry

from app.etl.communes import POPULATION_COLUMNS, load_units, read_ward, ward_records
from app.etl.download import fetch_with_retry, sha256_of
from app.etl.paths import COMMUNE_POPULATION_PATH, RAW_DIR

WORLDPOP_URL = "https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/VNM/v1/100m/constrained/vnm_pop_2025_CN_100m_R2025A_v1.tif"
WORLDPOP_SHA256 = "21f403884d5a2d3a0961f75ef66dea51c43fcc9e2e99d4e43cbcceafd6774540"
WORLDPOP_PATH = RAW_DIR / "worldpop" / "vnm_pop_2025_CN_100m_R2025A_v1.tif"
WORLDPOP_REFERENCE_YEAR = 2025
LOCALITY_CODES = ("24", "31", "75")


def ensure_raster(path: Path = WORLDPOP_PATH) -> Path:
    if path.exists() and sha256_of(path) == WORLDPOP_SHA256:
        return path
    fetch_with_retry(WORLDPOP_URL, path)
    actual = sha256_of(path)
    if actual != WORLDPOP_SHA256:
        path.unlink()
        raise ValueError(f"WorldPop checksum mismatch: expected {WORLDPOP_SHA256}, got {actual}")
    return path


def zonal_population(raster_path: Path, geometries: dict[str, BaseGeometry]) -> dict[str, float]:
    totals: dict[str, float] = {}
    with rasterio.open(raster_path) as source:
        for code, geometry in geometries.items():
            values, _ = mask(source, [geometry], crop=True, nodata=source.nodata, filled=True)
            cells = values[0]
            valid = np.isfinite(cells) & (cells >= 0)
            if source.nodata is not None:
                valid &= cells != source.nodata
            totals[code] = float(cells[valid].sum())
    return totals


def locality_geometries() -> dict[str, BaseGeometry]:
    records = [record for record in ward_records(load_units()) if record["province_code"] in LOCALITY_CODES]
    return {record["commune_code"]: read_ward(record)[0] for record in records}


def build_commune_population(raster_path: Path, retrieved: date) -> pd.DataFrame:
    totals = zonal_population(raster_path, locality_geometries())
    rows = [
        {
            "commune_code": code,
            "population": max(1, round(total)),
            "reference_year": WORLDPOP_REFERENCE_YEAR,
            "source_name": "WorldPop R2025A constrained 100 m population, zonal sum over commune boundary",
            "publisher": "WorldPop (University of Southampton)",
            "source_url": WORLDPOP_URL,
            "access_date": retrieved.isoformat(),
            "license": "CC BY 4.0",
            "confidence_level": "C",
            "data_status": "derived",
            "data_description": "Estimated residential population per 100 m cell, constrained to settlement areas, summed over each commune polygon (cells whose centre lies inside the polygon)",
            "file_format": "GeoTIFF (zonal sum to CSV)",
            "notes": "Level C estimate, not an official commune population. Province sums differ from NSO 2025 because of method and reference date",
        }
        for code, total in totals.items()
    ]
    return pd.DataFrame(rows, columns=POPULATION_COLUMNS).sort_values("commune_code").reset_index(drop=True)


def write_commune_population(frame: pd.DataFrame, path: Path = COMMUNE_POPULATION_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(path, index=False)


def run() -> None:
    raster = ensure_raster()
    frame = build_commune_population(raster, date.today())
    write_commune_population(frame)
    print(f"wrote {len(frame)} WorldPop commune population rows to {COMMUNE_POPULATION_PATH}")
