import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { unlockAudioContext } from "../lib/audioFeedback";
import { LocalFaceTriggerDetector, type LocalFaceBox } from "../lib/faceDetector";

export interface CameraViewportHandle {
  captureSnapshot: () => Promise<Blob | null>;
}

export interface CameraViewportProps {
  isPaused: boolean;
  isScanning: boolean;
  showNisnFallback: boolean;
  onStableFrame: (frameBlob: Blob) => void;
  onRecognitionTimeout: () => void;
  onOpenNisnFallback: () => void;
  onResetScan: () => void;
}

type CameraStatus = "connecting" | "active" | "error";
type DetectorStatus = "loading" | "ready" | "error";

const STABLE_DURATION_MS = 500;
const RECOGNITION_TIMEOUT_MS = 3000;
const DETECT_INTERVAL_MS = 100;
const MAX_CAPTURE_WIDTH = 960;

function formatWitaClock(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

function isFaceCenteredAndSized(
  face: LocalFaceBox,
  videoWidth: number,
  videoHeight: number
): boolean {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return false;
  }
  const widthRatio = face.width / videoWidth;
  const centerX = (face.originX + face.width / 2) / videoWidth;
  const centerY = (face.originY + face.height / 2) / videoHeight;

  return (
    widthRatio >= 0.14 &&
    centerX >= 0.18 &&
    centerX <= 0.82 &&
    centerY >= 0.12 &&
    centerY <= 0.88
  );
}

  const CameraViewport = forwardRef<CameraViewportHandle, CameraViewportProps>(
    function CameraViewport(
      {
        isPaused,
        isScanning,
        showNisnFallback,
        onStableFrame,
        onRecognitionTimeout,
        onOpenNisnFallback,
        onResetScan,
      },
      ref
    ) {
      const videoRef = useRef<HTMLVideoElement | null>(null);
      const canvasRef = useRef<HTMLCanvasElement | null>(null);
      const detectorRef = useRef<LocalFaceTriggerDetector | null>(null);
      const streamRef = useRef<MediaStream | null>(null);

      const stableSinceRef = useRef<number | null>(null);
      const firstFaceSeenRef = useRef<number | null>(null);
      const lastFaceCenterRef = useRef<{ x: number; y: number } | null>(null);
      const lastDetectTickRef = useRef<number>(0);
      const triggerSentRef = useRef<boolean>(false);
      const timeoutFiredRef = useRef<boolean>(false);

      const [cameraStatus, setCameraStatus] = useState<CameraStatus>("connecting");
      const [cameraError, setCameraError] = useState<string | null>(null);
      const [detectorStatus, setDetectorStatus] = useState<DetectorStatus>("loading");
      const [detectorError, setDetectorError] = useState<string | null>(null);
      const [stabilityProgress, setStabilityProgress] = useState<number>(0);
      const [guideHint, setGuideHint] = useState<string>(
        "Berdiri di depan kamera dan posisikan wajah di dalam bingkai"
      );
      const [clockText, setClockText] = useState<string>(() =>
        formatWitaClock(new Date())
      );

      const resetTracking = useCallback(() => {
        stableSinceRef.current = null;
        firstFaceSeenRef.current = null;
        lastFaceCenterRef.current = null;
        triggerSentRef.current = false;
        timeoutFiredRef.current = false;
        setStabilityProgress(0);
        setGuideHint("Berdiri di depan kamera dan posisikan wajah di dalam bingkai");
      }, []);

            useEffect(() => {
              if (!isPaused && !isScanning && !showNisnFallback) {
                resetTracking();
              }
    }, [isPaused, isScanning, showNisnFallback, resetTracking]);

      useEffect(() => {
        const timer = window.setInterval(() => {
          setClockText(formatWitaClock(new Date()));
        }, 1000);
        return () => window.clearInterval(timer);
      }, []);

        const startCamera = useCallback(async () => {
          setCameraStatus("connecting");
          setCameraError(null);

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("error");
      setCameraError(
        "Browser tidak mendukung akses kamera atau koneksi belum menggunakan HTTPS."
      );
      return;
    }

          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
            streamRef.current = stream;

            const video = videoRef.current;
            if (video) {
              video.srcObject = stream;
              await video.play();
            }
          setCameraStatus("active");
        } catch {
          setCameraStatus("error");
          setCameraError(
            "Izin kamera ditolak atau perangkat kamera tidak ditemukan. Gunakan tombol Input NISN atau hubungi Guru Piket."
          );
        }
      }, []);

    useEffect(() => {
      void startCamera();
      return () => {
        if (streamRef.current) {
          for (const track of streamRef.current.getTracks()) {
            track.stop();
          }
          streamRef.current = null;
        }
  };
}, [startCamera]);

