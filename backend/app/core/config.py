from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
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

    # Licensed Cambridge IELTS content (JSON, audio, chart images). Kept out of git; see app/seed/papers.py
    cambridge_dir: str = str(BACKEND_DIR / "content" / "cambridge")
    cambridge_free_test: str = "cambridge-1-1"

    # AI provider: "gemini" (default). Keys stay on the server, never in the frontend.
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    # Writing marking has its own model. On 36 examiner-marked scripts (prompt writing-2.1) this one is about 0.55 bands off on
    # average and the default 0.65. Google's free tier allows the bigger Flash models only 20 requests a day.
    # Falls back to gemini_model when it is out of quota or unavailable. Empty: use gemini_model.
    gemini_writing_model: str = "gemini-3.1-flash-lite"
    llm_timeout_seconds: int = 60
    speech_clips_per_day: int = 600  # new texts read by the natural voice, per learner; ones already made are free

    # Sign in with Google: the OAuth "Web application" client id from Google Cloud Console. Empty: no Google button.
    google_client_id: str = ""
    # Password-reset emails go out from the owner's Gmail through a small Google Apps Script web app
    # (deploy/mail-relay/Code.gs): HTTPS only, so blocked SMTP ports don't matter, and it works from Iran.
    # Empty URL: in development the reset link is written to the server log; in production resets are off.
    mail_relay_url: str = ""       # the web app's https://script.google.com/macros/s/.../exec address
    mail_relay_secret: str = ""    # the same random secret as SECRET in Code.gs
    mail_from_name: str = "Smoothie"
    password_reset_minutes: int = 60

    # Rate limits
    auth_rate_per_minute: int = 10
    ai_rate_per_10_minutes: int = 20

    cors_origins: list[str] = ["http://localhost:5173"]

    # Dictionary (free, no key). Lookups are cached in the database.
    dictionary_api_url: str = "https://api.dictionaryapi.dev/api/v2/entries/en/"
    dictionary_cache_days: int = 30

    # Plans. Prices are in Toman (IRT) for the Iranian gateway.
    price_currency: str = "IRT"
    # Price of a whole package. Longer ones should cost less per month.
    price_monthly: float = 99000
    price_3_months: float = 270000
    price_6_months: float = 490000
    price_9_months: float = 650000
    price_yearly: float = 790000
    # Speaking mock test with a teacher: price of one test, and how long it lasts
    mock_test_price: float = 500000
    mock_test_minutes: int = 30
    payments_provider: str = "none"  # none | zarinpal  (stripe later)
    # Zarinpal: merchant id from your Zarinpal panel. Sandbox takes no real money; set false when you go live.
    zarinpal_merchant_id: str = ""
    zarinpal_sandbox: bool = True
    # Public address of the site, used for the gateway's return link, e.g. https://smoothie.ir (no trailing slash).
    # Empty: taken from the incoming request.
    public_base_url: str = ""

    # Free-plan daily quotas (Premium has no daily quota, only the rate limit above)
    # testing phase: every account gets every feature with no limits. Set OPEN_BETA=false to bring plans back.
    open_beta: bool = False
    # comma-separated emails that become admins when they register or log in (for hosts without a shell)
    admin_emails: str = ""
    free_text_evaluations_per_day: int = 5
    free_voice_evaluations_per_day: int = 1
    free_story_adaptations_per_day: int = 2
    free_sample_answers_per_day: int = 3
    free_vocab_generations_per_day: int = 2
    free_dictionary_ai_per_day: int = 10
    free_writing_evaluations_per_day: int = 2  # one full writing test (Task 1 + Task 2)

    # Uploaded voice notes (club sessions)
    voice_dir: Path = BACKEND_DIR / "content" / "voice"  # Kokoro: model.onnx and one .bin per voice
    upload_dir: Path = BACKEND_DIR / "uploads"
    max_voice_note_bytes: int = 3 * 1024 * 1024
    max_voice_answer_bytes: int = 12 * 1024 * 1024

    @field_validator("database_url")
    @classmethod
    def psycopg_driver(cls, v: str) -> str:
        # hosts (Render, Railway, Heroku) hand out postgres:// URLs; SQLAlchemy needs the psycopg 3 driver named
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
