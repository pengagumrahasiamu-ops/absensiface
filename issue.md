# issue.md — Peta Tiket Eksekusi Proyek Absensi Kiosk SMAN 3 Bontang

Dokumen ini memecah `PRD.md` (beserta ekstensi operasional & uji coba) menjadi **19 tiket atomik berurutan** (`ISSUE-01` s.d. `ISSUE-19`) di bawah aturan `AGENTS.md`.

> **STATUS DOKUMEN: READ-ONLY.**
> Agen AI dilarang mengedit berkas ini. Seluruh pencentangan status `[x]`, pembaruan progres `X/19 tiket`, dan catatan estafet wajib ditulis di `.agents/tasklist.md` sesuai panduan pada `task-instruction.md`.

**Aturan Eksekusi untuk Seluruh Agen AI:**

* Kerjakan **satu tiket per sesi** secara berurutan sesuai dependensi.

* Jangan melompati fase atau memodifikasi fitur di luar ruang lingkup tiket aktif.

* Tiket baru boleh dicentang `[x]` di `.agents/tasklist.md` **hanya setelah** seluruh syarat *Definition of Done (DoD)* tiket tersebut lulus tanpa error.

## Fase 0 — Fondasi Monorepo, Database & Autentikasi

### ISSUE-01: Scaffolding Monorepo, `.env.example`, & Docker Compose Hybrid

* **Dependensi:** Tidak ada.

* **Ruang Lingkup:**

  1. Buat struktur folder monorepo sesuai `AGENTS.md`: `apps/kiosk/`, `apps/dashboard/`, `backend/app/{core,db,models,schemas,api/v1,services,workers}/`, `nginx/`, `storage/{attendance_photos,face_references,spoofing_evidence}/`.

  2. Inisialisasi proyek Vite + React + TypeScript + Tailwind CSS secara terpisah pada `apps/kiosk` (**tanpa** `shadcn/ui`) dan `apps/dashboard` (siap untuk `shadcn/ui`).

  3. Inisialisasi proyek Python + FastAPI (`backend/requirements.txt` atau `pyproject.toml`, `backend/app/main.py` dengan endpoint `GET /api/v1/health`, dan `backend/app/core/config.py` berbasis `pydantic-settings`).

  4. Buat `.env.example` yang memuat seluruh variabel wajib (`DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`, `KIOSK_API_KEYS`, `WHATSAPP_ACCESS_TOKEN`, `STORAGE_ROOT`) tanpa menyertakan `whatsapp_phone_number_id` atau `whatsapp_template_ids`.

  5. Buat `docker-compose.dev.yml` khusus mode Hybrid yang hanya menjalankan:

     * `db` (image `pgvector/pgvector:pg16` + persistent volume)

     * `redis` (image `redis:7-alpine`)

  6. Buat `.gitignore` agar `.env`, isi `storage/`, dan model besar tidak ikut ter-commit.

* **Verifikasi (DoD):**

  * `docker compose -f docker-compose.dev.yml up -d` berjalan sehat (`db` dan `redis` siap).

  * `python -c "from app.main import app"` di `backend/` lulus tanpa error.

  * `npx tsc --noEmit && npm run build` lulus di `apps/kiosk` dan `apps/dashboard`.

### ISSUE-02: Skema 9 Tabel SQLAlchemy, Migrasi Alembic, & Seeder Awal

* **Dependensi:** `ISSUE-01`

* **Ruang Lingkup:**

  1. Setup koneksi SQLAlchemy (`backend/app/db/`) dan inisialisasi Alembic (`backend/alembic/`).

  2. Buat 9 model SQLAlchemy di `backend/app/models/` sesuai Bagian 6 `PRD.md` dan `AGENTS.md`:

     * `teachers`, `classes`, `students`, `guardians`, `face_data`, `attendance`, `notifications`, `spoofing_logs`, `settings`.

  3. Kunci integritas kolom kritis:

     * Aktifkan ekstensi `CREATE EXTENSION IF NOT EXISTS vector;` di migrasi awal.

     * `face_data.face_embedding`: tipe `VECTOR(512)` (`pgvector`), bukan `JSONB`.

     * `attendance`: `UNIQUE(student_id, tanggal)`, `status` = `ENUM('tepat_waktu','terlambat','tidak_hadir')` *(diperluas dengan `'sakit'` dan `'izin'` pada `ISSUE-17`)*, dan kolom `nullable`: `jam_masuk`, `metode`, `menit_terlambat`, `foto_bukti_url`, `dicatat_oleh`, `catatan`.

     * `notifications`: `tipe` = `ENUM('terlambat','tidak_hadir')` (tanpa `'susulan'`), `attendance_id`, `error_message`, `dikirim_pada` bersifat `nullable`.

     * `spoofing_logs`: **tanpa** `student_id`; `kiosk_id`, `foto_bukti_url`, `spoofing_score (NUMERIC 5,4)`, `ditindak_oleh (nullable)`, `catatan (nullable)`, `created_at`.

  4. Buat skrip seeder idempoten (`backend/app/db/seed.py`) untuk:

     * Akun `admin` awal dan 1 akun `guru_piket` contoh.

     * **10 kunci wajib** di tabel `settings`: `jam_batas_terlambat`, `grace_period_menit`, `jam_buka_gerbang`, `jam_tutup_gerbang`, `hari_aktif_sekolah`, `mode_libur`, `spoofing_threshold`, `batas_kirim_tidak_hadir`, `whatsapp_phone_number_id`, `whatsapp_template_ids`.

* **Verifikasi (DoD):**

  * `alembic upgrade head` berjalan mulus ke PostgreSQL Docker lokal.

  * `python -m app.db.seed` berhasil dan aman dijalankan ulang (idempoten).

  * `python -c "from app.main import app"` lulus tanpa error.

