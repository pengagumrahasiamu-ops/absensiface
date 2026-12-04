import { ApiError, apiRequest, getApiBaseUrl, getStoredToken } from "@/lib/apiClient";
import type { AttendanceMethod, AttendanceStatus } from "@/features/piket/api";

export interface ReportClassOption {
  id: string;
  nama_kelas: string;
}

export interface DailyReportSummary {
  total: number;
  tepat_waktu_count: number;
  terlambat_count: number;
  tidak_hadir_count: number;
  sakit_count: number;
  izin_count: number;
  wajah_count: number;
  nisn_count: number;
  manual_count: number;
}

export interface DailyReportItem {
  attendance_id: string;
  tanggal: string;
  student_id: string;
  nisn: string;
  student_name: string;
  class_id: string;
  nama_kelas: string;
  jam_masuk: string | null;
  metode: AttendanceMethod | null;
  status: AttendanceStatus;
  menit_terlambat: number | null;
  dicatat_oleh_nama: string | null;
  catatan: string | null;
}

export interface DailyReportResponse {
  report_title: string;
  disclaimer: string;
  start_date: string;
  end_date: string;
  summary: DailyReportSummary;
  available_classes: ReportClassOption[];
  items: DailyReportItem[];
}

export interface ReportHighlightItem {
  student_id: string;
  nisn: string;
  student_name: string;
  class_id: string;
  nama_kelas: string;
  terlambat_count: number;
  total_menit_terlambat: number;
  tidak_hadir_count: number;
  tepat_waktu_count: number;
  total_issues: number;
}

export interface ReportHighlightsResponse {
  report_title: string;
  disclaimer: string;
  start_date: string;
  end_date: string;
  total: number;
  items: ReportHighlightItem[];
}

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  classId?: string;
  status?: AttendanceStatus | "all";
  metode?: AttendanceMethod | "all";
}

function buildFilterParams(filters: ReportFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.startDate) params.set("start_date", filters.startDate);
  if (filters.endDate) params.set("end_date", filters.endDate);
  if (filters.classId && filters.classId !== "all") {
    params.set("class_id", filters.classId);
  }
  if (filters.status && filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters.metode && filters.metode !== "all") {
    params.set("metode", filters.metode);
  }
  return params;
}

export function getDailyGateReport(
  filters: ReportFilters
): Promise<DailyReportResponse> {
  const qs = buildFilterParams(filters).toString();
  return apiRequest<DailyReportResponse>(
    `/api/v1/reports/daily${qs ? `?${qs}` : ""}`
  );
}

export function getReportHighlights(
  filters: Pick<ReportFilters, "startDate" | "endDate" | "classId">
): Promise<ReportHighlightsResponse> {
  const qs = buildFilterParams(filters).toString();
  return apiRequest<ReportHighlightsResponse>(
    `/api/v1/reports/highlights${qs ? `?${qs}` : ""}`
  );
}

export async function downloadGateReportExport(
  format: "csv" | "pdf" | "xlsx",
  filters: ReportFilters
): Promise<void> {
  const params = buildFilterParams(filters);
  params.set("format", format);

  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(
    `${getApiBaseUrl()}/api/v1/reports/export?${params.toString()}`,
    { headers }
  );
  if (!response.ok) {
    let detail = `Gagal mengunduh laporan (HTTP ${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Gunakan default
    }
    throw new ApiError(detail, response.status);
  }

  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename =
    match?.[1] ||
    `rekap-akses-gerbang-${filters.startDate || "hari-ini"}.${format}`;

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
