# Tasklist & Log Estafet — Absensi Kiosk SMAN 3 Bontang

> **ATURAN KETAT:** Daftar 16 tiket di bawah ini **TERKUNCI 1-banding-1** mengikuti `issue.md`.
> Agen AI **dilarang** menambah, menghapus, menggabung, atau mengubah nomor/judul tiket.
> Baca `task-instruction.md` dan `AGENTS.md` sebelum memulai.

---

## Status Proyek Saat Ini

- **Progres:** `16/16 tiket`
- **Tiket Berikutnya:** `SELESAI (Seluruh 16 tiket lulus DoD)`
- **Model / Sesi Terakhir:** `Antigravity (Gemini 4 Neon) — 2026-12-02`
- **Lingkungan Lokal:** `Hybrid (Docker: db pgvector + redis | Lokal: FastAPI, Celery, Vite)`
- **Catatan Global / Blocker:** `Tidak ada. Gunakan virtualenv Python 3.12.10 di backend/.venv (bukan Python 3.15 sistem). Port 5432 dipakai layanan PostgreSQL bawaan Windows, sehingga .env lokal memetakan PostgreSQL Docker (pgvector) ke port 5433 (POSTGRES_PORT=5433).`

---

## Fase 0 — Fondasi Monorepo, Database & Autentikasi

- [x] **ISSUE-01:** Scaffolding Monorepo, `.env.example`, & Docker Compose Hybrid *(Dep: -)*
  - **File dibuat/diubah:** `.gitignore`, `.env.example`, `docker-compose.dev.yml`, `nginx/.gitkeep`, `storage/{attendance_photos,face_references,spoofing_evidence}/.gitkeep`, `backend/requirements.txt`, `backend/app/main.py`, `backend/app/core/config.py`, `backend/app/api/v1/{health.py,router.py}`, `backend/app/{db,models,schemas,services,workers}/__init__.py`, `apps/kiosk/*`, `apps/dashboard/*`
  - **Verifikasi DoD:** `docker compose -f docker-compose.dev.yml up -d` & `ps` (`db` pgvector:pg16 & `redis:7-alpine` healthy — LULUS), `backend/.venv/Scripts/python.exe -c "from app.main import app"` + cek `/api/v1/health` (LULUS), `npx tsc --noEmit && npm run build` di `apps/kiosk` & `apps/dashboard` (LULUS)
  - **Migrasi / `.env`:** `.env.example` dibuat (`APP_ENV`, `CORS_ORIGINS`, `POSTGRES_*`, `DATABASE_URL`, `REDIS_*`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `KIOSK_API_KEYS`, `WHATSAPP_ACCESS_TOKEN`, `STORAGE_ROOT` — tanpa `whatsapp_phone_number_id`/`whatsapp_template_ids`); salinan `.env` lokal dibuat & di-ignore git.
  - **Catatan estafet:** PostgreSQL `pgvector/pgvector:pg16` aktif di port `5432` (`DATABASE_URL` memakai skema `postgresql+psycopg://`), Redis aktif di port `6379`. Virtualenv backend memakai Python 3.12.10 di `backend/.venv`. `apps/kiosk` (port `5173`, tanpa `shadcn/ui`) dan `apps/dashboard` (port `5174`, siap `shadcn/ui` dengan alias `@/*` & `src/lib/utils.ts`) sudah terpasang Tailwind CSS v4 + TypeScript strict. Lanjut `ISSUE-02` untuk SQLAlchemy, migrasi Alembic 9 tabel + `pgvector`, dan seeder awal.