### ISSUE-03: Autentikasi (JWT & `KIOSK_API_KEYS`) + Layanan Media Terproteksi

* **Dependensi:** `ISSUE-02`

* **Ruang Lingkup:**

  1. Implementasi keamanan di `backend/app/core/security.py`:

     * Hashing kata sandi (`bcrypt`/`argon2`) & pembuatan/validasi Bearer JWT (role `admin` / `guru_piket`).

     * Dependency `verify_kiosk_key`: membaca header `X-Kiosk-API-Key`, mencocokkannya dengan pemetaan `KIOSK_API_KEYS` di `.env` (`{"kiosk-1":"...","kiosk-2":"..."}`), dan mengembalikan `kiosk_id` (`kiosk-1`/`kiosk-2`) ke handler endpoint.

  2. Buat router `backend/app/api/v1/auth.py`:

     * `POST /api/v1/auth/login` (email + password → JWT + profil user).

     * `GET /api/v1/auth/me` (profil user aktif).

  3. Buat layanan penyimpanan berkas (`backend/app/services/storage_service.py`) untuk menyimpan & menghapus gambar di `storage/attendance_photos/`, `storage/face_references/`, dan `storage/spoofing_evidence/` dengan proteksi *path traversal*.

  4. Buat endpoint sajian foto terproteksi JWT (`GET /api/v1/media/{category}/{filename}`) agar berkas di `storage/` tidak pernah diekspos publik oleh Nginx.

* **Verifikasi (DoD):**

  * `alembic upgrade head` tetap bersih.

  * `python -c "from app.main import app"` lulus dan seluruh route auth + media terdaftar tanpa error.

## Fase 1 — Pipeline Biometrik & Kiosk Scan Wajah

### ISSUE-04: Layanan Biometrik ONNX (MiniFASNet + InsightFace + `pgvector`)

* **Dependensi:** `ISSUE-03`

* **Ruang Lingkup:**

  1. Implementasi modul *passive anti-spoofing* (`backend/app/services/antispoof_service.py`):

     * Menggunakan **MiniFASNet ONNX ensemble (V2 + V1SE)** di atas `onnxruntime` CPU dengan *multi-scale crop* (skala 2.7x dan 4.0x).

     * Mengembalikan `spoofing_score` dan boolean `is_spoof` dibandingkan terhadap `spoofing_threshold` dari tabel `settings`.

  2. Implementasi modul pengenalan wajah (`backend/app/services/face_service.py`):

     * Menggunakan **InsightFace ONNX** model ringan (`buffalo_sc` sebagai default, dapat dikonfigurasi ke `buffalo_s`) untuk deteksi wajah dan ekstraksi 512-dimensi *embedding*.

     * Pencocokan identitas menggunakan pencarian jarak kosinus langsung di PostgreSQL `pgvector` terhadap baris `face_data` aktif milik siswa `status_aktif = true`.

  3. Sediakan skrip utilitas `backend/scripts/download_models.py` untuk mengunduh/memverifikasi bobot ONNX MiniFASNet (V2 + V1SE) dan InsightFace (`buffalo_sc`) serta dokumentasi singkatnya di `README.md`. **Dilarang membuat dummy `return True` permanen.**

* **Verifikasi (DoD):**

  * `python -c "from app.services.antispoof_service import AntiSpoofService; from app.services.face_service import FaceService"` lulus tanpa error impor.

  * Skrip `download_models.py` berjalan valid dan model dapat dimuat ke sesi `onnxruntime`.

### ISSUE-05: Endpoint Kiosk Scan Wajah, Logika `grace_period_menit`, & `spoofing_logs`

* **Dependensi:** `ISSUE-04`

* **Ruang Lingkup:**

  1. Buat layanan kehadiran inti (`backend/app/services/attendance_service.py`):

     * Cek jam operasional gerbang (`jam_buka_gerbang` – `jam_tutup_gerbang`).

     * Hitung status `tepat_waktu` vs `terlambat` dengan memperhitungkan `jam_batas_terlambat + grace_period_menit` serta hitung `menit_terlambat` (`0` bila tepat waktu).

     * Cegah duplikasi absen pada tanggal yang sama (kembalikan status ramah bahwa siswa sudah tercatat hadir hari ini).

  2. Buat endpoint `POST /api/v1/kiosk/scan-face` (terproteksi `X-Kiosk-API-Key` → menghasilkan `kiosk_id`):

     * **Langkah 1 (Wajib):** Jalankan MiniFASNet terlebih dahulu.

       * Jika terindikasi *spoofing*: simpan foto ke `storage/spoofing_evidence/`, insert baris baru ke `spoofing_logs` (`kiosk_id`, `foto_bukti_url`, `spoofing_score`), dan kembalikan respons `{ "result": "spoofing_detected", "block_nisn": true }`.

     * **Langkah 2:** Jika wajah asli, jalankan InsightFace + query `pgvector`.

       * Jika cocok: simpan foto ke `storage/attendance_photos/`, catat ke `attendance` (`metode = 'wajah'`), dan kembalikan `{ "result": "matched", "student_name", "status", "jam_masuk", "menit_terlambat" }` (tanpa membocorkan NISN atau foto referensi).

       * Jika tidak cocok: kembalikan `{ "result": "unrecognized", "allow_nisn": true }`.

     * Siapkan hook/pemanggilan antrean notifikasi keterlambatan (akan disambungkan ke Celery pada Fase 3).

