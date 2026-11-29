import { useCallback, useState } from "react";
import CameraViewport from "./components/CameraViewport";
import StatusOverlay, {
  type StatusOverlayVariant,
} from "./components/StatusOverlay";
import {
  playLateWarningTone,
  playSpoofAlertTone,
  playSuccessTone,
} from "./lib/audioFeedback";
import { KioskApiError, postKioskScanFace } from "./lib/kioskApi";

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
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [showNisnFallback, setShowNisnFallback] = useState<boolean>(false);
  const [nisnPlaceholderNotice, setNisnPlaceholderNotice] = useState<string | null>(
    null
  );
  const [overlay, setOverlay] = useState<ActiveOverlayState | null>(null);

  const handleDismissOverlay = useCallback(() => {
    setOverlay(null);
    setShowNisnFallback(false);
    setNisnPlaceholderNotice(null);
    setIsScanning(false);
  }, []);

  const handleResetScan = useCallback(() => {
    setShowNisnFallback(false);
    setNisnPlaceholderNotice(null);
    setIsScanning(false);
  }, []);

  const handleRecognitionTimeout = useCallback(() => {
    // Hanya tampilkan tombol Input NISN bila tidak sedang diblokir overlay spoofing
    if (overlay !== null) {
      return;
    }
    setIsScanning(false);
    setShowNisnFallback(true);
  }, [overlay]);

  const handleOpenNisnFallback = useCallback(() => {
    // Handler siap disambungkan ke komponen NisnKeypad pada ISSUE-07
    setShowNisnFallback(true);
    setNisnPlaceholderNotice(
      "Papan angka Input NISN akan aktif setelah integrasi ISSUE-07. Sementara silakan menuju Guru Piket atau tekan Pindai Ulang."
    );
  }, []);

  const handleStableFrame = useCallback(async (frameBlob: Blob) => {
    setIsScanning(true);
    setNisnPlaceholderNotice(null);

    try {
      const response = await postKioskScanFace(frameBlob);

      // WAJIB (AGENTS.md §4B): Jika indikasi spoofing / block_nisn=true,
      // blokir tombol Input NISN dan arahkan siswa ke Guru Piket.
      if (response.result === "spoofing_detected" || response.block_nisn) {
        setShowNisnFallback(false);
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

      if (response.result === "already_recorded") {
        setShowNisnFallback(false);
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

      // no_face_detected -> lanjutkan pemindaian otomatis tanpa memblokir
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

  return (
    <>
      <CameraViewport
        isPaused={overlay !== null}
        isScanning={isScanning}
        showNisnFallback={showNisnFallback && overlay === null}
        nisnPlaceholderNotice={nisnPlaceholderNotice}
        onStableFrame={handleStableFrame}
        onRecognitionTimeout={handleRecognitionTimeout}
        onOpenNisnFallback={handleOpenNisnFallback}
        onResetScan={handleResetScan}
      />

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
