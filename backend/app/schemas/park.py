from datetime import date

from pydantic import BaseModel

from app.schemas.data_source import SourceRef


class ParkItem(BaseModel):
    park_code: str
    name: str
    province_code: str
    status: str
    area_ha: float
    occupancy: float | None
    latitude: float
    longitude: float
    notes: str | None
    confidence_level: str
    source: SourceRef


class HousingProjectItem(BaseModel):
    project_code: str
    name: str
    province_code: str
    commune_code: str | None
    units: int
    status: str
    rent_vnd_month: int | None
    latitude: float
    longitude: float
    notes: str | None
    confidence_level: str
    source: SourceRef


class RentalPriceItem(BaseModel):
    province_code: str
    unit_type: str
    min_vnd: int
    max_vnd: int
    effective_date: date
    confidence_level: str
    source: SourceRef


class ProvinceWorkerItem(BaseModel):
    province_code: str
    year: int
    workers: int
    out_of_province_share: float | None
    confidence_level: str
    source: SourceRef
