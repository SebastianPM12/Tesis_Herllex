from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserBase(BaseModel):
    cliente_id: int | None = None
    rol_id: int
    nombres: str = Field(min_length=2, max_length=100)
    apellidos: str = Field(min_length=2, max_length=120)
    correo: EmailStr
    telefono: str | None = Field(default=None, max_length=40)
    activo: bool = True


class UserCreate(UserBase):
    contrasena: str = Field(min_length=6, max_length=128)


class UserUpdate(BaseModel):
    cliente_id: int | None = None
    rol_id: int | None = None
    nombres: str | None = Field(default=None, min_length=2, max_length=100)
    apellidos: str | None = Field(default=None, min_length=2, max_length=120)
    correo: EmailStr | None = None
    contrasena: str | None = Field(default=None, min_length=6, max_length=128)
    telefono: str | None = Field(default=None, max_length=40)
    activo: bool | None = None


class UserRead(BaseModel):
    id: int
    cliente_id: int | None
    rol_id: int
    rol: str
    nombres: str
    apellidos: str
    nombre: str
    correo: EmailStr
    telefono: str | None
    activo: bool
    fecha_creacion: datetime
    fecha_actualizacion: datetime

    model_config = ConfigDict(from_attributes=True)
