# Tasklist & Log Estafet — Absensi Kiosk SMAN 3 Bontang

> **ATURAN KETAT:** Daftar 16 tiket di bawah ini **TERKUNCI 1-banding-1** mengikuti `issue.md`.
> Agen AI **dilarang** menambah, menghapus, menggabung, atau mengubah nomor/judul tiket.
> Baca `task-instruction.md` dan `AGENTS.md` sebelum memulai.

---

## Status Proyek Saat Ini

- **Progres:** `1/16 tiket`
- **Tiket Berikutnya:** `ISSUE-02`
- **Model / Sesi Terakhir:** `Antigravity (Gemini 4 Neon) — 2026-11-28`
- **Lingkungan Lokal:** `Hybrid (Docker: db pgvector + redis | Lokal: FastAPI, Celery, Vite)`
- **Catatan Global / Blocker:** `Tidak ada. Gunakan virtualenv Python 3.12.10 di backend/.venv (bukan Python 3.15 sistem) agar kompatibel dengan psycopg, pgvector, dan ONNX Runtime pada tiket selanjutnya.`

---

## Fase 0 — Fondasi Monorepo, Database & Autentikasi

- [x] **ISSUE-01:** Scaffolding Monorepo, `.env.example`, & Docker Compose Hybrid *(Dep: -)*
  - **File dibuat/diubah:** `.gitignore`, `.env.example`, `docker-compose.dev.yml`, `nginx/.gitkeep`, `storage/{attendance_photos,face_references,spoofing_evidence}/.gitkeep`, `backend/requirements.txt`, `backend/app/main.py`, `backend/app/core/config.py`, `backend/app/api/v1/{health.py,router.py}`, `backend/app/{db,models,schemas,services,workers}/__init__.py`, `apps/kiosk/*`, `apps/dashboard/*`
  - **Verifikasi DoD:** `docker compose -f docker-compose.dev.yml up -d` & `ps` (`db` pgvector:pg16 & `redis:7-alpine` healthy — LULUS), `backend/.venv/Scripts/python.exe -c "from app.main import app"` + cek `/api/v1/health` (LULUS), `npx tsc --noEmit && npm run build` di `apps/kiosk` & `apps/dashboard` (LULUS)
  - **Migrasi / `.env`:** `.env.example` dibuat (`APP_ENV`, `CORS_ORIGINS`, `POSTGRES_*`, `DATABASE_URL`, `REDIS_*`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `KIOSK_API_KEYS`, `WHATSAPP_ACCESS_TOKEN`, `STORAGE_ROOT` — tanpa `whatsapp_phone_number_id`/`whatsapp_template_ids`); salinan `.env` lokal dibuat & di-ignore git.
  - **Catatan estafet:** PostgreSQL `pgvector/pgvector:pg16` aktif di port `5432` (`DATABASE_URL` memakai skema `postgresql+psycopg://`), Redis aktif di port `6379`. Virtualenv backend memakai Python 3.12.10 di `backend/.venv`. `apps/kiosk` (port `5173`, tanpa `shadcn/ui`) dan `apps/dashboard` (port `5174`, siap `shadcn/ui` dengan alias `@/*` & `src/lib/utils.ts`) sudah terpasang Tailwind CSS v4 + TypeScript strict. Lanjut `ISSUE-02` untuk SQLAlchemy, migrasi Alembic 9 tabel + `pgvector`, dan seeder awal.

- [ ] **ISSUE-02:** Skema 9 Tabel SQLAlchemy, Migrasi Alembic, & Seeder Awal *(Dep: ISSUE-01)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-03:** Autentikasi (JWT & `KIOSK_API_KEYS`) + Layanan Media Terproteksi *(Dep: ISSUE-02)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

---

## Fase 1 — Pipeline Biometrik & Kiosk Scan Wajah

- [ ] **ISSUE-04:** Layanan Biometrik ONNX (MiniFASNet + InsightFace + `pgvector`) *(Dep: ISSUE-03)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-05:** Endpoint Kiosk Scan Wajah, Logika `grace_period_menit`, & `spoofing_logs` *(Dep: ISSUE-04)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-06:** Aplikasi `apps/kiosk` Fase 1 (Kamera, Trigger Wajah Lokal, & Status Overlay) *(Dep: ISSUE-05)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

---

## Fase 2 — Jalur Cadangan NISN & Operasional Guru Piket

- [ ] **ISSUE-07:** Jalur Cadangan Input NISN + Foto Bukti (Backend & Kiosk) *(Dep: ISSUE-06)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-08:** Fondasi `apps/dashboard` (`shadcn/ui`, Auth) & Verifikasi Manual Guru Piket *(Dep: ISSUE-03, ISSUE-05)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-09:** Fitur Patroli NISN (Audit Foto Berdampingan & Tolak/Batalkan) *(Dep: ISSUE-07, ISSUE-08)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-10:** Fitur Log Insiden Spoofing (`spoofing_logs`) *(Dep: ISSUE-05, ISSUE-08)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

---

## Fase 3 — Transparansi Wali Murid & Rekap Akses Gerbang

- [ ] **ISSUE-11:** Antrean Celery + Redis & Integrasi WhatsApp Cloud API Resmi (Meta) *(Dep: ISSUE-05, ISSUE-09)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-12:** Penjadwal Celery Beat (`tidak_hadir`) & Dashboard Monitoring Notifikasi *(Dep: ISSUE-11)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-13:** Fitur Rekap Akses Gerbang & Unduh Laporan Siap Cetak *(Dep: ISSUE-08, ISSUE-12)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

---

## Fase 4 — Master Data, Pengaturan, UU PDP & Kesiapan Produksi

- [ ] **ISSUE-14:** Master Data (`master-data/`) & Pendaftaran Wajah Satuan + Bulk Upload (`face-enrollment/`) *(Dep: ISSUE-04, ISSUE-08)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-15:** Pengaturan Admin (`settings/`) & Kepatuhan Retensi UU PDP No. 27/2022 *(Dep: ISSUE-11, ISSUE-14)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

- [ ] **ISSUE-16:** Konfigurasi Produksi Mini-PC (Docker Compose 6 Layanan, Nginx SSL Lokal, & Backup) *(Dep: ISSUE-01 s/d ISSUE-15)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`