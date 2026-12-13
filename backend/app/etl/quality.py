from datetime import datetime

import pandas as pd
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.etl.validation import EXPECTED_COMMUNE_COUNTS, EXPECTED_COMMUNE_TOTAL

RECONCILIATION_THRESHOLD = 0.05


def quality_row(check_name: str, scope: str, status: str, observed, expected, threshold, message: str, run_at: datetime) -> dict:
    return {
        "check_name": check_name,
        "scope": scope,
        "status": status,
        "observed": None if observed is None else float(observed),
        "expected": None if expected is None else float(expected),
        "threshold": threshold,
        "message": message,
        "run_at": run_at,
    }


def build_quality_checks(
    communes: pd.DataFrame,
    commune_population: pd.DataFrame,
    province_population: pd.DataFrame,
    run_at: datetime,
) -> list[dict]:
    rows = []
    total = len(communes)
    rows.append(
        quality_row(
            "commune_total",
            "national",
            "pass" if total == EXPECTED_COMMUNE_TOTAL else "fail",
            total,
            EXPECTED_COMMUNE_TOTAL,
            None,
            "communes imported across 34 provinces",
            run_at,
        )
    )
    for code, expected in EXPECTED_COMMUNE_COUNTS.items():
        observed = int((communes["province_code"] == code).sum())
        rows.append(
            quality_row(
                "commune_count",
                f"province:{code}",
                "pass" if observed == expected else "fail",
                observed,
                expected,
                None,
                "communes or wards in the province",
                run_at,
            )
        )
    totals = province_population.set_index("province_code")["population"]
    for code in EXPECTED_COMMUNE_COUNTS:
        scope = f"province:{code}"
        loaded = commune_population[commune_population["commune_code"].isin(communes.loc[communes["province_code"] == code, "commune_code"])]
        if loaded.empty:
            rows.append(
                quality_row(
                    "population_reconciliation",
                    scope,
                    "warn",
                    None,
                    None,
                    RECONCILIATION_THRESHOLD,
                    "no verified commune population loaded; province total is not reconciled",
                    run_at,
                )
            )
            continue
        commune_sum = int(loaded["population"].sum())
        province_total = int(totals.loc[code])
        deviation = abs(commune_sum - province_total) / province_total
        rows.append(
            quality_row(
                "population_reconciliation",
                scope,
                "pass" if deviation <= RECONCILIATION_THRESHOLD else "warn",
                deviation,
                0,
                RECONCILIATION_THRESHOLD,
                f"commune sum {commune_sum} vs province total {province_total}; reference years may differ",
                run_at,
            )
        )
    return rows


MIN_PARKS_PER_LOCALITY = 10
PARK_DUPLICATE_DISTANCE_M = 50
PARK_PROVINCE_SQL = text(
    "SELECT p.province_code, count(*) FILTER (WHERE NOT ST_Within(p.location, v.geometry)) AS outside, "
    "count(*) AS total FROM industrial_parks p JOIN provinces v ON v.province_code = p.province_code GROUP BY p.province_code"
)
HOUSING_PROVINCE_SQL = text(
    "SELECT h.province_code, count(*) FILTER (WHERE NOT ST_Within(h.location, v.geometry)) AS outside, "
    "count(*) AS total FROM housing_projects h JOIN provinces v ON v.province_code = h.province_code GROUP BY h.province_code"
)
PARK_DUPLICATE_SQL = text(
    "SELECT a.province_code, count(*) AS pairs FROM industrial_parks a JOIN industrial_parks b "
    "ON a.id < b.id AND ST_DWithin(a.location::geography, b.location::geography, :distance) GROUP BY a.province_code"
)


def build_input_checks(parks: pd.DataFrame, housing: pd.DataFrame, run_at: datetime) -> list[dict]:
    rows = []
    for code in EXPECTED_COMMUNE_COUNTS:
        scope = f"province:{code}"
        province_parks = parks[parks["province_code"] == code] if not parks.empty else parks
        missing = 0 if province_parks.empty else int(province_parks["latitude"].isna().sum())
        rows.append(
            quality_row(
                "park_missing_location",
                scope,
                "pass" if missing == 0 else "warn",
                missing,
                0,
                None,
                "parks in the input file without coordinates are skipped at import",
                run_at,
            )
        )
        province_housing = housing[housing["province_code"] == code] if not housing.empty else housing
        missing_housing = 0 if province_housing.empty else int(province_housing["latitude"].isna().sum())
        rows.append(
            quality_row(
                "housing_missing_location",
                scope,
                "pass" if missing_housing == 0 else "warn",
                missing_housing,
                0,
                None,
                "housing projects in the input file without coordinates are skipped at import",
                run_at,
            )
        )
    return rows


def build_spatial_checks(session: Session, run_at: datetime) -> list[dict]:
    rows = []
    parks = {row.province_code: row for row in session.execute(PARK_PROVINCE_SQL)}
    housing = {row.province_code: row for row in session.execute(HOUSING_PROVINCE_SQL)}
    duplicates = {row.province_code: row.pairs for row in session.execute(PARK_DUPLICATE_SQL, {"distance": PARK_DUPLICATE_DISTANCE_M})}
    for code in EXPECTED_COMMUNE_COUNTS:
        scope = f"province:{code}"
        total = parks[code].total if code in parks else 0
        outside = parks[code].outside if code in parks else 0
        rows.append(
            quality_row(
                "park_count",
                scope,
                "pass" if total >= MIN_PARKS_PER_LOCALITY else "warn",
                total,
                MIN_PARKS_PER_LOCALITY,
                None,
                "industrial parks with a location in the database; the plan targets the 10 largest per locality",
                run_at,
            )
        )
        rows.append(
            quality_row(
                "park_inside_province",
                scope,
                "pass" if outside == 0 else "fail",
                outside,
                0,
                None,
                "park points that fall outside the province polygon",
                run_at,
            )
        )
        rows.append(
            quality_row(
                "park_overlap",
                scope,
                "pass" if duplicates.get(code, 0) == 0 else "warn",
                duplicates.get(code, 0),
                0,
                None,
                f"pairs of park points closer than {PARK_DUPLICATE_DISTANCE_M} m",
                run_at,
            )
        )
        outside_housing = housing[code].outside if code in housing else 0
        rows.append(
            quality_row(
                "housing_inside_province",
                scope,
                "pass" if outside_housing == 0 else "fail",
                outside_housing,
                0,
                None,
                "housing project points that fall outside the province polygon",
                run_at,
            )
        )
    return rows
