from typing import Literal

from pydantic import BaseModel

from app.models import AttendanceStatus

KioskScanResultType = Literal[
    "matched",
    "already_recorded",
    "already_excused",
    "unrecognized",
    "spoofing_detected",
    "no_face_detected",
]

KioskNisnResultType = Literal["recorded", "already_recorded", "already_excused"]


class KioskScanFaceResponse(BaseModel):
    """Respons minimal kiosk sesuai prinsip minimisasi data UU PDP (tanpa NISN/foto referensi)."""

    result: KioskScanResultType
    message: str
    block_nisn: bool = False
    allow_nisn: bool = False
    student_name: str | None = None
    status: AttendanceStatus | None = None
    jam_masuk: str | None = None
    menit_terlambat: int | None = None


class KioskNisnAttendanceResponse(BaseModel):
    """Respons konfirmasi jalur cadangan Input NISN (tanpa mengembalikan NISN/foto referensi)."""

    result: KioskNisnResultType
    message: str
    student_name: str
    status: AttendanceStatus
    jam_masuk: str | None = None
    menit_terlambat: int | None = None
