from pydantic import BaseModel

from app.schemas.data_source import SourceRef


class LatLng(BaseModel):
    lat: float
    lng: float


class ProvinceSummary(BaseModel):
    province_code: str
    province_name: str
    province_name_en: str
    unit_type: str
    administrative_version: str
    statistical_year: int | None
    population: int | None
    area_km2: float | None
    population_density: float | None


class ProvinceDetail(ProvinceSummary):
    population_rank: int | None
    density_rank: int | None
    province_count: int
    label_point: LatLng
    population_source: SourceRef | None
    geometry_source: SourceRef
