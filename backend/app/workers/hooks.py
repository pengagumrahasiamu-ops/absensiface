from uuid import UUID

from sqlalchemy.orm import Session

from app.api.v1.master_data import register_student_deactivation_hook
from app.models import Attendance, NotificationType
from app.services.attendance_service import attendance_service
from app.services.retention_service import retention_service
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


def _purge_deactivated_student_biometrics(db: Session, student_id: UUID) -> int:
    result = retention_service.purge_student_biometrics(db, student_id)
    return result.face_rows_deleted


def register_notification_hooks() -> None:
    """Menyambungkan event notifikasi WA dan penghapusan biometrik UU PDP saat startup."""
    attendance_service.register_late_notification_hook(_enqueue_late_notification)
    attendance_service.register_rejected_nisn_notification_hook(
        _enqueue_rejected_nisn_notification
    )
    register_student_deactivation_hook(_purge_deactivated_student_biometrics)
