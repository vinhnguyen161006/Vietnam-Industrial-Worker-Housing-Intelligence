from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import LatLng
from app.schemas.poi import PoiCategory

SearchType = Literal["commune", "poi", "company", "road"]
DatasetId = Literal["boundaries", "roads", "pois", "population", "companies"]
RadiusKm = Literal[1, 3, 5, 10]


class SearchItem(BaseModel):
    type: SearchType
    id: str
    name: str
    subtitle: str | None
    point: LatLng | None


class SearchResponse(BaseModel):
    query: str
    items: list[SearchItem]


class LayerInfo(BaseModel):
    id: DatasetId
    records: int
    year: int | None
    updated: date | None


class RoadDetail(BaseModel):
    id: int
    name: str | None
    ref: str | None
    road_class: str
    highway: str
    length_m: float | None
    communes: list[str]
    source_name: str
    source_url: str
    source_date: date
    centroid: LatLng


class DatasetItem(BaseModel):
    id: DatasetId
    records: int
    sources: list[str]
    source_urls: list[str]
    year: int | None
    updated: date | None
    confidence_level: str | None
    coverage: float
    status: Literal["ready", "empty"]


class QualityMetric(BaseModel):
    key: str
    value: float | None
    numerator: int | None
    denominator: int | None


class DatasetQuality(BaseModel):
    id: DatasetId
    metrics: list[QualityMetric]
    optional_fields: dict[str, float]


class HistoryItem(BaseModel):
    id: int
    step: str
    dataset: str | None
    status: str
    started_at: datetime
    finished_at: datetime | None
    rows_ok: int | None
    rows_failed: int | None
    file_name: str | None
    user_email: str | None
    message: str | None


class PointCenter(BaseModel):
    point: LatLng | None = None
    poi_id: int | None = None
    company_id: int | None = None
    park_code: str | None = Field(default=None, pattern=r"^[0-9A-Za-z-]{1,32}$")

    @model_validator(mode="after")
    def exactly_one(self) -> "PointCenter":
        given = [value for value in (self.point, self.poi_id, self.company_id, self.park_code) if value is not None]
        if len(given) != 1:
            raise ValueError("Give exactly one of point, poi_id, company_id, park_code")
        return self


class BufferRequest(BaseModel):
    center: PointCenter
    radius_km: RadiusKm


class BufferCommune(BaseModel):
    commune_code: str
    commune_name: str
    area_share: float
    estimated_population: int | None


class BufferPoint(BaseModel):
    id: int
    name: str | None
    group: str
    point: LatLng
    distance_m: int


class BufferResponse(BaseModel):
    center: LatLng
    radius_km: int
    polygon: dict
    poi_total: int
    poi_groups: dict[str, int]
    company_total: int
    company_industries: dict[str, int]
    pois: list[BufferPoint]
    companies: list[BufferPoint]
    communes: list[BufferCommune]
    estimated_population: int | None
    population_method: Literal["area_weighted"]
    notes: list[str]


class DensityRequest(BaseModel):
    metric: Literal["population", "poi", "business"]
    group: PoiCategory | None = None
    industry: str | None = None


class DensityRow(BaseModel):
    commune_code: str
    commune_name: str
    value: float
    density: float | None
    count: int


class DensityResponse(BaseModel):
    metric: str
    unit: str
    breaks: list[float]
    rows: list[DensityRow]


class GapWeights(BaseModel):
    population: float = Field(default=0.4, ge=0, le=1)
    accessibility: float = Field(default=0.3, ge=0, le=1)
    competition: float = Field(default=0.3, ge=0, le=1)

    @model_validator(mode="after")
    def sum_to_one(self) -> "GapWeights":
        if abs(self.population + self.accessibility + self.competition - 1) > 1e-6:
            raise ValueError("Weights must sum to 1")
        return self


class MarketGapRequest(BaseModel):
    target_subtypes: list[str] = Field(min_length=1, max_length=20)
    weights: GapWeights = GapWeights()


class MarketGapRow(BaseModel):
    rank: int
    commune_code: str
    commune_name: str
    score: float
    population_density: float | None
    road_km_per_km2: float
    existing_per_10k: float | None
    existing: int
    population_score: float
    accessibility_score: float
    competition_score: float


class MarketGapResponse(BaseModel):
    target_subtypes: list[str]
    weights: GapWeights
    rows: list[MarketGapRow]
    method: str


class ImportIssue(BaseModel):
    row: int | None
    field: str | None
    message: str


class ImportReport(BaseModel):
    dataset: Literal["pois", "companies", "population"]
    mode: Literal["preview", "commit"]
    file_name: str
    rows_total: int
    rows_ok: int
    rows_failed: int
    errors: list[ImportIssue]
    committed: bool
    sample: list[dict]
