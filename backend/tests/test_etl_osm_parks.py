from datetime import date

import geopandas as gpd
import pandas as pd
import pytest
from shapely.geometry import Point, box

from app.etl.osm_parks import is_park_name, normalise_park_name, select_parks
from app.etl.parks import PARK_COLUMNS

RETRIEVED = date(2026, 12, 13)


def provinces() -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        {"province_code": ["24", "38"]},
        geometry=[box(105.9, 21.0, 106.3, 21.4), box(105.3, 19.3, 106.0, 20.0)],
        crs="EPSG:4326",
    )


def polygons(rows: list[tuple[str | None, str | None, str, object]]) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        {
            "osm_id": [row[0] for row in rows],
            "osm_way_id": [row[1] for row in rows],
            "name": [row[2] for row in rows],
        },
        geometry=[row[3] for row in rows],
        crs="EPSG:4326",
    )


def csv_parks(rows: list[dict]) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["park_code", "province_code", "name", "latitude", "longitude"])


@pytest.mark.parametrize("name", ["Khu công nghiệp Quế Võ", "KCN VSIP", "khu cong nghiep Tan Tao", "Khu Công Nghiệp Lễ Môn"])
def test_park_names_are_accepted(name):
    assert is_park_name(name)


@pytest.mark.parametrize("name", ["Cụm công nghiệp Đông Thọ", "CCN Phú Lâm", "Nhà máy X", "", None, "KCNX", float("nan")])
def test_other_names_are_rejected(name):
    assert not is_park_name(name)


def test_normalised_name_drops_prefix_and_accents():
    assert normalise_park_name("Khu công nghiệp Lộc An - Bình Sơn") == "loc an binh son"
    assert normalise_park_name("Lộc An - Bình Sơn") == "loc an binh son"
    assert normalise_park_name("KCN Đình Trám") == "dinh tram"


def test_only_named_parks_inside_provinces_are_kept():
    frame = select_parks(
        polygons(
            [
                (None, "101", "Khu công nghiệp Lễ Môn", box(105.70, 19.70, 105.72, 19.72)),
                (None, "102", "Cụm công nghiệp Đông Thọ", box(105.75, 19.75, 105.77, 19.77)),
            ]
        ),
        provinces(),
        csv_parks([]),
        RETRIEVED,
    )
    assert frame["name"].tolist() == ["Lễ Môn"]


def test_osm_park_outside_provinces_is_dropped():
    frame = select_parks(
        polygons([(None, "201", "Khu công nghiệp Ngoài Khơi", box(110.0, 15.0, 110.02, 15.02))]),
        provinces(),
        csv_parks([]),
        RETRIEVED,
    )
    assert frame.empty


def test_csv_point_inside_osm_polygon_is_merged():
    frame = select_parks(
        polygons(
            [
                (None, "301", "Khu công nghiệp Quế Võ mở rộng", box(106.10, 21.10, 106.14, 21.14)),
                (None, "302", "KCN Yên Phong", box(106.00, 21.20, 106.03, 21.23)),
                (None, "303", "Khu công nghiệp Thuận Thành", box(106.20, 21.02, 106.23, 21.05)),
            ]
        ),
        provinces(),
        csv_parks(
            [
                {"park_code": "24-01", "province_code": "24", "name": "Quế Võ", "latitude": 21.12, "longitude": 106.12},
                {"park_code": "24-02", "province_code": "24", "name": "Yên Phong", "latitude": None, "longitude": None},
            ]
        ),
        RETRIEVED,
    )
    assert frame["name"].tolist() == ["Thuận Thành"]


def test_same_name_parts_are_merged_into_one_park():
    frame = select_parks(
        polygons(
            [
                (None, "401", "Khu công nghiệp Lễ Môn", box(105.70, 19.70, 105.72, 19.72)),
                (None, "402", "Khu công nghiệp Lễ Môn", box(105.73, 19.70, 105.74, 19.71)),
            ]
        ),
        provinces(),
        csv_parks([]),
        RETRIEVED,
    )
    assert len(frame) == 1
    single = select_parks(
        polygons([(None, "401", "Khu công nghiệp Lễ Môn", box(105.70, 19.70, 105.72, 19.72))]), provinces(), csv_parks([]), RETRIEVED
    )
    assert float(frame.iloc[0]["area_ha"]) > float(single.iloc[0]["area_ha"])


def test_tiny_polygons_are_dropped():
    frame = select_parks(
        polygons([(None, "501", "KCN Nhỏ", box(105.70, 19.70, 105.701, 19.701))]), provinces(), csv_parks([]), RETRIEVED
    )
    assert frame.empty


def test_selected_park_has_area_point_and_source():
    shape = box(105.70, 19.70, 105.72, 19.72)
    frame = select_parks(
        polygons([("9001", None, "Khu công nghiệp Lễ Môn", shape)]), provinces(), csv_parks([]), RETRIEVED
    )
    row = frame.iloc[0]
    assert list(frame.columns) == PARK_COLUMNS
    assert row["park_code"] == "38-osm-r9001"
    assert row["province_code"] == "38"
    assert row["status"] == "operating"
    assert 400 < float(row["area_ha"]) < 500
    assert shape.contains(Point(float(row["longitude"]), float(row["latitude"])))
    assert row["confidence_level"] == "C"
    assert row["data_status"] == "derived"
    assert row["occupancy"] == ""
    assert "https://www.openstreetmap.org/relation/9001" in row["row_notes"]
    assert row["access_date"] == "2026-12-13"


def test_roman_numerals_match_digits():
    assert normalise_park_name("Thuận Thành III") == normalise_park_name("Khu công nghiệp Thuận Thành 3")
    assert normalise_park_name("Quế Võ II") == "que vo 2"


def test_waste_parks_and_csv_extensions_are_dropped():
    frame = select_parks(
        polygons(
            [
                (None, "601", "Khu công nghiệp Xử lý chất thải Đồng Sài", box(106.00, 21.30, 106.02, 21.32)),
                (None, "602", "Khu công nghiệp Quế Võ (mở rộng)", box(106.20, 21.30, 106.22, 21.32)),
                (None, "603", "Khu công nghiệp Thuận Thành 3", box(106.20, 21.02, 106.23, 21.05)),
            ]
        ),
        provinces(),
        csv_parks(
            [
                {"park_code": "24-01", "province_code": "24", "name": "Quế Võ", "latitude": None, "longitude": None},
                {"park_code": "24-02", "province_code": "24", "name": "Thuận Thành III", "latitude": None, "longitude": None},
            ]
        ),
        RETRIEVED,
    )
    assert frame.empty
