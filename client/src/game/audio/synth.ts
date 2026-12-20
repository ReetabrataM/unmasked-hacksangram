import { isMuted } from "../../utils/sound";

let audioCtx: AudioContext | null = null;
let droneOsc: OscillatorNode | null = null;
let droneGain: GainNode | null = null;
let lastStepAt = 0;

function getCtx(): AudioContext | null {
  if (isMuted() || typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) audioCtx = new AudioCtor();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio(): void {
  getCtx();
}

export function playFootstep(surface: "marble" | "wood" | "stone" | "carpet" = "marble"): void {
  const now = performance.now();
  if (now - lastStepAt < 340) return; // ~0.35s cadence
  lastStepAt = now;

  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  const freq =
    surface === "marble"
      ? 180 + Math.random() * 40
      : surface === "wood"
        ? 110 + Math.random() * 25
        : surface === "stone"
          ? 145 + Math.random() * 35
          : 82 + Math.random() * 14;
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.055);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.04, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.075);
}

export function playMidnightBell(): void {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  // Resonant brass bell harmonics
  const partials = [
    { f: 293.66, g: 0.16, d: 2.2 },
    { f: 587.33, g: 0.1, d: 1.8 },
    { f: 880.0, g: 0.06, d: 1.4 },
    { f: 1174.66, g: 0.04, d: 1.1 },
  ];
  for (const p of partials) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(p.f, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(p.g, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + p.d);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + p.d + 0.05);
  }
}

export function playErrandChime(): void {
  const c = getCtx();
  if (!c) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    const t = c.currentTime + idx * 0.075;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

export function playVoteStamp(): void {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.11, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.16);
}

export function playUnmaskingSting(wasAI: boolean): void {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  const freqs = wasAI ? [196, 261.63, 392, 523.25] : [185, 174.61, 130.81];
  freqs.forEach((f, idx) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = wasAI ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(f, t + idx * 0.09);
    gain.gain.setValueAtTime(0.0001, t + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.09, t + idx * 0.09 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.09 + 0.65);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t + idx * 0.09);
    osc.stop(t + idx * 0.09 + 0.7);
  });
}

export function startAmbientDrone(): void {
  const c = getCtx();
  if (!c || droneOsc) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(55, c.currentTime);
  gain.gain.setValueAtTime(0.0001, c.currentTime);
  gain.gain.linearRampToValueAtTime(0.022, c.currentTime + 1.5);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start();
  droneOsc = osc;
  droneGain = gain;
}

export function stopAmbientDrone(): void {
  if (!droneOsc || !droneGain || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    droneGain.gain.cancelScheduledValues(t);
    droneGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    droneOsc.stop(t + 0.45);
  } catch {
    // ignore stop race
  }
  droneOsc = null;
  droneGain = null;
}
