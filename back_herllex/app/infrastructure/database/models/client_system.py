from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.time import utc_now
from app.infrastructure.database.database import Base


class ClientSystem(Base):
    __tablename__ = "cliente_sistemas"
    __table_args__ = (
        UniqueConstraint("cliente_id", "sistema_id", name="uq_cliente_sistemas_cliente_sistema"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    cliente_id: Mapped[int] = mapped_column(
        ForeignKey("clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sistema_id: Mapped[int] = mapped_column(
        ForeignKey("sistemas.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False)

    cliente: Mapped["Client"] = relationship(back_populates="sistema_asociaciones")
    sistema: Mapped["System"] = relationship(back_populates="cliente_asociaciones")
