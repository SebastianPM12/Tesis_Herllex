"""ticket supervision foundation

Revision ID: 20260928_0001
Revises: 20260901_0002
Create Date: 2026-09-28 00:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = "20260928_0001"
down_revision = "20260901_0002"
branch_labels = None
depends_on = None


def _insert_catalog_value(table_name: str, values: dict) -> None:
    bind = op.get_bind()
    table = sa.table(table_name, *(sa.column(name) for name in values))
    exists = bind.scalar(
        sa.select(sa.literal(1))
        .select_from(table)
        .where(table.c.nombre == values["nombre"])
    )
    if exists is None:
        bind.execute(sa.insert(table).values(**values))


def upgrade() -> None:
    _insert_catalog_value(
        "roles",
        {
            "nombre": "SUPERVISOR_TECNICO",
            "descripcion": "Supervisa clasificacion, prioridad y asignacion de tickets.",
        },
    )
    _insert_catalog_value(
        "categorias",
        {
            "nombre": "MEJORA",
            "descripcion": "Optimizacion de una funcionalidad existente.",
            "activo": True,
        },
    )

    op.alter_column("tickets", "modulo_id", existing_type=sa.Integer(), nullable=True)
    op.add_column("tickets", sa.Column("tecnico_sugerido_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_tickets_tecnico_sugerido_id_usuarios",
        "tickets",
        "usuarios",
        ["tecnico_sugerido_id"],
        ["id"],
    )
    op.create_index(
        "ix_tickets_tecnico_sugerido_id",
        "tickets",
        ["tecnico_sugerido_id"],
        unique=False,
    )


def downgrade() -> None:
    bind = op.get_bind()
    tickets = sa.table("tickets", sa.column("modulo_id"))
    tickets_without_module = bind.scalar(
        sa.select(sa.func.count()).select_from(tickets).where(tickets.c.modulo_id.is_(None))
    )
    if tickets_without_module:
        raise RuntimeError(
            "No se puede restaurar modulo_id como obligatorio porque existen tickets sin modulo."
        )

    op.drop_index("ix_tickets_tecnico_sugerido_id", table_name="tickets")
    op.drop_constraint(
        "fk_tickets_tecnico_sugerido_id_usuarios",
        "tickets",
        type_="foreignkey",
    )
    op.drop_column("tickets", "tecnico_sugerido_id")
    op.alter_column("tickets", "modulo_id", existing_type=sa.Integer(), nullable=False)

    # Catalog rows are preserved intentionally to avoid deleting referenced data.
