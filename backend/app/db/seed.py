"""Skrip seeder idempoten untuk data awal sistem Absensi Kiosk SMAN 3 Bontang.

Menjalankan:
    python -m app.db.seed
"""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Setting, Teacher, TeacherRole


@dataclass(frozen=True)
class InitialTeacherSpec:
    nama: str
    email: str
    password: str
    no_hp: str
    role: TeacherRole


@dataclass(frozen=True)
class InitialSettingSpec:
    key: str
    value: str
    deskripsi: str


INITIAL_TEACHERS: tuple[InitialTeacherSpec, ...] = (
    InitialTeacherSpec(
        nama="Administrator SMAN 3 Bontang",
        email="admin@sman3bontang.sch.id",
        password="AdminSman3!2026",
        no_hp="6281100000001",
        role=TeacherRole.ADMIN,
    ),
    InitialTeacherSpec(
        nama="Guru Piket SMAN 3 Bontang",
        email="piket@sman3bontang.sch.id",
        password="PiketSman3!2026",
        no_hp="6281100000002",
        role=TeacherRole.GURU_PIKET,
    ),
)

# 10 kunci wajib di tabel settings (PRD Bagian 6 & AGENTS.md §4D).
# Token rahasia WhatsApp Cloud API (WHATSAPP_ACCESS_TOKEN) tetap hanya di .env.
INITIAL_SETTINGS: tuple[InitialSettingSpec, ...] = (
    InitialSettingSpec(
        key="jam_batas_terlambat",
        value="07:00",
        deskripsi="Jam batas masuk sekolah sebelum status terlambat (format HH:MM).",
    ),
    InitialSettingSpec(
        key="grace_period_menit",
        value="5",
        deskripsi="Toleransi antrean (menit) setelah jam batas sebelum dicap terlambat.",
    ),
    InitialSettingSpec(
        key="jam_buka_gerbang",
        value="06:30",
        deskripsi="Jam mulai kiosk menerima pemindaian kehadiran gerbang (format HH:MM).",
    ),
    InitialSettingSpec(
        key="jam_tutup_gerbang",
        value="12:00",
        deskripsi="Jam tutup kiosk menerima pemindaian kehadiran gerbang (format HH:MM).",
    ),
    InitialSettingSpec(
        key="hari_aktif_sekolah",
        value='["senin","selasa","rabu","kamis","jumat"]',
        deskripsi="Daftar hari aktif sekolah (JSON array huruf kecil) untuk rem penjadwal notifikasi.",
    ),
    InitialSettingSpec(
        key="mode_libur",
        value="false",
        deskripsi="Saklar global (true/false) untuk menghentikan penjadwal tidak hadir & notifikasi massal.",
    ),
    InitialSettingSpec(
        key="spoofing_threshold",
        value="0.35",
        deskripsi="Ambang skor MiniFASNet untuk menandai indikasi spoofing (0.00 - 1.00).",
    ),
    InitialSettingSpec(
        key="batas_kirim_tidak_hadir",
        value="08:00",
        deskripsi="Jam pemicu penjadwal Celery Beat menandai tidak_hadir & mengirim kabar ke wali (HH:MM).",
    ),
    InitialSettingSpec(
        key="whatsapp_phone_number_id",
        value="",
        deskripsi="Phone Number ID resmi WhatsApp Cloud API (Meta). Token rahasia diatur di .env.",
    ),
    InitialSettingSpec(
        key="whatsapp_template_ids",
        value='{"terlambat":"notifikasi_terlambat","tidak_hadir":"notifikasi_tidak_hadir"}',
        deskripsi="Pemetaan JSON nama template pesan kategori Utility yang disetujui Meta.",
    ),
)


def seed_initial_data(db: Session) -> dict[str, int]:
    teachers_created = 0
    settings_created = 0
    admin_teacher: Teacher | None = None

    for spec in INITIAL_TEACHERS:
        existing = db.scalar(select(Teacher).where(Teacher.email == spec.email))
        if existing is None:
            teacher = Teacher(
                nama=spec.nama,
                email=spec.email,
                password_hash=hash_password(spec.password),
                no_hp=spec.no_hp,
                role=spec.role,
                is_active=True,
            )
            db.add(teacher)
            db.flush()
            teachers_created += 1
            if spec.role == TeacherRole.ADMIN:
                admin_teacher = teacher
        elif spec.role == TeacherRole.ADMIN and admin_teacher is None:
            admin_teacher = existing

    admin_id = admin_teacher.id if admin_teacher is not None else None

    for spec in INITIAL_SETTINGS:
        existing_setting = db.scalar(select(Setting).where(Setting.key == spec.key))
        if existing_setting is None:
            db.add(
                Setting(
                    key=spec.key,
                    value=spec.value,
                    deskripsi=spec.deskripsi,
                    updated_by=admin_id,
                )
            )
            settings_created += 1

    db.commit()
    return {
        "teachers_created": teachers_created,
        "settings_created": settings_created,
    }


def main() -> None:
    with SessionLocal() as db:
        result = seed_initial_data(db)
    print(
        f"Seed selesai: teachers_created={result['teachers_created']}, "
        f"settings_created={result['settings_created']}"
    )


if __name__ == "__main__":
    main()
