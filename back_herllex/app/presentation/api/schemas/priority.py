from pydantic import BaseModel, ConfigDict


class PriorityRead(BaseModel):
    id: int
    nombre: str
    nivel: int

    model_config = ConfigDict(from_attributes=True)
