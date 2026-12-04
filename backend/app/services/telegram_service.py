from dataclasses import dataclass
import logging

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Notification, Student

logger = logging.getLogger(__name__)

TELEGRAM_API_BASE = "https://api.telegram.org"
PLACEHOLDER_PREFIXES = ("ganti-dengan-", "dev-telegram-", "change-me-")


class TelegramError(Exception):
    """Kesalahan dasar pengiriman notifikasi Mode Sandbox Telegram."""


class TelegramConfigError(TelegramError):
    """Konfigurasi TELEGRAM_BOT_TOKEN atau TELEGRAM_SANDBOX_CHAT_ID di .env belum lengkap."""


class TelegramPermanentError(TelegramError):
    """Kesalahan permanen dari Telegram Bot API (mis. 400/401/403 belum tekan /start)."""


class TelegramTransientError(TelegramError):
    """Kesalahan sementara (jaringan putus, timeout, HTTP 429/5xx) yang layak dicoba ulang Celery."""


@dataclass(frozen=True)
class TelegramSendResult:
    message_id: str | None
    chat_id: str
    notification_type: str


def build_sandbox_telegram_text(
    *,
    notification: Notification,
    student_name: str,
) -> str:
    """Menyusun teks simulasi Telegram lengkap dengan label [SANDBOX] dan metadata wali asli."""
    tipe_value = notification.tipe.value
    tipe_label = "Terlambat" if tipe_value == "terlambat" else "Tidak Hadir"
    return (
        f"[SANDBOX] Notifikasi {tipe_label} ({tipe_value})\n"
        f"Siswa: {student_name}\n"
        f"Tujuan WA Wali Asli: {notification.no_tujuan}\n"
        f"---\n"
        f"{notification.isi_pesan}"
    )


class TelegramService:
    """Klien resmi Telegram Bot API untuk Mode Sandbox pengujian lokal (ISSUE-18).

    Aturan ketat (AGENTS.md §4D & §4E):
    - Diaktifkan hanya melalui `NOTIFICATION_PROVIDER=telegram` di `.env`.
    - `TELEGRAM_BOT_TOKEN` & `TELEGRAM_SANDBOX_CHAT_ID` dibaca HANYA dari `.env`.
    - Tidak menggantikan atau menghapus `whatsapp_service.py` (kanal produksi tetap Meta).
    - Kegagalan jujur: error konfigurasi atau galat HTTP Telegram tidak pernah dianggap sukses.
    """

    def __init__(self, timeout_seconds: float = 15.0) -> None:
        self.timeout_seconds = timeout_seconds

    @staticmethod
    def _get_bot_credentials() -> tuple[str, str]:
        token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
        chat_id = (settings.TELEGRAM_SANDBOX_CHAT_ID or "").strip()

        if not token or token.lower().startswith(PLACEHOLDER_PREFIXES):
            raise TelegramConfigError(
                "TELEGRAM_BOT_TOKEN di file .env belum dikonfigurasi untuk mode sandbox Telegram."
            )
        if not chat_id or chat_id.lower().startswith(PLACEHOLDER_PREFIXES):
            raise TelegramConfigError(
                "TELEGRAM_SANDBOX_CHAT_ID di file .env belum dikonfigurasi untuk mode sandbox Telegram."
            )
        return token, chat_id

    def send_notification(
        self,
        db: Session,
        notification: Notification,
    ) -> TelegramSendResult:
        """Mengirim satu baris tabel `notifications` ke chat_id sandbox melalui Telegram Bot API."""
        bot_token, chat_id = self._get_bot_credentials()

        student = db.get(Student, notification.student_id)
        if student is None:
            raise TelegramPermanentError("Data siswa untuk notifikasi tidak ditemukan.")

        text_body = build_sandbox_telegram_text(
            notification=notification,
            student_name=student.nama,
        )
        url = f"{TELEGRAM_API_BASE}/bot{bot_token}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": text_body,
        }

        def _redact(raw_text: str) -> str:
            return raw_text.replace(bot_token, "***")

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.post(url, json=payload)
        except httpx.TimeoutException as exc:
            raise TelegramTransientError(
                _redact(f"Timeout koneksi ke Telegram Bot API: {exc}")
            ) from exc
        except httpx.RequestError as exc:
            raise TelegramTransientError(
                _redact(f"Gangguan jaringan menuju Telegram Bot API: {exc}")
            ) from exc

        if response.status_code == 429 or response.status_code >= 500:
            raise TelegramTransientError(
                _redact(
                    f"Telegram Bot API sementara tidak tersedia (HTTP {response.status_code}): "
                    f"{response.text[:300]}"
                )
            )

        if response.status_code >= 400:
            detail = response.text[:400]
            try:
                err_json = response.json()
                description = err_json.get("description")
                if description:
                    detail = str(description)
            except ValueError:
                pass
            raise TelegramPermanentError(
                _redact(
                    f"Telegram Bot API menolak permintaan (HTTP {response.status_code}): {detail}"
                )
            )

        message_id: str | None = None
        try:
            data = response.json()
            if not data.get("ok", False):
                desc = data.get("description") or response.text[:300]
                raise TelegramPermanentError(
                    f"Telegram Bot API mengembalikan ok=false: {desc}"
                )
            result_obj = data.get("result")
            if isinstance(result_obj, dict) and result_obj.get("message_id") is not None:
                message_id = str(result_obj["message_id"])
        except ValueError as exc:
            raise TelegramTransientError(
                f"Respons Telegram Bot API bukan JSON valid: {exc}"
            ) from exc

        logger.info(
            "Notifikasi [SANDBOX] Telegram terkirim notification_id=%s chat_id=%s message_id=%s",
            notification.id,
            chat_id,
            message_id,
        )
        return TelegramSendResult(
            message_id=message_id,
            chat_id=chat_id,
            notification_type=notification.tipe.value,
        )


telegram_service = TelegramService()
