import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldAlert,
  Tablet,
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
  getSpoofingLogs,
  reviewSpoofingLog,
  type SpoofingLogItem,
} from "./api";

const REVIEW_PRESETS: ReadonlyArray<string> = [
  "Benar percobaan kecurangan — menggunakan layar HP di depan kamera kiosk",
  "Benar percobaan kecurangan — menggunakan foto cetak",
  "False reject — silau cahaya matahari / posisi wajah terlalu dekat, siswa hadir asli",
  "False reject — verifikasi lapangan selesai, kehadiran dicatat manual oleh Guru Piket",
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

function formatWitaDateTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Makassar",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date(iso)) + " WITA"
    );
  } catch {
    return iso;
  }
}

export default function SpoofingLogsPage() {
  const [tanggal, setTanggal] = useState<string>(() => getTodayWitaIso());
  const [kioskFilter, setKioskFilter] = useState<string>("all");
  const [reviewFilter, setReviewFilter] = useState<
    "all" | "reviewed" | "unreviewed"
  >("all");

  const [items, setItems] = useState<SpoofingLogItem[]>([]);
  const [availableKiosks, setAvailableKiosks] = useState<string[]>([
    "kiosk-1",
    "kiosk-2",
  ]);
  const [reviewedCount, setReviewedCount] = useState<number>(0);
  const [unreviewedCount, setUnreviewedCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [reviewTarget, setReviewTarget] = useState<SpoofingLogItem | null>(null);
  const [reviewNote, setReviewNote] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await getSpoofingLogs({
        tanggal: tanggal || undefined,
        kioskId: kioskFilter,
        reviewed: reviewFilter,
      });
      setItems(response.items);
      setReviewedCount(response.reviewed_count);
      setUnreviewedCount(response.unreviewed_count);
      if (response.available_kiosk_ids.length > 0) {
        setAvailableKiosks(response.available_kiosk_ids);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat log insiden spoofing."
      );
    } finally {
      setLoading(false);
    }
  }, [tanggal, kioskFilter, reviewFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const openReviewDialog = (log: SpoofingLogItem) => {
    setReviewTarget(log);
    setReviewNote(log.catatan ?? "");
    setDialogError(null);
  };

  const handleSaveReview = async () => {
    if (!reviewTarget) {
      return;
    }
    const cleaned = reviewNote.trim();
    if (cleaned.length < 3) {
      setDialogError("Catatan hasil verifikasi lapangan minimal 3 karakter.");
      return;
    }

    setSubmittingReview(true);
    setDialogError(null);
    try {
      await reviewSpoofingLog(reviewTarget.id, cleaned);
      setReviewTarget(null);
      setReviewNote("");
      setSuccessMessage("Catatan verifikasi insiden spoofing berhasil disimpan.");
      await loadLogs();
    } catch (error) {
      setDialogError(
        error instanceof ApiError
          ? error.message
          : "Gagal menyimpan catatan verifikasi."
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Log Insiden Spoofing
          </h2>
          <p className="text-sm text-muted-foreground">
            Tinjau bukti foto tangkapan anti-spoofing MiniFASNet dari tablet
            gerbang dan catat hasil verifikasi lapangan (kecurangan vs{" "}
            <em>false reject</em>).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="spoof-date">Tanggal</Label>
            <div className="flex items-center gap-1.5">
              <Input
                id="spoof-date"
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
            <Label htmlFor="spoof-kiosk">Perangkat Kiosk</Label>
            <select
              id="spoof-kiosk"
              value={kioskFilter}
              onChange={(e) => setKioskFilter(e.target.value)}
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Semua Kiosk</option>
              {availableKiosks.map((kid) => (
                <option key={kid} value={kid}>
                  {kid}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="spoof-status">Status Tinjauan</Label>
            <select
              id="spoof-status"
              value={reviewFilter}
              onChange={(e) =>
                setReviewFilter(
                  e.target.value as "all" | "reviewed" | "unreviewed"
                )
              }
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Semua Status</option>
              <option value="unreviewed">Belum Ditinjau</option>
              <option value="reviewed">Sudah Ditinjau</option>
            </select>
          </div>

          <Button variant="outline" size="sm" onClick={() => void loadLogs()}>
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
            <CardDescription>Total Insiden Terfilter</CardDescription>
            <CardTitle className="text-2xl">{items.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Belum Ditinjau Guru Piket</CardDescription>
            <CardTitle className="text-2xl text-red-700">
              {unreviewedCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sudah Diverifikasi</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {reviewedCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Memuat log insiden spoofing...
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <ShieldAlert className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">
              Tidak ada insiden spoofing yang cocok dengan filter saat ini.
            </p>
            <p className="text-xs text-muted-foreground">
              Setiap tangkapan yang melewati ambang MiniFASNet pada tablet kiosk
              akan tercatat otomatis di halaman ini.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className={
                item.reviewed ? undefined : "border-red-200 bg-red-50/20"
              }
            >
              <CardHeader className="space-y-2 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="gap-1.5 font-mono">
                    <Tablet className="h-3.5 w-3.5" />
                    {item.kiosk_id}
                  </Badge>
                  {item.reviewed ? (
                    <Badge variant="success">Sudah Ditinjau</Badge>
                  ) : (
                    <Badge variant="destructive">Belum Ditinjau</Badge>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-1">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Skor Spoofing MiniFASNet
                    </p>
                    <p className="font-mono text-xl font-bold text-red-700">
                      {item.spoofing_score.toFixed(4)}{" "}
                      <span className="text-xs font-medium text-muted-foreground">
                        ({(item.spoofing_score * 100).toFixed(1)}%)
                      </span>
                    </p>
                  </div>
                </div>
                <CardDescription className="text-xs">
                  {formatWitaDateTime(item.created_at)}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <ProtectedImage
                  src={item.foto_bukti_url}
                  alt={`Bukti tangkapan spoofing dari ${item.kiosk_id}`}
                  emptyLabel="Foto bukti tidak tersedia / sudah dibersihkan (auto-purge)"
                  className="aspect-[4/3] w-full"
                />

                {item.reviewed ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950">
                      <p className="font-semibold">
                        Ditinjau oleh: {item.ditindak_oleh_nama || "Guru Piket"}
                      </p>
                      <p className="mt-1 leading-relaxed">{item.catatan}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => openReviewDialog(item)}
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Perbarui Catatan
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => openReviewDialog(item)}
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    Catat Hasil Verifikasi
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Dialog Catatan Verifikasi Lapangan Guru Piket */}
      <Dialog
        open={reviewTarget !== null}
        onOpenChange={(open) => {
          if (!open && !submittingReview) {
            setReviewTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verifikasi Insiden Spoofing</DialogTitle>
            <DialogDescription>
              Catat hasil pemeriksaan lapangan apakah kejadian ini benar
              percobaan kecurangan (layar HP/foto cetak) atau{" "}
              <em>false reject</em> akibat pencahayaan/posisi.
            </DialogDescription>
          </DialogHeader>

          {reviewTarget && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border bg-muted/50 px-3 py-2 text-xs">
                <span className="font-mono font-semibold">
                  {reviewTarget.kiosk_id} • Skor{" "}
                  {reviewTarget.spoofing_score.toFixed(4)}
                </span>
                <span className="text-muted-foreground">
                  {formatWitaDateTime(reviewTarget.created_at)}
                </span>
              </div>

              {dialogError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{dialogError}</span>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="spoof-review-note">
                  Catatan Verifikasi Guru Piket (Wajib)
                </Label>
                <Textarea
                  id="spoof-review-note"
                  placeholder="Contoh: Benar layar HP / False reject karena silau cahaya..."
                  value={reviewNote}
                  aria-invalid={Boolean(dialogError)}
                  className={
                    dialogError
                      ? "border-destructive focus-visible:ring-destructive"
                      : undefined
                  }
                  onChange={(e) => {
                    setReviewNote(e.target.value);
                    setDialogError(null);
                  }}
                  disabled={submittingReview}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {REVIEW_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={submittingReview}
                      onClick={() => {
                        setReviewNote(preset);
                        setDialogError(null);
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
              disabled={submittingReview}
              onClick={() => setReviewTarget(null)}
            >
              Batal
            </Button>
            <Button disabled={submittingReview} onClick={handleSaveReview}>
              <ClipboardCheck className="h-4 w-4" />
              {submittingReview ? "Menyimpan..." : "Simpan Verifikasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
