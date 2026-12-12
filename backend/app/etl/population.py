import pandas as pd

from app.etl.paths import MAPPING_PATH, NSO_CSV_PATH, POPULATION_OUTPUT_PATH
from app.etl.validation import area_warnings, check_national_total, check_population

STATISTICAL_YEAR = 2025


def load_former_population(path=NSO_CSV_PATH) -> pd.DataFrame:
    frame = pd.read_csv(path)
    frame["population"] = (frame["population_thousand"] * 1000).round().astype("int64")
    frame["area_km2"] = frame["population_thousand"] * 1000 / frame["density_per_km2"]
    return frame


def load_mapping(path=MAPPING_PATH) -> pd.DataFrame:
    return pd.read_csv(path, dtype={"new_code": str})[["new_code", "new_name", "former_name_vi"]]


def aggregate_to_new_units(former: pd.DataFrame, mapping: pd.DataFrame) -> pd.DataFrame:
    merged = mapping.merge(
        former[["name_vi", "population", "area_km2"]],
        left_on="former_name_vi",
        right_on="name_vi",
        how="left",
        validate="many_to_one",
    )
    if merged["population"].isna().any():
        missing = merged.loc[merged["population"].isna(), "former_name_vi"].tolist()
        raise ValueError(f"mapping references unknown former units: {missing}")
    grouped = (
        merged.groupby(["new_code", "new_name"], as_index=False)
        .agg(population=("population", "sum"), area_km2=("area_km2", "sum"))
        .rename(columns={"new_code": "province_code"})
    )
    grouped["area_km2"] = grouped["area_km2"].round(2)
    grouped["population_density"] = (grouped["population"] / grouped["area_km2"]).round(2)
    grouped["statistical_year"] = STATISTICAL_YEAR
    return grouped[["province_code", "new_name", "statistical_year", "population", "area_km2", "population_density"]]


def build_population() -> pd.DataFrame:
    former = load_former_population()
    mapping = load_mapping()
    result = aggregate_to_new_units(former, mapping)
    check_population(result)
    check_national_total(result)
    return result


def write_population(frame: pd.DataFrame) -> None:
    POPULATION_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    frame.drop(columns=["new_name"]).to_csv(POPULATION_OUTPUT_PATH, index=False)
