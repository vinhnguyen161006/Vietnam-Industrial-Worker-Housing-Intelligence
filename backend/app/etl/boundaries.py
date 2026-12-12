import json

import geopandas as gpd
import pandas as pd
from shapely.geometry import GeometryCollection, MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid

from app.etl.paths import (
    BOUNDARY_OUTPUT_PATH,
    BOUNDARY_RAW_DIR,
    BOUNDARY_WEB_OUTPUT_PATH,
    MAPPING_PATH,
    UNITS_JSON_PATH,
)
from app.etl.validation import area_warnings, check_boundaries

WEB_SIMPLIFY_TOLERANCE_DEGREES = 0.001


def to_multipolygon(geometry: BaseGeometry) -> MultiPolygon:
    fixed = make_valid(geometry)
    if fixed.geom_type == "MultiPolygon":
        return fixed
    if fixed.geom_type == "Polygon":
        return MultiPolygon([fixed])
    parts: list[Polygon] = []
    for part in fixed.geoms if isinstance(fixed, GeometryCollection) else []:
        if part.geom_type == "Polygon":
            parts.append(part)
        elif part.geom_type == "MultiPolygon":
            parts.extend(part.geoms)
    if not parts:
        raise ValueError(f"no polygon content after make_valid: {fixed.geom_type}")
    return MultiPolygon(parts)


def load_units() -> pd.DataFrame:
    records = json.loads(UNITS_JSON_PATH.read_text(encoding="utf-8"))
    return pd.DataFrame(
        {
            "province_code": [record["Code"] for record in records],
            "province_name": [record["Name"] for record in records],
            "province_name_en": [record["NameEn"] for record in records],
            "code_name": [record["CodeName"] for record in records],
        }
    )


def read_boundary(code: str, code_name: str) -> tuple[BaseGeometry, float]:
    path = BOUNDARY_RAW_DIR / f"{code}_{code_name}.geojson"
    frame = gpd.read_file(path)
    if len(frame) != 1:
        raise ValueError(f"{path.name} must contain exactly one feature, found {len(frame)}")
    if frame.crs is not None and frame.crs.to_epsg() != 4326:
        raise ValueError(f"{path.name} must be EPSG:4326, found {frame.crs}")
    properties = frame.drop(columns="geometry").iloc[0]
    if str(properties["code"]) != code:
        raise ValueError(f"{path.name} code property {properties['code']} != {code}")
    return to_multipolygon(frame.geometry.iloc[0]), float(properties["areaKm2"])


def build_boundaries() -> gpd.GeoDataFrame:
    units = load_units()
    mapping = pd.read_csv(MAPPING_PATH, dtype={"new_code": str}).drop_duplicates("new_code")
    rows = []
    for unit in units.itertuples():
        geometry, gis_area = read_boundary(unit.province_code, unit.code_name)
        unit_type = mapping.loc[mapping["new_code"] == unit.province_code, "unit_type"].iloc[0]
        rows.append(
            {
                "province_code": unit.province_code,
                "province_name": unit.province_name,
                "province_name_en": unit.province_name_en,
                "unit_type": unit_type,
                "gis_area_km2": gis_area,
                "geometry": geometry,
            }
        )
    gdf = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    check_boundaries(gdf)
    return gdf


def write_boundaries(gdf: gpd.GeoDataFrame) -> None:
    BOUNDARY_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    BOUNDARY_WEB_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    gdf.to_file(BOUNDARY_OUTPUT_PATH, driver="GeoJSON")
    web = gdf.copy()
    web["geometry"] = web.geometry.simplify(WEB_SIMPLIFY_TOLERANCE_DEGREES, preserve_topology=True)
    web = web.drop(columns=["gis_area_km2"])
    web.to_file(BOUNDARY_WEB_OUTPUT_PATH, driver="GeoJSON")


def gis_area_series(gdf: gpd.GeoDataFrame) -> pd.Series:
    return pd.Series(gdf["gis_area_km2"].values, index=gdf["province_code"].values)
