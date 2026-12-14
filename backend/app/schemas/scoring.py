from pydantic import BaseModel, Field, model_validator

from app.schemas.demand import Assumption


class ScenarioParams(BaseModel):
    r: float = Field(0.6, ge=0, le=1)
    T: float = Field(30.0, gt=0, le=100)
    k: float | None = Field(None, ge=1, le=3)
    persons_per_unit: float = Field(2.5, gt=0, le=10)
    m: float | None = Field(None, ge=0, le=1)
    workers: dict[str, float] | None = None


class ScoreRequest(BaseModel):
    weights: dict[str, float] | None = None
    scenario: ScenarioParams = ScenarioParams()
    top_n: int = Field(10, ge=1, le=400)
    province: str | None = Field(None, pattern=r"^\d{2}$")
    commune: str | None = Field(None, pattern=r"^\d{5}$")

    @model_validator(mode="after")
    def check_weights(self):
        if self.weights is not None:
            if any(value < 0 for value in self.weights.values()):
                raise ValueError("weights must not be negative")
            if sum(self.weights.values()) <= 0:
                raise ValueError("weights must have a positive sum")
        return self


class SensitivityRequest(ScoreRequest):
    commune: str = Field(..., pattern=r"^\d{5}$")


class CriterionOut(BaseModel):
    criterion: str
    label: str
    unit: str
    lower_is_better: bool
    raw: float | None
    scaled: float | None
    weight: float
    contribution: float
    no_spread: bool
    missing: bool


class ScoredCommune(BaseModel):
    rank: int
    commune_code: str
    commune_name: str
    province_code: str
    score: float
    confidence: float
    missing: list[str]
    criteria: list[CriterionOut]


class ScoreResponse(BaseModel):
    weights: dict[str, float]
    assumptions: list[Assumption]
    total: int
    histogram: list[int]
    items: list[ScoredCommune]
    selected: ScoredCommune | None
    notes: list[str]
    disclaimer: str


class ProvinceScoreSummary(BaseModel):
    province_code: str
    communes: int
    mean_score: float
    median_score: float
    max_score: float
    top_100: int
    criteria: dict[str, float | None]
    histogram: list[int]


class ProvinceScoreList(BaseModel):
    weights: dict[str, float]
    items: list[ProvinceScoreSummary]


class SensitivityPointOut(BaseModel):
    direction: str
    weight: float
    score: float
    delta: float
    rank: int
    in_top: bool


class SensitivityRowOut(BaseModel):
    criterion: str
    label: str
    weight: float
    points: list[SensitivityPointOut]


class SensitivityResponse(BaseModel):
    commune_code: str
    commune_name: str
    baseline_score: float
    baseline_rank: int
    top_n: int
    rows: list[SensitivityRowOut]
