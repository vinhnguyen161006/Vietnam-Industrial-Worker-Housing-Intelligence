"""drop the confidence grade columns; the sources keep their names and dates

Revision ID: 0018_drop_confidence_level
Revises: 0017_population_worldpop
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0018_drop_confidence_level"
down_revision: str | None = "0017_population_worldpop"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "data_sources",
    "communes",
    "industrial_parks",
    "roads",
    "pois",
    "companies",
    "wemap_pois",
    "housing_projects",
    "rental_prices",
    "province_workers",
    "road_calibration",
)


def upgrade() -> None:
    for table in TABLES:
        op.drop_column(table, "confidence_level")


def downgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("confidence_level", sa.String(1), nullable=True))
