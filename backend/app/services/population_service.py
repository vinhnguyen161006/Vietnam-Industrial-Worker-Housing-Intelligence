from sqlalchemy import Float, cast, exists, func, select
from sqlalchemy.orm import Session

from app.models import DataSource, PopulationStatistic, Province
from app.schemas.population import (
    DashboardOverview,
    DatasetMeta,
    MetricSummary,
    PopulationPage,
    PopulationRecord,
    PopulationStatistics,
    RankingItem,
    RankingMetric,
    RankingResponse,
    SortField,
    SortOrder,
    UnitType,
)
from app.schemas.data_source import SourceRef
from app.services.province_service import (
    latest_year,
    name_matches,
    population_subquery,
    summary_statement,
    to_summary,
)


def resolve_year(db: Session, year: int | None) -> int:
    resolved = year if year is not None else latest_year(db)
    if resolved is None:
        raise LookupError("No population statistics imported")
    if not db.scalar(select(exists().where(PopulationStatistic.statistical_year == resolved))):
        raise LookupError(f"No population statistics for year {resolved}")
    return resolved


def dataset_meta(db: Session, year: int) -> DatasetMeta:
    sources = db.scalars(
        select(DataSource)
        .join(PopulationStatistic, PopulationStatistic.source_id == DataSource.id)
        .where(PopulationStatistic.statistical_year == year)
        .distinct()
        .order_by(DataSource.id)
    ).all()
    return DatasetMeta(
        statistical_year=year,
        administrative_version=db.scalar(select(func.min(Province.administrative_version))),
        sources=[SourceRef.model_validate(source) for source in sources],
        has_mock_data=any(source.data_status == "mock" for source in sources),
    )


def _metric_column(stats, metric: RankingMetric):
    columns = {
        "population": stats.c.population,
        "population_density": stats.c.population_density,
        "area_km2": stats.c.area_km2,
    }
    return columns[metric]


def _record(row) -> PopulationRecord:
    return PopulationRecord(
        **to_summary(row).model_dump(),
        population_rank=row.population_rank,
        density_rank=row.density_rank,
    )


def list_population(
    db: Session,
    q: str | None,
    unit_type: UnitType | None,
    year: int,
    sort_by: SortField,
    order: SortOrder,
    page: int,
    page_size: int,
) -> PopulationPage:
    stats = population_subquery(year)
    statement = summary_statement(stats)
    if q:
        statement = statement.where(name_matches(q))
    if unit_type:
        statement = statement.where(Province.unit_type == unit_type)
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    sort_columns = {
        "province_code": Province.province_code,
        "province_name": Province.province_name,
        "population": stats.c.population,
        "population_density": stats.c.population_density,
        "area_km2": stats.c.area_km2,
    }
    column = sort_columns[sort_by]
    direction = column.asc().nulls_last() if order == "asc" else column.desc().nulls_last()
    rows = db.execute(
        statement.order_by(direction, Province.province_code).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PopulationPage(
        items=[_record(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        meta=dataset_meta(db, year),
    )


def ranking_items(db: Session, metric: RankingMetric, order: SortOrder, limit: int, year: int) -> list[RankingItem]:
    stats = population_subquery(year)
    value = _metric_column(stats, metric)
    direction = value.asc().nulls_last() if order == "asc" else value.desc().nulls_last()
    rank = func.rank().over(order_by=direction)
    rows = db.execute(
        select(
            rank.label("rank"),
            Province.province_code,
            Province.province_name,
            Province.province_name_en,
            value.label("value"),
        )
        .select_from(Province)
        .join(stats, stats.c.province_code == Province.province_code)
        .order_by(direction, Province.province_code)
        .limit(limit)
    ).all()
    return [
        RankingItem(
            rank=row.rank,
            province_code=row.province_code,
            province_name=row.province_name,
            province_name_en=row.province_name_en,
            value=float(row.value),
        )
        for row in rows
    ]


def rankings(db: Session, metric: RankingMetric, order: SortOrder, limit: int, year: int) -> RankingResponse:
    return RankingResponse(
        metric=metric,
        order=order,
        items=ranking_items(db, metric, order, limit, year),
        meta=dataset_meta(db, year),
    )


def _metric_summary(db: Session, metric: RankingMetric, year: int, row, prefix: str) -> MetricSummary:
    return MetricSummary(
        min=float(getattr(row, f"{prefix}_min")),
        max=float(getattr(row, f"{prefix}_max")),
        mean=float(getattr(row, f"{prefix}_mean")),
        median=float(getattr(row, f"{prefix}_median")),
        min_province=ranking_items(db, metric, "asc", 1, year)[0],
        max_province=ranking_items(db, metric, "desc", 1, year)[0],
    )


def statistics(db: Session, year: int) -> PopulationStatistics:
    stats = population_subquery(year)
    density = stats.c.population_density
    row = db.execute(
        select(
            func.count().label("province_count"),
            func.sum(stats.c.population).label("total_population"),
            func.sum(stats.c.area_km2).label("total_area"),
            func.min(stats.c.population).label("population_min"),
            func.max(stats.c.population).label("population_max"),
            func.avg(stats.c.population).label("population_mean"),
            func.percentile_cont(0.5).within_group(cast(stats.c.population, Float)).label("population_median"),
            func.min(density).label("population_density_min"),
            func.max(density).label("population_density_max"),
            func.avg(density).label("population_density_mean"),
            func.percentile_cont(0.5).within_group(cast(density, Float)).label("population_density_median"),
        ).select_from(stats)
    ).one()
    total_population = int(row.total_population)
    total_area = float(row.total_area)
    return PopulationStatistics(
        province_count=row.province_count,
        total_population=total_population,
        total_area_km2=total_area,
        national_density=total_population / total_area,
        population=_metric_summary(db, "population", year, row, "population"),
        population_density=_metric_summary(db, "population_density", year, row, "population_density"),
        meta=dataset_meta(db, year),
    )


def overview(db: Session, year: int) -> DashboardOverview:
    summary = statistics(db, year)
    return DashboardOverview(
        province_count=summary.province_count,
        total_population=summary.total_population,
        national_density=summary.national_density,
        top_population=summary.population.max_province,
        top_density=summary.population_density.max_province,
        meta=summary.meta,
    )
