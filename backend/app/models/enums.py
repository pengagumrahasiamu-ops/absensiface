from enum import StrEnum


class TeacherRole(StrEnum):
    ADMIN = "admin"
    GURU_PIKET = "guru_piket"


class Gender(StrEnum):
    L = "L"
    P = "P"


class GuardianRelation(StrEnum):
    AYAH = "ayah"
    IBU = "ibu"
    WALI = "wali"


class AttendanceMethod(StrEnum):
    WAJAH = "wajah"
    NISN = "nisn"
    MANUAL = "manual"


class AttendanceStatus(StrEnum):
    TEPAT_WAKTU = "tepat_waktu"
    TERLAMBAT = "terlambat"
    TIDAK_HADIR = "tidak_hadir"
    SAKIT = "sakit"
    IZIN = "izin"


class NotificationType(StrEnum):
    TERLAMBAT = "terlambat"
    TIDAK_HADIR = "tidak_hadir"


class NotificationStatus(StrEnum):
    MENUNGGU = "menunggu"
    TERKIRIM = "terkirim"
    GAGAL = "gagal"