* **Verifikasi (DoD):**

  * `alembic upgrade head` bersih.

  * `python -c "from app.main import app"` lulus tanpa error dan skema OpenAPI untuk `/api/v1/kiosk/scan-face` tervalidasi.

### ISSUE-06: Aplikasi `apps/kiosk` Fase 1 (Kamera, Trigger Wajah Lokal, & Status Overlay)

* **Dependensi:** `ISSUE-05`

* **Ruang Lingkup:**

  1. Bangun antarmuka layar penuh (`apps/kiosk/`) dengan Tailwind CSS (kontras tinggi, tipografi besar, **tanpa `shadcn/ui`**):

     * `CameraViewport`: menampilkan feed kamera + panduan kotak posisi wajah + indikator status kamera aktif.

     * Deteksi wajah ringan sisi browser (berkas model lokal di `apps/kiosk/public/models/`) semata-mata sebagai *trigger* saat wajah stabil selama ~0.5 detik sebelum mengirim frame tunggal via HTTP POST ke `/api/v1/kiosk/scan-face` dengan header `X-Kiosk-API-Key`.

     * `StatusOverlay`:

       * Tepat waktu → layar **hijau** + nama siswa + bunyi berhasil (Web Audio / file audio ringan) lalu reset otomatis.

       * Terlambat → layar **merah** + nama siswa + durasi terlambat + bunyi peringatan lalu reset otomatis.

       * Indikasi spoofing (`block_nisn: true`) → layar **merah** peringatan indikasi kecurangan + instruksi menghadap **Guru Piket** (**tanpa** tombol Input NISN).

       * Gagal dikenali dalam ±3 detik atau `unrecognized` → tampilkan tombol besar **"Input NISN"** (placeholder handler siap disambungkan di `ISSUE-07`).

* **Verifikasi (DoD):**

  * `npx tsc --noEmit` lulus di `apps/kiosk`.

  * `npm run build` lulus di `apps/kiosk`.

## Fase 2 — Jalur Cadangan NISN & Operasional Guru Piket

### ISSUE-07: Jalur Cadangan Input NISN + Foto Bukti (Backend & Kiosk)

* **Dependensi:** `ISSUE-06`

* **Ruang Lingkup:**

  1. **Backend:** Buat endpoint `POST /api/v1/kiosk/attendance-nisn` (terproteksi `X-Kiosk-API-Key`):

     * Menerima `nisn` dan file foto jepretan kamera (`multipart/form-data`).

     * Validasi `nisn` pada siswa dengan `status_aktif = true`.

     * Jika tidak ditemukan → kembalikan HTTP 404 dengan status `nisn_not_found`.

     * Jika ditemukan → simpan foto ke `storage/attendance_photos/`, catat ke `attendance` (`metode = 'nisn'`, status sesuai `jam_batas_terlambat + grace_period_menit`), dan kembalikan respons konfirmasi nama + status masuk.

  2. **Frontend (`apps/kiosk`):**

     * Implementasi komponen `NisnKeypad` (papan angka layar sentuh besar 0–9, Hapus, Kirim — tanpa keyboard fisik).

     * Saat siswa menekan Kirim, kamera otomatis menjepret 1 frame bukti lalu mengirim ke `/api/v1/kiosk/attendance-nisn`.

     * Tampilkan `StatusOverlay` hijau/merah jika berhasil, atau layar instruksi **"Silakan menuju Guru Piket"** bila `nisn_not_found`.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/kiosk`.

### ISSUE-08: Fondasi `apps/dashboard` (`shadcn/ui`, Auth) & Verifikasi Manual Guru Piket

* **Dependensi:** `ISSUE-03`, `ISSUE-05`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/api/v1/piket.py`):**

     * `GET /api/v1/piket/students/search?q=...` (cari nama/NISN/kelas siswa aktif beserta status hadir hari ini).

     * `POST /api/v1/piket/manual-attendance` (tandai siswa hadir manual: `metode = 'manual'`, `foto_bukti_url = None`, wajib menyimpan `dicatat_oleh = current_user.id` dan `catatan` alasan).

     * `GET /api/v1/piket/manual-history` (riwayat absensi manual harian/filter tanggal dengan nama guru pencatat).

  2. **Frontend (`apps/dashboard`):**

     * Setup `shadcn/ui`, layout sidebar/topbar dengan pemisahan menu berdasarkan role (`admin` vs `guru_piket`).

     * Implementasi modul `auth/` (halaman login, penyimpanan JWT, route guard).

     * Implementasi modul `piket/` (pencarian cepat siswa, tombol centang hadir + dialog catatan alasan, dan tab Riwayat Manual).

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

### ISSUE-09: Fitur Patroli NISN (Audit Foto Berdampingan & Tolak/Batalkan)

