from datetime import date

import numpy as np
import pandas as pd

from app.etl.parks import WORKER_COLUMNS
from app.etl.worker_estimates import estimate_rent_prices, estimate_worker_totals

RETRIEVED = date(2026, 12, 13)


def parks(rows: list[tuple[str, float, float | None]]) -> pd.DataFrame:
    return pd.DataFrame(
        [{"province_code": code, "area_ha": area, "occupancy": np.nan if occupancy is None else occupancy} for code, area, occupancy in rows]
    )


def workers(rows: list[tuple[str, int]]) -> pd.DataFrame:
    return pd.DataFrame(
        [
            {"province_code": code, "workers": total, "reference_year": 2025, "source_url": f"https://example.test/{code}"}
            for code, total in rows
        ]
    )


def by_province(frame: pd.DataFrame) -> dict[str, int]:
    return dict(zip(frame["province_code"], frame["workers"]))


def test_estimate_scales_with_area():
    frame = estimate_worker_totals(
        parks([("24", 1000, None), ("38", 1500, None), ("38", 500, None)]), workers([("24", 100000)]), RETRIEVED
    )
    assert by_province(frame) == {"38": 200000}


def test_occupancy_defaults_to_one():
    frame = estimate_worker_totals(parks([("24", 1000, 0.5), ("38", 1000, None)]), workers([("24", 100000)]), RETRIEVED)
    assert by_province(frame) == {"38": 200000}


def test_estimate_skips_provinces_without_parks():
    frame = estimate_worker_totals(parks([("24", 1000, None)]), workers([("24", 100000)]), RETRIEVED)
    assert frame.empty


def test_existing_rows_are_kept():
    frame = estimate_worker_totals(
        parks([("24", 1000, None), ("31", 800, None), ("75", 900, None), ("38", 100, None)]),
        workers([("24", 100000), ("31", 297000), ("75", 730000)]),
        RETRIEVED,
    )
    assert by_province(frame) == {"38": 10000}


def test_calibration_missing_returns_empty():
    frame = estimate_worker_totals(parks([("38", 1000, None)]), workers([("31", 297000)]), RETRIEVED)
    assert frame.empty


def test_estimated_rows_are_level_d_and_derived():
    frame = estimate_worker_totals(parks([("24", 1000, None), ("38", 100, None)]), workers([("24", 100000)]), RETRIEVED)
    row = frame.iloc[0]
    assert list(frame.columns) == WORKER_COLUMNS
    assert row["confidence_level"] == "D"
    assert row["data_status"] == "derived"
    assert pd.isna(row["out_of_province_share"])
    assert row["access_date"] == "2026-12-13"
    assert "100.0 workers per ha" in row["notes"]
    assert row["source_url"] == "https://example.test/24"


def rent(rows: list[tuple[str, int, int]]) -> pd.DataFrame:
    return pd.DataFrame(
        [
            {"province_code": code, "unit_type": "social_housing_30m2", "min_vnd": low, "max_vnd": high, "source_url": f"https://example.test/{code}"}
            for code, low, high in rows
        ]
    )


def test_rent_estimate_fills_missing_provinces_with_the_median_midpoint():
    sourced = rent([("24", 1_000_000, 2_000_000), ("31", 2_000_000, 4_000_000), ("75", 5_000_000, 5_000_000)])
    result = estimate_rent_prices(sourced, {"24", "31", "75", "01", "04"}, RETRIEVED)
    assert sorted(result["province_code"]) == ["01", "04"]
    assert set(result["min_vnd"]) == {3_000_000}
    assert set(result["max_vnd"]) == {3_000_000}
    assert set(result["confidence_level"]) == {"D"}
    assert set(result["data_status"]) == {"derived"}


def test_rent_estimate_is_empty_without_sourced_rows_or_missing_provinces():
    assert estimate_rent_prices(rent([]), {"01"}, RETRIEVED).empty
    assert estimate_rent_prices(rent([("24", 1_000_000, 2_000_000)]), {"24"}, RETRIEVED).empty
