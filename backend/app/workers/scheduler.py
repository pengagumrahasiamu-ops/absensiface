from datetime import datetime, time
import logging

from sqlalchemy import exists, not_, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models import (
    Attendance,
    AttendanceStatus,
    NotificationType,
    Setting,
    Student,
)
from app.services.attendance_service import _parse_hhmm, attendance_service
from app.services.retention_service import (
    DEFAULT_SEMESTER_RETENTION_DAYS,
    retention_service,
)
from app.services.whatsapp_service import whatsapp_service
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)

DEFAULT_ABSENT_CUTOFF = time(8, 0)


def get_absent_cutoff_time(db: Session) -> time:
    raw = db.scalar(
        select(Setting.value).where(Setting.key == "batas_kirim_tidak_hadir")
    )
    return _parse_hhmm(raw, DEFAULT_ABSENT_CUTOFF)


def run_absent_sweep(
    db: Session,
    *,
    now: datetime | None = None,
) -> dict[str, object]:
    """Menyapu siswa aktif yang belum tercatat masuk gerbang setelah `batas_kirim_tidak_hadir`.

    Aturan wajib (PRD & AGENTS.md §4E):
    - Hentikan eksekusi jika `mode_libur == true` atau hari ini tidak termasuk `hari_aktif_sekolah`.
    - Hentikan jika waktu WITA saat ini masih sebelum `batas_kirim_tidak_hadir`.
    - Untuk setiap siswa aktif tanpa baris `attendance` hari ini:
      - Insert baris `attendance` (`status='tidak_hadir'`, `jam_masuk=None`, `metode=None`,
        `menit_terlambat=None`, `foto_bukti_url=None`).
      - Buat & antrekan notifikasi WA `tidak_hadir` (redaksi lunak) ke wali utama (`is_primary=true`).
    """
    schedule = attendance_service.get_schedule_settings(db)
    current_dt = attendance_service.now_school(now)
    today = current_dt.date()

    if schedule.mode_libur:
        return {
            "status": "skipped",
            "reason": "mode_libur",
            "tanggal": today.isoformat(),
            "marked_absent": 0,
            "notifications_queued": 0,
        }

    if not attendance_service.is_school_notification_active(schedule, today):
        return {
            "status": "skipped",
            "reason": "non_active_school_day",
            "tanggal": today.isoformat(),
            "marked_absent": 0,
            "notifications_queued": 0,
        }

    cutoff_time = get_absent_cutoff_time(db)
    current_time = current_dt.time().replace(microsecond=0)
    if current_time < cutoff_time:
        return {
            "status": "skipped",
            "reason": "before_cutoff",
            "tanggal": today.isoformat(),
            "cutoff": cutoff_time.strftime("%H:%M"),
            "marked_absent": 0,
            "notifications_queued": 0,
        }

    has_today_attendance = exists().where(
        Attendance.student_id == Student.id,
        Attendance.tanggal == today,
    )
    missing_students = db.scalars(
        select(Student)
        .where(
            Student.status_aktif.is_(True),
            not_(has_today_attendance),
        )
        .order_by(Student.nama.asc())
    ).all()

    if not missing_students:
        return {
            "status": "completed",
            "tanggal": today.isoformat(),
            "marked_absent": 0,
            "notifications_queued": 0,
        }

    created_attendances: list[Attendance] = []
    for student in missing_students:
        att = Attendance(
            student_id=student.id,
            tanggal=today,
            jam_masuk=None,
            metode=None,
            status=AttendanceStatus.TIDAK_HADIR,
            menit_terlambat=None,
            foto_bukti_url=None,
            dicatat_oleh=None,
            catatan=None,
        )
        db.add(att)
        created_attendances.append(att)

    db.commit()

    notifications_queued = 0
    for att in created_attendances:
        db.refresh(att)
        notif = whatsapp_service.create_and_enqueue_notification(
            db,
            attendance=att,
            tipe=NotificationType.TIDAK_HADIR,
        )
        if notif is not None:
            notifications_queued += 1

    logger.info(
        "Celery Beat absent sweep %s selesai: marked_absent=%s, notifications_queued=%s",
        today.isoformat(),
        len(created_attendances),
        notifications_queued,
    )
    return {
        "status": "completed",
        "tanggal": today.isoformat(),
        "marked_absent": len(created_attendances),
        "notifications_queued": notifications_queued,
    }


@celery_app.task(name="app.workers.scheduler.sweep_absent_students")
def sweep_absent_students() -> dict[str, object]:
    """Task Celery Beat berkala untuk menandai siswa tidak hadir & mengantrekan kabar WA."""
    with SessionLocal() as db:
        return run_absent_sweep(db)


@celery_app.task(name="app.workers.scheduler.purge_semester_photos")
def purge_semester_photos(
    retention_days: int = DEFAULT_SEMESTER_RETENTION_DAYS,
) -> dict[str, object]:
    """Task Celery Beat akhir semester untuk auto-purge foto bukti sesuai UU PDP No. 27/2022."""
    with SessionLocal() as db:
        result = retention_service.run_semester_photo_purge(
            db, retention_days=retention_days
        )
        return {
            "cutoff_date": result.cutoff_date.isoformat(),
            "retention_days": result.retention_days,
            "attendance_records_cleared": result.attendance_records_cleared,
            "attendance_files_deleted": result.attendance_files_deleted,
            "spoofing_records_cleared": result.spoofing_records_cleared,
            "spoofing_files_deleted": result.spoofing_files_deleted,
        }
