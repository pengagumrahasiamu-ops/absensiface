from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.teacher import Teacher


class SpoofingLog(Base):
    """Log insiden anti-spoofing — TANPA student_id sesuai PRD & AGENTS.md."""

    __tablename__ = "spoofing_logs"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    kiosk_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    foto_bukti_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    spoofing_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    ditindak_oleh: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("teachers.id", ondelete="SET NULL"),
        nullable=True,
    )
    catatan: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )

    reviewer: Mapped["Teacher | None"] = relationship(
        back_populates="reviewed_spoofing_logs"
    )
