from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "EZapply API"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"])

    secret_key: str = "dev-insecure-secret-change-me-before-production-0000000000000000"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    rate_limit_requests: int = 120
    rate_limit_window_seconds: int = 60
    max_request_body_bytes: int = 10 * 1024 * 1024

    database_url: str = "postgresql+asyncpg://ezapply:ezapply@localhost:5432/ezapply"
    database_url_sync: str = "postgresql+psycopg://ezapply:ezapply@localhost:5432/ezapply"

    upload_dir: str = "./uploads"
    max_upload_bytes: int = 5 * 1024 * 1024

    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    ai_timeout_seconds: float = 20.0
    ai_max_retries: int = 2


@lru_cache
def get_settings() -> Settings:
    return Settings()
