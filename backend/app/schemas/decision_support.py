from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.schemas.population import DatasetMeta, UnitType

ProvinceCode = Annotated[str, StringConstraints(pattern=r"^\d{2}$")]

WEIGHT_TOLERANCE = 1e-6


class ScoreWeights(BaseModel):
    population_weight: float = Field(0.5, ge=0, le=1, description="Weight of the population score")
    density_weight: float = Field(0.5, ge=0, le=1, description="Weight of the population density score")

    @model_validator(mode="after")
    def weights_sum_to_one(self) -> "ScoreWeights":
        if abs(self.population_weight + self.density_weight - 1) > WEIGHT_TOLERANCE:
            raise ValueError("Weights must sum to 1")
        return self

    def as_mapping(self) -> dict[str, float]:
        return {"population": self.population_weight, "population_density": self.density_weight}


class IndicatorInfo(BaseModel):
    key: str
    label: str
    unit: str
    weight: float
    min: float | None
    max: float | None


class IndicatorScore(BaseModel):
    value: float | None
    score: float | None
    contribution: float | None


class ProvinceScore(BaseModel):
    rank: int | None
    province_code: str
    province_name: str
    province_name_en: str
    unit_type: UnitType
    score: float | None
    indicators: dict[str, IndicatorScore]


class ScoreResponse(BaseModel):
    weights: ScoreWeights
    indicators: list[IndicatorInfo]
    items: list[ProvinceScore]
    province_count: int
    meta: DatasetMeta


class CompareRequest(BaseModel):
    province_codes: list[ProvinceCode] = Field(min_length=2, max_length=5)
    weights: ScoreWeights = ScoreWeights()
    year: int | None = Field(None, ge=1900, le=2100)

    @field_validator("province_codes")
    @classmethod
    def codes_are_unique(cls, codes: list[str]) -> list[str]:
        if len(set(codes)) != len(codes):
            raise ValueError("Province codes must be unique")
        return codes
