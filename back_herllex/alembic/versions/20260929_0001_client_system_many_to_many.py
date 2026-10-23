"""client system many to many

Revision ID: 20260929_0001
Revises: 20260928_0001
Create Date: 2026-09-29 00:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260929_0001"
down_revision = "20260928_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cliente_sistemas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("cliente_id", sa.Integer(), nullable=False),
        sa.Column("sistema_id", sa.Integer(), nullable=False),
        sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "fecha_creacion",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.ForeignKeyConstraint(
            ["cliente_id"],
            ["clientes.id"],
            name="fk_cliente_sistemas_cliente_id_clientes",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["sistema_id"],
            ["sistemas.id"],
            name="fk_cliente_sistemas_sistema_id_sistemas",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_cliente_sistemas"),
        sa.UniqueConstraint(
            "cliente_id",
            "sistema_id",
            name="uq_cliente_sistemas_cliente_sistema",
        ),
    )
    op.create_index(
        "ix_cliente_sistemas_cliente_id",
        "cliente_sistemas",
        ["cliente_id"],
        unique=False,
    )
    op.create_index(
        "ix_cliente_sistemas_sistema_id",
        "cliente_sistemas",
        ["sistema_id"],
        unique=False,
    )

    bind = op.get_bind()
    bind.execute(
        sa.text(
            """
            INSERT INTO cliente_sistemas (cliente_id, sistema_id, activo, fecha_creacion)
            SELECT cliente_id, id, TRUE, fecha_creacion
            FROM sistemas
            ON CONFLICT (cliente_id, sistema_id) DO NOTHING
            """
        )
    )
    missing_associations = bind.scalar(
        sa.text(
            """
            SELECT COUNT(*)
            FROM sistemas s
            WHERE NOT EXISTS (
                SELECT 1
                FROM cliente_sistemas cs
                WHERE cs.cliente_id = s.cliente_id
                  AND cs.sistema_id = s.id
            )
            """
        )
    )
    if missing_associations:
        raise RuntimeError(
            "No se puede retirar sistemas.cliente_id: existen asociaciones sin migrar."
        )

    op.drop_index("ix_sistemas_cliente_id", table_name="sistemas")
    op.drop_constraint("sistemas_cliente_id_fkey", "sistemas", type_="foreignkey")
    op.drop_column("sistemas", "cliente_id")


def downgrade() -> None:
    bind = op.get_bind()
    invalid_systems = bind.scalar(
        sa.text(
            """
            SELECT COUNT(*)
            FROM sistemas s
            WHERE (
                SELECT COUNT(*)
                FROM cliente_sistemas cs
                WHERE cs.sistema_id = s.id
            ) <> 1
            """
        )
    )
    if invalid_systems:
        raise RuntimeError(
            "No se puede volver a 1:N: cada sistema debe tener exactamente una asociacion."
        )

    op.add_column("sistemas", sa.Column("cliente_id", sa.Integer(), nullable=True))
    bind.execute(
        sa.text(
            """
            UPDATE sistemas s
            SET cliente_id = cs.cliente_id
            FROM cliente_sistemas cs
            WHERE cs.sistema_id = s.id
            """
        )
    )
    op.alter_column("sistemas", "cliente_id", existing_type=sa.Integer(), nullable=False)
    op.create_foreign_key(
        "sistemas_cliente_id_fkey",
        "sistemas",
        "clientes",
        ["cliente_id"],
        ["id"],
    )
    op.create_index("ix_sistemas_cliente_id", "sistemas", ["cliente_id"], unique=False)
    op.drop_index("ix_cliente_sistemas_sistema_id", table_name="cliente_sistemas")
    op.drop_index("ix_cliente_sistemas_cliente_id", table_name="cliente_sistemas")
    op.drop_table("cliente_sistemas")
