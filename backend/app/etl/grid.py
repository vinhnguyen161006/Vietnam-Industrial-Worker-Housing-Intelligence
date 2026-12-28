from datetime import date
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from geoalchemy2.shape import from_shape, to_shape
from rasterio.mask import mask
from shapely.geometry import MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.etl.worldpop import WORLDPOP_REFERENCE_YEAR, WORLDPOP_URL, ensure_raster
from app.models import Commune, GridCell

PILOT_COMMUNES = ("26041",)
CELL_METRES = 250
METRIC_CRS = 32648
PIXEL_PARTS = 5
GRID_SOURCE = {
    "source_name": "WorldPop R2025A 100 m population, 250 m grid scaled to the official commune total",
    "publisher": "WorldPop (University of Southampton)",
    "source_url": WORLDPOP_URL,
    "data_description": "Residential population per 100 m pixel, summed into 250 m cells and scaled so that the cells add up to the population of letter 2896/BNV-CQDP",
    "statistical_year": WORLDPOP_REFERENCE_YEAR,
    "administrative_version": "2025-07-01",
    "license": "CC BY 4.0",
    "file_format": "GeoTIFF (aggregated to a grid)",
    "data_status": "derived",
    "notes": "Modelled distribution inside the commune, not a survey. Pilot communes only",
}


def split_pixels(centres: np.ndarray, values: np.ndarray, width: float, height: float) -> tuple[np.ndarray, np.ndarray]:
    offsets = (np.arange(PIXEL_PARTS) + 0.5) / PIXEL_PARTS - 0.5
    dx, dy = np.meshgrid(offsets * width, offsets * height)
    shifts = np.column_stack([dx.ravel(), dy.ravel()])
    points = (centres[:, None, :] + shifts[None, :, :]).reshape(-1, 2)
    return points, np.repeat(values / len(shifts), len(shifts))


def population_points(raster: Path, area: BaseGeometry) -> tuple[np.ndarray, np.ndarray]:
    with rasterio.open(raster) as source:
        values, transform = mask(source, [area], crop=True, all_touched=True, nodata=source.nodata, filled=True)
        nodata = source.nodata
    cells = values[0]
    valid = np.isfinite(cells) & (cells > 0)
    if nodata is not None:
        valid &= cells != nodata
    rows, columns = np.nonzero(valid)
    lng = transform.c + (columns + 0.5) * transform.a
    lat = transform.f + (rows + 0.5) * transform.e
    return split_pixels(np.column_stack([lng, lat]), cells[valid].astype(float), transform.a, abs(transform.e))


def build_cells(area: BaseGeometry, points: np.ndarray, weights: np.ndarray, population: int) -> gpd.GeoDataFrame:
    metric = gpd.GeoSeries([area], crs=4326).to_crs(METRIC_CRS).iloc[0]
    located = gpd.GeoSeries(shapely.points(points), crs=4326).to_crs(METRIC_CRS) if len(points) else gpd.GeoSeries([], crs=METRIC_CRS)
    inside = shapely.contains_xy(metric, located.x.to_numpy(), located.y.to_numpy()) if len(points) else np.empty(0, dtype=bool)
    total = weights[inside].sum()
    if total <= 0:
        raise ValueError("no residential pixel inside the commune")
    keys = np.floor(np.column_stack([located.x, located.y])[inside] / CELL_METRES).astype(int)
    sums: dict[tuple[int, int], float] = {}
    for key, weight in zip(map(tuple, keys.tolist()), weights[inside].tolist(), strict=True):
        sums[key] = sums.get(key, 0.0) + weight
    west, south, east, north = np.floor(np.array(metric.bounds) / CELL_METRES).astype(int)
    records, shapes = [], []
    for column in range(west, east + 1):
        for row in range(south, north + 1):
            square = shapely.box(column * CELL_METRES, row * CELL_METRES, (column + 1) * CELL_METRES, (row + 1) * CELL_METRES)
            parts = [part for part in shapely.get_parts(square.intersection(metric)) if isinstance(part, Polygon) and part.area > 0]
            if not parts:
                continue
            shapes.append(MultiPolygon(parts))
            records.append({"population": sums.get((column, row), 0.0) / total * population})
    return gpd.GeoDataFrame(records, geometry=shapes, crs=METRIC_CRS).to_crs(4326)


def load_grid(session: Session, raster: Path) -> int:
    from app.etl.import_data import upsert_source

    source_id = upsert_source(session, {**GRID_SOURCE, "collection_date": date.fromtimestamp(raster.stat().st_mtime)})
    session.execute(delete(GridCell))
    loaded = 0
    for code in PILOT_COMMUNES:
        commune = session.scalars(select(Commune).where(Commune.commune_code == code)).one()
        if commune.population is None:
            raise ValueError(f"commune {code} has no population")
        area = to_shape(commune.geometry)
        cells = build_cells(area, *population_points(raster, area), commune.population)
        session.execute(
            insert(GridCell),
            [
                {"commune_code": code, "population": round(cell.population, 2), "geometry": from_shape(cell.geometry, srid=4326), "source_id": source_id}
                for cell in cells.itertuples()
            ],
        )
        loaded += len(cells)
    return loaded


def run() -> None:
    raster = ensure_raster()
    with SessionLocal() as session:
        loaded = load_grid(session, raster)
        session.commit()
    print(f"loaded {loaded} grid cells for {', '.join(PILOT_COMMUNES)}")
