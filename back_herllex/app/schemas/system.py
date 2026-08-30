from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SystemBase(BaseModel):
    cliente_id: int
    nombre: str = Field(min_length=2, max_length=140)
    descripcion: str | None = None
    activo: bool = True


class SystemCreate(SystemBase):
    pass


class SystemUpdate(BaseModel):
    cliente_id: int | None = None
    nombre: str | None = Field(default=None, min_length=2, max_length=140)
    descripcion: str | None = None
    activo: bool | None = None


class SystemRead(SystemBase):
    id: int
    fecha_creacion: datetime
    cliente: str | None = None

    model_config = ConfigDict(from_attributes=True)
