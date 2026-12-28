import json

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import Commune
from app.schemas.common import LatLng
from app.schemas.platform import GapWeights, GridCellItem, GridResponse
from app.services.market_gap import gap_scores
from app.services.spatial_service import TARGET_CONDITION, target_params

CELL_METRES = 250
COMPETITION_METRES = 500
MIN_RESIDENTS = 10
DEGREES_PER_METRE = 1 / 105000
CELLS_SQL = text(
    "WITH cells AS (SELECT id, population::float AS population, geometry, ST_Centroid(geometry) AS centre "
    "FROM grid_cells WHERE commune_code = :commune), "
    f"targets AS MATERIALIZED (SELECT geometry FROM pois WHERE {TARGET_CONDITION} "
    "AND ST_DWithin(geometry, (SELECT geometry FROM communes WHERE commune_code = :commune), :degrees)) "
    "SELECT c.id, c.population, ST_AsGeoJSON(c.geometry, 6) AS polygon, ST_Y(c.centre) AS lat, ST_X(c.centre) AS lng, "
    "(SELECT count(*) FROM pois p WHERE ST_Intersects(p.geometry, c.geometry)) AS poi_total, "
    "(SELECT count(*) FROM targets t WHERE ST_DWithin(t.geometry, c.centre, :degrees) AND ST_DWithin(t.geometry::geography, c.centre::geography, :metres)) AS existing, "
    "(SELECT ST_Distance(near.geometry::geography, c.centre::geography) FROM (SELECT r.geometry FROM roads r "
    "WHERE r.road_class IN ('national', 'provincial', 'inter_commune') ORDER BY r.geometry <-> c.centre LIMIT 1) near) AS road_m, "
    "(SELECT ST_Distance(near.geometry::geography, c.centre::geography) FROM (SELECT p.geometry FROM pois p "
    "WHERE p.category = 'education' ORDER BY p.geometry <-> c.centre LIMIT 1) near) AS school_m "
    "FROM cells c ORDER BY c.id"
)
NOTES = [
    "Cell population is WorldPop scaled to the official commune total. It is a modelled estimate, not a survey.",
    "Score inputs: residents of the cell, distance to the nearest inter-commune or larger road, and points of the chosen group within 500 m.",
    "Cells with fewer than 10 residents are not ranked. A screening score, not a revenue forecast.",
]


class GridNotFound(LookupError):
    pass


def commune_grid(db: Session, commune_code: str, group: str) -> GridResponse:
    parameters = {"commune": commune_code, "metres": COMPETITION_METRES, "degrees": COMPETITION_METRES * DEGREES_PER_METRE}
    rows = db.execute(CELLS_SQL, {**target_params([group]), **parameters}).all()
    if not rows:
        raise GridNotFound(f"No grid for commune {commune_code}")
    weights = GapWeights()
    ranked = [row for row in rows if row.population >= MIN_RESIDENTS]
    scored = gap_scores(
        [row.population for row in ranked],
        [-row.road_m for row in ranked],
        [float(row.existing) for row in ranked],
        (weights.population, weights.accessibility, weights.competition),
    )
    scores = {row.id: parts[0] for row, parts in zip(ranked, scored, strict=True)}
    ranks = {cell: rank for rank, cell in enumerate(sorted(scores, key=lambda cell: (-scores[cell], cell)), 1)}
    commune = db.query(Commune).filter(Commune.commune_code == commune_code).one()
    return GridResponse(
        commune_code=commune_code,
        commune_name=commune.commune_name,
        group=group,
        cell_m=CELL_METRES,
        population=commune.population,
        cells=[
            GridCellItem(
                id=row.id,
                polygon=json.loads(row.polygon),
                centre=LatLng(lat=row.lat, lng=row.lng),
                population=round(row.population),
                poi_total=row.poi_total,
                existing_500m=row.existing,
                road_m=round(row.road_m),
                school_m=round(row.school_m),
                score=scores.get(row.id),
                rank=ranks.get(row.id),
            )
            for row in rows
        ],
        notes=NOTES,
    )
