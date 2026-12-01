from dataclasses import dataclass
from datetime import date, datetime, timedelta
import logging
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import Attendance, FaceData, SpoofingLog
from app.services.attendance_service import attendance_service
from app.services.storage_service import storage_service

logger = logging.getLogger(__name__)

DEFAULT_SEMESTER_RETENTION_DAYS = 180
AUTO_PURGE_SCHEDULE_DESCRIPTION = (
    "Terjadwal otomatis oleh Celery Beat setiap 1 Juni & 1 Desember pukul 02:00 WITA "
    "(akhir semester, menghapus foto bukti berusia > 180 hari)."
)


@dataclass(frozen=True)
class BiometricPurgeResult:
    student_id: UUID
    face_rows_deleted: int
    reference_files_deleted: int


@dataclass(frozen=True)
class SemesterPhotoPurgeResult:
    cutoff_date: date
    retention_days: int
    attendance_records_cleared: int
    attendance_files_deleted: int
    spoofing_records_cleared: int
    spoofing_files_deleted: int


@dataclass(frozen=True)
class RetentionStats:
    attendance_photos_count: int
    spoofing_photos_count: int
    active_biometrics_count: int
    auto_purge_schedule: str


class RetentionService:
    """Layanan kepatuhan retensi data pribadi sesuai UU PDP No. 27 Tahun 2022."""

    @staticmethod
    def purge_student_biometrics(
        db: Session,
        student_id: UUID,
    ) -> BiometricPurgeResult:
        """Menghapus permanen seluruh `face_data` & berkas `storage/face_references/` milik siswa.

        WAJIB dipanggil segera saat `students.status_aktif` berubah dari `true` menjadi `false`.
        """
        ref_paths = list(
            db.scalars(
                select(FaceData.foto_referensi_url).where(
                    FaceData.student_id == student_id
                )
            ).all()
        )
        if not ref_paths:
            return BiometricPurgeResult(
                student_id=student_id,
                face_rows_deleted=0,
                reference_files_deleted=0,
            )

        delete_result = db.execute(
            delete(FaceData).where(FaceData.student_id == student_id)
        )
        db.commit()

        files_deleted = 0
        for rel_path in ref_paths:
            try:
                if storage_service.delete_by_stored_path(rel_path):
                    files_deleted += 1
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Gagal menghapus berkas face_references %s milik student_id=%s: %s",
                    rel_path,
                    student_id,
                    exc,
                )

        rows_deleted = int(delete_result.rowcount or len(ref_paths))
        logger.info(
            "UU PDP biometric purge selesai untuk student_id=%s: rows=%s, files=%s",
            student_id,
            rows_deleted,
            files_deleted,
        )
        return BiometricPurgeResult(
            student_id=student_id,
            face_rows_deleted=rows_deleted,
            reference_files_deleted=files_deleted,
        )

    @staticmethod
    def run_semester_photo_purge(
        db: Session,
        *,
        retention_days: int = DEFAULT_SEMESTER_RETENTION_DAYS,
        now: datetime | None = None,
    ) -> SemesterPhotoPurgeResult:
        """Menghapus berkas foto bukti di `storage/attendance_photos/` dan
        `storage/spoofing_evidence/` serta mengeset `foto_bukti_url = NULL`
        tanpa menghapus metadata rekam kehadiran maupun metadata `spoofing_logs`.
        """
        if retention_days < 0:
            raise ValueError("retention_days tidak boleh negatif.")

        current_dt = attendance_service.now_school(now)
        cutoff_dt = current_dt - timedelta(days=retention_days)
        cutoff_date = cutoff_dt.date()

        # 1. Bersihkan foto bukti kehadiran (metadata attendance tetap dipertahankan)
        att_rows = db.scalars(
            select(Attendance).where(
                Attendance.foto_bukti_url.is_not(None),
                Attendance.tanggal <= cutoff_date,
            )
        ).all()

        att_files_deleted = 0
        for att in att_rows:
            stored_path = att.foto_bukti_url
            att.foto_bukti_url = None
            if stored_path:
                try:
                    if storage_service.delete_by_stored_path(stored_path):
                        att_files_deleted += 1
                except Exception as exc:  # noqa: BLE001
                    logger.warning(
                        "Gagal menghapus foto attendance %s: %s", stored_path, exc
                    )

        # 2. Bersihkan foto barang bukti spoofing (metadata spoofing_logs tetap dipertahankan)
        spoof_rows = db.scalars(
            select(SpoofingLog).where(
                SpoofingLog.foto_bukti_url.is_not(None),
                SpoofingLog.created_at <= cutoff_dt,
            )
        ).all()

        spoof_files_deleted = 0
        for log in spoof_rows:
            stored_path = log.foto_bukti_url
            log.foto_bukti_url = None
            if stored_path:
                try:
                    if storage_service.delete_by_stored_path(stored_path):
                        spoof_files_deleted += 1
                except Exception as exc:  # noqa: BLE001
                    logger.warning(
                        "Gagal menghapus foto spoofing %s: %s", stored_path, exc
                    )

        db.commit()

        result = SemesterPhotoPurgeResult(
            cutoff_date=cutoff_date,
            retention_days=retention_days,
            attendance_records_cleared=len(att_rows),
            attendance_files_deleted=att_files_deleted,
            spoofing_records_cleared=len(spoof_rows),
            spoofing_files_deleted=spoof_files_deleted,
        )
        logger.info("UU PDP semester photo purge selesai: %s", result)
        return result

    @staticmethod
    def get_retention_stats(db: Session) -> RetentionStats:
        att_photos = db.scalar(
            select(func.count(Attendance.id)).where(
                Attendance.foto_bukti_url.is_not(None)
            )
        )
        spoof_photos = db.scalar(
            select(func.count(SpoofingLog.id)).where(
                SpoofingLog.foto_bukti_url.is_not(None)
            )
        )
        active_faces = db.scalar(
            select(func.count(FaceData.id)).where(FaceData.is_active.is_(True))
        )
        return RetentionStats(
            attendance_photos_count=int(att_photos or 0),
            spoofing_photos_count=int(spoof_photos or 0),
            active_biometrics_count=int(active_faces or 0),
            auto_purge_schedule=AUTO_PURGE_SCHEDULE_DESCRIPTION,
        )


retention_service = RetentionService()
