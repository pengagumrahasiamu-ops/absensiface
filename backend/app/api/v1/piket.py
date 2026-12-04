from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, aliased

from app.core.security import require_staff
from app.db.session import get_db
from app.models import (
    Attendance,
    AttendanceMethod,
    AttendanceStatus,
    SchoolClass,
    Student,
    Teacher,
)
from app.schemas.piket import (
    ExcusedAttendanceRequest,
    ManualAttendanceItem,
    ManualAttendanceRequest,
    ManualHistoryResponse,
    PiketStudentSearchItem,
    PiketStudentSearchResponse,
)
from app.services.attendance_service import AlreadyPresentError, attendance_service

router = APIRouter(prefix="/piket", tags=["piket"])


@router.get("/students/search", response_model=PiketStudentSearchResponse)
def search_students_for_piket(
    q: str = Query(default="", max_length=100, description="Cari nama, NISN, atau kelas"),
    tanggal: date | None = Query(default=None, description="Tanggal kehadiran (YYYY-MM-DD)"),
    limit: int = Query(default=30, ge=1, le=100),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> PiketStudentSearchResponse:
    """Mencari siswa aktif beserta status kehadiran pada tanggal target."""
    target_date = tanggal or attendance_service.now_school().date()
    cleaned_query = q.strip()

    recorder = aliased(Teacher)
    stmt = (
        select(Student, SchoolClass, Attendance, recorder.nama)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .outerjoin(
            Attendance,
            and_(
                Attendance.student_id == Student.id,
                Attendance.tanggal == target_date,
            ),
        )
        .outerjoin(recorder, Attendance.dicatat_oleh == recorder.id)
        .where(Student.status_aktif.is_(True))
    )

    if cleaned_query:
        like_pattern = f"%{cleaned_query}%"
        stmt = stmt.where(
            or_(
                Student.nama.ilike(like_pattern),
                Student.nisn.ilike(like_pattern),
                SchoolClass.nama_kelas.ilike(like_pattern),
            )
        )

    stmt = stmt.order_by(SchoolClass.nama_kelas.asc(), Student.nama.asc()).limit(limit)
    rows = db.execute(stmt).all()

    items: list[PiketStudentSearchItem] = []
    for student, school_class, att, recorder_name in rows:
        items.append(
            PiketStudentSearchItem(
                student_id=student.id,
                nisn=student.nisn,
                nama=student.nama,
                class_id=school_class.id,
                nama_kelas=school_class.nama_kelas,
                tingkat=school_class.tingkat,
                attendance_id=att.id if att else None,
                tanggal=target_date,
                status=att.status if att else None,
                metode=att.metode if att else None,
                jam_masuk=att.jam_masuk.strftime("%H:%M:%S")
                if att and att.jam_masuk
                else None,
                menit_terlambat=att.menit_terlambat if att else None,
                catatan=att.catatan if att else None,
                dicatat_oleh_nama=recorder_name,
            )
        )

    return PiketStudentSearchResponse(
        tanggal=target_date,
        query=cleaned_query,
        total=len(items),
        items=items,
    )


@router.post(
    "/manual-attendance",
    response_model=ManualAttendanceItem,
    status_code=status.HTTP_201_CREATED,
)
def record_manual_attendance(
    payload: ManualAttendanceRequest,
    current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ManualAttendanceItem:
    """Mencatat kehadiran manual oleh Guru Piket / Admin (tanpa foto bukti, wajib catatan)."""
    cleaned_note = payload.catatan.strip()
    if len(cleaned_note) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Catatan alasan pencatatan manual minimal 3 karakter.",
        )

    row = db.execute(
        select(Student, SchoolClass)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .where(
            Student.id == payload.student_id,
            Student.status_aktif.is_(True),
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa aktif tidak ditemukan.",
        )

    student, school_class = row
    recorded = attendance_service.record_gate_attendance(
        db,
        student=student,
        metode=AttendanceMethod.MANUAL,
        photo_bytes=None,
        dicatat_oleh=current_user.id,
        catatan=cleaned_note,
        allow_overwrite_excused=True,
        recorder_name=current_user.nama,
    )

    if recorded.already_recorded:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{student.nama} sudah tercatat hadir hari ini.",
        )

    att = recorded.attendance
    return ManualAttendanceItem(
        attendance_id=att.id,
        student_id=student.id,
        nisn=student.nisn,
        student_name=student.nama,
        nama_kelas=school_class.nama_kelas,
        tanggal=att.tanggal,
        jam_masuk=att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None,
        metode=att.metode,
        status=att.status,
        menit_terlambat=att.menit_terlambat,
        foto_bukti_url=att.foto_bukti_url,
        dicatat_oleh=att.dicatat_oleh,
        dicatat_oleh_nama=current_user.nama,
        catatan=att.catatan,
        created_at=att.created_at,
    )


@router.post(
    "/excused-attendance",
    response_model=ManualAttendanceItem,
    status_code=status.HTTP_200_OK,
)
def record_excused_attendance(
    payload: ExcusedAttendanceRequest,
    current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ManualAttendanceItem:
    """Mencatat status `sakit` atau `izin` secara cepat oleh Guru Piket (SENYAP tanpa WA).

    Logika upsert harian (AGENTS.md §4C & §4E):
    - Belum ada baris -> buat baris baru (`jam_masuk=None`, `metode='manual'`, `foto_bukti_url=None`).
    - Sudah `tidak_hadir` (atau `sakit`/`izin`) -> timpa dengan jejak audit di `catatan`.
    - Sudah `tepat_waktu` atau `terlambat` -> tolak HTTP 409 Conflict.
    - Dilarang membuat baris `notifications` atau memicu Celery task WhatsApp.
    """
    cleaned_note = payload.catatan.strip()
    if len(cleaned_note) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Catatan alasan sakit/izin minimal 3 karakter.",
        )

    row = db.execute(
        select(Student, SchoolClass)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .where(
            Student.id == payload.student_id,
            Student.status_aktif.is_(True),
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa aktif tidak ditemukan.",
        )

    student, school_class = row
    excused_enum = (
        AttendanceStatus.SAKIT
        if payload.status == "sakit"
        else AttendanceStatus.IZIN
    )

    try:
        att = attendance_service.record_excused_attendance(
            db,
            student=student,
            excused_status=excused_enum,
            dicatat_oleh=current_user.id,
            recorder_name=current_user.nama,
            catatan=cleaned_note,
        )
    except AlreadyPresentError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc

    return ManualAttendanceItem(
        attendance_id=att.id,
        student_id=student.id,
        nisn=student.nisn,
        student_name=student.nama,
        nama_kelas=school_class.nama_kelas,
        tanggal=att.tanggal,
        jam_masuk=att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None,
        metode=att.metode,
        status=att.status,
        menit_terlambat=att.menit_terlambat,
        foto_bukti_url=att.foto_bukti_url,
        dicatat_oleh=att.dicatat_oleh,
        dicatat_oleh_nama=current_user.nama,
        catatan=att.catatan,
        created_at=att.created_at,
    )


@router.get("/manual-history", response_model=ManualHistoryResponse)
def get_manual_attendance_history(
    tanggal: date | None = Query(default=None, description="Filter tanggal (YYYY-MM-DD)"),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ManualHistoryResponse:
    """Mengembalikan riwayat kehadiran manual harian beserta nama guru pencatat."""
    target_date = tanggal or attendance_service.now_school().date()
    recorder = aliased(Teacher)

    stmt = (
        select(Attendance, Student, SchoolClass, recorder.nama)
        .join(Student, Attendance.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .outerjoin(recorder, Attendance.dicatat_oleh == recorder.id)
        .where(
            Attendance.tanggal == target_date,
            Attendance.metode == AttendanceMethod.MANUAL,
        )
        .order_by(Attendance.created_at.desc())
    )
    rows = db.execute(stmt).all()

    items = [
        ManualAttendanceItem(
            attendance_id=att.id,
            student_id=student.id,
            nisn=student.nisn,
            student_name=student.nama,
            nama_kelas=school_class.nama_kelas,
            tanggal=att.tanggal,
            jam_masuk=att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None,
            metode=att.metode,
            status=att.status,
            menit_terlambat=att.menit_terlambat,
            foto_bukti_url=att.foto_bukti_url,
            dicatat_oleh=att.dicatat_oleh,
            dicatat_oleh_nama=recorder_name,
            catatan=att.catatan,
            created_at=att.created_at,
        )
        for att, student, school_class, recorder_name in rows
    ]

    return ManualHistoryResponse(
        tanggal=target_date,
        total=len(items),
        items=items,
    )
