from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.core.security import require_staff
from app.db.session import get_db
from app.models import (
    Attendance,
    AttendanceMethod,
    AttendanceStatus,
    FaceData,
    SchoolClass,
    Student,
    Teacher,
)
from app.schemas.patroli_nisn import (
    PatroliNisnItem,
    PatroliNisnListResponse,
    PatroliNisnRejectRequest,
    PatroliNisnRejectResponse,
)
from app.services.attendance_service import attendance_service
from app.services.storage_service import storage_service

router = APIRouter(prefix="/patroli-nisn", tags=["patroli-nisn"])


def _get_latest_reference_photo_map(
    db: Session, student_ids: list[UUID]
) -> dict[UUID, str]:
    if not student_ids:
        return {}
    rows = db.execute(
        select(FaceData.student_id, FaceData.foto_referensi_url)
        .where(
            FaceData.student_id.in_(student_ids),
            FaceData.is_active.is_(True),
        )
        .order_by(FaceData.student_id.asc(), FaceData.created_at.desc())
    ).all()

    ref_map: dict[UUID, str] = {}
    for sid, foto_ref in rows:
        if sid not in ref_map and foto_ref:
            ref_map[sid] = foto_ref
    return ref_map


def _build_item(
    att: Attendance,
    student: Student,
    school_class: SchoolClass,
    recorder_name: str | None,
    ref_photo_path: str | None,
) -> PatroliNisnItem:
    return PatroliNisnItem(
        attendance_id=att.id,
        student_id=student.id,
        nisn=student.nisn,
        student_name=student.nama,
        nama_kelas=school_class.nama_kelas,
        tanggal=att.tanggal,
        jam_masuk=att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None,
        status=att.status,
        menit_terlambat=att.menit_terlambat,
        foto_kiosk_url=storage_service.build_media_url(att.foto_bukti_url),
        foto_referensi_url=storage_service.build_media_url(ref_photo_path),
        dicatat_oleh=att.dicatat_oleh,
        dicatat_oleh_nama=recorder_name,
        catatan=att.catatan,
        created_at=att.created_at,
    )


@router.get("", response_model=PatroliNisnListResponse)
def list_patroli_nisn(
    tanggal: date | None = Query(
        default=None, description="Tanggal kehadiran jalur NISN (YYYY-MM-DD)"
    ),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> PatroliNisnListResponse:
    """Daftar kehadiran jalur NISN untuk audit berdampingan foto kiosk vs foto referensi."""
    target_date = tanggal or attendance_service.now_school().date()
    recorder = aliased(Teacher)

    rows = db.execute(
        select(Attendance, Student, SchoolClass, recorder.nama)
        .join(Student, Attendance.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .outerjoin(recorder, Attendance.dicatat_oleh == recorder.id)
        .where(
            Attendance.tanggal == target_date,
            Attendance.metode == AttendanceMethod.NISN,
        )
        .order_by(Attendance.created_at.desc())
    ).all()

    student_ids = list({student.id for _, student, _, _ in rows})
    ref_map = _get_latest_reference_photo_map(db, student_ids)

    items = [
        _build_item(att, student, school_class, recorder_name, ref_map.get(student.id))
        for att, student, school_class, recorder_name in rows
    ]
    rejected_count = sum(
        1 for item in items if item.status == AttendanceStatus.TIDAK_HADIR
    )
    active_count = len(items) - rejected_count

    return PatroliNisnListResponse(
        tanggal=target_date,
        total=len(items),
        active_count=active_count,
        rejected_count=rejected_count,
        items=items,
    )


@router.post("/{attendance_id}/reject", response_model=PatroliNisnRejectResponse)
def reject_patroli_nisn(
    attendance_id: UUID,
    payload: PatroliNisnRejectRequest,
    current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> PatroliNisnRejectResponse:
    """Membatalkan kehadiran jalur NISN yang terindikasi tidak cocok (titip absen).

    Mengembalikan status ke `tidak_hadir`, mengosongkan jam_masuk & menit_terlambat,
    menyimpan jejak audit guru pembatal + waktu + alasan, dan memicu hook notifikasi WA.
    """
    cleaned_reason = payload.alasan.strip()
    if len(cleaned_reason) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Alasan pembatalan minimal 3 karakter.",
        )

    row = db.execute(
        select(Attendance, Student, SchoolClass)
        .join(Student, Attendance.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .where(Attendance.id == attendance_id)
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rekam kehadiran tidak ditemukan.",
        )

    att, student, school_class = row
    if att.metode != AttendanceMethod.NISN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hanya kehadiran dari jalur Input NISN yang dapat dibatalkan melalui Patroli NISN.",
        )
    if att.status == AttendanceStatus.TIDAK_HADIR:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kehadiran ini sudah pernah ditolak / dibatalkan sebelumnya.",
        )

    now_wita = attendance_service.now_school()
    audit_note = (
        f"[DIBATALKAN PATROLI NISN | {now_wita.strftime('%Y-%m-%d %H:%M')} WITA | "
        f"oleh {current_user.nama}] {cleaned_reason}"
    )

    att.status = AttendanceStatus.TIDAK_HADIR
    att.jam_masuk = None
    att.menit_terlambat = None
    att.dicatat_oleh = current_user.id
    att.catatan = audit_note

    db.commit()
    db.refresh(att)

    notification_eligible = attendance_service.trigger_rejected_nisn_notification(
        db, att
    )

    ref_map = _get_latest_reference_photo_map(db, [student.id])
    item = _build_item(
        att, student, school_class, current_user.nama, ref_map.get(student.id)
    )

    return PatroliNisnRejectResponse(
        item=item,
        notification_eligible=notification_eligible,
        message=(
            f"Kehadiran jalur NISN milik {student.nama} telah dibatalkan menjadi "
            "tidak hadir dan tercatat dalam jejak audit."
        ),
    )