- [x] **ISSUE-02:** Skema 9 Tabel SQLAlchemy, Migrasi Alembic, & Seeder Awal *(Dep: ISSUE-01)*
  - **File dibuat/diubah:** `backend/requirements.txt`, `backend/alembic.ini`, `backend/alembic/{env.py,script.py.mako}`, `backend/alembic/versions/0001_initial_schema.py`, `backend/app/db/{__init__.py,base.py,session.py,seed.py}`, `backend/app/models/{__init__.py,enums.py,teacher.py,school_class.py,student.py,guardian.py,face_data.py,attendance.py,notification.py,spoofing_log.py,setting.py}`
  - **Verifikasi DoD:** `alembic upgrade head` (revisi `0001` — LULUS), `alembic check` (0 drift — LULUS), `python -m app.db.seed` dijalankan 2x (`2,10` lalu `0,0` idempoten — LULUS), audit skema PostgreSQL langsung (`9` tabel, ekstensi `vector`, `face_embedding = vector(512)`, `spoofing_logs` tanpa `student_id`, seluruh kolom nullable & enum sesuai PRD — LULUS), `python -c "from app.main import app"` (LULUS)
  - **Migrasi / `.env`:** Revisi Alembic `0001` (`0001_initial_schema.py` dengan `CREATE EXTENSION IF NOT EXISTS vector;` + indeks HNSW cosine `ix_face_data_embedding_hnsw`). `.env` lokal memakai `POSTGRES_PORT=5433` agar tidak bentrok dengan PostgreSQL bawaan Windows di port `5432` (`.env.example` tetap default `5432`).
  - **Catatan estafet:** Akun seeder awal (hash `bcrypt`): admin `admin@sman3bontang.sch.id` / `AdminSman3!2026`, guru piket `piket@sman3bontang.sch.id` / `PiketSman3!2026`. 10 kunci wajib tabel `settings` sudah terisi. `spoofing_logs.foto_bukti_url` dibuat `nullable=True` agar kompatibel dengan auto-purge akhir semester UU PDP di `ISSUE-15`. Lanjut `ISSUE-03` untuk JWT (`bcrypt` sudah terpasang), `verify_kiosk_key`, `storage_service`, dan endpoint media terproteksi JWT.

