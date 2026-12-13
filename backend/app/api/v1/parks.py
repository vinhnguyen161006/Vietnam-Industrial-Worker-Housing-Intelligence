from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse, Page
from app.schemas.park import HousingProjectItem, ParkItem, ProvinceWorkerItem, RentalPriceItem
from app.services import park_service

router = APIRouter(tags=["parks"])

ProvinceCodeQuery = Annotated[str | None, Query(pattern=r"^\d{2}$", description="Two-digit province code")]
PageQuery = Annotated[int, Query(ge=1)]
PageSizeQuery = Annotated[int, Query(ge=1, le=500)]


@router.get("/parks", response_model=Page[ParkItem], responses={404: {"model": ErrorResponse}})
def list_parks(
    province: ProvinceCodeQuery = None,
    status: Annotated[Literal["operating", "planned"] | None, Query()] = None,
    page: PageQuery = 1,
    page_size: PageSizeQuery = 100,
    db: Session = Depends(get_db),
) -> Page[ParkItem]:
    return park_service.list_parks(db, province, status, page, page_size)


@router.get("/parks/{park_code}", response_model=ParkItem, responses={404: {"model": ErrorResponse}})
def read_park(
    park_code: Annotated[str, Path(pattern=r"^[0-9A-Za-z-]{1,32}$")], db: Session = Depends(get_db)
) -> ParkItem:
    park = park_service.get_park(db, park_code)
    if park is None:
        raise HTTPException(status_code=404, detail=f"Park {park_code} not found")
    return park


@router.get("/housing-projects", response_model=Page[HousingProjectItem], responses={404: {"model": ErrorResponse}})
def list_housing_projects(
    province: ProvinceCodeQuery = None,
    page: PageQuery = 1,
    page_size: PageSizeQuery = 100,
    db: Session = Depends(get_db),
) -> Page[HousingProjectItem]:
    return park_service.list_housing(db, province, page, page_size)


@router.get("/rental-prices", response_model=Page[RentalPriceItem], responses={404: {"model": ErrorResponse}})
def list_rental_prices(
    province: ProvinceCodeQuery = None,
    page: PageQuery = 1,
    page_size: PageSizeQuery = 100,
    db: Session = Depends(get_db),
) -> Page[RentalPriceItem]:
    return park_service.list_rental_prices(db, province, page, page_size)


@router.get("/province-workers", response_model=Page[ProvinceWorkerItem], responses={404: {"model": ErrorResponse}})
def list_province_workers(province: ProvinceCodeQuery = None, db: Session = Depends(get_db)) -> Page[ProvinceWorkerItem]:
    return park_service.list_province_workers(db, province)
