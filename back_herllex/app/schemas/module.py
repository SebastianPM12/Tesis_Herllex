from pydantic import BaseModel, ConfigDict, Field


class ModuleBase(BaseModel):
    sistema_id: int
    nombre: str = Field(min_length=2, max_length=120)
    descripcion: str | None = None
    activo: bool = True


class ModuleCreate(BaseModel):
    nombre: str = Field(min_length=2, max_length=120)
    descripcion: str | None = None
    activo: bool = True


class ModuleUpdate(BaseModel):
    sistema_id: int | None = None
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    descripcion: str | None = None
    activo: bool | None = None


class ModuleRead(ModuleBase):
    id: int
    sistema: str | None = None

    model_config = ConfigDict(from_attributes=True)
