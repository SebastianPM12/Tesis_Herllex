from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TicketMessageCreate(BaseModel):
    mensaje: str = Field(min_length=1, max_length=3000)
    es_interno: bool = False


class TicketMessageRead(BaseModel):
    id: int
    ticket_id: int
    usuario_id: int
    usuario: str
    rol: str
    mensaje: str
    es_interno: bool
    fecha: datetime

    model_config = ConfigDict(from_attributes=True)
