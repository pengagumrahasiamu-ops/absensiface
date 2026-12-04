# AGENTS.md — Panduan & Aturan Eksekusi Proyek Absensi Kiosk SMAN 3 Bontang

Dokumen ini adalah **konstitusi kerja wajib** bagi seluruh AI coding agent (Antigravity, OpenCode, Cursor, atau model lainnya) dan developer. Setiap perubahan kode harus mematuhi seluruh aturan di bawah ini tanpa terkecuali.

---

## 1. Konteks & Sumber Kebenaran (*Source of Truth*)

- **Tujuan Sistem:** Aplikasi pencatatan **bukti fisik masuk gerbang** untuk **SMAN 3 Bontang** menggunakan 2 unit tablet kiosk (scan wajah + anti-spoofing + jalur cadangan NISN), dashboard Guru Piket & Admin (termasuk pencatatan cepat `sakit`/`izin` oleh Guru Piket), serta notifikasi WhatsApp Cloud API resmi (Meta).
- **Dokumen Acuan:**
  1. `PRD.md` (*Read-Only*) — spesifikasi fungsional, alur, arsitektur, dan skema database produksi.
  2. `issue.md` (*Read-Only*) — buku soal berisi rincian teknis, dependensi, dan syarat DoD untuk **18 tiket** eksekusi berurutan (`ISSUE-01` s.d. `ISSUE-18`).
  3. `Task-instruction.md` (*Read-Only*) — pintu masuk universal, protokol *bootstrapping*, dan format estafet antar-model.
  4. `.agents/tasklist.md` (*Read-Write*) — satu-satunya buku log progres dan catatan estafet (*handoff*) antar-sesi/model.
- **Batasan Ruang Lingkup (*Out of Scope* — DILARANG dibuat):**
  - Jangan membuat fitur absensi kelas / per mata pelajaran (tetap manual kertas).
  - Jangan membuat portal/bot pengajuan izin mandiri oleh wali murid, unggah foto surat dokter, atau alur *approval* berjenjang (pencatatan `sakit`/`izin` murni input cepat oleh Guru Piket di dashboard).
  - Jangan menambahkan status `dispensasi` ke database.
  - Jangan membuat fitur absen pulang (*check-out*).
  - Semua judul/ekspor laporan wajib bernama **"Rekap Akses Gerbang"**, bukan rekap absensi final sekolah.

---

## 2. Struktur Monorepo & Batas Tech Stack

```text
absensi-kiosk-sekolah/
├── .agents/
│   └── tasklist.md             # buku log progres & estafet (Read-Write)
├── apps/
│   ├── kiosk/                  # React + TypeScript + Vite + Tailwind (TANPA shadcn/ui)
│   └── dashboard/              # React + TypeScript + Vite + Tailwind + shadcn/ui
├── backend/                    # Python + FastAPI + SQLAlchemy + Alembic + Celery + ONNX
│   └── app/
│       ├── core/               # config (.env), security (JWT & KIOSK_API_KEYS)
│       ├── db/                 # session, base, pgvector setup
│       ├── models/             # 9 model SQLAlchemy
│       ├── schemas/            # skema Pydantic v2
│       ├── api/v1/             # router REST API
│       ├── services/           # MiniFASNet, InsightFace, attendance, storage, whatsapp, telegram
│       └── workers/            # Celery app, tasks WA/Telegram, Celery Beat (tidak hadir & auto-purge)
├── nginx/                      # reverse proxy (/kiosk, /dashboard, /api) + SSL lokal
├── storage/                    # bind mount lokal, HANYA diakses backend
│   ├── attendance_photos/
│   ├── face_references/
│   └── spoofing_evidence/
├── AGENTS.md                   # konstitusi & aturan keras (Read-Only)
├── PRD.md                      # spesifikasi produk produksi (Read-Only)
├── issue.md                    # rincian 18 tiket (Read-Only)
├── task-instruction.md         # panduan estafet antar-model (Read-Only)
├── .env.example
├── docker-compose.yml          # konfigurasi produksi (6 layanan)
├── docker-compose.dev.yml      # konfigurasi hybrid dev (hanya db + redis)
└── README.md
```

