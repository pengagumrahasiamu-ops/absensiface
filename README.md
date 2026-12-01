# Absensi Kiosk Gerbang — SMAN 3 Bontang

Sistem pencatatan **bukti fisik masuk gerbang** untuk **SMAN 3 Bontang** dengan 2 unit tablet kiosk (anti-spoofing **MiniFASNet ONNX** + pengenalan wajah **InsightFace ONNX** di atas `pgvector` + jalur cadangan **NISN**), Dashboard Guru Piket & Admin, serta notifikasi **WhatsApp Cloud API resmi (Meta)**.

---

## Arsitektur Produksi (6 Layanan Docker Compose)

| Layanan | Peran | Catatan Keamanan & Operasional |
| :--- | :--- | :--- |
| `db` | PostgreSQL 16 + `pgvector` | Volume persisten `pgdata_prod`, penyimpanan 9 tabel & vektor wajah `VECTOR(512)` |
| `redis` | Broker pesan Celery (`redis:7-alpine`) | Append-only persistence (`redisdata_prod`) untuk antrean notifikasi WA |
| `backend` | FastAPI + ONNX Runtime CPU | Menjalankan migrasi Alembic, seeder idempoten, API `/api/v1/*`, & menyajikan media ber-JWT |
| `worker` | Celery Worker | Pengiriman asinkron WhatsApp Cloud API resmi Meta + *exponential backoff* + eksekusi task retensi |
| `scheduler` | Celery Beat | Penyapuan otomatis `tidak_hadir` (patuh `mode_libur` & `hari_aktif_sekolah`) & *auto-purge* semester |
| `nginx` | Reverse Proxy + TLS Lokal | Melayani `/kiosk/`, `/dashboard/`, dan `/api/`. **Tidak memasang maupun mengekspos `storage/`** |

---

## 1. Pengembangan Lokal (Mode Hybrid)

Mode Hybrid menjalankan hanya `db` (`pgvector`) dan `redis` di Docker agar iterasi pengembangan cepat.

1. **Salin template lingkungan:**
   ```bash
   cp .env.example .env
   ```
   *(Jika port `5432` sudah dipakai PostgreSQL bawaan host, ubah `POSTGRES_PORT=5433` dan port pada `DATABASE_URL` di `.env`.)*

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
   Akun bawaan seeder (segera ganti kata sandi di produksi):
   - **Admin:** `admin@sman3bontang.sch.id` / `AdminSman3!2026`
   - **Guru Piket:** `piket@sman3bontang.sch.id` / `PiketSman3!2026`

4. **Unduh & Verifikasi Bobot Model Biometrik ONNX:**
   Bobot model `.onnx` tidak di-commit ke Git. Unduh bobot **MiniFASNet (V2 2.7x + V1SE 4.0x)** dan **InsightFace (`buffalo_sc`, atau opsional `buffalo_s`)**:
   ```bash
   cd backend
   python scripts/download_models.py
   ```
   Opsi tambahan:
   - Menggunakan paket `buffalo_s`: `python scripts/download_models.py --pack buffalo_s` (atur `INSIGHTFACE_MODEL_PACK=buffalo_s` di `.env`).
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
   Perintah `npm run setup:models` menyalin runtime WASM MediaPipe dan mengunduh `blaze_face_short_range.tflite` (~224 KB) ke `apps/kiosk/public/models/` agar kiosk berjalan 100% offline di LAN sekolah. Sesuaikan `VITE_KIOSK_API_KEY` di `apps/kiosk/.env.local` dengan `KIOSK_API_KEYS` di `.env` root.

6. **Jalankan Layanan Lokal:**
   - **Backend API:** `uvicorn app.main:app --reload` (di `backend/`)
   - **Celery Worker (opsional saat uji WA):** `celery -A app.workers.celery_app worker --loglevel=info` *(di Windows tambahkan `--pool=solo`)*
   - **Celery Beat (opsional saat uji jadwal):** `celery -A app.workers.celery_app beat --loglevel=info`
   - **Frontend Kiosk:** `npm run dev` (di `apps/kiosk/`, port `5173`)
   - **Frontend Dashboard:** `npm run dev` (di `apps/dashboard/`, port `5174`)

---

## 2. Instalasi & Deployment Produksi (Server Lokal Mini-PC)

### Prasyarat Wajib Perangkat Keras & Keamanan Fisik (UU PDP No. 27/2022)

