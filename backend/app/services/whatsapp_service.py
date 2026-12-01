from dataclasses import dataclass
import json
import logging
import re

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Attendance,
    Guardian,
    Notification,
    NotificationStatus,
    NotificationType,
    Setting,
    Student,
)

logger = logging.getLogger(__name__)

META_GRAPH_API_BASE = "https://graph.facebook.com"
PLACEHOLDER_TOKEN_PREFIXES = ("ganti-dengan-", "dev-whatsapp-", "change-me-")


class WhatsAppError(Exception):
    """Kesalahan dasar integrasi WhatsApp Cloud API resmi (Meta)."""


class WhatsAppConfigError(WhatsAppError):
    """Konfigurasi token (.env) atau phone_number_id / template_ids (tabel settings) belum lengkap."""


class WhatsAppPermanentError(WhatsAppError):
    """Kesalahan permanen dari Graph API Meta (4xx non-rate-limit) yang tidak perlu retry."""


class WhatsAppTransientError(WhatsAppError):
    """Kesalahan sementara (jaringan putus, timeout, 429, 5xx) yang layak dicoba ulang Celery."""


@dataclass(frozen=True)
class WhatsAppDbConfig:
    phone_number_id: str
    template_ids: dict[str, str]


@dataclass(frozen=True)
class WhatsAppSendResult:
    message_id: str | None
    template_name: str
    recipient: str


def normalize_whatsapp_number(raw_number: str) -> str:
    """Menormalisasi nomor WhatsApp ke format internasional tanpa '+' (mis. 62812xxxx)."""
    digits = re.sub(r"\D+", "", raw_number or "")
    if digits.startswith("0"):
        return f"62{digits[1:]}"
    return digits


def build_notification_message_text(
    *,
    tipe: NotificationType,
    student_name: str,
    tanggal_str: str,
    jam_masuk_str: str | None = None,
    menit_terlambat: int | None = None,
) -> str:
    """Menyusun teks notifikasi resmi (redaksi lunak wajib untuk `tidak_hadir`)."""
    if tipe == NotificationType.TERLAMBAT:
        jam_label = jam_masuk_str[:5] if jam_masuk_str else "-"
        menit_label = menit_terlambat if menit_terlambat is not None else 0
        return (
            f"Yth. Bapak/Ibu Wali Murid SMAN 3 Bontang, Ananda {student_name} "
            f"tercatat masuk gerbang sekolah pada {tanggal_str} pukul {jam_label} WITA "
            f"(terlambat {menit_label} menit)."
        )

    # Redaksi lunak sesuai PRD & AGENTS.md §4E
    return (
        f"Yth. Bapak/Ibu Wali Murid SMAN 3 Bontang, Ananda {student_name} belum "
        f"tercatat masuk gerbang pada {tanggal_str}; abaikan pesan ini jika sudah "
        "mengajukan izin/sakit ke pihak sekolah."
    )


