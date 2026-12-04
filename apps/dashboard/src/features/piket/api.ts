import { apiRequest } from "@/lib/apiClient";

export type AttendanceStatus =
  | "tepat_waktu"
  | "terlambat"
  | "tidak_hadir"
  | "sakit"
  | "izin";
export type ExcusedAttendanceStatus = "sakit" | "izin";
export type AttendanceMethod = "wajah" | "nisn" | "manual";

export interface PiketStudentSearchItem {
  student_id: string;
  nisn: string;
  nama: string;
  class_id: string;
  nama_kelas: string;
  tingkat: string;
  attendance_id: string | null;
  tanggal: string;
  status: AttendanceStatus | null;
  metode: AttendanceMethod | null;
  jam_masuk: string | null;
  menit_terlambat: number | null;
  catatan: string | null;
  dicatat_oleh_nama: string | null;
}

export interface PiketStudentSearchResponse {
  tanggal: string;
  query: string;
  total: number;
  items: PiketStudentSearchItem[];
}

export interface ManualAttendanceItem {
  attendance_id: string;
  student_id: string;
  nisn: string;
  student_name: string;
  nama_kelas: string;
  tanggal: string;
  jam_masuk: string | null;
  metode: AttendanceMethod | null;
  status: AttendanceStatus;
  menit_terlambat: number | null;
  foto_bukti_url: string | null;
  dicatat_oleh: string | null;
  dicatat_oleh_nama: string | null;
  catatan: string | null;
  created_at: string;
}

export interface ManualHistoryResponse {
  tanggal: string;
  total: number;
  items: ManualAttendanceItem[];
}

export function searchPiketStudents(
  query: string,
  tanggal?: string
): Promise<PiketStudentSearchResponse> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }
  if (tanggal) {
    params.set("tanggal", tanggal);
  }
  const qs = params.toString();
  return apiRequest<PiketStudentSearchResponse>(
    `/api/v1/piket/students/search${qs ? `?${qs}` : ""}`
  );
}

export function recordManualAttendance(
  studentId: string,
  catatan: string
): Promise<ManualAttendanceItem> {
  return apiRequest<ManualAttendanceItem>("/api/v1/piket/manual-attendance", {
    method: "POST",
    body: JSON.stringify({
      student_id: studentId,
      catatan: catatan.trim(),
    }),
  });
}

export function recordExcusedAttendance(
  studentId: string,
  status: ExcusedAttendanceStatus,
  catatan: string
): Promise<ManualAttendanceItem> {
  return apiRequest<ManualAttendanceItem>("/api/v1/piket/excused-attendance", {
    method: "POST",
    body: JSON.stringify({
      student_id: studentId,
      status,
      catatan: catatan.trim(),
    }),
  });
}

export function getManualHistory(
  tanggal?: string
): Promise<ManualHistoryResponse> {
  const params = new URLSearchParams();
  if (tanggal) {
    params.set("tanggal", tanggal);
  }
  const qs = params.toString();
  return apiRequest<ManualHistoryResponse>(
    `/api/v1/piket/manual-history${qs ? `?${qs}` : ""}`
  );
}
