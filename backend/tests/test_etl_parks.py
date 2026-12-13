import pandas as pd
import pytest

from app.etl.parks import (
    HOUSING_COLUMNS,
    PARK_COLUMNS,
    RENT_COLUMNS,
    SOURCE_COLUMNS,
    WORKER_COLUMNS,
    load_housing,
    load_parks,
    load_rental_prices,
    load_worker_totals,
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


def housing(**overrides):
    return {
        "project_code": "24-H01",
        "province_code": "24",
        "name": "Project A",
        "units": "500",
        "status": "operating",
        "rent_vnd_month": "1500000",
        "latitude": "21.1",
        "longitude": "106.0",
        **overrides,
    }


def test_missing_files_give_empty_frames(tmp_path):
    missing = tmp_path / "missing.csv"
    assert load_parks(missing, PROVINCES).empty
    assert load_housing(missing, PROVINCES).empty
    assert load_rental_prices(missing, PROVINCES).empty
    assert load_worker_totals(missing, PROVINCES).empty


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


def test_housing_rules(tmp_path):
    frame = load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(), housing(project_code="24-H02", rent_vnd_month="")]), PROVINCES)
    assert frame["units"].tolist() == [500, 500]
    assert frame["rent_vnd_month"].isna().tolist() == [False, True]
    with pytest.raises(ValueError, match="units"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(units="0")]), PROVINCES)
    with pytest.raises(ValueError, match="units"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(units="10.5")]), PROVINCES)
    with pytest.raises(ValueError, match="status"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(status="done")]), PROVINCES)


def test_rent_range_rules(tmp_path):
    row = {"province_code": "24", "unit_type": "worker_lodging", "min_vnd": "1000000", "max_vnd": "2000000", "effective_date": "2024-06-01"}
    frame = load_rental_prices(write(tmp_path, RENT_COLUMNS, [row]), PROVINCES)
    assert frame["max_vnd"].tolist() == [2000000]
    with pytest.raises(ValueError, match="min_vnd"):
        load_rental_prices(write(tmp_path, RENT_COLUMNS, [{**row, "min_vnd": "3000000"}]), PROVINCES)


def test_worker_totals_rules(tmp_path):
    row = {"province_code": "24", "workers": "568000", "out_of_province_share": "0.64"}
    frame = load_worker_totals(write(tmp_path, WORKER_COLUMNS, [row]), PROVINCES)
    assert frame["workers"].tolist() == [568000]
    assert frame["out_of_province_share"].tolist() == [0.64]
    with pytest.raises(ValueError, match="out_of_province_share"):
        load_worker_totals(write(tmp_path, WORKER_COLUMNS, [{**row, "out_of_province_share": "64"}]), PROVINCES)
    with pytest.raises(ValueError, match="workers"):
        load_worker_totals(write(tmp_path, WORKER_COLUMNS, [{**row, "workers": "-5"}]), PROVINCES)


def test_source_columns_are_shared():
    for columns in (PARK_COLUMNS, HOUSING_COLUMNS, RENT_COLUMNS, WORKER_COLUMNS):
        assert columns[-len(SOURCE_COLUMNS) :] == SOURCE_COLUMNS
