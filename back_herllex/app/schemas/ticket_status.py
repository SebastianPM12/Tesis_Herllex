from pydantic import BaseModel, ConfigDict


class TicketStatusRead(BaseModel):
    id: int
    nombre: str
    orden: int

    model_config = ConfigDict(from_attributes=True)
