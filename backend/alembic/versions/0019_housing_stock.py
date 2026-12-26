"""province-level housing stock figures: rental rooms, social housing occupants, own-home share

Revision ID: 0019_housing_stock
Revises: 0018_drop_confidence_level
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0019_housing_stock"
down_revision: str | None = "0018_drop_confidence_level"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CATEGORIES = ("rental_rooms", "rental_room_places", "social_housing_persons", "own_home_share", "social_housing_units_completed", "social_housing_unmet")


def upgrade() -> None:
    op.create_table(
        "housing_stock",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("province_code", sa.String(2), sa.ForeignKey("provinces.province_code", ondelete="RESTRICT"), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("value", sa.Numeric(14, 4), nullable=False),
        sa.Column("unit", sa.String(20), nullable=False),
        sa.Column("source_id", sa.Integer(), sa.ForeignKey("data_sources.id", ondelete="RESTRICT"), nullable=False),
        sa.UniqueConstraint("province_code", "category", "year", "source_id", name="uq_housing_stock_key"),
        sa.CheckConstraint("value >= 0", name="ck_housing_stock_value"),
        sa.CheckConstraint("category IN (" + ", ".join(f"'{name}'" for name in CATEGORIES) + ")", name="ck_housing_stock_category"),
    )
    op.create_index("ix_housing_stock_province_code", "housing_stock", ["province_code"])


def downgrade() -> None:
    op.drop_index("ix_housing_stock_province_code", table_name="housing_stock")
    op.drop_table("housing_stock")
