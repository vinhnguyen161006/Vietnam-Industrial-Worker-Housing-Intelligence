"""road_edges.name: street name or route number of every road graph edge

Revision ID: 0022_road_edge_name
Revises: 0021_grid_cells
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0022_road_edge_name"
down_revision: str | None = "0021_grid_cells"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("road_edges", sa.Column("name", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("road_edges", "name")
