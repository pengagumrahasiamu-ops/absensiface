# Task Instruction — Panduan Kerja & Estafet Antar-Model

**Proyek:** Sistem Absensi Kiosk Face Recognition — SMAN 3 Bontang (`absensi-kiosk-sekolah`)

Dokumen ini adalah **pintu masuk wajib** bagi setiap AI coding agent (Antigravity, OpenCode, Cursor, Claude Code, atau model lain) yang melanjutkan pengerjaan proyek ini. Tujuannya agar perpindahan antar-sesi maupun antar-model tetap konsisten, tidak merusak kode sebelumnya, dan tidak melewati satu pun spesifikasi PRD.

---

## 1. Peta Dokumen Proyek

| File | Status Akses | Peran |
| :--- | :--- | :--- |
| `PRD.md` | **Read-Only** | Spesifikasi lengkap fitur, alur pengguna, arsitektur, skema 9 tabel, dan kepatuhan UU PDP. |
| `AGENTS.md` | **Read-Only** | Konstitusi teknis: batas monorepo, lingkungan Hybrid, larangan keras (*anti-laziness*), dan standar DoD. |
| `issue.md` | **Read-Only** | Buku soal berisi rincian teknis, dependensi, dan syarat verifikasi untuk `ISSUE-01` s.d. `ISSUE-17`. |
| `.agents/tasklist.md` | **Read-Write** | Satu-satunya buku absen progres dan catatan estafet (*handoff*) antar-model. |

> **Catatan:** Proyek ini **tidak menggunakan** `design.md`. Seluruh arahan antarmuka (Kiosk kontras tinggi tanpa `shadcn/ui`, Dashboard dengan `shadcn/ui` berbasis fitur) mengacu langsung pada `PRD.md` dan `AGENTS.md`.

---

## 2. Protokol Memulai Sesi (*Bootstrapping* — Wajib)

Sebelum menulis atau mengubah satu baris kode pun, kamu **WAJIB** menjalankan urutan berikut:

1. **Baca `.agents/tasklist.md`** terlebih dahulu untuk mengetahui:
   - Nilai `Tiket Berikutnya` yang harus dikerjakan.
   - `Catatan Global` terkait kondisi repositori/lingkungan lokal.
   - Catatan estafet dari tiket terakhir yang selesai (file yang baru dibuat, perubahan `.env`, atau peringatan khusus).
2. **Baca `AGENTS.md`** untuk mematuhi seluruh garis merah arsitektur (mode Hybrid, urutan MiniFASNet sebelum InsightFace, tanpa WebSocket, pemisahan `.env` vs tabel `settings`, aturan `sakit`/`izin` senyap tanpa WA, dan larangan *mock* permanen).
3. **Baca rincian tiket aktif di `issue.md`** (hanya tiket yang sedang ditunjuk `Tiket Berikutnya`) beserta bagian terkait di `PRD.md`.
4. **Periksa file eksisting** di repositori sebelum membuat atau memodifikasi kode.

---

## 3. Batasan Eksekusi

- **Satu Tiket per Sesi:** Kerjakan **hanya satu tiket (`ISSUE-XX`)** sesuai urutan dependensi di `issue.md`. Dilarang melompat fase atau mencicil fitur milik tiket lain.
- **Jangan Edit `issue.md`:** Perlakukan `issue.md` sebagai dokumen soal yang statis. Semua pembaruan status progres cukup dicatat di `.agents/tasklist.md` agar tidak terjadi ketidaksinkronan dua sumber.
- **Dilarang Mengubah Struktur Tiket:** Jangan menambah, menghapus, menggabung, atau mengganti judul `ISSUE-01` sampai `ISSUE-17` di `.agents/tasklist.md`.
- **Mode Pengembangan Hybrid:** Jalankan `db` (`pgvector`) dan `redis` via `docker-compose.dev.yml`, sedangkan FastAPI, Celery, dan Vite dijalankan di terminal lokal.

---

## 4. Verifikasi Wajib (*Definition of Done*)

