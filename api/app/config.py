from functools import cached_property

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

# Bump when the privacy policy changes; users are then asked to accept it again.
# web/src/lib/config.ts holds the same value, and a test keeps them equal.
PRIVACY_POLICY_VERSION = "draft-1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    supabase_url: str
    supabase_secret_key: SecretStr
    allowed_origins: str
    rate_limit_per_minute: int = 120
    environment: str = "development"

    @cached_property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def auth_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"
