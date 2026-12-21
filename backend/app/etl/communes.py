import json
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry.base import BaseGeometry

from app.etl.boundaries import to_multipolygon
from app.etl.paths import COMMUNE_OUTPUT_PATH, COMMUNE_POPULATION_PATH, UNITS_JSON_PATH, WARD_RAW_DIR
from app.etl.validation import check_communes

UNIT_TYPE_BY_LABEL = {
    "Commune": "commune",
    "Ward": "ward",
    "Special administrative region": "special_zone",
}
POPULATION_COLUMNS = [
    "commune_code",
    "population",
    "reference_year",
    "source_name",
    "publisher",
    "source_url",
    "access_date",
    "license",
    "confidence_level",
    "data_status",
    "data_description",
    "file_format",
    "notes",
]


def load_units() -> list[dict]:
    return json.loads(UNITS_JSON_PATH.read_text(encoding="utf-8"))


def ward_records(units: list[dict]) -> list[dict[str, str]]:
    return [
        {
            "commune_code": ward["Code"],
            "commune_name": ward["Name"],
            "commune_name_en": ward["NameEn"],
            "province_code": unit["Code"],
            "unit_type": UNIT_TYPE_BY_LABEL[ward["AdministrativeUnitShortNameEn"]],
            "code_name": ward["CodeName"],
        }
        for unit in units
        for ward in unit["Wards"]
    ]


def read_ward(record: dict[str, str]) -> tuple[BaseGeometry, float]:
    path = WARD_RAW_DIR / record["province_code"] / f"{record['commune_code']}_{record['code_name']}.geojson"
    frame = gpd.read_file(path)
    if len(frame) != 1:
        raise ValueError(f"{path.name} must contain exactly one feature, found {len(frame)}")
    properties = frame.drop(columns="geometry").iloc[0]
    if str(properties["code"]) != record["commune_code"]:
        raise ValueError(f"{path.name} code property {properties['code']} != {record['commune_code']}")
    return to_multipolygon(frame.geometry.iloc[0]), float(properties["areaKm2"])


def build_communes() -> gpd.GeoDataFrame:
    rows = []
    for record in ward_records(load_units()):
        geometry, gis_area = read_ward(record)
        rows.append({**record, "gis_area_km2": gis_area, "geometry": geometry})
    gdf = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    check_communes(gdf)
    return gdf


def write_communes(gdf: gpd.GeoDataFrame, path: Path = COMMUNE_OUTPUT_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    gdf.to_file(path, driver="GeoJSON")


def merge_commune_population(worldpop: pd.DataFrame, official: pd.DataFrame) -> pd.DataFrame:
    estimate = worldpop[["commune_code", "population"]].rename(columns={"population": "population_worldpop"})
    if official.empty:
        return worldpop.merge(estimate, on="commune_code", how="left")
    primary = official.merge(estimate, on="commune_code", how="left")
    rest = worldpop[~worldpop["commune_code"].isin(official["commune_code"])].merge(estimate, on="commune_code", how="left")
    return pd.concat([primary, rest], ignore_index=True)


def load_commune_population(path: Path, known_codes: set[str]) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=POPULATION_COLUMNS)
    frame = pd.read_csv(path, dtype={"commune_code": str, "reference_year": int}, keep_default_na=False)
    if list(frame.columns) != POPULATION_COLUMNS:
        raise ValueError(f"{path.name} columns must be {POPULATION_COLUMNS}")
    if frame["commune_code"].duplicated().any():
        raise ValueError(f"{path.name} has duplicate commune_code rows")
    unknown = set(frame["commune_code"]) - known_codes
    if unknown:
        raise ValueError(f"{path.name} has unknown commune codes: {sorted(unknown)[:5]}")
    if (frame["population"].astype(int) <= 0).any():
        raise ValueError(f"{path.name} has non-positive population")
    if not frame["confidence_level"].isin(["A", "B", "C", "D"]).all():
        raise ValueError(f"{path.name} confidence_level must be A, B, C or D")
    frame["population"] = frame["population"].astype(int)
    return frame
