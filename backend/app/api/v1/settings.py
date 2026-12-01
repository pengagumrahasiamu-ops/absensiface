from datetime import UTC, datetime
import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings as env_settings
from app.core.security import require_admin
from app.db.session import get_db
from app.models import Setting, Teacher
from app.schemas.settings import (
    RetentionStatsSchema,
    RunPhotoPurgeRequest,
    RunPhotoPurgeResponse,
    SchoolSettingsResponse,
    SchoolSettingsUpdateRequest,
    WhatsAppTemplateIds,
)
from app.services.attendance_service import _parse_active_days, _parse_bool, _parse_int
from app.services.retention_service import retention_service
from app.services.whatsapp_service import PLACEHOLDER_TOKEN_PREFIXES

router = APIRouter(prefix="/settings", tags=["settings"])

CONFIRM_PURGE_PHRASE = "HAPUS FOTO SEMESTER"

SETTING_DESCRIPTIONS: dict[str, str] = {
    "jam_batas_terlambat": "Jam batas masuk sekolah sebelum status terlambat (format HH:MM).",
    "grace_period_menit": "Toleransi antrean (menit) setelah jam batas sebelum dicap terlambat.",
    "jam_buka_gerbang": "Jam mulai kiosk menerima pemindaian kehadiran gerbang (format HH:MM).",
    "jam_tutup_gerbang": "Jam tutup kiosk menerima pemindaian kehadiran gerbang (format HH:MM).",
    "hari_aktif_sekolah": "Daftar hari aktif sekolah (JSON array huruf kecil) untuk rem penjadwal notifikasi.",
    "mode_libur": "Saklar global (true/false) untuk menghentikan penjadwal tidak hadir & notifikasi massal.",
    "spoofing_threshold": "Ambang skor MiniFASNet untuk menandai indikasi spoofing (0.00 - 1.00).",
    "batas_kirim_tidak_hadir": "Jam pemicu penjadwal Celery Beat menandai tidak_hadir & mengirim kabar ke wali (HH:MM).",
    "whatsapp_phone_number_id": "Phone Number ID resmi WhatsApp Cloud API (Meta). Token rahasia diatur di .env.",
    "whatsapp_template_ids": "Pemetaan JSON nama template pesan kategori Utility yang disetujui Meta.",
}


def _is_env_whatsapp_token_configured() -> bool:
    token = (env_settings.WHATSAPP_ACCESS_TOKEN or "").strip()
    if not token:
        return False
    return not token.lower().startswith(PLACEHOLDER_TOKEN_PREFIXES)


def _build_settings_response(db: Session) -> SchoolSettingsResponse:
    rows = db.scalars(
        select(Setting).where(Setting.key.in_(tuple(SETTING_DESCRIPTIONS.keys())))
    ).all()
    by_key = {row.key: row for row in rows}

    def val(key: str, default: str) -> str:
        item = by_key.get(key)
        return item.value if item is not None else default

    raw_templates = val(
        "whatsapp_template_ids",
        '{"terlambat":"notifikasi_terlambat","tidak_hadir":"notifikasi_tidak_hadir"}',
    )
    tpl_terlambat = "notifikasi_terlambat"
    tpl_tidak_hadir = "notifikasi_tidak_hadir"
    try:
        parsed_tpl = json.loads(raw_templates)
        if isinstance(parsed_tpl, dict):
            tpl_terlambat = str(parsed_tpl.get("terlambat", tpl_terlambat))
            tpl_tidak_hadir = str(parsed_tpl.get("tidak_hadir", tpl_tidak_hadir))
    except json.JSONDecodeError:
        pass

    try:
        spoof_threshold = float(val("spoofing_threshold", "0.35"))
    except ValueError:
        spoof_threshold = 0.35

    latest_row: Setting | None = None
    for row in rows:
        if latest_row is None or row.updated_at > latest_row.updated_at:
            latest_row = row

    updated_by_nama: str | None = None
    if latest_row is not None and latest_row.updated_by is not None:
        updater = db.get(Teacher, latest_row.updated_by)
        if updater is not None:
            updated_by_nama = updater.nama

    stats = retention_service.get_retention_stats(db)
    return SchoolSettingsResponse(
        jam_batas_terlambat=val("jam_batas_terlambat", "07:00"),
        grace_period_menit=_parse_int(val("grace_period_menit", "5"), 5, minimum=0),
        jam_buka_gerbang=val("jam_buka_gerbang", "06:30"),
        jam_tutup_gerbang=val("jam_tutup_gerbang", "12:00"),
        hari_aktif_sekolah=list(_parse_active_days(val("hari_aktif_sekolah", ""))),
        mode_libur=_parse_bool(val("mode_libur", "false"), False),
        spoofing_threshold=round(spoof_threshold, 4),
        batas_kirim_tidak_hadir=val("batas_kirim_tidak_hadir", "08:00"),
        whatsapp_phone_number_id=val("whatsapp_phone_number_id", ""),
        whatsapp_template_ids=WhatsAppTemplateIds(
            terlambat=tpl_terlambat,
            tidak_hadir=tpl_tidak_hadir,
        ),
        whatsapp_token_configured=_is_env_whatsapp_token_configured(),
        updated_by_nama=updated_by_nama,
        updated_at=latest_row.updated_at if latest_row else None,
        retention_stats=RetentionStatsSchema(
            attendance_photos_count=stats.attendance_photos_count,
            spoofing_photos_count=stats.spoofing_photos_count,
            active_biometrics_count=stats.active_biometrics_count,
            auto_purge_schedule=stats.auto_purge_schedule,
        ),
    )


