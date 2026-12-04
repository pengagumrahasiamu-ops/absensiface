import {
  AlertCircle,
  CheckCircle2,
  FolderArchive,
  ScanFace,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import ProtectedImage from "@/components/ProtectedImage";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { listStudents, type StudentItem } from "@/features/master-data/api";
import { ApiError } from "@/lib/apiClient";
import {
  deleteFaceSample,
  enrollBulkFaces,
  enrollSingleStudentFaces,
  getStudentFaceSamples,
  type BulkFaceEnrollmentResponse,
  type FaceSampleItem,
  type SingleFaceEnrollmentResponse,
} from "./api";

interface BulkPreviewRow {
  file: File;
  nisn: string;
  isZip: boolean;
}

function guessNisnFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "").trim();
  const match = stem.match(/^([0-9]{4,20})(?:[^0-9].*)?$/);
  return match ? match[1] : "";
}

export default function FaceEnrollmentPage() {
  const [activeTab, setActiveTab] = useState<string>("single");
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");

  // Single enrollment state
  const [samples, setSamples] = useState<FaceSampleItem[]>([]);
  const [loadingSamples, setLoadingSamples] = useState<boolean>(false);
  const [singleConsent, setSingleConsent] = useState<boolean>(false);
  const [singleReplace, setSingleReplace] = useState<boolean>(false);
  const [singleFiles, setSingleFiles] = useState<File[]>([]);
  const [singleSubmitting, setSingleSubmitting] = useState<boolean>(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleResult, setSingleResult] =
    useState<SingleFaceEnrollmentResponse | null>(null);

  // Bulk upload state
  const [bulkConsent, setBulkConsent] = useState<boolean>(false);
  const [bulkReplace, setBulkReplace] = useState<boolean>(false);
  const [bulkRows, setBulkRows] = useState<BulkPreviewRow[]>([]);
  const [bulkSubmitting, setBulkSubmitting] = useState<boolean>(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] =
    useState<BulkFaceEnrollmentResponse | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadActiveStudents = useCallback(async () => {
    try {
      const list = await listStudents({ statusAktif: true });
      setStudents(list);
      if (list.length > 0 && !selectedStudentId) {
        setSelectedStudentId(list[0].id);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat daftar siswa aktif."
      );
    }
  }, [selectedStudentId]);

  useEffect(() => {
    void loadActiveStudents();
  }, [loadActiveStudents]);

  const loadSamples = useCallback(async (studentId: string) => {
    if (!studentId) {
      setSamples([]);
      return;
    }
    setLoadingSamples(true);
    try {
      const data = await getStudentFaceSamples(studentId);
      setSamples(data);
    } catch {
      setSamples([]);
    } finally {
      setLoadingSamples(false);
    }
  }, []);

  useEffect(() => {
    if (selectedStudentId) {
      void loadSamples(selectedStudentId);
    }
  }, [selectedStudentId, loadSamples]);

  const studentByNisn = useMemo(() => {
    const map = new Map<string, StudentItem>();
    for (const s of students) {
      map.set(s.nisn, s);
    }
    return map;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.includes(q) ||
        s.nama_kelas.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  const handleSingleSubmit = async () => {
    if (!selectedStudentId || singleFiles.length === 0 || !singleConsent) {
      return;
    }
    setSingleSubmitting(true);
    setSingleError(null);
    setSingleResult(null);
    try {
      const res = await enrollSingleStudentFaces({
        studentId: selectedStudentId,
        consentConfirmed: singleConsent,
        replaceExisting: singleReplace,
        files: singleFiles,
      });
      setSingleResult(res);
      setSingleFiles([]);
      await Promise.all([loadSamples(selectedStudentId), loadActiveStudents()]);
    } catch (error) {
      setSingleError(
        error instanceof ApiError
          ? error.message
          : "Gagal mendaftarkan wajah siswa."
      );
    } finally {
      setSingleSubmitting(false);
    }
  };

  const handleDeleteSample = async (sampleId: string) => {
    if (!window.confirm("Hapus sampel wajah ini secara permanen?")) return;
    setErrorMessage(null);
    try {
      await deleteFaceSample(sampleId);
      if (selectedStudentId) {
        await Promise.all([loadSamples(selectedStudentId), loadActiveStudents()]);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal menghapus sampel wajah."
      );
    }
  };

  const handleSelectBulkFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const rows: BulkPreviewRow[] = Array.from(fileList).map((file) => {
      const isZip = file.name.toLowerCase().endsWith(".zip");
      return {
        file,
        nisn: isZip ? "" : guessNisnFromFilename(file.name),
        isZip,
      };
    });
    setBulkRows(rows);
    setBulkError(null);
    setBulkResult(null);
  };

  const handleBulkSubmit = async () => {
    if (bulkRows.length === 0 || !bulkConsent) return;
    setBulkSubmitting(true);
    setBulkError(null);
    setBulkResult(null);
    try {
      const mapping: Record<string, string> = {};
      for (const row of bulkRows) {
        if (!row.isZip && row.nisn.trim()) {
          mapping[row.file.name] = row.nisn.trim();
        }
      }
      const res = await enrollBulkFaces({
        consentConfirmed: bulkConsent,
        replaceExisting: bulkReplace,
        files: bulkRows.map((r) => r.file),
        nisnMapping: mapping,
      });
      setBulkResult(res);
      await loadActiveStudents();
    } catch (error) {
      setBulkError(
        error instanceof ApiError
          ? error.message
          : "Gagal memproses Bulk Upload foto wajah."
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          Pendaftaran Wajah &amp; Bulk Upload
        </h2>
        <p className="text-sm text-muted-foreground">
          Ekstraksi vektor wajah 512-dimensi InsightFace ONNX langsung ke{" "}
          <code>pgvector</code> (tanpa <em>retraining</em> model).
        </p>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="single">
            <ScanFace className="h-4 w-4" />
            Pendaftaran Wajah Satuan
          </TabsTrigger>
          <TabsTrigger value="bulk">
            <FolderArchive className="h-4 w-4" />
            Bulk Upload Foto Sesi Potret
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: PENDAFTARAN SATUAN */}
        <TabsContent value="single" className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Unggah Sampel Wajah Siswa</CardTitle>
                <CardDescription>
                  Pilih siswa aktif lalu unggah 1–5 foto wajah menghadap depan
                  dengan pencahayaan jelas.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="search-stu">Cari &amp; Pilih Siswa Aktif</Label>
                  <Input
                    id="search-stu"
                    placeholder="Filter nama / NISN / kelas..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                  <select
                    value={selectedStudentId}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setSingleError(null);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    {filteredStudents.length === 0 ? (
                      <option value="">Tidak ada siswa aktif</option>
                    ) : (
                      filteredStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nama} — NISN {s.nisn} ({s.nama_kelas}) [
                          {s.active_face_count} sampel]
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="single-files">
                    Pilih Foto Wajah (.jpg / .png / .webp)
                  </Label>
                  <Input
                    id="single-files"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => {
                      setSingleFiles(
                        e.target.files ? Array.from(e.target.files) : []
                      );
                      setSingleError(null);
                    }}
                  />
                  {singleFiles.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {singleFiles.length} foto dipilih:{" "}
                      {singleFiles.map((f) => f.name).join(", ")}
                    </p>
                  )}
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={singleReplace}
                    onChange={(e) => setSingleReplace(e.target.checked)}
                    className="h-4 w-4 rounded border-input"
                  />
                  <span>Nonaktifkan sampel wajah lama siswa ini</span>
                </label>

                {/* Konfirmasi Wajib Persetujuan Tertulis Wali (UU PDP) */}
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <label className="flex items-start gap-2.5 text-xs leading-relaxed text-emerald-950">
                    <input
                      type="checkbox"
                      checked={singleConsent}
                      onChange={(e) => setSingleConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-emerald-600"
                    />
                    <span>
                      <strong className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Konfirmasi Persetujuan Wali (UU PDP No. 27/2022):
                      </strong>{" "}
                      Saya memastikan persetujuan tertulis (<em>consent</em>)
                      wali murid untuk pemrosesan data biometrik wajah siswa ini
                      sudah diterima pihak sekolah.
                    </span>
                  </label>
                </div>

                {singleError && (
                  <Alert variant="destructive">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{singleError}</span>
                  </Alert>
                )}

                <Button
                  className="w-full"
                  disabled={
                    singleSubmitting ||
                    !selectedStudentId ||
                    singleFiles.length === 0 ||
                    !singleConsent
                  }
                  onClick={() => void handleSingleSubmit()}
                >
                  <Upload className="h-4 w-4" />
                  {singleSubmitting
                    ? "Mengekstrak Embedding..."
                    : "Ekstrak & Simpan Sampel Wajah"}
                </Button>

                {singleResult && (
                  <Alert
                    variant={
                      singleResult.saved_count > 0 ? "success" : "destructive"
                    }
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold">
                        Selesai untuk {singleResult.student_name}:{" "}
                        {singleResult.saved_count} berhasil,{" "}
                        {singleResult.failed_count} gagal.
                      </p>
                      {singleResult.errors.map((err, idx) => (
                        <p key={idx} className="text-red-700">
                          • {err.filename}: {err.reason}
                        </p>
                      ))}
                    </div>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Galeri Sampel Terdaftar */}
            <Card>
              <CardHeader>
                <CardTitle>
                  Sampel Wajah Terdaftar
                  {selectedStudent ? ` — ${selectedStudent.nama}` : ""}
                </CardTitle>
                <CardDescription>
                  Foto referensi disimpan terproteksi di{" "}
                  <code>storage/face_references/</code> dan diakses lewat JWT.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingSamples ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Memuat sampel wajah...
                  </p>
                ) : samples.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Belum ada sampel wajah terdaftar untuk siswa ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    {samples.map((sample) => (
                      <div
                        key={sample.id}
                        className="space-y-2 rounded-lg border p-2.5"
                      >
                        <ProtectedImage
                          src={sample.foto_referensi_url}
                          alt="Foto referensi wajah"
                          className="aspect-square w-full"
                        />
                        <div className="flex items-center justify-between text-xs">
                          <Badge
                            variant={sample.is_active ? "success" : "secondary"}
                          >
                            {sample.is_active ? "Aktif" : "Non-Aktif"} •{" "}
                            {sample.kualitas.toFixed(1)}
                          </Badge>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => void handleDeleteSample(sample.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: BULK UPLOAD SESI POTRET */}
        <TabsContent value="bulk" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Bulk Upload Foto Sesi Potret Siswa Sekolah</CardTitle>
              <CardDescription>
                Pilih banyak berkas foto (mis. <code>0081234567.jpg</code>) atau
                unggah 1 berkas arsip <code>.zip</code>. Anda dapat meninjau &amp;
                menyesuaikan pemetaan NISN sebelum ekstraksi berjalan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="bulk-files">
                  Pilih Banyak Foto atau Arsip ZIP
                </Label>
                <Input
                  id="bulk-files"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.zip,application/zip"
                  multiple
                  onChange={(e) => handleSelectBulkFiles(e.target.files)}
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={bulkReplace}
                  onChange={(e) => setBulkReplace(e.target.checked)}
                  className="h-4 w-4 rounded border-input"
                />
                <span>Ganti sampel wajah lama untuk siswa yang diunggah</span>
              </label>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-emerald-950">
                  <input
                    type="checkbox"
                    checked={bulkConsent}
                    onChange={(e) => setBulkConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-emerald-600"
                  />
                  <span>
                    <strong>Konfirmasi Persetujuan Wali (UU PDP):</strong>{" "}
                    Seluruh foto siswa dalam unggahan massal ini telah memiliki
                    persetujuan tertulis wali murid di administrasi sekolah.
                  </span>
                </label>
              </div>

              {/* Pratinjau Pemetaan NISN sebelum Upload */}
              {bulkRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">
                    Pratinjau Berkas &amp; Pemetaan NISN ({bulkRows.length}{" "}
                    berkas)
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nama Berkas</TableHead>
                        <TableHead>Pemetaan NISN</TableHead>
                        <TableHead>Status Kecocokan Siswa Aktif</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bulkRows.map((row, idx) => {
                        const matched = row.nisn
                          ? studentByNisn.get(row.nisn.trim())
                          : undefined;
                        return (
                          <TableRow key={`${row.file.name}-${idx}`}>
                            <TableCell className="font-mono text-xs">
                              {row.file.name}
                            </TableCell>
                            <TableCell>
                              {row.isZip ? (
                                <Badge variant="secondary">
                                  Arsip ZIP (otomatis dari nama file di dalam ZIP)
                                </Badge>
                              ) : (
                                <Input
                                  value={row.nisn}
                                  placeholder="Masukkan NISN..."
                                  className="h-8 w-44 font-mono text-xs"
                                  onChange={(e) => {
                                    const next = [...bulkRows];
                                    next[idx] = { ...row, nisn: e.target.value };
                                    setBulkRows(next);
                                  }}
                                />
                              )}
                            </TableCell>
                            <TableCell>
                              {row.isZip ? (
                                <span className="text-xs text-muted-foreground">
                                  Akan dipetakan di server saat ekstraksi ZIP
                                </span>
                              ) : matched ? (
                                <Badge variant="success">
                                  {matched.nama} ({matched.nama_kelas})
                                </Badge>
                              ) : (
                                <Badge variant="destructive">
                                  NISN belum cocok dengan siswa aktif
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {bulkError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bulkError}</span>
                </Alert>
              )}

              <Button
                disabled={bulkSubmitting || bulkRows.length === 0 || !bulkConsent}
                onClick={() => void handleBulkSubmit()}
              >
                <Upload className="h-4 w-4" />
                {bulkSubmitting
                  ? "Memproses Ekstraksi Massal..."
                  : "Mulai Bulk Upload & Ekstraksi"}
              </Button>
            </CardContent>
          </Card>

          {/* Laporan Hasil Rinci Bulk Upload */}
          {bulkResult && (
            <Card>
              <CardHeader>
                <CardTitle>Hasil Proses Bulk Upload</CardTitle>
                <CardDescription>
                  Total diproses: {bulkResult.total_processed} • Berhasil:{" "}
                  <strong className="text-emerald-700">
                    {bulkResult.succeeded_count}
                  </strong>{" "}
                  • Gagal:{" "}
                  <strong className="text-red-700">
                    {bulkResult.failed_count}
                  </strong>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Berkas</TableHead>
                      <TableHead>NISN</TableHead>
                      <TableHead>Siswa</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Kualitas / Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bulkResult.results.map((r, idx) => (
                      <TableRow key={`${r.filename}-${idx}`}>
                        <TableCell className="font-mono text-xs">
                          {r.filename}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {r.nisn || "—"}
                        </TableCell>
                        <TableCell>{r.student_name || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              r.status === "success" ? "success" : "destructive"
                            }
                          >
                            {r.status === "success" ? "Berhasil" : "Gagal"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {r.status === "success"
                            ? `Skor kualitas: ${r.quality_score?.toFixed(2) ?? "-"}`
                            : r.reason}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
