from collections.abc import Callable
import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, aliased

from app.core.security import hash_password, require_admin
from app.db.session import get_db
from app.models import FaceData, Guardian, SchoolClass, Student, Teacher
from app.schemas.master_data import (
    ClassCreateRequest,
    ClassItem,
    ClassUpdateRequest,
    GuardianCreateRequest,
    GuardianItem,
    GuardianUpdateRequest,
    StudentCreateRequest,
    StudentItem,
    StudentUpdateRequest,
    TeacherCreateRequest,
    TeacherItem,
    TeacherUpdateRequest,
)
from app.services.storage_service import storage_service
from app.services.whatsapp_service import normalize_whatsapp_number

router = APIRouter(prefix="/master-data", tags=["master-data"])

NISN_DIGITS = re.compile(r"^[0-9]{4,20}$")

# Hook untuk ISSUE-15 (Penghapusan Biometrik Permanen UU PDP saat status_aktif -> false)
StudentDeactivationHook = Callable[[Session, UUID], int]
_student_deactivation_hook: StudentDeactivationHook | None = None


def register_student_deactivation_hook(hook: StudentDeactivationHook) -> None:
    global _student_deactivation_hook
    _student_deactivation_hook = hook


# ==============================================================================
# CLASSES
# ==============================================================================
@router.get("/classes", response_model=list[ClassItem])
def list_classes(
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[ClassItem]:
    homeroom = aliased(Teacher)
    count_subq = (
        select(Student.class_id, func.count(Student.id).label("cnt"))
        .group_by(Student.class_id)
        .subquery()
    )
    rows = db.execute(
        select(SchoolClass, homeroom.nama, func.coalesce(count_subq.c.cnt, 0))
        .outerjoin(homeroom, SchoolClass.wali_kelas_id == homeroom.id)
        .outerjoin(count_subq, SchoolClass.id == count_subq.c.class_id)
        .order_by(SchoolClass.tingkat.asc(), SchoolClass.nama_kelas.asc())
    ).all()

    return [
        ClassItem(
            id=cls.id,
            nama_kelas=cls.nama_kelas,
            tingkat=cls.tingkat,
            wali_kelas_id=cls.wali_kelas_id,
            wali_kelas_nama=wali_name,
            student_count=int(cnt or 0),
        )
        for cls, wali_name, cnt in rows
    ]


@router.post("/classes", response_model=ClassItem, status_code=status.HTTP_201_CREATED)
def create_class(
    payload: ClassCreateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ClassItem:
    nama_kelas = payload.nama_kelas.strip()
    tingkat = payload.tingkat.strip().upper()
    existing = db.scalar(
        select(SchoolClass).where(func.lower(SchoolClass.nama_kelas) == nama_kelas.lower())
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Kelas '{nama_kelas}' sudah terdaftar.",
        )

    wali_nama: str | None = None
    if payload.wali_kelas_id is not None:
        wali = db.get(Teacher, payload.wali_kelas_id)
        if wali is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Guru wali kelas tidak ditemukan.",
            )
        wali_nama = wali.nama

    cls = SchoolClass(
        nama_kelas=nama_kelas,
        tingkat=tingkat,
        wali_kelas_id=payload.wali_kelas_id,
    )
    db.add(cls)
    db.commit()
    db.refresh(cls)
    return ClassItem(
        id=cls.id,
        nama_kelas=cls.nama_kelas,
        tingkat=cls.tingkat,
        wali_kelas_id=cls.wali_kelas_id,
        wali_kelas_nama=wali_nama,
        student_count=0,
    )


@router.put("/classes/{class_id}", response_model=ClassItem)
def update_class(
    class_id: UUID,
    payload: ClassUpdateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ClassItem:
    cls = db.get(SchoolClass, class_id)
    if cls is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kelas tidak ditemukan.",
        )

    fields_set = payload.model_fields_set
    if "nama_kelas" in fields_set and payload.nama_kelas is not None:
        cleaned = payload.nama_kelas.strip()
        dup = db.scalar(
            select(SchoolClass).where(
                func.lower(SchoolClass.nama_kelas) == cleaned.lower(),
                SchoolClass.id != class_id,
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Nama kelas '{cleaned}' sudah digunakan.",
            )
        cls.nama_kelas = cleaned

    if "tingkat" in fields_set and payload.tingkat is not None:
        cls.tingkat = payload.tingkat.strip().upper()

    if "wali_kelas_id" in fields_set:
        if payload.wali_kelas_id is not None and db.get(Teacher, payload.wali_kelas_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Guru wali kelas tidak ditemukan.",
            )
        cls.wali_kelas_id = payload.wali_kelas_id

    db.commit()
    db.refresh(cls)

    wali = db.get(Teacher, cls.wali_kelas_id) if cls.wali_kelas_id else None
    cnt = db.scalar(
        select(func.count(Student.id)).where(Student.class_id == cls.id)
    )
    return ClassItem(
        id=cls.id,
        nama_kelas=cls.nama_kelas,
        tingkat=cls.tingkat,
        wali_kelas_id=cls.wali_kelas_id,
        wali_kelas_nama=wali.nama if wali else None,
        student_count=int(cnt or 0),
    )


@router.delete("/classes/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(
    class_id: UUID,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    cls = db.get(SchoolClass, class_id)
    if cls is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kelas tidak ditemukan.",
        )

    student_count = db.scalar(
        select(func.count(Student.id)).where(Student.class_id == class_id)
    )
    if student_count and student_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kelas tidak dapat dihapus karena masih memiliki siswa terdaftar.",
        )

    db.delete(cls)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ==============================================================================
# STUDENTS
# ==============================================================================
def _build_student_item(
    db: Session, student: Student, school_class: SchoolClass
) -> StudentItem:
    face_cnt = db.scalar(
        select(func.count(FaceData.id)).where(
            FaceData.student_id == student.id,
            FaceData.is_active.is_(True),
        )
    )
    guardian_cnt = db.scalar(
        select(func.count(Guardian.id)).where(Guardian.student_id == student.id)
    )
    return StudentItem(
        id=student.id,
        nisn=student.nisn,
        nama=student.nama,
        class_id=school_class.id,
        nama_kelas=school_class.nama_kelas,
        tingkat=school_class.tingkat,
        jenis_kelamin=student.jenis_kelamin,
        status_aktif=student.status_aktif,
        active_face_count=int(face_cnt or 0),
        guardian_count=int(guardian_cnt or 0),
        created_at=student.created_at,
    )


@router.get("/students", response_model=list[StudentItem])
def list_students(
    q: str = Query(default="", max_length=100),
    class_id: UUID | None = Query(default=None),
    status_aktif: bool | None = Query(default=None),
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[StudentItem]:
    face_subq = (
        select(FaceData.student_id, func.count(FaceData.id).label("face_cnt"))
        .where(FaceData.is_active.is_(True))
        .group_by(FaceData.student_id)
        .subquery()
    )
    guardian_subq = (
        select(Guardian.student_id, func.count(Guardian.id).label("guardian_cnt"))
        .group_by(Guardian.student_id)
        .subquery()
    )

    stmt = (
        select(
            Student,
            SchoolClass,
            func.coalesce(face_subq.c.face_cnt, 0),
            func.coalesce(guardian_subq.c.guardian_cnt, 0),
        )
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .outerjoin(face_subq, Student.id == face_subq.c.student_id)
        .outerjoin(guardian_subq, Student.id == guardian_subq.c.student_id)
    )

    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Student.nama.ilike(like),
                Student.nisn.ilike(like),
                SchoolClass.nama_kelas.ilike(like),
            )
        )
    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)
    if status_aktif is not None:
        stmt = stmt.where(Student.status_aktif.is_(status_aktif))

    stmt = stmt.order_by(SchoolClass.nama_kelas.asc(), Student.nama.asc())
    rows = db.execute(stmt).all()
    return [
        StudentItem(
            id=stu.id,
            nisn=stu.nisn,
            nama=stu.nama,
            class_id=cls.id,
            nama_kelas=cls.nama_kelas,
            tingkat=cls.tingkat,
            jenis_kelamin=stu.jenis_kelamin,
            status_aktif=stu.status_aktif,
            active_face_count=int(face_cnt or 0),
            guardian_count=int(guardian_cnt or 0),
            created_at=stu.created_at,
        )
        for stu, cls, face_cnt, guardian_cnt in rows
    ]


