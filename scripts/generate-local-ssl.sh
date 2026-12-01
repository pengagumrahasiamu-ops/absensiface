#!/usr/bin/env bash
# ==============================================================================
# generate-local-ssl.sh — Pembangkit CA Internal & Sertifikat TLS LAN Sekolah
# Proyek : Sistem Absensi Kiosk Gerbang SMAN 3 Bontang
#
# Kegunaan:
#   Membuat Root CA internal sekolah + sertifikat server TLS (SAN IP LAN & DNS)
#   di folder `nginx/certs/` agar tablet kiosk dapat mengakses kamera secara aman
#   (HTTPS secure context) di jaringan lokal tanpa internet.
#
# Cara pakai:
#   ./scripts/generate-local-ssl.sh [IP_LAN_MINIPC] [HOSTNAME_LOKAL]
#
# Contoh:
#   ./scripts/generate-local-ssl.sh 192.168.10.50 absensi.sman3bontang.local
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CERT_DIR="${CERT_DIR:-${REPO_ROOT}/nginx/certs}"

SERVER_IP="${1:-${SERVER_IP:-192.168.1.10}}"
SERVER_DOMAIN="${2:-${SERVER_DOMAIN:-absensi.sman3bontang.local}}"
CA_DAYS="${CA_DAYS:-3650}"       # 10 tahun untuk Root CA internal sekolah
SERVER_DAYS="${SERVER_DAYS:-825}" # <= 825 hari agar kompatibel Android & iPadOS

if ! command -v openssl >/dev/null 2>&1; then
  echo "[ERROR] Perintah 'openssl' tidak ditemukan. Pasang openssl terlebih dahulu." >&2
  exit 1
fi

mkdir -p "${CERT_DIR}"

CA_KEY="${CERT_DIR}/sman3-bontang-local-ca.key"
CA_CRT="${CERT_DIR}/sman3-bontang-local-ca.crt"
SERVER_KEY="${CERT_DIR}/server.key"
SERVER_CSR="${CERT_DIR}/server.csr"
SERVER_CRT="${CERT_DIR}/server.crt"
EXT_FILE="$(mktemp)"

cleanup() {
  rm -f "${EXT_FILE}" "${SERVER_CSR}" "${CERT_DIR}/sman3-bontang-local-ca.srl"
}
trap cleanup EXIT

echo "=================================================================="
echo " Membuat Sertifikat SSL Lokal — SMAN 3 Bontang"
echo "------------------------------------------------------------------"
echo " Direktori output : ${CERT_DIR}"
echo " IP LAN Mini-PC   : ${SERVER_IP}"
echo " Hostname Lokal   : ${SERVER_DOMAIN}"
echo "=================================================================="

# 1. Buat Root CA internal (hanya dibuat bila belum ada agar tablet tidak perlu instal ulang)
if [[ ! -f "${CA_KEY}" || ! -f "${CA_CRT}" ]]; then
  echo "[1/3] Membuat Root CA internal sekolah (${CA_DAYS} hari)..."
  openssl genrsa -out "${CA_KEY}" 4096
  openssl req -x509 -new -nodes \
    -key "${CA_KEY}" \
    -sha256 \
    -days "${CA_DAYS}" \
    -subj "/C=ID/ST=Kalimantan Timur/L=Bontang/O=SMAN 3 Bontang/OU=IT Sekolah/CN=SMAN 3 Bontang Local Root CA" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,digitalSignature,cRLSign,keyCertSign" \
    -out "${CA_CRT}"
  chmod 600 "${CA_KEY}"
else
  echo "[1/3] Menggunakan Root CA internal yang sudah ada di ${CA_CRT}."
fi

# 2. Buat Private Key & CSR untuk server Nginx Mini-PC
echo "[2/3] Membuat private key & CSR server Nginx..."
openssl genrsa -out "${SERVER_KEY}" 2048
openssl req -new \
  -key "${SERVER_KEY}" \
  -subj "/C=ID/ST=Kalimantan Timur/L=Bontang/O=SMAN 3 Bontang/OU=Absensi Gerbang/CN=${SERVER_DOMAIN}" \
  -out "${SERVER_CSR}"

cat > "${EXT_FILE}" <<EOF
authorityKeyIdentifier=keyid,issuer
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=@alt_names

[alt_names]
DNS.1 = ${SERVER_DOMAIN}
DNS.2 = localhost
IP.1  = ${SERVER_IP}
IP.2  = 127.0.0.1
EOF

# 3. Tanda tangani sertifikat server menggunakan Root CA internal
echo "[3/3] Menandatangani sertifikat server (${SERVER_DAYS} hari)..."
openssl x509 -req \
  -in "${SERVER_CSR}" \
  -CA "${CA_CRT}" \
  -CAkey "${CA_KEY}" \
  -CAcreateserial \
  -out "${SERVER_CRT}" \
  -days "${SERVER_DAYS}" \
  -sha256 \
  -extfile "${EXT_FILE}"

chmod 600 "${SERVER_KEY}"
chmod 644 "${CA_CRT}" "${SERVER_CRT}"

echo ""
echo "[SELESAI] Berkas sertifikat berhasil dibuat:"
echo "  - Sertifikat Nginx : ${SERVER_CRT}"
echo "  - Kunci Nginx      : ${SERVER_KEY} (RAHASIA — jangan dibagikan)"
echo "  - Sertifikat CA    : ${CA_CRT} (SALIN & PASANG di 2 tablet kiosk + laptop guru)"
echo ""
echo "Verifikasi SAN sertifikat:"
openssl x509 -in "${SERVER_CRT}" -noout -subject -dates -ext subjectAltName
