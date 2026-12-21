from fastapi import HTTPException
from sqlalchemy import func

BBox = tuple[float, float, float, float]


def parse_bbox(value: str | None) -> BBox | None:
    if value is None:
        return None
    try:
        min_x, min_y, max_x, max_y = (float(part) for part in value.split(","))
    except ValueError as error:
        raise HTTPException(status_code=422, detail="bbox must be minLng,minLat,maxLng,maxLat") from error
    if not (-180 <= min_x < max_x <= 180 and -90 <= min_y < max_y <= 90):
        raise HTTPException(status_code=422, detail="bbox is out of range or not ordered")
    return min_x, min_y, max_x, max_y


def bbox_condition(geometry_column, bbox: BBox | None):
    if bbox is None:
        return None
    return func.ST_Intersects(geometry_column, func.ST_MakeEnvelope(*bbox, 4326))
