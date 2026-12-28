import json
from heapq import heappop, heappush
from math import cos, radians
from typing import NamedTuple

import numpy as np
import shapely
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.common import LatLng
from app.schemas.platform import IsochroneBand, IsochroneRequest, IsochroneResponse
from app.services.spatial_service import OutsideProvince, resolve_center

MINUTES = (5, 10, 15)
WALK_KMH = 4.5
MOTORBIKE_KMH = {"national": 40.0, "provincial": 35.0, "inter_commune": 30.0, "local": 20.0, "alley": 10.0}
REACH_METRES = 100
SIMPLIFY_METRES = 10
METRES_PER_DEGREE = 111320
COORDINATE_GRID = 1e-6
ORIGIN_NODE = -1

Point = tuple[float, float]


class Edge(NamedTuple):
    source: int
    target: int
    length_m: float
    road_class: str
    oneway: bool
    motorbike: bool
    walk: bool
    start: Point
    end: Point


class Start(NamedTuple):
    node: int
    minutes: float


class Entry(NamedTuple):
    edge_id: int
    edge: Edge
    position: float
    point: Point
    minutes: float


class RoadsNotLoaded(ValueError):
    pass


INSIDE_SQL = text(
    "SELECT ST_Contains(geometry, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)) FROM provinces WHERE province_code = :province"
)
EDGES_SQL = text(
    "SELECT source_node, target_node, length_m, road_class, oneway, motorbike, walk, "
    "ST_X(ST_StartPoint(geometry)), ST_Y(ST_StartPoint(geometry)), ST_X(ST_EndPoint(geometry)), ST_Y(ST_EndPoint(geometry)) "
    "FROM road_edges WHERE geometry && ST_MakeEnvelope(:west, :south, :east, :north, 4326)"
)
SNAP_SQL = (
    "SELECT id, source_node, target_node, length_m, road_class, oneway, ST_LineLocatePoint(geometry, p.point) AS position, "
    "ST_Distance(geometry::geography, p.point::geography) AS metres, "
    "ST_X(ST_StartPoint(geometry)) AS x1, ST_Y(ST_StartPoint(geometry)) AS y1, ST_X(ST_EndPoint(geometry)) AS x2, ST_Y(ST_EndPoint(geometry)) AS y2, "
    "ST_X(ST_ClosestPoint(geometry, p.point)) AS x, ST_Y(ST_ClosestPoint(geometry, p.point)) AS y "
    "FROM (SELECT ST_SetSRID(ST_MakePoint(:lng, :lat), 4326) AS point) p, LATERAL ("
    "SELECT * FROM road_edges WHERE {mode} ORDER BY geometry <-> p.point LIMIT 10) near "
    "ORDER BY metres LIMIT 1"
)
AREA_SQL = text(
    "WITH area AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(:polygon), 4326) AS geom) SELECT "
    "(SELECT COALESCE(json_object_agg(category, total), '{}') FROM (SELECT p.category, count(*) AS total FROM pois p, area WHERE ST_Intersects(p.geometry, area.geom) GROUP BY p.category) x) AS pois, "
    "(SELECT COALESCE(json_object_agg(industry_code, total), '{}') FROM (SELECT c.industry_code, count(*) AS total FROM companies c, area WHERE ST_Intersects(c.geometry, area.geom) GROUP BY c.industry_code) y) AS companies, "
    "(SELECT sum(c.population * ST_Area(ST_Intersection(c.geometry, area.geom)::geography) / NULLIF(ST_Area(c.geometry::geography), 0)) "
    "FROM communes c, area WHERE c.province_code = :province AND ST_Intersects(c.geometry, area.geom)) AS population, "
    "(SELECT ST_Area(geom::geography) / 1000000 FROM area) AS km2"
)
NOTES = [
    "Speeds are assumptions of the team, not measurements. Traffic, lights and waiting are not included.",
    "Roads outside the province are not loaded, so areas near the border are understated.",
    "The area covers places up to 100 m from a road that can be reached in time.",
    "Population is allocated by the share of each commune area inside the zone.",
]


def edge_minutes(edge: Edge, mode: str) -> float | None:
    if mode == "walk":
        return edge.length_m / (WALK_KMH * 1000 / 60) if edge.walk else None
    return edge.length_m / (MOTORBIKE_KMH[edge.road_class] * 1000 / 60) if edge.motorbike else None


def is_two_way(edge: Edge, mode: str) -> bool:
    return mode == "walk" or not edge.oneway


def travel_times(edges: list[Edge], starts: list[Start], limit: float, mode: str) -> dict[int, float]:
    neighbours: dict[int, list[tuple[int, float]]] = {}
    for edge in edges:
        minutes = edge_minutes(edge, mode)
        if minutes is None:
            continue
        neighbours.setdefault(edge.source, []).append((edge.target, minutes))
        if is_two_way(edge, mode):
            neighbours.setdefault(edge.target, []).append((edge.source, minutes))
    best: dict[int, float] = {}
    queue: list[tuple[float, int]] = []
    for start in starts:
        if start.minutes <= limit and start.minutes < best.get(start.node, float("inf")):
            best[start.node] = start.minutes
            heappush(queue, (start.minutes, start.node))
    while queue:
        elapsed, node = heappop(queue)
        if elapsed > best[node]:
            continue
        for other, minutes in neighbours.get(node, ()):
            arrival = elapsed + minutes
            if arrival <= limit and arrival < best.get(other, float("inf")):
                best[other] = arrival
                heappush(queue, (arrival, other))
    return best