useEffect(() => {
  let cancelled = false;
  const detector = new LocalFaceTriggerDetector();
  detectorRef.current = detector;

    detector
      .init()
      .then(() => {
        if (!cancelled) {
          setDetectorStatus("ready");
          setDetectorError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetectorStatus("error");
          setDetectorError(
            "Model deteksi lokal di public/models/ belum siap. Jalankan npm run setup:models di apps/kiosk."
          );
        }
      });

    return () => {
      cancelled = true;
      detector.close();
      detectorRef.current = null;
    };
  }, []);

  const captureFrameBlob = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

  const scale = Math.min(1, MAX_CAPTURE_WIDTH / video.videoWidth);
  const targetW = Math.max(1, Math.round(video.videoWidth * scale));
  const targetH = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.width = targetW;
  canvas.height = targetH;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.88);
    });
  }, []);

      useImperativeHandle(
        ref,
        () => ({
          captureSnapshot: captureFrameBlob,
        }),
        [captureFrameBlob]
      );

      useEffect(() => {
        if (
          cameraStatus !== "active" ||
          detectorStatus !== "ready" ||
          isPaused ||
          showNisnFallback
        ) {
          return;
        }

          let rafId = 0;
          let disposed = false;

            const tick = (nowMs: number) => {
              if (disposed) {
                return;
              }

                  if (nowMs - lastDetectTickRef.current >= DETECT_INTERVAL_MS) {
                    lastDetectTickRef.current = nowMs;

                    const video = videoRef.current;
                    const detector = detectorRef.current;
                    if (video && detector && video.readyState >= 2) {
                      if (
                        firstFaceSeenRef.current !== null &&
                        !timeoutFiredRef.current &&
                        nowMs - firstFaceSeenRef.current >= RECOGNITION_TIMEOUT_MS
                      ) {
                        timeoutFiredRef.current = true;
                        onRecognitionTimeout();
                        return;
                      }

                      if (!isScanning && !triggerSentRef.current) {
                        const face = detector.detectPrimaryFace(video, nowMs);
                        if (
                          face &&
                          isFaceCenteredAndSized(face, video.videoWidth, video.videoHeight)
                        ) {
                          if (firstFaceSeenRef.current === null) {
                            firstFaceSeenRef.current = nowMs;
                          }

                          const centerX = face.originX + face.width / 2;
                          const centerY = face.originY + face.height / 2;
                          const prevCenter = lastFaceCenterRef.current;
                          const maxJitterPx = video.videoWidth * 0.06;

                          const isSteady =
                            prevCenter !== null &&
                            Math.hypot(centerX - prevCenter.x, centerY - prevCenter.y) <=
                            maxJitterPx;

                          lastFaceCenterRef.current = { x: centerX, y: centerY };

                            if (!isSteady || stableSinceRef.current === null) {
                              stableSinceRef.current = nowMs;
                            }

                            const elapsed = nowMs - stableSinceRef.current;
                            const pct = Math.min(
                              100,
                              Math.round((elapsed / STABLE_DURATION_MS) * 100)
                            );
                            setStabilityProgress(pct);
                            setGuideHint("Wajah terdeteksi — tahan posisi sejenak...");

                            if (elapsed >= STABLE_DURATION_MS) {
                              triggerSentRef.current = true;
                              setStabilityProgress(100);
                              setGuideHint("Memverifikasi wajah ke server gerbang...");
                              void captureFrameBlob().then((blob) => {
                                if (disposed) {
                                  return;
                                }
                                if (blob) {
                                  onStableFrame(blob);
                                } else {
                                  triggerSentRef.current = false;
                                }
                              });
                            }
                          } else if (face) {
                            stableSinceRef.current = null;
                            lastFaceCenterRef.current = null;
                            setStabilityProgress(0);
                            setGuideHint("Dekatkan dan posisikan wajah tepat di tengah bingkai");
                          } else {
                            stableSinceRef.current = null;
                            firstFaceSeenRef.current = null;
                            lastFaceCenterRef.current = null;
                            setStabilityProgress(0);
                            setGuideHint(
                              "Berdiri di depan kamera dan posisikan wajah di dalam bingkai"
                            );
                          }
                        }
                      }
                    }

                  rafId = window.requestAnimationFrame(tick);
                };

                rafId = window.requestAnimationFrame(tick);
              return () => {
                disposed = true;
                window.cancelAnimationFrame(rafId);
              };
            }, [
              cameraStatus,
              detectorStatus,
              isPaused,
              isScanning,
              showNisnFallback,
              captureFrameBlob,
              onStableFrame,
              onRecognitionTimeout,
            ]);

const frameBorderClass = isScanning
  ? "border-cyan-400 shadow-[0_0_50px_rgba(34,211,238,0.45)]"
  : stabilityProgress > 0
    ? "border-emerald-400 shadow-[0_0_50px_rgba(52,211,153,0.45)]"
    : "border-white/75 shadow-[0_0_30px_rgba(15,23,42,0.75)]";

