const MUTE_KEY = "unmasked.muted";

let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
})();

function ensureCtx(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // ignore storage errors
  }
  return muted;
}

function beep(
  freq: number,
  durationMs: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08,
  delayMs = 0,
): void {
  const c = ensureCtx();
  if (!c) return;
  const t0 = c.currentTime + delayMs / 1000;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationMs / 1000);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + durationMs / 1000 + 0.02);
}

export function playPhaseChange(): void {
  beep(280, 120, "triangle", 0.07, 0);
  beep(420, 160, "triangle", 0.07, 90);
}

export function playHeartbeat(): void {
  beep(72, 95, "sine", 0.14, 0);
  beep(64, 110, "sine", 0.1, 145);
}

export function playPoint(): void {
  beep(520, 80, "square", 0.04, 0);
}

export function playWhisper(): void {
  beep(660, 90, "sine", 0.05, 0);
  beep(880, 120, "sine", 0.04, 70);
}

export function playPower(): void {
  beep(320, 100, "sawtooth", 0.045, 0);
  beep(540, 140, "triangle", 0.06, 80);
  beep(760, 190, "sine", 0.06, 170);
}

export function playReveal(humansWin: boolean): void {
  if (humansWin) {
    beep(392, 160, "triangle", 0.08, 0);
    beep(523.25, 180, "triangle", 0.08, 120);
    beep(659.25, 320, "triangle", 0.09, 250);
  } else {
    beep(220, 220, "sawtooth", 0.06, 0);
    beep(185, 240, "sawtooth", 0.06, 170);
    beep(130, 380, "sawtooth", 0.07, 340);
  }
}
