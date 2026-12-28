from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import LatLng
from app.schemas.poi import PoiCategory
from app.taxonomy import TARGET_GROUP_CODES

SearchType = Literal["commune", "poi", "company", "road"]
DatasetId = Literal["boundaries", "roads", "pois", "population", "companies", "parks", "housing"]
RadiusKm = Literal[1, 3, 5, 10]
TargetGroup = Literal[TARGET_GROUP_CODES]
CustomerGroup = Literal["resident", "worker", "student", "traveller"]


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
    center_commune: str | None
    near_road: str | None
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


class IsochroneRequest(BaseModel):
    center: PointCenter
    mode: Literal["walk", "motorbike"]


class IsochroneBand(BaseModel):
    minutes: int
    polygon: dict
    area_km2: float
    estimated_population: int | None
    poi_total: int
    poi_groups: dict[str, int]
    company_total: int
    company_industries: dict[str, int]


class IsochroneResponse(BaseModel):
    center: LatLng
    mode: Literal["walk", "motorbike"]
    speeds_kmh: dict[str, float]
    bands: list[IsochroneBand]
    notes: list[str]


class RouteRequest(BaseModel):
    start: LatLng
    end: LatLng
    mode: Literal["walk", "motorbike"]


class RouteStep(BaseModel):
    name: str | None
    road_class: str
    distance_m: int


class RouteResponse(BaseModel):
    mode: Literal["walk", "motorbike"]
    distance_m: int
    straight_m: int
    access_m: int
    minutes: float
    line: dict
    steps: list[RouteStep]
    start: LatLng
    end: LatLng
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


class TargetGroupItem(BaseModel):
    code: TargetGroup
    label: str
    count: int


class MarketGapRequest(BaseModel):
    target_groups: list[TargetGroup] = Field(min_length=1, max_length=len(TARGET_GROUP_CODES))
    weights: GapWeights = GapWeights()
    customer: CustomerGroup = "resident"


class MarketGapRow(BaseModel):
    rank: int
    commune_code: str
    commune_name: str
    score: float
    population_density: float | None
    customer_value: float | None
    road_km_per_km2: float
    existing_per_10k: float | None
    existing: int
    population_score: float
    accessibility_score: float
    competition_score: float
    top5_count: int
    scenarios: int
    best_rank: int
    worst_rank: int


class InsufficientCommune(BaseModel):
    commune_code: str
    commune_name: str
    poi_total: int
    reason: Literal["no_population", "few_pois"]


class MarketGapResponse(BaseModel):
    target_groups: list[TargetGroup]
    customer: CustomerGroup
    weights: GapWeights
    rows: list[MarketGapRow]
    insufficient: list[InsufficientCommune]
    min_pois: int
    method: str


class TopShares(BaseModel):
    model: float | None
    no_competition: float | None
    density: float | None
    population: float | None
    random: float


class ChainValidation(BaseModel):
    code: str
    label: str
    target_group: TargetGroup
    stores: int
    communes: int
    top10: TopShares
    top20: TopShares


class GapValidation(BaseModel):
    weights: GapWeights
    chains: list[ChainValidation]
    notes: list[str]


class GridCellItem(BaseModel):
    id: int
    polygon: dict
    centre: LatLng
    population: int
    poi_total: int
    existing_500m: int
    road_m: int
    school_m: int
    score: float | None
    rank: int | None


class GridResponse(BaseModel):
    commune_code: str
    commune_name: str
    group: TargetGroup
    cell_m: int
    population: int | None
    cells: list[GridCellItem]
    notes: list[str]


class SuggestedSite(BaseModel):
    rank: int
    point: LatLng
    road_name: str | None
    road_class: str
    score: float
    demand_score: float
    accessibility_score: float
    competition_score: float
    attractors: int
    companies: int
    existing: int
    poi_total: int
    road_m: int


class SuggestionResponse(BaseModel):
    commune_code: str
    commune_name: str
    group: TargetGroup
    reach_m: int
    weights: GapWeights
    candidates: int
    insufficient: bool
    sites: list[SuggestedSite]
    notes: list[str]
