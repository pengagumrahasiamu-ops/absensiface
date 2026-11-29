from typing import Literal

from pydantic import BaseModel

from app.models import AttendanceStatus

KioskScanResultType = Literal[
    "matched",
    "already_recorded",
    "unrecognized",
    "spoofing_detected",
    "no_face_detected",
]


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
