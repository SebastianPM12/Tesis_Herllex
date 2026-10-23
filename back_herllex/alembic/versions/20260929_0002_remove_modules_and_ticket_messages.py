"""remove modules and ticket messages

Revision ID: 20260929_0002
Revises: 20260929_0001
Create Date: 2026-09-29 00:10:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260929_0002"
down_revision = "20260929_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    ticket_count_before = bind.scalar(sa.text("SELECT COUNT(*) FROM tickets"))

    op.drop_index("ix_tickets_modulo_id", table_name="tickets")
    op.drop_constraint("tickets_modulo_id_fkey", "tickets", type_="foreignkey")
    op.drop_column("tickets", "modulo_id")

    op.drop_index("ix_modulos_sistema_id", table_name="modulos")
    op.drop_index("ix_modulos_nombre", table_name="modulos")
    op.drop_table("modulos")

    op.drop_index("ix_ticket_mensajes_usuario_id", table_name="ticket_mensajes")
    op.drop_index("ix_ticket_mensajes_ticket_id", table_name="ticket_mensajes")
    op.drop_index("ix_ticket_mensajes_fecha", table_name="ticket_mensajes")
    op.drop_table("ticket_mensajes")

    ticket_count_after = bind.scalar(sa.text("SELECT COUNT(*) FROM tickets"))
    if ticket_count_after != ticket_count_before:
        raise RuntimeError("La limpieza de modulos/mensajes altero la cantidad de tickets.")


def downgrade() -> None:
    op.create_table(
        "modulos",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sistema_id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=150), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.ForeignKeyConstraint(
            ["sistema_id"],
            ["sistemas.id"],
            name="modulos_sistema_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="modulos_pkey"),
    )
    op.create_index("ix_modulos_nombre", "modulos", ["nombre"], unique=False)
    op.create_index("ix_modulos_sistema_id", "modulos", ["sistema_id"], unique=False)

    op.add_column("tickets", sa.Column("modulo_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "tickets_modulo_id_fkey",
        "tickets",
        "modulos",
        ["modulo_id"],
        ["id"],
    )
    op.create_index("ix_tickets_modulo_id", "tickets", ["modulo_id"], unique=False)

    op.create_table(
        "ticket_mensajes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ticket_id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("es_interno", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "fecha",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.ForeignKeyConstraint(
            ["ticket_id"],
            ["tickets.id"],
            name="ticket_mensajes_ticket_id_fkey",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["usuarios.id"],
            name="ticket_mensajes_usuario_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="ticket_mensajes_pkey"),
    )
    op.create_index("ix_ticket_mensajes_fecha", "ticket_mensajes", ["fecha"], unique=False)
    op.create_index("ix_ticket_mensajes_ticket_id", "ticket_mensajes", ["ticket_id"], unique=False)
    op.create_index("ix_ticket_mensajes_usuario_id", "ticket_mensajes", ["usuario_id"], unique=False)
