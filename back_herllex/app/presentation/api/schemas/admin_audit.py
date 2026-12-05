from datetime import datetime
from typing import Any

from pydantic import BaseModel


class AdminAuditRead(BaseModel):
    id: int
    actor_id: int
    actor_nombre: str
    accion: str
    recurso: str
    recurso_id: int
    antes: dict[str, Any] | None
    despues: dict[str, Any] | None
    fecha: datetime


class AdminAuditPage(BaseModel):
    items: list[AdminAuditRead]
    total: int
    page: int
    page_size: int
