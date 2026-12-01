from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models import GuardianRelation, NotificationStatus, NotificationType


class NotificationClassOption(BaseModel):
    id: UUID
    nama_kelas: str


class NotificationItem(BaseModel):
    id: UUID
    attendance_id: UUID | None = None
    student_id: UUID
    nisn: str
    student_name: str
    class_id: UUID
    nama_kelas: str
    guardian_id: UUID
    guardian_name: str
    guardian_relation: GuardianRelation
    tipe: NotificationType
    no_tujuan: str
    isi_pesan: str
    status: NotificationStatus
    percobaan_ke: int
    error_message: str | None = None
    dikirim_pada: datetime | None = None
    created_at: datetime


class NotificationListResponse(BaseModel):
    total: int
    menunggu_count: int
    terkirim_count: int
    gagal_count: int
    available_classes: list[NotificationClassOption]
    items: list[NotificationItem]


class NotificationResendResponse(BaseModel):
    item: NotificationItem
    queued: bool
    message: str
