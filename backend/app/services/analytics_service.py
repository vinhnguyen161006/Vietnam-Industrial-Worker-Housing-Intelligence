from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.analytics import (
    BusinessAnalytics,
    CommuneStats,
    CompareResponse,
    CountItem,
    Insight,
    MatrixRow,
    Overview,
    OverviewKpis,
    PoiAnalytics,
    PopulationAnalytics,
    PopulationRow,
    RankedCommune,
    SourceCount,
    UnitTypeTotal,
)
from app.services.stats_service import commune_stats, density

POPULATION_YEARS_SQL = text(
    "SELECT DISTINCT population_year FROM communes WHERE province_code = :province AND population_year IS NOT NULL ORDER BY population_year"
)
POI_SOURCES_SQL = text(
    "SELECT s.id AS source_id, s.source_name, count(*) AS total FROM pois p JOIN data_sources s ON s.id = p.source_id GROUP BY s.id, s.source_name ORDER BY total DESC"
)
WORLDPOP_SQL = text("SELECT commune_code, population_worldpop FROM communes WHERE province_code = :province")
LOCATION_TYPES_SQL = text("SELECT location_type AS code, count(*) AS total FROM companies GROUP BY location_type ORDER BY total DESC")
POI_GROUP_TOTALS_SQL = text("SELECT category AS code, count(*) AS total FROM pois GROUP BY category ORDER BY total DESC")
INDUSTRY_TOTALS_SQL = text("SELECT industry_code AS code, count(*) AS total FROM companies GROUP BY industry_code ORDER BY total DESC")
ROAD_KM_TOTAL_SQL = text("SELECT coalesce(sum(length_m), 0) / 1000.0 FROM roads")


def top(items: list[CommuneStats], key, limit: int = 10) -> list[RankedCommune]:
    ranked = sorted((item for item in items if key(item) is not None), key=key, reverse=True)[:limit]
    return [RankedCommune(commune_code=item.commune_code, commune_name=item.commune_name, value=float(key(item))) for item in ranked]


def merge_counts(items: list[CommuneStats], attribute: str) -> list[CountItem]:
    totals: dict[str, int] = {}
    for item in items:
        for code, count in getattr(item, attribute).items():
            totals[code] = totals.get(code, 0) + count
    return [CountItem(code=code, count=count) for code, count in sorted(totals.items(), key=lambda entry: -entry[1])]


def overview_insights(items: list[CommuneStats], poi_groups: list[CountItem], industries: list[CountItem]) -> list[Insight]:
    insights = []
    densest = max((item for item in items if item.density is not None), key=lambda item: item.density, default=None)
    if densest:
        insights.append(
            Insight(key="highest_density", value=densest.density, commune_code=densest.commune_code, commune_name=densest.commune_name, link=f"/analytics/population?commune={densest.commune_code}")
        )
    busiest = max(items, key=lambda item: item.company_total, default=None)
    if busiest and busiest.company_total > 0:
        insights.append(
            Insight(key="most_companies", value=busiest.company_total, commune_code=busiest.commune_code, commune_name=busiest.commune_name, link=f"/analytics/business?commune={busiest.commune_code}")
        )
    if poi_groups:
        insights.append(Insight(key="top_poi_group", value=poi_groups[0].count, commune_code=None, commune_name=None, group=poi_groups[0].code, link=f"/analytics/poi?group={poi_groups[0].code}"))
    known = [item for item in industries if item.code != "unknown"]
    if known:
        insights.append(Insight(key="top_industry", value=known[0].count, commune_code=None, commune_name=None, group=known[0].code, link=f"/analytics/business?industry={known[0].code}"))
    return insights


def get_overview(db: Session) -> Overview:
    items = commune_stats(db)
    populations = [item.population for item in items if item.population is not None]
    poi_groups = [CountItem(code=row.code, count=row.total) for row in db.execute(POI_GROUP_TOTALS_SQL)]
    industries = [CountItem(code=row.code, count=row.total) for row in db.execute(INDUSTRY_TOTALS_SQL)]
    years = {item.population_year for item in items if item.population_year}
    return Overview(
        kpis=OverviewKpis(
            population=sum(populations) if populations else None,
            population_year=max(years) if years else None,
            communes=len(items),
            area_km2=round(sum(item.area_km2 for item in items), 2),
            pois=sum(item.count for item in poi_groups),
            companies=sum(item.count for item in industries),
            road_km=round(float(db.execute(ROAD_KM_TOTAL_SQL).scalar_one()), 1),
        ),
        top_population=top(items, lambda item: item.population),
        top_density=top(items, lambda item: item.density),
        poi_groups=poi_groups,
        industries=industries,
        insights=overview_insights(items, poi_groups, industries),
    )


def rank_map(values: dict[str, float | None]) -> dict[str, int]:
    ordered = sorted((code for code, value in values.items() if value is not None), key=lambda code: -values[code])
    return {code: position + 1 for position, code in enumerate(ordered)}