### Aturan Strict per Aplikasi
- **`apps/kiosk`:**
  - Wajib tetap ringan: **DILARANG** menginstal `shadcn/ui` atau mengimpor komponen dari `apps/dashboard`.
  - Hanya memuat `CameraViewport`, `NisnKeypad`, dan `StatusOverlay` (hijau/merah/peringatan + audio).
  - Deteksi wajah di browser (`apps/kiosk/public/models/`) hanya sebagai *trigger* frame stabil, **bukan** pengenal identitas.
  - Autentikasi menggunakan header `X-Kiosk-API-Key` (tanpa login guru).
- **`apps/dashboard`:**
  - Gunakan `shadcn/ui` dan struktur folder berbasis fitur: `auth/`, `piket/`, `patroli-nisn/`, `spoofing-logs/`, `notifications/`, `reports/`, `master-data/`, `face-enrollment/`, `settings/`.
  - Autentikasi menggunakan Bearer JWT dengan role `admin` atau `guru_piket`.
- **`backend`:**
  - Wajib **FastAPI**, **SQLAlchemy**, **Alembic**, **Celery + Redis**, **Celery Beat**. Jangan ganti ke RQ, APScheduler, atau `face_recognition`.
  - Wajib **MiniFASNet (ensemble V2 + V1SE, format ONNX)** dan **InsightFace (`buffalo_sc` atau `buffalo_s`, format ONNX)** di atas **ONNX Runtime (CPU)**. Tidak ada proses *retraining* model.

---

## 3. Lingkungan Pengembangan Lokal (Mode Hybrid)

Pengembangan dilakukan dalam mode **Hybrid** agar iterasi cepat:
1. **Jalankan di Docker (`docker-compose.dev.yml`):** hanya layanan `db` (PostgreSQL + ekstensi `pgvector`) dan `redis`.
2. **Jalankan di terminal lokal:**
   - Backend API: `uvicorn app.main:app --reload` (di dalam virtualenv Python).
   - Worker & Scheduler (saat menguji fase notifikasi/penjadwal): `celery -A app.workers.celery_app worker` dan `celery -A app.workers.celery_app beat`.
   - Frontend Kiosk & Dashboard: `npm run dev` pada masing-masing direktori app.
3. **Produksi (`docker-compose.yml`):** tetap wajib mendefinisikan lengkap 6 layanan (`db`, `redis`, `backend`, `worker`, `scheduler`, `nginx`) untuk deployment di Server Lokal (Mini-PC) + SSL lokal.

---

## 4. Garis Merah Arsitektur & Keamanan (HARAM DILANGGAR)

### A. Komunikasi & Akses File
- **Tanpa WebSocket:** Kiosk ↔ Backend hanya menggunakan HTTP POST biasa.
- **Proteksi Folder `storage/`:** Nginx **DILARANG** mengekspos folder `storage/` secara statis. Semua foto (`attendance_photos/`, `face_references/`, `spoofing_evidence/`) hanya boleh disajikan melalui endpoint backend yang dilindungi autentikasi JWT.

### B. Alur Biometrik, Anti-Spoofing, & Penanganan Status `sakit`/`izin`
- **Urutan Mutlak:** MiniFASNet ONNX **WAJIB** dijalankan **sebelum** InsightFace ONNX.
- **Penanganan Spoofing:**
  - Jika skor melewati `spoofing_threshold` (indikasi layar HP/foto cetak): simpan foto ke `storage/spoofing_evidence/`, tulis baris baru ke `spoofing_logs` (menggunakan `kiosk_id` hasil pemetaan `X-Kiosk-API-Key` dan `spoofing_score` mentah), lalu kembalikan instruksi blokir ke Kiosk.
  - Kiosk **WAJIB memblokir tombol "Input NISN"**, menampilkan layar merah peringatan, dan mengarahkan siswa ke Guru Piket.
- **Penanganan Wajah Asli Gagal Dikenali:** Hanya jika MiniFASNet menyatakan wajah asli tetapi InsightFace tidak menemukan kecocokan di `pgvector`, API mengembalikan status gagal kenali dan Kiosk menampilkan tombol **"Input NISN"**.
- **Penanganan Siswa Berstatus `sakit`/`izin` di Kiosk:** Jika siswa yang sudah ditandai `sakit` atau `izin` pada hari yang sama ternyata melakukan scan wajah atau input NISN di Kiosk, backend **WAJIB menolak** (tidak menimpa database) dan mengembalikan status `already_excused` agar Kiosk mengarahkan siswa ke Guru Piket untuk koreksi melalui `manual-attendance`.

