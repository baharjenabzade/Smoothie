from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application settings, read from environment variables or backend/.env."""

    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Smoothie"
    environment: str = "development"  # development | production | test

    # SQLite by default so the project runs with zero setup.
    # For PostgreSQL: postgresql+psycopg://smoothie:smoothie@localhost:5432/smoothie
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'smoothie.db').as_posix()}"

    # Auth
    jwt_secret: str = "dev-only-insecure-secret-change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24 * 7
    cookie_name: str = "smoothie_session"
    cookie_secure: bool = False  # set True in production (HTTPS)

    # AI provider: "gemini" (default). Keys stay on the server, never in the frontend.
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    llm_timeout_seconds: int = 60

    # Rate limits
    auth_rate_per_minute: int = 10
    ai_rate_per_10_minutes: int = 20

    cors_origins: list[str] = ["http://localhost:5173"]

    # Dictionary (free, no key). Lookups are cached in the database.
    dictionary_api_url: str = "https://api.dictionaryapi.dev/api/v2/entries/en/"
    dictionary_cache_days: int = 30

    # Plans. Prices are placeholders: set your real prices here. No payment provider is connected yet.
    price_currency: str = "USD"
    price_monthly: float = 8.0
    price_yearly: float = 64.0
    payments_provider: str = "none"  # none | stripe | zarinpal (not implemented yet)

    # Free-plan daily quotas (Premium has no daily quota, only the rate limit above)
    free_text_evaluations_per_day: int = 5
    free_voice_evaluations_per_day: int = 1
    free_story_adaptations_per_day: int = 2
    free_vocab_generations_per_day: int = 2
    free_dictionary_ai_per_day: int = 10

    # Uploaded voice notes (club sessions)
    upload_dir: Path = BACKEND_DIR / "uploads"
    max_voice_note_bytes: int = 3 * 1024 * 1024
    max_voice_answer_bytes: int = 12 * 1024 * 1024

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
