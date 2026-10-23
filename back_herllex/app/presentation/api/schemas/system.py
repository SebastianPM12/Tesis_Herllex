from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SystemBase(BaseModel):
    nombre: str = Field(min_length=2, max_length=140)
    descripcion: str | None = None
    activo: bool = True


class SystemCreate(SystemBase):
    pass


class SystemUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=140)
    descripcion: str | None = None
    activo: bool | None = None


class SystemClientRead(BaseModel):
    asociacion_id: int
    cliente_id: int
    cliente: str
    activo: bool


class SystemRead(SystemBase):
    id: int
    fecha_creacion: datetime
    clientes: list[SystemClientRead] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
