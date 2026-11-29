import { useState } from "react";
import { unlockAudioContext } from "../lib/audioFeedback";

export interface NisnKeypadProps {
  isSubmitting: boolean;
  errorHint: string | null;
  onSubmitNisn: (nisn: string) => void;
  onCancel: () => void;
}

const MIN_NISN_LENGTH = 4;
const MAX_NISN_LENGTH = 20;
const KEYPAD_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

/**
 * Papan angka layar sentuh besar (0-9, Hapus, Kirim) tanpa keyboard fisik.
 * Kamera tetap aktif di belakang untuk menjepret 1 frame bukti saat Kirim ditekan.
 */
export default function NisnKeypad({
  isSubmitting,
  errorHint,
  onSubmitNisn,
  onCancel,
}: NisnKeypadProps) {
  const [nisn, setNisn] = useState<string>("");

  const handleDigit = (digit: string) => {
    unlockAudioContext();
    if (isSubmitting) {
      return;
    }
    setNisn((prev) => (prev.length < MAX_NISN_LENGTH ? `${prev}${digit}` : prev));
  };

  const handleBackspace = () => {
    unlockAudioContext();
    if (isSubmitting) {
      return;
    }
    setNisn((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    unlockAudioContext();
    if (isSubmitting) {
      return;
    }
    setNisn("");
  };

  const canSubmit = !isSubmitting && nisn.length >= MIN_NISN_LENGTH;

  const handleSubmit = () => {
    unlockAudioContext();
    if (!canSubmit) {
      return;
    }
    onSubmitNisn(nisn);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Papan Angka Input NISN"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/92 px-6 py-8 text-white backdrop-blur-md"
    >
      <div className="flex w-full max-w-xl flex-col gap-5 rounded-3xl border-2 border-slate-700 bg-slate-900 p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-amber-400">
              Jalur Cadangan NISN
            </p>
            <h2 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
              Masukkan NISN Anda
            </h2>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="rounded-2xl border-2 border-slate-600 bg-slate-800 px-5 py-3 text-lg font-bold text-slate-100 transition hover:bg-slate-700 active:scale-95 disabled:opacity-50"
          >
            Batal
          </button>
        </div>

        <p className="rounded-2xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-base font-semibold text-emerald-200">
          Hadapkan wajah ke kamera tablet. Foto bukti akan dijepret otomatis saat
          Anda menekan tombol <span className="font-extrabold text-white">Kirim</span>.
        </p>

        {/* Tampilan angka NISN read-only (tidak memicu keyboard virtual OS) */}
        <div
          aria-live="polite"
          className="flex min-h-20 items-center justify-between rounded-2xl border-2 border-amber-400/70 bg-slate-950 px-6 py-4"
        >
          <span
            className={`font-mono text-3xl font-black tracking-[0.18em] sm:text-4xl ${
              nisn ? "text-white" : "text-slate-500"
            }`}
          >
            {nisn || "Ketik angka NISN"}
          </span>
          {nisn && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleClear}
              className="rounded-xl bg-slate-800 px-4 py-2 text-base font-bold text-slate-200 hover:bg-slate-700 active:scale-95 disabled:opacity-50"
            >
              Reset
            </button>
          )}
        </div>

        {errorHint && (
          <div className="rounded-2xl border border-red-400/70 bg-red-950/70 px-4 py-3 text-center text-base font-bold text-red-200">
            {errorHint}
          </div>
        )}

        {/* Papan Angka 0-9 + Hapus + Kirim */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {KEYPAD_ROWS.flat().map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isSubmitting}
              onClick={() => handleDigit(digit)}
              className="min-h-18 rounded-2xl border border-slate-700 bg-slate-800 text-3xl font-extrabold text-white shadow transition hover:bg-slate-700 active:scale-95 active:bg-slate-600 disabled:opacity-50 sm:min-h-20 sm:text-4xl"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={isSubmitting || nisn.length === 0}
            onClick={handleBackspace}
            className="min-h-18 rounded-2xl border-2 border-red-500/60 bg-red-950/70 text-xl font-extrabold text-red-200 shadow transition hover:bg-red-900/70 active:scale-95 disabled:opacity-40 sm:min-h-20 sm:text-2xl"
          >
            Hapus
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleDigit("0")}
            className="min-h-18 rounded-2xl border border-slate-700 bg-slate-800 text-3xl font-extrabold text-white shadow transition hover:bg-slate-700 active:scale-95 active:bg-slate-600 disabled:opacity-50 sm:min-h-20 sm:text-4xl"
          >
            0
          </button>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="min-h-18 rounded-2xl bg-emerald-500 text-xl font-black text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-95 disabled:bg-slate-700 disabled:text-slate-400 sm:min-h-20 sm:text-2xl"
          >
            {isSubmitting ? "Mengirim..." : "Kirim"}
          </button>
        </div>
      </div>
    </div>
  );
}
