from datetime import date

from sqlalchemy import CheckConstraint, Date, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class DataSource(Base):
    __tablename__ = "data_sources"
    __table_args__ = (
        UniqueConstraint("source_name", "statistical_year", name="uq_data_sources_name_year"),
        CheckConstraint("data_status IN ('official', 'derived', 'mock')", name="ck_data_sources_status"),
        CheckConstraint(
            "confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D')",
            name="ck_data_sources_confidence_level",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    source_name: Mapped[str] = mapped_column(String(255))
    publisher: Mapped[str] = mapped_column(String(255))
    source_url: Mapped[str] = mapped_column(Text)
    data_description: Mapped[str] = mapped_column(Text)
    statistical_year: Mapped[int] = mapped_column(Integer)
    administrative_version: Mapped[str] = mapped_column(String(32))
    license: Mapped[str | None] = mapped_column(String(64))
    file_format: Mapped[str] = mapped_column(String(32))
    collection_date: Mapped[date] = mapped_column(Date)
    data_status: Mapped[str] = mapped_column(String(16))
    notes: Mapped[str | None] = mapped_column(Text)
    confidence_level: Mapped[str | None] = mapped_column(String(1))
