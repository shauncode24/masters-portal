from functools import cached_property
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

# Bump when the privacy policy changes; users are then asked to accept it again.
# web/src/lib/config.ts holds the same value, and a test keeps them equal.
PRIVACY_POLICY_VERSION = "draft-3"
# Bump when what the Copilot sends changes; users must turn it on again.
AI_CONSENT_VERSION = "1"


# The one settings file, at the repository root. In the container there is none and
# the host's environment variables are used.
ENV_FILE = Path(__file__).parents[2] / ".env"


class Settings(BaseSettings):
    # `extra` skips the web and backup settings that share the file.
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    database_url: str
    supabase_url: str
    # Where this server reaches Supabase, when that differs from the public address
    # above. Only needed when the backend runs in a container beside local Supabase.
    supabase_internal_url: str = ""
    supabase_secret_key: SecretStr
    allowed_origins: str
    rate_limit_per_minute: int = 120
    environment: str = "development"
    # 32 random bytes, base64. Encrypts passport number and date of birth: losing it loses them.
    field_encryption_key: SecretStr
    upload_limit_mb: int = 20
    storage_quota_mb: int = 500
    tesseract_cmd: str = "tesseract"
    # Free, no key. Only currency codes and dates are ever sent to it.
    frankfurter_url: str = "https://api.frankfurter.dev/v2"
    templates_dir: Path = Path(__file__).parents[1] / "templates"
    # Email reminders. Leave the host empty to switch them off.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from: str = "departure@localhost"
    smtp_starttls: bool = True
    # AI Copilot, on Groq's free plan only. An empty key switches the AI off.
    groq_api_key: SecretStr = SecretStr("")
    groq_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "openai/gpt-oss-120b"
    # Tried once when the first model is rate limited.
    groq_fallback_model: str = "openai/gpt-oss-20b"
    # Requests per user per day; one answer can take up to three.
    ai_daily_limit: int = 60
    ai_max_output_tokens: int = 900
    # For a host with no separate worker: run the job worker inside the API process.
    run_worker: bool = False

    @cached_property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def auth_url(self) -> str:
        """The public address, which is also the issuer written into tokens."""
        return f"{self.supabase_url.rstrip('/')}/auth/v1"

    @property
    def server_url(self) -> str:
        return (self.supabase_internal_url or self.supabase_url).rstrip("/")
