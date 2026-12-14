from datetime import date

import numpy as np
import pandas as pd

from app.etl.parks import RENT_COLUMNS, WORKER_COLUMNS

CALIBRATION_PROVINCE = "24"
RENT_UNIT_TYPE = "social_housing_30m2"


def estimate_rent_prices(rent: pd.DataFrame, provinces: set[str], retrieved: date) -> pd.DataFrame:
    sourced = rent[rent["unit_type"] == RENT_UNIT_TYPE] if not rent.empty else rent
    if sourced.empty:
        return pd.DataFrame(columns=RENT_COLUMNS)
    midpoints = (pd.to_numeric(sourced["min_vnd"]) + pd.to_numeric(sourced["max_vnd"])) / 2
    value = int(round(float(midpoints.median()), -4))
    known = set(sourced["province_code"])
    method = (
        f"Median of the band midpoints of the {len(known)} provinces with a sourced rent band or project rent "
        f"({', '.join(sorted(known))}), rounded to 10,000 VND. Level D estimate, not a published figure"
    )
    anchor = sourced.iloc[0]
    rows = [
        {
            "province_code": province,
            "unit_type": RENT_UNIT_TYPE,
            "min_vnd": value,
            "max_vnd": value,
            "effective_date": retrieved.isoformat(),
            "reference_year": retrieved.year,
            "source_name": "VIWHI estimate: median of sourced provincial rent bands",
            "publisher": "VIWHI (derived)",
            "source_url": anchor["source_url"],
            "access_date": retrieved.isoformat(),
            "license": "",
            "confidence_level": "D",
            "data_status": "derived",
            "data_description": "Estimated social housing rent for a 30 m2 unit per month",
            "file_format": "Computed at import",
            "notes": method,
        }
        for province in sorted(provinces - known)
    ]
    return pd.DataFrame(rows, columns=RENT_COLUMNS)


def effective_area(parks: pd.DataFrame) -> pd.Series:
    occupancy = pd.to_numeric(parks["occupancy"], errors="coerce").fillna(1.0)
    return (pd.to_numeric(parks["area_ha"]) * occupancy).groupby(parks["province_code"]).sum()


def estimate_worker_totals(parks: pd.DataFrame, workers: pd.DataFrame, retrieved: date) -> pd.DataFrame:
    if parks.empty or workers.empty:
        return pd.DataFrame(columns=WORKER_COLUMNS)
    area = effective_area(parks)
    calibration = workers[workers["province_code"] == CALIBRATION_PROVINCE]
    if calibration.empty or area.get(CALIBRATION_PROVINCE, 0) <= 0:
        return pd.DataFrame(columns=WORKER_COLUMNS)
    anchor = calibration.iloc[0]
    density = float(anchor["workers"]) / float(area[CALIBRATION_PROVINCE])
    method = (
        f"W_p = d x sum(area x occupancy) over the province's parks, d = {density:.1f} workers per ha calibrated on Bắc Ninh "
        f"({int(anchor['workers'])} workers over {float(area[CALIBRATION_PROVINCE]):.0f} effective ha); occupancy 1 when not published. "
        "Level D estimate, not a published figure"
    )
    known = set(workers["province_code"])
    rows = [
        {
            "province_code": province,
            "workers": int(round(density * float(total))),
            "out_of_province_share": np.nan,
            "reference_year": int(anchor["reference_year"]),
            "source_name": "VIWHI estimate: Bắc Ninh workers per hectare x park area",
            "publisher": "VIWHI (derived)",
            "source_url": anchor["source_url"],
            "access_date": retrieved.isoformat(),
            "license": "",
            "confidence_level": "D",
            "data_status": "derived",
            "data_description": "Estimated workers in the province's industrial parks",
            "file_format": "Computed at import",
            "notes": method,
        }
        for province, total in sorted(area.items())
        if province not in known and total > 0
    ]
    return pd.DataFrame(rows, columns=WORKER_COLUMNS)
