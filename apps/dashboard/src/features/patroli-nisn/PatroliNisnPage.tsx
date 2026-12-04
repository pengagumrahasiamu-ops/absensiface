import {
  AlertCircle,
  Ban,
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/apiClient";
import {
  getPatroliNisnList,
  rejectPatroliNisn,
  type PatroliNisnItem,
} from "./api";

const REJECT_PRESETS: ReadonlyArray<string> = [
  "Wajah pada foto jepretan tidak cocok dengan foto referensi (indikasi titip absen)",
  "Foto jepretan kiosk tidak menampilkan wajah siswa dengan jelas",
  "Dikonfirmasi bukan siswa yang bersangkutan di gerbang",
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

export default function PatroliNisnPage() {
  const [tanggal, setTanggal] = useState<string>(() => getTodayWitaIso());
  const [items, setItems] = useState<PatroliNisnItem[]>([]);
  const [activeCount, setActiveCount] = useState<number>(0);
  const [rejectedCount, setRejectedCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<PatroliNisnItem | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [rejectSubmitting, setRejectSubmitting] = useState<boolean>(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const loadList = useCallback(async (targetDate: string) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await getPatroliNisnList(targetDate);
      setItems(response.items);
      setActiveCount(response.active_count);
      setRejectedCount(response.rejected_count);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat daftar Patroli NISN."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList(tanggal);
  }, [tanggal, loadList]);

  const openRejectDialog = (item: PatroliNisnItem) => {
    setRejectTarget(item);
    setRejectReason("");
    setRejectError(null);
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) {
      return;
    }
    const cleaned = rejectReason.trim();
    if (cleaned.length < 3) {
      setRejectError("Tuliskan alasan pembatalan minimal 3 karakter.");
      return;
    }

    setRejectSubmitting(true);
    setRejectError(null);
    try {
      const result = await rejectPatroliNisn(rejectTarget.attendance_id, cleaned);
      setRejectTarget(null);
      setRejectReason("");
      setSuccessMessage(result.message);
      await loadList(tanggal);
    } catch (error) {
      setRejectError(
        error instanceof ApiError
          ? error.message
          : "Gagal membatalkan kehadiran jalur NISN."
      );
    } finally {
      setRejectSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Patroli NISN</h2>
          <p className="text-sm text-muted-foreground">
            Audit anti titip absen: bandingkan langsung foto jepretan kiosk jalur
            Input NISN dengan foto referensi resmi siswa.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="patroli-date">Tanggal Audit</Label>
            <Input
              id="patroli-date"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-44"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadList(tanggal)}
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Absensi Jalur NISN</CardDescription>
            <CardTitle className="text-2xl">{items.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Berstatus Hadir</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {activeCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ditolak / Dibatalkan</CardDescription>
            <CardTitle className="text-2xl text-red-700">
              {rejectedCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Memuat daftar kehadiran jalur NISN...
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Camera className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">
              Tidak ada kehadiran melalui jalur Input NISN pada tanggal {tanggal}.
            </p>
            <p className="text-xs text-muted-foreground">
              Seluruh siswa yang masuk lewat jalur NISN pada hari tersebut akan
              muncul di sini untuk diaudit.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {items.map((item) => {
            const isRejected = item.status === "tidak_hadir";
            return (
              <Card
                key={item.attendance_id}
                className={isRejected ? "border-red-200 bg-red-50/30" : undefined}
              >
                <CardHeader className="flex flex-row items-start justify-between gap-4 pb-4">
                  <div>
                    <CardTitle className="text-lg">{item.student_name}</CardTitle>
                    <CardDescription className="mt-1 font-mono text-xs">
                      NISN {item.nisn} • Kelas {item.nama_kelas}
                      {item.jam_masuk
                        ? ` • Masuk ${item.jam_masuk.slice(0, 5)} WITA`
                        : ""}
                    </CardDescription>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    {item.status === "tepat_waktu" && (
                      <Badge variant="success">Tepat Waktu</Badge>
                    )}
                    {item.status === "terlambat" && (
                      <Badge variant="destructive">
                        Terlambat ({item.menit_terlambat ?? 0} mnt)
                      </Badge>
                    )}
                    {isRejected && (
                      <Badge variant="warning">Dibatalkan (Tidak Hadir)</Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Perbandingan Foto Berdampingan */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Foto Jepretan Kiosk
                      </p>
                      <ProtectedImage
                        src={item.foto_kiosk_url}
                        alt={`Foto jepretan kiosk ${item.student_name}`}
                        emptyLabel="Foto jepretan tidak tersedia"
                        className="aspect-[4/3] w-full"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Foto Referensi Siswa
                      </p>
                      <ProtectedImage
                        src={item.foto_referensi_url}
                        alt={`Foto referensi ${item.student_name}`}
                        emptyLabel="Belum ada foto referensi wajah"
                        className="aspect-[4/3] w-full"
                      />
                    </div>
                  </div>

                  {isRejected ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                      <p className="font-semibold">
                        Jejak Audit Pembatalan
                        {item.dicatat_oleh_nama
                          ? ` • oleh ${item.dicatat_oleh_nama}`
                          : ""}
                      </p>
                      <p className="mt-1 leading-relaxed">{item.catatan}</p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 border-t pt-3">
                      <p className="text-xs text-muted-foreground">
                        Bila wajah cocok, biarkan data apa adanya. Bila tidak
                        cocok, batalkan kehadiran ini.
                      </p>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => openRejectDialog(item)}
                      >
                        <Ban className="h-4 w-4" />
                        Tolak / Batalkan
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialog Konfirmasi Tolak / Batalkan */}
      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open && !rejectSubmitting) {
            setRejectTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Tolak / Batalkan Kehadiran NISN
            </DialogTitle>
            <DialogDescription>
              Status kehadiran siswa akan diubah kembali menjadi{" "}
              <strong>tidak hadir</strong>, identitas Anda dicatat pada jejak
              audit, dan notifikasi WhatsApp tidak hadir akan dipicu ke wali
              murid.
            </DialogDescription>
          </DialogHeader>

          {rejectTarget && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/50 p-3 text-sm">
                <p className="font-semibold">{rejectTarget.student_name}</p>
                <p className="text-xs text-muted-foreground">
                  NISN {rejectTarget.nisn} • Kelas {rejectTarget.nama_kelas}
                </p>
              </div>

              {rejectError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{rejectError}</span>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="reject-reason">Alasan Pembatalan (Wajib)</Label>
                <Textarea
                  id="reject-reason"
                  placeholder="Tuliskan hasil pemeriksaan foto jepretan..."
                  value={rejectReason}
                  aria-invalid={Boolean(rejectError)}
                  className={
                    rejectError
                      ? "border-destructive focus-visible:ring-destructive"
                      : undefined
                  }
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    setRejectError(null);
                  }}
                  disabled={rejectSubmitting}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {REJECT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={rejectSubmitting}
                      onClick={() => {
                        setRejectReason(preset);
                        setRejectError(null);
                      }}
                      className="rounded-full border bg-secondary px-2.5 py-1 text-left text-xs text-secondary-foreground transition hover:bg-secondary/80 cursor-pointer"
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
              disabled={rejectSubmitting}
              onClick={() => setRejectTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              disabled={rejectSubmitting}
              onClick={handleConfirmReject}
            >
              <Ban className="h-4 w-4" />
              {rejectSubmitting ? "Memproses..." : "Ya, Batalkan Kehadiran"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
