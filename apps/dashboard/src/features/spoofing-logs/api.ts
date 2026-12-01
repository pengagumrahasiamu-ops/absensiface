import { apiRequest } from "@/lib/apiClient";

export interface SpoofingLogItem {
  id: string;
  kiosk_id: string;
  foto_bukti_url: string | null;
  spoofing_score: number;
  reviewed: boolean;
  ditindak_oleh: string | null;
  ditindak_oleh_nama: string | null;
  catatan: string | null;
  created_at: string;
}

export interface SpoofingLogListResponse {
  total: number;
  reviewed_count: number;
  unreviewed_count: number;
  available_kiosk_ids: string[];
  items: SpoofingLogItem[];
}

export interface SpoofingLogFilters {
  tanggal?: string;
  kioskId?: string;
  reviewed?: "all" | "reviewed" | "unreviewed";
}

export function getSpoofingLogs(
  filters: SpoofingLogFilters = {}
): Promise<SpoofingLogListResponse> {
  const params = new URLSearchParams();
  if (filters.tanggal) {
    params.set("tanggal", filters.tanggal);
  }
  if (filters.kioskId && filters.kioskId !== "all") {
    params.set("kiosk_id", filters.kioskId);
  }
  if (filters.reviewed === "reviewed") {
    params.set("reviewed", "true");
  } else if (filters.reviewed === "unreviewed") {
    params.set("reviewed", "false");
  }
  const qs = params.toString();
  return apiRequest<SpoofingLogListResponse>(
    `/api/v1/spoofing-logs${qs ? `?${qs}` : ""}`
  );
}

export function reviewSpoofingLog(
  logId: string,
  catatan: string
): Promise<SpoofingLogItem> {
  return apiRequest<SpoofingLogItem>(`/api/v1/spoofing-logs/${logId}/review`, {
    method: "PATCH",
    body: JSON.stringify({ catatan: catatan.trim() }),
  });
}
