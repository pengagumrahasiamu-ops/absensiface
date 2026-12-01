import { apiRequest } from "@/lib/apiClient";
import type { UserRole } from "@/features/auth/types";

export interface ClassItem {
  id: string;
  nama_kelas: string;
  tingkat: string;
  wali_kelas_id: string | null;
  wali_kelas_nama: string | null;
  student_count: number;
}

export interface StudentItem {
  id: string;
  nisn: string;
  nama: string;
  class_id: string;
  nama_kelas: string;
  tingkat: string;
  jenis_kelamin: "L" | "P";
  status_aktif: boolean;
  active_face_count: number;
  guardian_count: number;
  created_at: string;
}

export interface GuardianItem {
  id: string;
  student_id: string;
  student_name: string;
  student_nisn: string;
  nama: string;
  hubungan: "ayah" | "ibu" | "wali";
  no_whatsapp: string;
  is_primary: boolean;
  created_at: string;
}

export interface TeacherItem {
  id: string;
  nama: string;
  email: string;
  no_hp: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

// Classes
export const listClasses = () =>
  apiRequest<ClassItem[]>("/api/v1/master-data/classes");

export const createClass = (payload: {
  nama_kelas: string;
  tingkat: string;
  wali_kelas_id: string | null;
}) =>
  apiRequest<ClassItem>("/api/v1/master-data/classes", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateClass = (
  classId: string,
  payload: {
    nama_kelas?: string;
    tingkat?: string;
    wali_kelas_id?: string | null;
  }
) =>
  apiRequest<ClassItem>(`/api/v1/master-data/classes/${classId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteClass = (classId: string) =>
  apiRequest<void>(`/api/v1/master-data/classes/${classId}`, {
    method: "DELETE",
  });

// Students
export const listStudents = (filters?: {
  q?: string;
  classId?: string;
  statusAktif?: boolean;
}) => {
  const params = new URLSearchParams();
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.classId && filters.classId !== "all") {
    params.set("class_id", filters.classId);
  }
  if (typeof filters?.statusAktif === "boolean") {
    params.set("status_aktif", String(filters.statusAktif));
  }
  const qs = params.toString();
  return apiRequest<StudentItem[]>(
    `/api/v1/master-data/students${qs ? `?${qs}` : ""}`
  );
};

export const createStudent = (payload: {
  nisn: string;
  nama: string;
  class_id: string;
  jenis_kelamin: "L" | "P";
  status_aktif: boolean;
}) =>
  apiRequest<StudentItem>("/api/v1/master-data/students", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateStudent = (
  studentId: string,
  payload: {
    nisn?: string;
    nama?: string;
    class_id?: string;
    jenis_kelamin?: "L" | "P";
    status_aktif?: boolean;
  }
) =>
  apiRequest<StudentItem>(`/api/v1/master-data/students/${studentId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteStudent = (studentId: string) =>
  apiRequest<void>(`/api/v1/master-data/students/${studentId}`, {
    method: "DELETE",
  });

// Guardians
export const listGuardians = (q?: string) => {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return apiRequest<GuardianItem[]>(
    `/api/v1/master-data/guardians${qs ? `?${qs}` : ""}`
  );
};

export const createGuardian = (payload: {
  student_id: string;
  nama: string;
  hubungan: "ayah" | "ibu" | "wali";
  no_whatsapp: string;
  is_primary: boolean;
}) =>
  apiRequest<GuardianItem>("/api/v1/master-data/guardians", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateGuardian = (
  guardianId: string,
  payload: {
    nama?: string;
    hubungan?: "ayah" | "ibu" | "wali";
    no_whatsapp?: string;
    is_primary?: boolean;
  }
) =>
  apiRequest<GuardianItem>(`/api/v1/master-data/guardians/${guardianId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteGuardian = (guardianId: string) =>
  apiRequest<void>(`/api/v1/master-data/guardians/${guardianId}`, {
    method: "DELETE",
  });

// Teachers
export const listTeachers = () =>
  apiRequest<TeacherItem[]>("/api/v1/master-data/teachers");

export const createTeacher = (payload: {
  nama: string;
  email: string;
  password: string;
  no_hp: string | null;
  role: UserRole;
  is_active: boolean;
}) =>
  apiRequest<TeacherItem>("/api/v1/master-data/teachers", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateTeacher = (
  teacherId: string,
  payload: {
    nama?: string;
    email?: string;
    password?: string;
    no_hp?: string | null;
    role?: UserRole;
    is_active?: boolean;
  }
) =>
  apiRequest<TeacherItem>(`/api/v1/master-data/teachers/${teacherId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteTeacher = (teacherId: string) =>
  apiRequest<void>(`/api/v1/master-data/teachers/${teacherId}`, {
    method: "DELETE",
  });
