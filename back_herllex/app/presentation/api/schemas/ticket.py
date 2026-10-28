from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.presentation.api.schemas.ticket_history import TicketHistoryRead


class TicketCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sistema_id: int
    titulo: str = Field(min_length=3, max_length=180)
    descripcion: str = Field(min_length=5, max_length=5000)
    cliente_id: int | None = None


class TicketListItem(BaseModel):
    id: int
    codigo: str
    cliente_id: int
    cliente: str
    usuario_creador_id: int
    usuario_creador: str
    sistema_id: int
    sistema: str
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
    tecnico_sugerido_id: int | None
    tecnico_sugerido: str | None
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
    conformidad_corregible_hasta: datetime | None = None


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


class TicketMlReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    categoria_final_id: int = Field(gt=0)
    prioridad_final_id: int = Field(gt=0)
    tecnico_asignado_id: int = Field(gt=0)


class TicketMlReviewRead(BaseModel):
    id: int
    ticket_id: int
    supervisor_id: int
    supervisor_nombre: str
    resultado: str
    categoria_anterior_id: int | None
    categoria_anterior_nombre: str | None
    categoria_final_id: int
    categoria_final_nombre: str
    prioridad_anterior_id: int | None
    prioridad_anterior_nombre: str | None
    prioridad_final_id: int
    prioridad_final_nombre: str
    tecnico_anterior_id: int | None
    tecnico_anterior_nombre: str | None
    tecnico_final_id: int
    tecnico_final_nombre: str
    fecha: datetime


class TicketNoConformity(BaseModel):
    model_config = ConfigDict(extra="forbid")
    motivo: str = Field(min_length=1, max_length=5000)
