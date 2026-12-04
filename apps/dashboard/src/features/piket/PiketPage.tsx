import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileHeart,
  RefreshCw,
  Search,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/apiClient";
import {
  getManualHistory,
  recordExcusedAttendance,
  recordManualAttendance,
  searchPiketStudents,
  type AttendanceMethod,
  type AttendanceStatus,
  type ExcusedAttendanceStatus,
  type ManualAttendanceItem,
  type PiketStudentSearchItem,
} from "./api";

const REASON_PRESETS: ReadonlyArray<string> = [
  "Kamera kiosk sedang bermasalah",
  "Siswa lupa NISN dan wajah belum dikenali",
  "Verifikasi langsung oleh Guru Piket di gerbang",
  "Koreksi kehadiran: siswa hadir langsung di gerbang",
];

const EXCUSED_REASON_PRESETS: ReadonlyArray<string> = [
  "Kabar wali murid via telepon — demam / sakit",
  "Kabar wali kelas — siswa sakit di rumah",
  "Izin keperluan keluarga (dikonfirmasi wali murid)",
  "Surat izin diterima Tata Usaha sekolah",
];

function getTodayWitaIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Makassar",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function renderStatusBadge(status: AttendanceStatus | null, menitTerlambat: number | null) {
  if (status === "tepat_waktu") {
    return <Badge variant="success">Tepat Waktu</Badge>;
  }
  if (status === "terlambat") {
    return (
      <Badge variant="destructive">
        Terlambat{menitTerlambat ? ` (${menitTerlambat} mnt)` : ""}
      </Badge>
    );
  }
  if (status === "tidak_hadir") {
    return <Badge variant="warning">Tidak Hadir</Badge>;
  }
  if (status === "sakit") {
    return (
      <Badge
        variant="outline"
        className="border-violet-200 bg-violet-50 text-violet-800"
      >
        Sakit
      </Badge>
    );
  }
  if (status === "izin") {
    return (
      <Badge
        variant="outline"
        className="border-sky-200 bg-sky-50 text-sky-800"
      >
        Izin
      </Badge>
    );
  }
  return <Badge variant="outline">Belum Hadir</Badge>;
}

function renderMethodLabel(metode: AttendanceMethod | null): string {
  if (metode === "wajah") return "Scan Wajah";
  if (metode === "nisn") return "Input NISN";
  if (metode === "manual") return "Manual Piket";
  return "—";
}

