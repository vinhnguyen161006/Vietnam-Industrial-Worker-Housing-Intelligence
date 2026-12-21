from datetime import datetime

from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Commune(Base):
    __tablename__ = "communes"
    __table_args__ = (
        UniqueConstraint("commune_code", name="uq_communes_commune_code"),
        CheckConstraint("unit_type IN ('commune', 'ward', 'special_zone')", name="ck_communes_unit_type"),
        CheckConstraint(
            "confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D')",
            name="ck_communes_confidence_level",
        ),
        CheckConstraint(
            "population IS NULL OR population > 0",
            name="ck_communes_population_positive",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    commune_code: Mapped[str] = mapped_column(String(5))
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    commune_name: Mapped[str] = mapped_column(String(255))
    commune_name_en: Mapped[str] = mapped_column(String(255))
    unit_type: Mapped[str] = mapped_column(String(16))
    administrative_version: Mapped[str] = mapped_column(String(16))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=True))
    gis_area_km2: Mapped[float] = mapped_column(Numeric(12, 2))
    population: Mapped[int | None] = mapped_column(BigInteger)
    population_year: Mapped[int | None] = mapped_column(Integer)
    population_worldpop: Mapped[int | None] = mapped_column(BigInteger)
    population_source_id: Mapped[int | None] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    geometry_source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str | None] = mapped_column(String(1))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
