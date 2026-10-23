from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.time import utc_now
from app.infrastructure.database.database import Base


class TicketAttachment(Base):
    __tablename__ = "ticket_adjuntos"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False, index=True)
    nombre_original: Mapped[str] = mapped_column(String(255), nullable=False)
    nombre_interno: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    clave_almacenamiento: Mapped[str] = mapped_column(String(500), nullable=False, unique=True)
    tipo_mime: Mapped[str] = mapped_column(String(150), nullable=False)
    tamano_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False)

    ticket: Mapped["Ticket"] = relationship(back_populates="adjuntos")
    usuario: Mapped["User"] = relationship(back_populates="adjuntos_subidos")
