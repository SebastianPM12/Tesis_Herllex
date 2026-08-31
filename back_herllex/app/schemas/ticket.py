from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.ticket_history import TicketHistoryRead
from app.schemas.ticket_message import TicketMessageRead


class TicketCreate(BaseModel):
    sistema_id: int
    modulo_id: int
    titulo: str = Field(min_length=3, max_length=180)
    descripcion: str = Field(min_length=5, max_length=5000)


class TicketListItem(BaseModel):
    id: int
    codigo: str
    cliente_id: int
    cliente: str
    usuario_creador_id: int
    usuario_creador: str
    sistema_id: int
    sistema: str
    modulo_id: int
    modulo: str
    titulo: str
    descripcion: str
    categoria_predicha_id: int | None
    categoria_predicha: str | None
    categoria_final_id: int | None
    categoria_final: str | None
    confianza_clasificacion: float | None
    prioridad_sugerida_id: int | None
    prioridad_sugerida: str | None
    prioridad_final_id: int | None
    prioridad_final: str | None
    area_sugerida: str | None
    tecnico_asignado_id: int | None
    tecnico: str | None
    estado_id: int
    estado: str
    solucion: str | None
    fecha_creacion: datetime
    fecha_clasificacion: datetime | None
    fecha_asignacion: datetime | None
    fecha_primera_respuesta: datetime | None
    fecha_resolucion: datetime | None
    fecha_cierre: datetime | None
    fecha_actualizacion: datetime


class TicketListResponse(BaseModel):
    items: list[TicketListItem]
    total: int
    page: int
    page_size: int
    pages: int


class TicketDetail(TicketListItem):
    historial: list[TicketHistoryRead]
    mensajes: list[TicketMessageRead]


class TicketAssignmentUpdate(BaseModel):
    tecnico_asignado_id: int


class TicketStatusUpdate(BaseModel):
    estado_id: int | None = None
    estado: str | None = None
    solucion: str | None = Field(default=None, max_length=5000)


class TicketClassificationUpdate(BaseModel):
    categoria_final_id: int


class TicketPriorityUpdate(BaseModel):
    prioridad_final_id: int