@router.post("/students", response_model=StudentItem, status_code=status.HTTP_201_CREATED)
def create_student(
    payload: StudentCreateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StudentItem:
    cleaned_nisn = payload.nisn.strip()
    if not NISN_DIGITS.match(cleaned_nisn):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="NISN harus berupa angka 4-20 digit.",
        )

    if db.scalar(select(Student).where(Student.nisn == cleaned_nisn)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"NISN '{cleaned_nisn}' sudah terdaftar.",
        )

    cls = db.get(SchoolClass, payload.class_id)
    if cls is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kelas tujuan tidak ditemukan.",
        )

    stu = Student(
        nisn=cleaned_nisn,
        nama=payload.nama.strip(),
        class_id=cls.id,
        jenis_kelamin=payload.jenis_kelamin,
        status_aktif=payload.status_aktif,
    )
    db.add(stu)
    db.commit()
    db.refresh(stu)
    return _build_student_item(db, stu, cls)


@router.put("/students/{student_id}", response_model=StudentItem)
def update_student(
    student_id: UUID,
    payload: StudentUpdateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StudentItem:
    stu = db.get(Student, student_id)
    if stu is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa tidak ditemukan.",
        )

    was_active = stu.status_aktif
    fields_set = payload.model_fields_set

    if "nisn" in fields_set and payload.nisn is not None:
        cleaned_nisn = payload.nisn.strip()
        if not NISN_DIGITS.match(cleaned_nisn):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="NISN harus berupa angka 4-20 digit.",
            )
        dup = db.scalar(
            select(Student).where(
                Student.nisn == cleaned_nisn,
                Student.id != student_id,
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"NISN '{cleaned_nisn}' sudah dipakai siswa lain.",
            )
        stu.nisn = cleaned_nisn

    if "nama" in fields_set and payload.nama is not None:
        stu.nama = payload.nama.strip()

    if "class_id" in fields_set and payload.class_id is not None:
        if db.get(SchoolClass, payload.class_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Kelas tidak ditemukan.",
            )
        stu.class_id = payload.class_id

    if "jenis_kelamin" in fields_set and payload.jenis_kelamin is not None:
        stu.jenis_kelamin = payload.jenis_kelamin

    if "status_aktif" in fields_set and payload.status_aktif is not None:
        stu.status_aktif = payload.status_aktif

    db.commit()
    db.refresh(stu)

    # Panggil hook penghapusan biometrik permanen UU PDP bila status_aktif: True -> False
    if was_active and not stu.status_aktif and _student_deactivation_hook is not None:
        _student_deactivation_hook(db, stu.id)

    cls = db.get(SchoolClass, stu.class_id)
    assert cls is not None
    return _build_student_item(db, stu, cls)


@router.delete("/students/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student(
    student_id: UUID,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    stu = db.get(Student, student_id)
    if stu is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa tidak ditemukan.",
        )

    face_paths = db.scalars(
        select(FaceData.foto_referensi_url).where(FaceData.student_id == student_id)
    ).all()
    db.delete(stu)
    db.commit()

    for rel_path in face_paths:
        try:
            storage_service.delete_by_stored_path(rel_path)
        except Exception:  # noqa: BLE001
            pass

    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ==============================================================================
# GUARDIANS
# ==============================================================================
@router.get("/guardians", response_model=list[GuardianItem])
def list_guardians(
    student_id: UUID | None = Query(default=None),
    q: str = Query(default="", max_length=100),
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[GuardianItem]:
    stmt = select(Guardian, Student).join(Student, Guardian.student_id == Student.id)
    if student_id is not None:
        stmt = stmt.where(Guardian.student_id == student_id)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Guardian.nama.ilike(like),
                Guardian.no_whatsapp.ilike(like),
                Student.nama.ilike(like),
                Student.nisn.ilike(like),
            )
        )
    stmt = stmt.order_by(Student.nama.asc(), Guardian.is_primary.desc(), Guardian.nama.asc())
    rows = db.execute(stmt).all()
    return [
        GuardianItem(
            id=g.id,
            student_id=s.id,
            student_name=s.nama,
            student_nisn=s.nisn,
            nama=g.nama,
            hubungan=g.hubungan,
            no_whatsapp=g.no_whatsapp,
            is_primary=g.is_primary,
            created_at=g.created_at,
        )
        for g, s in rows
    ]


