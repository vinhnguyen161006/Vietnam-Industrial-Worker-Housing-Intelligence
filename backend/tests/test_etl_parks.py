import pandas as pd
import pytest

from app.etl.parks import (
    PARK_COLUMNS,
    SOURCE_COLUMNS,
    load_parks,
)

PROVINCES = {"24", "31", "75"}
SOURCE = {
    "reference_year": "2025",
    "source_name": "TEST FIXTURE",
    "publisher": "test",
    "source_url": "https://example.test/source",
    "access_date": "2026-12-13",
    "license": "",
    "confidence_level": "B",
    "data_status": "derived",
    "data_description": "fixture",
    "file_format": "CSV",
    "notes": "",
}


def write(tmp_path, columns, rows):
    path = tmp_path / "table.csv"
    pd.DataFrame([{**SOURCE, **row} for row in rows], columns=columns).to_csv(path, index=False)
    return path


def park(**overrides):
    return {
        "park_code": "24-01",
        "province_code": "24",
        "name": "Park A",
        "status": "operating",
        "area_ha": "300.5",
        "occupancy": "0.8",
        "latitude": "21.1",
        "longitude": "106.0",
        **overrides,
    }


def test_missing_files_give_empty_frames(tmp_path):
    missing = tmp_path / "missing.csv"
    assert load_parks(missing, PROVINCES).empty


def test_valid_parks_are_typed(tmp_path):
    frame = load_parks(write(tmp_path, PARK_COLUMNS, [park(), park(park_code="24-02", occupancy="", latitude="", longitude="")]), PROVINCES)
    assert frame["area_ha"].tolist() == [300.5, 300.5]
    assert frame["occupancy"].isna().tolist() == [False, True]
    assert frame["latitude"].isna().tolist() == [False, True]
    assert frame["reference_year"].tolist() == [2025, 2025]


@pytest.mark.parametrize(
    "override, message",
    [
        ({"status": "closed"}, "status"),
        ({"area_ha": "0"}, "area_ha"),
        ({"occupancy": "1.2"}, "occupancy"),
        ({"province_code": "99"}, "province_code"),
        ({"confidence_level": "E"}, "confidence_level"),
        ({"latitude": "40", "longitude": "106"}, "latitude"),
        ({"longitude": ""}, "together"),
        ({"source_url": ""}, "source_url"),
        ({"access_date": ""}, "access_date"),
    ],
)
def test_invalid_parks_are_rejected(tmp_path, override, message):
    with pytest.raises(ValueError, match=message):
        load_parks(write(tmp_path, PARK_COLUMNS, [park(**override)]), PROVINCES)


def test_duplicate_park_code_is_rejected(tmp_path):
    with pytest.raises(ValueError, match="duplicate"):
        load_parks(write(tmp_path, PARK_COLUMNS, [park(), park()]), PROVINCES)


def test_wrong_columns_are_rejected(tmp_path):
    path = tmp_path / "table.csv"
    pd.DataFrame([{"park_code": "x"}]).to_csv(path, index=False)
    with pytest.raises(ValueError, match="columns must be"):
        load_parks(path, PROVINCES)


def test_source_columns_are_shared():
    for columns in (PARK_COLUMNS,):
        assert columns[-len(SOURCE_COLUMNS) :] == SOURCE_COLUMNS
