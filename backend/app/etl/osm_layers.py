import re
from datetime import date
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyogrio
from geoalchemy2.shape import from_shape
from shapely.geometry.base import BaseGeometry
from sqlalchemy import insert, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.etl.industry import classify_osm_company
from app.etl.osm_parks import fold, is_park_name
from app.taxonomy import POI_GROUP_CODES, ROUTING_MARGIN_DEGREES
from app.models import Poi, Road
from app.etl.paths import BOUNDARY_OUTPUT_PATH, OSM_LAYERS_PATH, OSM_PBF_PATH

INSERT_CHUNK = 5000
NETWORK_LAYER = "road_network"
ROADS_SOURCE = {
    "source_name": "OpenStreetMap Vietnam extract (Geofabrik), street network",
    "publisher": "OpenStreetMap contributors via Geofabrik",
    "source_url": "https://download.geofabrik.de/asia/vietnam-latest.osm.pbf",
    "data_description": "Lines tagged highway, clipped to the focus province and grouped into national, provincial, inter-commune, local and alley classes",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "ODbL 1.0",
    "file_format": "OSM PBF (filtered to GeoPackage)",
    "data_status": "derived",
    "notes": "Community-mapped; coverage of alleys varies by commune. Lengths are geodesic metres of the clipped geometry",
}
POI_CATEGORIES = POI_GROUP_CODES
COMPANY_OFFICES = {"company", "it", "logistics", "industrial"}
POI_RULES = (
    ("education", "amenity", {"school", "kindergarten", "college", "university"}),
    ("healthcare", "amenity", {"hospital", "clinic", "doctors", "pharmacy", "dentist"}),
    ("financial", "amenity", {"bank", "atm"}),
    ("food", "amenity", {"restaurant", "cafe", "fast_food"}),
    ("commercial", "shop", None),
    ("commercial", "amenity", {"marketplace"}),
    ("accommodation", "tourism", {"hotel", "guest_house", "motel"}),
    ("public_services", "amenity", {"townhall", "police", "post_office", "fire_station"}),
    ("religion", "amenity", {"place_of_worship"}),
    ("transportation", "amenity", {"bus_station", "fuel"}),
    ("transportation", "highway", {"bus_stop"}),
    ("transportation", "railway", {"station"}),
    ("transportation", "aeroway", {"aerodrome"}),
    ("public_services", "leisure", {"park", "sports_centre", "stadium"}),
    ("public_services", "tourism", {"attraction"}),
)
POI_POLYGON_FILTER = "amenity IS NOT NULL OR shop IS NOT NULL OR tourism IS NOT NULL OR leisure IS NOT NULL OR aeroway IS NOT NULL OR landuse = 'industrial' OR other_tags LIKE '%\"railway\"=>\"station\"%'"
TAG_PATTERN = re.compile(r'"((?:[^"\\]|\\.)*)"=>"((?:[^"\\]|\\.)*)"')
HIGHWAY_CLASSES = {
    "motorway": "national",
    "trunk": "national",
    "primary": "provincial",
    "secondary": "provincial",
    "tertiary": "inter_commune",
    "unclassified": "inter_commune",
    "residential": "local",
    "living_street": "local",
    "service": "alley",
    "track": "alley",
    "path": "alley",
    "footway": "alley",
    "pedestrian": "alley",
}
CONNECTING_ROADS = ("motorway", "trunk", "primary", "secondary", "tertiary")
MOTORWAY = {"motorway"}
WALK_ONLY = {"footway", "pedestrian"}
REF_CLASSES = (("QL", "national"), ("CT", "national"), ("AH", "national"), ("ĐT", "provincial"), ("DT", "provincial"), ("TL", "provincial"))


def parse_other_tags(value: object) -> dict[str, str]:
    if not isinstance(value, str) or not value:
        return {}
    return {key: tag for key, tag in TAG_PATTERN.findall(value)}


