import argparse
from datetime import datetime, timezone

import geopandas as gpd
import pandas as pd

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.etl import companies as company_etl, company_lists, download, geocode, grid, housing, osm_layers, osm_parks, road_calibration, road_graph, wemap_pois, worldpop
from app.etl.boundaries import build_boundaries, gis_area_series, write_boundaries
from app.etl.communes import build_communes, load_commune_population, merge_commune_population, write_communes
from app.etl.import_data import import_all, keep_province, log_etl_run, purge_unused_sources
from app.etl.parks import load_parks
from app.etl.paths import (
    BOUNDARY_OUTPUT_PATH,
    COMMUNE_OUTPUT_PATH,
    COMMUNE_POPULATION_OFFICIAL_PATH,
    COMMUNE_POPULATION_PATH,
    PARKS_OSM_PATH,
    PARKS_PATH,
    POPULATION_OUTPUT_PATH,
)
from app.etl.population import build_population, write_population
from app.etl.quality import build_input_checks, build_quality_checks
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
    known_codes = set(communes["commune_code"])
    worldpop = load_commune_population(COMMUNE_POPULATION_PATH, known_codes)
    official = load_commune_population(COMMUNE_POPULATION_OFFICIAL_PATH, known_codes)
    commune_population = merge_commune_population(worldpop, official)
    return boundaries, population, communes, commune_population


def load_into_database() -> None:
    focus = get_settings().focus_province
    boundaries, population, communes, commune_population = load_processed()
    run_at = datetime.now(timezone.utc)
    province_codes = set(boundaries["province_code"])
    parks = load_parks(PARKS_PATH, province_codes)
    osm = load_parks(PARKS_OSM_PATH, province_codes)
    if not osm.empty:
        parks = pd.concat([parks, osm], ignore_index=True)
        duplicated = parks["park_code"][parks["park_code"].duplicated()].tolist()
        if duplicated:
            raise ValueError(f"park_code appears in both park files: {duplicated[:5]}")
    boundaries = keep_province(boundaries, focus)
    population = keep_province(population, focus)
    communes = keep_province(communes, focus)
    commune_population = commune_population[commune_population["commune_code"].isin(set(communes["commune_code"]))]
    parks = keep_province(parks, focus)
    if boundaries.empty:
        raise ValueError(f"province {focus} is missing from the boundary file")
    if parks.empty:
        print(f"WARNING input: no industrial_parks rows for province {focus} in data/raw; table left empty")
    quality_rows = [
        *build_quality_checks(
            pd.DataFrame(communes.drop(columns="geometry")),
            commune_population,
            population,
            run_at,
        ),
        *build_input_checks(parks, run_at),
    ]
    with SessionLocal() as session:
        counts, all_rows = import_all(session, focus, boundaries, population, communes, commune_population, quality_rows, parks)
    with SessionLocal() as session:
        layer_started = datetime.now(timezone.utc)
        loaded = osm_layers.load_roads(session)
        loaded_edges = road_graph.load_road_graph(session)
        log_etl_run(session, "roads", layer_started, loaded, dataset="roads")
        layer_started = datetime.now(timezone.utc)
        loaded_pois = osm_layers.load_pois(session)
        log_etl_run(session, "pois", layer_started, loaded_pois, dataset="pois")
        layer_started = datetime.now(timezone.utc)
        loaded_companies = company_etl.load_companies(session)
        log_etl_run(session, "companies", layer_started, loaded_companies, dataset="companies")
        extension = housing.load_extension(session, focus)
        removed_sources = purge_unused_sources(session)
        session.commit()
    print(f"removed {removed_sources} unused data sources")
    print(f"imported {loaded} roads, {loaded_edges} road graph edges, {loaded_pois} points of interest and {loaded_companies} companies")
    print(f"imported {len(boundaries)} province, {len(communes)} communes and {len(population)} population rows")
    print(f"imported {counts['parks']} parks")
    print("imported " + ", ".join(f"{count} {name}" for name, count in extension.items()))
    for row in all_rows:
        if row["status"] != "pass":
            print(f"QUALITY {row['status']}: {row['check_name']} {row['scope']}: {row['message']}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.etl")
    parser.add_argument(
        "step",
        choices=["download", "transform", "import", "all", "worldpop", "geocode", "osmparks", "osmlayers", "companylists", "roadcal", "housing", "wemappois", "wemapcompare", "roadgraph", "grid"],
    )
    arguments = parser.parse_args()
    if arguments.step == "wemappois":
        wemap_pois.run()
    elif arguments.step == "wemapcompare":
        wemap_pois.run_compare()
    elif arguments.step == "worldpop":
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
    elif arguments.step == "housing":
        housing.run()
    elif arguments.step == "roadgraph":
        road_graph.run()
    elif arguments.step == "grid":
        grid.run()
    elif arguments.step == "roadcal":
        road_calibration.run()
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
