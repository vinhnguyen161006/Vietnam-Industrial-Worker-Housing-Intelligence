import argparse
from datetime import date, datetime, timezone

import geopandas as gpd
import pandas as pd

from app.database.session import SessionLocal
from app.etl import companies as company_etl, company_lists, download, geocode, mock_data, osm_layers, osm_parks, road_calibration, worldpop
from app.etl.boundaries import build_boundaries, gis_area_series, write_boundaries
from app.etl.communes import build_communes, load_commune_population, write_communes
from app.etl.import_data import import_all
from app.etl.parks import load_housing, load_parks, load_rental_prices, load_worker_totals
from app.etl.paths import (
    BOUNDARY_OUTPUT_PATH,
    COMMUNE_OUTPUT_PATH,
    COMMUNE_POPULATION_PATH,
    HOUSING_PATH,
    MOCK_DIR,
    PARKS_OSM_PATH,
    PARKS_PATH,
    POPULATION_OUTPUT_PATH,
    RENT_PATH,
    ROAD_CALIBRATION_PATH,
    WORKERS_PATH,
)
from app.etl.population import build_population, write_population
from app.etl.quality import build_input_checks, build_quality_checks
from app.etl.road_calibration import load_road_calibration
from app.etl.worker_estimates import estimate_rent_prices, estimate_worker_totals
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


def load_into_database(mock: bool = False) -> None:
    boundaries, population, communes, commune_population = load_processed()
    run_at = datetime.now(timezone.utc)
    province_codes = set(boundaries["province_code"])
    parks_path, housing_path, rent_path, workers_path = (
        (MOCK_DIR / PARKS_PATH.name, MOCK_DIR / HOUSING_PATH.name, MOCK_DIR / RENT_PATH.name, MOCK_DIR / WORKERS_PATH.name)
        if mock
        else (PARKS_PATH, HOUSING_PATH, RENT_PATH, WORKERS_PATH)
    )
    parks = load_parks(parks_path, province_codes)
    housing = load_housing(housing_path, province_codes)
    rent = load_rental_prices(rent_path, province_codes)
    workers = load_worker_totals(workers_path, province_codes)
    roads = load_road_calibration(ROAD_CALIBRATION_PATH, province_codes) if not mock else pd.DataFrame()
    if not mock and roads.empty:
        print("WARNING input: road_calibration.csv missing or empty in data/processed; existing road calibration rows kept")
    if not mock:
        osm = load_parks(PARKS_OSM_PATH, province_codes)
        if not osm.empty:
            parks = pd.concat([parks, osm], ignore_index=True)
            duplicated = parks["park_code"][parks["park_code"].duplicated()].tolist()
            if duplicated:
                raise ValueError(f"park_code appears in both park files: {duplicated[:5]}")
        located = parks[parks["latitude"].notna() & parks["longitude"].notna()] if not parks.empty else parks
        estimates = estimate_worker_totals(located, workers, date.today())
        if not estimates.empty:
            workers = pd.concat([workers, estimates], ignore_index=True)
        rent_estimates = estimate_rent_prices(rent, province_codes, date.today())
        if not rent_estimates.empty:
            rent = pd.concat([rent, rent_estimates], ignore_index=True)
    for name, table in (("industrial_parks", parks), ("housing_projects", housing), ("rental_prices", rent), ("province_workers", workers)):
        if table.empty:
            print(f"WARNING input: {name}.csv missing or empty in data/raw; table left empty")
    quality_rows = [
        *build_quality_checks(
            pd.DataFrame(communes.drop(columns="geometry")),
            commune_population,
            population,
            run_at,
        ),
        *build_input_checks(parks, housing, run_at),
    ]
    with SessionLocal() as session:
        counts, all_rows = import_all(
            session, boundaries, population, communes, commune_population, quality_rows, parks, housing, rent, workers, mock, roads
        )
    if not mock:
        with SessionLocal() as session:
            loaded = osm_layers.load_roads(session)
            loaded_pois = osm_layers.load_pois(session)
            loaded_companies = company_etl.load_companies(session)
            session.commit()
        print(f"imported {loaded} roads, {loaded_pois} points of interest and {loaded_companies} companies")
    print(f"imported {len(boundaries)} provinces, {len(communes)} communes and {len(population)} population rows")
    print(f"imported {counts['parks']} parks, {counts['housing']} housing projects, {counts['rent']} rent rows, {counts['workers']} worker totals")
    for row in all_rows:
        if row["status"] != "pass":
            print(f"QUALITY {row['status']}: {row['check_name']} {row['scope']}: {row['message']}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.etl")
    parser.add_argument("step", choices=["download", "transform", "import", "all", "worldpop", "mock", "geocode", "osmparks", "roadcal", "osmlayers", "companylists"])
    parser.add_argument("--mock", action="store_true", help="import MOCK DATA from data/mock instead of data/raw")
    arguments = parser.parse_args()
    if arguments.step == "worldpop":
        worldpop.run()
    elif arguments.step == "geocode":
        geocode.run()
        with SessionLocal() as session:
            filled, skipped = company_etl.geocode_manual(session)
        print(f"geocoded {filled} companies")
        for message in skipped:
            print(f"WARNING geocode: {message}")
    elif arguments.step == "osmparks":
        osm_parks.run()
    elif arguments.step == "companylists":
        company_lists.run()
    elif arguments.step == "osmlayers":
        osm_layers.run()
    elif arguments.step == "roadcal":
        road_calibration.run()
    elif arguments.step == "mock":
        print(mock_data.build())
    elif arguments.step == "download":
        download.run()
    elif arguments.step == "transform":
        transform()
    elif arguments.step == "import":
        load_into_database(arguments.mock)
    else:
        download.run()
        transform()
        load_into_database(arguments.mock)


if __name__ == "__main__":
    main()