* **Dependensi:** `ISSUE-07`, `ISSUE-08`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/api/v1/patroli_nisn.py`):**

     * `GET /api/v1/patroli-nisn?tanggal=YYYY-MM-DD`: mengembalikan daftar kehadiran dengan `metode = 'nisn'` hari itu lengkap dengan URL media terproteksi untuk **foto jepretan kiosk** (`attendance.foto_bukti_url`) dan **foto referensi siswa** (`face_data.foto_referensi_url` aktif terbaru, jika ada).

     * `POST /api/v1/patroli-nisn/{attendance_id}/reject`: mengubah `status` kembali menjadi `tidak_hadir`, mengosongkan `jam_masuk` & `menit_terlambat`, mencatat `dicatat_oleh = current_user.id` serta `catatan` audit (alasan + waktu + nama guru pembatal), dan menyiapkan pemicu notifikasi WA `tidak_hadir` ke wali.

  2. **Frontend (`apps/dashboard/src/features/patroli-nisn/`):**

     * Halaman **Patroli NISN** yang menampilkan kartu/baris foto jepretan kiosk **disandingkan langsung** dengan foto referensi siswa (memuat gambar lewat endpoint media JWT).

     * Tombol aksi **"Tolak / Batalkan"** dengan dialog konfirmasi + alasan pembatalan.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

### ISSUE-10: Fitur Log Insiden Spoofing (`spoofing_logs`)

* **Dependensi:** `ISSUE-05`, `ISSUE-08`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/api/v1/spoofing_logs.py`):**

     * `GET /api/v1/spoofing-logs?tanggal=...&kiosk_id=...&reviewed=...`: daftar insiden spoofing berisi foto tangkapan (`foto_bukti_url`), `spoofing_score`, `kiosk_id`, waktu kejadian, serta status/hasil peninjauan guru piket.

     * `PATCH /api/v1/spoofing-logs/{log_id}/review`: guru piket mengisi `catatan` hasil verifikasi lapangan (mis. benar layar HP vs *false reject* silau cahaya) dan sistem otomatis mengisi `ditindak_oleh = current_user.id`.

  2. **Frontend (`apps/dashboard/src/features/spoofing-logs/`):**

     * Halaman **Log Insiden Spoofing** dengan pratinjau foto tangkapan, badge `kiosk_id` (`kiosk-1`/`kiosk-2`), nilai `spoofing_score`, filter tanggal/status tinjauan, dan form catatan verifikasi guru piket.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

## Fase 3 — Transparansi Wali Murid & Rekap Akses Gerbang

### ISSUE-11: Antrean Celery + Redis & Integrasi WhatsApp Cloud API Resmi (Meta)

* **Dependensi:** `ISSUE-05`, `ISSUE-09`

* **Ruang Lingkup:**

  1. Setup Celery + Redis (`backend/app/workers/celery_app.py`).

  2. Implementasi klien **WhatsApp Cloud API resmi (Meta)** (`backend/app/services/whatsapp_service.py`):

     * Membaca token akses rahasia **hanya dari `.env`** (`WHATSAPP_ACCESS_TOKEN`).

     * Membaca `whatsapp_phone_number_id` dan `whatsapp_template_ids` **hanya dari tabel `settings`**.

     * Mengirim pesan template kategori *Utility* (`terlambat` dan `tidak_hadir` dengan redaksi lunak: *"Ananda belum tercatat masuk gerbang; abaikan pesan ini jika sudah mengajukan izin/sakit ke pihak sekolah."*).

     * **Dilarang** mengintegrasikan Fonnte atau Wablas.

  3. Buat Celery task `send_whatsapp_notification(notification_id)`:

     * Memproses baris di tabel `notifications`, memperbarui `percobaan_ke`, `status` (`terkirim`/`gagal`), `dikirim_pada`, dan `error_message` bila gagal, dengan mekanisme *auto-retry* (*exponential backoff*).

  4. Sambungkan antrean otomatis saat siswa tercatat `terlambat` (scan wajah / NISN / manual) dan saat Guru Piket menekan **Tolak / Batalkan** di Patroli NISN (mengirim notifikasi `tidak_hadir` dengan cek `hari_aktif_sekolah` & `mode_libur`).

* **Verifikasi (DoD):**

  * `python -c "from app.workers.celery_app import celery_app"` lulus tanpa error.

  * Worker Celery lokal dapat start dan terhubung ke Redis Docker tanpa error impor.

### ISSUE-12: Penjadwal Celery Beat (`tidak_hadir`) & Dashboard Monitoring Notifikasi

* **Dependensi:** `ISSUE-11`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/workers/scheduler.py` & `backend/app/api/v1/notifications.py`):**

     * Buat task Celery Beat harian yang mengecek `batas_kirim_tidak_hadir`:

       * **Rem Wajib:** Hentikan eksekusi jika hari ini **tidak** termasuk `hari_aktif_sekolah` atau jika `mode_libur == true`.

       * Cari seluruh siswa `status_aktif = true` yang belum memiliki baris di `attendance` hari ini → buat baris `attendance` (`status = 'tidak_hadir'`, `jam_masuk = None`, `metode = None`, `menit_terlambat = None`, `foto_bukti_url = None`).

       * Masukkan baris ke `notifications` (`tipe = 'tidak_hadir'`, wali utama `is_primary = true`) lalu antrekan ke Celery Worker.

     * Buat endpoint dashboard:

       * `GET /api/v1/notifications` (filter tanggal, status `menunggu`/`terkirim`/`gagal`, tipe, kelas).

       * `POST /api/v1/notifications/{notification_id}/resend` (kirim ulang pesan yang gagal).

  2. **Frontend (`apps/dashboard/src/features/notifications/`):**

     * Halaman status pengiriman WhatsApp (tabel status, alasan `error_message`, dan tombol **Kirim Ulang**).

* **Verifikasi (DoD):**

  * `python -c "from app.workers.celery_app import celery_app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

### ISSUE-13: Fitur Rekap Akses Gerbang & Unduh Laporan Siap Cetak

