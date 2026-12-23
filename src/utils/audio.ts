let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Call inside a direct user click/touch handler so iOS Safari unlocks Web Audio.
 */
export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    // Silent 1-sample unlock pulse
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore audio context errors silently
  }
}

function playTone(
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.28,
  waveType: OscillatorType = "triangle"
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = waveType;
    osc.frequency.setValueAtTime(frequency, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.setValueAtTime(gainPeak, now + Math.max(0.02, durationSec - 0.03));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore errors when audio output is unavailable
  }
}

/**
 * Distinct 3-pulse alarm for rest timer completion (삐-삐-삐).
 */
export function playRestCompleteBeep(): void {
  playTone(880, 0, 0.16, 0.34, "triangle");
  playTone(880, 0.24, 0.16, 0.34, "triangle");
  playTone(1174.66, 0.48, 0.36, 0.38, "triangle");
}

/**
 * Short crisp countdown tick at 3, 2, 1 seconds remaining.
 */
export function playCountdownTick(): void {
  playTone(660, 0, 0.09, 0.22, "sine");
}

/**
 * High energetic beep when entering Tabata Work phase.
 */
export function playWorkStartBeep(): void {
  playTone(1046.5, 0, 0.22, 0.36, "triangle");
  playTone(1318.5, 0.18, 0.24, 0.32, "triangle");
}

/**
 * Calm clear tone when entering Tabata Rest phase.
 */
export function playRestStartBeep(): void {
  playTone(587.33, 0, 0.22, 0.28, "sine");
  playTone(440, 0.18, 0.22, 0.24, "sine");
}

/**
 * Completion chord when all Tabata sets finish.
 */
export function playTabataCompleteBeep(): void {
  playTone(880, 0, 0.14, 0.32, "triangle");
  playTone(1108.73, 0.16, 0.14, 0.32, "triangle");
  playTone(1318.51, 0.32, 0.42, 0.36, "triangle");
}

/**
 * Safe vibration trigger for supported devices (e.g., Android Chrome).
 * Silently ignored on unsupported browsers like iOS Safari.
 */
export function triggerVibration(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Silently ignore unsupported devices
  }
}
