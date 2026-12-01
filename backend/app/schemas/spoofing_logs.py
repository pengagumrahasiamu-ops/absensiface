from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class SpoofingLogItem(BaseModel):
    """Item log insiden spoofing — TANPA student_id sesuai PRD & AGENTS.md."""

    id: UUID
    kiosk_id: str
    foto_bukti_url: str | None = None
    spoofing_score: float
    reviewed: bool
    ditindak_oleh: UUID | None = None
    ditindak_oleh_nama: str | None = None
    catatan: str | None = None
    created_at: datetime


class SpoofingLogListResponse(BaseModel):
    total: int
    reviewed_count: int
    unreviewed_count: int
    available_kiosk_ids: list[str]
    items: list[SpoofingLogItem]


class SpoofingLogReviewRequest(BaseModel):
    catatan: str = Field(
        min_length=3,
        max_length=500,
        description="Hasil verifikasi lapangan guru piket (benar spoofing atau false reject)",
    )
