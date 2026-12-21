"""roads: five road classes and the ref tag; etl run metadata

Revision ID: 0014_road_classes
Revises: 0013_company_fields
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014_road_classes"
down_revision: str | None = "0013_company_fields"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CLASS_SQL = (
    "CASE WHEN highway IN ('motorway', 'motorway_link', 'trunk', 'trunk_link') THEN 'national' "
    "WHEN highway IN ('primary', 'primary_link', 'secondary', 'secondary_link') THEN 'provincial' "
    "WHEN highway IN ('tertiary', 'tertiary_link', 'unclassified') THEN 'inter_commune' "
    "WHEN highway IN ('residential', 'living_street') THEN 'local' ELSE 'alley' END"
)
OLD_CLASS_SQL = (
    "CASE road_class WHEN 'national' THEN 'major' WHEN 'provincial' THEN 'major' WHEN 'inter_commune' THEN 'secondary' "
    "WHEN 'local' THEN 'street' ELSE 'alley' END"
)


def upgrade() -> None:
    op.drop_constraint("ck_roads_road_class", "roads", type_="check")
    op.add_column("roads", sa.Column("ref", sa.String(length=64), nullable=True))
    op.execute(f"UPDATE roads SET road_class = {CLASS_SQL}")
    op.create_check_constraint(
        "ck_roads_road_class", "roads", "road_class IN ('national', 'provincial', 'inter_commune', 'local', 'alley')"
    )
    op.add_column("etl_runs", sa.Column("dataset", sa.String(length=32), nullable=True))
    op.add_column("etl_runs", sa.Column("file_name", sa.String(length=255), nullable=True))
    op.add_column("etl_runs", sa.Column("user_email", sa.String(length=255), nullable=True))
    op.add_column("etl_runs", sa.Column("rows_ok", sa.Integer(), nullable=True))
    op.add_column("etl_runs", sa.Column("rows_failed", sa.Integer(), nullable=True))


def downgrade() -> None:
    for column in ("rows_failed", "rows_ok", "user_email", "file_name", "dataset"):
        op.drop_column("etl_runs", column)
    op.drop_constraint("ck_roads_road_class", "roads", type_="check")
    op.execute(f"UPDATE roads SET road_class = {OLD_CLASS_SQL}")
    op.drop_column("roads", "ref")
    op.create_check_constraint("ck_roads_road_class", "roads", "road_class IN ('major', 'secondary', 'street', 'alley')")
