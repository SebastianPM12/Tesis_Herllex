from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TicketHistoryRead(BaseModel):
    id: int
    ticket_id: int
    usuario_id: int | None
    usuario: str | None
    tipo_evento: str
    descripcion: str
    valor_anterior: str | None
    valor_nuevo: str | None
    fecha: datetime

    model_config = ConfigDict(from_attributes=True)
