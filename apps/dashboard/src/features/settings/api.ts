import { apiRequest } from "@/lib/apiClient";

export interface WhatsAppTemplateIds {
  terlambat: string;
  tidak_hadir: string;
}

export interface RetentionStats {
  attendance_photos_count: number;
  spoofing_photos_count: number;
  active_biometrics_count: number;
  auto_purge_schedule: string;
}

export interface SchoolSettings {
  jam_batas_terlambat: string;
  grace_period_menit: number;
  jam_buka_gerbang: string;
  jam_tutup_gerbang: string;
  hari_aktif_sekolah: string[];
  mode_libur: boolean;
  spoofing_threshold: number;
  batas_kirim_tidak_hadir: string;
  whatsapp_phone_number_id: string;
  whatsapp_template_ids: WhatsAppTemplateIds;
  whatsapp_token_configured: boolean;
  updated_by_nama: string | null;
  updated_at: string | null;
  retention_stats: RetentionStats;
}

export interface SchoolSettingsUpdatePayload {
  jam_batas_terlambat: string;
  grace_period_menit: number;
  jam_buka_gerbang: string;
  jam_tutup_gerbang: string;
  hari_aktif_sekolah: string[];
  mode_libur: boolean;
  spoofing_threshold: number;
  batas_kirim_tidak_hadir: string;
  whatsapp_phone_number_id: string;
  whatsapp_template_ids: WhatsAppTemplateIds;
}

export interface RunPhotoPurgeResponse {
  cutoff_date: string;
  retention_days: number;
  attendance_records_cleared: number;
  attendance_files_deleted: number;
  spoofing_records_cleared: number;
  spoofing_files_deleted: number;
  message: string;
}

export function getSchoolSettings(): Promise<SchoolSettings> {
  return apiRequest<SchoolSettings>("/api/v1/settings");
}

export function updateSchoolSettings(
  payload: SchoolSettingsUpdatePayload
): Promise<SchoolSettings> {
  return apiRequest<SchoolSettings>("/api/v1/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function runPhotoPurge(
  retentionDays: number,
  confirmPhrase: string
): Promise<RunPhotoPurgeResponse> {
  return apiRequest<RunPhotoPurgeResponse>("/api/v1/settings/run-photo-purge", {
    method: "POST",
    body: JSON.stringify({
      retention_days: retentionDays,
      confirm_phrase: confirmPhrase,
    }),
  });
}
