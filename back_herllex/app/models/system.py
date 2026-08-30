from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utc_now
from app.database.database import Base


class System(Base):
    __tablename__ = "sistemas"

    id: Mapped[int] = mapped_column(primary_key=True)
    cliente_id: Mapped[int] = mapped_column(ForeignKey("clientes.id"), nullable=False, index=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    descripcion: Mapped[str | None] = mapped_column(Text, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False)

    cliente: Mapped["Client"] = relationship(back_populates="sistemas")
    modulos: Mapped[list["Module"]] = relationship(back_populates="sistema")
    tickets: Mapped[list["Ticket"]] = relationship(back_populates="sistema")
