from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse, Page
from app.schemas.poi import PoiCategory, PoiItem
from app.services import poi_service
from app.services.spatial import parse_bbox

router = APIRouter(tags=["pois"])

NOT_FOUND = {404: {"model": ErrorResponse}}


@router.get("/pois", response_model=Page[PoiItem])
def list_pois(
    category: Annotated[PoiCategory | None, Query()] = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    bbox: Annotated[str | None, Query(description="minLng,minLat,maxLng,maxLat")] = None,
    source: Annotated[int | None, Query(ge=1)] = None,
    park: Annotated[str | None, Query(pattern=r"^[0-9A-Za-z-]{1,32}$")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 100,
    db: Session = Depends(get_db),
) -> Page[PoiItem]:
    return poi_service.list_pois(db, category, commune, q, page, page_size, parse_bbox(bbox), source, park)


@router.get("/pois/{poi_id}", response_model=PoiItem, responses=NOT_FOUND)
def read_poi(poi_id: int, db: Session = Depends(get_db)) -> PoiItem:
    item = poi_service.get_poi(db, poi_id)
    if item is None:
        raise HTTPException(status_code=404, detail=f"POI {poi_id} not found")
    return item