return (
  <div
    className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-white"
    onPointerDown={unlockAudioContext}
  >
    <video
      ref={videoRef}
      playsInline
      muted
      autoPlay
      className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
    />
    <canvas ref={canvasRef} className="hidden" />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/20 to-slate-950/90" />

      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-8">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-emerald-400">
            SMAN 3 Bontang
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Kiosk Akses Gerbang
          </h1>
        </div>

                    < div className="flex items-center gap-3 sm:gap-4">
                <div className="flex items-center gap-2.5 rounded-full border border-white/20 bg-slate-900/85 px-4 py-2 text-sm font-semibold backdrop-blur-sm">
                  <span
                    className={`h-3 w-3 rounded-full ${cameraStatus === "active"
                        ? "animate-pulse bg-emerald-400"
                        : cameraStatus === "connecting"
                          ? "animate-pulse bg-amber-400"
                          : "bg-red-500"
                      }`}
                  />
                  <span>
                    {cameraStatus === "active"
                      ? "Kamera Aktif"
                      : cameraStatus === "connecting"
                ? "Menghubungkan Kamera..."
                    : "Kamera Bermasalah"}
              </span>
            </div>

              <div className="rounded-2xl border border-white/20 bg-slate-900/85 px-4 py-2 font-mono text-lg font-bold tracking-wider text-white backdrop-blur-sm sm:text-xl">
                {clockText}{" "}
                <span className="text-xs font-semibold text-slate-300">WITA</span>
              </div>
            </div>
      </header>

        <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
                {cameraStatus === "error" ? (
                  <div className="max-w-xl rounded-3xl border-2 border-red-400/70 bg-slate-950/90 p-8 text-center shadow-2xl">
                    <h2 className="text-3xl font-extrabold text-red-400">
                      Kamera Tidak Tersedia
                    </h2>
                    <p className="mt-3 text-lg text-slate-200">{cameraError}</p>
                    <div className="mt-6 flex flex-wrap justify-center gap-4">
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="rounded-2xl bg-white px-7 py-4 text-xl font-bold text-slate-950 active:scale-95"
                      >
                        Aktifkan Ulang Kamera
                      </button>
                      <button
                        type="button"
                        onClick={onOpenNisnFallback}
                        className="rounded-2xl bg-amber-400 px-8 py-4 text-xl font-extrabold text-slate-950 active:scale-95"
                      >
                        Input NISN
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div
                      className={`relative h-72 w-60 rounded-[3rem] border-4 transition-all duration-150 sm:h-96 sm:w-76 ${frameBorderClass}`}
                    >
                <span className="absolute -top-1 -left-1 h-10 w-10 rounded-tl-[2.5rem] border-t-[6px] border-l-[6px] border-emerald-400" />
                <span className="absolute -top-1 -right-1 h-10 w-10 rounded-tr-[2.5rem] border-t-[6px] border-r-[6px] border-emerald-400" />
                <span className="absolute -bottom-1 -left-1 h-10 w-10 rounded-bl-[2.5rem] border-b-[6px] border-l-[6px] border-emerald-400" />
                <span className="absolute -bottom-1 -right-1 h-10 w-10 rounded-br-[2.5rem] border-b-[6px] border-r-[6px] border-emerald-400" />

                {isScanning && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-[2.75rem] bg-slate-950/35">
                    <div className="h-14 w-14 animate-spin rounded-full border-4 border-cyan-300 border-t-transparent" />
                  </div>
                )}
              </div>

              <div className="mt-6 w-72 overflow-hidden rounded-full bg-slate-800/90 p-1 sm:w-88">
                <div
                  className={`h-3 rounded-full transition-all duration-100 ${isScanning ? "bg-cyan-400" : "bg-emerald-400"
                    }`}
                  style={{ width: `${isScanning ? 100 : stabilityProgress}%` }}
                />
              </div>
            </div>
          )}
          </main>

          <footer className="relative z-10 px-6 pb-8 sm:px-10">
            {detectorStatus === "error" && detectorError && (
              <div className="mx-auto mb-4 max-w-2xl rounded-2xl border border-amber-400/70 bg-amber-950/85 px-5 py-3 text-center text-base font-medium text-amber-200">
                {detectorError}
              </div>
          )}

                {showNisnFallback ? (
                  <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 rounded-3xl border-2 border-amber-400/80 bg-slate-950/90 p-6 text-center shadow-2xl backdrop-blur-md">
                    <p className="text-xl font-bold text-amber-300 sm:text-2xl">
                      Wajah belum dikenali. Gunakan jalur cadangan di bawah ini:
                    </p>
                      <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
                        <button
                          type="button"
                          onClick={onOpenNisnFallback}
                          className="min-h-18 flex-1 rounded-2xl bg-amber-400 px-8 py-4 text-2xl font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-95 sm:max-w-sm sm:text-3xl"
                        >
                          Input NISN
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetTracking();
                            onResetScan();
                          }}
                          className="min-h-18 rounded-2xl border-2 border-white/40 bg-slate-900 px-7 py-4 text-xl font-bold text-white transition hover:bg-slate-800 active:scale-95"
                        >
                          Pindai Ulang
                        </button>
                      </div>
                    </div>
        ) : (
        <div className="mx-auto max-w-2xl rounded-3xl border border-white/20 bg-slate-950/80 px-6 py-4 text-center backdrop-blur-md">
          <p className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            {isScanning
              ? "Memeriksa keaslian dan mengenali wajah..."
              : detectorStatus === "loading"
                ? "Menyiapkan detektor wajah lokal..."
                : guideHint}
          </p>
        </div>
          )}
      </footer>
    </div>
    );
  }
    );

    export default CameraViewport;
