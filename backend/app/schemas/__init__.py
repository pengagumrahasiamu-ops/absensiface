from app.schemas.auth import LoginRequest, TokenResponse, UserProfile
from app.schemas.kiosk import (
    KioskNisnAttendanceResponse,
    KioskNisnResultType,
    KioskScanFaceResponse,
    KioskScanResultType,
)

__all__ = [
    "KioskNisnAttendanceResponse",
    "KioskNisnResultType",
    "KioskScanFaceResponse",
    "KioskScanResultType",
    "LoginRequest",
    "TokenResponse",
    "UserProfile",
]
