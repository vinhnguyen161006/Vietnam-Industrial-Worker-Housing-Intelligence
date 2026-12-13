from collections.abc import Iterable

import geopandas as gpd
import pandas as pd
from shapely.validation import explain_validity

EXPECTED_PROVINCE_CODES: frozenset[str] = frozenset(
    {
        "01", "04", "08", "11", "12", "14", "15", "19", "20", "22",
        "24", "25", "31", "33", "37", "38", "40", "42", "44", "46",
        "48", "51", "52", "56", "66", "68", "75", "79", "80", "82",
        "86", "91", "92", "96",
    }
)
NSO_NATIONAL_POPULATION_THOUSAND = 102345.3
POPULATION_TOLERANCE_THOUSAND = 1.0
DENSITY_RELATIVE_TOLERANCE = 0.01
AREA_WARNING_RELATIVE_TOLERANCE = 0.02


class ValidationError(ValueError):
    pass


def check_unique_codes(codes: Iterable[str]) -> None:
    values = list(codes)
    if len(values) != len(set(values)):
        duplicates = sorted({code for code in values if values.count(code) > 1})
        raise ValidationError(f"duplicate province codes: {duplicates}")


def check_province_codes(codes: Iterable[str]) -> None:
    values = list(codes)
    check_unique_codes(values)
    missing = EXPECTED_PROVINCE_CODES - set(values)
    unexpected = set(values) - EXPECTED_PROVINCE_CODES
    if missing or unexpected:
        raise ValidationError(f"province codes differ from the 34 expected: missing={sorted(missing)}, unexpected={sorted(unexpected)}")


def check_boundaries(gdf: gpd.GeoDataFrame) -> None:
    check_province_codes(gdf["province_code"].tolist())
    if gdf.crs is None or gdf.crs.to_epsg() != 4326:
        raise ValidationError("boundaries must use EPSG:4326")
    invalid = [
        f"{row.province_code}: {explain_validity(row.geometry)}"
        for row in gdf.itertuples()
        if not row.geometry.is_valid or row.geometry.is_empty
    ]
    if invalid:
        raise ValidationError(f"invalid geometries: {invalid}")
    bad_types = sorted({geom.geom_type for geom in gdf.geometry if geom.geom_type != "MultiPolygon"})
    if bad_types:
        raise ValidationError(f"geometries must be MultiPolygon, found {bad_types}")


EXPECTED_COMMUNE_TOTAL = 3321
EXPECTED_COMMUNE_COUNTS: dict[str, int] = {"24": 99, "31": 114, "75": 95}


def check_communes(gdf: gpd.GeoDataFrame) -> None:
    codes = gdf["commune_code"].tolist()
    check_unique_codes(codes)
    if len(codes) != EXPECTED_COMMUNE_TOTAL:
        raise ValidationError(f"communes total {len(codes)} differs from {EXPECTED_COMMUNE_TOTAL}")
    unknown = set(gdf["province_code"]) - EXPECTED_PROVINCE_CODES
    if unknown:
        raise ValidationError(f"communes reference unknown provinces: {sorted(unknown)}")
    for code, expected in EXPECTED_COMMUNE_COUNTS.items():
        actual = int((gdf["province_code"] == code).sum())
        if actual != expected:
            raise ValidationError(f"province {code} has {actual} communes, expected {expected}")
    invalid = [
        f"{row.commune_code}: {explain_validity(row.geometry)}"
        for row in gdf.itertuples()
        if not row.geometry.is_valid or row.geometry.is_empty
    ]
    if invalid:
        raise ValidationError(f"invalid commune geometries: {invalid[:5]}")
    bad_types = sorted({geom.geom_type for geom in gdf.geometry if geom.geom_type != "MultiPolygon"})
    if bad_types:
        raise ValidationError(f"commune geometries must be MultiPolygon, found {bad_types}")


def check_population(df: pd.DataFrame) -> None:
    check_unique_codes(df["province_code"].tolist())
    if (df["population"] <= 0).any():
        raise ValidationError("population must be positive")
    if (df["area_km2"] <= 0).any():
        raise ValidationError("area_km2 must be positive")
    relative_error = (df["population_density"] - df["population"] / df["area_km2"]).abs() / df["population_density"]
    if (relative_error > DENSITY_RELATIVE_TOLERANCE).any():
        raise ValidationError("population_density does not match population / area_km2")


def check_national_total(df: pd.DataFrame) -> None:
    total_thousand = df["population"].sum() / 1000
    if abs(total_thousand - NSO_NATIONAL_POPULATION_THOUSAND) > POPULATION_TOLERANCE_THOUSAND:
        raise ValidationError(
            f"total population {total_thousand:.1f} thousand differs from NSO national {NSO_NATIONAL_POPULATION_THOUSAND}"
        )


def area_warnings(gis_area: pd.Series, statistical_area: pd.Series) -> list[str]:
    relative = (gis_area - statistical_area).abs() / statistical_area
    return [
        f"{code}: GIS area {gis:.2f} km2 vs statistical {stat:.2f} km2"
        for code, gis, stat, rel in zip(gis_area.index, gis_area, statistical_area, relative)
        if rel > AREA_WARNING_RELATIVE_TOLERANCE
    ]
