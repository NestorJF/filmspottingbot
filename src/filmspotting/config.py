from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

# Homebrew's plain `ffmpeg` lacks libass and zimg; prefer the keg-only `ffmpeg-full` when installed.
FFMPEG_FULL_BIN = Path("/opt/homebrew/opt/ffmpeg-full/bin")


def _binary(name: str) -> str:
    candidate = FFMPEG_FULL_BIN / name
    return str(candidate) if candidate.exists() else name


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FILMSPOTTING_", env_file=".env", extra="ignore")

    library_dir: Path = Path("library")
    data_dir: Path = Path("data")
    frontend_dir: Path = Path("frontend/dist")  # built React app, served at / when present
    provider: str = "anthropic"  # anthropic | google | ollama
    model: str = "claude-opus-5-5"
    effort: str = "medium"  # low | medium | high | xhigh | max (Anthropic only)
    google_model: str = "gemini-3.5-flash"
    google_fallback_model: str | None = None  # used when the primary model errors (503 overload, 429 quota)
    # Read here because pydantic-settings doesn't export unprefixed .env entries to os.environ.
    google_api_key: SecretStr | None = Field(
        default=None, validation_alias=AliasChoices("GOOGLE_API_KEY", "GEMINI_API_KEY"))
    google_vertexai: bool = False  # True: Vertex AI (ADC + project); False: Gemini API (GOOGLE_API_KEY)
    google_project: str | None = None
    google_location: str = "global"
    chat_daily_limit: int = 0  # max /chat calls per day per instance (caps LLM spend on a public deploy); 0 = no limit
    ollama_model: str = "qwen2.5:7b"
    ollama_base_url: str = "http://localhost:11434"
    ffmpeg: str = Field(default_factory=lambda: _binary("ffmpeg"))
    ffprobe: str = Field(default_factory=lambda: _binary("ffprobe"))

    @property
    def db_path(self) -> Path:
        return self.data_dir / "library.db"

    @property
    def checkpoints_path(self) -> Path:
        return self.data_dir / "checkpoints.db"

    @property
    def outputs_dir(self) -> Path:
        return self.data_dir / "outputs"

    def ensure_dirs(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.outputs_dir.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_dirs()
    return settings
