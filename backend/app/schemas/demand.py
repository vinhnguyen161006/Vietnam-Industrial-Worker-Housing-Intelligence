from pydantic import BaseModel

from app.schemas.data_source import SourceRef


class Assumption(BaseModel):
    name: str
    label: str
    value: float
    unit: str
    level: str
    origin: str


class ParkDemand(BaseModel):
    park_code: str
    name: str
    area_ha: float
    occupancy: float | None
    occupancy_assumed: bool
    workers: float
    demand: float
    supply: float
    gap: float
    allocated: float
    unallocated: bool
    workers_level: str


class CommuneDemand(BaseModel):
    commune_code: str
    commune_name: str
    allocated_gap: float


class DemandResponse(BaseModel):
    province_code: str
    status: str
    message: str | None
    workers_total: float | None
    workers_year: int | None
    workers_level: str | None
    workers_source: SourceRef | None
    share_origin: str | None
    assumptions: list[Assumption]
    parks: list[ParkDemand]
    communes: list[CommuneDemand]
    total_demand: float
    total_supply: float
    total_gap: float
    total_allocated: float
    unallocated_parks: list[str]


class ProvinceDemandSummary(BaseModel):
    province_code: str
    province_name: str
    status: str
    parks: int
    workers_total: float | None
    workers_level: str | None
    total_demand: float
    total_supply: float
    total_gap: float


class ProvinceDemandList(BaseModel):
    items: list[ProvinceDemandSummary]