class WhatsAppService:
    """Klien resmi WhatsApp Cloud API (Meta Graph API) kategori pesan Utility.

    Aturan pemisahan sumber konfigurasi (AGENTS.md §4D):
    - `WHATSAPP_ACCESS_TOKEN` dibaca HANYA dari `.env`.
    - `whatsapp_phone_number_id` & `whatsapp_template_ids` dibaca HANYA dari tabel `settings`.
    """

    def __init__(self, timeout_seconds: float = 15.0) -> None:
        self.timeout_seconds = timeout_seconds

    @staticmethod
    def get_db_config(db: Session) -> WhatsAppDbConfig:
        rows = db.execute(
            select(Setting.key, Setting.value).where(
                Setting.key.in_(("whatsapp_phone_number_id", "whatsapp_template_ids"))
            )
        ).all()
        mapping = {key: value for key, value in rows}

        phone_number_id = (mapping.get("whatsapp_phone_number_id") or "").strip()
        raw_templates = (mapping.get("whatsapp_template_ids") or "").strip()
        template_ids: dict[str, str] = {}
        if raw_templates:
            try:
                parsed = json.loads(raw_templates)
                if isinstance(parsed, dict):
                    template_ids = {
                        str(k).strip(): str(v).strip()
                        for k, v in parsed.items()
                        if str(k).strip() and str(v).strip()
                    }
            except json.JSONDecodeError as exc:
                raise WhatsAppConfigError(
                    "Format JSON `whatsapp_template_ids` pada tabel settings tidak valid."
                ) from exc

        return WhatsAppDbConfig(
            phone_number_id=phone_number_id,
            template_ids=template_ids,
        )

    @staticmethod
    def _get_access_token() -> str:
        token = (settings.WHATSAPP_ACCESS_TOKEN or "").strip()
        if not token or token.lower().startswith(PLACEHOLDER_TOKEN_PREFIXES):
            raise WhatsAppConfigError(
                "WHATSAPP_ACCESS_TOKEN di file .env belum dikonfigurasi dengan token Meta resmi."
            )
        return token

    @staticmethod
    def _build_template_parameters(
        notification: Notification,
        student: Student,
        attendance: Attendance | None,
    ) -> list[dict[str, str]]:
        if notification.tipe == NotificationType.TERLAMBAT:
            jam_str = (
                attendance.jam_masuk.strftime("%H:%M")
                if attendance and attendance.jam_masuk
                else "-"
            )
            menit_str = str(
                attendance.menit_terlambat
                if attendance and attendance.menit_terlambat is not None
                else 0
            )
            return [
                {"type": "text", "text": student.nama},
                {"type": "text", "text": jam_str},
                {"type": "text", "text": menit_str},
            ]

        tanggal_str = (
            attendance.tanggal.isoformat()
            if attendance
            else notification.created_at.date().isoformat()
        )
        return [
            {"type": "text", "text": student.nama},
            {"type": "text", "text": tanggal_str},
        ]

    def send_notification(
        self,
        db: Session,
        notification: Notification,
    ) -> WhatsAppSendResult:
        """Mengirim satu baris tabel `notifications` melalui Graph API resmi Meta."""
        access_token = self._get_access_token()
        db_cfg = self.get_db_config(db)

        if not db_cfg.phone_number_id:
            raise WhatsAppConfigError(
                "Pengaturan `whatsapp_phone_number_id` di tabel settings masih kosong."
            )

        template_name = db_cfg.template_ids.get(notification.tipe.value, "").strip()
        if not template_name:
            raise WhatsAppConfigError(
                f"Template WhatsApp untuk tipe '{notification.tipe.value}' belum diatur di tabel settings."
            )

        recipient = normalize_whatsapp_number(notification.no_tujuan)
        if len(recipient) < 10:
            raise WhatsAppPermanentError(
                f"Nomor tujuan WhatsApp tidak valid: {notification.no_tujuan!r}"
            )

        student = db.get(Student, notification.student_id)
        if student is None:
            raise WhatsAppPermanentError("Data siswa untuk notifikasi tidak ditemukan.")

        attendance = (
            db.get(Attendance, notification.attendance_id)
            if notification.attendance_id
            else None
        )
        body_params = self._build_template_parameters(notification, student, attendance)

        url = (
            f"{META_GRAPH_API_BASE}/{settings.WHATSAPP_GRAPH_API_VERSION}/"
            f"{db_cfg.phone_number_id}/messages"
        )
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": recipient,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": "id"},
                "components": [
                    {
                        "type": "body",
                        "parameters": body_params,
                    }
                ],
            },
        }

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise WhatsAppTransientError(
                f"Gagal terhubung ke Meta WhatsApp Cloud API: {exc}"
            ) from exc

        if response.status_code in (408, 429) or response.status_code >= 500:
            raise WhatsAppTransientError(
                f"Meta WhatsApp Cloud API sementara tidak tersedia (HTTP {response.status_code}): "
                f"{response.text[:300]}"
            )

        if response.status_code >= 400:
            error_detail = response.text[:400]
            try:
                err_json = response.json()
                meta_err = err_json.get("error", {})
                if isinstance(meta_err, dict) and meta_err.get("message"):
                    error_detail = f"Meta API Error {meta_err.get('code', response.status_code)}: {meta_err['message']}"
            except ValueError:
                pass
            raise WhatsAppPermanentError(error_detail)

        message_id: str | None = None
        try:
            resp_json = response.json()
            messages = resp_json.get("messages")
            if isinstance(messages, list) and messages:
                first_msg = messages[0]
                if isinstance(first_msg, dict):
                    raw_id = first_msg.get("id")
                    if isinstance(raw_id, str):
                        message_id = raw_id
        except ValueError:
            pass

        return WhatsAppSendResult(
            message_id=message_id,
            template_name=template_name,
            recipient=recipient,
        )

    def create_and_enqueue_notification(
        self,
        db: Session,
        *,
        attendance: Attendance,
        tipe: NotificationType,
    ) -> Notification | None:
        """Membuat baris `notifications` untuk wali utama & mengantrekannya ke Celery."""
        student = db.get(Student, attendance.student_id)
        if student is None:
            return None

        primary_guardian = db.scalar(
            select(Guardian)
            .where(
                Guardian.student_id == student.id,
                Guardian.is_primary.is_(True),
            )
            .order_by(Guardian.created_at.asc())
            .limit(1)
        )
        if primary_guardian is None:
            logger.info(
                "Siswa %s (%s) belum memiliki wali utama (is_primary=true); notifikasi %s dilewati.",
                student.nama,
                student.nisn,
                tipe.value,
            )
            return None

        existing = db.scalar(
            select(Notification).where(
                Notification.attendance_id == attendance.id,
                Notification.tipe == tipe,
                Notification.status.in_(
                    (NotificationStatus.MENUNGGU, NotificationStatus.TERKIRIM)
                ),
            )
        )
        if existing is not None:
            return existing

        isi_pesan = build_notification_message_text(
            tipe=tipe,
            student_name=student.nama,
            tanggal_str=attendance.tanggal.isoformat(),
            jam_masuk_str=(
                attendance.jam_masuk.strftime("%H:%M:%S")
                if attendance.jam_masuk
                else None
            ),
            menit_terlambat=attendance.menit_terlambat,
        )

        notification = Notification(
            attendance_id=attendance.id,
            student_id=student.id,
            guardian_id=primary_guardian.id,
            tipe=tipe,
            no_tujuan=normalize_whatsapp_number(primary_guardian.no_whatsapp),
            isi_pesan=isi_pesan,
            status=NotificationStatus.MENUNGGU,
            percobaan_ke=0,
            error_message=None,
            dikirim_pada=None,
        )
        db.add(notification)
        db.commit()
        db.refresh(notification)

        self.dispatch_notification_task(notification.id)
        return notification

    @staticmethod
    def dispatch_notification_task(notification_id: object) -> bool:
        """Mengirim job `send_whatsapp_notification` ke antrean Celery Redis secara aman."""
        from app.workers.tasks import send_whatsapp_notification

        try:
            send_whatsapp_notification.delay(str(notification_id))
            return True
        except Exception as exc:  # noqa: BLE001 — jangan ganggu respons kiosk bila Redis sementara terputus
            logger.warning(
                "Gagal memasukkan notification_id=%s ke antrean Celery Redis: %s",
                notification_id,
                exc,
            )
            return False


whatsapp_service = WhatsAppService()
