from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse, Page
from app.schemas.housing import HousingProjectItem, HousingStockItem, ProvinceWorkerItem, RentalPriceItem
from app.services import housing_service

router = APIRouter(tags=["housing"])

ProvinceCodeQuery = Annotated[str | None, Query(pattern=r"^\d{2}$", description="Two-digit province code")]
PageQuery = Annotated[int, Query(ge=1)]
PageSizeQuery = Annotated[int, Query(ge=1, le=500)]


@router.get("/housing-projects", response_model=Page[HousingProjectItem], responses={404: {"model": ErrorResponse}})
def list_housing_projects(
    province: ProvinceCodeQuery = None,
    page: PageQuery = 1,
    page_size: PageSizeQuery = 100,
    db: Session = Depends(get_db),
) -> Page[HousingProjectItem]:
    return housing_service.list_housing(db, province, page, page_size)


@router.get("/rental-prices", response_model=Page[RentalPriceItem], responses={404: {"model": ErrorResponse}})
def list_rental_prices(
    province: ProvinceCodeQuery = None,
    page: PageQuery = 1,
    page_size: PageSizeQuery = 100,
    db: Session = Depends(get_db),
) -> Page[RentalPriceItem]:
    return housing_service.list_rental_prices(db, province, page, page_size)


@router.get("/province-workers", response_model=Page[ProvinceWorkerItem], responses={404: {"model": ErrorResponse}})
def list_province_workers(province: ProvinceCodeQuery = None, db: Session = Depends(get_db)) -> Page[ProvinceWorkerItem]:
    return housing_service.list_province_workers(db, province)


@router.get("/housing-stock", response_model=Page[HousingStockItem], responses={404: {"model": ErrorResponse}})
def list_housing_stock(province: ProvinceCodeQuery = None, db: Session = Depends(get_db)) -> Page[HousingStockItem]:
    return housing_service.list_housing_stock(db, province)
