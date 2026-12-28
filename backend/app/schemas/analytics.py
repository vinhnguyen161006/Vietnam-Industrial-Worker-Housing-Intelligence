from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.poi import PoiCategory

IndustryCode = Literal[
    "manufacturing",
    "logistics",
    "retail",
    "construction",
    "real_estate",
    "food_beverage",
    "it",
    "industrial_infrastructure",
    "other_services",
    "unknown",
]
UnitType = Literal["commune", "ward", "special_zone"]
LocationType = Literal["headquarters", "operating_site", "unknown"]


class CommuneStats(BaseModel):
    commune_code: str
    commune_name: str
    unit_type: str
    population: int | None
    population_year: int | None
    area_km2: float
    density: float | None
    poi_counts: dict[str, int]
    poi_total: int
    company_counts: dict[str, int]
    company_total: int
    companies_per_km2: float
    companies_per_1000_people: float | None
    road_km: dict[str, float]
    road_km_total: float
    parks: int


class CommuneProfile(CommuneStats):
    medians: dict[str, float]


class RankedCommune(BaseModel):
    commune_code: str
    commune_name: str
    value: float


class CountItem(BaseModel):
    code: str
    count: int


class Insight(BaseModel):
    key: str
    value: float
    commune_code: str | None
    commune_name: str | None
    group: str | None = None
    link: str


class OverviewKpis(BaseModel):
    population: int | None
    population_year: int | None
    communes: int
    area_km2: float
    pois: int
    companies: int
    road_km: float


class Overview(BaseModel):
    kpis: OverviewKpis
    top_population: list[RankedCommune]
    top_density: list[RankedCommune]
    poi_groups: list[CountItem]
    industries: list[CountItem]
    insights: list[Insight]


class PopulationRow(BaseModel):
    commune_code: str
    commune_name: str
    unit_type: str
    population: int | None
    population_worldpop: int | None = None
    area_km2: float
    density: float | None
    population_rank: int | None
    density_rank: int | None


class UnitTypeTotal(BaseModel):
    unit_type: str
    units: int
    population: int


class PopulationAnalytics(BaseModel):
    year: int | None
    years: list[int]
    total_population: int
    average_density: float | None
    units: int
    highest_population: RankedCommune | None
    highest_density: RankedCommune | None
    rows: list[PopulationRow]
    by_unit_type: list[UnitTypeTotal]


class MatrixRow(BaseModel):
    commune_code: str
    commune_name: str
    total: int
    counts: dict[str, int]
    per_km2: float


class SourceCount(BaseModel):
    source_id: int
    source_name: str
    count: int


class PoiAnalytics(BaseModel):
    total: int
    groups: list[CountItem]
    matrix: list[MatrixRow]
    sources: list[SourceCount]


class BusinessAnalytics(BaseModel):
    total: int
    communes_covered: int
    industries: list[CountItem]
    matrix: list[MatrixRow]
    top_by_count: list[RankedCommune]
    top_by_density: list[RankedCommune]
    location_types: list[CountItem]


class CompareRequest(BaseModel):
    communes: list[str] = Field(min_length=2, max_length=5)


class CompareResponse(BaseModel):
    communes: list[CommuneStats]
    insights: list[Insight]


PoiGroup = PoiCategory
