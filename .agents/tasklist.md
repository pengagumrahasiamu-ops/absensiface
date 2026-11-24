# Tasklist & Log Estafet — Absensi Kiosk SMAN 3 Bontang

> **ATURAN KETAT:** Daftar 16 tiket di bawah ini **TERKUNCI 1-banding-1** mengikuti `issue.md`.
> Agen AI **dilarang** menambah, menghapus, menggabung, atau mengubah nomor/judul tiket.
> Baca `task-instruction.md` dan `AGENTS.md` sebelum memulai.

---

## Status Proyek Saat Ini

- **Progres:** `0/16 tiket`
- **Tiket Berikutnya:** `ISSUE-01`
- **Model / Sesi Terakhir:** `- (Belum dimulai)`
- **Lingkungan Lokal:** `Hybrid (Docker: db pgvector + redis | Lokal: FastAPI, Celery, Vite)`
- **Catatan Global / Blocker:** `Tidak ada. Pastikan PRD sudah di-rename menjadi PRD.md di root repositori.`

---

## Fase 0 — Fondasi Monorepo, Database & Autentikasi

- [ ] **ISSUE-01:** Scaffolding Monorepo, `.env.example`, & Docker Compose Hybrid *(Dep: -)*
  - **File dibuat/diubah:** `-`
  - **Verifikasi DoD:** `-`
  - **Migrasi / `.env`:** `-`
  - **Catatan estafet:** `-`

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