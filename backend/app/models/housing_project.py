from datetime import datetime

from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class HousingProject(Base):
    __tablename__ = "housing_projects"
    __table_args__ = (
        UniqueConstraint("project_code", name="uq_housing_projects_project_code"),
        CheckConstraint("status IN ('planned', 'under_construction', 'operating')", name="ck_housing_projects_status"),
        CheckConstraint("units > 0", name="ck_housing_projects_units_positive"),
        CheckConstraint("rent_vnd_month IS NULL OR rent_vnd_month > 0", name="ck_housing_projects_rent_positive"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_housing_projects_confidence_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_code: Mapped[str] = mapped_column(String(32))
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    commune_code: Mapped[str | None] = mapped_column(String(5), ForeignKey("communes.commune_code", ondelete="SET NULL"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    units: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24))
    rent_vnd_month: Mapped[int | None] = mapped_column(BigInteger)
    location: Mapped[str] = mapped_column(Geometry(geometry_type="POINT", srid=4326, spatial_index=True))
    notes: Mapped[str | None] = mapped_column(Text)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