- [x] **ISSUE-03:** Autentikasi (JWT & `KIOSK_API_KEYS`) + Layanan Media Terproteksi *(Dep: ISSUE-02)*
  - **File dibuat/diubah:** `backend/requirements.txt`, `backend/app/core/security.py`, `backend/app/schemas/{__init__.py,auth.py}`, `backend/app/services/storage_service.py`, `backend/app/api/v1/{auth.py,media.py,router.py}`, `backend/app/db/seed.py`
  - **Verifikasi DoD:** `alembic upgrade head` & `alembic check` (LULUS), `python -c "from app.main import app"` (seluruh route `/api/v1/auth/login`, `/api/v1/auth/me`, `/api/v1/media/{category}/{filename}` terdaftar — LULUS), uji fungsional `TestClient` login admin/guru_piket, `/auth/me`, `verify_kiosk_key`, `StorageService` + proteksi *path traversal*, & media JWT (LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru. Dependensi ditambahkan: `PyJWT`, `email-validator`, `python-multipart`, `httpx`.
  - **Catatan estafet:** Fase 0 selesai! Dependency siap pakai di `app.core.security`: `get_current_user`, `require_admin`, `require_staff`, `require_roles(...)`, dan `verify_kiosk_key` (mengembalikan `kiosk_id` hasil pemetaan `KIOSK_API_KEYS`). Layanan penyimpanan `storage_service` (`StorageCategory`: `attendance_photos`, `face_references`, `spoofing_evidence`) menyimpan path relatif `category/filename` dengan helper `build_media_url()` dan `delete_by_stored_path()`. Lanjut `ISSUE-04` (Fase 1) untuk layanan biometrik ONNX (MiniFASNet V2+V1SE + InsightFace + `pgvector`).

---

## Fase 1 — Pipeline Biometrik & Kiosk Scan Wajah

- [x] **ISSUE-04:** Layanan Biometrik ONNX (MiniFASNet + InsightFace + `pgvector`) *(Dep: ISSUE-03)*
  - **File dibuat/diubah:** `backend/requirements.txt`, `backend/app/core/config.py`, `backend/app/services/antispoof_service.py`, `backend/app/services/face_service.py`, `backend/scripts/download_models.py`, `README.md`
  - **Verifikasi DoD:** `python -c "from app.services.antispoof_service import AntiSpoofService; from app.services.face_service import FaceService; from app.main import app"` (LULUS), `python scripts/download_models.py` & `--verify-only` (4 berkas ONNX terunduh & dimuat di `onnxruntime` CPU — LULUS), uji pipeline end-to-end nyata pada sampel real vs spoof (`spoofing_score=0.0` vs `0.9282` terhadap `spoofing_threshold=0.35` dari tabel `settings`), ekstraksi embedding 512-d (`norm=1.0`, `quality=91.10`), & query jarak kosinus `pgvector` dengan filter `status_aktif=true` (LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi baru. Dependensi ditambahkan: `onnxruntime`, `opencv-python-headless`, `numpy`. Konfigurasi opsional ber-default di `config.py`: `MODELS_DIR=./backend/models`, `INSIGHTFACE_MODEL_PACK=buffalo_sc` (dapat diubah ke `buffalo_s`), `FACE_MATCH_MAX_COSINE_DISTANCE=0.45`. Bobot `.onnx` lokal tersimpan di `backend/models/` (terabaikan oleh `.gitignore`).
  - **Catatan estafet:** Singleton siap pakai: `antispoof_service` (`evaluate(image_bgr, bbox, db=db) -> AntiSpoofResult`, ensemble V2 2.7x + V1SE 4.0x) dan `face_service` (`detect_primary_face(image_bgr)`, `extract_embedding(image_bgr, face)`, `match_embedding(db, embedding)`) serta helper `decode_image_bytes(bytes)`. Pada `ISSUE-05`, jalankan `detect_primary_face` -> WAJIB `antispoof_service.evaluate(...)` terlebih dahulu sebelum `extract_embedding` + `match_embedding` agar sesuai urutan mutlak `AGENTS.md` §4B.

- [x] **ISSUE-05:** Endpoint Kiosk Scan Wajah, Logika `grace_period_menit`, & `spoofing_logs` *(Dep: ISSUE-04)*
  - **File dibuat/diubah:** `backend/app/core/config.py`, `backend/app/schemas/{__init__.py,kiosk.py}`, `backend/app/services/attendance_service.py`, `backend/app/api/v1/{kiosk.py,router.py}`
  - **Verifikasi DoD:** `alembic upgrade head` & `alembic check` (0 drift — LULUS), `python -c "from app.main import app"` + validasi OpenAPI `/api/v1/kiosk/scan-face` tanpa kebocoran NISN/foto referensi (LULUS), uji `TestClient` end-to-end (401 key salah, 403 di luar jam gerbang, grace period `07:05` tepat waktu vs `07:05:01` terlambat, spoofing menyimpan `spoofing_logs` dengan `kiosk_id` & `block_nisn=true` tanpa menjalankan InsightFace, `unrecognized` → `allow_nisn=true`, `matched` → `attendance` + foto bukti, duplikasi harian → `already_recorded`, & hook keterlambatan — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi baru. Ditambahkan pengaturan opsional ber-default `SCHOOL_TIMEZONE=Asia/Makassar` (WITA, SMAN 3 Bontang) di `config.py`.
  - **Catatan estafet:** Endpoint `POST /api/v1/kiosk/scan-face` (`multipart/form-data` field `image`, header `X-Kiosk-API-Key`) siap dipakai `apps/kiosk` pada `ISSUE-06`, mengembalikan `result` ∈ `{matched, already_recorded, unrecognized, spoofing_detected, no_face_detected}`, `block_nisn`, `allow_nisn`, `student_name`, `status`, `jam_masuk`, `menit_terlambat`. Layanan `attendance_service.record_gate_attendance(...)` dan `register_late_notification_hook(...)` siap dipakai ulang oleh `ISSUE-07` (NISN), `ISSUE-08` (manual), dan `ISSUE-11` (Celery WA). Lanjut `ISSUE-06` untuk antarmuka `apps/kiosk` Fase 1.

- [x] **ISSUE-06:** Aplikasi `apps/kiosk` Fase 1 (Kamera, Trigger Wajah Lokal, & Status Overlay) *(Dep: ISSUE-05)*
  - **File dibuat/diubah:** `apps/kiosk/package.json`, `apps/kiosk/.env.example`, `apps/kiosk/scripts/setup-face-models.mjs`, `apps/kiosk/src/lib/{kioskApi.ts,audioFeedback.ts,faceDetector.ts}`, `apps/kiosk/src/components/{CameraViewport.tsx,StatusOverlay.tsx}`, `apps/kiosk/src/App.tsx`, `README.md`
  - **Verifikasi DoD:** `npm run setup:models --prefix apps/kiosk` (`blaze_face_short_range.tflite` 224.4 KB + WASM lokal — LULUS), `npx tsc --noEmit` di `apps/kiosk` (0 error — LULUS), `npm run build` di `apps/kiosk` (`dist/models/*` ikut terbundel — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi DB. Ditambahkan `apps/kiosk/.env.example` (`VITE_KIOSK_API_KEY`, `VITE_API_BASE_URL`). Aset lokal `apps/kiosk/public/models/*` terabaikan oleh `.gitignore`.
  - **Catatan estafet:** Fase 1 selesai! `apps/kiosk` tetap ringan tanpa `shadcn/ui` dan tanpa impor dari `apps/dashboard`. Deteksi wajah lokal MediaPipe (`public/models/`) hanya bertindak sebagai trigger frame stabil ~0.5 detik sebelum HTTP POST ke `/api/v1/kiosk/scan-face` (tanpa WebSocket). Saat `spoofing_detected` / `block_nisn=true`, `StatusOverlay` merah memblokir tombol Input NISN dan mengarahkan ke Guru Piket; saat `unrecognized` atau timeout ±3 detik, tombol besar **"Input NISN"** tampil (handler `handleOpenNisnFallback` siap disambungkan ke `NisnKeypad` + endpoint `POST /api/v1/kiosk/attendance-nisn` pada `ISSUE-07`). Lanjut `ISSUE-07` (Fase 2).

---

## Fase 2 — Jalur Cadangan NISN & Operasional Guru Piket

- [x] **ISSUE-07:** Jalur Cadangan Input NISN + Foto Bukti (Backend & Kiosk) *(Dep: ISSUE-06)*
  - **File dibuat/diubah:** `backend/app/schemas/{__init__.py,kiosk.py}`, `backend/app/api/v1/kiosk.py`, `apps/kiosk/src/lib/kioskApi.ts`, `apps/kiosk/src/components/{CameraViewport.tsx,NisnKeypad.tsx,StatusOverlay.tsx}`, `apps/kiosk/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.main import app"` + validasi OpenAPI `/api/v1/kiosk/attendance-nisn` (LULUS), uji `TestClient` end-to-end (401 key salah, 403 gerbang tutup, 422 format NISN, 404 `nisn_not_found` untuk NISN tak ditemukan & siswa non-aktif, 200 `recorded` dengan `metode='nisn'` + foto di `storage/attendance_photos/` + grace period, duplikasi → `already_recorded`, & hook terlambat — LULUS), `npx tsc --noEmit && npm run build` di `apps/kiosk` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Jalur cadangan NISN + jepretan foto bukti otomatis via `CameraViewportHandle.captureSnapshot()` selesai terhubung ke `POST /api/v1/kiosk/attendance-nisn`. Saat `nisn_not_found` (HTTP 404), `StatusOverlay` menampilkan instruksi *"Silakan menuju Guru Piket"*. Aturan anti-spoofing tetap utuh (`NisnKeypad` tidak bisa dibuka saat `block_nisn=true`). Aplikasi `apps/kiosk` kini lengkap (`CameraViewport`, `NisnKeypad`, `StatusOverlay`, tanpa `shadcn/ui`). Lanjut `ISSUE-08` untuk fondasi `apps/dashboard` (`shadcn/ui`, Auth JWT) & Verifikasi Manual Guru Piket.

- [x] **ISSUE-08:** Fondasi `apps/dashboard` (`shadcn/ui`, Auth) & Verifikasi Manual Guru Piket *(Dep: ISSUE-03, ISSUE-05)*
  - **File dibuat/diubah:** `backend/app/schemas/{__init__.py,piket.py}`, `backend/app/api/v1/{piket.py,router.py}`, `apps/dashboard/{package.json,components.json}`, `apps/dashboard/src/{index.css,App.tsx}`, `apps/dashboard/src/lib/apiClient.ts`, `apps/dashboard/src/components/ui/{button,input,label,textarea,card,badge,dialog,tabs,table,alert}.tsx`, `apps/dashboard/src/components/layout/{DashboardLayout,ScheduledModulePage}.tsx`, `apps/dashboard/src/features/auth/{types,authContext,LoginPage,ProtectedRoute}.tsx`, `apps/dashboard/src/features/piket/{api.ts,PiketPage.tsx}`
  - **Verifikasi DoD:** `python -c "from app.main import app"` + validasi 3 route `/api/v1/piket/*` (LULUS), uji `TestClient` end-to-end (401 tanpa JWT, pencarian siswa aktif, 422 catatan pendek, 201 manual dengan `metode='manual'`, `foto_bukti_url=None`, `dicatat_oleh=current_user.id`, 409 duplikasi, & `manual-history` dengan nama guru — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Fondasi `apps/dashboard` lengkap (`shadcn/ui` Tailwind v4, `react-router-dom`, `AuthProvider` + `ProtectedRoute` berbasis role `admin`/`guru_piket`, `DashboardLayout` dengan pemisahan menu Operasional vs Administrasi Admin, serta `apiClient.ts` + helper `fetchProtectedMediaBlobUrl()` siap dipakai `ISSUE-09` & `ISSUE-10` untuk memuat foto via JWT). Fitur Verifikasi Manual Piket (`/piket`) dan Riwayat Manual aktif penuh. Lanjut `ISSUE-09` untuk Patroli NISN (audit foto berdampingan & Tolak/Batalkan).

- [x] **ISSUE-09:** Fitur Patroli NISN (Audit Foto Berdampingan & Tolak/Batalkan) *(Dep: ISSUE-07, ISSUE-08)*
  - **File dibuat/diubah:** `backend/app/services/attendance_service.py`, `backend/app/schemas/{__init__.py,patroli_nisn.py}`, `backend/app/api/v1/{patroli_nisn.py,router.py}`, `apps/dashboard/src/components/ProtectedImage.tsx`, `apps/dashboard/src/features/patroli-nisn/{api.ts,PatroliNisnPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.main import app"` + validasi route `/api/v1/patroli-nisn*` (LULUS), uji `TestClient` end-to-end (401 unauth, list khusus `metode='nisn'` dengan URL media JWT `foto_kiosk_url` & `foto_referensi_url` terverifikasi, 400 tolak non-NISN, 200 reject mengembalikan status `tidak_hadir` + kosongkan `jam_masuk`/`menit_terlambat` + jejak audit `dicatat_oleh`/`catatan` + memicu `rejected_nisn_notification_hook`, 409 tolak ganda — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Komponen reusable `ProtectedImage` (`src/components/ProtectedImage.tsx`) sudah tersedia untuk memuat gambar terproteksi JWT dengan `URL.revokeObjectURL` otomatis — langsung siap dipakai pada `ISSUE-10` (Log Insiden Spoofing). Hook `attendance_service.register_rejected_nisn_notification_hook(...)` siap disambungkan ke antrean Celery WA `tidak_hadir` pada `ISSUE-11`. Lanjut `ISSUE-10` untuk fitur `spoofing_logs`.

- [x] **ISSUE-10:** Fitur Log Insiden Spoofing (`spoofing_logs`) *(Dep: ISSUE-05, ISSUE-08)*
  - **File dibuat/diubah:** `backend/app/schemas/{__init__.py,spoofing_logs.py}`, `backend/app/api/v1/{spoofing_logs.py,router.py}`, `apps/dashboard/src/features/spoofing-logs/{api.ts,SpoofingLogsPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.main import app"` + validasi OpenAPI `/api/v1/spoofing-logs*` tanpa `student_id` (LULUS), uji `TestClient` end-to-end (401 unauth, filter `tanggal` WITA + `kiosk_id` + `reviewed`, akses foto bukti via JWT, 422 catatan pendek, 200 `PATCH /{log_id}/review` mengisi `ditindak_oleh` + `ditindak_oleh_nama` + `catatan`, 404 log tidak ada — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Fase 2 selesai! Fitur Log Insiden Spoofing (`/spoofing-logs`) siap digunakan guru piket & admin untuk memverifikasi kecurangan vs *false reject* (memuat foto bukti melalui `ProtectedImage` JWT dan mendukung tampilan rapi bila foto sudah di-*auto-purge*). Lanjut `ISSUE-11` (Fase 3): setup Celery + Redis (`backend/app/workers/celery_app.py`), klien WhatsApp Cloud API resmi Meta (`whatsapp_service.py`), serta menyambungkan hook `register_late_notification_hook` & `register_rejected_nisn_notification_hook` di `attendance_service.py`.

---

## Fase 3 — Transparansi Wali Murid & Rekap Akses Gerbang

- [x] **ISSUE-11:** Antrean Celery + Redis & Integrasi WhatsApp Cloud API Resmi (Meta) *(Dep: ISSUE-05, ISSUE-09)*
  - **File dibuat/diubah:** `backend/requirements.txt`, `backend/app/core/config.py`, `backend/app/services/whatsapp_service.py`, `backend/app/workers/{__init__.py,celery_app.py,tasks.py,hooks.py}`, `backend/app/main.py`
  - **Verifikasi DoD:** `python -c "from app.workers.celery_app import celery_app; import app.workers.tasks; from app.main import app"` (LULUS), live Celery worker (`celery -A app.workers.celery_app worker --pool=solo`) terhubung ke Redis Docker (`redis://localhost:6379/0`) & membalas `inspect ping` → `pong` (LULUS), uji fungsional end-to-end (Graph API Meta resmi, pemisahan token `.env` vs `settings`, redaksi lunak `tidak_hadir`, hook keterlambatan & Patroli NISN + rem hari libur, serta `send_whatsapp_notification` sukses/gagal/retry *exponential backoff* — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi baru. Dependensi ditambahkan: `celery[redis]`. Pengaturan opsional ber-default di `config.py`: `WHATSAPP_GRAPH_API_VERSION=v21.0`. Token `WHATSAPP_ACCESS_TOKEN` tetap eksklusif di `.env`; `whatsapp_phone_number_id` & `whatsapp_template_ids` dibaca eksklusif dari tabel `settings`.
  - **Catatan estafet:** Hook otomatis terlambat & Patroli NISN (`register_notification_hooks()`) sudah terpasang saat startup `app/main.py`. Fungsi siap pakai untuk `ISSUE-12`: `whatsapp_service.create_and_enqueue_notification(db, attendance=..., tipe=NotificationType.TIDAK_HADIR)` dan `whatsapp_service.dispatch_notification_task(notification_id)` (untuk tombol Kirim Ulang). Catatan Windows dev: jalankan worker dengan `--pool=solo`. Lanjut `ISSUE-12` untuk Celery Beat (`tidak_hadir`) & Dashboard Monitoring Notifikasi.

- [x] **ISSUE-12:** Penjadwal Celery Beat (`tidak_hadir`) & Dashboard Monitoring Notifikasi *(Dep: ISSUE-11)*
  - **File dibuat/diubah:** `backend/app/workers/{celery_app.py,scheduler.py}`, `backend/app/schemas/{__init__.py,notifications.py}`, `backend/app/api/v1/{notifications.py,router.py}`, `apps/dashboard/src/features/notifications/{api.ts,NotificationsPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.workers.celery_app import celery_app; import app.workers.scheduler; from app.main import app"` (task & `beat_schedule` terdaftar — LULUS), uji `TestClient` + `run_absent_sweep` end-to-end (rem `mode_libur=true`, rem hari non-aktif Minggu, sebelum `batas_kirim_tidak_hadir`, sesudah batas membuat `attendance` `tidak_hadir` dengan kolom nullable kosong + `notifications` wali utama `is_primary=true` redaksi lunak, idempoten, filter `GET /api/v1/notifications`, 409 resend saat `menunggu`, 200 resend saat `gagal` — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Celery Beat menjalankan `app.workers.scheduler.sweep_absent_students` tiap menit dan membaca `batas_kirim_tidak_hadir`, `hari_aktif_sekolah`, serta `mode_libur` secara dinamis dari tabel `settings` (tidak perlu restart Beat saat admin mengubah pengaturan). Halaman Monitoring Notifikasi (`/notifications`) aktif dengan filter tanggal/status/tipe/kelas dan tombol **Kirim Ulang**. Lanjut `ISSUE-13` untuk fitur **Rekap Akses Gerbang** & unduh laporan siap cetak.

- [x] **ISSUE-13:** Fitur Rekap Akses Gerbang & Unduh Laporan Siap Cetak *(Dep: ISSUE-08, ISSUE-12)*
  - **File dibuat/diubah:** `backend/requirements.txt`, `backend/app/schemas/{__init__.py,reports.py}`, `backend/app/api/v1/{reports.py,router.py}`, `apps/dashboard/src/features/reports/{api.ts,ReportsPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.main import app"` + validasi route `/api/v1/reports/{daily,highlights,export}` (LULUS), uji `TestClient` end-to-end (401 unauth, filter harian/rentang tanggal/kelas/status/metode, sorotan siswa terlambat/tidak hadir, ekspor `csv`/`xlsx`/`pdf` dengan kop tegas **"Rekap Akses Gerbang — SMAN 3 Bontang"** & catatan kaki bukan rekap absensi kelas final — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru. Dependensi ditambahkan: `fpdf2`, `openpyxl`.
  - **Catatan estafet:** Fase 3 selesai! Halaman **Rekap Akses Gerbang** (`/reports`) lengkap dengan daftar harian, tab sorotan siswa, serta tombol unduh PDF, Excel (`.xlsx`), dan CSV siap cetak. Lanjut `ISSUE-14` (Fase 4) untuk Master Data (`classes`, `students`, `guardians`, `teachers` — Admin only) dan Pendaftaran Wajah Satuan + **Bulk Upload** foto sesi potret siswa sekolah ke `pgvector`.

---

## Fase 4 — Master Data, Pengaturan, UU PDP & Kesiapan Produksi

- [x] **ISSUE-14:** Master Data (`master-data/`) & Pendaftaran Wajah Satuan + Bulk Upload (`face-enrollment/`) *(Dep: ISSUE-04, ISSUE-08)*
  - **File dibuat/diubah:** `backend/app/schemas/{__init__.py,master_data.py,face_enrollment.py}`, `backend/app/api/v1/{master_data.py,face_enrollment.py,router.py}`, `apps/dashboard/src/features/master-data/{api.ts,MasterDataPage.tsx}`, `apps/dashboard/src/features/face-enrollment/{api.ts,FaceEnrollmentPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `python -c "from app.main import app"` (30 route terdaftar — LULUS), uji `TestClient` end-to-end (403 untuk `guru_piket`, CRUD Admin untuk `teachers`/`classes`/`students`/`guardians` + `is_primary` unik & normalisasi WA, single enrollment menolak `consent_confirmed=false` → 400 & mengekstrak vektor 512-d InsightFace ONNX ke `pgvector`, bulk upload ZIP mengembalikan laporan rinci `1 ok, 2 failed` untuk wajah valid vs tanpa wajah vs NISN tidak ada — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru.
  - **Catatan estafet:** Hook `register_student_deactivation_hook(hook)` sudah disiapkan di `backend/app/api/v1/master_data.py` (dipanggil otomatis saat `PUT /api/v1/master-data/students/{student_id}` mengubah `status_aktif` dari `true` ke `false`), siap langsung disambungkan dengan penghapusan biometrik permanen UU PDP (`retention_service.py`) pada `ISSUE-15`. Lanjut `ISSUE-15` untuk Pengaturan Admin (`settings/`) & Kepatuhan Retensi UU PDP No. 27/2022.

- [x] **ISSUE-15:** Pengaturan Admin (`settings/`) & Kepatuhan Retensi UU PDP No. 27/2022 *(Dep: ISSUE-11, ISSUE-14)*
  - **File dibuat/diubah:** `backend/app/services/retention_service.py`, `backend/app/schemas/{__init__.py,settings.py}`, `backend/app/api/v1/{settings.py,router.py}`, `backend/app/workers/{celery_app.py,scheduler.py,hooks.py}`, `apps/dashboard/src/features/settings/{api.ts,SettingsPage.tsx}`, `apps/dashboard/src/App.tsx`
  - **Verifikasi DoD:** `alembic upgrade head` & `alembic check` (0 drift — LULUS), `python -c "from app.main import app; from app.workers.celery_app import celery_app; import app.workers.scheduler"` (route `/api/v1/settings*` & jadwal Celery Beat `purge-semester-photos-end-of-term` terdaftar — LULUS), uji `TestClient` end-to-end (403 untuk `guru_piket`, 10 kunci `settings` tanpa ekspos `WHATSAPP_ACCESS_TOKEN`, 422 penolakan field rahasia via `extra="forbid"`, 400 jam gerbang invalid, simpan perubahan + audit `updated_by`, penonaktifan siswa menghapus permanen `face_data` DB + file `storage/face_references/`, serta auto-purge foto bukti semester menghapus file lama & mengosongkan `foto_bukti_url=NULL` dengan metadata utuh dan foto baru aman — LULUS), `npx tsc --noEmit && npm run build` di `apps/dashboard` (0 error — LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel baru (`attendance.foto_bukti_url` dan `spoofing_logs.foto_bukti_url` sudah `nullable=True` sejak migrasi `0001`). `WHATSAPP_ACCESS_TOKEN` tetap eksklusif di `.env`.
  - **Catatan estafet:** Seluruh fitur aplikasi (`apps/kiosk`, `apps/dashboard`, `backend` API + ONNX + Celery Worker + Celery Beat) telah lengkap! Hook penghapusan biometrik permanen UU PDP terpasang di `register_notification_hooks()` saat startup `app/main.py`, dan jadwal Celery Beat `purge-semester-photos-end-of-term` berjalan otomatis tiap 1 Juni & 1 Desember pukul 02:00 WITA (plus pemicu manual Admin dengan konfirmasi ganda `"HAPUS FOTO SEMESTER"`). Lanjut tiket terakhir **`ISSUE-16`** untuk Konfigurasi Produksi Mini-PC (`docker-compose.yml` 6 layanan, `Dockerfile`, konfigurasi `nginx/` + SSL lokal tanpa ekspos `storage/`, skrip backup `pg_dump` + `storage/`, dan pembaruan panduan `README.md`).

- [x] **ISSUE-16:** Konfigurasi Produksi Mini-PC (Docker Compose 6 Layanan, Nginx SSL Lokal, & Backup) *(Dep: ISSUE-01 s/d ISSUE-15)*
  - **File dibuat/diubah:** `backend/Dockerfile`, `backend/.dockerignore`, `nginx/Dockerfile`, `nginx/nginx.conf`, `nginx/certs/.gitkeep`, `.dockerignore`, `docker-compose.yml`, `scripts/generate-local-ssl.sh`, `scripts/backup-encrypted.sh`, `README.md`
  - **Verifikasi DoD:** `docker compose config --services` & `docker compose config --quiet` (6 layanan `db`, `redis`, `backend`, `worker`, `scheduler`, `nginx` valid — 0 error, LULUS), `npx tsc --noEmit && npm run build` di `apps/kiosk` (0 error — LULUS) dan `apps/dashboard` (0 error — LULUS), `alembic upgrade head`, `alembic check` (0 drift), & `python -c "from app.main import app; from app.workers.celery_app import celery_app"` di `backend/` (0 error — LULUS), validasi akhiran baris `LF` pada seluruh skrip/Dockerfile/Nginx (LULUS)
  - **Migrasi / `.env`:** Tidak ada migrasi/variabel wajib baru. Variabel opsional port reverse proxy (`HTTP_PORT` default `80`, `HTTPS_PORT` default `443`) tersedia di `docker-compose.yml`. Folder `nginx/certs/*` (kecuali `.gitkeep`) dan `backups/` sudah diabaikan di `.gitignore`.
  - **Catatan estafet:** Seluruh **16/16 tiket** (Fase 0 s/d Fase 4) proyek Absensi Kiosk Gerbang SMAN 3 Bontang telah selesai dan lulus DoD! Untuk deployment ke Mini-PC sekolah: aktifkan **UPS** & **Full Disk Encryption (LUKS/BitLocker)**, isi `.env` produksi, unduh model ONNX (`backend/scripts/download_models.py`), jalankan `./scripts/generate-local-ssl.sh <IP_LAN> <HOSTNAME>`, pasang `nginx/certs/sman3-bontang-local-ca.crt` di 2 tablet kiosk, jalankan `docker compose up -d --build`, dan jadwalkan `scripts/backup-encrypted.sh` harian via cron ke media penyimpanan terpisah.

  ---

## Fase 5 — Ekstensi Operasional Piket (Brownfield)

- [ ] **ISSUE-17:** Pencatatan Cepat Sakit/Izin oleh Guru Piket (Senyap Tanpa WA) *(Dep: ISSUE-08, ISSUE-12, ISSUE-13)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`