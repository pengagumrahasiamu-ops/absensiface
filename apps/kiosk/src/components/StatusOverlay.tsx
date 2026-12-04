import { useEffect, useState } from "react";

export type StatusOverlayVariant =
  | "on_time"
  | "already_recorded"
  | "already_excused"
  | "late"
  | "spoofing"
  | "nisn_not_found"
  | "error";

export interface StatusOverlayProps {
  variant: StatusOverlayVariant;
  title: string;
  studentName?: string | null;
  message: string;
  jamMasuk?: string | null;
  menitTerlambat?: number | null;
  autoResetSeconds: number;
  onDismiss: () => void;
}

const VARIANT_STYLES: Record<
  StatusOverlayVariant,
  {
    bgClass: string;
    badgeClass: string;
    badgeLabel: string;
  }
> = {
  on_time: {
    bgClass: "bg-emerald-600 text-white",
    badgeClass: "bg-white/20 text-white",
    badgeLabel: "HADIR TEPAT WAKTU",
  },
  already_recorded: {
    bgClass: "bg-emerald-700 text-white",
    badgeClass: "bg-white/20 text-white",
    badgeLabel: "SUDAH TERCATAT HADIR",
  },
  already_excused: {
    bgClass: "bg-amber-600 text-white",
    badgeClass: "bg-slate-950/45 text-amber-100",
    badgeLabel: "TERCATAT SAKIT / IZIN",
  },
  late: {
    bgClass: "bg-red-600 text-white",
    badgeClass: "bg-slate-950/35 text-white",
    badgeLabel: "TERLAMBAT",
  },
  spoofing: {
    bgClass: "bg-red-700 text-white",
    badgeClass: "bg-slate-950/50 text-amber-200",
    badgeLabel: "PERINGATAN ANTI-SPOOFING",
  },
  nisn_not_found: {
    bgClass: "bg-amber-600 text-white",
    badgeClass: "bg-slate-950/40 text-white",
    badgeLabel: "NISN TIDAK DITEMUKAN",
  },
  error: {
    bgClass: "bg-amber-600 text-white",
    badgeClass: "bg-slate-950/35 text-white",
    badgeLabel: "INFORMASI GERBANG",
  },
};

function StatusIcon({ variant }: { variant: StatusOverlayVariant }) {
  if (variant === "on_time" || variant === "already_recorded") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-24 w-24 sm:h-28 sm:w-28"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="m8.5 12.5 2.5 2.5 4.8-5.2" />
      </svg>
    );
  }

  if (variant === "spoofing") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-24 w-24 sm:h-28 sm:w-28"
        aria-hidden="true"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
        <path d="m9.5 9.5 5 5" />
        <path d="m14.5 9.5-5 5" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-24 w-24 sm:h-28 sm:w-28"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/**
 * Layar umpan balik penuh kontras tinggi (hijau / merah).
 * Saat `variant === "spoofing"`, tombol Input NISN WAJIB diblokir (tidak pernah dirender)
 * dan siswa diarahkan menghadap Guru Piket sesuai AGENTS.md §4B.
 */
export default function StatusOverlay({
  variant,
  title,
  studentName,
  message,
  jamMasuk,
  menitTerlambat,
  autoResetSeconds,
  onDismiss,
}: StatusOverlayProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    Math.max(1, Math.ceil(autoResetSeconds))
  );

  useEffect(() => {
    setRemainingSeconds(Math.max(1, Math.ceil(autoResetSeconds)));
    const timeoutId = window.setTimeout(onDismiss, autoResetSeconds * 1000);
    const intervalId = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [autoResetSeconds, onDismiss]);

  const style = VARIANT_STYLES[variant];

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-8 py-12 text-center ${style.bgClass}`}
    >
      <div className="flex flex-col items-center gap-3">
        <span
          className={`rounded-full px-6 py-2 text-base font-extrabold tracking-[0.2em] ${style.badgeClass}`}
        >
          {style.badgeLabel}
        </span>
      </div>

      <div className="flex max-w-4xl flex-col items-center">
        <StatusIcon variant={variant} />

        {studentName ? (
          <h2 className="mt-6 text-5xl font-black tracking-tight sm:text-7xl">
            {studentName}
          </h2>
        ) : (
          <h2 className="mt-6 text-4xl font-black tracking-tight sm:text-6xl">
            {title}
          </h2>
        )}

        {studentName && (
          <p className="mt-3 text-2xl font-bold text-white/95 sm:text-4xl">
            {title}
          </p>
        )}

        {variant === "late" && typeof menitTerlambat === "number" && menitTerlambat > 0 && (
          <div className="mt-5 rounded-2xl bg-slate-950/35 px-7 py-3 text-2xl font-extrabold sm:text-3xl">
            Terlambat {menitTerlambat} menit
          </div>
        )}

        {jamMasuk && (
          <p className="mt-4 font-mono text-2xl font-bold tracking-wider text-white/90 sm:text-3xl">
            Jam Masuk: {jamMasuk.slice(0, 5)} WITA
          </p>
        )}

        <p className="mt-6 max-w-3xl text-xl font-semibold leading-relaxed text-white/95 sm:text-2xl">
          {message}
        </p>

        {variant === "spoofing" && (
          <div className="mt-7 rounded-2xl border-2 border-white/60 bg-slate-950/45 px-8 py-5 text-xl font-extrabold sm:text-2xl">
            Jalur Input NISN Diblokir — Silakan Menghadap Guru Piket
          </div>
        )}

        {variant === "already_excused" && (
          <div className="mt-7 rounded-2xl border-2 border-white/75 bg-slate-950/40 px-8 py-5 text-xl font-black sm:text-2xl">
            Silakan Menuju Guru Piket untuk Koreksi Status
          </div>
        )}

        {variant === "nisn_not_found" && (
          <div className="mt-7 rounded-2xl border-2 border-white/70 bg-slate-950/40 px-8 py-5 text-2xl font-black sm:text-3xl">
            Silakan menuju Guru Piket
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-4">
        <p className="text-lg font-semibold text-white/90">
          Kembali ke layar scan otomatis dalam {remainingSeconds} detik...
        </p>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-2xl bg-white/20 px-8 py-3 text-lg font-bold text-white backdrop-blur-sm transition hover:bg-white/30 active:scale-95"
        >
          Siswa Berikutnya
        </button>
      </div>
    </div>
  );
}