> [!IMPORTANT]
> 1. **WAJIB UPS (*Uninterruptible Power Supply*):** Mini-PC dan router/switch gerbang **wajib** terhubung ke UPS agar pemadaman listrik mendadak tidak merusak data PostgreSQL/Redis. Seluruh 6 container produksi telah memakai `restart: unless-stopped` untuk pulih otomatis saat daya kembali.
> 2. **WAJIB *Full Disk Encryption* (FDE):** Karena Mini-PC menyimpan data biometrik wajah siswa (Data Pribadi Spesifik menurut **UU PDP No. 27/2022**), aktifkan **LUKS** (pada Ubuntu/Debian Server — sangat disarankan) atau **BitLocker** (pada Windows Pro) pada disk utama server **serta** pada media penyimpanan backup eksternal.
> 3. **IP LAN Statis:** Tetapkan IP statis untuk Mini-PC di router/DHCP sekolah (mis. `192.168.10.50`) sebelum membuat sertifikat SSL lokal.

### Langkah Deployment di Mini-PC

1. **Siapkan `.env` Produksi:**
   ```bash
   cp .env.example .env
   ```
   Ubah seluruh nilai rahasia pada `.env`:
   - `APP_ENV=production`
   - `POSTGRES_PASSWORD` → kata sandi acak kuat.
   - `SECRET_KEY` → string acak minimal 32–64 karakter (mis. `openssl rand -hex 32`).
   - `CORS_ORIGINS=["https://192.168.10.50","https://absensi.sman3bontang.local"]` (sesuaikan IP & hostname lokal sekolah).
   - `KIOSK_API_KEYS={"kiosk-1":"<kunci-unik-tablet-1>","kiosk-2":"<kunci-unik-tablet-2>"}` (**wajib unik per tablet**, jangan memakai satu kunci bersama).
   - `WHATSAPP_ACCESS_TOKEN` → token rahasia resmi **WhatsApp Cloud API (Meta)** (jangan pernah dimasukkan lewat UI; `whatsapp_phone_number_id` dan `whatsapp_template_ids` diatur oleh Admin lewat menu **Pengaturan** di Dashboard).

2. **Unduh Bobot Model ONNX di Host Mini-PC:**
   Pastikan keempat berkas `.onnx` sudah berada di `backend/models/` sebelum menjalankan stack (atau jalankan `python backend/scripts/download_models.py` satu kali saat Mini-PC terhubung internet).

3. **Buat Sertifikat SSL Lokal (CA Internal Sekolah):**
   ```bash
   chmod +x scripts/generate-local-ssl.sh scripts/backup-encrypted.sh
   ./scripts/generate-local-ssl.sh 192.168.10.50 absensi.sman3bontang.local
   ```
   Skrip ini menghasilkan berkas di `nginx/certs/`:
   - `server.crt` & `server.key` → dipasang otomatis oleh container `nginx` ke `/etc/nginx/certs/` (*read-only*).
   - `sman3-bontang-local-ca.crt` → **salin berkas ini saja** untuk dipasang di kedua tablet kiosk & laptop guru piket. **Jangan pernah** menyalin `*.key` keluar dari Mini-PC.

4. **Jalankan 6 Layanan Produksi:**
   ```bash
   docker compose up -d --build
   docker compose ps
   ```
   Akses sistem melalui HTTPS:
   - **Tablet Kiosk:** `https://192.168.10.50/kiosk/`
   - **Dashboard Guru Piket & Admin:** `https://192.168.10.50/dashboard/`
   - **Cek Kesehatan API:** `https://192.168.10.50/api/v1/health`

5. **Atur Kunci Unik Masing-Masing Tablet Kiosk (`kiosk-1` & `kiosk-2`):**
   Buka `https://192.168.10.50/kiosk/` di browser tablet, lalu simpan kunci unik perangkat tersebut di `localStorage` satu kali (melalui Chrome DevTools / remote inspect):
   ```js
   localStorage.setItem("sman3_kiosk_api_key", "<kunci-unik-tablet-1>");
   location.reload();
   ```
   Ulangi dengan kunci `<kunci-unik-tablet-2>` pada tablet gerbang kedua agar `spoofing_logs` membedakan sumber `kiosk-1` vs `kiosk-2`.

---

## 3. Memasang Sertifikat CA Lokal di Tablet Kiosk (Android & iPad)

Browser modern mewajibkan koneksi **HTTPS tepercaya** agar kamera (`getUserMedia`) dapat aktif. Pasang berkas `nginx/certs/sman3-bontang-local-ca.crt` satu kali pada setiap perangkat:

### Tablet Android (Android 11+)
1. Salin `sman3-bontang-local-ca.crt` ke penyimpanan internal tablet (lewat kabel USB atau transfer LAN lokal).
2. Buka **Setelan (Settings) → Keamanan & Privasi (Security) → Pengaturan keamanan lainnya → Enkripsi & kredensial → Pasang sertifikat → Sertifikat CA**.
3. Konfirmasi peringatan sistem (**Tetap pasang / Install anyway**), pilih berkas `sman3-bontang-local-ca.crt`, dan beri nama `SMAN 3 Bontang Local CA`.
4. Mulai ulang Chrome, buka `https://192.168.10.50/kiosk/`, pastikan ikon gembok aman tampil, lalu izinkan akses **Kamera** dan aktifkan mode layar penuh / *Add to Home Screen* (atau *App Pinning*).

