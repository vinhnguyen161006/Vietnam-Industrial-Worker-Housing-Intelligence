from sqlalchemy import CheckConstraint, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base

HOUSING_STOCK_CATEGORIES = ("rental_rooms", "rental_room_places", "social_housing_persons", "own_home_share", "social_housing_units_completed", "social_housing_unmet")


class HousingStock(Base):
    __tablename__ = "housing_stock"
    __table_args__ = (
        UniqueConstraint("province_code", "category", "year", "source_id", name="uq_housing_stock_key"),
        CheckConstraint("value >= 0", name="ck_housing_stock_value"),
        CheckConstraint(
            "category IN (" + ", ".join(f"'{name}'" for name in HOUSING_STOCK_CATEGORIES) + ")",
            name="ck_housing_stock_category",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    province_code: Mapped[str] = mapped_column(String(2), ForeignKey("provinces.province_code", ondelete="RESTRICT"), index=True)
    category: Mapped[str] = mapped_column(String(40))
    year: Mapped[int] = mapped_column(Integer)
    value: Mapped[float] = mapped_column(Numeric(14, 4))
    unit: Mapped[str] = mapped_column(String(20))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
