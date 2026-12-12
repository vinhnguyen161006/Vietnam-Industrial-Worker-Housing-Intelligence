from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse, Page
from app.schemas.province import ProvinceDetail, ProvinceSummary
from app.services import province_service

router = APIRouter(prefix="/provinces", tags=["provinces"])

ProvinceCode = Annotated[str, Path(pattern=r"^\d{2}$", description="Two-digit administrative code")]


@router.get("", response_model=Page[ProvinceSummary])
def list_provinces(
    q: Annotated[str | None, Query(max_length=100, description="Name or code fragment")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db),
) -> Page[ProvinceSummary]:
    return province_service.list_provinces(db, q, page, page_size)


@router.get(
    "/{province_code}",
    response_model=ProvinceDetail,
    responses={404: {"model": ErrorResponse}},
)
def read_province(province_code: ProvinceCode, db: Session = Depends(get_db)) -> ProvinceDetail:
    detail = province_service.get_province(db, province_code)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Province {province_code} not found")
    return detail
