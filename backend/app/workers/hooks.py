from sqlalchemy.orm import Session

from app.models import Attendance, NotificationType
from app.services.attendance_service import attendance_service
from app.services.whatsapp_service import whatsapp_service


def _enqueue_late_notification(db: Session, attendance: Attendance) -> None:
    whatsapp_service.create_and_enqueue_notification(
        db,
        attendance=attendance,
        tipe=NotificationType.TERLAMBAT,
    )


def _enqueue_rejected_nisn_notification(db: Session, attendance: Attendance) -> None:
    whatsapp_service.create_and_enqueue_notification(
        db,
        attendance=attendance,
        tipe=NotificationType.TIDAK_HADIR,
    )


def register_notification_hooks() -> None:
    """Menyambungkan event keterlambatan & penolakan Patroli NISN ke antrean Celery WA."""
    attendance_service.register_late_notification_hook(_enqueue_late_notification)
    attendance_service.register_rejected_nisn_notification_hook(
        _enqueue_rejected_nisn_notification
    )
