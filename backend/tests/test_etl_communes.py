from datetime import datetime, timezone

import pandas as pd
import pytest

from app.etl.communes import POPULATION_COLUMNS, load_commune_population, merge_commune_population, ward_records
from app.etl.quality import build_quality_checks
from app.etl.validation import EXPECTED_COMMUNE_COUNTS, ValidationError, check_unique_codes

RUN_AT = datetime(2026, 12, 13, tzinfo=timezone.utc)


def synthetic_communes() -> pd.DataFrame:
    rows = []
    for code, count in EXPECTED_COMMUNE_COUNTS.items():
        for index in range(count):
            rows.append({"commune_code": f"{code}{index:03d}", "province_code": code})
    return pd.DataFrame(rows)


def test_ward_records_map_labels_to_unit_types():
    units = [
        {
            "Code": "24",
            "Wards": [
                {"Code": "07210", "Name": "Bắc Giang", "NameEn": "Bac Giang", "CodeName": "bac_giang", "AdministrativeUnitShortNameEn": "Ward"},
                {"Code": "07300", "Name": "Xã A", "NameEn": "Xa A", "CodeName": "xa_a", "AdministrativeUnitShortNameEn": "Commune"},
                {"Code": "07400", "Name": "Đặc khu B", "NameEn": "Special B", "CodeName": "dac_khu_b", "AdministrativeUnitShortNameEn": "Special administrative region"},
            ],
        }
    ]
    records = ward_records(units)
    assert [record["unit_type"] for record in records] == ["ward", "commune", "special_zone"]
    assert {record["province_code"] for record in records} == {"24"}
    assert records[0]["commune_code"] == "07210"


def test_unique_codes_reject_duplicates():
    with pytest.raises(ValidationError, match="duplicate"):
        check_unique_codes(["07210", "07210"])


def test_quality_checks_pass_when_counts_match_and_population_reconciles():
    communes = synthetic_communes()
    population = pd.DataFrame({"province_code": ["75"], "population": [1_000_000]})
    commune_population = pd.DataFrame(
        {"commune_code": list(communes["commune_code"]), "population": [1_000_000 // 95] * 95}
    )
    commune_population.loc[0, "population"] += 1_000_000 - commune_population["population"].sum()
    rows = build_quality_checks(communes, commune_population, population, RUN_AT)
    by_key = {(row["check_name"], row["scope"]): row for row in rows}
    assert set(by_key) == {("commune_count", "province:75"), ("population_reconciliation", "province:75")}
    assert by_key[("commune_count", "province:75")]["status"] == "pass"
    assert by_key[("commune_count", "province:75")]["observed"] == 95
    assert by_key[("population_reconciliation", "province:75")]["status"] == "pass"


def test_quality_fails_when_commune_count_differs():
    communes = synthetic_communes().iloc[:-1]
    population = pd.DataFrame({"province_code": ["75"], "population": [1]})
    rows = build_quality_checks(communes, pd.DataFrame(columns=POPULATION_COLUMNS), population, RUN_AT)
    count = next(row for row in rows if row["check_name"] == "commune_count")
    assert count["status"] == "fail"
    assert count["observed"] == 94


def test_quality_warns_when_commune_population_deviates_above_five_percent():
    communes = synthetic_communes()
    population = pd.DataFrame({"province_code": ["75"], "population": [1_000_000]})
    commune_population = pd.DataFrame({"commune_code": [communes["commune_code"].iloc[0]], "population": [1_100_000]})
    rows = build_quality_checks(communes, commune_population, population, RUN_AT)
    deviation = next(row for row in rows if row["check_name"] == "population_reconciliation")
    assert deviation["status"] == "warn"
    assert deviation["observed"] == pytest.approx(0.1)


def test_quality_warns_when_no_commune_population_is_loaded():
    communes = synthetic_communes()
    population = pd.DataFrame({"province_code": ["75"], "population": [1]})
    rows = build_quality_checks(communes, pd.DataFrame(columns=POPULATION_COLUMNS), population, RUN_AT)
    statuses = {row["scope"]: row["status"] for row in rows if row["check_name"] == "population_reconciliation"}
    assert statuses == {"province:75": "warn"}


def test_missing_population_file_yields_empty_frame(tmp_path):
    frame = load_commune_population(tmp_path / "absent.csv", {"24000"})
    assert frame.empty
    assert list(frame.columns) == POPULATION_COLUMNS


def test_population_file_with_unknown_commune_is_rejected(tmp_path):
    path = tmp_path / "commune_population.csv"
    row = "99999,1000,2025,Test source,Publisher,https://example.org,2026-12-13,CC BY 4.0,B,official,Test,CSV,"
    path.write_text(",".join(POPULATION_COLUMNS) + "\n" + row + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="unknown commune codes"):
        load_commune_population(path, {"24000"})


def test_population_file_with_invalid_confidence_is_rejected(tmp_path):
    path = tmp_path / "commune_population.csv"
    row = "24000,1000,2025,Test source,Publisher,https://example.org,2026-12-13,CC BY 4.0,Z,official,Test,CSV,"
    path.write_text(",".join(POPULATION_COLUMNS) + "\n" + row + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="confidence_level"):
        load_commune_population(path, {"24000"})


def test_merge_keeps_official_population_and_the_worldpop_estimate():
    worldpop = pd.DataFrame({"commune_code": ["1", "2", "3"], "population": [100, 200, 300], "confidence_level": ["C"] * 3})
    official = pd.DataFrame({"commune_code": ["1", "2"], "population": [150, 180], "confidence_level": ["B"] * 2})
    merged = merge_commune_population(worldpop, official).set_index("commune_code")
    assert merged.loc["1", ["population", "population_worldpop", "confidence_level"]].tolist() == [150, 100, "B"]
    assert merged.loc["2", "population"] == 180
    assert merged.loc["3", ["population", "population_worldpop", "confidence_level"]].tolist() == [300, 300, "C"]


def test_merge_without_official_rows_keeps_worldpop_only():
    worldpop = pd.DataFrame({"commune_code": ["1"], "population": [100]})
    merged = merge_commune_population(worldpop, pd.DataFrame(columns=POPULATION_COLUMNS))
    assert merged["population"].tolist() == [100]
    assert merged["population_worldpop"].tolist() == [100]