Tiket **HARAM** ditandai selesai sebelum seluruh pengecekan yang relevan di bawah ini dijalankan dan lulus dengan **0 error**:

- **Backend / Database:**
  - `alembic upgrade head` lulus ke PostgreSQL Docker lokal (wajib setiap ada perubahan model/migrasi).
  - `python -c "from app.main import app"` lulus tanpa error impor/sintaks.
  - Khusus Fase 3, 4, & 5 (Celery): `python -c "from app.workers.celery_app import celery_app"` lulus tanpa error.
- **Frontend Kiosk (`apps/kiosk`):**
  - `npx tsc --noEmit` lulus (0 error).
  - `npm run build` lulus (0 error).
- **Frontend Dashboard (`apps/dashboard`):**
  - `npx tsc --noEmit` lulus (0 error).
  - `npm run build` lulus (0 error).
- **Konfigurasi Produksi (`ISSUE-16`):**
  - `docker compose config` lulus validasi sintaks (0 error).

Jika ada pengecekan yang gagal atau terhambat oleh lingkungan (misalnya Docker belum menyala atau file model `.onnx` belum diunduh), **jangan centang `[x]`**; laporkan kendalanya secara jujur ke pengguna dan catat di bagian `Catatan Global` pada `.agents/tasklist.md`.

---

## 5. Aturan Wajib Update `.agents/tasklist.md` (Protokol Estafet)

Setiap kali **satu tiket selesai dan seluruh DoD-nya lulus**, kamu **WAJIB** memperbarui `.agents/tasklist.md` **sebelum** melapor ke pengguna:

1. Ubah blok status di bagian paling atas:
   - Naikkan `Progres` dengan fraksi eksak (contoh: `16/17 tiket` → `17/17 tiket`). Jangan memakai persentase perkiraan.
   - Geser `Tiket Berikutnya` ke tiket selanjutnya (atau tulis `Selesai` bila `17/17 tiket`).
   - Isi `Model / Sesi Terakhir` dengan nama model/agen dan tanggal pengerjaan.
2. Ubah kotak `[ ]` menjadi `[x]` **hanya** pada tiket yang baru selesai.
3. Isi **4 baris catatan estafet** tepat di bawah tiket tersebut:
   - **File dibuat/diubah:** daftar jalur file utama yang disentuh.
   - **Verifikasi DoD:** perintah verifikasi yang benar-benar dijalankan dan hasilnya (`LULUS`).
   - **Migrasi / `.env`:** nama revisi Alembic atau variabel baru di `.env.example` (tulis `Tidak ada` jika memang tidak ada).
   - **Catatan estafet:** keputusan teknis penting, *endpoint* yang siap dipakai, atau hal yang wajib diperhatikan model berikutnya.

### Contoh Format Pengisian yang Benar

```markdown
- [x] **ISSUE-17:** Pencatatan Cepat Sakit/Izin oleh Guru Piket (Senyap Tanpa WA)
  - **File dibuat/diubah:** `backend/alembic/versions/xxxx_add_sakit_izin_enum.py`, `backend/app/models/attendance.py`, `backend/app/api/v1/piket.py`, `backend/app/services/attendance_service.py`, `backend/app/api/v1/reports.py`, `apps/kiosk/src/components/StatusOverlay.tsx`, `apps/dashboard/src/features/piket/*`, `apps/dashboard/src/features/reports/*`
  - **Verifikasi DoD:** `alembic upgrade head` (LULUS), `python -c "from app.main import app"` (LULUS), `tsc --noEmit && npm run build` di kiosk & dashboard (LULUS)
  - **Migrasi / `.env`:** Migrasi `xxxx_add_sakit_izin_enum` menambah `'sakit'` dan `'izin'` ke ENUM `attendance.status`. Tidak ada perubahan `.env`.
  - **Catatan estafet:** Endpoint `POST /api/v1/piket/excused-attendance` aktif (senyap tanpa WA), `manual-attendance` bisa menimpa `sakit`/`izin`, kiosk menampilkan layar koreksi untuk `already_excused`, dan `/reports/highlights` mengecualikan `sakit`/`izin`.
```