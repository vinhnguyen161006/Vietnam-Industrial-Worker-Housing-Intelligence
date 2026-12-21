from pathlib import Path

import pandas as pd

from app.etl.paths import PARKS_PATH

SOURCE_COLUMNS = [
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
PARK_COLUMNS = ["park_code", "province_code", "name", "status", "area_ha", "occupancy", "latitude", "longitude", "row_notes", *SOURCE_COLUMNS]
PARK_STATUSES = {"operating", "planned"}
LEVELS = {"A", "B", "C", "D"}
VIETNAM_LATITUDE = (8.0, 24.0)
VIETNAM_LONGITUDE = (102.0, 110.0)


def read_table(path: Path, columns: list[str]) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=columns)
    frame = pd.read_csv(path, dtype=str, keep_default_na=False)
    if list(frame.columns) != columns:
        raise ValueError(f"{path.name} columns must be {columns}")
    return frame


def require(condition: bool, path: Path, message: str) -> None:
    if not condition:
        raise ValueError(f"{path.name}: {message}")


def check_common(frame: pd.DataFrame, path: Path, key: list[str], known_provinces: set[str]) -> None:
    require(not frame.duplicated(key).any(), path, f"duplicate rows for key {key}")
    require(set(frame["province_code"]) <= known_provinces, path, "unknown province_code")
    require(frame["confidence_level"].isin(LEVELS).all(), path, "confidence_level must be A, B, C or D")
    require((frame["source_name"] != "").all() and (frame["source_url"] != "").all(), path, "source_name and source_url are required")
    require((frame["access_date"] != "").all(), path, "access_date is required")
    require(frame["reference_year"].str.fullmatch(r"\d{4}").all(), path, "reference_year must be a year")
    pd.to_datetime(frame["access_date"], format="%Y-%m-%d")


def optional_number(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series.replace("", pd.NA))


def check_coordinates(frame: pd.DataFrame, path: Path) -> None:
    present = frame[(frame["latitude"] != "") | (frame["longitude"] != "")]
    require(
        ((present["latitude"] != "") & (present["longitude"] != "")).all(), path, "latitude and longitude must be given together"
    )
    latitude = pd.to_numeric(present["latitude"])
    longitude = pd.to_numeric(present["longitude"])
    require(latitude.between(*VIETNAM_LATITUDE).all(), path, "latitude outside Vietnam")
    require(longitude.between(*VIETNAM_LONGITUDE).all(), path, "longitude outside Vietnam")


def load_parks(path: Path = PARKS_PATH, known_provinces: set[str] | None = None) -> pd.DataFrame:
    frame = read_table(path, PARK_COLUMNS)
    if frame.empty:
        return frame
    check_common(frame, path, ["park_code"], known_provinces or set(frame["province_code"]))
    require(frame["status"].isin(PARK_STATUSES).all(), path, "status must be operating or planned")
    area = pd.to_numeric(frame["area_ha"])
    require((area > 0).all(), path, "area_ha must be positive")
    occupancy = optional_number(frame["occupancy"])
    require(occupancy.dropna().between(0, 1).all(), path, "occupancy must be between 0 and 1")
    check_coordinates(frame, path)
    frame["area_ha"] = area
    frame["occupancy"] = occupancy
    frame["latitude"] = optional_number(frame["latitude"])
    frame["longitude"] = optional_number(frame["longitude"])
    frame["reference_year"] = frame["reference_year"].astype(int)
    return frame
