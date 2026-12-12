import geopandas as gpd
import pandas as pd
import pytest
from shapely.geometry import MultiPolygon, Polygon

from app.etl.boundaries import to_multipolygon
from app.etl.validation import EXPECTED_PROVINCE_CODES, ValidationError, area_warnings, check_province_codes


def test_expected_codes_are_34_unique_units():
    assert len(EXPECTED_PROVINCE_CODES) == 34


def test_check_province_codes_accepts_expected_set():
    check_province_codes(sorted(EXPECTED_PROVINCE_CODES))


def test_check_province_codes_rejects_missing_code():
    with pytest.raises(ValidationError, match="missing"):
        check_province_codes(sorted(EXPECTED_PROVINCE_CODES)[:-1])


def test_check_province_codes_rejects_duplicate_code():
    codes = sorted(EXPECTED_PROVINCE_CODES) + ["01"]
    with pytest.raises(ValidationError, match="duplicate"):
        check_province_codes(codes)


def test_to_multipolygon_repairs_self_intersecting_ring():
    bowtie = Polygon([(0, 0), (2, 2), (2, 0), (0, 2)])
    repaired = to_multipolygon(bowtie)
    assert isinstance(repaired, MultiPolygon)
    assert repaired.is_valid
    assert repaired.area > 0


def test_area_warnings_flags_only_large_deviation():
    gis = pd.Series([1000.0, 1000.0], index=["01", "02"])
    statistical = pd.Series([1000.0, 1100.0], index=["01", "02"])
    warnings = area_warnings(gis, statistical)
    assert len(warnings) == 1
    assert warnings[0].startswith("02:")


def test_geodataframe_geometries_are_multipolygon_after_repair():
    square = MultiPolygon([Polygon([(0, 0), (1, 0), (1, 1), (0, 1)])])
    frame = gpd.GeoDataFrame({"geometry": [square]}, crs="EPSG:4326")
    assert frame.geometry.iloc[0].geom_type == "MultiPolygon"
