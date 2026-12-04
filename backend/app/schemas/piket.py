from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import AttendanceMethod, AttendanceStatus


class PiketStudentSearchItem(BaseModel):
    student_id: UUID
    nisn: str
    nama: str
    class_id: UUID
    nama_kelas: str
    tingkat: str
    attendance_id: UUID | None = None
    tanggal: date
    status: AttendanceStatus | None = None
    metode: AttendanceMethod | None = None
    jam_masuk: str | None = None
    menit_terlambat: int | None = None
    catatan: str | None = None
    dicatat_oleh_nama: str | None = None


class PiketStudentSearchResponse(BaseModel):
    tanggal: date
    query: str
    total: int
    items: list[PiketStudentSearchItem]


class ManualAttendanceRequest(BaseModel):
    student_id: UUID
    catatan: str = Field(
        min_length=3,
        max_length=500,
        description="Alasan singkat pencatatan manual oleh guru piket",
    )


class ExcusedAttendanceRequest(BaseModel):
    student_id: UUID
    status: Literal["sakit", "izin"] = Field(
        description="Status ketidakhadiran berizin: hanya 'sakit' atau 'izin' (tanpa dispensasi)"
    )
    catatan: str = Field(
        min_length=3,
        max_length=500,
        description="Alasan singkat sakit/izin yang dicatat guru piket",
    )


class ManualAttendanceItem(BaseModel):
    attendance_id: UUID
    student_id: UUID
    nisn: str
    student_name: str
    nama_kelas: str
    tanggal: date
    jam_masuk: str | None = None
    metode: AttendanceMethod | None = None
    status: AttendanceStatus
    menit_terlambat: int | None = None
    foto_bukti_url: str | None = None
    dicatat_oleh: UUID | None = None
    dicatat_oleh_nama: str | None = None
    catatan: str | None = None
    created_at: datetime


class ManualHistoryResponse(BaseModel):
    tanggal: date
    total: int
    items: list[ManualAttendanceItem]
