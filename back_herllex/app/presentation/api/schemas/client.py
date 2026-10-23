from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def normalize_ruc(value: str | None) -> str | None:
    if value is None:
        return value
    if isinstance(value, str):
        return value.strip()
    return value


class ClientBase(BaseModel):
    razon_social: str = Field(min_length=2, max_length=160)
    ruc: str = Field(min_length=8, max_length=20)
    correo: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=40)
    direccion: str | None = Field(default=None, max_length=255)
    activo: bool = True

    @field_validator("ruc", mode="before")
    @classmethod
    def trim_ruc(cls, value: str | None) -> str | None:
        return normalize_ruc(value)


class ClientCreate(ClientBase):
    pass


class ClientUpdate(BaseModel):
    razon_social: str | None = Field(default=None, min_length=2, max_length=160)
    ruc: str | None = Field(default=None, min_length=8, max_length=20)
    correo: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=40)
    direccion: str | None = Field(default=None, max_length=255)
    activo: bool | None = None

    @field_validator("ruc", mode="before")
    @classmethod
    def trim_ruc(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("El RUC es obligatorio.")
        return normalize_ruc(value)


class ClientRead(ClientBase):
    id: int
    fecha_creacion: datetime

    model_config = ConfigDict(from_attributes=True)
