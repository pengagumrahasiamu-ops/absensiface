const TOKEN_STORAGE_KEY = "sman3_dashboard_jwt";

export class ApiError extends Error {
  readonly statusCode: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    statusCode: number,
    fieldErrors: Record<string, string> = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

interface FastApiValidationDetailItem {
  loc?: ReadonlyArray<string | number>;
  msg?: string;
}

function parseApiErrorDetail(
  rawDetail: unknown,
  fallbackMessage: string
): { message: string; fieldErrors: Record<string, string> } {
  if (typeof rawDetail === "string" && rawDetail.trim()) {
    return { message: rawDetail.trim(), fieldErrors: {} };
  }

  if (Array.isArray(rawDetail)) {
    const fieldErrors: Record<string, string> = {};
    const messages: string[] = [];

    for (const entry of rawDetail as FastApiValidationDetailItem[]) {
      if (!entry || typeof entry !== "object") {
        continue;
      }
      const rawMsg = typeof entry.msg === "string" ? entry.msg.trim() : "";
      if (!rawMsg) {
        continue;
      }
      const cleanedMsg = rawMsg.replace(/^Value error,\s*/i, "").trim();

      let fieldKey = "";
      if (Array.isArray(entry.loc) && entry.loc.length > 0) {
        const filteredLoc = entry.loc.filter((part, idx) => {
          if (
            idx === 0 &&
            (part === "body" ||
              part === "query" ||
              part === "path" ||
              part === "header")
          ) {
            return false;
          }
          return true;
        });
        fieldKey = filteredLoc.map(String).join(".");
      }

      if (fieldKey && !(fieldKey in fieldErrors)) {
        fieldErrors[fieldKey] = cleanedMsg;
      }
      messages.push(fieldKey ? `${fieldKey}: ${cleanedMsg}` : cleanedMsg);
    }

    if (messages.length > 0) {
      return {
        message: messages.join("; "),
        fieldErrors,
      };
    }
  }

  return { message: fallbackMessage, fieldErrors: {} };
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Abaikan bila localStorage dibatasi
  }
}

export function getApiBaseUrl(): string {
  const configured = (
    import.meta.env.VITE_API_BASE_URL as string | undefined
  )?.trim();
  if (!configured) {
    return "";
  }
  return configured.replace(/\/+$/, "");
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);

  if (auth) {
    const token = getStoredToken();
    if (token) {
      mergedHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  if (
    rest.body &&
    !(rest.body instanceof FormData) &&
    !mergedHeaders.has("Content-Type")
  ) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  if (!response.ok) {
    const fallback = `Permintaan gagal (HTTP ${response.status}).`;
    let parsed: { message: string; fieldErrors: Record<string, string> } = {
      message: fallback,
      fieldErrors: {},
    };
    try {
      const payload = (await response.json()) as { detail?: unknown };
      parsed = parseApiErrorDetail(payload.detail, fallback);
    } catch {
      // Pakai detail default
    }
    throw new ApiError(parsed.message, response.status, parsed.fieldErrors);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Mengambil berkas gambar dari endpoint media terproteksi JWT (`/api/v1/media/...`)
 * sebagai Object URL aman untuk ditampilkan di `<img>`.
 */
export async function fetchProtectedMediaBlobUrl(mediaPath: string): Promise<string> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(`${getApiBaseUrl()}${mediaPath}`, { headers });
  if (!response.ok) {
    throw new ApiError(`Gagal memuat media (HTTP ${response.status}).`, response.status);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
