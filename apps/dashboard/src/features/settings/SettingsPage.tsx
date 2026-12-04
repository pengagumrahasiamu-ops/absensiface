import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Save,
  ShieldCheck,
  Trash2,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/apiClient";
import {
  getSchoolSettings,
  runPhotoPurge,
  updateSchoolSettings,
  type SchoolSettings,
} from "./api";

const ALL_WEEKDAYS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "senin", label: "Senin" },
  { id: "selasa", label: "Selasa" },
  { id: "rabu", label: "Rabu" },
  { id: "kamis", label: "Kamis" },
  { id: "jumat", label: "Jumat" },
  { id: "sabtu", label: "Sabtu" },
  { id: "minggu", label: "Minggu" },
];

const CONFIRM_PHRASE = "HAPUS FOTO SEMESTER";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<string>("school");
  const [data, setData] = useState<SchoolSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Editable state for all 10 mandatory settings keys
  const [jamBuka, setJamBuka] = useState<string>("06:30");
  const [jamTutup, setJamTutup] = useState<string>("12:00");
  const [jamBatas, setJamBatas] = useState<string>("07:00");
  const [gracePeriod, setGracePeriod] = useState<number>(5);
  const [batasTidakHadir, setBatasTidakHadir] = useState<string>("08:00");
  const [hariAktif, setHariAktif] = useState<string[]>([
    "senin",
    "selasa",
    "rabu",
    "kamis",
    "jumat",
  ]);
  const [modeLibur, setModeLibur] = useState<boolean>(false);
  const [spoofingThreshold, setSpoofingThreshold] = useState<number>(0.35);
  const [waPhoneId, setWaPhoneId] = useState<string>("");
  const [waTplLate, setWaTplLate] = useState<string>("notifikasi_terlambat");
  const [waTplAbsent, setWaTplAbsent] = useState<string>(
    "notifikasi_tidak_hadir"
  );

  // Double-confirmation purge dialog state
  const [purgeDialogOpen, setPurgeDialogOpen] = useState<boolean>(false);
  const [purgeDays, setPurgeDays] = useState<number>(180);
  const [purgeConfirmInput, setPurgeConfirmInput] = useState<string>("");
  const [purgeStepChecked, setPurgeStepChecked] = useState<boolean>(false);
  const [purging, setPurging] = useState<boolean>(false);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  const hydrateForm = useCallback((cfg: SchoolSettings) => {
    setData(cfg);
    setJamBuka(cfg.jam_buka_gerbang);
    setJamTutup(cfg.jam_tutup_gerbang);
    setJamBatas(cfg.jam_batas_terlambat);
    setGracePeriod(cfg.grace_period_menit);
    setBatasTidakHadir(cfg.batas_kirim_tidak_hadir);
    setHariAktif(cfg.hari_aktif_sekolah);
    setModeLibur(cfg.mode_libur);
    setSpoofingThreshold(cfg.spoofing_threshold);
    setWaPhoneId(cfg.whatsapp_phone_number_id);
    setWaTplLate(cfg.whatsapp_template_ids.terlambat);
    setWaTplAbsent(cfg.whatsapp_template_ids.tidak_hadir);
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const cfg = await getSchoolSettings();
      hydrateForm(cfg);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat pengaturan sekolah."
      );
    } finally {
      setLoading(false);
    }
  }, [hydrateForm]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const clearFieldError = (fieldKey: string) => {
    setSaveError(null);
    setFieldErrors((prev) => {
      if (!(fieldKey in prev)) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const invalidInputClass = (fieldKey: string) =>
    fieldErrors[fieldKey]
      ? "border-destructive focus-visible:ring-destructive"
      : undefined;

  const toggleDay = (dayId: string) => {
    clearFieldError("hari_aktif_sekolah");
    setHariAktif((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [...prev, dayId]
    );
  };

  const handleSave = async (overrideModeLibur?: boolean) => {
    setSaveError(null);
    setFieldErrors({});
    setSuccessMessage(null);

    const nextFieldErrors: Record<string, string> = {};
    if (!jamBuka) {
      nextFieldErrors.jam_buka_gerbang = "Jam buka gerbang wajib diisi.";
    }
    if (!jamTutup) {
      nextFieldErrors.jam_tutup_gerbang = "Jam tutup gerbang wajib diisi.";
    }
    if (jamBuka && jamTutup && jamBuka >= jamTutup) {
      nextFieldErrors.jam_buka_gerbang =
        "Jam buka gerbang harus lebih awal daripada jam tutup gerbang.";
      nextFieldErrors.jam_tutup_gerbang =
        "Jam tutup gerbang harus lebih akhir daripada jam buka gerbang.";
    }
    if (!jamBatas) {
      nextFieldErrors.jam_batas_terlambat = "Jam batas terlambat wajib diisi.";
    }
    if (!batasTidakHadir) {
      nextFieldErrors.batas_kirim_tidak_hadir =
        "Batas kirim kabar tidak hadir wajib diisi.";
    }
    if (Number.isNaN(gracePeriod) || gracePeriod < 0 || gracePeriod > 60) {
      nextFieldErrors.grace_period_menit =
        "Toleransi antrean harus berada antara 0 sampai 60 menit.";
    }
    if (hariAktif.length === 0) {
      nextFieldErrors.hari_aktif_sekolah =
        "Pilih minimal 1 hari sekolah aktif.";
    }
    if (!waTplLate.trim()) {
      nextFieldErrors["whatsapp_template_ids.terlambat"] =
        "Nama template terlambat wajib diisi.";
    }
    if (!waTplAbsent.trim()) {
      nextFieldErrors["whatsapp_template_ids.tidak_hadir"] =
        "Nama template tidak hadir wajib diisi.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      const firstMessage = Object.values(nextFieldErrors)[0];
      setSaveError(firstMessage);
      return;
    }

    setSaving(true);
    try {
      const nextModeLibur =
        typeof overrideModeLibur === "boolean" ? overrideModeLibur : modeLibur;
      const updated = await updateSchoolSettings({
        jam_buka_gerbang: jamBuka,
        jam_tutup_gerbang: jamTutup,
        jam_batas_terlambat: jamBatas,
        grace_period_menit: gracePeriod,
        batas_kirim_tidak_hadir: batasTidakHadir,
        hari_aktif_sekolah: hariAktif,
        mode_libur: nextModeLibur,
        spoofing_threshold: spoofingThreshold,
        whatsapp_phone_number_id: waPhoneId.trim(),
        whatsapp_template_ids: {
          terlambat: waTplLate.trim(),
          tidak_hadir: waTplAbsent.trim(),
        },
      });
      hydrateForm(updated);
      setSuccessMessage("Pengaturan sekolah berhasil disimpan.");
    } catch (error) {
      if (error instanceof ApiError) {
        setSaveError(error.message);
        if (Object.keys(error.fieldErrors).length > 0) {
          setFieldErrors(error.fieldErrors);
        }
      } else {
        setSaveError("Gagal menyimpan pengaturan sekolah.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunPurge = async () => {
    setPurging(true);
    setPurgeError(null);
    try {
      const res = await runPhotoPurge(purgeDays, purgeConfirmInput.trim());
      setPurgeDialogOpen(false);
      setPurgeConfirmInput("");
      setPurgeStepChecked(false);
      setSuccessMessage(res.message);
      await loadSettings();
    } catch (error) {
      setPurgeError(
        error instanceof ApiError
          ? error.message
          : "Gagal menjalankan pembersihan foto bukti."
      );
    } finally {
      setPurging(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Memuat pengaturan sekolah...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Pengaturan Sekolah &amp; Retensi UU PDP
          </h2>
          <p className="text-sm text-muted-foreground">
            Kelola jadwal gerbang, sensitivitas anti-spoofing, sambungan
            WhatsApp Cloud API resmi (Meta), dan kepatuhan retensi data biometrik.
          </p>
        </div>
        {data?.updated_by_nama && (
          <p className="text-xs text-muted-foreground">
            Terakhir diubah oleh <strong>{data.updated_by_nama}</strong>
          </p>
        )}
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

      <Tabs
        value={activeTab}
        onValueChange={(nextTab) => {
          setActiveTab(nextTab);
          setSaveError(null);
        }}
      >
        <TabsList>
          <TabsTrigger value="school">
            <Clock className="h-4 w-4" />
            Pengaturan Sekolah
          </TabsTrigger>
          <TabsTrigger value="whatsapp">
            <MessageSquare className="h-4 w-4" />
            Sambungan WhatsApp
          </TabsTrigger>
          <TabsTrigger value="retention">
            <ShieldCheck className="h-4 w-4" />
            Retensi Data UU PDP
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: PENGATURAN SEKOLAH */}
        <TabsContent value="school" className="space-y-5">
          {/* Saklar Cepat Mode Libur */}
          <Card
            className={
              modeLibur ? "border-amber-300 bg-amber-50/60" : undefined
            }
          >
            <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">
                    Saklar Global Mode Libur (`mode_libur`)
                  </h3>
                  <Badge variant={modeLibur ? "warning" : "success"}>
                    {modeLibur ? "LIBUR AKTIF" : "HARI SEKOLAH NORMAL"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Aktifkan saat tanggal merah atau libur semester agar penjadwal
                  Celery Beat menghentikan penandaan <code>tidak_hadir</code>{" "}
                  dan pengiriman WhatsApp massal.
                </p>
              </div>
              <Button
                variant={modeLibur ? "outline" : "destructive"}
                disabled={saving}
                onClick={() => void handleSave(!modeLibur)}
              >
                {modeLibur ? "Matikan Mode Libur" : "Aktifkan Mode Libur"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Jam Gerbang, Toleransi Antrean &amp; Anti-Spoofing</CardTitle>
              <CardDescription>
                Seluruh jam menggunakan waktu lokal SMAN 3 Bontang (WITA / UTC+8).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="jam-buka">Jam Buka Gerbang</Label>
                  <Input
                    id="jam-buka"
                    type="time"
                    value={jamBuka}
                    aria-invalid={Boolean(fieldErrors.jam_buka_gerbang)}
                    className={invalidInputClass("jam_buka_gerbang")}
                    onChange={(e) => {
                      setJamBuka(e.target.value);
                      clearFieldError("jam_buka_gerbang");
                      clearFieldError("jam_tutup_gerbang");
                    }}
                  />
                  {fieldErrors.jam_buka_gerbang && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.jam_buka_gerbang}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="jam-tutup">Jam Tutup Gerbang</Label>
                  <Input
                    id="jam-tutup"
                    type="time"
                    value={jamTutup}
                    aria-invalid={Boolean(fieldErrors.jam_tutup_gerbang)}
                    className={invalidInputClass("jam_tutup_gerbang")}
                    onChange={(e) => {
                      setJamTutup(e.target.value);
                      clearFieldError("jam_buka_gerbang");
                      clearFieldError("jam_tutup_gerbang");
                    }}
                  />
                  {fieldErrors.jam_tutup_gerbang && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.jam_tutup_gerbang}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="jam-batas">Jam Batas Terlambat</Label>
                  <Input
                    id="jam-batas"
                    type="time"
                    value={jamBatas}
                    aria-invalid={Boolean(fieldErrors.jam_batas_terlambat)}
                    className={invalidInputClass("jam_batas_terlambat")}
                    onChange={(e) => {
                      setJamBatas(e.target.value);
                      clearFieldError("jam_batas_terlambat");
                    }}
                  />
                  {fieldErrors.jam_batas_terlambat && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.jam_batas_terlambat}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="grace-period">
                    Toleransi Antrean (`grace_period_menit`)
                  </Label>
                  <Input
                    id="grace-period"
                    type="number"
                    min={0}
                    max={60}
                    value={gracePeriod}
                    aria-invalid={Boolean(fieldErrors.grace_period_menit)}
                    className={invalidInputClass("grace_period_menit")}
                    onChange={(e) => {
                      setGracePeriod(Math.max(0, Number(e.target.value) || 0));
                      clearFieldError("grace_period_menit");
                    }}
                  />
                  {fieldErrors.grace_period_menit ? (
                    <p className="text-xs text-destructive">
                      {fieldErrors.grace_period_menit}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Jeda menit tambahan setelah jam batas sebelum dicap terlambat.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batas-absent">
                    Batas Kirim Kabar Tidak Hadir
                  </Label>
                  <Input
                    id="batas-absent"
                    type="time"
                    value={batasTidakHadir}
                    aria-invalid={Boolean(fieldErrors.batas_kirim_tidak_hadir)}
                    className={invalidInputClass("batas_kirim_tidak_hadir")}
                    onChange={(e) => {
                      setBatasTidakHadir(e.target.value);
                      clearFieldError("batas_kirim_tidak_hadir");
                    }}
                  />
                  {fieldErrors.batas_kirim_tidak_hadir ? (
                    <p className="text-xs text-destructive">
                      {fieldErrors.batas_kirim_tidak_hadir}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Waktu Celery Beat menandai siswa belum hadir &amp; mengirim WA.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Hari Aktif Sekolah (`hari_aktif_sekolah`)</Label>
                <div
                  className={`flex flex-wrap gap-2 rounded-lg ${
                    fieldErrors.hari_aktif_sekolah
                      ? "border border-destructive p-2"
                      : ""
                  }`}
                >
                  {ALL_WEEKDAYS.map((day) => {
                    const active = hariAktif.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleDay(day.id)}
                        className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
                {fieldErrors.hari_aktif_sekolah && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.hari_aktif_sekolah}
                  </p>
                )}
              </div>

              <div className="space-y-2 rounded-lg border bg-muted/40 p-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="spoof-slider">
                    Sensitivitas Anti-Spoofing (`spoofing_threshold`)
                  </Label>
                  <span className="font-mono text-sm font-bold text-primary">
                    {spoofingThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  id="spoof-slider"
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.01}
                  value={spoofingThreshold}
                  onChange={(e) => setSpoofingThreshold(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
                <p className="text-xs text-muted-foreground">
                  Nilai lebih kecil = lebih ketat mendeteksi layar HP/foto cetak
                  (default <code>0.35</code>). Naikkan sedikit bila sering
                  terjadi <em>false reject</em> akibat silau cahaya pagi di gerbang.
                </p>
              </div>

              {saveError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </Alert>
              )}

              <Button disabled={saving} onClick={() => void handleSave()}>
                <Save className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Pengaturan Sekolah"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SAMBUNGAN WHATSAPP CLOUD API (META) */}
        <TabsContent value="whatsapp" className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>WhatsApp Cloud API Resmi (Meta)</CardTitle>
                  <CardDescription>
                    Hanya Phone Number ID dan nama template kategori Utility yang
                    dikelola melalui UI ini.
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    data?.whatsapp_token_configured ? "success" : "warning"
                  }
                >
                  {data?.whatsapp_token_configured
                    ? "Token .env Terkonfigurasi"
                    : "Token .env Belum Diatur"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <Alert>
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="text-xs leading-relaxed">
                  <strong>Keamanan Kredensial:</strong> Token akses rahasia{" "}
                  <code>WHATSAPP_ACCESS_TOKEN</code>{" "}
                  <strong>tidak pernah diinput atau ditampilkan lewat UI</strong>{" "}
                  dan hanya dibaca backend dari file <code>.env</code> server
                  Mini-PC sekolah. Pesan kategori Utility dikenakan tarif per
                  pesan terkirim sesuai kebijakan Meta.
                </div>
              </Alert>

              <div className="space-y-2 max-w-md">
                <Label htmlFor="wa-phone-id">
                  WhatsApp Phone Number ID (`whatsapp_phone_number_id`)
                </Label>
                <Input
                  id="wa-phone-id"
                  placeholder="Contoh: 123456789012345"
                  value={waPhoneId}
                  aria-invalid={Boolean(fieldErrors.whatsapp_phone_number_id)}
                  className={invalidInputClass("whatsapp_phone_number_id")}
                  onChange={(e) => {
                    setWaPhoneId(e.target.value);
                    clearFieldError("whatsapp_phone_number_id");
                  }}
                />
                {fieldErrors.whatsapp_phone_number_id && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.whatsapp_phone_number_id}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="wa-tpl-late">
                    Nama Template Terlambat (`terlambat`)
                  </Label>
                  <Input
                    id="wa-tpl-late"
                    value={waTplLate}
                    aria-invalid={Boolean(
                      fieldErrors["whatsapp_template_ids.terlambat"]
                    )}
                    className={invalidInputClass(
                      "whatsapp_template_ids.terlambat"
                    )}
                    onChange={(e) => {
                      setWaTplLate(e.target.value);
                      clearFieldError("whatsapp_template_ids.terlambat");
                    }}
                  />
                  {fieldErrors["whatsapp_template_ids.terlambat"] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors["whatsapp_template_ids.terlambat"]}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wa-tpl-absent">
                    Nama Template Tidak Hadir (`tidak_hadir`)
                  </Label>
                  <Input
                    id="wa-tpl-absent"
                    value={waTplAbsent}
                    aria-invalid={Boolean(
                      fieldErrors["whatsapp_template_ids.tidak_hadir"]
                    )}
                    className={invalidInputClass(
                      "whatsapp_template_ids.tidak_hadir"
                    )}
                    onChange={(e) => {
                      setWaTplAbsent(e.target.value);
                      clearFieldError("whatsapp_template_ids.tidak_hadir");
                    }}
                  />
                  {fieldErrors["whatsapp_template_ids.tidak_hadir"] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors["whatsapp_template_ids.tidak_hadir"]}
                    </p>
                  )}
                </div>
              </div>

              {saveError && (
                <Alert variant="destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </Alert>
              )}

              <Button disabled={saving} onClick={() => void handleSave()}>
                <Save className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Konfigurasi WhatsApp"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: RETENSI DATA UU PDP NO. 27/2022 */}
        <TabsContent value="retention" className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Foto Bukti Gerbang Tersimpan</CardDescription>
                <CardTitle className="text-2xl">
                  {data?.retention_stats.attendance_photos_count ?? 0}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Foto Barang Bukti Spoofing</CardDescription>
                <CardTitle className="text-2xl">
                  {data?.retention_stats.spoofing_photos_count ?? 0}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Sampel Biometrik Wajah Aktif</CardDescription>
                <CardTitle className="text-2xl text-emerald-700">
                  {data?.retention_stats.active_biometrics_count ?? 0}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Kebijakan Retensi &amp; Penghapusan Otomatis (UU PDP)</CardTitle>
              <CardDescription>
                Data biometrik anak termasuk Data Pribadi Spesifik menurut UU
                PDP No. 27 Tahun 2022.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="rounded-lg border bg-muted/40 p-4 space-y-2 text-xs leading-relaxed">
                <p>
                  <strong>1. Penghapusan Biometrik Permanen Otomatis:</strong>{" "}
                  Ketika <code>status_aktif</code> siswa diubah menjadi{" "}
                  <em>Non-Aktif</em> (lulus/keluar) di menu Master Data, seluruh
                  vektor <code>face_data</code> dan berkas fisik di{" "}
                  <code>storage/face_references/</code> langsung dihapus
                  permanen.
                </p>
                <p>
                  <strong>2. Auto-Purge Foto Bukti Akhir Semester:</strong>{" "}
                  {data?.retention_stats.auto_purge_schedule}
                </p>
                <p>
                  <strong>3. Integritas Rekap:</strong> Pembersihan hanya
                  menghapus berkas foto di <code>storage/attendance_photos/</code>{" "}
                  &amp; <code>storage/spoofing_evidence/</code> serta mengosongkan{" "}
                  <code>foto_bukti_url</code>, sementara seluruh metadata
                  kehadiran &amp; log spoofing tetap terjaga.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/50 p-4">
                <div>
                  <p className="font-semibold text-red-900">
                    Pemicu Manual Pembersihan Akhir Semester
                  </p>
                  <p className="text-xs text-red-800/90">
                    Memerlukan konfirmasi ganda. Berkas foto yang dihapus tidak
                    dapat dipulihkan.
                  </p>
                </div>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setPurgeError(null);
                    setPurgeConfirmInput("");
                    setPurgeStepChecked(false);
                    setPurgeDialogOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Jalankan Auto-Purge Foto
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Konfirmasi Ganda Auto-Purge Foto Akhir Semester */}
      <Dialog open={purgeDialogOpen} onOpenChange={setPurgeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Konfirmasi Ganda: Pembersihan Foto Bukti Akhir Semester
            </DialogTitle>
            <DialogDescription>
              Tindakan ini akan menghapus berkas fisik di{" "}
              <code>storage/attendance_photos/</code> dan{" "}
              <code>storage/spoofing_evidence/</code> serta mengosongkan{" "}
              <code>foto_bukti_url</code> sesuai kebijakan retensi UU PDP.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {purgeError && (
              <Alert variant="destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{purgeError}</span>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="purge-days">
                Batas Retensi Foto (hari; 180 = 1 semester, 0 = seluruh foto bukti)
              </Label>
              <Input
                id="purge-days"
                type="number"
                min={0}
                max={3650}
                value={purgeDays}
                onChange={(e) => {
                  setPurgeDays(Math.max(0, Number(e.target.value) || 0));
                  setPurgeError(null);
                }}
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs leading-relaxed">
              <input
                type="checkbox"
                checked={purgeStepChecked}
                onChange={(e) => {
                  setPurgeStepChecked(e.target.checked);
                  setPurgeError(null);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-input"
              />
              <span>
                Saya memahami berkas foto bukti yang dihapus tidak dapat
                dipulihkan (metadata rekam kehadiran dan log spoofing tetap
                aman).
              </span>
            </label>

            <div className="space-y-1.5">
              <Label htmlFor="purge-phrase">
                Ketik tepat <code>{CONFIRM_PHRASE}</code> untuk melanjutkan:
              </Label>
              <Input
                id="purge-phrase"
                placeholder={CONFIRM_PHRASE}
                value={purgeConfirmInput}
                aria-invalid={Boolean(purgeError)}
                className={
                  purgeError
                    ? "border-destructive focus-visible:ring-destructive"
                    : undefined
                }
                onChange={(e) => {
                  setPurgeConfirmInput(e.target.value);
                  setPurgeError(null);
                }}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={purging}
              onClick={() => setPurgeDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              disabled={
                purging ||
                !purgeStepChecked ||
                purgeConfirmInput.trim().toUpperCase() !== CONFIRM_PHRASE
              }
              onClick={() => void handleRunPurge()}
            >
              <Trash2 className="h-4 w-4" />
              {purging ? "Membersihkan..." : "Hapus Foto Permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
