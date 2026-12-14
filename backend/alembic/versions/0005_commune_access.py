"""commune access: distances from communes to industrial parks

Revision ID: 0005_commune_access
Revises: 0004_parks_housing
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_commune_access"
down_revision: str | None = "0004_parks_housing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "commune_access",
        sa.Column("commune_code", sa.String(length=5), nullable=False),
        sa.Column("park_code", sa.String(length=32), nullable=False),
        sa.Column("metres", sa.Numeric(precision=12, scale=1), nullable=False),
        sa.ForeignKeyConstraint(["commune_code"], ["communes.commune_code"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["park_code"], ["industrial_parks.park_code"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("commune_code", "park_code", name="pk_commune_access"),
        sa.CheckConstraint("metres >= 0", name="ck_commune_access_metres"),
    )
    op.create_index("ix_commune_access_park_code", "commune_access", ["park_code"])


def downgrade() -> None:
    op.drop_index("ix_commune_access_park_code", table_name="commune_access")
    op.drop_table("commune_access")
