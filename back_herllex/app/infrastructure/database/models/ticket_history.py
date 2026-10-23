from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.time import utc_now
from app.infrastructure.database.database import Base


class TicketHistory(Base):
    __tablename__ = "ticket_historial"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(
    ForeignKey("tickets.id", ondelete="CASCADE"),
    nullable=False,
    index=True,
)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), nullable=True, index=True)
    tipo_evento: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    descripcion: Mapped[str | None] = mapped_column(Text, nullable=True)
    valor_anterior: Mapped[str | None] = mapped_column(Text, nullable=True)
    valor_nuevo: Mapped[str | None] = mapped_column(Text, nullable=True)
    fecha: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False, index=True)

    ticket: Mapped["Ticket"] = relationship(back_populates="historial")
    usuario: Mapped["User | None"] = relationship(back_populates="historial")
