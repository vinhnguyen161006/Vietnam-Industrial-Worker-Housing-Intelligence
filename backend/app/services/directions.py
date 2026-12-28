import json
from heapq import heappop, heappush
from math import cos, hypot, radians
from typing import NamedTuple

import shapely
from shapely.ops import substring
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.common import LatLng
from app.schemas.platform import RouteRequest, RouteResponse, RouteStep
from app.services.isochrone import METRES_PER_DEGREE, WALK_KMH, Edge, Entry, edge_minutes, halves, is_two_way, snap
from app.taxonomy import ROUTING_MARGIN_DEGREES

START_NODE = -1
END_NODE = -2
MARGIN_DEGREES = 0.03
MARGIN_SHARE = 0.3
LONG_ROUTE_DEGREES = 0.09
NEAR_ACCESS_DEGREES = 0.02
WIDE_ACCESS_DEGREES = 0.15
MIN_STEP_METRES = 60
MAIN_CLASSES = "('national', 'provincial', 'inter_commune')"
EDGES_SQL = (
    "SELECT id, source_node, target_node, length_m, road_class, oneway FROM road_edges "
    "WHERE {mode} AND geometry && ST_MakeEnvelope(:west, :south, :east, :north, 4326)"
)
NEAR_ENDS_SQL = (
    " AND (road_class IN " + MAIN_CLASSES + " OR geometry && ST_Expand(ST_SetSRID(ST_MakePoint(:x1, :y1), 4326), :access) "
    "OR geometry && ST_Expand(ST_SetSRID(ST_MakePoint(:x2, :y2), 4326), :access))"
)
PATH_SQL = text("SELECT id, name, ST_AsBinary(geometry) AS shape FROM road_edges WHERE id = ANY(:ids)")
COVERED_SQL = text(
    "SELECT ST_Expand(ST_Envelope(geometry), :margin) && ST_SetSRID(ST_MakePoint(:lng, :lat), 4326) FROM provinces WHERE province_code = :province"
)
NOTES = [
    "Speeds are assumptions of the team, not measurements. Traffic, lights and waiting are not included.",
    "Outside the province only main roads are loaded, so the way there may be longer than the real one.",
]


class PathStep(NamedTuple):
    name: str | None
    road_class: str
    distance_m: float


class OutsideRoads(ValueError):
    pass


class NoRoute(ValueError):
    pass


def shortest_path(edges: list[Edge], start: int, end: int, mode: str) -> tuple[float, list[tuple[int, bool]]] | None:
    neighbours: dict[int, list[tuple[int, float, int, bool]]] = {}
    for index, edge in enumerate(edges):
        minutes = edge_minutes(edge, mode)
        if minutes is None:
            continue
        neighbours.setdefault(edge.source, []).append((edge.target, minutes, index, True))
        if is_two_way(edge, mode):
            neighbours.setdefault(edge.target, []).append((edge.source, minutes, index, False))
    best = {start: 0.0}
    came_from: dict[int, tuple[int, int, bool]] = {}
    queue = [(0.0, start)]
    while queue:
        elapsed, node = heappop(queue)
        if node == end:
            break
        if elapsed > best[node]:
            continue
        for other, minutes, index, forward in neighbours.get(node, ()):
            arrival = elapsed + minutes
            if arrival < best.get(other, float("inf")):
                best[other] = arrival
                came_from[other] = (node, index, forward)
                heappush(queue, (arrival, other))
    if end not in best:
        return None
    steps = []
    node = end
    while node != start:
        node, index, forward = came_from[node]
        steps.append((index, forward))
    return best[end], steps[::-1]


def merge_steps(pieces: list[tuple[str | None, str, float]]) -> list[PathStep]:
    steps: list[PathStep] = []
    for name, road_class, metres in pieces:
        same = steps and steps[-1].name == name and (name is not None or steps[-1].road_class == road_class)
        if steps and (same or metres < MIN_STEP_METRES):
            steps[-1] = steps[-1]._replace(distance_m=steps[-1].distance_m + metres)
        else:
            steps.append(PathStep(name, road_class, metres))
    return steps


