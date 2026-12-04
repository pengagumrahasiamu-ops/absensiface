from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Konfigurasi infrastruktur & rahasia aplikasi yang dibaca dari `.env`.

    Pengaturan operasional sekolah (termasuk `whatsapp_phone_number_id` dan
    `whatsapp_template_ids`) tidak disimpan di sini melainkan di tabel `settings`.
    """

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Absensi Kiosk SMAN 3 Bontang"
    APP_ENV: str = "development"
    SCHOOL_TIMEZONE: str = "Asia/Makassar"
    CORS_ORIGINS: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://localhost:5174"]
    )

    DATABASE_URL: str = (
        "postgresql+psycopg://absensi:absensi_dev_password@localhost:5432/absensi_kiosk"
    )
    REDIS_URL: str = "redis://localhost:6379/0"

    SECRET_KEY: str = "ganti-dengan-kunci-rahasia-acak-minimal-32-karakter"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    KIOSK_API_KEYS: dict[str, str] = Field(default_factory=dict)

    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_GRAPH_API_VERSION: str = "v21.0"

    # Mode Sandbox Notifikasi Telegram (ISSUE-18 — hanya via .env, dilarang di UI/settings)
    NOTIFICATION_PROVIDER: str = "whatsapp"
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_SANDBOX_CHAT_ID: str = ""

    STORAGE_ROOT: Path = Path("./storage")

    MODELS_DIR: Path = Path("./backend/models")
    INSIGHTFACE_MODEL_PACK: str = "buffalo_sc"
    FACE_MATCH_MAX_COSINE_DISTANCE: float = 0.45

    @field_validator("NOTIFICATION_PROVIDER")
    @classmethod
    def validate_notification_provider(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"whatsapp", "telegram"}:
            raise ValueError(
                "NOTIFICATION_PROVIDER hanya mendukung 'whatsapp' atau 'telegram'."
            )
        return normalized

    @field_validator("INSIGHTFACE_MODEL_PACK")
    @classmethod
    def validate_insightface_pack(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"buffalo_sc", "buffalo_s"}:
            raise ValueError(
                "INSIGHTFACE_MODEL_PACK hanya mendukung 'buffalo_sc' atau 'buffalo_s'."
            )
        return normalized

    @field_validator("KIOSK_API_KEYS")
    @classmethod
    def validate_kiosk_api_keys(cls, value: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for kiosk_id, api_key in value.items():
            kiosk_id_clean = kiosk_id.strip()
            api_key_clean = api_key.strip()
            if not kiosk_id_clean or not api_key_clean:
                raise ValueError("KIOSK_API_KEYS tidak boleh memiliki kiosk_id atau api_key kosong.")
            cleaned[kiosk_id_clean] = api_key_clean
        return cleaned

    @property
    def resolved_storage_root(self) -> Path:
        if self.STORAGE_ROOT.is_absolute():
            return self.STORAGE_ROOT
        return (REPO_ROOT / self.STORAGE_ROOT).resolve()

    @property
    def resolved_models_dir(self) -> Path:
        if self.MODELS_DIR.is_absolute():
            return self.MODELS_DIR
        return (REPO_ROOT / self.MODELS_DIR).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
