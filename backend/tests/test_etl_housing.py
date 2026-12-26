import pytest

from app.etl.housing import (
    HOUSING_COLUMNS,
    RENT_COLUMNS,
    STOCK_COLUMNS,
    WORKER_COLUMNS,
    load_housing,
    load_housing_stock,
    load_rental_prices,
    load_worker_totals,
)
from tests.test_etl_parks import PROVINCES, write


def housing(**overrides):
    return {
        "project_code": "75-H01",
        "province_code": "75",
        "name": "Project A",
        "units": "500",
        "status": "operating",
        "rent_vnd_month": "1500000",
        "latitude": "10.9",
        "longitude": "107.0",
        **overrides,
    }


def test_missing_files_give_empty_frames(tmp_path):
    missing = tmp_path / "missing.csv"
    assert load_housing(missing, PROVINCES).empty
    assert load_rental_prices(missing, PROVINCES).empty
    assert load_worker_totals(missing, PROVINCES).empty


def test_housing_rules(tmp_path):
    frame = load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(), housing(project_code="75-H02", rent_vnd_month="")]), PROVINCES)
    assert frame["units"].tolist() == [500, 500]
    assert frame["rent_vnd_month"].isna().tolist() == [False, True]
    with pytest.raises(ValueError, match="units"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(units="0")]), PROVINCES)
    with pytest.raises(ValueError, match="units"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(units="10.5")]), PROVINCES)
    with pytest.raises(ValueError, match="status"):
        load_housing(write(tmp_path, HOUSING_COLUMNS, [housing(status="done")]), PROVINCES)


def test_rent_range_rules(tmp_path):
    row = {"province_code": "75", "unit_type": "worker_lodging", "min_vnd": "1000000", "max_vnd": "2000000", "effective_date": "2024-06-01"}
    frame = load_rental_prices(write(tmp_path, RENT_COLUMNS, [row]), PROVINCES)
    assert frame["max_vnd"].tolist() == [2000000]
    with pytest.raises(ValueError, match="min_vnd"):
        load_rental_prices(write(tmp_path, RENT_COLUMNS, [{**row, "min_vnd": "3000000"}]), PROVINCES)


def test_worker_totals_rules(tmp_path):
    row = {"province_code": "75", "workers": "730000", "out_of_province_share": "0.64"}
    frame = load_worker_totals(write(tmp_path, WORKER_COLUMNS, [row]), PROVINCES)
    assert frame["workers"].tolist() == [730000]
    assert frame["out_of_province_share"].tolist() == [0.64]
    with pytest.raises(ValueError, match="out_of_province_share"):
        load_worker_totals(write(tmp_path, WORKER_COLUMNS, [{**row, "out_of_province_share": "64"}]), PROVINCES)
    with pytest.raises(ValueError, match="workers"):
        load_worker_totals(write(tmp_path, WORKER_COLUMNS, [{**row, "workers": "-5"}]), PROVINCES)


def test_housing_stock_rules(tmp_path):
    rooms = {"province_code": "75", "category": "rental_rooms", "value": "150000", "unit": "rooms"}
    share = {"province_code": "75", "category": "own_home_share", "value": "0.3", "unit": "share"}
    frame = load_housing_stock(write(tmp_path, STOCK_COLUMNS, [rooms, share]), PROVINCES)
    assert frame["value"].tolist() == [150000, 0.3]
    with pytest.raises(ValueError, match="category"):
        load_housing_stock(write(tmp_path, STOCK_COLUMNS, [{**rooms, "category": "hotels"}]), PROVINCES)
    with pytest.raises(ValueError, match="share"):
        load_housing_stock(write(tmp_path, STOCK_COLUMNS, [{**share, "value": "30"}]), PROVINCES)
    with pytest.raises(ValueError, match="integers"):
        load_housing_stock(write(tmp_path, STOCK_COLUMNS, [{**rooms, "value": "10.5"}]), PROVINCES)