### Tablet iPad (iPadOS 15+)
1. Salin `sman3-bontang-local-ca.crt` ke iPad (via AirDrop / Safari / File) lalu ketuk berkas tersebut hingga muncul pesan **Profil Diunduh (*Profile Downloaded*)**.
2. Buka **Settings → General → VPN & Device Management**, pilih profil **SMAN 3 Bontang Local Root CA**, lalu ketuk **Install**.
3. **Langkah wajib di iPadOS:** Buka **Settings → General → About → Certificate Trust Settings**, lalu aktifkan saklar (*Enable full trust for root certificates*) untuk **SMAN 3 Bontang Local Root CA**.
4. Buka Safari ke `https://192.168.10.50/kiosk/`, izinkan **Kamera**, dan aktifkan **Guided Access** agar siswa tidak keluar dari tampilan kiosk.

---

## 4. Backup Harian Terenkripsi & Pemulihan

Skrip `scripts/backup-encrypted.sh` mengambil dump konsisten PostgreSQL (`pg_dump`) dan seluruh folder `storage/`, lalu mengenkripsinya secara langsung menggunakan **AES-256-CBC (PBKDF2 600.000 iterasi)** tanpa pernah menulis arsip tak terenkripsi ke media tujuan.

1. **Siapkan berkas passphrase (hanya terbaca root/admin server):**
   ```bash
   sudo sh -c 'openssl rand -base64 36 > /etc/absensi-backup.key'
   sudo chmod 600 /etc/absensi-backup.key
   ```
   *(Simpan salinan cetak/offline passphrase di brankas sekolah agar backup dapat dipulihkan saat darurat.)*

2. **Uji jalankan manual ke SSD/HDD eksternal atau NAS terpisah:**
   ```bash
   BACKUP_PASSPHRASE_FILE=/etc/absensi-backup.key \
   BACKUP_DEST_DIR=/mnt/backup-usb/absensi-sman3 \
   BACKUP_RETENTION_DAYS=30 \
   ./scripts/backup-encrypted.sh
   ```

3. **Jadwalkan otomatis tiap malam via `cron` (mis. pukul 22:30 WITA):**
   ```cron
   30 22 * * * BACKUP_PASSPHRASE_FILE=/etc/absensi-backup.key BACKUP_DEST_DIR=/mnt/backup-usb/absensi-sman3 /opt/absensi-kiosk-sekolah/scripts/backup-encrypted.sh >> /var/log/absensi-backup.log 2>&1
   ```

4. **Cara Dekripsi & Pemulihan (*Restore*):**
   ```bash
   # Verifikasi integritas berkas
   sha256sum -c absensi_backup_YYYYMMDD_HHMMSS.tar.gz.enc.sha256

   # Dekripsi dan ekstrak
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
     -pass file:/etc/absensi-backup.key \
     -in absensi_backup_YYYYMMDD_HHMMSS.tar.gz.enc \
     | tar -xzf - -C /tmp/restore_absensi

   # Pulihkan database ke container db
   docker compose exec -T db pg_restore -U absensi -d absensi_kiosk --clean --if-exists \
     < /tmp/restore_absensi/database.dump

   # Pulihkan folder storage/ (pastikan hak akses sesuai)
   rsync -a /tmp/restore_absensi/storage/ ./storage/
   rm -rf /tmp/restore_absensi
   ```

---

## 5. Ringkasan Kepatuhan UU PDP No. 27/2022

- **Proteksi Media:** Folder `storage/` (`attendance_photos/`, `face_references/`, `spoofing_evidence/`) tidak dipasang pada container `nginx` dan diblokir di konfigurasi reverse proxy. Seluruh gambar hanya diakses lewat `/api/v1/media/*` dengan token JWT valid.
- **Penghapusan Biometrik Permanen:** Saat Admin menonaktifkan siswa (`status_aktif = false`), seluruh vektor `face_data` di `pgvector` dan berkas fisik di `storage/face_references/` dihapus permanen secara otomatis.
- **Auto-Purge Foto Bukti Akhir Semester:** Celery Beat menjalankan pembersihan otomatis tiap 1 Juni & 1 Desember pukul 02:00 WITA (dan dapat dipicu manual oleh Admin dengan konfirmasi ganda di tab **Retensi Data UU PDP**) untuk menghapus berkas fisik `attendance_photos/` & `spoofing_evidence/` serta mengosongkan `foto_bukti_url = NULL` tanpa menghapus metadata rekam kehadiran.
