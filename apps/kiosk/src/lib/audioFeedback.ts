/**
 * Generator umpan balik suara ringan berbasis Web Audio API (tanpa dependensi file eksternal).
 * Aman bila browser membatasi autoplay sebelum interaksi pertama.
 */

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === "suspended") {
    void sharedAudioContext.resume().catch(() => undefined);
  }
  return sharedAudioContext;
}

function playSequence(
  notes: ReadonlyArray<{
    freq: number;
    startOffsetSec: number;
    durationSec: number;
    type: OscillatorType;
    gain: number;
  }>
): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  const now = ctx.currentTime;
  for (const note of notes) {
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.type = note.type;
    oscillator.frequency.setValueAtTime(note.freq, now + note.startOffsetSec);

    gainNode.gain.setValueAtTime(0.0001, now + note.startOffsetSec);
    gainNode.gain.exponentialRampToValueAtTime(
      note.gain,
      now + note.startOffsetSec + 0.02
    );
    gainNode.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.startOffsetSec + note.durationSec
    );

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.start(now + note.startOffsetSec);
    oscillator.stop(now + note.startOffsetSec + note.durationSec + 0.02);
  }
}

export function unlockAudioContext(): void {
  getAudioContext();
}

export function playSuccessTone(): void {
  playSequence([
    { freq: 587.33, startOffsetSec: 0, durationSec: 0.14, type: "sine", gain: 0.22 },
    { freq: 880.0, startOffsetSec: 0.13, durationSec: 0.26, type: "sine", gain: 0.25 },
  ]);
}

export function playLateWarningTone(): void {
  playSequence([
    { freq: 440.0, startOffsetSec: 0, durationSec: 0.18, type: "triangle", gain: 0.24 },
    { freq: 349.23, startOffsetSec: 0.2, durationSec: 0.28, type: "triangle", gain: 0.24 },
  ]);
}

export function playSpoofAlertTone(): void {
  playSequence([
    { freq: 260.0, startOffsetSec: 0, durationSec: 0.16, type: "sawtooth", gain: 0.2 },
    { freq: 220.0, startOffsetSec: 0.2, durationSec: 0.16, type: "sawtooth", gain: 0.2 },
    { freq: 185.0, startOffsetSec: 0.4, durationSec: 0.28, type: "sawtooth", gain: 0.22 },
  ]);
}
