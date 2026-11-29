import { apiRequest } from "@/lib/apiClient";
import type { AttendanceStatus } from "@/features/piket/api";

export interface PatroliNisnItem {
  attendance_id: string;
  student_id: string;
  nisn: string;
  student_name: string;
  nama_kelas: string;
  tanggal: string;
  jam_masuk: string | null;
  status: AttendanceStatus;
  menit_terlambat: number | null;
  foto_kiosk_url: string | null;
  foto_referensi_url: string | null;
  dicatat_oleh: string | null;
  dicatat_oleh_nama: string | null;
  catatan: string | null;
  created_at: string;
}

export interface PatroliNisnListResponse {
  tanggal: string;
  total: number;
  active_count: number;
  rejected_count: number;
  items: PatroliNisnItem[];
}

export interface PatroliNisnRejectResponse {
  item: PatroliNisnItem;
  notification_eligible: boolean;
  message: string;
}

export function getPatroliNisnList(
  tanggal?: string
): Promise<PatroliNisnListResponse> {
  const params = new URLSearchParams();
  if (tanggal) {
    params.set("tanggal", tanggal);
  }
  const qs = params.toString();
  return apiRequest<PatroliNisnListResponse>(
    `/api/v1/patroli-nisn${qs ? `?${qs}` : ""}`
  );
}

export function rejectPatroliNisn(
  attendanceId: string,
  alasan: string
): Promise<PatroliNisnRejectResponse> {
  return apiRequest<PatroliNisnRejectResponse>(
    `/api/v1/patroli-nisn/${attendanceId}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ alasan: alasan.trim() }),
    }
  );
}
