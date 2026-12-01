import { apiRequest } from "@/lib/apiClient";

export type NotificationStatus = "menunggu" | "terkirim" | "gagal";
export type NotificationType = "terlambat" | "tidak_hadir";

export interface NotificationClassOption {
  id: string;
  nama_kelas: string;
}

export interface NotificationItem {
  id: string;
  attendance_id: string | null;
  student_id: string;
  nisn: string;
  student_name: string;
  class_id: string;
  nama_kelas: string;
  guardian_id: string;
  guardian_name: string;
  guardian_relation: "ayah" | "ibu" | "wali";
  tipe: NotificationType;
  no_tujuan: string;
  isi_pesan: string;
  status: NotificationStatus;
  percobaan_ke: number;
  error_message: string | null;
  dikirim_pada: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  total: number;
  menunggu_count: number;
  terkirim_count: number;
  gagal_count: number;
  available_classes: NotificationClassOption[];
  items: NotificationItem[];
}

export interface NotificationResendResponse {
  item: NotificationItem;
  queued: boolean;
  message: string;
}

export interface NotificationFilters {
  tanggal?: string;
  status?: NotificationStatus | "all";
  tipe?: NotificationType | "all";
  classId?: string;
}

export function getNotifications(
  filters: NotificationFilters = {}
): Promise<NotificationListResponse> {
  const params = new URLSearchParams();
  if (filters.tanggal) {
    params.set("tanggal", filters.tanggal);
  }
  if (filters.status && filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters.tipe && filters.tipe !== "all") {
    params.set("tipe", filters.tipe);
  }
  if (filters.classId && filters.classId !== "all") {
    params.set("class_id", filters.classId);
  }
  const qs = params.toString();
  return apiRequest<NotificationListResponse>(
    `/api/v1/notifications${qs ? `?${qs}` : ""}`
  );
}

export function resendNotification(
  notificationId: string
): Promise<NotificationResendResponse> {
  return apiRequest<NotificationResendResponse>(
    `/api/v1/notifications/${notificationId}/resend`,
    { method: "POST" }
  );
}