def road_class(highway: str, ref: str | None = None) -> str | None:
    base = HIGHWAY_CLASSES.get(highway.removesuffix("_link"))
    if base is None:
        return None
    if isinstance(ref, str) and ref and base != "alley":
        first = ref.split(";")[0].strip().upper().replace(" ", "")
        for prefix, level in REF_CLASSES:
            if first.startswith(prefix):
                return level
    return base


def travel_rules(highway: str, tags: dict[str, str]) -> tuple[int, bool, bool]:
    base = highway.removesuffix("_link")
    oneway = tags.get("oneway")
    if oneway in ("-1", "reverse"):
        direction = -1
    elif oneway in ("yes", "true", "1") or (oneway is None and (base == "motorway" or tags.get("junction") == "roundabout")):
        direction = 1
    else:
        direction = 0
    closed = tags.get("access") == "no"
    motorbike = not closed and base not in WALK_ONLY | MOTORWAY and tags.get("motorcycle", tags.get("motor_vehicle")) != "no"
    walk = not closed and base not in MOTORWAY and tags.get("foot") != "no"
    return direction, motorbike, walk


def poi_category(tags: dict[str, str]) -> tuple[str, str] | None:
    for category, key, values in POI_RULES:
        value = tags.get(key)
        if value and (values is None or value in values):
            return category, value
    return None


def is_cluster_name(name: object) -> bool:
    return isinstance(name, str) and fold(name).startswith("cum cong nghiep")


def poi_classification(tags: dict[str, str], name: object) -> tuple[str, str] | None:
    if tags.get("landuse") == "industrial":
        return ("industrial", "industrial_cluster") if is_cluster_name(name) else None
    return poi_category(tags)


def company_kind(tags: dict[str, str], name: object) -> str | None:
    if not isinstance(name, str) or not name.strip():
        return None
    if is_park_name(name) or fold(name).startswith("cum cong nghiep"):
        return None
    if tags.get("office") in COMPANY_OFFICES:
        return "office"
    if tags.get("man_made") == "works":
        return "works"
    if tags.get("craft"):
        return "craft"
    if tags.get("building") == "industrial":
        return "industrial_building"
    if tags.get("landuse") == "industrial":
        return "industrial_land"
    return None


def province_polygon(code: str) -> BaseGeometry:
    provinces = gpd.read_file(BOUNDARY_OUTPUT_PATH)
    provinces["province_code"] = provinces["province_code"].astype(str)
    selected = provinces[provinces["province_code"] == code]
    if selected.empty:
        raise ValueError(f"province {code} not found in {BOUNDARY_OUTPUT_PATH}")
    return selected.geometry.union_all()


def clip_lines(frame: gpd.GeoDataFrame, area: BaseGeometry) -> gpd.GeoDataFrame:
    clipped = frame.copy()
    clipped["geometry"] = clipped.geometry.intersection(area)
    clipped = clipped[~(clipped.geometry.isna() | clipped.geometry.is_empty)]
    clipped = clipped.explode(index_parts=False)
    clipped = clipped[clipped.geometry.geom_type == "LineString"]
    return clipped.reset_index(drop=True)


def read_roads(pbf: Path, where: str, **region) -> gpd.GeoDataFrame:
    lines = pyogrio.read_dataframe(pbf, layer="lines", where=where, columns=["osm_id", "name", "highway", "other_tags"], **region)
    lines["ref"] = lines["other_tags"].map(lambda value: parse_other_tags(value).get("ref")).astype(object)
    lines["road_class"] = [road_class(highway, ref) for highway, ref in zip(lines["highway"], lines["ref"])]
    rules = [travel_rules(highway, parse_other_tags(tags)) for highway, tags in zip(lines["highway"], lines["other_tags"])]
    lines[["oneway", "motorbike", "walk"]] = pd.DataFrame(rules, index=lines.index)
    return lines[lines["road_class"].notna()].drop(columns="other_tags")