@router.post("/guardians", response_model=GuardianItem, status_code=status.HTTP_201_CREATED)
def create_guardian(
    payload: GuardianCreateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> GuardianItem:
    stu = db.get(Student, payload.student_id)
    if stu is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa tidak ditemukan.",
        )

    normalized_wa = normalize_whatsapp_number(payload.no_whatsapp)
    if len(normalized_wa) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Nomor WhatsApp tidak valid (minimal 10 digit).",
        )

    if payload.is_primary:
        db.execute(
            update(Guardian)
            .where(Guardian.student_id == stu.id)
            .values(is_primary=False)
        )

    guardian = Guardian(
        student_id=stu.id,
        nama=payload.nama.strip(),
        hubungan=payload.hubungan,
        no_whatsapp=normalized_wa,
        is_primary=payload.is_primary,
    )
    db.add(guardian)
    db.commit()
    db.refresh(guardian)

    return GuardianItem(
        id=guardian.id,
        student_id=stu.id,
        student_name=stu.nama,
        student_nisn=stu.nisn,
        nama=guardian.nama,
        hubungan=guardian.hubungan,
        no_whatsapp=guardian.no_whatsapp,
        is_primary=guardian.is_primary,
        created_at=guardian.created_at,
    )


@router.put("/guardians/{guardian_id}", response_model=GuardianItem)
def update_guardian(
    guardian_id: UUID,
    payload: GuardianUpdateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> GuardianItem:
    guardian = db.get(Guardian, guardian_id)
    if guardian is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data wali murid tidak ditemukan.",
        )

    fields_set = payload.model_fields_set
    if "nama" in fields_set and payload.nama is not None:
        guardian.nama = payload.nama.strip()
    if "hubungan" in fields_set and payload.hubungan is not None:
        guardian.hubungan = payload.hubungan
    if "no_whatsapp" in fields_set and payload.no_whatsapp is not None:
        normalized_wa = normalize_whatsapp_number(payload.no_whatsapp)
        if len(normalized_wa) < 10:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Nomor WhatsApp tidak valid.",
            )
        guardian.no_whatsapp = normalized_wa
    if "is_primary" in fields_set and payload.is_primary is not None:
        if payload.is_primary:
            db.execute(
                update(Guardian)
                .where(
                    Guardian.student_id == guardian.student_id,
                    Guardian.id != guardian.id,
                )
                .values(is_primary=False)
            )
        guardian.is_primary = payload.is_primary

    db.commit()
    db.refresh(guardian)
    stu = db.get(Student, guardian.student_id)
    assert stu is not None
    return GuardianItem(
        id=guardian.id,
        student_id=stu.id,
        student_name=stu.nama,
        student_nisn=stu.nisn,
        nama=guardian.nama,
        hubungan=guardian.hubungan,
        no_whatsapp=guardian.no_whatsapp,
        is_primary=guardian.is_primary,
        created_at=guardian.created_at,
    )


