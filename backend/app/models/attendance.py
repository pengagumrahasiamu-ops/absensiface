from datetime import date, datetime, time
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import (
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Text,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import AttendanceMethod, AttendanceStatus

if TYPE_CHECKING:
    from app.models.notification import Notification
    from app.models.student import Student
    from app.models.teacher import Teacher


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (
        UniqueConstraint("student_id", "tanggal", name="uq_attendance_student_tanggal"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    student_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tanggal: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    jam_masuk: Mapped[time | None] = mapped_column(Time, nullable=True)
    metode: Mapped[AttendanceMethod | None] = mapped_column(
        Enum(
            AttendanceMethod,
            name="attendance_method",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=True,
    )
    status: Mapped[AttendanceStatus] = mapped_column(
        Enum(
            AttendanceStatus,
            name="attendance_status",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
    )
    menit_terlambat: Mapped[int | None] = mapped_column(Integer, nullable=True)
    foto_bukti_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    dicatat_oleh: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("teachers.id", ondelete="SET NULL"),
        nullable=True,
    )
    catatan: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    student: Mapped["Student"] = relationship(back_populates="attendances")
    recorder: Mapped["Teacher | None"] = relationship(
        back_populates="recorded_attendances"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="attendance"
    )