* **Dependensi:** `ISSUE-08`, `ISSUE-12`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/api/v1/reports.py`):**

     * `GET /api/v1/reports/daily`: daftar akses gerbang harian dengan filter tanggal/rentang tanggal, `class_id`, `status` (`tepat_waktu`/`terlambat`/`tidak_hadir`), dan `metode` (`wajah`/`nisn`/`manual`).

     * `GET /api/v1/reports/highlights`: sorotan siswa yang paling sering terlambat atau tidak tercatat masuk gerbang pada rentang tanggal tertentu.

     * `GET /api/v1/reports/export?format=csv|pdf` (atau `.xlsx` siap cetak): berkas laporan dengan kop/judul tegas **"Rekap Akses Gerbang — SMAN 3 Bontang"** dan catatan kaki bahwa dokumen bukan rekap absensi kelas final.

  2. **Frontend (`apps/dashboard/src/features/reports/`):**

     * Halaman **Rekap Akses Gerbang** lengkap dengan ringkasan harian, filter kelas/tanggal/status/metode, tab sorotan siswa bermasalah, dan tombol unduh laporan.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

## Fase 4 — Master Data, Pengaturan, UU PDP & Kesiapan Produksi

### ISSUE-14: Master Data (`master-data/`) & Pendaftaran Wajah Satuan + Bulk Upload (`face-enrollment/`)

* **Dependensi:** `ISSUE-04`, `ISSUE-08`

* **Ruang Lingkup:**

  1. **Backend (Role `admin` only):**

     * CRUD `classes`, `students`, `guardians` (penanda `is_primary`), dan `teachers` (manajemen akun guru piket & admin).

     * Pendaftaran wajah satuan (`POST /api/v1/face-enrollment/single`): unggah/tangkap sampel foto siswa → ekstrak *embedding* InsightFace + hitung skor `kualitas` → simpan foto ke `storage/face_references/` dan vektor ke `face_data` (`pgvector`), **tanpa retraining**.

     * **Unggah Foto Massal / Bulk Upload** (`POST /api/v1/face-enrollment/bulk`): menerima banyak berkas foto (atau arsip ZIP) dari sesi potret siswa sekolah yang dipetakan ke NISN (mis. berdasarkan nama file `{NISN}.jpg` atau tabel pemetaan UI), mengekstrak *embedding* secara berurutan, dan mengembalikan laporan rinci mana yang berhasil/gagal (mis. wajah tidak terdeteksi atau NISN tidak ada).

  2. **Frontend (`apps/dashboard`):**

     * Modul `master-data/`: tab manajemen Siswa, Kelas, Wali Murid, dan Guru Piket.

     * Modul `face-enrollment/`: antarmuka pendaftaran/pembaruan wajah satuan (dengan pengingat kotak centang konfirmasi bahwa persetujuan tertulis wali murid sudah diterima sekolah) dan halaman **Bulk Upload Foto Sesi Potret** beserta pratinjau hasil pemetaan NISN.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

### ISSUE-15: Pengaturan Admin (`settings/`) & Kepatuhan Retensi UU PDP No. 27/2022

* **Dependensi:** `ISSUE-11`, `ISSUE-14`

* **Ruang Lingkup:**

  1. **Backend (`backend/app/api/v1/settings.py` & `backend/app/services/retention_service.py`):**

     * `GET /api/v1/settings` & `PUT /api/v1/settings` (Role `admin` only, menyimpan `updated_by` dan `updated_at`): mengelola `jam_batas_terlambat`, `grace_period_menit`, `jam_buka_gerbang`, `jam_tutup_gerbang`, `hari_aktif_sekolah`, `mode_libur`, `spoofing_threshold`, `batas_kirim_tidak_hadir`, `whatsapp_phone_number_id`, dan `whatsapp_template_ids`. **Dilarang** menerima/menampilkan token rahasia WA lewat API ini.

     * **Penghapusan Biometrik Permanen (UU PDP):** Hook wajib pada endpoint pembaruan siswa — ketika `students.status_aktif` diubah dari `true` ke `false`, langsung hapus permanen seluruh baris `face_data` terkait dan berkas fisiknya di `storage/face_references/`.

     * **Auto-Purge Akhir Semester (UU PDP):** Buat task Celery Beat + endpoint admin manual `POST /api/v1/settings/run-photo-purge` untuk menghapus berkas foto di `storage/attendance_photos/` dan `storage/spoofing_evidence/` yang lebih tua dari batas retensi semester, serta mengeset `foto_bukti_url = NULL` pada tabel `attendance` dan `spoofing_logs` (metadata kehadiran & log tetap terjaga).

  2. **Frontend (`apps/dashboard/src/features/settings/`):**

     * Halaman Pengaturan Sekolah (jam masuk, `grace_period_menit`, hari aktif, saklar cepat **`mode_libur`**, slider/input `spoofing_threshold`).

     * Tab **Sambungan WhatsApp** (hanya input `whatsapp_phone_number_id` & `whatsapp_template_ids` + catatan bahwa token rahasia diatur di `.env`).

     * Bagian Retensi Data UU PDP (informasi jadwal *auto-purge* dan tombol eksekusi pembersihan akhir semester dengan konfirmasi ganda).

* **Verifikasi (DoD):**

  * `alembic upgrade head` bersih.

  * `python -c "from app.main import app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/dashboard`.

### ISSUE-16: Konfigurasi Produksi Mini-PC (Docker Compose 6 Layanan, Nginx SSL Lokal, & Backup)

* **Dependensi:** `ISSUE-01` s/d `ISSUE-15`

