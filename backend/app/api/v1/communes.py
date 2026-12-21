from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse, Page
from app.schemas.analytics import CommuneStats
from app.schemas.commune import CommuneDetail, CommuneSummary, QualityCheck
from app.schemas.route import NearestPark
from app.services import commune_service, route_service, stats_service

router = APIRouter(prefix="/communes", tags=["communes"])

ProvinceCodeQuery = Annotated[str | None, Query(pattern=r"^\d{2}$", description="Two-digit province code")]
CommuneCode = Annotated[str, Path(pattern=r"^\d{5}$", description="Five-digit commune or ward code")]


@router.get("", response_model=Page[CommuneSummary], responses={404: {"model": ErrorResponse}})
def list_communes(
    province: ProvinceCodeQuery = None,
    q: Annotated[str | None, Query(max_length=100, description="Name or code fragment")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 50,
    sort: Annotated[Literal["code", "name", "density"], Query(description="Sort order")] = "code",
    db: Session = Depends(get_db),
) -> Page[CommuneSummary]:
    return commune_service.list_communes(db, province, q, page, page_size, sort)


@router.get("/{commune_code}", response_model=CommuneDetail, responses={404: {"model": ErrorResponse}})
def read_commune(commune_code: CommuneCode, db: Session = Depends(get_db)) -> CommuneDetail:
    detail = commune_service.get_commune(db, commune_code)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Commune {commune_code} not found")
    return detail


@router.get("/{commune_code}/nearest-park", response_model=NearestPark, responses={404: {"model": ErrorResponse}})
def read_nearest_park(commune_code: CommuneCode, db: Session = Depends(get_db)) -> NearestPark:
    nearest = route_service.nearest_park(db, commune_code)
    if nearest is None:
        raise HTTPException(status_code=404, detail=f"No industrial park within 120 km of commune {commune_code}")
    return nearest


@router.get("/{commune_code}/statistics", response_model=CommuneStats, responses={404: {"model": ErrorResponse}})
def read_commune_statistics(commune_code: CommuneCode, db: Session = Depends(get_db)) -> CommuneStats:
    stats = stats_service.get_commune_stats(db, commune_code)
    if stats is None:
        raise HTTPException(status_code=404, detail=f"Commune {commune_code} is outside the focus province or not found")
    return stats
