from datetime import date

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class RentalPrice(Base):
    __tablename__ = "rental_prices"
    __table_args__ = (
        UniqueConstraint("province_code", "unit_type", "effective_date", "source_id", name="uq_rental_prices_key"),
        CheckConstraint("min_vnd > 0 AND max_vnd >= min_vnd", name="ck_rental_prices_range"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_rental_prices_confidence_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    unit_type: Mapped[str] = mapped_column(String(32))
    min_vnd: Mapped[int] = mapped_column(BigInteger)
    max_vnd: Mapped[int] = mapped_column(BigInteger)
    effective_date: Mapped[date] = mapped_column(Date)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
