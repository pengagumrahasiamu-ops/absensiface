from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
import json
import logging
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Attendance,
    AttendanceMethod,
    AttendanceStatus,
    Setting,
    SpoofingLog,
    Student,
)
from app.services.storage_service import StorageCategory, storage_service

logger = logging.getLogger(__name__)

WEEKDAY_ID_NAMES: tuple[str, ...] = (
    "senin",
    "selasa",
    "rabu",
    "kamis",
    "jumat",
    "sabtu",
    "minggu",
)

LateNotificationHook = Callable[[Session, Attendance], None]


class GateClosedError(Exception):
    """Dilempar ketika pemindaian dilakukan di luar jam operasional gerbang."""

    def __init__(self, jam_buka: time, jam_tutup: time, current_time: time) -> None:
        self.jam_buka = jam_buka
        self.jam_tutup = jam_tutup
        self.current_time = current_time
        super().__init__(
            f"Gerbang sedang tutup. Jam operasional gerbang: "
            f"{jam_buka.strftime('%H:%M')} - {jam_tutup.strftime('%H:%M')}."
        )


class AlreadyPresentError(Exception):
    """Dilempar ketika siswa sudah masuk gerbang sehingga tidak boleh ditimpa menjadi sakit/izin."""

    def __init__(self, student_name: str, current_status: AttendanceStatus) -> None:
        self.student_name = student_name
        self.current_status = current_status
        label = "Terlambat" if current_status == AttendanceStatus.TERLAMBAT else "Tepat Waktu"
        super().__init__(
            f"{student_name} sudah tercatat masuk gerbang hari ini ({label}) "
            "sehingga tidak dapat diubah menjadi sakit/izin."
        )


@dataclass(frozen=True)
class GateScheduleSettings:
    jam_batas_terlambat: time
    grace_period_menit: int
    jam_buka_gerbang: time
    jam_tutup_gerbang: time
    hari_aktif_sekolah: tuple[str, ...]
    mode_libur: bool


@dataclass(frozen=True)
class RecordedAttendanceResult:
    attendance: Attendance
    student_name: str
    already_recorded: bool
    already_excused: bool = False


