from sqlalchemy import CheckConstraint, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class RoadCalibration(Base):
    __tablename__ = "road_calibration"
    __table_args__ = (
        CheckConstraint("k_median >= 1 AND k_median <= 3", name="ck_road_calibration_k_median"),
        CheckConstraint("k_p25 >= 1 AND k_p25 <= 3 AND k_p75 >= 1 AND k_p75 <= 3", name="ck_road_calibration_k_range"),
        CheckConstraint("sample_size > 0", name="ck_road_calibration_sample_size"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_road_calibration_confidence_level"),
    )

    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), primary_key=True)
    k_median: Mapped[float] = mapped_column(Numeric(6, 3))
    k_p25: Mapped[float] = mapped_column(Numeric(6, 3))
    k_p75: Mapped[float] = mapped_column(Numeric(6, 3))
    sample_size: Mapped[int] = mapped_column(Integer)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
