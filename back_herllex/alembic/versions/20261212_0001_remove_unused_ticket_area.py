"""Remove the unused ticket area after checking that no historical value exists.

Revision ID: 20261212_0001
Revises: 20261204_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261212_0001"
down_revision = "20261204_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    populated = op.get_bind().scalar(
        sa.text("SELECT count(*) FROM tickets WHERE area_sugerida IS NOT NULL")
    )
    if populated:
        raise RuntimeError(
            "No se puede eliminar tickets.area_sugerida: existen valores historicos."
        )
    op.drop_column("tickets", "area_sugerida")


def downgrade() -> None:
    op.add_column("tickets", sa.Column("area_sugerida", sa.String(length=100), nullable=True))