def extract_road_network(pbf: Path, area: BaseGeometry) -> gpd.GeoDataFrame:
    inside = read_roads(pbf, "highway IS NOT NULL", mask=area)
    west, south, east, north = area.bounds
    region = (west - ROUTING_MARGIN_DEGREES, south - ROUTING_MARGIN_DEGREES, east + ROUTING_MARGIN_DEGREES, north + ROUTING_MARGIN_DEGREES)
    kinds = ", ".join(f"'{kind}{suffix}'" for kind in CONNECTING_ROADS for suffix in ("", "_link"))
    around = read_roads(pbf, f"highway IN ({kinds})", bbox=region)
    return pd.concat([inside, around[~around["osm_id"].isin(inside["osm_id"])]], ignore_index=True)


def merged_tags(row, columns: list[str]) -> dict[str, str]:
    tags = {column: getattr(row, column) for column in columns if isinstance(getattr(row, column), str)}
    return {**parse_other_tags(row.other_tags), **tags}


def extract_pois(pbf: Path, area: BaseGeometry) -> gpd.GeoDataFrame:
    tag_columns = ["amenity", "shop", "tourism", "leisure", "highway", "aeroway", "landuse"]
    points = pyogrio.read_dataframe(
        pbf,
        layer="points",
        where="other_tags LIKE '%amenity%' OR other_tags LIKE '%shop%' OR other_tags LIKE '%tourism%' OR other_tags LIKE '%leisure%' OR other_tags LIKE '%\"railway\"=>\"station\"%' OR other_tags LIKE '%\"aeroway\"=>\"aerodrome\"%' OR highway = 'bus_stop'",
        mask=area,
        columns=["osm_id", "name", "highway", "other_tags"],
    )
    polygons = pyogrio.read_dataframe(
        pbf,
        layer="multipolygons",
        where=POI_POLYGON_FILTER,
        mask=area,
        columns=["osm_id", "osm_way_id", "name", "amenity", "shop", "tourism", "leisure", "aeroway", "landuse", "other_tags"],
    )
    polygons["geometry"] = polygons.geometry.representative_point()
    rows = []
    for frame, kind in ((points, "node"), (polygons, "polygon")):
        columns = [column for column in tag_columns if column in frame.columns]
        for row in frame.itertuples():
            found = poi_classification(merged_tags(row, columns), row.name)
            if found is None or not area.covers(row.geometry):
                continue
            if kind == "node":
                osm_type, osm_id = "node", row.osm_id
            elif row.osm_way_id is not None and not pd.isna(row.osm_way_id):
                osm_type, osm_id = "way", row.osm_way_id
            else:
                osm_type, osm_id = "relation", row.osm_id
            rows.append({"osm_type": osm_type, "osm_id": int(osm_id), "name": row.name, "category": found[0], "subtype": found[1], "geometry": row.geometry})
    frame = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    return frame.drop_duplicates(["osm_type", "osm_id"]).reset_index(drop=True)


def extract_osm_companies(pbf: Path, area: BaseGeometry) -> gpd.GeoDataFrame:
    points = pyogrio.read_dataframe(
        pbf,
        layer="points",
        where="man_made = 'works' OR other_tags LIKE '%\"office\"%' OR other_tags LIKE '%\"craft\"%'",
        mask=area,
        columns=["osm_id", "name", "man_made", "other_tags"],
    )
    polygons = pyogrio.read_dataframe(
        pbf,
        layer="multipolygons",
        where="name IS NOT NULL AND (office IS NOT NULL OR craft IS NOT NULL OR man_made = 'works' OR building = 'industrial' OR landuse = 'industrial')",
        mask=area,
        columns=["osm_id", "osm_way_id", "name", "office", "craft", "man_made", "building", "landuse", "other_tags"],
    )
    polygons["geometry"] = polygons.geometry.representative_point()
    rows = []
    for frame, kind in ((points, "node"), (polygons, "polygon")):
        columns = [column for column in ("office", "craft", "man_made", "building", "landuse") if column in frame.columns]
        for row in frame.itertuples():
            subtype = company_kind(merged_tags(row, columns), row.name)
            if subtype is None or not area.covers(row.geometry):
                continue
            if kind == "node":
                osm_type, osm_id = "node", row.osm_id
            elif row.osm_way_id is not None and not pd.isna(row.osm_way_id):
                osm_type, osm_id = "way", row.osm_way_id
            else:
                osm_type, osm_id = "relation", row.osm_id
            rows.append(
                {
                    "name": row.name,
                    "industry": None,
                    "industry_code": classify_osm_company(merged_tags(row, columns), row.name),
                    "origin": "osm",
                    "osm_type": osm_type,
                    "osm_id": int(osm_id),
                    "subtype": subtype,
                    "location_precision": "exact",
                    "geometry": row.geometry,
                }
            )
    frame = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    return frame.drop_duplicates(["osm_type", "osm_id"]).reset_index(drop=True)


