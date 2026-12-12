from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class PopulationStatistic(Base):
    __tablename__ = "population_statistics"
    __table_args__ = (
        UniqueConstraint("province_code", "statistical_year", "source_id", name="uq_population_statistics_key"),
        CheckConstraint("population > 0", name="ck_population_statistics_population_positive"),
        CheckConstraint("area_km2 > 0", name="ck_population_statistics_area_positive"),
        Index("ix_population_statistics_statistical_year", "statistical_year"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    province_code: Mapped[str] = mapped_column(
        String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT")
    )
    statistical_year: Mapped[int] = mapped_column(Integer)
    population: Mapped[int] = mapped_column(BigInteger)
    area_km2: Mapped[float] = mapped_column(Numeric(12, 2))
    population_density: Mapped[float] = mapped_column(Numeric(12, 2))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
