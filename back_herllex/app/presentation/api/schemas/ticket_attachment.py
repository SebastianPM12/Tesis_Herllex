from datetime import datetime

from pydantic import BaseModel


class TicketAttachmentRead(BaseModel):
    id: int
    ticket_id: int
    usuario_id: int
    usuario: str
    nombre_original: str
    tipo_mime: str
    tamano_bytes: int
    fecha_creacion: datetime