def run() -> None:
    area = province_polygon(get_settings().focus_province)
    network = extract_road_network(OSM_PBF_PATH, area)
    roads = clip_lines(network[network.geometry.intersects(area)], area)
    OSM_LAYERS_PATH.parent.mkdir(parents=True, exist_ok=True)
    if OSM_LAYERS_PATH.exists():
        OSM_LAYERS_PATH.unlink()
    pyogrio.write_dataframe(roads, OSM_LAYERS_PATH, layer="roads", driver="GPKG")
    print(f"wrote {len(roads)} roads to {OSM_LAYERS_PATH}: {roads['road_class'].value_counts().to_dict()}")
    pyogrio.write_dataframe(network, OSM_LAYERS_PATH, layer=NETWORK_LAYER, driver="GPKG", append=True)
    print(f"wrote {len(network)} roads of the routing network, main roads outside the province included")
    pois = extract_pois(OSM_PBF_PATH, area)
    pyogrio.write_dataframe(pois, OSM_LAYERS_PATH, layer="pois", driver="GPKG", append=True)
    print(f"wrote {len(pois)} points of interest: {pois['category'].value_counts().to_dict()}")
    companies = extract_osm_companies(OSM_PBF_PATH, area)
    pyogrio.write_dataframe(companies, OSM_LAYERS_PATH, layer="companies", driver="GPKG", append=True)
    print(f"wrote {len(companies)} OpenStreetMap companies: {companies['subtype'].value_counts().to_dict()}")


POIS_SOURCE = {
    "source_name": "OpenStreetMap Vietnam extract (Geofabrik), points of interest",
    "publisher": "OpenStreetMap contributors via Geofabrik",
    "source_url": "https://download.geofabrik.de/asia/vietnam-latest.osm.pbf",
    "data_description": "Nodes and polygons tagged amenity, shop, tourism, leisure, railway station, aerodrome or highway=bus_stop inside the focus province, plus industrial cluster polygons, grouped into ten categories",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "ODbL 1.0",
    "file_format": "OSM PBF (filtered to GeoPackage)",
    "data_status": "derived",
    "notes": "Community-mapped; coverage and completeness vary by commune. Polygons are reduced to a representative point",
}


NEAREST_COMMUNE_METRES = 100
DEGREES_PER_METRE = 1 / 85000


def assign_nearest_commune(session: Session, table: str, point_sql: str) -> int:
    statement = text(
        f"UPDATE {table} t SET commune_code = (SELECT c.commune_code FROM communes c "
        f"WHERE c.province_code = :province AND ST_DWithin(c.geometry, {point_sql}, :degrees) "
        f"AND ST_DWithin(c.geometry::geography, ({point_sql})::geography, :metres) "
        f"ORDER BY ST_Distance(c.geometry, {point_sql}) LIMIT 1) WHERE t.commune_code IS NULL"
    )
    parameters = {"province": get_settings().focus_province, "degrees": NEAREST_COMMUNE_METRES * DEGREES_PER_METRE, "metres": NEAREST_COMMUNE_METRES}
    return session.execute(statement, parameters).rowcount


