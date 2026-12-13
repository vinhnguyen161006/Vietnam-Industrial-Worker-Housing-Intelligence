from datetime import datetime

import pandas as pd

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
