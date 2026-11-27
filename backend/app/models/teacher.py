from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, Enum, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import TeacherRole

if TYPE_CHECKING:
    from app.models.attendance import Attendance
    from app.models.school_class import SchoolClass
    from app.models.setting import Setting
    from app.models.spoofing_log import SpoofingLog


class Teacher(Base):
    __tablename__ = "teachers"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    nama: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(
        String(150), unique=True, nullable=False, index=True
    )
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    no_hp: Mapped[str | None] = mapped_column(String(20), nullable=True)
    role: Mapped[TeacherRole] = mapped_column(
        Enum(
            TeacherRole,
            name="teacher_role",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    homeroom_classes: Mapped[list["SchoolClass"]] = relationship(
        back_populates="wali_kelas"
    )
    recorded_attendances: Mapped[list["Attendance"]] = relationship(
        back_populates="recorder"
    )
    reviewed_spoofing_logs: Mapped[list["SpoofingLog"]] = relationship(
        back_populates="reviewer"
    )
    updated_settings: Mapped[list["Setting"]] = relationship(
        back_populates="updater"
    )
