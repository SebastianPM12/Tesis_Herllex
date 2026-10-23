from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.presentation.api.schemas.user import UserRead


class LoginRequest(BaseModel):
    correo: EmailStr
    contrasena: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class ProfileUpdateRequest(BaseModel):
    nombres: str | None = Field(default=None, min_length=2, max_length=100)
    apellidos: str | None = Field(default=None, min_length=2, max_length=100)
    correo: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=30)

    model_config = ConfigDict(extra="forbid")

    @field_validator("nombres", "apellidos", mode="before")
    @classmethod
    def trim_required_text(cls, value: str | None) -> str | None:
        if value is None:
            return value
        return value.strip()

    @field_validator("correo", mode="before")
    @classmethod
    def trim_email(cls, value: str | None) -> str | None:
        if value is None:
            return value
        return value.strip().lower()

    @field_validator("telefono", mode="before")
    @classmethod
    def normalize_optional_phone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        stripped = value.strip()
        return stripped or None


class PasswordChangeRequest(BaseModel):
    contrasena_actual: str = Field(min_length=1, max_length=128)
    contrasena_nueva: str = Field(min_length=6, max_length=128)
    contrasena_nueva_confirmacion: str = Field(min_length=6, max_length=128)

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def validate_passwords(self) -> "PasswordChangeRequest":
        if self.contrasena_nueva != self.contrasena_nueva_confirmacion:
            raise ValueError("Las contrasenas no coinciden.")
        return self


class PasswordChangeResponse(BaseModel):
    detail: str

class RequiredPasswordChangeRequest(BaseModel):
    contrasena_nueva: str = Field(min_length=6, max_length=128)
    contrasena_nueva_confirmacion: str = Field(min_length=6, max_length=128)

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def validate_passwords(self) -> "RequiredPasswordChangeRequest":
        if self.contrasena_nueva != self.contrasena_nueva_confirmacion:
            raise ValueError("Las contrasenas no coinciden.")
        return self
