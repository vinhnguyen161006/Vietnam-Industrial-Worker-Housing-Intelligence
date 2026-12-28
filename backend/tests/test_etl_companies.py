import geopandas as gpd
import pandas as pd
from shapely.geometry import Point, box

from app.etl.companies import COMPANY_PARK_POINTS, locate_company, merge_companies
from app.etl.osm_layers import company_kind
from app.etl.osm_parks import normalise_park_name

PROVINCE = box(106.0, 10.0, 108.0, 12.0)
PARK_POINTS = {"amata": Point(106.9, 10.95)}


def manual_row(**overrides):
    row = {"name": "Công ty TNHH Alpha", "industry": "Dệt may", "address": "KCN Amata", "park_name": "Amata", "latitude": None, "longitude": None}
    return {**row, **overrides}


def test_company_kind_accepts_company_tags():
    assert company_kind({"office": "company"}, "Alpha") == "office"
    assert company_kind({"man_made": "works"}, "Beta") == "works"
    assert company_kind({"craft": "carpenter"}, "Gamma") == "craft"
    assert company_kind({"building": "industrial"}, "Delta") == "industrial_building"
    assert company_kind({"landuse": "industrial"}, "Nhà máy Epsilon") == "industrial_land"


def test_osm_company_excludes_park_polygons():
    assert company_kind({"landuse": "industrial"}, "Khu công nghiệp Amata") is None
    assert company_kind({"landuse": "industrial"}, "KCN Long Thành") is None
    assert company_kind({"landuse": "industrial"}, "Cụm công nghiệp Tân An") is None
    assert company_kind({"office": "company"}, None) is None
    assert company_kind({"amenity": "school"}, "Trường") is None


def test_geocode_rejects_point_outside_province():
    outside = lambda query, bounds: [{"lat": "21.0", "lon": "105.8", "display_name": "Hà Nội"}]
    assert locate_company(manual_row(park_name=""), PROVINCE, {}, outside) is None


def test_park_fallback_sets_precision():
    nothing = lambda query, bounds: []
    result = locate_company(manual_row(), PROVINCE, PARK_POINTS, nothing)
    assert result == (10.95, 106.9, "park")


def test_typed_coordinates_are_exact_and_checked():
    nothing = lambda query, bounds: []
    assert locate_company(manual_row(latitude=10.5, longitude=107.0), PROVINCE, PARK_POINTS, nothing) == (10.5, 107.0, "exact")
    assert locate_company(manual_row(latitude=21.0, longitude=105.8, park_name=""), PROVINCE, {}, nothing) is None


def test_geocoded_address_inside_province_is_address_precision():
    found = lambda query, bounds: [{"lat": "10.8", "lon": "107.1", "display_name": "x"}]
    assert locate_company(manual_row(), PROVINCE, PARK_POINTS, found) == (10.8, 107.1, "address")


def test_company_dedup_prefers_manual():
    manual = gpd.GeoDataFrame(
        {"name": ["Công ty TNHH Alpha"], "industry": ["Dệt may"], "origin": ["manual"], "osm_id": [None], "location_precision": ["exact"]},
        geometry=[Point(106.9000, 10.9500)],
        crs="EPSG:4326",
    )
    osm = gpd.GeoDataFrame(
        {"name": ["CONG TY TNHH ALPHA", "Beta Works"], "industry": [None, None], "origin": ["osm", "osm"], "osm_id": [11, 12], "location_precision": ["exact", "exact"]},
        geometry=[Point(106.9010, 10.9505), Point(107.5, 11.0)],
        crs="EPSG:4326",
    )
    merged = merge_companies(manual, osm)
    assert len(merged) == 2
    alpha = merged[merged["name"] == "Công ty TNHH Alpha"].iloc[0]
    assert alpha["origin"] == "manual"
    assert alpha["osm_id"] == 11
    assert merged[merged["origin"] == "osm"].iloc[0]["osm_id"] == 12


def test_same_name_far_apart_is_not_merged():
    manual = gpd.GeoDataFrame(
        {"name": ["Alpha"], "industry": [None], "origin": ["manual"], "osm_id": [None], "location_precision": ["exact"]},
        geometry=[Point(106.9, 10.95)],
        crs="EPSG:4326",
    )
    osm = gpd.GeoDataFrame(
        {"name": ["Alpha"], "industry": [None], "origin": ["osm"], "osm_id": [5], "location_precision": ["exact"]},
        geometry=[Point(107.4, 10.95)],
        crs="EPSG:4326",
    )
    assert len(merge_companies(manual, osm)) == 2


from app.etl.companies import snap_to_osm


def test_snap_to_osm_upgrades_park_rows_with_same_name_only():
    manual = gpd.GeoDataFrame(
        {
            "name": ["Công ty TNHH Alpha", "Công ty TNHH Beta", "Công ty TNHH Gamma"],
            "origin": ["manual"] * 3,
            "osm_id": [None, None, None],
            "osm_type": [None, None, None],
            "location_precision": ["park", "park", "exact"],
        },
        geometry=[Point(106.9, 10.95)] * 3,
        crs="EPSG:4326",
    )
    osm = gpd.GeoDataFrame(
        {"name": ["CONG TY TNHH ALPHA", "Công ty TNHH Gamma"], "origin": ["osm", "osm"], "osm_id": [7, 8], "osm_type": ["way", "node"], "location_precision": ["exact"] * 2},
        geometry=[Point(106.95, 10.99), Point(107.0, 11.0)],
        crs="EPSG:4326",
    )
    snapped = snap_to_osm(manual, osm)
    alpha = snapped.iloc[0]
    assert alpha.geometry.equals(Point(106.95, 10.99))
    assert alpha["location_precision"] == "exact" and alpha["osm_id"] == 7
    assert snapped.iloc[1].geometry.equals(Point(106.9, 10.95)) and snapped.iloc[1]["location_precision"] == "park"
    assert snapped.iloc[2].geometry.equals(Point(106.9, 10.95))


def test_directory_rows_use_group_as_industry_and_skip_outside_points(tmp_path):
    import json

    from app.etl.companies import directory_rows

    province = box(106.0, 10.0, 107.0, 11.0)
    item = {"ten": "A  B", "dia_chi": "1 X,Đồng Nai", "ma_so_thue": "", "nguon": "https://example.test/a", "lat": 10.5, "lng": 106.5}
    data = {
        "ngay_thu_thap": "2026-12-21",
        "nhom": [
            {"nganh": "Xây dựng", "co_so": [item, {**item, "ten": "Out", "lat": 20.0}]},
            {"nganh": "Không có", "co_so": [item]},
        ],
    }
    path = tmp_path / "d.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    rows, skipped = directory_rows(path, province)
    assert [(row["name"], row["industry_code"], row["tax_code"]) for row in rows] == [("A B", "construction", None)]
    assert len(skipped) == 2


def test_company_park_points_match_list_names_and_fall_inside_province_bounds():
    names = ["KCN Minh Hưng - Hàn Quốc", "KCN Minh Hưng III", "KCN Chơn Thành I", "Nam Đồng Phú", "Suối Tre", "Tân Phú"]
    assert {normalise_park_name(name) for name in names} == set(COMPANY_PARK_POINTS)
    assert normalise_park_name("KCN Chơn Thành II") not in COMPANY_PARK_POINTS
    assert all(106.3 < point.x < 107.7 and 10.5 < point.y < 12.4 for point in COMPANY_PARK_POINTS.values())
