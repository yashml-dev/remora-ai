from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    database_path: str = str(ROOT_DIR / "data" / "remora.db")
    models_dir: str = str(ROOT_DIR / "backend" / "models")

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
