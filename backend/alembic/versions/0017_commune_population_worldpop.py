"""keep the WorldPop estimate beside the official commune population

Revision ID: 0017_population_worldpop
Revises: 0016_housing_extension
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0017_population_worldpop"
down_revision: str | None = "0016_housing_extension"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("communes", sa.Column("population_worldpop", sa.BigInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("communes", "population_worldpop")
