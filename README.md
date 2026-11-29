# Absensi Kiosk Gerbang — SMAN 3 Bontang

Sistem pencatatan **bukti fisik masuk gerbang** untuk SMAN 3 Bontang dengan 2 unit tablet kiosk (anti-spoofing MiniFASNet + pengenalan wajah InsightFace + jalur cadangan NISN), Dashboard Guru Piket & Admin, serta notifikasi WhatsApp Cloud API resmi (Meta).

---

## Pengembangan Lokal (Mode Hybrid)

1. **Salin template lingkungan:**
   ```bash
   cp .env.example .env
   ```
   *(Jika port `5432` sudah dipakai PostgreSQL lokal, ubah `POSTGRES_PORT=5433` dan port pada `DATABASE_URL` di `.env`.)*

2. **Jalankan PostgreSQL (`pgvector`) & Redis via Docker:**
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```

3. **Siapkan Virtualenv Backend (Python 3.12):**
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   alembic upgrade head
   python -m app.db.seed
   ```

4. **Unduh & Verifikasi Bobot Model Biometrik ONNX:**
   Bobot model `.onnx` tidak di-commit ke Git. Unduh bobot **MiniFASNet (V2 2.7x + V1SE 4.0x)** dan **InsightFace (`buffalo_sc`, atau opsional `buffalo_s`)** dengan skrip utilitas berikut:
   ```bash
   cd backend
   python scripts/download_models.py
   ```
   Opsi tambahan:
   - Menggunakan paket `buffalo_s`: `python scripts/download_models.py --pack buffalo_s` (dan atur `INSIGHTFACE_MODEL_PACK=buffalo_s` di `.env`).
   - Memverifikasi model tanpa mengunduh ulang: `python scripts/download_models.py --verify-only`.

   Berkas bobot tersimpan lokal di `backend/models/`:
   - `backend/models/minifasnet/2.7_80x80_MiniFASNetV2.onnx`
   - `backend/models/minifasnet/4_0_0_80x80_MiniFASNetV1SE.onnx`
   - `backend/models/insightface/buffalo_sc/det_500m.onnx`
   - `backend/models/insightface/buffalo_sc/w600k_mbf.onnx`

5. **Siapkan Aset Model Deteksi Wajah Lokal Kiosk (Offline LAN):**
   ```bash
   cd apps/kiosk
   npm install
   npm run setup:models
   cp .env.example .env.local
   ```
   Perintah `npm run setup:models` menyalin runtime WASM MediaPipe dan mengunduh `blaze_face_short_range.tflite` (~224 KB) ke `apps/kiosk/public/models/` agar kiosk berjalan 100% offline di jaringan LAN sekolah. Sesuaikan `VITE_KIOSK_API_KEY` di `apps/kiosk/.env.local` dengan `KIOSK_API_KEYS` di `.env` root.

6. **Jalankan Backend API & Frontend:**
   - Backend: `uvicorn app.main:app --reload` (di `backend/`)
   - Kiosk: `npm run dev` (di `apps/kiosk/`, port `5173`)
   - Dashboard: `npm run dev` (di `apps/dashboard/`, port `5174`)
