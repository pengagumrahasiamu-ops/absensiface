import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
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
import { ApiError } from "@/lib/apiClient";
import {
  getNotifications,
  resendNotification,
  type NotificationClassOption,
  type NotificationItem,
  type NotificationStatus,
  type NotificationType,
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

function formatWitaDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Makassar",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso)) + " WITA"
    );
  } catch {
    return iso;
  }
}

function renderStatusBadge(status: NotificationStatus) {
  if (status === "terkirim") {
    return <Badge variant="success">Terkirim</Badge>;
  }
  if (status === "gagal") {
    return <Badge variant="destructive">Gagal</Badge>;
  }
  return <Badge variant="warning">Menunggu</Badge>;
}

function renderTipeBadge(tipe: NotificationType) {
  if (tipe === "terlambat") {
    return <Badge variant="outline">Terlambat</Badge>;
  }
  return <Badge variant="secondary">Kabar Tidak Hadir</Badge>;
}

export default function NotificationsPage() {
  const [tanggal, setTanggal] = useState<string>(() => getTodayWitaIso());
  const [statusFilter, setStatusFilter] = useState<NotificationStatus | "all">(
    "all"
  );
  const [tipeFilter, setTipeFilter] = useState<NotificationType | "all">("all");
  const [classFilter, setClassFilter] = useState<string>("all");

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [classes, setClasses] = useState<NotificationClassOption[]>([]);
  const [counts, setCounts] = useState({
    menunggu: 0,
    terkirim: 0,
    gagal: 0,
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await getNotifications({
        tanggal: tanggal || undefined,
        status: statusFilter,
        tipe: tipeFilter,
        classId: classFilter,
      });
      setItems(response.items);
      setClasses(response.available_classes);
      setCounts({
        menunggu: response.menunggu_count,
        terkirim: response.terkirim_count,
        gagal: response.gagal_count,
      });
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat daftar notifikasi WhatsApp."
      );
    } finally {
      setLoading(false);
    }
  }, [tanggal, statusFilter, tipeFilter, classFilter]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleResend = async (item: NotificationItem) => {
    setResendingId(item.id);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const response = await resendNotification(item.id);
      setSuccessMessage(response.message);
      await loadNotifications();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal mengirim ulang notifikasi."
      );
    } finally {
      setResendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Monitoring Notifikasi WhatsApp
          </h2>
          <p className="text-sm text-muted-foreground">
            Pantau status antrean pengiriman WhatsApp Cloud API resmi (Meta) ke
            wali murid dan kirim ulang pesan yang gagal.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="notif-date">Tanggal</Label>
            <div className="flex items-center gap-1.5">
              <Input
                id="notif-date"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-40"
              />
              {tanggal && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setTanggal("")}
                >
                  Semua
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="notif-status">Status</Label>
            <select
              id="notif-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as NotificationStatus | "all")
              }
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Semua Status</option>
              <option value="menunggu">Menunggu</option>
              <option value="terkirim">Terkirim</option>
              <option value="gagal">Gagal</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="notif-tipe">Tipe Pesan</Label>
            <select
              id="notif-tipe"
              value={tipeFilter}
              onChange={(e) =>
                setTipeFilter(e.target.value as NotificationType | "all")
              }
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Semua Tipe</option>
              <option value="terlambat">Terlambat</option>
              <option value="tidak_hadir">Kabar Tidak Hadir</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="notif-class">Kelas</Label>
            <select
              id="notif-class"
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

          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadNotifications()}
          >
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </Button>
        </div>
      </div>

      {successMessage && (
        <Alert variant="success" className="items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSuccessMessage(null)}
          >
            Tutup
          </Button>
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Notifikasi</CardDescription>
            <CardTitle className="text-2xl">{items.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Terkirim ke Wali</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {counts.terkirim}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Menunggu Antrean</CardDescription>
            <CardTitle className="text-2xl text-amber-700">
              {counts.menunggu}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Gagal Terkirim</CardDescription>
            <CardTitle className="text-2xl text-red-700">
              {counts.gagal}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Status Pengiriman WhatsApp</CardTitle>
          <CardDescription>
            Pesan tidak hadir memakai redaksi lunak dan tidak dikirim pada hari
            libur / di luar hari sekolah aktif.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Siswa &amp; Kelas</TableHead>
                <TableHead>Wali &amp; Nomor WA</TableHead>
                <TableHead>Tipe &amp; Ringkasan Pesan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Waktu &amp; Keterangan Error</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    Memuat status pengiriman WhatsApp...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <BellRing className="h-7 w-7 opacity-60" />
                      <p className="text-sm font-medium text-foreground">
                        Belum ada notifikasi WhatsApp untuk filter ini.
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-medium">{item.student_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.nama_kelas} •{" "}
                        <span className="font-mono">{item.nisn}</span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-sm font-medium">
                        {item.guardian_name} ({item.guardian_relation})
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">
                        +{item.no_tujuan}
                      </div>
                    </TableCell>

                    <TableCell className="max-w-md space-y-1.5">
                      <div>{renderTipeBadge(item.tipe)}</div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {item.isi_pesan}
                      </p>
                    </TableCell>

                    <TableCell className="space-y-1">
                      <div>{renderStatusBadge(item.status)}</div>
                      <p className="text-xs text-muted-foreground">
                        Percobaan: {item.percobaan_ke}x
                      </p>
                    </TableCell>

                    <TableCell className="max-w-xs space-y-1 text-xs">
                      <p className="text-muted-foreground">
                        Dibuat: {formatWitaDateTime(item.created_at)}
                      </p>
                      {item.dikirim_pada && (
                        <p className="font-medium text-emerald-700">
                          Terkirim: {formatWitaDateTime(item.dikirim_pada)}
                        </p>
                      )}
                      {item.error_message && (
                        <p className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-800">
                          {item.error_message}
                        </p>
                      )}
                    </TableCell>

                    <TableCell className="text-right">
                      {item.status === "gagal" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={resendingId === item.id}
                          onClick={() => void handleResend(item)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {resendingId === item.id ? "Mengirim..." : "Kirim Ulang"}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
