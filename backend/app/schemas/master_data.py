from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models import Gender, GuardianRelation, TeacherRole


# --- Classes ---
class ClassCreateRequest(BaseModel):
    nama_kelas: str = Field(min_length=1, max_length=50)
    tingkat: str = Field(min_length=1, max_length=10)
    wali_kelas_id: UUID | None = None


class ClassUpdateRequest(BaseModel):
    nama_kelas: str | None = Field(default=None, min_length=1, max_length=50)
    tingkat: str | None = Field(default=None, min_length=1, max_length=10)
    wali_kelas_id: UUID | None = None


class ClassItem(BaseModel):
    id: UUID
    nama_kelas: str
    tingkat: str
    wali_kelas_id: UUID | None = None
    wali_kelas_nama: str | None = None
    student_count: int = 0


# --- Students ---
class StudentCreateRequest(BaseModel):
    nisn: str = Field(min_length=4, max_length=20)
    nama: str = Field(min_length=2, max_length=150)
    class_id: UUID
    jenis_kelamin: Gender
    status_aktif: bool = True


class StudentUpdateRequest(BaseModel):
    nisn: str | None = Field(default=None, min_length=4, max_length=20)
    nama: str | None = Field(default=None, min_length=2, max_length=150)
    class_id: UUID | None = None
    jenis_kelamin: Gender | None = None
    status_aktif: bool | None = None


class StudentItem(BaseModel):
    id: UUID
    nisn: str
    nama: str
    class_id: UUID
    nama_kelas: str
    tingkat: str
    jenis_kelamin: Gender
    status_aktif: bool
    active_face_count: int = 0
    guardian_count: int = 0
    created_at: datetime


# --- Guardians ---
class GuardianCreateRequest(BaseModel):
    student_id: UUID
    nama: str = Field(min_length=2, max_length=150)
    hubungan: GuardianRelation
    no_whatsapp: str = Field(min_length=8, max_length=20)
    is_primary: bool = True


class GuardianUpdateRequest(BaseModel):
    nama: str | None = Field(default=None, min_length=2, max_length=150)
    hubungan: GuardianRelation | None = None
    no_whatsapp: str | None = Field(default=None, min_length=8, max_length=20)
    is_primary: bool | None = None


class GuardianItem(BaseModel):
    id: UUID
    student_id: UUID
    student_name: str
    student_nisn: str
    nama: str
    hubungan: GuardianRelation
    no_whatsapp: str
    is_primary: bool
    created_at: datetime


# --- Teachers ---
class TeacherCreateRequest(BaseModel):
    nama: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=100)
    no_hp: str | None = Field(default=None, max_length=20)
    role: TeacherRole = TeacherRole.GURU_PIKET
    is_active: bool = True


class TeacherUpdateRequest(BaseModel):
    nama: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=6, max_length=100)
    no_hp: str | None = Field(default=None, max_length=20)
    role: TeacherRole | None = None
    is_active: bool | None = None


class TeacherItem(BaseModel):
    id: UUID
    nama: str
    email: str
    no_hp: str | None = None
    role: TeacherRole
    is_active: bool
    created_at: datetime
