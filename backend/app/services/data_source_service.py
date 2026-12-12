from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DataSource
from app.schemas.data_source import DataSourceItem


def list_data_sources(db: Session) -> list[DataSourceItem]:
    sources = db.scalars(select(DataSource).order_by(DataSource.id)).all()
    return [DataSourceItem.model_validate(source) for source in sources]
