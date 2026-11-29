from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import AttendanceStatus


class PatroliNisnItem(BaseModel):
    attendance_id: UUID
    student_id: UUID
    nisn: str
    student_name: str
    nama_kelas: str
    tanggal: date
    jam_masuk: str | None = None
    status: AttendanceStatus
    menit_terlambat: int | None = None
    foto_kiosk_url: str | None = None
    foto_referensi_url: str | None = None
    dicatat_oleh: UUID | None = None
    dicatat_oleh_nama: str | None = None
    catatan: str | None = None
    created_at: datetime


class PatroliNisnListResponse(BaseModel):
    tanggal: date
    total: int
    active_count: int
    rejected_count: int
    items: list[PatroliNisnItem]


class PatroliNisnRejectRequest(BaseModel):
    alasan: str = Field(
        min_length=3,
        max_length=500,
        description="Alasan pembatalan kehadiran jalur NISN oleh guru piket",
    )


class PatroliNisnRejectResponse(BaseModel):
    item: PatroliNisnItem
    notification_eligible: bool
    message: str
