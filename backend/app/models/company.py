from datetime import date

from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Company(Base):
    __tablename__ = "companies"
    __table_args__ = (
        CheckConstraint("origin IN ('manual', 'osm')", name="ck_companies_origin"),
        CheckConstraint("location_precision IN ('exact', 'address', 'park')", name="ck_companies_location_precision"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_companies_confidence_level"),
        Index("ix_companies_park_code", "park_code"),
        Index("ix_companies_commune_code", "commune_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    industry: Mapped[str | None] = mapped_column(String(255))
    address: Mapped[str | None] = mapped_column(Text)
    park_code: Mapped[str | None] = mapped_column(String(32))
    commune_code: Mapped[str | None] = mapped_column(String(5))
    origin: Mapped[str] = mapped_column(String(8))
    osm_type: Mapped[str | None] = mapped_column(String(8))
    osm_id: Mapped[int | None] = mapped_column(BigInteger)
    location_precision: Mapped[str] = mapped_column(String(8))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="POINT", srid=4326, spatial_index=True))
    source_url: Mapped[str] = mapped_column(Text)
    access_date: Mapped[date] = mapped_column(Date)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