def end_pieces(start: Entry, end: Entry) -> list[tuple[Edge, int, float, float]]:
    pieces = []
    for entry, node in ((start, START_NODE), (end, END_NODE)):
        for part in halves(entry, node):
            span = (0.0, entry.position) if part.target == node else (entry.position, 1.0)
            pieces.append((part, entry.edge_id, *span))
    if start.edge_id == end.edge_id and start.position != end.position:
        forward = start.position < end.position
        low, high = sorted((start.position, end.position))
        nodes = (START_NODE, END_NODE) if forward else (END_NODE, START_NODE)
        pieces.append((start.edge._replace(source=nodes[0], target=nodes[1], length_m=start.edge.length_m * (high - low)), start.edge_id, low, high))
    return pieces


def load_edges(db: Session, request: RouteRequest, access: float | None, everywhere: bool) -> tuple[list[Edge], list[int]]:
    (y1, x1), (y2, x2) = (request.start.lat, request.start.lng), (request.end.lat, request.end.lng)
    margin = 180 if everywhere else max(MARGIN_DEGREES, MARGIN_SHARE * hypot(x2 - x1, y2 - y1))
    parameters = {"west": min(x1, x2) - margin, "east": max(x1, x2) + margin, "south": min(y1, y2) - margin, "north": max(y1, y2) + margin}
    statement = EDGES_SQL.format(mode="walk" if request.mode == "walk" else "motorbike")
    if access is not None:
        statement += NEAR_ENDS_SQL
        parameters |= {"x1": x1, "y1": y1, "x2": x2, "y2": y2, "access": access}
    edges, ids = [], []
    for row in db.execute(text(statement), parameters):
        edges.append(Edge(row[1], row[2], row[3], row[4], row[5], True, True, (0.0, 0.0), (0.0, 0.0)))
        ids.append(row[0])
    return edges, ids


def route(db: Session, request: RouteRequest) -> RouteResponse:
    province = get_settings().focus_province
    places = (request.start, request.end)
    if not all(db.execute(COVERED_SQL, {"lat": place.lat, "lng": place.lng, "province": province, "margin": ROUTING_MARGIN_DEGREES}).scalar() for place in places):
        raise OutsideRoads("Outside the road network of the province and its surroundings")
    start, end = (snap(db, place.lat, place.lng, request.mode) for place in places)
    pieces = end_pieces(start, end)
    distance = hypot(request.end.lng - request.start.lng, request.end.lat - request.start.lat)
    found = None
    first = NEAR_ACCESS_DEGREES if distance > LONG_ROUTE_DEGREES else None
    for access, everywhere in ((first, False), (WIDE_ACCESS_DEGREES, True), (None, True)):
        edges, ids = load_edges(db, request, access, everywhere)
        spans = [(0.0, 1.0)] * len(edges) + [(low, high) for _, _, low, high in pieces]
        ids += [edge_id for _, edge_id, _, _ in pieces]
        edges += [part for part, _, _, _ in pieces]
        found = shortest_path(edges, START_NODE, END_NODE, request.mode)
        if found:
            break
    if found is None:
        raise NoRoute("No route between the two places in the road network")
    minutes, path = found
    details = {row.id: row for row in db.execute(PATH_SQL, {"ids": [ids[index] for index, _ in path]})}
    coordinates = [start.point]
    steps = []
    for index, forward in path:
        detail = details[ids[index]]
        shape = substring(shapely.from_wkb(bytes(detail.shape)), *spans[index], normalized=True)
        points = list(shape.coords)
        coordinates += points if forward else points[::-1]
        steps.append((detail.name, edges[index].road_class, edges[index].length_m))
    coordinates.append(end.point)
    unique = [point for position, point in enumerate(coordinates) if position == 0 or point != coordinates[position - 1]]
    line = shapely.LineString(unique if len(unique) > 1 else [start.point, end.point])
    walked = (start.minutes + end.minutes) * WALK_KMH * 1000 / 60
    straight = hypot((request.end.lng - request.start.lng) * cos(radians(request.start.lat)), request.end.lat - request.start.lat) * METRES_PER_DEGREE
    return RouteResponse(
        mode=request.mode,
        distance_m=round(sum(edges[index].length_m for index, _ in path)),
        straight_m=round(straight),
        access_m=round(walked),
        minutes=round(minutes + start.minutes + end.minutes, 1),
        line=json.loads(shapely.to_geojson(line)),
        steps=[RouteStep(name=step.name, road_class=step.road_class, distance_m=round(step.distance_m)) for step in merge_steps([tuple(step) for step in merge_steps(steps)])],
        start=LatLng(lat=start.point[1], lng=start.point[0]),
        end=LatLng(lat=end.point[1], lng=end.point[0]),
        notes=NOTES,
    )
