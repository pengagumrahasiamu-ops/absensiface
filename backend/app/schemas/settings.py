from datetime import date, datetime
import re

from pydantic import BaseModel, ConfigDict, Field, field_validator

HHMM_PATTERN = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")
VALID_WEEKDAYS = ("senin", "selasa", "rabu", "kamis", "jumat", "sabtu", "minggu")


class WhatsAppTemplateIds(BaseModel):
    model_config = ConfigDict(extra="forbid")

    terlambat: str = Field(max_length=120)
    tidak_hadir: str = Field(max_length=120)


class RetentionStatsSchema(BaseModel):
    attendance_photos_count: int
    spoofing_photos_count: int
    active_biometrics_count: int
    auto_purge_schedule: str


class SchoolSettingsResponse(BaseModel):
    """10 kunci wajib tabel `settings` (TANPA token rahasia `.env`)."""

    jam_batas_terlambat: str
    grace_period_menit: int
    jam_buka_gerbang: str
    jam_tutup_gerbang: str
    hari_aktif_sekolah: list[str]
    mode_libur: bool
    spoofing_threshold: float
    batas_kirim_tidak_hadir: str
    whatsapp_phone_number_id: str
    whatsapp_template_ids: WhatsAppTemplateIds

    # Metadata audit & status non-rahasia
    whatsapp_token_configured: bool
    updated_by_nama: str | None = None
    updated_at: datetime | None = None
    retention_stats: RetentionStatsSchema


class SchoolSettingsUpdateRequest(BaseModel):
    """Schema pembaruan 10 kunci tabel `settings`.

    `extra="forbid"` memastikan rahasia `.env` (seperti `WHATSAPP_ACCESS_TOKEN`)
    tidak pernah bisa dikirim melalui API ini (AGENTS.md §4D).
    """

    model_config = ConfigDict(extra="forbid")

    jam_batas_terlambat: str
    grace_period_menit: int = Field(ge=0, le=60)
    jam_buka_gerbang: str
    jam_tutup_gerbang: str
    hari_aktif_sekolah: list[str] = Field(min_length=1)
    mode_libur: bool
    spoofing_threshold: float = Field(ge=0.05, le=0.95)
    batas_kirim_tidak_hadir: str
    whatsapp_phone_number_id: str = Field(max_length=64)
    whatsapp_template_ids: WhatsAppTemplateIds

    @field_validator(
        "jam_batas_terlambat",
        "jam_buka_gerbang",
        "jam_tutup_gerbang",
        "batas_kirim_tidak_hadir",
    )
    @classmethod
    def validate_hhmm(cls, value: str) -> str:
        cleaned = value.strip()
        if not HHMM_PATTERN.match(cleaned):
            raise ValueError("Format waktu harus HH:MM (24 jam, mis. 07:00).")
        return cleaned

    @field_validator("hari_aktif_sekolah")
    @classmethod
    def validate_weekdays(cls, value: list[str]) -> list[str]:
        normalized: list[str] = []
        for item in value:
            day = item.strip().lower()
            if day not in VALID_WEEKDAYS:
                raise ValueError(f"Nama hari tidak valid: {item!r}")
            if day not in normalized:
                normalized.append(day)
        if not normalized:
            raise ValueError("Pilih minimal 1 hari sekolah aktif.")
        return normalized


class RunPhotoPurgeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    retention_days: int = Field(
        default=180,
        ge=0,
        le=3650,
        description="Hapus foto bukti yang berusia >= retention_days hari (default 180 hari = 1 semester; 0 = semua foto bukti).",
    )
    confirm_phrase: str = Field(
        description='Konfirmasi ganda wajib: ketik tepat "HAPUS FOTO SEMESTER"'
    )


class RunPhotoPurgeResponse(BaseModel):
    cutoff_date: date
    retention_days: int
    attendance_records_cleared: int
    attendance_files_deleted: int
    spoofing_records_cleared: int
    spoofing_files_deleted: int
    message: str