def reached_segments(edges: list[Edge], times: dict[int, float], limit: float, mode: str) -> list[tuple[Point, Point]]:
    segments = []
    for edge in edges:
        minutes = edge_minutes(edge, mode)
        if minutes is None:
            continue
        directions = [(edge.source, edge.start, edge.end)]
        if is_two_way(edge, mode):
            directions.append((edge.target, edge.end, edge.start))
        for node, near, far in directions:
            left = limit - times.get(node, float("inf"))
            if left <= 0:
                continue
            share = min(1.0, left / minutes)
            segments.append((near, (near[0] + (far[0] - near[0]) * share, near[1] + (far[1] - near[1]) * share)))
            if share == 1.0:
                break
    return segments


def isochrone_polygon(segments: list[tuple[Point, Point]], origin: Point, inner: shapely.Geometry | None) -> shapely.Geometry:
    scale = np.array([METRES_PER_DEGREE * cos(radians(origin[1])), METRES_PER_DEGREE])
    lines = shapely.linestrings((np.array([*segments, (origin, origin)]) - origin) * scale)
    area = shapely.union_all(shapely.buffer(lines, REACH_METRES, quad_segs=2)).simplify(SIMPLIFY_METRES)
    return area if inner is None else shapely.union(area, inner)


def to_geojson(area: shapely.Geometry, origin: Point) -> dict:
    scale = np.array([METRES_PER_DEGREE * cos(radians(origin[1])), METRES_PER_DEGREE])
    geographic = shapely.transform(area, lambda values: values / scale + origin)
    return json.loads(shapely.to_geojson(shapely.set_precision(geographic, COORDINATE_GRID)))


def snap(db: Session, lat: float, lng: float, mode: str) -> Entry:
    row = db.execute(text(SNAP_SQL.format(mode="walk" if mode == "walk" else "motorbike")), {"lat": lat, "lng": lng}).one_or_none()
    if row is None:
        raise RoadsNotLoaded("The road network is not loaded")
    edge = Edge(row.source_node, row.target_node, row.length_m, row.road_class, row.oneway, True, True, (row.x1, row.y1), (row.x2, row.y2))
    return Entry(row.id, edge, row.position, (row.x, row.y), row.metres / (WALK_KMH * 1000 / 60))


def halves(entry: Entry, node: int) -> list[Edge]:
    edge, share = entry.edge, entry.position
    parts = [
        edge._replace(target=node, length_m=edge.length_m * share, end=entry.point),
        edge._replace(source=node, length_m=edge.length_m * (1 - share), start=entry.point),
    ]
    return [part for part in parts if part.length_m > 0]


def isochrone(db: Session, request: IsochroneRequest) -> IsochroneResponse:
    lat, lng = resolve_center(db, request)
    province = get_settings().focus_province
    if not db.execute(INSIDE_SQL, {"lat": lat, "lng": lng, "province": province}).scalar():
        raise OutsideProvince("The centre must lie inside the focus province")
    entry = snap(db, lat, lng, request.mode)
    fastest = WALK_KMH if request.mode == "walk" else max(MOTORBIKE_KMH.values())
    north = (fastest * 1000 * MINUTES[-1] / 60) / METRES_PER_DEGREE
    east = north / cos(radians(lat))
    rows = db.execute(EDGES_SQL, {"west": lng - east, "east": lng + east, "south": lat - north, "north": lat + north})
    edges = [Edge(*row[:7], (row[7], row[8]), (row[9], row[10])) for row in rows] + halves(entry, ORIGIN_NODE)
    times = travel_times(edges, [Start(ORIGIN_NODE, entry.minutes)], MINUTES[-1], request.mode)
    origin = (lng, lat)
    bands = []
    area = None
    covered: set[tuple[Point, Point]] = set()
    for limit in MINUTES:
        segments = set(reached_segments(edges, times, limit, request.mode))
        area = isochrone_polygon(sorted(segments - covered), origin, area)
        covered |= segments
        polygon = to_geojson(area, origin)
        stats = db.execute(AREA_SQL, {"polygon": json.dumps(polygon), "province": province}).one()
        bands.append(
            IsochroneBand(
                minutes=limit,
                polygon=polygon,
                area_km2=round(stats.km2, 2),
                estimated_population=round(stats.population) if stats.population is not None else None,
                poi_total=sum(stats.pois.values()),
                poi_groups=stats.pois,
                company_total=sum(stats.companies.values()),
                company_industries=stats.companies,
            )
        )
    return IsochroneResponse(
        center=LatLng(lat=lat, lng=lng),
        mode=request.mode,
        speeds_kmh={"walk": WALK_KMH} if request.mode == "walk" else MOTORBIKE_KMH,
        bands=bands,
        notes=NOTES,
    )
