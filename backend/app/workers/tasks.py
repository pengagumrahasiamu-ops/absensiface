from datetime import UTC, datetime
import logging
from uuid import UUID

from celery import Task

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import Notification, NotificationStatus
from app.services.telegram_service import (
    TelegramConfigError,
    TelegramPermanentError,
    TelegramTransientError,
    telegram_service,
)
from app.services.whatsapp_service import (
    WhatsAppConfigError,
    WhatsAppPermanentError,
    WhatsAppTransientError,
    whatsapp_service,
)
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)

BASE_RETRY_DELAY_SECONDS = 30
MAX_RETRY_DELAY_SECONDS = 3600


@celery_app.task(
    bind=True,
    name="app.workers.tasks.send_whatsapp_notification",
    max_retries=5,
)
def send_whatsapp_notification(self: Task, notification_id: str) -> dict[str, object]:
    """Memproses satu baris tabel `notifications` via provider aktif (`whatsapp` / `telegram`).

    - Nama & signature task dipertahankan tetap agar seluruh pemanggil tidak berubah (ISSUE-18).
    - Default produksi (`NOTIFICATION_PROVIDER=whatsapp`): WhatsApp Cloud API resmi Meta.
    - Mode sandbox lokal (`NOTIFICATION_PROVIDER=telegram`): Telegram Bot API ke satu `chat_id`.
    - Menerapkan *auto-retry* (*exponential backoff*) untuk galat sementara dan mencatat
      error mentah secara jujur ke `notifications.error_message` bila gagal.
    """
    try:
        parsed_id = UUID(notification_id)
    except ValueError:
        return {"status": "invalid_id", "notification_id": notification_id}

    provider = (settings.NOTIFICATION_PROVIDER or "whatsapp").strip().lower()

    with SessionLocal() as db:
        notification = db.get(Notification, parsed_id)
        if notification is None:
            return {"status": "not_found", "notification_id": notification_id}

        if notification.status == NotificationStatus.TERKIRIM:
            return {
                "status": "already_sent",
                "notification_id": notification_id,
            }

        notification.percobaan_ke += 1
        db.commit()

        try:
            if provider == "telegram":
                tg_result = telegram_service.send_notification(db, notification)
                delivery_meta: dict[str, object] = {
                    "provider": "telegram",
                    "telegram_message_id": tg_result.message_id,
                    "sandbox_chat_id": tg_result.chat_id,
                }
            else:
                wa_result = whatsapp_service.send_notification(db, notification)
                delivery_meta = {
                    "provider": "whatsapp",
                    "meta_message_id": wa_result.message_id,
                    "template": wa_result.template_name,
                }
        except (WhatsAppTransientError, TelegramTransientError) as exc:
            retry_index = int(getattr(self.request, "retries", 0))
            max_retries = int(self.max_retries or 0)
            if retry_index < max_retries:
                countdown = min(
                    MAX_RETRY_DELAY_SECONDS,
                    BASE_RETRY_DELAY_SECONDS * (2**retry_index),
                )
                notification.status = NotificationStatus.MENUNGGU
                notification.error_message = (
                    f"Percobaan ke-{notification.percobaan_ke} gagal sementara "
                    f"(coba ulang dalam {countdown} detik): {str(exc)[:500]}"
                )
                db.commit()
                logger.warning(
                    "Retry notification_id=%s provider=%s (attempt=%s/%s, countdown=%ss): %s",
                    notification_id,
                    provider,
                    retry_index + 1,
                    max_retries,
                    countdown,
                    exc,
                )
                raise self.retry(exc=exc, countdown=countdown)

            notification.status = NotificationStatus.GAGAL
            notification.error_message = (
                f"Gagal setelah {notification.percobaan_ke} percobaan: {str(exc)[:800]}"
            )
            db.commit()
            return {
                "status": "failed",
                "provider": provider,
                "notification_id": notification_id,
                "error": notification.error_message,
            }
        except (
            WhatsAppConfigError,
            WhatsAppPermanentError,
            TelegramConfigError,
            TelegramPermanentError,
        ) as exc:
            notification.status = NotificationStatus.GAGAL
            notification.error_message = str(exc)[:1000]
            db.commit()
            logger.error(
                "Pengiriman notifikasi permanen/konfigurasi gagal notification_id=%s provider=%s: %s",
                notification_id,
                provider,
                exc,
            )
            return {
                "status": "failed",
                "provider": provider,
                "notification_id": notification_id,
                "error": notification.error_message,
            }

        notification.status = NotificationStatus.TERKIRIM
        notification.dikirim_pada = datetime.now(UTC)
        notification.error_message = None
        db.commit()
        return {
            "status": "sent",
            "notification_id": notification_id,
            **delivery_meta,
        }
