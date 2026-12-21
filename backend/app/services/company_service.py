from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Commune, Company, DataSource
from app.schemas.common import Page
from app.schemas.company import CompanyItem, CompanyUpdate
from app.services.park_service import paginate
from app.services.spatial import BBox, bbox_condition


def base_statement():
    return (
        select(
            Company,
            func.ST_Y(Company.geometry).label("lat"),
            func.ST_X(Company.geometry).label("lng"),
            Commune.commune_name.label("commune_name"),
            DataSource.source_name.label("source_name"),
        )
        .join(DataSource, DataSource.id == Company.source_id)
        .outerjoin(Commune, Commune.commune_code == Company.commune_code)
    )


def to_item(row) -> CompanyItem:
    company = row.Company
    return CompanyItem(
        id=company.id,
        name=company.name,
        industry=company.industry,
        industry_code=company.industry_code,
        address=company.address,
        tax_code=company.tax_code,
        park_code=company.park_code,
        commune_code=company.commune_code,
        commune_name=row.commune_name,
        origin=company.origin,
        location_type=company.location_type,
        location_precision=company.location_precision,
        latitude=row.lat,
        longitude=row.lng,
        source_id=company.source_id,
        source_name=row.source_name,
        source_url=company.source_url,
        source_date=company.access_date,
        verified_at=company.verified_at,
        edited_at=company.edited_at,
        confidence_level=company.confidence_level,
    )


def list_companies(
    db: Session,
    park: str | None,
    commune: str | None,
    q: str | None,
    page: int,
    page_size: int,
    bbox: BBox | None = None,
    industry: str | None = None,
    location_type: str | None = None,
    source: int | None = None,
) -> Page[CompanyItem]:
    statement = base_statement()
    if park:
        statement = statement.where(Company.park_code == park)
    if commune:
        statement = statement.where(Company.commune_code == commune)
    if industry:
        statement = statement.where(Company.industry_code == industry)
    if location_type:
        statement = statement.where(Company.location_type == location_type)
    if source:
        statement = statement.where(Company.source_id == source)
    if q:
        statement = statement.where(func.unaccent(Company.name).ilike(func.unaccent(f"%{q}%")))
    condition = bbox_condition(Company.geometry, bbox)
    if condition is not None:
        statement = statement.where(condition)
    total, rows = paginate(db, statement.order_by(Company.id), page, page_size)
    return Page[CompanyItem](items=[to_item(row) for row in rows], total=total, page=page, page_size=page_size)


def get_company(db: Session, company_id: int) -> CompanyItem | None:
    row = db.execute(base_statement().where(Company.id == company_id)).one_or_none()
    return to_item(row) if row else None


def update_company(db: Session, company_id: int, payload: CompanyUpdate) -> CompanyItem | None:
    company = db.get(Company, company_id)
    if company is None:
        return None
    changes = payload.model_dump(exclude_unset=True)
    latitude, longitude = changes.pop("latitude", None), changes.pop("longitude", None)
    if (latitude is None) != (longitude is None):
        raise ValueError("latitude and longitude must be set together")
    for field, value in changes.items():
        if value is None and field in {"name", "industry_code", "location_type"}:
            raise ValueError(f"{field} cannot be empty")
        setattr(company, field, value)
    if latitude is not None:
        point = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
        company.geometry = point
        company.commune_code = select(Commune.commune_code).where(func.ST_Contains(Commune.geometry, point)).limit(1).scalar_subquery()
        company.location_precision = "exact"
    company.edited_at = datetime.now(timezone.utc)
    db.commit()
    return get_company(db, company_id)


def delete_company(db: Session, company_id: int) -> bool:
    company = db.get(Company, company_id)
    if company is None:
        return False
    db.delete(company)
    db.commit()
    return True


def verify_company(db: Session, company_id: int, email: str) -> CompanyItem | None:
    company = db.get(Company, company_id)
    if company is None:
        return None
    company.verified_at = datetime.now(timezone.utc)
    company.verified_by = email
    db.commit()
    return get_company(db, company_id)
