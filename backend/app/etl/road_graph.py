from datetime import date
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio
import shapely
from geoalchemy2.shape import from_shape
from sqlalchemy import delete, insert
from sqlalchemy.orm import Session

from app.database.session import SessionLocal
from app.etl.osm_layers import INSERT_CHUNK, NETWORK_LAYER, ROADS_SOURCE
from app.etl.paths import OSM_LAYERS_PATH, OSM_PBF_PATH
from app.models import RoadEdge

EARTH_RADIUS_M = 6371008.8
COORDINATE_DIGITS = 7
SIMPLIFY_DEGREES = 1e-5


def reach(neighbours: dict[int, list[int]], hub: int) -> set[int]:
    seen = {hub}
    queue = [hub]
    while queue:
        for node in neighbours.get(queue.pop(), ()):
            if node not in seen:
                seen.add(node)
                queue.append(node)
    return seen


def connected_nodes(source: np.ndarray, target: np.ndarray, two_way: np.ndarray) -> set[int]:
    ahead: dict[int, list[int]] = {}
    behind: dict[int, list[int]] = {}
    for left, right, both in zip(source.tolist(), target.tolist(), two_way.tolist(), strict=True):
        ahead.setdefault(left, []).append(right)
        behind.setdefault(right, []).append(left)
        if both:
            ahead.setdefault(right, []).append(left)
            behind.setdefault(left, []).append(right)
    remaining = set(ahead) | set(behind)
    best: set[int] = set()
    while len(remaining) > len(best):
        hub = next(iter(remaining))
        found = reach(ahead, hub) & reach(behind, hub)
        best = max(best, found, key=len)
        remaining -= found
    return best


def keep_connected(edges: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    kept = edges.copy()
    for mode, two_way in (("walk", np.ones(len(edges), dtype=bool)), ("motorbike", ~edges["oneway"].to_numpy())):
        usable = edges[mode].to_numpy()
        nodes = connected_nodes(edges["source_node"].to_numpy()[usable], edges["target_node"].to_numpy()[usable], two_way[usable])
        kept[mode] = usable & edges["source_node"].isin(nodes).to_numpy() & edges["target_node"].isin(nodes).to_numpy()
    return kept[kept["walk"] | kept["motorbike"]].reset_index(drop=True)


def build_edges(roads: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    coordinates, line = shapely.get_coordinates(roads.geometry.values, return_index=True)
    points, vertex = np.unique(np.round(coordinates, COORDINATE_DIGITS), axis=0, return_inverse=True)
    vertex = vertex.ravel()
    starts = np.r_[True, line[1:] != line[:-1]]
    ends = np.r_[line[1:] != line[:-1], True]
    junction = np.bincount(vertex, minlength=len(points)) > 1
    junction[vertex[starts | ends]] = True

    radians = np.radians(coordinates)
    step = np.zeros(len(coordinates))
    moving = np.flatnonzero(~starts)
    delta = radians[moving] - radians[moving - 1]
    middle = (radians[moving, 1] + radians[moving - 1, 1]) / 2
    step[moving] = EARTH_RADIUS_M * np.hypot(delta[:, 0] * np.cos(middle), delta[:, 1])
    travelled = np.cumsum(step)

    cuts = np.flatnonzero(junction[vertex])
    same_line = line[cuts[1:]] == line[cuts[:-1]]
    first, second = cuts[:-1][same_line], cuts[1:][same_line]
    usable = (travelled[second] > travelled[first]) & (vertex[first] != vertex[second])
    first, second = first[usable], second[usable]
    source, target, length, road = vertex[first], vertex[second], travelled[second] - travelled[first], line[first]

    direction = roads["oneway"].to_numpy()[road]
    reverse = direction == -1
    source, target = np.where(reverse, target, source), np.where(reverse, source, target)
    sizes = second - first + 1
    edge = np.repeat(np.arange(len(first)), sizes)
    position = np.arange(sizes.sum()) - np.repeat(np.cumsum(sizes) - sizes, sizes)
    taken = np.where(reverse[edge], second[edge] - position, first[edge] + position)
    shapes = shapely.simplify(shapely.linestrings(np.round(coordinates[taken], COORDINATE_DIGITS), indices=edge), SIMPLIFY_DEGREES)
    names = np.array([next((text for text in pair if isinstance(text, str) and text), None) for pair in zip(roads["name"], roads["ref"], strict=True)], dtype=object)
    frame = pd.DataFrame(
        {
            "source_node": source,
            "target_node": target,
            "length_m": length,
            "road_class": roads["road_class"].to_numpy()[road],
            "oneway": direction != 0,
            "motorbike": roads["motorbike"].to_numpy()[road].astype(bool),
            "walk": roads["walk"].to_numpy()[road].astype(bool),
            "name": names[road],
        }
    )
    return gpd.GeoDataFrame(frame, geometry=shapes, crs="EPSG:4326")


def load_road_graph(session: Session, path: Path = OSM_LAYERS_PATH) -> int:
    from app.etl.import_data import upsert_source

    if not path.exists() or NETWORK_LAYER not in pyogrio.list_layers(path)[:, 0]:
        print(f"WARNING input: {path.name} missing or without the road network; run python -m app.etl osmlayers. Existing road graph kept")
        return 0
    edges = keep_connected(build_edges(pyogrio.read_dataframe(path, layer=NETWORK_LAYER)))
    source_id = upsert_source(session, {**ROADS_SOURCE, "collection_date": date.fromtimestamp(OSM_PBF_PATH.stat().st_mtime)})
    session.execute(delete(RoadEdge))
    rows = [
        {**record, "name": record["name"] if isinstance(record["name"], str) else None, "geometry": from_shape(geometry, srid=4326), "source_id": source_id}
        for record, geometry in zip(edges.drop(columns="geometry").to_dict("records"), edges.geometry, strict=True)
    ]
    for start in range(0, len(rows), INSERT_CHUNK):
        session.execute(insert(RoadEdge), rows[start : start + INSERT_CHUNK])
    return len(rows)


def run() -> None:
    with SessionLocal() as session:
        loaded = load_road_graph(session)
        session.commit()
    print(f"loaded {loaded} road graph edges")
