from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Company
from app.schemas.common import Page
from app.schemas.company import CompanyItem
from app.services.park_service import paginate


def list_companies(db: Session, park: str | None, commune: str | None, q: str | None, page: int, page_size: int) -> Page[CompanyItem]:
    statement = select(Company, func.ST_Y(Company.geometry).label("lat"), func.ST_X(Company.geometry).label("lng"))
    if park:
        statement = statement.where(Company.park_code == park)
    if commune:
        statement = statement.where(Company.commune_code == commune)
    if q:
        statement = statement.where(func.unaccent(Company.name).ilike(func.unaccent(f"%{q}%")))
    total, rows = paginate(db, statement.order_by(Company.id), page, page_size)
    items = [
        CompanyItem(
            id=row.Company.id,
            name=row.Company.name,
            industry=row.Company.industry,
            address=row.Company.address,
            park_code=row.Company.park_code,
            commune_code=row.Company.commune_code,
            origin=row.Company.origin,
            location_precision=row.Company.location_precision,
            latitude=row.lat,
            longitude=row.lng,
            source_url=row.Company.source_url,
            confidence_level=row.Company.confidence_level,
        )
        for row in rows
    ]
    return Page[CompanyItem](items=items, total=total, page=page, page_size=page_size)
