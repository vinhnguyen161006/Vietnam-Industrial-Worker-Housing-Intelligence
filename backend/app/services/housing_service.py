from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import HousingProject, HousingStock, ProvinceWorker, RentalPrice
from app.schemas.common import Page
from app.schemas.housing import HousingProjectItem, HousingStockItem, ProvinceWorkerItem, RentalPriceItem
from app.services.commune_service import ensure_province
from app.services.park_service import paginate, sources_by_id


def list_housing(db: Session, province: str | None, page: int, page_size: int) -> Page[HousingProjectItem]:
    statement = select(
        HousingProject,
        func.ST_Y(HousingProject.location).label("lat"),
        func.ST_X(HousingProject.location).label("lng"),
    )
    if province:
        ensure_province(db, province)
        statement = statement.where(HousingProject.province_code == province)
    total, rows = paginate(db, statement.order_by(HousingProject.project_code), page, page_size)
    sources = sources_by_id(db, {row.HousingProject.source_id for row in rows})
    items = [
        HousingProjectItem(
            project_code=row.HousingProject.project_code,
            name=row.HousingProject.name,
            province_code=row.HousingProject.province_code,
            commune_code=row.HousingProject.commune_code,
            units=row.HousingProject.units,
            status=row.HousingProject.status,
            rent_vnd_month=row.HousingProject.rent_vnd_month,
            latitude=row.lat,
            longitude=row.lng,
            notes=row.HousingProject.notes,
            source=sources[row.HousingProject.source_id],
        )
        for row in rows
    ]
    return Page[HousingProjectItem](items=items, total=total, page=page, page_size=page_size)


def list_rental_prices(db: Session, province: str | None, page: int, page_size: int) -> Page[RentalPriceItem]:
    statement = select(RentalPrice)
    if province:
        ensure_province(db, province)
        statement = statement.where(RentalPrice.province_code == province)
    total, rows = paginate(db, statement.order_by(RentalPrice.province_code, RentalPrice.unit_type), page, page_size)
    sources = sources_by_id(db, {row.RentalPrice.source_id for row in rows})
    items = [
        RentalPriceItem(
            province_code=row.RentalPrice.province_code,
            unit_type=row.RentalPrice.unit_type,
            min_vnd=row.RentalPrice.min_vnd,
            max_vnd=row.RentalPrice.max_vnd,
            effective_date=row.RentalPrice.effective_date,
            source=sources[row.RentalPrice.source_id],
        )
        for row in rows
    ]
    return Page[RentalPriceItem](items=items, total=total, page=page, page_size=page_size)


def list_province_workers(db: Session, province: str | None) -> Page[ProvinceWorkerItem]:
    statement = select(ProvinceWorker)
    if province:
        ensure_province(db, province)
        statement = statement.where(ProvinceWorker.province_code == province)
    rows = db.scalars(statement.order_by(ProvinceWorker.province_code, ProvinceWorker.year.desc())).all()
    sources = sources_by_id(db, {row.source_id for row in rows})
    items = [
        ProvinceWorkerItem(
            province_code=row.province_code,
            year=row.year,
            workers=row.workers,
            out_of_province_share=float(row.out_of_province_share) if row.out_of_province_share is not None else None,
            source=sources[row.source_id],
        )
        for row in rows
    ]
    return Page[ProvinceWorkerItem](items=items, total=len(items), page=1, page_size=max(len(items), 1))


def list_housing_stock(db: Session, province: str | None) -> Page[HousingStockItem]:
    statement = select(HousingStock)
    if province:
        ensure_province(db, province)
        statement = statement.where(HousingStock.province_code == province)
    rows = db.scalars(statement.order_by(HousingStock.province_code, HousingStock.category, HousingStock.year.desc())).all()
    sources = sources_by_id(db, {row.source_id for row in rows})
    items = [
        HousingStockItem(
            province_code=row.province_code,
            category=row.category,
            year=row.year,
            value=float(row.value),
            unit=row.unit,
            source=sources[row.source_id],
        )
        for row in rows
    ]
    return Page[HousingStockItem](items=items, total=len(items), page=1, page_size=max(len(items), 1))
