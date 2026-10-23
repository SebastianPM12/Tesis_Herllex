from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationRead(BaseModel):
    id: int
    usuario_id: int
    ticket_id: int | None
    tipo: str
    titulo: str
    mensaje: str
    leida: bool
    fecha_creacion: datetime
    fecha_lectura: datetime | None

    model_config = ConfigDict(from_attributes=True)
