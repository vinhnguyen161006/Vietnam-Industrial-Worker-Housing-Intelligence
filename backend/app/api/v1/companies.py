from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.auth import require_admin
from app.database.session import get_db
from app.schemas.analytics import IndustryCode, LocationType
from app.schemas.auth import AuthUser
from app.schemas.common import ErrorResponse, Page
from app.schemas.company import CompanyItem, CompanyUpdate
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


@router.patch("/companies/{company_id}", response_model=CompanyItem, responses=NOT_FOUND)
def update_company(company_id: int, payload: CompanyUpdate, _: AuthUser = Depends(require_admin), db: Session = Depends(get_db)) -> CompanyItem:
    try:
        item = company_service.update_company(db, company_id, payload)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if item is None:
        raise HTTPException(status_code=404, detail=f"Company {company_id} not found")
    return item


@router.delete("/companies/{company_id}", status_code=204, responses=NOT_FOUND)
def delete_company(company_id: int, _: AuthUser = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    if not company_service.delete_company(db, company_id):
        raise HTTPException(status_code=404, detail=f"Company {company_id} not found")


@router.post("/companies/{company_id}/verify", response_model=CompanyItem, responses=NOT_FOUND)
def verify_company(company_id: int, user: AuthUser = Depends(require_admin), db: Session = Depends(get_db)) -> CompanyItem:
    item = company_service.verify_company(db, company_id, user.email)
    if item is None:
        raise HTTPException(status_code=404, detail=f"Company {company_id} not found")
    return item
