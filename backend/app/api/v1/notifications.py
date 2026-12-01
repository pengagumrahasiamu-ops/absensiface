from datetime import date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import require_staff
from app.db.session import get_db
from app.models import (
    Guardian,
    Notification,
    NotificationStatus,
    NotificationType,
    SchoolClass,
    Student,
    Teacher,
)
from app.schemas.notifications import (
    NotificationClassOption,
    NotificationItem,
    NotificationListResponse,
    NotificationResendResponse,
)
from app.services.whatsapp_service import whatsapp_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _to_item(
    notif: Notification,
    student: Student,
    school_class: SchoolClass,
    guardian: Guardian,
) -> NotificationItem:
    return NotificationItem(
        id=notif.id,
        attendance_id=notif.attendance_id,
        student_id=student.id,
        nisn=student.nisn,
        student_name=student.nama,
        class_id=school_class.id,
        nama_kelas=school_class.nama_kelas,
        guardian_id=guardian.id,
        guardian_name=guardian.nama,
        guardian_relation=guardian.hubungan,
        tipe=notif.tipe,
        no_tujuan=notif.no_tujuan,
        isi_pesan=notif.isi_pesan,
        status=notif.status,
        percobaan_ke=notif.percobaan_ke,
        error_message=notif.error_message,
        dikirim_pada=notif.dikirim_pada,
        created_at=notif.created_at,
    )


@router.get("", response_model=NotificationListResponse)
def list_notifications(
    tanggal: date | None = Query(
        default=None, description="Filter tanggal pembuatan notifikasi WITA (YYYY-MM-DD)"
    ),
    status_filter: NotificationStatus | None = Query(
        default=None, alias="status", description="Filter status: menunggu/terkirim/gagal"
    ),
    tipe: NotificationType | None = Query(
        default=None, description="Filter tipe: terlambat/tidak_hadir"
    ),
    class_id: UUID | None = Query(default=None, description="Filter ID kelas"),
    limit: int = Query(default=150, ge=1, le=500),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> NotificationListResponse:
    """Mengembalikan riwayat dan status antrean pengiriman WhatsApp ke wali murid."""
    stmt = (
        select(Notification, Student, SchoolClass, Guardian)
        .join(Student, Notification.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .join(Guardian, Notification.guardian_id == Guardian.id)
    )

    if tanggal is not None:
        tz = ZoneInfo(settings.SCHOOL_TIMEZONE)
        day_start = datetime.combine(tanggal, time.min, tzinfo=tz)
        day_end = day_start + timedelta(days=1)
        stmt = stmt.where(
            Notification.created_at >= day_start,
            Notification.created_at < day_end,
        )

    if status_filter is not None:
        stmt = stmt.where(Notification.status == status_filter)

    if tipe is not None:
        stmt = stmt.where(Notification.tipe == tipe)

    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)

    stmt = stmt.order_by(Notification.created_at.desc()).limit(limit)
    rows = db.execute(stmt).all()

    items = [
        _to_item(notif, student, school_class, guardian)
        for notif, student, school_class, guardian in rows
    ]

    menunggu_count = sum(
        1 for item in items if item.status == NotificationStatus.MENUNGGU
    )
    terkirim_count = sum(
        1 for item in items if item.status == NotificationStatus.TERKIRIM
    )
    gagal_count = sum(1 for item in items if item.status == NotificationStatus.GAGAL)

    classes = db.scalars(
        select(SchoolClass).order_by(SchoolClass.nama_kelas.asc())
    ).all()
    available_classes = [
        NotificationClassOption(id=c.id, nama_kelas=c.nama_kelas) for c in classes
    ]

    return NotificationListResponse(
        total=len(items),
        menunggu_count=menunggu_count,
        terkirim_count=terkirim_count,
        gagal_count=gagal_count,
        available_classes=available_classes,
        items=items,
    )


@router.post("/{notification_id}/resend", response_model=NotificationResendResponse)
def resend_notification(
    notification_id: UUID,
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> NotificationResendResponse:
    """Mengantrekan ulang pesan WhatsApp yang berstatus `gagal` ke Celery Worker."""
    row = db.execute(
        select(Notification, Student, SchoolClass, Guardian)
        .join(Student, Notification.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .join(Guardian, Notification.guardian_id == Guardian.id)
        .where(Notification.id == notification_id)
    ).first()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data notifikasi tidak ditemukan.",
        )

    notif, student, school_class, guardian = row
    if notif.status == NotificationStatus.TERKIRIM:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Notifikasi ini sudah berhasil terkirim ke wali murid.",
        )
    if notif.status == NotificationStatus.MENUNGGU:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Notifikasi ini masih berada dalam antrean pengiriman.",
        )

    notif.status = NotificationStatus.MENUNGGU
    notif.error_message = None
    db.commit()
    db.refresh(notif)

    queued = whatsapp_service.dispatch_notification_task(notif.id)
    item = _to_item(notif, student, school_class, guardian)

    return NotificationResendResponse(
        item=item,
        queued=queued,
        message=(
            f"Pesan WhatsApp untuk wali {student.nama} telah dimasukkan kembali ke antrean kirim."
            if queued
            else "Status notifikasi direset ke menunggu, namun antrean Redis sementara tidak terjangkau."
        ),
    )