def load_roads(session: Session, path: Path = OSM_LAYERS_PATH) -> int:
    from app.etl.import_data import upsert_source

    if not path.exists():
        print(f"WARNING input: {path.name} missing; run python -m app.etl osmlayers. Existing roads kept")
        return 0
    roads = pyogrio.read_dataframe(path, layer="roads")
    source_id = upsert_source(session, {**ROADS_SOURCE, "collection_date": date.fromtimestamp(OSM_PBF_PATH.stat().st_mtime)})
    session.execute(text("DELETE FROM roads"))
    rows = [
        {
            "osm_id": int(row.osm_id),
            "name": row.name if isinstance(row.name, str) else None,
            "highway": row.highway,
            "road_class": row.road_class,
            "ref": row.ref if isinstance(row.ref, str) else None,
            "geometry": from_shape(row.geometry, srid=4326),
            "source_id": source_id,
        }
        for row in roads.itertuples()
    ]
    for start in range(0, len(rows), INSERT_CHUNK):
        session.execute(insert(Road), rows[start : start + INSERT_CHUNK])
    session.execute(text("UPDATE roads SET length_m = ST_Length(geometry::geography)"))
    session.execute(
        text(
            "UPDATE roads r SET commune_code = c.commune_code FROM communes c "
            "WHERE c.province_code = :province AND ST_Contains(c.geometry, ST_LineInterpolatePoint(r.geometry, 0.5))"
        ),
        {"province": get_settings().focus_province},
    )
    assign_nearest_commune(session, "roads", "ST_LineInterpolatePoint(t.geometry, 0.5)")
    outside = session.execute(text("DELETE FROM roads WHERE commune_code IS NULL")).rowcount
    return len(rows) - outside


PARK_POI_SOURCE_SQL = text(
    "INSERT INTO pois (park_code, name, category, subtype, geometry, source_id) "
    "SELECT p.park_code, p.name, 'industrial', 'industrial_park', p.location, p.source_id "
    "FROM industrial_parks p WHERE p.province_code = :province "
    "AND NOT EXISTS (SELECT 1 FROM pois x WHERE x.park_code = p.park_code)"
)
PRESERVED_POIS_SQL = text("DELETE FROM pois WHERE edited_at IS NULL AND (osm_id IS NOT NULL OR park_code IS NOT NULL OR subtype = 'industrial_park')")


def load_pois(session: Session, path: Path = OSM_LAYERS_PATH) -> int:
    from app.etl.import_data import upsert_source

    if not path.exists() or "pois" not in {name for name, _ in pyogrio.list_layers(path)}:
        print(f"WARNING input: pois layer missing in {path.name}; run python -m app.etl osmlayers. Existing points of interest kept")
        return 0
    pois = pyogrio.read_dataframe(path, layer="pois")
    source_id = upsert_source(session, {**POIS_SOURCE, "collection_date": date.fromtimestamp(OSM_PBF_PATH.stat().st_mtime)})
    session.execute(PRESERVED_POIS_SQL)
    kept = {(row.osm_type, row.osm_id) for row in session.execute(text("SELECT osm_type, osm_id FROM pois WHERE osm_id IS NOT NULL"))}
    rows = [
        {
            "osm_type": row.osm_type,
            "osm_id": int(row.osm_id),
            "name": row.name if isinstance(row.name, str) else None,
            "category": row.category,
            "subtype": row.subtype,
            "geometry": from_shape(row.geometry, srid=4326),
            "source_id": source_id,
        }
        for row in pois.itertuples()
        if (row.osm_type, int(row.osm_id)) not in kept
    ]
    for start in range(0, len(rows), INSERT_CHUNK):
        session.execute(insert(Poi), rows[start : start + INSERT_CHUNK])
    session.execute(PARK_POI_SOURCE_SQL, {"province": get_settings().focus_province})
    session.execute(
        text(
            "UPDATE pois p SET commune_code = c.commune_code FROM communes c "
            "WHERE c.province_code = :province AND ST_Contains(c.geometry, p.geometry)"
        ),
        {"province": get_settings().focus_province},
    )
    assign_nearest_commune(session, "pois", "t.geometry")
    return session.execute(text("SELECT count(*) FROM pois")).scalar_one()