* **Ruang Lingkup:**

  1. Buat `backend/Dockerfile` (mendukung FastAPI, Celery Worker, Celery Beat, ONNX Runtime, MiniFASNet & InsightFace) dan multi-stage build untuk bundel statis `apps/kiosk` serta `apps/dashboard`.

  2. Buat `nginx/nginx.conf`:

     * Reverse proxy rute `/kiosk`, `/dashboard`, dan `/api`.

     * Terminasi TLS menggunakan **sertifikat SSL lokal (self-signed / CA internal)** di `/etc/nginx/certs/`.

     * Pastikan **tidak ada** blok `location` yang mengekspos folder `storage/`.

  3. Buat `docker-compose.yml` produksi lengkap berisi **6 layanan**: `db` (`pgvector`), `redis`, `backend`, `worker`, `scheduler`, dan `nginx` (dengan restart policy `unless-stopped` untuk ketahanan bersama UPS).

  4. Buat skrip operasional:

     * `scripts/generate-local-ssl.sh` (pembuatan CA internal + sertifikat LAN untuk dipasang di 2 tablet kiosk).

     * `scripts/backup-encrypted.sh` (backup harian terenkripsi `pg_dump` + `storage/` ke media terpisah).

  5. Lengkapi `README.md` dengan panduan instalasi Mini-PC (termasuk pengingat wajib **UPS** dan **Full Disk Encryption LUKS/BitLocker**), cara menjalankan mode Hybrid dev, dan instalasi sertifikat CA lokal di tablet Android/iPad.

* **Verifikasi (DoD):**

  * `docker compose config` lulus validasi sintaks (0 error).

  * `npx tsc --noEmit && npm run build` lulus di `apps/kiosk` dan `apps/dashboard`.

  * `alembic upgrade head` dan `python -c "from app.main import app"` lulus di `backend/`.

## Fase 5 — Ekstensi Operasional Piket & Uji Coba (Brownfield)

### ISSUE-17: Pencatatan Cepat Sakit/Izin oleh Guru Piket (Senyap Tanpa WA)

* **Dependensi:** `ISSUE-08`, `ISSUE-12`, `ISSUE-13`

* **Ruang Lingkup:**

  1. **Database & Migrasi Alembic:**

     * Perbarui enum `AttendanceStatus` pada model SQLAlchemy (`backend/app/models/`) dan skema Pydantic untuk menambahkan `'sakit'` dan `'izin'`.

     * Buat migrasi Alembic baru secara **eksplisit** (jangan andalkan `--autogenerate` semata) menggunakan `ALTER TYPE ... ADD VALUE IF NOT EXISTS 'sakit';` dan `ALTER TYPE ... ADD VALUE IF NOT EXISTS 'izin';` pada tipe ENUM `attendance.status` di PostgreSQL.

  2. **Backend — Modul Piket (`backend/app/api/v1/piket.py` & `attendance_service.py`):**

     * Buat endpoint baru `POST /api/v1/piket/excused-attendance` (Role `guru_piket` / `admin`) menerima `student_id`, `status` (`'sakit'` | `'izin'`), dan `catatan` (wajib):

       * Gunakan logika **upsert** pada tanggal hari ini (menghormati `UNIQUE(student_id, tanggal)`):

         * Jika belum ada baris → buat baris baru (`jam_masuk = None`, `metode = 'manual'`, `menit_terlambat = None`, `foto_bukti_url = None`, `dicatat_oleh = current_user.id`, `catatan`).

         * Jika sudah ada baris dengan `status == 'tidak_hadir'` (mis. kabar datang lewat pukul 08.00 WITA) → perbarui `status` menjadi `'sakit'`/`'izin'`, set `metode = 'manual'`, `dicatat_oleh = current_user.id`, dan tambahkan jejak audit di `catatan`.

         * Jika sudah ada baris dengan `status` `'tepat_waktu'` atau `'terlambat'` → **tolak** dengan HTTP 409 Conflict (siswa sudah masuk gerbang).

       * **Senyap Tanpa WA:** Endpoint ini **DILARANG** membuat baris `notifications` atau memanggil Celery task WhatsApp.

     * Sesuaikan `POST /api/v1/piket/manual-attendance` agar diizinkan **menimpa** baris hari ini yang berstatus `'sakit'`, `'izin'`, atau `'tidak_hadir'` menjadi hadir manual (`tepat_waktu`/`terlambat` sesuai jam koreksi) dengan jejak audit di `catatan` (mencegah *deadlock* bila siswa yang terlanjur ditandai sakit/izin ternyata hadir).

  3. **Backend & Frontend Kiosk (`scan-face`, `attendance-nisn`, `apps/kiosk`):**

     * Pada `POST /api/v1/kiosk/scan-face` dan `POST /api/v1/kiosk/attendance-nisn`: jika siswa yang teridentifikasi sudah memiliki baris `attendance` hari ini berstatus `'sakit'` atau `'izin'`, backend **tidak mengubah database** dan mengembalikan `{ "result": "already_excused", "student_name": "...", "status": "sakit|izin" }`.

     * Pada `apps/kiosk` (`StatusOverlay`): tangani `already_excused` dengan layar peringatan jelas (*"Status Anda tercatat Sakit/Izin — Silakan menuju Guru Piket untuk koreksi"*) lalu reset otomatis ke mode siap pindai.

  4. **Verifikasi Celery Beat (`scheduler.py`):**

     * Pastikan kueri penyapuan pukul 08.00 WITA hanya menyasar siswa aktif yang **belum memiliki baris `attendance` sama sekali** pada hari tersebut, sehingga siswa berstatus `'sakit'`/`'izin'` otomatis terlewati dan tidak dikirim pesan WhatsApp.

  5. **Frontend Dashboard (`piket/` & `reports/`) & Backend Laporan (`reports.py`):**

     * Halaman `piket/`: tampilkan badge status `Sakit` / `Izin` pada hasil pencarian siswa, dan tambahkan tombol aksi **"Tandai Sakit / Izin"** beserta dialog pilihan status + catatan wajib (tersedia untuk siswa yang belum hadir maupun yang sudah berstatus `tidak_hadir`).

     * Backend & Frontend `reports/`: dukung filter dan tampilan status `sakit` dan `izin` pada `/reports/daily` dan `/reports/export`.

     * **Pengecualian Kritis di `/reports/highlights`:** Pastikan kueri sorotan siswa bermasalah **hanya** menghitung `terlambat` dan `tidak_hadir` (mengeluarkan `sakit` dan `izin`).

