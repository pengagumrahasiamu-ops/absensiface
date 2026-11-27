from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, String, func, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import Gender

if TYPE_CHECKING:
    from app.models.attendance import Attendance
    from app.models.face_data import FaceData
    from app.models.guardian import Guardian
    from app.models.notification import Notification
    from app.models.school_class import SchoolClass


class Student(Base):
    __tablename__ = "students"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    nisn: Mapped[str] = mapped_column(
        String(20), unique=True, nullable=False, index=True
    )
    nama: Mapped[str] = mapped_column(String(150), nullable=False)
    class_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("classes.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    jenis_kelamin: Mapped[Gender] = mapped_column(
        Enum(
            Gender,
            name="jenis_kelamin_enum",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
    )
    status_aktif: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    school_class: Mapped["SchoolClass"] = relationship(back_populates="students")
    guardians: Mapped[list["Guardian"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    face_samples: Mapped[list["FaceData"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    attendances: Mapped[list["Attendance"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
