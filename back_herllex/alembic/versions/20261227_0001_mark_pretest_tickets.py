"""Mark imported pretest tickets as read-only historical records.

Revision ID: 20261227_0001
Revises: 20261212_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261227_0001"
down_revision = "20261212_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tickets",
        sa.Column("es_historico", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    historical = op.get_bind().scalar(
        sa.text("SELECT count(*) FROM tickets WHERE es_historico")
    )
    if historical:
        raise RuntimeError("No se puede retirar la marca histórica mientras existan tickets del pretest.")
    op.drop_column("tickets", "es_historico")
