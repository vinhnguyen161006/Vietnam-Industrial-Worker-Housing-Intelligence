from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class DataQuality(Base):
    __tablename__ = "data_quality"
    __table_args__ = (
        UniqueConstraint("check_name", "scope", name="uq_data_quality_check_scope"),
        CheckConstraint("status IN ('pass', 'warn', 'fail')", name="ck_data_quality_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    check_name: Mapped[str] = mapped_column(String(64))
    scope: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(8))
    observed: Mapped[float | None] = mapped_column(Numeric(16, 4))
    expected: Mapped[float | None] = mapped_column(Numeric(16, 4))
    threshold: Mapped[float | None] = mapped_column(Numeric(8, 4))
    message: Mapped[str] = mapped_column(Text)
    run_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
