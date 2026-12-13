from datetime import datetime

from geoalchemy2 import Geometry
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class IndustrialPark(Base):
    __tablename__ = "industrial_parks"
    __table_args__ = (
        UniqueConstraint("park_code", name="uq_industrial_parks_park_code"),
        CheckConstraint("status IN ('operating', 'planned')", name="ck_industrial_parks_status"),
        CheckConstraint("area_ha > 0", name="ck_industrial_parks_area_positive"),
        CheckConstraint("occupancy IS NULL OR (occupancy >= 0 AND occupancy <= 1)", name="ck_industrial_parks_occupancy"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_industrial_parks_confidence_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    park_code: Mapped[str] = mapped_column(String(32))
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(16))
    area_ha: Mapped[float] = mapped_column(Numeric(12, 2))
    occupancy: Mapped[float | None] = mapped_column(Numeric(5, 4))
    location: Mapped[str] = mapped_column(Geometry(geometry_type="POINT", srid=4326, spatial_index=True))
    boundary: Mapped[str | None] = mapped_column(Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False))
    notes: Mapped[str | None] = mapped_column(Text)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