### C. Integritas Skema Database (9 Tabel)
Pastikan migrasi Alembic dan model SQLAlchemy mematuhi aturan tepat ini:
1. `teachers`, `classes`, `students`, `guardians`, `face_data`, `attendance`, `notifications`, `spoofing_logs`, `settings`.
2. **`face_data.face_embedding`:** wajib tipe `VECTOR(512)` (`pgvector`), bukan `JSONB`.
3. **`attendance.status`:** wajib `ENUM('tepat_waktu', 'terlambat', 'tidak_hadir', 'sakit', 'izin')`.
4. **`attendance` kolom wajib `nullable`:** `jam_masuk`, `metode`, `menit_terlambat`, `foto_bukti_url`, `dicatat_oleh`, `catatan`.
   - Kontrak khusus baris `sakit`/`izin`: `jam_masuk = NULL`, `metode = 'manual'`, `menit_terlambat = NULL`, `foto_bukti_url = NULL`, `dicatat_oleh = current_user.id`, dan `catatan` wajib terisi alasan singkat.
5. **`notifications.tipe`:** wajib `ENUM('terlambat', 'tidak_hadir')` (tanpa `'susulan'`, tanpa notifikasi untuk `sakit`/`izin`). Kolom `attendance_id`, `error_message`, `dikirim_pada` bersifat `nullable`.
6. **`spoofing_logs`:** **TIDAK** memiliki `student_id`. Kolom `ditindak_oleh` dan `catatan` bersifat `nullable`.

