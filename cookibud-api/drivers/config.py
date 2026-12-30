"""Configuration settings for the Cookibud API."""

import os
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings for fastAPI"""

    secret_key: str = "secret"  # Used to decode and encode JWT
    algorithm: str = "HS256"
    adapter: str = "in_memory"
    mongo_uri: str = "mongodb://localhost:27017/"
    uploads_dir: str = "static/uploads"
    google_service_account_file: str | None = None
    google_service_account_json: str | None = None

    _secrets_dir = "/run/secrets" if os.path.exists("/run/secrets") else ".secrets"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        secrets_dir=_secrets_dir,
        extra="ignore",
    )


settings = Settings()