* **Verifikasi (DoD):**

  * `alembic upgrade head` lulus di PostgreSQL Docker lokal (nilai ENUM `'sakit'` dan `'izin'` aktif).

  * `python -c "from app.main import app"` dan `python -c "from app.workers.celery_app import celery_app"` lulus di `backend/`.

  * `npx tsc --noEmit && npm run build` lulus di `apps/kiosk` dan `apps/dashboard`.

### ISSUE-18: Mode Sandbox Notifikasi Telegram (Provider Switch via `.env`)

* **Dependensi:** `ISSUE-11`, `ISSUE-12`, `ISSUE-17`

* **Ruang Lingkup:**

  1. **Konfigurasi `.env` (`backend/app/core/config.py` & `.env.example`):**

     * Tambahkan 3 variabel konfigurasi (hanya di `.env`, **dilarang** masuk ke tabel `settings` atau UI):

       * `NOTIFICATION_PROVIDER` dengan nilai default `'whatsapp'` (menerima `'whatsapp'` | `'telegram'`).

       * `TELEGRAM_BOT_TOKEN` (opsional, wajib terisi saat `NOTIFICATION_PROVIDER=telegram`).

       * `TELEGRAM_SANDBOX_CHAT_ID` (opsional, satu `chat_id` akun pribadi atau grup uji coba terpusat).

  2. **Layanan Telegram Terpisah (`backend/app/services/telegram_service.py`):**

     * Pertahankan `backend/app/services/whatsapp_service.py` **100% utuh** tanpa menghapus integrasi Meta Cloud API.

     * Buat modul `telegram_service.py` yang mengirim pesan melalui endpoint resmi Telegram Bot API (`https://api.telegram.org/bot{token}/sendMessage`).

     * Format pesan teks simulasi wajib menyertakan label `[SANDBOX]`, tipe notifikasi (`terlambat` / `tidak_hadir`), nama siswa, nomor WhatsApp wali asli (`notifications.no_tujuan`), serta isi pesan aslinya (termasuk redaksi lunak untuk `tidak_hadir`).

  3. **Saklar Penyedia (*Dispatcher*) di Celery Worker:**

     * Di dalam Celery task `send_whatsapp_notification(notification_id)` (**jangan** mengubah nama task atau *signature* fungsinya agar seluruh pemanggil lama tidak perlu dirombak):

       * Baca `NOTIFICATION_PROVIDER` dari konfigurasi.

       * Jika `'telegram'`: arahkan pengiriman ke `telegram_service` menuju `TELEGRAM_SANDBOX_CHAT_ID`.

       * Jika `'whatsapp'`: tetap jalankan `whatsapp_service` seperti semula.

     * **Kegagalan Jujur:** Jika `NOTIFICATION_PROVIDER=telegram` tetapi token/`chat_id` kosong, atau Telegram mengembalikan galat HTTP (mis. 400/403 karena akun belum menekan `/start`), worker **dilarang** berpura-pura sukses — wajib menjalankan *auto-retry* (*exponential backoff*), mengubah `notifications.status` menjadi `'gagal'`, dan menyimpan alasan error mentah ke `notifications.error_message` agar tombol **Kirim Ulang** di dashboard dapat diuji.

  4. **Nol Perubahan Database & Frontend:**

     * **Dilarang** membuat migrasi Alembic baru atau mengubah skema tabel `guardians` dan `notifications`.

     * **Dilarang** mengubah kode `apps/kiosk` maupun `apps/dashboard`.

     * Rem `hari_aktif_sekolah`, `mode_libur`, dan perilaku senyap untuk status `sakit`/`izin` tetap berlaku penuh.

* **Verifikasi (DoD):**

  * `python -c "from app.main import app"` dan `python -c "from app.workers.celery_app import celery_app"` lulus di `backend/`.

  * `.env.example` memuat `NOTIFICATION_PROVIDER=whatsapp`, `TELEGRAM_BOT_TOKEN=`, dan `TELEGRAM_SANDBOX_CHAT_ID=`.

  * Uji kirim nyata dengan `NOTIFICATION_PROVIDER=telegram` pada minimal 1 skenario `terlambat` dan 1 skenario `tidak_hadir` (atau aksi **Kirim Ulang**) mendarat di Telegram tujuan dengan `notifications.status = 'terkirim'`.

### ISSUE-19: Perbaikan Bug Visual Pesan Error Validasi pada Modal & Form Dashboard (`apps/dashboard`)

* **Dependensi:** `ISSUE-08`, `ISSUE-14`, `ISSUE-15`, `ISSUE-17`

* **Konteks Masalah (*Root Cause* untuk Pelaksana):**

  1. Pada `apps/dashboard/src/features/master-data/MasterDataPage.tsx`, keempat modal `<Dialog>` (**Kelas**, **Siswa**, **Wali Murid**, dan **Guru/Admin**) menangkap kegagalan simpan di `handleSaveClass`, `handleSaveStudent`, `handleSaveGuardian`, dan `handleSaveTeacher` menggunakan `setErrorMessage(...)` milik halaman utama. Akibatnya, saat pengguna memasukkan input yang salah (mis. NISN huruf/duplikat, email tidak valid, kata sandi kurang dari 6 karakter, atau nomor WA salah), `<Alert variant="destructive">` justru muncul **di halaman dashboard belakang (tertutup *backdrop* gelap modal)** dan tidak terlihat di dalam form modal yang sedang terbuka.

  2. Pada `apps/dashboard/src/lib/apiClient.ts`, ketika FastAPI/Pydantic mengembalikan galat validasi HTTP `422` (`payload.detail` berupa *array* objek `[{ loc: ["body", "nama_field"], msg: "..." }]`), fungsi `apiRequest` saat ini hanya mengecek `typeof payload.detail === "string"`, sehingga pesan spesifik per kolom hilang dan berubah menjadi pesan generik `"Permintaan gagal (HTTP 422)."`.

