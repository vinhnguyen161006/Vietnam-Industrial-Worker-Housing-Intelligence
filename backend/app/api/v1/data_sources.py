from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.data_source import DataSourceItem
from app.services.data_source_service import list_data_sources

router = APIRouter(prefix="/data-sources", tags=["data-sources"])


@router.get("", response_model=list[DataSourceItem])
def read_data_sources(db: Session = Depends(get_db)) -> list[DataSourceItem]:
    return list_data_sources(db)
