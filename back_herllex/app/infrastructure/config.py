from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "Herlles Support API"
    api_prefix: str = "/api"
    database_url: str = "postgresql+psycopg://postgres:CAMBIAR_PASSWORD@localhost:5432/herlles_support"
    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    frontend_url: str = "http://localhost:5173"
    environment: str = "development"
    attachment_storage_path: Path = BASE_DIR / "storage" / "tickets"
    attachment_max_size_bytes: int = 10 * 1024 * 1024

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_jwt_secret_key(cls, value: str) -> str:
        if (
            len(value) < 32
            or value != value.strip()
            or any(character.isspace() for character in value)
            or len(set(value)) < 12
            or value.upper().startswith(("CAMBIAR", "REEMPLAZAR", "CHANGE_ME"))
        ):
            raise ValueError("JWT_SECRET_KEY debe ser una clave aleatoria de al menos 32 caracteres, sin espacios ni valores de ejemplo.")
        return value


settings = Settings()
