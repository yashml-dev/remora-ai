from pathlib import Path
import secrets
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    remora_data_dir: str = str(ROOT_DIR / "data")
    database_path: str = ""
    models_dir: str = str(ROOT_DIR / "backend" / "models")

    # Authentication & session signing
    remora_owner_passcode: str = "remora-local"
    remora_session_secret: str = ""
    session_ttl_seconds: int = 86400 * 7

    # Face recognition thresholds (SFace cosine similarity)
    face_match_threshold: float = 0.45
    face_ambiguity_margin: float = 0.06
    face_detection_score_threshold: float = 0.80

    # Replaceable AI provider: "local", "gemini", or "openai_compatible"
    ai_provider: str = "local"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    llm_base_url: str = "http://localhost:11434/v1"
    llm_api_key: str = ""
    llm_model: str = "llama3.2"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @model_validator(mode="after")
    def validate_session_secret(self) -> "Settings":
        env = self.app_env.strip().lower()
        secret = self.remora_session_secret.strip()
        if env == "production":
            if not secret or len(secret) < 16 or secret.startswith("change-me"):
                raise ValueError(
                    "REMORA_SESSION_SECRET must be set to a stable secret (>=16 chars) in production."
                )
        elif not secret:
            self.remora_session_secret = secrets.token_hex(32)
        return self

    @property
    def data_root(self) -> Path:
        p = Path(self.remora_data_dir)
        if not p.is_absolute():
            p = (ROOT_DIR / p).resolve()
        return p

    @property
    def db_file(self) -> Path:
        if self.database_path:
            p = Path(self.database_path)
            return p if p.is_absolute() else (ROOT_DIR / p).resolve()
        return self.data_root / "remora.db"

    @property
    def storage_dir(self) -> Path:
        return self.data_root / "storage"

    @property
    def temp_dir(self) -> Path:
        return self.data_root / "temp"

    @property
    def backups_dir(self) -> Path:
        return self.data_root / "backups"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def yunet_model_path(self) -> Path:
        return Path(self.models_dir) / "face_detection_yunet_2023mar.onnx"

    @property
    def sface_model_path(self) -> Path:
        return Path(self.models_dir) / "face_recognition_sface_2021dec.onnx"


settings = Settings()
