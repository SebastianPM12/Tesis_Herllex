"""add private ticket attachments

Revision ID: 20260930_0001
Revises: 20260929_0002
Create Date: 2026-09-30 00:10:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260930_0001"
down_revision = "20260929_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    ticket_count_before = bind.scalar(sa.text("SELECT COUNT(*) FROM tickets"))

    op.create_table(
        "ticket_adjuntos",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ticket_id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("nombre_original", sa.String(length=255), nullable=False),
        sa.Column("nombre_interno", sa.String(length=80), nullable=False),
        sa.Column("clave_almacenamiento", sa.String(length=500), nullable=False),
        sa.Column("tipo_mime", sa.String(length=150), nullable=False),
        sa.Column("tamano_bytes", sa.BigInteger(), nullable=False),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.ForeignKeyConstraint(["ticket_id"], ["tickets.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nombre_interno"),
        sa.UniqueConstraint("clave_almacenamiento"),
    )
    op.create_index("ix_ticket_adjuntos_ticket_id", "ticket_adjuntos", ["ticket_id"], unique=False)
    op.create_index("ix_ticket_adjuntos_usuario_id", "ticket_adjuntos", ["usuario_id"], unique=False)

    ticket_count_after = bind.scalar(sa.text("SELECT COUNT(*) FROM tickets"))
    if ticket_count_after != ticket_count_before:
        raise RuntimeError("La migracion de adjuntos altero la cantidad de tickets.")


def downgrade() -> None:
    op.drop_index("ix_ticket_adjuntos_usuario_id", table_name="ticket_adjuntos")
    op.drop_index("ix_ticket_adjuntos_ticket_id", table_name="ticket_adjuntos")
    op.drop_table("ticket_adjuntos")
