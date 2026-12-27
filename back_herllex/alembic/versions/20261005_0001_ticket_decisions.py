"""Persist customer decisions without changing historical tickets.

Revision ID: 20261005_0001
Revises: 20260930_0002
"""

from alembic import op
import sqlalchemy as sa

revision = "20261005_0001"
down_revision = "20260930_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ticket_decisiones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ticket_id", sa.Integer(), sa.ForeignKey("tickets.id"), nullable=False),
        sa.Column("usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id"), nullable=True),
        sa.Column("decision", sa.String(length=30), nullable=False),
        sa.Column("motivo", sa.Text(), nullable=True),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.CheckConstraint("decision IN ('CONFORME', 'NO_CONFORME', 'CIERRE_AUTOMATICO')", name="ck_ticket_decision_tipo"),
    )
    op.create_index("ix_ticket_decisiones_ticket_id", "ticket_decisiones", ["ticket_id"])


def downgrade() -> None:
    op.drop_index("ix_ticket_decisiones_ticket_id", table_name="ticket_decisiones")
    op.drop_table("ticket_decisiones")
