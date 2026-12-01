import { apiRequest } from "@/lib/apiClient";

export interface FaceSampleItem {
  id: string;
  student_id: string;
  foto_referensi_url: string | null;
  kualitas: number;
  is_active: boolean;
  created_at: string;
}

export interface SingleFaceEnrollmentError {
  filename: string;
  reason: string;
}

export interface SingleFaceEnrollmentResponse {
  student_id: string;
  student_name: string;
  nisn: string;
  saved_count: number;
  failed_count: number;
  samples: FaceSampleItem[];
  errors: SingleFaceEnrollmentError[];
}

export interface BulkFaceEnrollmentItemResult {
  filename: string;
  nisn: string | null;
  student_id: string | null;
  student_name: string | null;
  status: "success" | "failed";
  sample_id: string | null;
  quality_score: number | null;
  reason: string | null;
}

export interface BulkFaceEnrollmentResponse {
  total_processed: number;
  succeeded_count: number;
  failed_count: number;
  results: BulkFaceEnrollmentItemResult[];
}

export function getStudentFaceSamples(
  studentId: string
): Promise<FaceSampleItem[]> {
  return apiRequest<FaceSampleItem[]>(
    `/api/v1/face-enrollment/students/${studentId}/samples`
  );
}

export function deleteFaceSample(sampleId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/face-enrollment/samples/${sampleId}`, {
    method: "DELETE",
  });
}

export function enrollSingleStudentFaces(params: {
  studentId: string;
  consentConfirmed: boolean;
  replaceExisting: boolean;
  files: File[];
}): Promise<SingleFaceEnrollmentResponse> {
  const formData = new FormData();
  formData.append("student_id", params.studentId);
  formData.append("consent_confirmed", String(params.consentConfirmed));
  formData.append("replace_existing", String(params.replaceExisting));
  for (const file of params.files) {
    formData.append("images", file, file.name);
  }
  return apiRequest<SingleFaceEnrollmentResponse>(
    "/api/v1/face-enrollment/single",
    {
      method: "POST",
      body: formData,
    }
  );
}

export function enrollBulkFaces(params: {
  consentConfirmed: boolean;
  replaceExisting: boolean;
  files: File[];
  nisnMapping?: Record<string, string>;
}): Promise<BulkFaceEnrollmentResponse> {
  const formData = new FormData();
  formData.append("consent_confirmed", String(params.consentConfirmed));
  formData.append("replace_existing", String(params.replaceExisting));
  if (params.nisnMapping && Object.keys(params.nisnMapping).length > 0) {
    formData.append("nisn_mapping", JSON.stringify(params.nisnMapping));
  }
  for (const file of params.files) {
    formData.append("files", file, file.name);
  }
  return apiRequest<BulkFaceEnrollmentResponse>(
    "/api/v1/face-enrollment/bulk",
    {
      method: "POST",
      body: formData,
    }
  );
}
