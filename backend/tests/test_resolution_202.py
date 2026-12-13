import csv
from pathlib import Path

import pandas as pd
import pytest

from app.etl.paths import PROCESSED_DIR, RAW_DIR
from app.etl.validation import EXPECTED_PROVINCE_CODES

RESOLUTION_AREA_CSV = RAW_DIR / "resolution_202_2025_province_area.csv"
POPULATION_CSV = PROCESSED_DIR / "population_2025.csv"
AREA_TOLERANCE = 0.01


@pytest.fixture(scope="module")
def resolution_rows() -> list[dict[str, str]]:
    with RESOLUTION_AREA_CSV.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def test_resolution_table_covers_23_merged_units(resolution_rows):
    codes = [row["province_code"] for row in resolution_rows]
    assert len(codes) == 23
    assert len(set(codes)) == 23
    assert set(codes) <= EXPECTED_PROVINCE_CODES


def test_resolution_rows_cite_source_and_date(resolution_rows):
    for row in resolution_rows:
        assert row["source_url"].startswith("https://")
        assert row["access_date"] == "2026-12-13"


def test_nso_area_agrees_with_resolution_area_within_one_percent(resolution_rows):
    nso = pd.read_csv(POPULATION_CSV, dtype={"province_code": str}).set_index("province_code")["area_km2"]
    for row in resolution_rows:
        resolution_area = float(row["natural_area_km2"])
        relative = abs(float(nso.loc[row["province_code"]]) - resolution_area) / resolution_area
        assert relative <= AREA_TOLERANCE, row["province_code"]
