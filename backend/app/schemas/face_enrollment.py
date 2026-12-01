from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel


class FaceSampleItem(BaseModel):
    id: UUID
    student_id: UUID
    foto_referensi_url: str | None = None
    kualitas: float
    is_active: bool
    created_at: datetime


class SingleFaceEnrollmentError(BaseModel):
    filename: str
    reason: str


class SingleFaceEnrollmentResponse(BaseModel):
    student_id: UUID
    student_name: str
    nisn: str
    saved_count: int
    failed_count: int
    samples: list[FaceSampleItem]
    errors: list[SingleFaceEnrollmentError]


class BulkFaceEnrollmentItemResult(BaseModel):
    filename: str
    nisn: str | None = None
    student_id: UUID | None = None
    student_name: str | None = None
    status: Literal["success", "failed"]
    sample_id: UUID | None = None
    quality_score: float | None = None
    reason: str | None = None


class BulkFaceEnrollmentResponse(BaseModel):
    total_processed: int
    succeeded_count: int
    failed_count: int
    results: list[BulkFaceEnrollmentItemResult]
