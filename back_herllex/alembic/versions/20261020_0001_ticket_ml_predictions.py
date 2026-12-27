"""Persist immutable metadata for automatic ticket predictions.

Revision ID: 20261020_0001
Revises: 20261005_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261020_0001"
down_revision = "20261005_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ticket_ml_predicciones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ticket_id", sa.Integer(), sa.ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("modelo_version", sa.String(length=30), nullable=False),
        sa.Column("fecha_prediccion", sa.DateTime(), nullable=False),
        sa.Column("margenes", sa.JSON(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("ticket_ml_predicciones")
