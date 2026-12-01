from datetime import date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.core.config import settings
from app.core.security import require_staff
from app.db.session import get_db
from app.models import SpoofingLog, Teacher
from app.schemas.spoofing_logs import (
    SpoofingLogItem,
    SpoofingLogListResponse,
    SpoofingLogReviewRequest,
)
from app.services.storage_service import storage_service

router = APIRouter(prefix="/spoofing-logs", tags=["spoofing-logs"])


def _to_item(log: SpoofingLog, reviewer_name: str | None) -> SpoofingLogItem:
    return SpoofingLogItem(
        id=log.id,
        kiosk_id=log.kiosk_id,
        foto_bukti_url=storage_service.build_media_url(log.foto_bukti_url),
        spoofing_score=round(float(log.spoofing_score), 4),
        reviewed=log.ditindak_oleh is not None,
        ditindak_oleh=log.ditindak_oleh,
        ditindak_oleh_nama=reviewer_name,
        catatan=log.catatan,
        created_at=log.created_at,
    )


@router.get("", response_model=SpoofingLogListResponse)
def list_spoofing_logs(
    tanggal: date | None = Query(
        default=None, description="Filter tanggal kejadian WITA (YYYY-MM-DD)"
    ),
    kiosk_id: str | None = Query(
        default=None, max_length=50, description="Filter asal kiosk (mis. kiosk-1)"
    ),
    reviewed: bool | None = Query(
        default=None, description="Filter status tinjauan (true=sudah, false=belum)"
    ),
    limit: int = Query(default=100, ge=1, le=200),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> SpoofingLogListResponse:
    """Mengembalikan daftar insiden anti-spoofing untuk ditinjau Guru Piket / Admin."""
    reviewer = aliased(Teacher)
    stmt = (
        select(SpoofingLog, reviewer.nama)
        .outerjoin(reviewer, SpoofingLog.ditindak_oleh == reviewer.id)
    )

    if tanggal is not None:
        tz = ZoneInfo(settings.SCHOOL_TIMEZONE)
        day_start = datetime.combine(tanggal, time.min, tzinfo=tz)
        day_end = day_start + timedelta(days=1)
        stmt = stmt.where(
            SpoofingLog.created_at >= day_start,
            SpoofingLog.created_at < day_end,
        )

    if kiosk_id is not None and kiosk_id.strip():
        stmt = stmt.where(SpoofingLog.kiosk_id == kiosk_id.strip())

    if reviewed is True:
        stmt = stmt.where(SpoofingLog.ditindak_oleh.is_not(None))
    elif reviewed is False:
        stmt = stmt.where(SpoofingLog.ditindak_oleh.is_(None))

    stmt = stmt.order_by(SpoofingLog.created_at.desc()).limit(limit)
    rows = db.execute(stmt).all()

    items = [_to_item(log, reviewer_name) for log, reviewer_name in rows]
    reviewed_count = sum(1 for item in items if item.reviewed)
    unreviewed_count = len(items) - reviewed_count

    db_kiosk_ids = db.scalars(
        select(SpoofingLog.kiosk_id).distinct().order_by(SpoofingLog.kiosk_id.asc())
    ).all()
    available_kiosk_ids = sorted(
        set(settings.KIOSK_API_KEYS.keys()) | set(db_kiosk_ids)
    )

    return SpoofingLogListResponse(
        total=len(items),
        reviewed_count=reviewed_count,
        unreviewed_count=unreviewed_count,
        available_kiosk_ids=available_kiosk_ids,
        items=items,
    )


@router.patch("/{log_id}/review", response_model=SpoofingLogItem)
def review_spoofing_log(
    log_id: UUID,
    payload: SpoofingLogReviewRequest,
    current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> SpoofingLogItem:
    """Mencatat hasil verifikasi lapangan Guru Piket atas insiden spoofing."""
    cleaned_note = payload.catatan.strip()
    if len(cleaned_note) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Catatan hasil verifikasi minimal 3 karakter.",
        )

    log = db.scalar(select(SpoofingLog).where(SpoofingLog.id == log_id))
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Log insiden spoofing tidak ditemukan.",
        )

    log.catatan = cleaned_note
    log.ditindak_oleh = current_user.id
    db.commit()
    db.refresh(log)

    return _to_item(log, current_user.nama)