def _parse_hhmm(raw: str | None, fallback: time) -> time:
    if not raw:
        return fallback
    cleaned = raw.strip()
    for fmt in ("%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(cleaned, fmt).time()
        except ValueError:
            continue
    return fallback


def _parse_int(raw: str | None, fallback: int, minimum: int = 0) -> int:
    if raw is None:
        return fallback
    try:
        return max(minimum, int(raw.strip()))
    except ValueError:
        return fallback


def _parse_bool(raw: str | None, fallback: bool = False) -> bool:
    if raw is None:
        return fallback
    normalized = raw.strip().lower()
    if normalized in {"true", "1", "yes", "ya"}:
        return True
    if normalized in {"false", "0", "no", "tidak"}:
        return False
    return fallback


def _parse_active_days(raw: str | None) -> tuple[str, ...]:
    default_days = ("senin", "selasa", "rabu", "kamis", "jumat")
    if not raw:
        return default_days
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            cleaned = tuple(
                str(item).strip().lower()
                for item in parsed
                if str(item).strip().lower() in WEEKDAY_ID_NAMES
            )
            return cleaned or default_days
    except json.JSONDecodeError:
        pass
    return default_days


class AttendanceService:
    """Layanan kehadiran inti: jam operasional, grace period, anti-duplikasi, & log spoofing."""

    def __init__(self, timezone_name: str | None = None) -> None:
        self._timezone = ZoneInfo(timezone_name or settings.SCHOOL_TIMEZONE)
        self._late_notification_hook: LateNotificationHook | None = None
        self._rejected_nisn_notification_hook: LateNotificationHook | None = None

    def register_late_notification_hook(self, hook: LateNotificationHook) -> None:
        """Mendaftarkan callback antrean notifikasi terlambat (disambung Celery pada Fase 3)."""
        self._late_notification_hook = hook

    def register_rejected_nisn_notification_hook(
        self, hook: LateNotificationHook
    ) -> None:
        """Mendaftarkan callback antrean notifikasi tidak_hadir saat Patroli NISN menolak."""
        self._rejected_nisn_notification_hook = hook

    def trigger_rejected_nisn_notification(
        self,
        db: Session,
        attendance: Attendance,
    ) -> bool:
        """Memicu hook notifikasi tidak_hadir dengan rem hari aktif sekolah & mode_libur."""
        schedule = self.get_schedule_settings(db)
        if not self.is_school_notification_active(schedule, attendance.tanggal):
            logger.info(
                "Notifikasi penolakan Patroli NISN dilewati (hari libur / non-aktif) untuk attendance_id=%s",
                attendance.id,
            )
            return False
        if self._rejected_nisn_notification_hook is not None:
            self._rejected_nisn_notification_hook(db, attendance)
        else:
            logger.info(
                "Hook notifikasi tidak_hadir (Patroli NISN) siap untuk attendance_id=%s student_id=%s",
                attendance.id,
                attendance.student_id,
            )
        return True

    def now_school(self, override: datetime | None = None) -> datetime:
        if override is None:
            return datetime.now(self._timezone)
        if override.tzinfo is None:
            return override.replace(tzinfo=self._timezone)
        return override.astimezone(self._timezone)

    def get_schedule_settings(self, db: Session) -> GateScheduleSettings:
        keys = (
            "jam_batas_terlambat",
            "grace_period_menit",
            "jam_buka_gerbang",
            "jam_tutup_gerbang",
            "hari_aktif_sekolah",
            "mode_libur",
        )
        rows = db.execute(
            select(Setting.key, Setting.value).where(Setting.key.in_(keys))
        ).all()
        mapping = {key: value for key, value in rows}

        return GateScheduleSettings(
            jam_batas_terlambat=_parse_hhmm(
                mapping.get("jam_batas_terlambat"), time(7, 0)
            ),
            grace_period_menit=_parse_int(
                mapping.get("grace_period_menit"), fallback=5, minimum=0
            ),
            jam_buka_gerbang=_parse_hhmm(mapping.get("jam_buka_gerbang"), time(6, 30)),
            jam_tutup_gerbang=_parse_hhmm(
                mapping.get("jam_tutup_gerbang"), time(12, 0)
            ),
            hari_aktif_sekolah=_parse_active_days(mapping.get("hari_aktif_sekolah")),
            mode_libur=_parse_bool(mapping.get("mode_libur"), fallback=False),
        )

    def is_school_notification_active(
        self,
        schedule: GateScheduleSettings,
        target_date: date,
    ) -> bool:
        """Rem hari libur & hari non-aktif sekolah untuk pemicu notifikasi WA."""
        if schedule.mode_libur:
            return False
        weekday_name = WEEKDAY_ID_NAMES[target_date.weekday()]
        return weekday_name in schedule.hari_aktif_sekolah

    def ensure_gate_open(
        self,
        db: Session,
        *,
        now: datetime | None = None,
    ) -> tuple[GateScheduleSettings, datetime]:
        schedule = self.get_schedule_settings(db)
        current_dt = self.now_school(now)
        current_time = current_dt.time().replace(microsecond=0)
        if not (schedule.jam_buka_gerbang <= current_time <= schedule.jam_tutup_gerbang):
            raise GateClosedError(
                jam_buka=schedule.jam_buka_gerbang,
                jam_tutup=schedule.jam_tutup_gerbang,
                current_time=current_time,
            )
        return schedule, current_dt

    @staticmethod
    def evaluate_arrival_status(
        arrival_dt: datetime,
        schedule: GateScheduleSettings,
    ) -> tuple[AttendanceStatus, int]:
        """Menghitung status tepat_waktu vs terlambat dengan memperhitungkan grace_period_menit."""
        base_deadline = datetime.combine(
            arrival_dt.date(),
            schedule.jam_batas_terlambat,
            tzinfo=arrival_dt.tzinfo,
        )
        effective_deadline = base_deadline + timedelta(
            minutes=schedule.grace_period_menit
        )
        arrival_sec = arrival_dt.replace(microsecond=0)

        if arrival_sec <= effective_deadline:
            return AttendanceStatus.TEPAT_WAKTU, 0

        diff_seconds = (arrival_sec - base_deadline).total_seconds()
        menit_terlambat = max(1, int(diff_seconds // 60))
        return AttendanceStatus.TERLAMBAT, menit_terlambat

    def _trigger_late_notification(
        self,
        db: Session,
        attendance: Attendance,
        schedule: GateScheduleSettings,
    ) -> None:
        if attendance.status != AttendanceStatus.TERLAMBAT:
            return
        if not self.is_school_notification_active(schedule, attendance.tanggal):
            logger.info(
                "Notifikasi keterlambatan dilewati (hari libur / non-aktif) untuk attendance_id=%s",
                attendance.id,
            )
            return
        if self._late_notification_hook is not None:
            self._late_notification_hook(db, attendance)
        else:
            logger.info(
                "Hook notifikasi terlambat siap untuk attendance_id=%s student_id=%s menit_terlambat=%s",
                attendance.id,
                attendance.student_id,
                attendance.menit_terlambat,
            )

    def record_gate_attendance(
        self,
        db: Session,
        student: Student,
        metode: AttendanceMethod,
        *,
        photo_bytes: bytes | None = None,
        photo_extension: str = ".jpg",
        dicatat_oleh: UUID | None = None,
        catatan: str | None = None,
        now: datetime | None = None,
        schedule: GateScheduleSettings | None = None,
        allow_overwrite_excused: bool = False,
        recorder_name: str | None = None,
    ) -> RecordedAttendanceResult:
        """Mencatat kehadiran gerbang (anti-duplikasi harian + grace period + proteksi sakit/izin)."""
        active_schedule = schedule or self.get_schedule_settings(db)
        current_dt = self.now_school(now)
        today = current_dt.date()
        jam_masuk = current_dt.time().replace(microsecond=0)

        existing = db.scalar(
            select(Attendance).where(
                Attendance.student_id == student.id,
                Attendance.tanggal == today,
            )
        )
        if existing is not None and existing.status in (
            AttendanceStatus.TEPAT_WAKTU,
            AttendanceStatus.TERLAMBAT,
        ):
            return RecordedAttendanceResult(
                attendance=existing,
                student_name=student.nama,
                already_recorded=True,
                already_excused=False,
            )

        if existing is not None and existing.status in (
            AttendanceStatus.SAKIT,
            AttendanceStatus.IZIN,
        ):
            if not allow_overwrite_excused:
                # Kiosk WAJIB menolak tanpa menimpa DB (AGENTS.md §4B)
                return RecordedAttendanceResult(
                    attendance=existing,
                    student_name=student.nama,
                    already_recorded=False,
                    already_excused=True,
                )

        att_status, menit_terlambat = self.evaluate_arrival_status(
            current_dt, active_schedule
        )

        foto_bukti_url: str | None = None
        if photo_bytes:
            foto_bukti_url = storage_service.save_image(
                StorageCategory.ATTENDANCE_PHOTOS,
                photo_bytes,
                extension=photo_extension,
                prefix=f"{metode.value}_{student.nisn}",
            )

        if existing is not None:
            previous_status = existing.status
            previous_note = (existing.catatan or "").strip()
            final_note = (catatan or "").strip() or None
            if metode == AttendanceMethod.MANUAL and previous_status in (
                AttendanceStatus.SAKIT,
                AttendanceStatus.IZIN,
                AttendanceStatus.TIDAK_HADIR,
            ):
                stamp = current_dt.strftime("%H:%M WITA")
                actor = f" oleh {recorder_name}" if recorder_name else ""
                audit_prefix = f"[Koreksi dari {previous_status.value} ke hadir manual pada {stamp}{actor}]"
                merged_parts = [f"{audit_prefix} {final_note or ''}".strip()]
                if previous_note:
                    merged_parts.append(f"Catatan sebelumnya: {previous_note}")
                final_note = " | ".join(merged_parts)

            existing.jam_masuk = jam_masuk
            existing.metode = metode
            existing.status = att_status
            existing.menit_terlambat = menit_terlambat
            existing.foto_bukti_url = foto_bukti_url
            existing.dicatat_oleh = dicatat_oleh
            existing.catatan = final_note
            attendance = existing
        else:
            attendance = Attendance(
                student_id=student.id,
                tanggal=today,
                jam_masuk=jam_masuk,
                metode=metode,
                status=att_status,
                menit_terlambat=menit_terlambat,
                foto_bukti_url=foto_bukti_url,
                dicatat_oleh=dicatat_oleh,
                catatan=catatan,
            )
            db.add(attendance)

        db.commit()
        db.refresh(attendance)

        self._trigger_late_notification(db, attendance, active_schedule)

        return RecordedAttendanceResult(
            attendance=attendance,
            student_name=student.nama,
            already_recorded=False,
            already_excused=False,
        )

    def record_excused_attendance(
        self,
        db: Session,
        *,
        student: Student,
        excused_status: AttendanceStatus,
        dicatat_oleh: UUID,
        recorder_name: str,
        catatan: str,
        now: datetime | None = None,
    ) -> Attendance:
        """Mencatat status sakit/izin secara cepat (upsert harian, SENYAP tanpa WA).

        Kontrak wajib (AGENTS.md §4C & §4E):
        - jam_masuk=None, metode='manual', menit_terlambat=None, foto_bukti_url=None.
        - Menimpa baris `tidak_hadir` (atau `sakit`/`izin`) dengan jejak audit di `catatan`.
        - Menolak (AlreadyPresentError -> 409) bila siswa sudah `tepat_waktu`/`terlambat`.
        - DILARANG membuat notifikasi atau memanggil Celery task WhatsApp.
        """
        if excused_status not in (AttendanceStatus.SAKIT, AttendanceStatus.IZIN):
            raise ValueError("Status excused hanya mendukung 'sakit' atau 'izin'.")

        current_dt = self.now_school(now)
        today = current_dt.date()
        cleaned_note = catatan.strip()

        existing = db.scalar(
            select(Attendance).where(
                Attendance.student_id == student.id,
                Attendance.tanggal == today,
            )
        )
        if existing is not None and existing.status in (
            AttendanceStatus.TEPAT_WAKTU,
            AttendanceStatus.TERLAMBAT,
        ):
            raise AlreadyPresentError(student.nama, existing.status)

        if existing is not None:
            previous_status = existing.status
            previous_note = (existing.catatan or "").strip()
            stamp = current_dt.strftime("%H:%M WITA")
            audit_prefix = (
                f"[Koreksi dari {previous_status.value} ke {excused_status.value} "
                f"pada {stamp} oleh {recorder_name}]"
            )
            merged_parts = [f"{audit_prefix} {cleaned_note}".strip()]
            if previous_note:
                merged_parts.append(f"Catatan sebelumnya: {previous_note}")

            existing.jam_masuk = None
            existing.metode = AttendanceMethod.MANUAL
            existing.status = excused_status
            existing.menit_terlambat = None
            existing.foto_bukti_url = None
            existing.dicatat_oleh = dicatat_oleh
            existing.catatan = " | ".join(merged_parts)
            attendance = existing
        else:
            attendance = Attendance(
                student_id=student.id,
                tanggal=today,
                jam_masuk=None,
                metode=AttendanceMethod.MANUAL,
                status=excused_status,
                menit_terlambat=None,
                foto_bukti_url=None,
                dicatat_oleh=dicatat_oleh,
                catatan=cleaned_note,
            )
            db.add(attendance)

        db.commit()
        db.refresh(attendance)
        return attendance

    def record_spoofing_incident(
        self,
        db: Session,
        *,
        kiosk_id: str,
        spoofing_score: Decimal,
        photo_bytes: bytes,
        photo_extension: str = ".jpg",
    ) -> SpoofingLog:
        """Menyimpan barang bukti spoofing ke storage/spoofing_evidence/ dan mencatat ke spoofing_logs."""
        foto_bukti_url = storage_service.save_image(
            StorageCategory.SPOOFING_EVIDENCE,
            photo_bytes,
            extension=photo_extension,
            prefix=kiosk_id,
        )
        log_entry = SpoofingLog(
            kiosk_id=kiosk_id,
            foto_bukti_url=foto_bukti_url,
            spoofing_score=spoofing_score,
            ditindak_oleh=None,
            catatan=None,
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)
        return log_entry


attendance_service = AttendanceService()