### D. Pemisahan Sumber Konfigurasi (`.env` vs Tabel `settings`)
- **Hanya di `.env` (Rahasia & Infrastruktur — dilarang diinput lewat UI):**
  - Kredensial PostgreSQL & URL Redis.
  - `SECRET_KEY` JWT.
  - `KIOSK_API_KEYS` (JSON mapping per perangkat, mis. `{"kiosk-1": "key1", "kiosk-2": "key2"}`).
  - Token akses rahasia **WhatsApp Cloud API (Meta)** (`WHATSAPP_ACCESS_TOKEN`).
  - Saklar & rahasia **Mode Sandbox Telegram** (khusus uji coba lokal): `NOTIFICATION_PROVIDER` (default `whatsapp`, opsional `telegram`), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_SANDBOX_CHAT_ID`.
- **Hanya di Tabel `settings` (10 kunci wajib dikelola Admin di UI):**
  - `jam_batas_terlambat`, `grace_period_menit`, `jam_buka_gerbang`, `jam_tutup_gerbang`, `hari_aktif_sekolah`, `mode_libur`, `spoofing_threshold`, `batas_kirim_tidak_hadir`, `whatsapp_phone_number_id`, `whatsapp_template_ids`.

### E. WhatsApp Cloud API, Mode Sandbox Telegram, & Kepatuhan UU PDP No. 27/2022
- **WhatsApp Resmi Only (Produksi):** Dilarang menulis integrasi Fonnte atau Wablas. Kanal produksi tetap menggunakan endpoint resmi Graph API Meta (template pesan kategori Utility).
- **Mode Sandbox Telegram (Pengujian Lokal — `ISSUE-18`):** Diizinkan semata-mata sebagai *provider switch* uji coba melalui `NOTIFICATION_PROVIDER=telegram` di `.env` dengan 1 `TELEGRAM_SANDBOX_CHAT_ID` terpusat, **tanpa** mengubah skema database, **tanpa** menghapus `whatsapp_service.py`, dan tetap mematuhi seluruh aturan rem hari libur serta status senyap `sakit`/`izin`.
- **Senyap untuk `sakit`/`izin`:** Pencatatan `sakit` atau `izin` oleh Guru Piket **TIDAK** memicu notifikasi (baik WhatsApp maupun Telegram) dan otomatis dilewati oleh penyapuan `tidak_hadir` Celery Beat pukul 08.00 WITA.
- **Rem Hari Libur:** Penjadwal Celery Beat wajib mengecek `hari_aktif_sekolah` dan `mode_libur == false` sebelum menandai `tidak_hadir` dan mengantrekan pesan.
- **Redaksi Lunak:** Pesan tidak hadir wajib berbunyi lunak (mengakomodasi siswa yang sudah izin/sakit ke sekolah).
- **Penghapusan Biometrik Permanen:** Ketika `students.status_aktif` diubah menjadi `false` (lulus/keluar), sistem **WAJIB menghapus permanen** seluruh baris `face_data` milik siswa tersebut beserta berkas fisiknya di `storage/face_references/`.
- **Auto-Purge Berkala:** Sediakan task terjadwal (dan pemicu aman untuk admin) guna menghapus berkas fisik di `storage/attendance_photos/` dan `storage/spoofing_evidence/` setiap akhir semester serta mengosongkan (`NULL`) kolom `foto_bukti_url` terkait tanpa menghapus metadata rekam kehadiran/log.
- **Minimisasi Kiosk:** Kiosk dilarang menampilkan NISN, foto referensi, atau data siswa lain selain umpan balik nama & status kehadiran saat itu.

---

## 5. Larangan Jalan Pintas (*Anti-Laziness Rules*)

1. **Dilarang Memalsukan AI:** Jangan mengganti inferensi MiniFASNet atau InsightFace dengan fungsi *dummy* / `return True` permanen. Gunakan ONNX Runtime sungguhan; jika berkas model `.onnx` belum tersedia di repo, sediakan skrip utilitas pengunduh/verifikasi model beserta instruksi jelasnya di `README.md`.
2. **Dilarang Bypass Migrasi:** Setiap perubahan model SQLAlchemy **wajib** disertai file migrasi Alembic baru (termasuk penambahan nilai ENUM PostgreSQL secara eksplisit). Jangan mengandalkan `Base.metadata.create_all()` di kode produksi.
3. **Dilarang Meninggalkan Stub:** Jangan menulis `TODO`, `pass`, atau placeholder kosong pada endpoint/komponen yang menjadi bagian dari tiket aktif.
4. **Dilarang Lintas Tiket & Edit Buku Soal:** Kerjakan **satu tiket** per sesi sesuai urutan dependensi. Jangan mengedit `issue.md`, dan jangan menambah/menghapus/mengubah struktur 18 tiket di `.agents/tasklist.md`.

---

## 6. Protokol Kerja & *Definition of Done* (DoD)

### Alur Kerja Wajib Setiap Tiket
1. **Baca Konteks (*Bootstrapping*):** Baca `.agents/tasklist.md` terlebih dahulu untuk mengetahui `Tiket Berikutnya` dan catatan estafet sesi sebelumnya, lalu baca rincian tiket target di `issue.md` dan periksa file eksisting sebelum menulis kode.
2. **Implementasi Terfokus:** Tulis kode yang bersih, terketik kuat (*strict TypeScript* di frontend, *type hints + Pydantic v2* di backend).
3. **Verifikasi Wajib (DoD):** Tiket **BELUM dianggap selesai** sebelum seluruh pengecekan yang relevan di bawah ini lulus dengan **0 error**:
   - **Perubahan Database / Backend:**
     - Migrasi Alembic berjalan mulus terhadap PostgreSQL Docker lokal: `alembic upgrade head` (bila ada perubahan skema).
     - Aplikasi backend dapat dimuat tanpa error sintaks/impor: `python -c "from app.main import app"`.
     - Khusus Fase 3, 4, & 5 (Celery): `python -c "from app.workers.celery_app import celery_app"`.
   - **Perubahan `apps/kiosk`:**
     - `npx tsc --noEmit` lulus (0 error).
     - `npm run build` lulus (0 error).
   - **Perubahan `apps/dashboard`:**
     - `npx tsc --noEmit` lulus (0 error).
     - `npm run build` lulus (0 error).
   - **Konfigurasi Produksi (`ISSUE-16`):**
     - `docker compose config` lulus validasi sintaks (0 error).
4. **Catat Progres & Estafet:** Perbarui `.agents/tasklist.md` (centang `[x]` pada tiket yang lulus DoD, naikkan fraksi `X/18 tiket`, geser `Tiket Berikutnya`, dan lengkapi 4 baris catatan estafet sesuai `task-instruction.md`) **sebelum** melapor ke pengguna. **Jangan** mengedit `issue.md`.