from pydantic import BaseModel, ConfigDict


class CategoryRead(BaseModel):
    id: int
    nombre: str
    descripcion: str | None
    activo: bool

    model_config = ConfigDict(from_attributes=True)
