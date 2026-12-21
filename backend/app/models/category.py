from sqlalchemy import ARRAY, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class PoiCategory(Base):
    __tablename__ = "poi_categories"

    code: Mapped[str] = mapped_column(String(24), primary_key=True)
    name_vi: Mapped[str] = mapped_column(String(64))
    group_order: Mapped[int] = mapped_column(Integer)
    color: Mapped[str] = mapped_column(String(7))


class IndustryCategory(Base):
    __tablename__ = "industry_categories"

    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    name_vi: Mapped[str] = mapped_column(String(64))
    group_order: Mapped[int] = mapped_column(Integer)
    keywords: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
