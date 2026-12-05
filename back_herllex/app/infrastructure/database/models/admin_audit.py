from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.database.database import Base
from app.infrastructure.time import utc_now


class AdminAudit(Base):
    __tablename__ = "auditoria_administrativa"
    __table_args__ = (
        Index("ix_auditoria_administrativa_recurso", "recurso", "recurso_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), nullable=False, index=True)
    accion: Mapped[str] = mapped_column(String(40), nullable=False)
    recurso: Mapped[str] = mapped_column(String(40), nullable=False)
    recurso_id: Mapped[int] = mapped_column(Integer, nullable=False)
    antes: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    despues: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    fecha: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False, index=True)

    actor: Mapped["User"] = relationship()
