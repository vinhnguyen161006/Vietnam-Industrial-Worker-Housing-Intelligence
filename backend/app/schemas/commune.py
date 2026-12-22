from datetime import datetime

from pydantic import BaseModel

from app.schemas.data_source import SourceRef
from app.schemas.common import LatLng


class CommuneSummary(BaseModel):
    commune_code: str
    commune_name: str
    commune_name_en: str
    unit_type: str
    province_code: str
    administrative_version: str
    gis_area_km2: float
    population: int | None
    population_year: int | None
    population_density: float | None
    confidence_level: str | None
    population_status: str
    population_worldpop: int | None


class CommuneDetail(CommuneSummary):
    label_point: LatLng
    population_source: SourceRef | None
    geometry_source: SourceRef


class QualityCheck(BaseModel):
    check_name: str
    scope: str
    status: str
    observed: float | None
    expected: float | None
    threshold: float | None
    message: str
    run_at: datetime
