from datetime import UTC, datetime
import logging
from uuid import UUID

from celery import Task

from app.db.session import SessionLocal
from app.models import Notification, NotificationStatus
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
    """Memproses satu baris tabel `notifications` melalui WhatsApp Cloud API resmi Meta.

    - Memperbarui `percobaan_ke`, `status`, `dikirim_pada`, dan `error_message`.
    - Menerapkan *auto-retry* dengan *exponential backoff* untuk kesalahan sementara
      (mis. koneksi internet sekolah terputus atau 429/5xx dari Meta).
    """
    try:
        parsed_id = UUID(notification_id)
    except ValueError:
        return {"status": "invalid_id", "notification_id": notification_id}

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
            result = whatsapp_service.send_notification(db, notification)
        except WhatsAppTransientError as exc:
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
                    "Retry notification_id=%s (attempt=%s/%s, countdown=%ss): %s",
                    notification_id,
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
                "notification_id": notification_id,
                "error": notification.error_message,
            }
        except (WhatsAppConfigError, WhatsAppPermanentError) as exc:
            notification.status = NotificationStatus.GAGAL
            notification.error_message = str(exc)[:1000]
            db.commit()
            logger.error(
                "Pengiriman WA permanen/konfigurasi gagal notification_id=%s: %s",
                notification_id,
                exc,
            )
            return {
                "status": "failed",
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
            "meta_message_id": result.message_id,
            "template": result.template_name,
        }
