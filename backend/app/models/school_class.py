from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.student import Student
    from app.models.teacher import Teacher


class SchoolClass(Base):
    __tablename__ = "classes"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    nama_kelas: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    tingkat: Mapped[str] = mapped_column(String(10), nullable=False)
    wali_kelas_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("teachers.id", ondelete="SET NULL"),
        nullable=True,
    )

    wali_kelas: Mapped["Teacher | None"] = relationship(
        back_populates="homeroom_classes"
    )
    students: Mapped[list["Student"]] = relationship(back_populates="school_class")
