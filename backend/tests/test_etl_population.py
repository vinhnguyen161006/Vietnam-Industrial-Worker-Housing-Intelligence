import pandas as pd
import pytest

from app.etl.population import aggregate_to_new_units
from app.etl.validation import ValidationError, check_population


def former_frame():
    return pd.DataFrame(
        {
            "name_vi": ["Tỉnh A", "Tỉnh B", "Tỉnh C"],
            "population": [1_000_000, 3_000_000, 500_000],
            "area_km2": [2_000.0, 6_000.0, 500.0],
        }
    )


def mapping_frame():
    return pd.DataFrame(
        {
            "new_code": ["01", "01", "02"],
            "new_name": ["Tỉnh Mới 1", "Tỉnh Mới 1", "Tỉnh Mới 2"],
            "former_name_vi": ["Tỉnh A", "Tỉnh B", "Tỉnh C"],
        }
    )


def test_aggregation_sums_population_and_area_and_derives_density():
    result = aggregate_to_new_units(former_frame(), mapping_frame()).set_index("province_code")

    assert result.loc["01", "population"] == 4_000_000
    assert result.loc["01", "area_km2"] == pytest.approx(8_000.0)
    assert result.loc["01", "population_density"] == pytest.approx(500.0)
    assert result.loc["02", "population"] == 500_000
    assert result.loc["02", "population_density"] == pytest.approx(1_000.0)


def test_aggregation_rejects_unknown_former_unit():
    mapping = mapping_frame()
    mapping.loc[0, "former_name_vi"] = "Không tồn tại"

    with pytest.raises(ValueError, match="unknown former units"):
        aggregate_to_new_units(former_frame(), mapping)


def test_check_population_accepts_consistent_density():
    frame = pd.DataFrame(
        {
            "province_code": ["01", "02"],
            "population": [4_000_000, 500_000],
            "area_km2": [8_000.0, 500.0],
            "population_density": [500.0, 1_000.0],
        }
    )
    check_population(frame)


def test_check_population_rejects_inconsistent_density():
    frame = pd.DataFrame(
        {
            "province_code": ["01", "02"],
            "population": [4_000_000, 500_000],
            "area_km2": [8_000.0, 500.0],
            "population_density": [900.0, 1_000.0],
        }
    )
    with pytest.raises(ValidationError, match="population_density"):
        check_population(frame)
