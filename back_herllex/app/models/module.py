from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.database import Base


class Module(Base):
    __tablename__ = "modulos"

    id: Mapped[int] = mapped_column(primary_key=True)
    sistema_id: Mapped[int] = mapped_column(ForeignKey("sistemas.id"), nullable=False, index=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    descripcion: Mapped[str | None] = mapped_column(Text, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    sistema: Mapped["System"] = relationship(back_populates="modulos")
    tickets: Mapped[list["Ticket"]] = relationship(back_populates="modulo")
