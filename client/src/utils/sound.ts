import { useSettingsStore } from '../store/settingsStore.ts';

let audioCtx: AudioContext | null = null;
let unlocked = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    try {
      audioCtx = new AudioContextCtor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  if (!unlocked) {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      unlocked = true;
    } catch {
      // ignore unlock errors
    }
  }
}

function isEnabled(): boolean {
  try {
    return useSettingsStore.getState().soundEnabled;
  } catch {
    return true;
  }
}

/** Soft refractive glass tick for switching tabs on the capsule dock or nav rail */
export function playGlassTick(): void {
  if (!isEnabled()) return;
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.032);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(2.5, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.042);
  } catch {
    // ignore audio synthesis failures
  }
}

/** Gentle magnetic snap/pop when adding a node or connecting a wire */
export function playSnap(): void {
  if (!isEnabled()) return;
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.075);
  } catch {
    // ignore
  }
}

const NODE_PING_SCALE = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99];

/** Subtle rising electric ping as each node sequentially illuminates */
export function playNodePing(stepIndex = 0): void {
  if (!isEnabled()) return;
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const freq = NODE_PING_SCALE[Math.abs(stepIndex) % NODE_PING_SCALE.length];

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 0.11);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.015, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.17);
    harmonic.stop(now + 0.17);
  } catch {
    // ignore
  }
}

/** Clean warm two-note chime when workflow completes successfully */
export function playSuccessChime(): void {
  if (!isEnabled()) return;
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.28 }, // C5
      { freq: 783.99, delay: 0.085, dur: 0.42 }, // G5
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.linearRampToValueAtTime(0.055, now + n.delay + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.02);
    }
  } catch {
    // ignore
  }
}

/** Soft muted low thud when a node errors */
export function playErrorThud(): void {
  if (!isEnabled()) return;
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.2);
  } catch {
    // ignore
  }
}