@router.delete("/guardians/{guardian_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_guardian(
    guardian_id: UUID,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    guardian = db.get(Guardian, guardian_id)
    if guardian is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data wali murid tidak ditemukan.",
        )
    db.delete(guardian)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ==============================================================================
# TEACHERS
# ==============================================================================
@router.get("/teachers", response_model=list[TeacherItem])
def list_teachers(
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[TeacherItem]:
    teachers = db.scalars(
        select(Teacher).order_by(Teacher.role.asc(), Teacher.nama.asc())
    ).all()
    return [
        TeacherItem(
            id=t.id,
            nama=t.nama,
            email=t.email,
            no_hp=t.no_hp,
            role=t.role,
            is_active=t.is_active,
            created_at=t.created_at,
        )
        for t in teachers
    ]


@router.post("/teachers", response_model=TeacherItem, status_code=status.HTTP_201_CREATED)
def create_teacher(
    payload: TeacherCreateRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TeacherItem:
    email_norm = payload.email.strip().lower()
    if (
        db.scalar(select(Teacher).where(func.lower(Teacher.email) == email_norm))
        is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Email '{email_norm}' sudah terdaftar.",
        )

    teacher = Teacher(
        nama=payload.nama.strip(),
        email=email_norm,
        password_hash=hash_password(payload.password),
        no_hp=payload.no_hp.strip() if payload.no_hp else None,
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(teacher)
    db.commit()
    db.refresh(teacher)
    return TeacherItem(
        id=teacher.id,
        nama=teacher.nama,
        email=teacher.email,
        no_hp=teacher.no_hp,
        role=teacher.role,
        is_active=teacher.is_active,
        created_at=teacher.created_at,
    )


@router.put("/teachers/{teacher_id}", response_model=TeacherItem)
def update_teacher(
    teacher_id: UUID,
    payload: TeacherUpdateRequest,
    current_admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TeacherItem:
    teacher = db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Akun guru/admin tidak ditemukan.",
        )

    fields_set = payload.model_fields_set
    if "is_active" in fields_set and payload.is_active is False and teacher.id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Anda tidak dapat menonaktifkan akun admin yang sedang dipakai login.",
        )

    if "nama" in fields_set and payload.nama is not None:
        teacher.nama = payload.nama.strip()
    if "email" in fields_set and payload.email is not None:
        email_norm = payload.email.strip().lower()
        dup = db.scalar(
            select(Teacher).where(
                func.lower(Teacher.email) == email_norm,
                Teacher.id != teacher_id,
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Email '{email_norm}' sudah dipakai akun lain.",
            )
        teacher.email = email_norm
    if "password" in fields_set and payload.password:
        teacher.password_hash = hash_password(payload.password)
    if "no_hp" in fields_set:
        teacher.no_hp = payload.no_hp.strip() if payload.no_hp else None
    if "role" in fields_set and payload.role is not None:
        teacher.role = payload.role
    if "is_active" in fields_set and payload.is_active is not None:
        teacher.is_active = payload.is_active

    db.commit()
    db.refresh(teacher)
    return TeacherItem(
        id=teacher.id,
        nama=teacher.nama,
        email=teacher.email,
        no_hp=teacher.no_hp,
        role=teacher.role,
        is_active=teacher.is_active,
        created_at=teacher.created_at,
    )


@router.delete("/teachers/{teacher_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_teacher(
    teacher_id: UUID,
    current_admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    if teacher_id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Anda tidak dapat menghapus akun admin yang sedang digunakan.",
        )
    teacher = db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Akun guru/admin tidak ditemukan.",
        )
    db.delete(teacher)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
