from pydantic import BaseModel, ConfigDict


class RoleRead(BaseModel):
    id: int
    nombre: str
    descripcion: str | None

    model_config = ConfigDict(from_attributes=True)
