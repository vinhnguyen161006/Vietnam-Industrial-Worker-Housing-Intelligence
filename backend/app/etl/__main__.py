import argparse
from datetime import datetime, timezone

import geopandas as gpd
import pandas as pd

from app.database.session import SessionLocal
from app.etl import download, worldpop
from app.etl.boundaries import build_boundaries, gis_area_series, write_boundaries
from app.etl.communes import build_communes, load_commune_population, write_communes
from app.etl.import_data import import_all
from app.etl.paths import BOUNDARY_OUTPUT_PATH, COMMUNE_OUTPUT_PATH, COMMUNE_POPULATION_PATH, POPULATION_OUTPUT_PATH
from app.etl.population import build_population, write_population
from app.etl.quality import build_quality_checks
from app.etl.validation import (
    area_warnings,
    check_boundaries,
    check_communes,
    check_national_total,
    check_population,
    check_province_codes,
)


def transform() -> None:
    boundaries = build_boundaries()
    write_boundaries(boundaries)
    population = build_population()
    write_population(population)
    statistical_area = pd.Series(population["area_km2"].values, index=population["province_code"].values)
    for warning in area_warnings(gis_area_series(boundaries), statistical_area):
        print(f"WARNING area: {warning}")
    print(f"transformed {len(boundaries)} boundaries and {len(population)} population rows")
    communes = build_communes()
    write_communes(communes)
    print(f"transformed {len(communes)} communes and wards")


def load_processed() -> tuple[gpd.GeoDataFrame, pd.DataFrame, gpd.GeoDataFrame, pd.DataFrame]:
    boundaries = gpd.read_file(BOUNDARY_OUTPUT_PATH)
    boundaries["province_code"] = boundaries["province_code"].astype(str)
    population = pd.read_csv(POPULATION_OUTPUT_PATH, dtype={"province_code": str})
    communes = gpd.read_file(COMMUNE_OUTPUT_PATH, dtype={"commune_code": str, "province_code": str})
    check_boundaries(boundaries)
    check_province_codes(population["province_code"].tolist())
    check_population(population)
    check_national_total(population)
    check_communes(communes)
    commune_population = load_commune_population(COMMUNE_POPULATION_PATH, set(communes["commune_code"]))
    return boundaries, population, communes, commune_population


def load_into_database() -> None:
    boundaries, population, communes, commune_population = load_processed()
    quality_rows = build_quality_checks(
        pd.DataFrame(communes.drop(columns="geometry")),
        commune_population,
        population,
        datetime.now(timezone.utc),
    )
    with SessionLocal() as session:
        import_all(session, boundaries, population, communes, commune_population, quality_rows)
    print(f"imported {len(boundaries)} provinces, {len(communes)} communes and {len(population)} population rows")
    for row in quality_rows:
        if row["status"] != "pass":
            print(f"QUALITY {row['status']}: {row['check_name']} {row['scope']}: {row['message']}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.etl")
    parser.add_argument("step", choices=["download", "transform", "import", "all", "worldpop"])
    arguments = parser.parse_args()
    if arguments.step == "worldpop":
        worldpop.run()
    elif arguments.step == "download":
        download.run()
    elif arguments.step == "transform":
        transform()
    elif arguments.step == "import":
        load_into_database()
    else:
        download.run()
        transform()
        load_into_database()


if __name__ == "__main__":
    main()
