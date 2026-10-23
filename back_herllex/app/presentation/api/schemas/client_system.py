from datetime import datetime

from pydantic import BaseModel


class ClientSystemCreate(BaseModel):
    cliente_id: int
    sistema_id: int
    activo: bool = True


class ClientSystemUpdate(BaseModel):
    activo: bool


class ClientSystemRead(BaseModel):
    id: int
    cliente_id: int
    cliente: str
    sistema_id: int
    sistema: str
    activo: bool
    fecha_creacion: datetime
