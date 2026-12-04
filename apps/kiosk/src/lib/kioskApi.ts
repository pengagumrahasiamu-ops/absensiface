export type AttendanceStatus =
  | "tepat_waktu"
  | "terlambat"
  | "tidak_hadir"
  | "sakit"
  | "izin";

export type KioskScanResultType =
  | "matched"
  | "already_recorded"
  | "already_excused"
  | "unrecognized"
  | "spoofing_detected"
  | "no_face_detected";

export type KioskNisnResultType =
  | "recorded"
  | "already_recorded"
  | "already_excused";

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

export interface KioskNisnAttendanceResponse {
  result: KioskNisnResultType;
  message: string;
  student_name: string;
  status: AttendanceStatus;
  jam_masuk: string | null;
  menit_terlambat: number | null;
}

export class KioskApiError extends Error {
  readonly statusCode: number;
  readonly isTimeout: boolean;
  readonly errorCode: string | null;

    constructor(
      message: string,
      statusCode: number,
      options ?: { isTimeout?: boolean; errorCode?: string | null }
    ) {
      super(message);
      this.name = "KioskApiError";
      this.statusCode = statusCode;
      this.isTimeout = options?.isTimeout ?? false;
      this.errorCode = options?.errorCode ?? null;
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

async function parseErrorPayload(
  response: Response
): Promise<{ detail: string; errorCode: string | null }> {
  let detail = `Permintaan gagal (HTTP ${response.status}).`;
  let errorCode: string | null = null;
  try {
    const body = (await response.json()) as { detail?: string; status?: string };
    if (typeof body.detail === "string" && body.detail.trim()) {
      detail = body.detail;
    }
    if (typeof body.status === "string" && body.status.trim()) {
      errorCode = body.status;
    }
  } catch {
    // Gunakan pesan default
  }
  return { detail, errorCode };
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
      const { detail, errorCode } = await parseErrorPayload(response);
      throw new KioskApiError(detail, response.status, { errorCode });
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
        { isTimeout: true }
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

export async function postKioskAttendanceNisn(
  nisn: string,
  imageBlob: Blob,
  timeoutMs = 6000
): Promise<KioskNisnAttendanceResponse> {
  const controller = new AbortController();
  const timeoutHandle = window.setTimeout(() => controller.abort(), timeoutMs);

  const formData = new FormData();
  formData.append("nisn", nisn.trim());
  formData.append("image", imageBlob, "kiosk-nisn-proof.jpg");

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1/kiosk/attendance-nisn`, {
      method: "POST",
      headers: {
        "X-Kiosk-API-Key": getKioskApiKey(),
      },
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      const { detail, errorCode } = await parseErrorPayload(response);
      throw new KioskApiError(detail, response.status, { errorCode });
    }

    return (await response.json()) as KioskNisnAttendanceResponse;
  } catch (error) {
    if (error instanceof KioskApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new KioskApiError(
        "Waktu kirim NISN ke server habis. Silakan coba lagi atau menuju Guru Piket.",
        408,
        { isTimeout: true }
      );
    }
    throw new KioskApiError(
      "Tidak dapat terhubung ke server lokal sekolah. Silakan menuju Guru Piket.",
      0
    );
  } finally {
    window.clearTimeout(timeoutHandle);
  }
}
