import { useCallback, useRef, useState } from "react";
import CameraViewport, {
  type CameraViewportHandle,
} from "./components/CameraViewport";
import NisnKeypad from "./components/NisnKeypad";
import StatusOverlay, {
  type StatusOverlayVariant,
} from "./components/StatusOverlay";
import {
  playLateWarningTone,
  playSpoofAlertTone,
  playSuccessTone,
} from "./lib/audioFeedback";
import {
  KioskApiError,
  postKioskAttendanceNisn,
  postKioskScanFace,
} from "./lib/kioskApi";

interface ActiveOverlayState {
  variant: StatusOverlayVariant;
  title: string;
  studentName?: string | null;
  message: string;
  jamMasuk?: string | null;
  menitTerlambat?: number | null;
  autoResetSeconds: number;
}

export default function App() {
  const cameraRef = useRef<CameraViewportHandle | null>(null);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [showNisnFallback, setShowNisnFallback] = useState<boolean>(false);
  const [isNisnKeypadOpen, setIsNisnKeypadOpen] = useState<boolean>(false);
  const [isSubmittingNisn, setIsSubmittingNisn] = useState<boolean>(false);
  const [nisnErrorHint, setNisnErrorHint] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<ActiveOverlayState | null>(null);

  const handleDismissOverlay = useCallback(() => {
    setOverlay(null);
    setShowNisnFallback(false);
    setIsNisnKeypadOpen(false);
    setIsSubmittingNisn(false);
    setNisnErrorHint(null);
    setIsScanning(false);
  }, []);

  const handleResetScan = useCallback(() => {
    setShowNisnFallback(false);
    setIsNisnKeypadOpen(false);
    setNisnErrorHint(null);
    setIsScanning(false);
  }, []);

  const handleRecognitionTimeout = useCallback(() => {
      if (overlay !== null || isNisnKeypadOpen) {
        return;
      }
      setIsScanning(false);
      setShowNisnFallback(true);
    }, [overlay, isNisnKeypadOpen]);

  const handleOpenNisnFallback = useCallback(() => {
    // Jangan pernah membuka keypad bila overlay spoofing aktif
    if (overlay?.variant === "spoofing") {
      return;
    }
    setNisnErrorHint(null);
    setIsNisnKeypadOpen(true);
  }, [overlay]);

    const handleCancelNisnKeypad = useCallback(() => {
      setIsNisnKeypadOpen(false);
      setNisnErrorHint(null);
      setShowNisnFallback(false);
    }, []);

    const handleStableFrame = useCallback(async (frameBlob: Blob) => {
      setIsScanning(true);

      try {
        const response = await postKioskScanFace(frameBlob);

        // WAJIB (AGENTS.md §4B): Jika indikasi spoofing / block_nisn=true,
        // blokir tombol Input NISN dan arahkan siswa ke Guru Piket.
        if (response.result === "spoofing_detected" || response.block_nisn) {
          setShowNisnFallback(false);
          setIsNisnKeypadOpen(false);
          playSpoofAlertTone();
          setOverlay({
            variant: "spoofing",
            title: "Indikasi Kecurangan Terdeteksi",
            studentName: null,
            message: response.message,
            autoResetSeconds: 5.5,
          });
          return;
        }

        if (response.result === "matched") {
          setShowNisnFallback(false);
          setIsNisnKeypadOpen(false);
          if (response.status === "terlambat") {
            playLateWarningTone();
            setOverlay({
              variant: "late",
              title: "Tercatat Terlambat — Silakan Masuk",
              studentName: response.student_name,
              message: response.message,
              jamMasuk: response.jam_masuk,
              menitTerlambat: response.menit_terlambat,
              autoResetSeconds: 4.5,
            });
          } else {
            playSuccessTone();
            setOverlay({
              variant: "on_time",
              title: "Tepat Waktu — Silakan Masuk",
              studentName: response.student_name,
              message: response.message,
              jamMasuk: response.jam_masuk,
              menitTerlambat: response.menit_terlambat,
              autoResetSeconds: 3.5,
            });
          }
          return;
        }

        if (response.result === "already_excused") {
          setShowNisnFallback(false);
          setIsNisnKeypadOpen(false);
          playLateWarningTone();
          const excusedLabel = response.status === "sakit" ? "Sakit" : "Izin";
          setOverlay({
            variant: "already_excused",
            title: `Status Anda Tercatat ${excusedLabel}`,
            studentName: response.student_name,
            message:
              response.message ||
              `Status Anda tercatat ${excusedLabel} — Silakan menuju Guru Piket untuk koreksi.`,
            autoResetSeconds: 5,
          });
          return;
        }

        if (response.result === "already_recorded") {
          setShowNisnFallback(false);
          setIsNisnKeypadOpen(false);
          playSuccessTone();
          setOverlay({
            variant: "already_recorded",
            title: "Sudah Tercatat Hadir Hari Ini",
            studentName: response.student_name,
            message: response.message,
            jamMasuk: response.jam_masuk,
            menitTerlambat: response.menit_terlambat,
            autoResetSeconds: 3.5,
          });
          return;
        }

        if (response.result === "unrecognized" || response.allow_nisn) {
          setShowNisnFallback(true);
          return;
        }

        setShowNisnFallback(false);
      } catch (error) {
        if (error instanceof KioskApiError) {
          if (error.isTimeout) {
            setShowNisnFallback(true);
          } else {
            setShowNisnFallback(false);
            playLateWarningTone();
            setOverlay({
              variant: "error",
              title:
                error.statusCode === 403
                  ? "Gerbang Sedang Tutup"
                  : "Gangguan Koneksi Kiosk",
              studentName: null,
              message: error.message,
              autoResetSeconds: 4.5,
            });
          }
        } else {
          setShowNisnFallback(true);
        }
      } finally {
        setIsScanning(false);
      }
    }, []);

    const handleSubmitNisn = useCallback(async (nisn: string) => {
      setIsSubmittingNisn(true);
      setNisnErrorHint(null);

      try {
        const snapshot = await cameraRef.current?.captureSnapshot();
        if (!snapshot) {
          setIsNisnKeypadOpen(false);
          setShowNisnFallback(false);
          playLateWarningTone();
          setOverlay({
            variant: "nisn_not_found",
            title: "Kamera Tidak Dapat Menjepret Foto Bukti",
            studentName: null,
            message:
              "Foto bukti kehadiran wajib diambil. Silakan menuju Guru Piket untuk verifikasi manual.",
            autoResetSeconds: 5,
          });
          return;
        }

        const response = await postKioskAttendanceNisn(nisn, snapshot);
        setIsNisnKeypadOpen(false);
        setShowNisnFallback(false);

        if (response.result === "already_excused") {
          playLateWarningTone();
          const excusedLabel = response.status === "sakit" ? "Sakit" : "Izin";
          setOverlay({
            variant: "already_excused",
            title: `Status Anda Tercatat ${excusedLabel}`,
            studentName: response.student_name,
            message:
              response.message ||
              `Status Anda tercatat ${excusedLabel} — Silakan menuju Guru Piket untuk koreksi.`,
            autoResetSeconds: 5,
          });
          return;
        }

        if (response.result === "already_recorded") {
          playSuccessTone();
          setOverlay({
            variant: "already_recorded",
            title: "Sudah Tercatat Hadir Hari Ini",
            studentName: response.student_name,
            message: response.message,
            jamMasuk: response.jam_masuk,
            menitTerlambat: response.menit_terlambat,
            autoResetSeconds: 3.5,
          });
          return;
        }

        if (response.status === "terlambat") {
          playLateWarningTone();
          setOverlay({
            variant: "late",
            title: "Tercatat Terlambat (NISN) — Silakan Masuk",
            studentName: response.student_name,
            message: response.message,
            jamMasuk: response.jam_masuk,
            menitTerlambat: response.menit_terlambat,
            autoResetSeconds: 4.5,
          });
        } else {
          playSuccessTone();
          setOverlay({
            variant: "on_time",
            title: "Tepat Waktu (NISN) — Silakan Masuk",
            studentName: response.student_name,
            message: response.message,
            jamMasuk: response.jam_masuk,
            menitTerlambat: response.menit_terlambat,
            autoResetSeconds: 3.5,
          });
        }
      } catch (error) {
        if (error instanceof KioskApiError) {
          if (
            error.statusCode === 404 ||
            error.errorCode === "nisn_not_found"
          ) {
            setIsNisnKeypadOpen(false);
            setShowNisnFallback(false);
            playLateWarningTone();
            setOverlay({
              variant: "nisn_not_found",
              title: "NISN Tidak Ditemukan",
              studentName: null,
              message:
                "Nomor NISN tidak terdaftar pada data siswa aktif sekolah.",
              autoResetSeconds: 5,
            });
            return;
          }
          if (error.statusCode === 403) {
            setIsNisnKeypadOpen(false);
            setShowNisnFallback(false);
            playLateWarningTone();
            setOverlay({
              variant: "error",
              title: "Gerbang Sedang Tutup",
              studentName: null,
              message: error.message,
              autoResetSeconds: 4.5,
            });
            return;
          }
          setNisnErrorHint(error.message);
        } else {
          setNisnErrorHint("Gagal mengirim data NISN. Silakan menuju Guru Piket.");
        }
      } finally {
        setIsSubmittingNisn(false);
      }
    }, []);

    return (
      <>
        <CameraViewport
          ref={cameraRef}
          isPaused={overlay !== null || isNisnKeypadOpen}
          isScanning={isScanning}
          showNisnFallback={showNisnFallback && overlay === null && !isNisnKeypadOpen}
          onStableFrame={handleStableFrame}
          onRecognitionTimeout={handleRecognitionTimeout}
          onOpenNisnFallback={handleOpenNisnFallback}
          onResetScan={handleResetScan}
        />

        {isNisnKeypadOpen && overlay === null && (
          <NisnKeypad
            isSubmitting={isSubmittingNisn}
            errorHint={nisnErrorHint}
            onSubmitNisn={handleSubmitNisn}
            onCancel={handleCancelNisnKeypad}
          />
        )}

        {overlay && (
          <StatusOverlay
            variant={overlay.variant}
            title={overlay.title}
            studentName={overlay.studentName}
            message={overlay.message}
            jamMasuk={overlay.jamMasuk}
            menitTerlambat={overlay.menitTerlambat}
            autoResetSeconds={overlay.autoResetSeconds}
            onDismiss={handleDismissOverlay}
          />
        )}
      </>
    );
  }
