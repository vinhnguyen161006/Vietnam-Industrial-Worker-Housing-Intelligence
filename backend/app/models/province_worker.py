from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class ProvinceWorker(Base):
    __tablename__ = "province_workers"
    __table_args__ = (
        UniqueConstraint("province_code", "year", "source_id", name="uq_province_workers_key"),
        CheckConstraint("workers > 0", name="ck_province_workers_positive"),
        CheckConstraint(
            "out_of_province_share IS NULL OR (out_of_province_share >= 0 AND out_of_province_share <= 1)",
            name="ck_province_workers_share",
        ),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_province_workers_confidence_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    year: Mapped[int] = mapped_column(Integer)
    workers: Mapped[int] = mapped_column(BigInteger)
    out_of_province_share: Mapped[float | None] = mapped_column(Numeric(5, 4))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
