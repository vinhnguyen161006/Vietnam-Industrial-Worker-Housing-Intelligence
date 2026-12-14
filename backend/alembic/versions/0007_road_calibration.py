"""road calibration: measured road-to-straight-line distance factor per province

Revision ID: 0007_road_calibration
Revises: 0006_users
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_road_calibration"
down_revision: str | None = "0006_users"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "road_calibration",
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("k_median", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("k_p25", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("k_p75", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("sample_size", sa.Integer(), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("province_code", name="pk_road_calibration"),
        sa.CheckConstraint("k_median >= 1 AND k_median <= 3", name="ck_road_calibration_k_median"),
        sa.CheckConstraint("k_p25 >= 1 AND k_p25 <= 3 AND k_p75 >= 1 AND k_p75 <= 3", name="ck_road_calibration_k_range"),
        sa.CheckConstraint("sample_size > 0", name="ck_road_calibration_sample_size"),
        sa.CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_road_calibration_confidence_level"),
    )


def downgrade() -> None:
    op.drop_table("road_calibration")
