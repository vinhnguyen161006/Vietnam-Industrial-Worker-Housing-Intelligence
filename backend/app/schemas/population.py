from typing import Literal

from pydantic import BaseModel

from app.schemas.common import Page
from app.schemas.data_source import SourceRef
from app.schemas.province import ProvinceSummary

UnitType = Literal["province", "city"]
SortField = Literal["province_code", "province_name", "population", "population_density", "area_km2"]
SortOrder = Literal["asc", "desc"]
RankingMetric = Literal["population", "population_density", "area_km2"]


class Units(BaseModel):
    population: str = "persons"
    area: str = "km²"
    density: str = "persons/km²"


class DatasetMeta(BaseModel):
    statistical_year: int
    administrative_version: str
    units: Units = Units()
    sources: list[SourceRef]
    has_mock_data: bool


class PopulationRecord(ProvinceSummary):
    population_rank: int | None
    density_rank: int | None


class PopulationPage(Page[PopulationRecord]):
    meta: DatasetMeta


class RankingItem(BaseModel):
    rank: int
    province_code: str
    province_name: str
    province_name_en: str
    value: float


class RankingResponse(BaseModel):
    metric: RankingMetric
    order: SortOrder
    items: list[RankingItem]
    meta: DatasetMeta


class MetricSummary(BaseModel):
    min: float
    max: float
    mean: float
    median: float
    min_province: RankingItem
    max_province: RankingItem


class PopulationStatistics(BaseModel):
    province_count: int
    total_population: int
    total_area_km2: float
    national_density: float
    population: MetricSummary
    population_density: MetricSummary
    meta: DatasetMeta


class DashboardOverview(BaseModel):
    province_count: int
    total_population: int
    national_density: float
    top_population: RankingItem
    top_density: RankingItem
    meta: DatasetMeta
