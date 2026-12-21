from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "VIWHI API"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://viwhi:viwhi@localhost:5433/viwhi"
    cors_origins: str = "http://localhost:5173"
    google_client_id: str = ""
    jwt_secret: str = ""
    jwt_ttl_hours: int = 168
    wemap_access_token: str = ""
    focus_province: str = "75"
    admin_emails: str = ""

    @property
    def admin_email_list(self) -> list[str]:
        return [email.strip().lower() for email in self.admin_emails.split(",") if email.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
