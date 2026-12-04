import {
  AlertCircle,
  AlertTriangle,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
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
import type { AttendanceMethod, AttendanceStatus } from "@/features/piket/api";
import { ApiError } from "@/lib/apiClient";
import {
  downloadGateReportExport,
  getDailyGateReport,
  getReportHighlights,
  type DailyReportItem,
  type DailyReportSummary,
  type ReportClassOption,
  type ReportHighlightItem,
} from "./api";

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

function renderStatusBadge(
  status: AttendanceStatus,
  menitTerlambat: number | null
) {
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
  if (status === "sakit") {
    return (
      <Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-800">
        Sakit
      </Badge>
    );
  }
  if (status === "izin") {
    return (
      <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">
        Izin
      </Badge>
    );
  }
  return <Badge variant="warning">Tidak Hadir</Badge>;
}

function renderMethodLabel(metode: AttendanceMethod | null): string {
  if (metode === "wajah") return "Scan Wajah";
  if (metode === "nisn") return "Input NISN";
  if (metode === "manual") return "Manual Piket";
  return "Otomatis (Beat)";
}

export default function ReportsPage() {
  const todayIso = getTodayWitaIso();
  const [activeTab, setActiveTab] = useState<string>("daily");
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>(todayIso);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | "all">(
    "all"
  );
  const [methodFilter, setMethodFilter] = useState<AttendanceMethod | "all">(
    "all"
  );

  const [classes, setClasses] = useState<ReportClassOption[]>([]);
  const [dailyItems, setDailyItems] = useState<DailyReportItem[]>([]);
  const [summary, setSummary] = useState<DailyReportSummary>({
    total: 0,
    tepat_waktu_count: 0,
    terlambat_count: 0,
    tidak_hadir_count: 0,
    sakit_count: 0,
    izin_count: 0,
    wajah_count: 0,
    nisn_count: 0,
    manual_count: 0,
  });
  const [highlights, setHighlights] = useState<ReportHighlightItem[]>([]);
  const [disclaimer, setDisclaimer] = useState<string>(
    "Catatan: Dokumen ini adalah Rekap Akses Gerbang (bukti fisik masuk gerbang) dan bukan rekap absensi kelas/mata pelajaran final sekolah."
  );

  const [loading, setLoading] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] = useState<
    "csv" | "pdf" | "xlsx" | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [dailyRes, highlightsRes] = await Promise.all([
        getDailyGateReport({
          startDate,
          endDate,
          classId: classFilter,
          status: statusFilter,
          metode: methodFilter,
        }),
        getReportHighlights({
          startDate,
          endDate,
          classId: classFilter,
        }),
      ]);
      setDailyItems(dailyRes.items);
      setSummary(dailyRes.summary);
      setClasses(dailyRes.available_classes);
      setDisclaimer(dailyRes.disclaimer);
      setHighlights(highlightsRes.items);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat Rekap Akses Gerbang."
      );
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, classFilter, statusFilter, methodFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExport = async (format: "csv" | "pdf" | "xlsx") => {
    setExportingFormat(format);
    setErrorMessage(null);
    try {
      await downloadGateReportExport(format, {
        startDate,
        endDate,
        classId: classFilter,
        status: statusFilter,
        metode: methodFilter,
      });
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : `Gagal mengunduh berkas ${format.toUpperCase()}.`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Rekap Akses Gerbang — SMAN 3 Bontang
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{disclaimer}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={exportingFormat !== null}
            onClick={() => void handleExport("pdf")}
          >
            <FileText className="h-4 w-4" />
            {exportingFormat === "pdf" ? "Menyiapkan..." : "Unduh PDF"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={exportingFormat !== null}
            onClick={() => void handleExport("xlsx")}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exportingFormat === "xlsx" ? "Menyiapkan..." : "Unduh Excel"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={exportingFormat !== null}
            onClick={() => void handleExport("csv")}
          >
            <Download className="h-4 w-4" />
            {exportingFormat === "csv" ? "Menyiapkan..." : "Unduh CSV"}
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="rep-start">Dari Tanggal</Label>
              <Input
                id="rep-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-end">Sampai Tanggal</Label>
              <Input
                id="rep-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-class">Kelas</Label>
              <select
                id="rep-class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Kelas</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.nama_kelas}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-status">Status</Label>
              <select
                id="rep-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as AttendanceStatus | "all")
                }
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Status</option>
                <option value="tepat_waktu">Tepat Waktu</option>
                <option value="terlambat">Terlambat</option>
                <option value="tidak_hadir">Tidak Hadir</option>
                <option value="sakit">Sakit</option>
                <option value="izin">Izin</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-method">Jalur Pencatatan</Label>
              <select
                id="rep-method"
                value={methodFilter}
                onChange={(e) =>
                  setMethodFilter(e.target.value as AttendanceMethod | "all")
                }
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Jalur</option>
                <option value="wajah">Scan Wajah</option>
                <option value="nisn">Input NISN</option>
                <option value="manual">Manual Piket</option>
              </select>
            </div>

            <Button variant="outline" size="sm" onClick={() => void loadReports()}>
              <RefreshCw className="h-4 w-4" />
              Terapkan
            </Button>
          </div>
        </CardContent>
      </Card>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </Alert>
      )}

      {/* Ringkasan Angka */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Rekam Gerbang</CardDescription>
            <CardTitle className="text-2xl">{summary.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tepat Waktu</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {summary.tepat_waktu_count}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Terlambat</CardDescription>
            <CardTitle className="text-2xl text-red-700">
              {summary.terlambat_count}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tidak Tercatat Masuk</CardDescription>
            <CardTitle className="text-2xl text-amber-700">
              {summary.tidak_hadir_count}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sakit / Izin (Piket)</CardDescription>
            <CardTitle className="text-2xl text-sky-700">
              {summary.sakit_count} / {summary.izin_count}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="daily">
            <FileBarChart2 className="h-4 w-4" />
            Daftar Akses Gerbang ({dailyItems.length})
          </TabsTrigger>
          <TabsTrigger value="highlights">
            <AlertTriangle className="h-4 w-4" />
            Sorotan Siswa ({highlights.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily">
          <Card>
            <CardHeader>
              <CardTitle>Daftar Rekap Akses Gerbang</CardTitle>
              <CardDescription>
                Periode {startDate} s/d {endDate} • Jalur Wajah:{" "}
                {summary.wajah_count}, NISN: {summary.nisn_count}, Manual:{" "}
                {summary.manual_count}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Siswa</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>Jam Masuk</TableHead>
                    <TableHead>Jalur</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Catatan / Pencatat</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Memuat Rekap Akses Gerbang...
                      </TableCell>
                    </TableRow>
                  ) : dailyItems.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Tidak ada rekam akses gerbang pada periode &amp; filter
                        ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dailyItems.map((item) => (
                      <TableRow key={item.attendance_id}>
                        <TableCell className="font-mono text-xs">
                          {item.tanggal}
                        </TableCell>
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
                        <TableCell className="text-xs">
                          {renderMethodLabel(item.metode)}
                        </TableCell>
                        <TableCell>
                          {renderStatusBadge(item.status, item.menit_terlambat)}
                        </TableCell>
                        <TableCell className="max-w-xs text-xs text-muted-foreground">
                          {item.dicatat_oleh_nama && (
                            <div className="font-medium text-foreground">
                              {item.dicatat_oleh_nama}
                            </div>
                          )}
                          <div>{item.catatan || "—"}</div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="highlights">
          <Card>
            <CardHeader>
              <CardTitle>Sorotan Siswa Sering Terlambat / Tidak Hadir</CardTitle>
              <CardDescription>
                Diurutkan berdasarkan frekuensi keterlambatan dan ketidakhadiran
                gerbang pada rentang {startDate} s/d {endDate} untuk bahan
                pembinaan wali kelas dan guru BK (status Sakit &amp; Izin
                dikecualikan dari sorotan).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Siswa</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead className="text-center">Terlambat</TableHead>
                    <TableHead className="text-center">
                      Total Menit Terlambat
                    </TableHead>
                    <TableHead className="text-center">
                      Tidak Tercatat Masuk
                    </TableHead>
                    <TableHead className="text-center">Tepat Waktu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Menghitung sorotan siswa...
                      </TableCell>
                    </TableRow>
                  ) : highlights.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Tidak ada siswa dengan catatan terlambat atau tidak
                        hadir pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    highlights.map((item) => (
                      <TableRow key={item.student_id}>
                        <TableCell>
                          <div className="font-medium">{item.student_name}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {item.nisn}
                          </div>
                        </TableCell>
                        <TableCell>{item.nama_kelas}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={
                              item.terlambat_count > 0 ? "destructive" : "outline"
                            }
                          >
                            {item.terlambat_count}x
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs">
                          {item.total_menit_terlambat} menit
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={
                              item.tidak_hadir_count > 0 ? "warning" : "outline"
                            }
                          >
                            {item.tidak_hadir_count}x
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-xs text-emerald-700">
                          {item.tepat_waktu_count}x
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
    </div>
  );
}
