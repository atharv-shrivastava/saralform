from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "SaralForm (FormSaathi Core)"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Security & JWT
    SECRET_KEY: str = "saralform_super_secret_jwt_key_replace_in_production_32bytesmin"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    SIGNED_URL_TTL_SECONDS: int = 300  # 5 minutes for short-lived private previews

    # Database (PostgreSQL in production, SQLite fallback for zero-config local dev)
    DATABASE_URL: str = "sqlite:///./saralform.db"

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ]

    # Private document storage & upload limits (PRD DOC-02: 20 MB, 50 pages)
    UPLOAD_DIR: str = str((Path(__file__).resolve().parents[2] / "uploads").resolve())
    MAX_FILE_SIZE_MB: int = 20
    MAX_PDF_PAGES: int = 50

    # Rate limits (requests per minute)
    AUTH_RATE_LIMIT_PER_MIN: int = 30
    UPLOAD_RATE_LIMIT_PER_MIN: int = 20
    INTELLIGENCE_RATE_LIMIT_PER_MIN: int = 40

    # AI & OCR server-side config (Workstream 2 consumes these; never exposed to client/extension)
    OCR_ENGINE: str = "tesseract"
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    CONFIDENCE_READY_MIN: float = 0.90
    CONFIDENCE_REVIEW_MIN: float = 0.70

    # Optional private bridge to the Node.js / TypeScript intelligence service.
    INTELLIGENCE_SERVICE_URL: str = ""
    INTELLIGENCE_INTERNAL_TOKEN: str = ""
    INTELLIGENCE_SERVICE_TIMEOUT_SECONDS: float = 90.0
    CORE_API_INTERNAL_URL: str = "http://127.0.0.1:8000"

    model_config = SettingsConfigDict(
        case_sensitive=True,
        env_file=".env",
        extra="allow",
    )


settings = Settings()