* **Ruang Lingkup (Panduan Langkah-demi-Langkah):**

  1. **Perkaya `ApiError` & Parser HTTP 422 di `apps/dashboard/src/lib/apiClient.ts`:**

     * Tambahkan properti `readonly fieldErrors: Record<string, string>` pada class `ApiError` (nilai default `{}`).

     * Saat `!response.ok` dan `Array.isArray(payload.detail)`:

       * Ambil nama kolom dari elemen pada `item.loc` setelah `"body"`/`"query"` (mis. `["body", "nisn"]` → `"nisn"`, `["body", "whatsapp_template_ids", "terlambat"]` → `"whatsapp_template_ids.terlambat"`).

       * Bersihkan awalan `"Value error, "` pada `item.msg` bila ada, simpan ke `fieldErrors[fieldName]`, dan rangkai ringkasan pesan yang jelas ke `detail` agar `error.message` tidak lagi jatuh ke `"Permintaan gagal (HTTP 422)."`.

  2. **Tampilkan Error di Dalam Modal & Inline per Kolom pada `apps/dashboard/src/features/master-data/MasterDataPage.tsx`:**

     * Pisahkan state error halaman utama (`errorMessage` — khusus gagal *load* daftar atau gagal *delete* di luar modal) dari state khusus modal: `dialogError: string | null` dan `fieldErrors: Record<string, string>`.

     * Reset `dialogError = null` dan `fieldErrors = {}` setiap kali `openClassDialog`, `openStudentDialog`, `openGuardianDialog`, atau `openTeacherDialog` dipanggil, serta saat modal ditutup (`onOpenChange`) atau ketika pengguna mengetik ulang pada kolom terkait.

     * Tambahkan validasi awal sisi klien (*client-side validation*) sebelum memanggil API supaya kesalahan input langsung muncul di bawah kolom terkait (tambahkan class `border-destructive focus-visible:ring-destructive` pada `<Input>`/`<select>` yang salah + teks `<p className="text-xs text-destructive">...</p>` tepat di bawahnya):

       * **Dialog Kelas:** `nama_kelas` wajib diisi (minimal 2 karakter).

       * **Dialog Siswa:** `nisn` wajib angka 4–20 digit (`/^[0-9]{4,20}$/`), `nama` wajib minimal 2 karakter, `class_id` wajib terpilih.

       * **Dialog Wali Murid:** `student_id` wajib terpilih (saat tambah baru), `nama` wajib minimal 2 karakter, `no_whatsapp` wajib minimal 9 digit angka setelah dinormalisasi.

       * **Dialog Guru/Admin:** `nama` wajib minimal 2 karakter, `email` wajib berformat email valid, `password` wajib minimal 6 karakter saat tambah baru (atau bila diisi saat edit).

     * Pada blok `catch` di keempat fungsi `handleSave*`: **jangan** memanggil `setErrorMessage(...)` halaman belakang; simpan pesan ke `setDialogError(...)` dan petakan `error.fieldErrors` (jika `error instanceof ApiError`) ke `setFieldErrors(...)`. Render `<Alert variant="destructive">` untuk `dialogError` **di dalam masing-masing `<DialogContent>`** tepat di atas area input/tombol simpan.

  3. **Rapikan Konsistensi Umpan Balik Form pada Halaman Dashboard Lainnya:**

     * `apps/dashboard/src/features/settings/SettingsPage.tsx`: tambahkan validasi inline untuk `jam_buka_gerbang >= jam_tutup_gerbang` dan `hari_aktif_sekolah` kosong, serta tampilkan pesan error simpan juga di dekat tombol **Simpan** pada tab aktif (agar tetap terlihat meskipun layar di-*scroll* ke bawah).

     * `apps/dashboard/src/features/face-enrollment/FaceEnrollmentPage.tsx`: pisahkan error unggah satuan (`singleError`) dan unggah massal (`bulkError`) agar tampil langsung di dalam `<CardContent>` form masing-masing di dekat tombol submit, bukan hanya di bagian paling atas halaman.

     * `apps/dashboard/src/features/piket/PiketPage.tsx`, `patroli-nisn/PatroliNisnPage.tsx`, dan `spoofing-logs/SpoofingLogsPage.tsx`: pertahankan `<Alert variant="destructive">` yang sudah ada di dalam `<DialogContent>`, dan tambahkan *highlight* `border-destructive` pada `<Textarea>` alasan ketika validasi panjang minimal gagal.

  4. **Batasan Ketat (Dilarang Dilanggar):**

     * **Dilarang** mengubah kode `backend/`, skema database, atau membuat migrasi Alembic baru.

     * **Dilarang** mengubah kode `apps/kiosk/`.

     * Gunakan *strict TypeScript* (tanpa tipe `any`) dan komponen UI eksisting di `apps/dashboard/src/components/ui/`.

* **Verifikasi (DoD):**

  * `npx tsc --noEmit` lulus di `apps/dashboard` (0 error).

  * `npm run build` lulus di `apps/dashboard` (0 error).

  * Uji manual di browser pada `/master-data` (Kelas, Siswa, Wali Murid, Guru/Admin): saat sengaja memasukkan input salah atau duplikat, pesan error merah muncul **langsung di dalam modal & di bawah kolom input terkait**, bukan di halaman dashboard belakang.