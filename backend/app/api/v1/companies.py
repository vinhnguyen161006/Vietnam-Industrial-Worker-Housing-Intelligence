from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.analytics import IndustryCode, LocationType
from app.schemas.common import ErrorResponse, Page
from app.schemas.company import CompanyItem
from app.services import company_service
from app.services.spatial import parse_bbox

router = APIRouter(tags=["companies"])

NOT_FOUND = {404: {"model": ErrorResponse}}


@router.get("/companies", response_model=Page[CompanyItem])
def list_companies(
    park: Annotated[str | None, Query(pattern=r"^[0-9A-Za-z-]{1,32}$")] = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    industry: IndustryCode | None = None,
    location_type: LocationType | None = None,
    source: Annotated[int | None, Query(ge=1)] = None,
    bbox: Annotated[str | None, Query(description="minLng,minLat,maxLng,maxLat")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 100,
    db: Session = Depends(get_db),
) -> Page[CompanyItem]:
    return company_service.list_companies(db, park, commune, q, page, page_size, parse_bbox(bbox), industry, location_type, source)


@router.get("/companies/{company_id}", response_model=CompanyItem, responses=NOT_FOUND)
def read_company(company_id: int, db: Session = Depends(get_db)) -> CompanyItem:
    item = company_service.get_company(db, company_id)
    if item is None:
        raise HTTPException(status_code=404, detail=f"Company {company_id} not found")
    return item