def population_analytics(
    db: Session,
    year: int | None,
    unit_type: str | None,
    min_density: float | None,
    max_density: float | None,
    min_population: int | None,
    max_population: int | None,
) -> PopulationAnalytics:
    province = get_settings().focus_province
    years = [row[0] for row in db.execute(POPULATION_YEARS_SQL, {"province": province})]
    if year is not None and year not in years:
        raise LookupError(f"No population data for year {year}")
    items = commune_stats(db)
    worldpop = dict(db.execute(WORLDPOP_SQL, {"province": province}).all())
    population_rank = rank_map({item.commune_code: item.population for item in items})
    density_rank = rank_map({item.commune_code: item.density for item in items})

    def keep(item: CommuneStats) -> bool:
        if unit_type and item.unit_type != unit_type:
            return False
        if min_population is not None and (item.population is None or item.population < min_population):
            return False
        if max_population is not None and (item.population is None or item.population > max_population):
            return False
        if min_density is not None and (item.density is None or item.density < min_density):
            return False
        if max_density is not None and (item.density is None or item.density > max_density):
            return False
        return True

    selected = [item for item in items if keep(item)]
    with_population = [item for item in selected if item.population is not None]
    total_population = sum(item.population for item in with_population)
    total_area = sum(item.area_km2 for item in with_population)
    by_type: dict[str, UnitTypeTotal] = {}
    for item in with_population:
        entry = by_type.setdefault(item.unit_type, UnitTypeTotal(unit_type=item.unit_type, units=0, population=0))
        entry.units += 1
        entry.population += item.population
    best_population = top(with_population, lambda item: item.population, 1)
    best_density = top(with_population, lambda item: item.density, 1)
    return PopulationAnalytics(
        year=year or (years[-1] if years else None),
        years=years,
        total_population=total_population,
        average_density=density(total_population, total_area),
        units=len(selected),
        highest_population=best_population[0] if best_population else None,
        highest_density=best_density[0] if best_density else None,
        rows=[
            PopulationRow(
                commune_code=item.commune_code,
                commune_name=item.commune_name,
                unit_type=item.unit_type,
                population=item.population,
                population_worldpop=worldpop.get(item.commune_code),
                area_km2=item.area_km2,
                density=item.density,
                population_rank=population_rank.get(item.commune_code),
                density_rank=density_rank.get(item.commune_code),
            )
            for item in selected
        ],
        by_unit_type=list(by_type.values()),
    )


def matrix(items: list[CommuneStats], counts_attribute: str, total_attribute: str) -> list[MatrixRow]:
    rows = [
        MatrixRow(
            commune_code=item.commune_code,
            commune_name=item.commune_name,
            total=getattr(item, total_attribute),
            counts=getattr(item, counts_attribute),
            per_km2=round(getattr(item, total_attribute) / item.area_km2, 3) if item.area_km2 > 0 else 0.0,
        )
        for item in items
    ]
    return sorted(rows, key=lambda row: (-row.total, row.commune_code))


def poi_analytics(db: Session, group: str | None, commune: str | None, source: int | None) -> PoiAnalytics:
    items = commune_stats(db, poi_group=group, poi_source=source)
    if commune:
        items = [item for item in items if item.commune_code == commune]
        if not items:
            raise LookupError(f"Commune {commune} not found")
    sources = [SourceCount(source_id=row.source_id, source_name=row.source_name, count=row.total) for row in db.execute(POI_SOURCES_SQL)]
    return PoiAnalytics(total=sum(item.poi_total for item in items), groups=merge_counts(items, "poi_counts"), matrix=matrix(items, "poi_counts", "poi_total"), sources=sources)


def business_analytics(db: Session, industry: str | None, commune: str | None, location_type: str | None) -> BusinessAnalytics:
    items = commune_stats(db, industry=industry, location_type=location_type)
    if commune:
        items = [item for item in items if item.commune_code == commune]
        if not items:
            raise LookupError(f"Commune {commune} not found")
    return BusinessAnalytics(
        total=sum(item.company_total for item in items),
        communes_covered=sum(1 for item in items if item.company_total > 0),
        industries=merge_counts(items, "company_counts"),
        matrix=matrix(items, "company_counts", "company_total"),
        top_by_count=top([item for item in items if item.company_total > 0], lambda item: item.company_total),
        top_by_density=top([item for item in items if item.company_total > 0], lambda item: item.companies_per_km2),
        location_types=[CountItem(code=row.code, count=row.total) for row in db.execute(LOCATION_TYPES_SQL)],
    )


COMPARE_METRICS = (
    ("highest_population", lambda item: item.population),
    ("highest_density", lambda item: item.density),
    ("most_pois", lambda item: item.poi_total),
    ("most_companies", lambda item: item.company_total),
    ("highest_companies_per_1000", lambda item: item.companies_per_1000_people),
)


def compare(db: Session, codes: list[str]) -> CompareResponse:
    if len(set(codes)) != len(codes):
        raise ValueError("Communes must be different")
    by_code = {item.commune_code: item for item in commune_stats(db)}
    missing = [code for code in codes if code not in by_code]
    if missing:
        raise LookupError(f"Communes not found: {', '.join(missing)}")
    selected = [by_code[code] for code in codes]
    insights = []
    for key, getter in COMPARE_METRICS:
        valid = [item for item in selected if getter(item) is not None]
        if len(valid) < 2:
            continue
        best = max(valid, key=getter)
        if all(getter(item) == getter(best) for item in valid):
            continue
        insights.append(Insight(key=key, value=float(getter(best)), commune_code=best.commune_code, commune_name=best.commune_name, link=f"/map?commune={best.commune_code}"))
    return CompareResponse(communes=selected, insights=insights)