export default function PiketPage() {
  const [activeTab, setActiveTab] = useState<string>("search");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [students, setStudents] = useState<PiketStudentSearchItem[]>([]);
  const [searchDate, setSearchDate] = useState<string>(() => getTodayWitaIso());
  const [loadingSearch, setLoadingSearch] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [historyDate, setHistoryDate] = useState<string>(() => getTodayWitaIso());
  const [historyItems, setHistoryItems] = useState<ManualAttendanceItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [selectedStudent, setSelectedStudent] =
    useState<PiketStudentSearchItem | null>(null);
  const [manualReason, setManualReason] = useState<string>("");
  const [submittingManual, setSubmittingManual] = useState<boolean>(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const [excusedStudent, setExcusedStudent] =
    useState<PiketStudentSearchItem | null>(null);
  const [excusedStatus, setExcusedStatus] =
    useState<ExcusedAttendanceStatus>("sakit");
  const [excusedReason, setExcusedReason] = useState<string>("");
  const [submittingExcused, setSubmittingExcused] = useState<boolean>(false);
  const [excusedDialogError, setExcusedDialogError] = useState<string | null>(
    null
  );

  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const loadStudents = useCallback(async (query: string) => {
    setLoadingSearch(true);
    setSearchError(null);
    try {
      const response = await searchPiketStudents(query);
      setStudents(response.items);
      setSearchDate(response.tanggal);
    } catch (error) {
      setSearchError(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat daftar siswa."
      );
    } finally {
      setLoadingSearch(false);
    }
  }, []);

  const loadHistory = useCallback(async (tanggal: string) => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await getManualHistory(tanggal);
      setHistoryItems(response.items);
    } catch (error) {
      setHistoryError(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat riwayat absensi manual."
      );
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStudents(searchQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, loadStudents]);

  useEffect(() => {
    void loadHistory(historyDate);
  }, [historyDate, loadHistory]);

  const openManualDialog = (student: PiketStudentSearchItem) => {
    setSelectedStudent(student);
    setManualReason("");
    setDialogError(null);
  };

  const openExcusedDialog = (student: PiketStudentSearchItem) => {
    setExcusedStudent(student);
    setExcusedStatus(student.status === "izin" ? "izin" : "sakit");
    setExcusedReason("");
    setExcusedDialogError(null);
  };

  const handleConfirmExcused = async () => {
    if (!excusedStudent) {
      return;
    }
    const cleaned = excusedReason.trim();
    if (cleaned.length < 3) {
      setExcusedDialogError("Tuliskan catatan alasan sakit/izin minimal 3 karakter.");
      return;
    }

    setSubmittingExcused(true);
    setExcusedDialogError(null);
    try {
      const saved = await recordExcusedAttendance(
        excusedStudent.student_id,
        excusedStatus,
        cleaned
      );
      setExcusedStudent(null);
      setExcusedReason("");
      const statusLabel = saved.status === "sakit" ? "Sakit" : "Izin";
      setFeedbackSuccess(
        `Status ${statusLabel} untuk ${saved.student_name} (${saved.nama_kelas}) berhasil dicatat (senyap tanpa notifikasi WhatsApp).`
      );
      await Promise.all([loadStudents(searchQuery), loadHistory(historyDate)]);
    } catch (error) {
      setExcusedDialogError(
        error instanceof ApiError
          ? error.message
          : "Gagal menyimpan status sakit/izin."
      );
    } finally {
      setSubmittingExcused(false);
    }
  };

  const handleConfirmManual = async () => {
    if (!selectedStudent) {
      return;
    }
    const cleaned = manualReason.trim();
    if (cleaned.length < 3) {
      setDialogError("Tuliskan alasan pencatatan manual minimal 3 karakter.");
      return;
    }

    setSubmittingManual(true);
    setDialogError(null);
    try {
      const created = await recordManualAttendance(
        selectedStudent.student_id,
        cleaned
      );
      setSelectedStudent(null);
      setManualReason("");
      setFeedbackSuccess(
        `Kehadiran manual untuk ${created.student_name} (${created.nama_kelas}) berhasil dicatat sebagai ${
          created.status === "terlambat" ? "Terlambat" : "Tepat Waktu"
        }.`
      );
      await Promise.all([loadStudents(searchQuery), loadHistory(historyDate)]);
    } catch (error) {
      setDialogError(
        error instanceof ApiError
          ? error.message
          : "Gagal menyimpan kehadiran manual."
      );
    } finally {
      setSubmittingManual(false);
    }
  };

  const presentCount = students.filter(
    (s) => s.status === "tepat_waktu" || s.status === "terlambat"
  ).length;
  const excusedCount = students.filter(
    (s) => s.status === "sakit" || s.status === "izin"
  ).length;
  const notYetCount = students.length - presentCount - excusedCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Verifikasi Manual Guru Piket
          </h2>
          <p className="text-sm text-muted-foreground">
            Jalur cadangan gerbang bila pemindaian wajah maupun Input NISN tidak
            berhasil. Tanggal aktif: <span className="font-medium">{searchDate}</span>
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void loadStudents(searchQuery);
            void loadHistory(historyDate);
          }}
        >
          <RefreshCw className="h-4 w-4" />
          Muat Ulang
        </Button>
      </div>

      {feedbackSuccess && (
        <Alert variant="success" className="items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedbackSuccess}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFeedbackSuccess(null)}
          >
            Tutup
          </Button>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="search">
            <UserCheck className="h-4 w-4" />
            Pencarian &amp; Verifikasi
          </TabsTrigger>
          <TabsTrigger value="history">
            <ClipboardList className="h-4 w-4" />
            Riwayat Manual ({historyItems.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="search" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Hasil Pencarian Siswa Aktif</CardDescription>
                <CardTitle className="text-2xl">{students.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Sudah Tercatat Masuk</CardDescription>
                <CardTitle className="text-2xl text-emerald-700">
                  {presentCount}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Sakit / Izin (Senyap)</CardDescription>
                <CardTitle className="text-2xl text-sky-700">
                  {excusedCount}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Belum Hadir / Alpha</CardDescription>
                <CardTitle className="text-2xl text-amber-700">
                  {notYetCount}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader className="space-y-4">
              <div>
                <CardTitle>Cari Siswa</CardTitle>
                <CardDescription>
                  Ketik nama lengkap, nomor NISN, atau nama kelas siswa untuk
                  mencatat kehadiran manual.
                </CardDescription>
              </div>
              <div className="relative max-w-lg">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Contoh: Ahmad, 0081234567, atau XII IPA 1..."
                  className="pl-9"
                />
              </div>
            </CardHeader>

            <CardContent>
              {searchError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{searchError}</span>
                </Alert>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Siswa</TableHead>
                    <TableHead>NISN</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>Status Hari Ini</TableHead>
                    <TableHead>Jalur / Jam</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingSearch ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Memuat daftar siswa...
                      </TableCell>
                    </TableRow>
                  ) : students.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Tidak ada siswa aktif yang cocok dengan pencarian Anda.
                      </TableCell>
                    </TableRow>
                  ) : (
                    students.map((student) => {
                      const alreadyPresent =
                        student.status === "tepat_waktu" ||
                        student.status === "terlambat";
                      const isExcused =
                        student.status === "sakit" || student.status === "izin";
                      return (
                        <TableRow key={student.student_id}>
                          <TableCell className="font-medium">
                            {student.nama}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {student.nisn}
                          </TableCell>
                          <TableCell>{student.nama_kelas}</TableCell>
                          <TableCell>
                            {renderStatusBadge(
                              student.status,
                              student.menit_terlambat
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {renderMethodLabel(student.metode)}
                            {student.jam_masuk
                              ? ` • ${student.jam_masuk.slice(0, 5)} WITA`
                              : ""}
                          </TableCell>
                          <TableCell className="text-right">
                            {alreadyPresent ? (
                              <span className="text-xs font-medium text-emerald-700">
                                Sudah Hadir
                              </span>
                            ) : (
                              <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openExcusedDialog(student)}
                                >
                                  <FileHeart className="h-4 w-4" />
                                  {isExcused ? "Ubah Sakit/Izin" : "Tandai Sakit / Izin"}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => openManualDialog(student)}
                                >
                                  <UserCheck className="h-4 w-4" />
                                  {isExcused ? "Koreksi Hadir" : "Tandai Hadir"}
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <CardTitle>Riwayat Pencatatan Manual</CardTitle>
                <CardDescription>
                  Jejak audit seluruh kehadiran gerbang yang dicatat manual oleh
                  Guru Piket atau Admin.
                </CardDescription>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="history-date">Filter Tanggal</Label>
                <Input
                  id="history-date"
                  type="date"
                  value={historyDate}
                  onChange={(e) => setHistoryDate(e.target.value)}
                  className="w-44"
                />
              </div>
            </CardHeader>

            <CardContent>
              {historyError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{historyError}</span>
                </Alert>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Siswa</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>Jam Masuk</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Alasan Pencatatan</TableHead>
                    <TableHead>Dicatat Oleh</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingHistory ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Memuat riwayat pencatatan manual...
                      </TableCell>
                    </TableRow>
                  ) : historyItems.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Belum ada pencatatan kehadiran manual pada tanggal{" "}
                        {historyDate}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    historyItems.map((item) => (
                      <TableRow key={item.attendance_id}>
                        <TableCell>
                          <div className="font-medium">{item.student_name}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {item.nisn}
                          </div>
                        </TableCell>
                        <TableCell>{item.nama_kelas}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {item.jam_masuk ? `${item.jam_masuk.slice(0, 5)} WITA` : "—"}
                        </TableCell>
                        <TableCell>
                          {renderStatusBadge(item.status, item.menit_terlambat)}
                        </TableCell>
                        <TableCell className="max-w-xs text-sm">
                          {item.catatan || "—"}
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {item.dicatat_oleh_nama || "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Konfirmasi & Catatan Alasan Kehadiran Manual */}
      <Dialog
        open={selectedStudent !== null}
        onOpenChange={(open) => {
          if (!open && !submittingManual) {
            setSelectedStudent(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tandai Kehadiran Manual</DialogTitle>
            <DialogDescription>
              Kehadiran dicatat tanpa foto bukti dengan jejak audit identitas akun
              Anda.
            </DialogDescription>
          </DialogHeader>

          {selectedStudent && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/50 p-3 text-sm">
                <p className="font-semibold">{selectedStudent.nama}</p>
                <p className="text-xs text-muted-foreground">
                  NISN {selectedStudent.nisn} • Kelas {selectedStudent.nama_kelas}
                </p>
              </div>

              {(selectedStudent.status === "sakit" ||
                selectedStudent.status === "izin" ||
                selectedStudent.status === "tidak_hadir") && (
                <Alert variant="warning">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Status sebelumnya{" "}
                    <strong>
                      {selectedStudent.status === "sakit"
                        ? "Sakit"
                        : selectedStudent.status === "izin"
                          ? "Izin"
                          : "Tidak Hadir"}
                    </strong>{" "}
                    akan dikoreksi menjadi hadir manual dengan jejak audit
                    otomatis di catatan.
                  </span>
                </Alert>
              )}

              {dialogError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{dialogError}</span>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="manual-reason">Catatan Alasan (Wajib)</Label>
                <Textarea
                  id="manual-reason"
                  placeholder="Contoh: Kamera kiosk bermasalah atau siswa lupa NISN..."
                  value={manualReason}
                  aria-invalid={Boolean(dialogError)}
                  className={
                    dialogError
                      ? "border-destructive focus-visible:ring-destructive"
                      : undefined
                  }
                  onChange={(e) => {
                    setManualReason(e.target.value);
                    setDialogError(null);
                  }}
                  disabled={submittingManual}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={submittingManual}
                      onClick={() => {
                        setManualReason(preset);
                        setDialogError(null);
                      }}
                      className="rounded-full border bg-secondary px-2.5 py-1 text-xs text-secondary-foreground transition hover:bg-secondary/80 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={submittingManual}
              onClick={() => setSelectedStudent(null)}
            >
              Batal
            </Button>
            <Button disabled={submittingManual} onClick={handleConfirmManual}>
              <UserCheck className="h-4 w-4" />
              {submittingManual ? "Menyimpan..." : "Simpan Kehadiran"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Pencatatan Cepat Sakit / Izin (Senyap Tanpa WA) */}
      <Dialog
        open={excusedStudent !== null}
        onOpenChange={(open) => {
          if (!open && !submittingExcused) {
            setExcusedStudent(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tandai Sakit / Izin</DialogTitle>
            <DialogDescription>
              Pencatatan cepat oleh Guru Piket secara senyap (tidak mengirim
              notifikasi WhatsApp dan otomatis dilewati penyapuan 08:00 WITA).
            </DialogDescription>
          </DialogHeader>

          {excusedStudent && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/50 p-3 text-sm">
                <p className="font-semibold">{excusedStudent.nama}</p>
                <p className="text-xs text-muted-foreground">
                  NISN {excusedStudent.nisn} • Kelas {excusedStudent.nama_kelas}
                </p>
              </div>

              {excusedStudent.status === "tidak_hadir" && (
                <Alert variant="warning">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Siswa saat ini berstatus <strong>Tidak Hadir</strong>.
                    Menyimpan status baru akan menimpanya dengan jejak audit
                    koreksi.
                  </span>
                </Alert>
              )}

              {excusedDialogError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{excusedDialogError}</span>
                </Alert>
              )}

              <div className="space-y-2">
                <Label>Pilih Status</Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={submittingExcused}
                    onClick={() => setExcusedStatus("sakit")}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold transition cursor-pointer ${
                      excusedStatus === "sakit"
                        ? "border-violet-600 bg-violet-50 text-violet-900 ring-2 ring-violet-500/30"
                        : "border-input bg-background text-foreground hover:bg-muted/50"
                    }`}
                  >
                    Sakit
                  </button>
                  <button
                    type="button"
                    disabled={submittingExcused}
                    onClick={() => setExcusedStatus("izin")}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold transition cursor-pointer ${
                      excusedStatus === "izin"
                        ? "border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-500/30"
                        : "border-input bg-background text-foreground hover:bg-muted/50"
                    }`}
                  >
                    Izin
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="excused-reason">Catatan Alasan (Wajib)</Label>
                <Textarea
                  id="excused-reason"
                  placeholder="Contoh: Kabar orang tua via telepon — demam..."
                  value={excusedReason}
                  aria-invalid={Boolean(excusedDialogError)}
                  className={
                    excusedDialogError
                      ? "border-destructive focus-visible:ring-destructive"
                      : undefined
                  }
                  onChange={(e) => {
                    setExcusedReason(e.target.value);
                    setExcusedDialogError(null);
                  }}
                  disabled={submittingExcused}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {EXCUSED_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={submittingExcused}
                      onClick={() => {
                        setExcusedReason(preset);
                        setExcusedDialogError(null);
                      }}
                      className="rounded-full border bg-secondary px-2.5 py-1 text-xs text-secondary-foreground transition hover:bg-secondary/80 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={submittingExcused}
              onClick={() => setExcusedStudent(null)}
            >
              Batal
            </Button>
            <Button disabled={submittingExcused} onClick={handleConfirmExcused}>
              <FileHeart className="h-4 w-4" />
              {submittingExcused
                ? "Menyimpan..."
                : `Simpan Status ${excusedStatus === "sakit" ? "Sakit" : "Izin"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
