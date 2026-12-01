#!/usr/bin/env bash
# ==============================================================================
# backup-encrypted.sh — Backup Harian Terenkripsi (PostgreSQL + Folder storage/)
# Proyek : Sistem Absensi Kiosk Gerbang SMAN 3 Bontang
#
# Kepatuhan UU PDP No. 27/2022:
#   Menghasilkan arsip terenkripsi AES-256-CBC (PBKDF2 600.000 iterasi) dari
#   database PostgreSQL (pg_dump) dan seluruh folder `storage/` ke media backup
#   terpisah (SSD/HDD eksternal atau NAS lokal berenkripsi).
#
# Prasyarat:
#   - Layanan `db` pada `docker-compose.yml` sedang berjalan.
#   - Setel kata sandi enkripsi lewat salah satu cara berikut:
#       1) BACKUP_PASSPHRASE_FILE=/etc/absensi-backup.key  (DISARANKAN untuk cron, chmod 600)
#       2) BACKUP_ENCRYPTION_PASSPHRASE="sandi-panjang-aman"
#   - Opsional:
#       BACKUP_DEST_DIR=/mnt/backup-usb/absensi-sman3  (default: ./backups)
#       BACKUP_RETENTION_DAYS=30                       (default: 30 hari)
#       COMPOSE_FILE=docker-compose.yml                (default: docker-compose.yml)
#
# Cara pemulihan (dekripsi):
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
#     -in absensi_backup_YYYYMMDD_HHMMSS.tar.gz.enc \
#     -out absensi_backup.tar.gz
#   tar -xzf absensi_backup.tar.gz
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

# Muat variabel .env bila tersedia (untuk POSTGRES_USER & POSTGRES_DB)
if [[ -f "${REPO_ROOT}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${REPO_ROOT}/.env"
  set +a
fi

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
DB_SERVICE="${DB_SERVICE:-db}"
POSTGRES_USER="${POSTGRES_USER:-absensi}"
POSTGRES_DB="${POSTGRES_DB:-absensi_kiosk}"
BACKUP_DEST_DIR="${BACKUP_DEST_DIR:-${REPO_ROOT}/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

for bin in docker openssl tar; do
  if ! command -v "${bin}" >/dev/null 2>&1; then
    echo "[ERROR] Perintah '${bin}' tidak ditemukan." >&2
    exit 1
  fi
done

PASS_ARGS=()
if [[ -n "${BACKUP_PASSPHRASE_FILE:-}" ]]; then
  if [[ ! -r "${BACKUP_PASSPHRASE_FILE}" ]]; then
    echo "[ERROR] Berkas passphrase tidak ditemukan atau tidak terbaca: ${BACKUP_PASSPHRASE_FILE}" >&2
    exit 1
  fi
  PASS_ARGS=(-pass "file:${BACKUP_PASSPHRASE_FILE}")
elif [[ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]]; then
  PASS_ARGS=(-pass "env:BACKUP_ENCRYPTION_PASSPHRASE")
else
  echo "[ERROR] Setel BACKUP_PASSPHRASE_FILE atau BACKUP_ENCRYPTION_PASSPHRASE sebelum menjalankan backup." >&2
  exit 1
fi

mkdir -p "${BACKUP_DEST_DIR}"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
WORK_DIR="$(mktemp -d)"
ARCHIVE_NAME="absensi_backup_${TIMESTAMP}.tar.gz.enc"
FINAL_PATH="${BACKUP_DEST_DIR}/${ARCHIVE_NAME}"
CHECKSUM_PATH="${FINAL_PATH}.sha256"

cleanup() {
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

echo "[1/4] Mengambil dump database PostgreSQL (${POSTGRES_DB}) dari container '${DB_SERVICE}'..."
docker compose -f "${COMPOSE_FILE}" exec -T "${DB_SERVICE}" \
  pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --format=custom --no-owner --no-acl \
  > "${WORK_DIR}/database.dump"

if [[ ! -s "${WORK_DIR}/database.dump" ]]; then
  echo "[ERROR] Hasil pg_dump kosong. Backup dibatalkan." >&2
  exit 1
fi

echo "[2/4] Menyiapkan metadata & mengemas database + folder storage/ ke arsip terenkripsi..."
cat > "${WORK_DIR}/backup_manifest.txt" <<EOF
project=absensi-kiosk-sman3-bontang
timestamp_wita=$(TZ=Asia/Makassar date --iso-8601=seconds 2>/dev/null || date -u +"%Y-%m-%dT%H:%M:%SZ")
postgres_db=${POSTGRES_DB}
cipher=aes-256-cbc-pbkdf2-600000
EOF

# Streaming langsung tar.gz -> openssl enc agar file terkompresi tidak pernah menyentuh disk tujuan tanpa enkripsi
tar -czf - \
  -C "${WORK_DIR}" database.dump backup_manifest.txt \
  -C "${REPO_ROOT}" storage \
| openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt \
  "${PASS_ARGS[@]}" \
  -out "${FINAL_PATH}"

chmod 600 "${FINAL_PATH}"

echo "[3/4] Membuat checksum integritas SHA-256..."
if command -v sha256sum >/dev/null 2>&1; then
  (cd "${BACKUP_DEST_DIR}" && sha256sum "${ARCHIVE_NAME}" > "${CHECKSUM_PATH}")
elif command -v shasum >/dev/null 2>&1; then
  (cd "${BACKUP_DEST_DIR}" && shasum -a 256 "${ARCHIVE_NAME}" > "${CHECKSUM_PATH}")
fi

echo "[4/4] Merotasi arsip backup lebih lama dari ${BACKUP_RETENTION_DAYS} hari..."
find "${BACKUP_DEST_DIR}" -maxdepth 1 -type f \
  \( -name "absensi_backup_*.tar.gz.enc" -o -name "absensi_backup_*.tar.gz.enc.sha256" \) \
  -mtime +"${BACKUP_RETENTION_DAYS}" -delete

echo "[SELESAI] Backup terenkripsi tersimpan di: ${FINAL_PATH}"
