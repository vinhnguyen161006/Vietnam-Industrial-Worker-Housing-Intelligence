from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import Page
from app.schemas.poi import PoiCategory, PoiItem
from app.services import poi_service

router = APIRouter(tags=["pois"])


@router.get("/pois", response_model=Page[PoiItem])
def list_pois(
    category: Annotated[PoiCategory | None, Query()] = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 100,
    db: Session = Depends(get_db),
) -> Page[PoiItem]:
    return poi_service.list_pois(db, category, commune, q, page, page_size)
