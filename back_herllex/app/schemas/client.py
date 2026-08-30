from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ClientBase(BaseModel):
    razon_social: str = Field(min_length=2, max_length=160)
    ruc: str = Field(min_length=8, max_length=20)
    correo: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=40)
    direccion: str | None = Field(default=None, max_length=255)
    activo: bool = True


class ClientCreate(ClientBase):
    pass


class ClientUpdate(BaseModel):
    razon_social: str | None = Field(default=None, min_length=2, max_length=160)
    ruc: str | None = Field(default=None, min_length=8, max_length=20)
    correo: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=40)
    direccion: str | None = Field(default=None, max_length=255)
    activo: bool | None = None


class ClientRead(ClientBase):
    id: int
    fecha_creacion: datetime

    model_config = ConfigDict(from_attributes=True)
