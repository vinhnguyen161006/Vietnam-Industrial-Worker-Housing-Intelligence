from datetime import datetime

from geoalchemy2 import Geometry
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Province(Base):
    __tablename__ = "provinces"
    __table_args__ = (
        CheckConstraint("unit_type IN ('province', 'city')", name="ck_provinces_unit_type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    province_code: Mapped[str] = mapped_column(String(2), unique=True)
    province_name: Mapped[str] = mapped_column(String(255))
    province_name_en: Mapped[str] = mapped_column(String(255))
    unit_type: Mapped[str] = mapped_column(String(16))
    administrative_version: Mapped[str] = mapped_column(String(16))
    geometry: Mapped[str] = mapped_column(
        Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=True),
    )
    geometry_source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
