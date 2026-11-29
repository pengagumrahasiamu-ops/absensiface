export type AttendanceStatus = "tepat_waktu" | "terlambat" | "tidak_hadir";

export type KioskScanResultType =
  | "matched"
  | "already_recorded"
  | "unrecognized"
  | "spoofing_detected"
  | "no_face_detected";

export interface KioskScanFaceResponse {
  result: KioskScanResultType;
  message: string;
  block_nisn: boolean;
  allow_nisn: boolean;
  student_name: string | null;
  status: AttendanceStatus | null;
  jam_masuk: string | null;
  menit_terlambat: number | null;
}

export class KioskApiError extends Error {
  readonly statusCode: number;
  readonly isTimeout: boolean;

  constructor(message: string, statusCode: number, isTimeout = false) {
    super(message);
    this.name = "KioskApiError";
    this.statusCode = statusCode;
    this.isTimeout = isTimeout;
  }
}

const KIOSK_KEY_STORAGE = "sman3_kiosk_api_key";

export function getKioskApiKey(): string {
  const envKey = (import.meta.env.VITE_KIOSK_API_KEY as string | undefined)?.trim();
  if (envKey) {
    return envKey;
  }
  try {
    const stored = window.localStorage.getItem(KIOSK_KEY_STORAGE)?.trim();
    if (stored) {
      return stored;
    }
  } catch {
    // Abaikan jika storage dibatasi
  }
  return "dev-kiosk-1-api-key";
}

export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (!configured) {
    return "";
  }
  return configured.replace(/\/+$/, "");
}

export async function postKioskScanFace(
  imageBlob: Blob,
  timeoutMs = 5000
): Promise<KioskScanFaceResponse> {
  const controller = new AbortController();
  const timeoutHandle = window.setTimeout(() => controller.abort(), timeoutMs);

  const formData = new FormData();
  formData.append("image", imageBlob, "kiosk-frame.jpg");

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1/kiosk/scan-face`, {
      method: "POST",
      headers: {
        "X-Kiosk-API-Key": getKioskApiKey(),
      },
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Permintaan gagal (HTTP ${response.status}).`;
      try {
        const body = (await response.json()) as { detail?: string };
        if (typeof body.detail === "string" && body.detail.trim()) {
          detail = body.detail;
        }
      } catch {
        // Gunakan pesan default
      }
      throw new KioskApiError(detail, response.status);
    }

    return (await response.json()) as KioskScanFaceResponse;
  } catch (error) {
    if (error instanceof KioskApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new KioskApiError(
        "Waktu koneksi ke server gerbang habis. Coba lagi atau gunakan jalur cadangan.",
        408,
        true
      );
    }
    throw new KioskApiError(
      "Tidak dapat terhubung ke server lokal sekolah. Periksa Wi-Fi/LAN gerbang.",
      0
    );
  } finally {
    window.clearTimeout(timeoutHandle);
  }
}
