from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "Herlles Support API"
    api_prefix: str = "/api"
    database_url: str = "postgresql+psycopg://postgres:CAMBIAR_PASSWORD@localhost:5432/herlles_support"
    jwt_secret_key: str = "CAMBIAR_SECRET"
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
    )


settings = Settings()