@router.get("", response_model=SchoolSettingsResponse)
def get_school_settings(
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SchoolSettingsResponse:
    """Membaca 10 pengaturan sekolah & statistik retensi UU PDP (Admin only)."""
    return _build_settings_response(db)


@router.put("", response_model=SchoolSettingsResponse)
def update_school_settings(
    payload: SchoolSettingsUpdateRequest,
    current_admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SchoolSettingsResponse:
    """Memperbarui 10 kunci tabel `settings` dengan jejak audit `updated_by` & `updated_at`."""
    if payload.jam_buka_gerbang >= payload.jam_tutup_gerbang:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Jam buka gerbang harus lebih awal daripada jam tutup gerbang.",
        )

    serialized_values: dict[str, str] = {
        "jam_batas_terlambat": payload.jam_batas_terlambat,
        "grace_period_menit": str(payload.grace_period_menit),
        "jam_buka_gerbang": payload.jam_buka_gerbang,
        "jam_tutup_gerbang": payload.jam_tutup_gerbang,
        "hari_aktif_sekolah": json.dumps(payload.hari_aktif_sekolah),
        "mode_libur": "true" if payload.mode_libur else "false",
        "spoofing_threshold": f"{payload.spoofing_threshold:.2f}",
        "batas_kirim_tidak_hadir": payload.batas_kirim_tidak_hadir,
        "whatsapp_phone_number_id": payload.whatsapp_phone_number_id.strip(),
        "whatsapp_template_ids": json.dumps(
            {
                "terlambat": payload.whatsapp_template_ids.terlambat.strip(),
                "tidak_hadir": payload.whatsapp_template_ids.tidak_hadir.strip(),
            }
        ),
    }

    now_utc = datetime.now(UTC)
    existing_rows = {
        row.key: row
        for row in db.scalars(
            select(Setting).where(Setting.key.in_(tuple(serialized_values.keys())))
        ).all()
    }

    for key, str_value in serialized_values.items():
        row = existing_rows.get(key)
        if row is None:
            db.add(
                Setting(
                    key=key,
                    value=str_value,
                    deskripsi=SETTING_DESCRIPTIONS[key],
                    updated_by=current_admin.id,
                    updated_at=now_utc,
                )
            )
        else:
            row.value = str_value
            row.updated_by = current_admin.id
            row.updated_at = now_utc

    db.commit()
    return _build_settings_response(db)


@router.post("/run-photo-purge", response_model=RunPhotoPurgeResponse)
def run_manual_photo_purge(
    payload: RunPhotoPurgeRequest,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> RunPhotoPurgeResponse:
    """Pemicu manual Admin dengan konfirmasi ganda untuk auto-purge foto bukti UU PDP."""
    if payload.confirm_phrase.strip().upper() != CONFIRM_PURGE_PHRASE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f'Konfirmasi gagal. Ketik tepat "{CONFIRM_PURGE_PHRASE}".',
        )

    result = retention_service.run_semester_photo_purge(
        db,
        retention_days=payload.retention_days,
    )
    return RunPhotoPurgeResponse(
        cutoff_date=result.cutoff_date,
        retention_days=result.retention_days,
        attendance_records_cleared=result.attendance_records_cleared,
        attendance_files_deleted=result.attendance_files_deleted,
        spoofing_records_cleared=result.spoofing_records_cleared,
        spoofing_files_deleted=result.spoofing_files_deleted,
        message=(
            f"Pembersihan foto bukti UU PDP selesai (batas <= {result.cutoff_date.isoformat()}): "
            f"{result.attendance_records_cleared} rekam kehadiran ({result.attendance_files_deleted} file) dan "
            f"{result.spoofing_records_cleared} log spoofing ({result.spoofing_files_deleted} file) telah dibersihkan "
            "dengan seluruh metadata tetap terjaga."
        ),
    )
