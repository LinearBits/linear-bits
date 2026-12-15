import { readStorageJson } from '@/store/persistence/storage';
import { createSyncStore } from '@/store/createSyncStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { closeAudioWhenIdle, getAudioContext, suspendAudioContext } from '@/lib/utils/webAudio';

/**
 * Tiny WebAudio synth for dojo games: short pentatonic blips on actions,
 * an arpeggio on success. All calls are safe no-ops when audio is muted,
 * unavailable, or blocked — never throw from a keypress handler.
 */

const muteStore = createSyncStore<boolean>(STORAGE_KEYS.DOJO_MUTED, () =>
  readStorageJson(STORAGE_KEYS.DOJO_MUTED, false),
);

export function setDojoMuted(muted: boolean) {
  muteStore.set(muted);
}

export function useDojoMuted(): boolean {
  return muteStore.use();
}

/**
 * Park the audio clock once the dojo closes. The context is kept so reopening
 * does not rebuild it, and the next note resumes it.
 */
export function suspendDojoAudio(): void {
  suspendAudioContext();
}

/** C-major pentatonic across two octaves — any step sequence sounds musical. */
const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

function blip(freq: number, at: number, duration: number, gainPeak: number, type: OscillatorType) {
  const ac = getAudioContext();
  if (!ac) return;
  let osc: OscillatorNode | undefined;
  let gain: GainNode | undefined;
  try {
    osc = ac.createOscillator();
    gain = ac.createGain();
    const t0 = ac.currentTime + at;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(ac.destination);
    const source = osc;
    const envelope = gain;
    // A stopped oscillator is never reused; detach the pair so the graph does
    // not grow by two nodes per note for the rest of the session.
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
    };
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  } catch {
    osc?.disconnect();
    gain?.disconnect();
  } finally {
    closeAudioWhenIdle(ac, (at + duration + 0.02) * 1_000);
  }
}

/** Play the pentatonic note for a step index (wraps past the scale). */
export function playDojoTone(step: number, opts?: { duration?: number }) {
  if (muteStore.get()) return;
  const freq =
    PENTATONIC_HZ[((step % PENTATONIC_HZ.length) + PENTATONIC_HZ.length) % PENTATONIC_HZ.length]!;
  blip(freq, 0, opts?.duration ?? 0.22, 0.08, 'triangle');
}

/** Replay a melody of step indices, evenly spaced. */
export function playDojoMelody(steps: number[], noteGapSeconds = 0.16) {
  if (muteStore.get()) return;
  steps.forEach((step, i) => {
    const freq =
      PENTATONIC_HZ[((step % PENTATONIC_HZ.length) + PENTATONIC_HZ.length) % PENTATONIC_HZ.length]!;
    blip(freq, i * noteGapSeconds, 0.2, 0.07, 'triangle');
  });
}

/** Rising arpeggio for level completion. */
export function playDojoSuccess() {
  if (muteStore.get()) return;
  [0, 2, 4, 7].forEach((step, i) => blip(PENTATONIC_HZ[step]!, i * 0.09, 0.28, 0.07, 'triangle'));
}

/** Grand victory fanfare for completing all levels or achieving mastery par. */
export function playDojoFanfare() {
  if (muteStore.get()) return;
  [0, 2, 4, 7, 9].forEach((step, i) =>
    blip(PENTATONIC_HZ[step]!, i * 0.08, 0.45, 0.09, 'triangle'),
  );
}

/** Crisp mechanical keycap click. */
export function playDojoClick() {
  if (muteStore.get()) return;
  const ac = getAudioContext();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const t0 = ac.currentTime;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1200, t0);
    osc.frequency.exponentialRampToValueAtTime(300, t0 + 0.025);
    gain.gain.setValueAtTime(0.06, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
    osc.connect(gain).connect(ac.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t0);
    osc.stop(t0 + 0.03);
    closeAudioWhenIdle(ac, 30);
  } catch {
    // safe fallback
  }
}

/** High-tech frequency sweep for halving or cutting. */
export function playDojoBisect() {
  if (muteStore.get()) return;
  const ac = getAudioContext();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const t0 = ac.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t0);
    osc.frequency.exponentialRampToValueAtTime(220, t0 + 0.12);
    gain.gain.setValueAtTime(0.08, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    osc.connect(gain).connect(ac.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t0);
    osc.stop(t0 + 0.13);
    closeAudioWhenIdle(ac, 130);
  } catch {
    // safe fallback
  }
}

/** Rapid double-chirp for pointer or element swap. */
export function playDojoSwap() {
  if (muteStore.get()) return;
  blip(440, 0, 0.08, 0.07, 'triangle');
  blip(659.25, 0.05, 0.1, 0.07, 'triangle');
}

/** Soft low thud for an invalid action. */
export function playDojoError() {
  if (muteStore.get()) return;
  blip(110, 0, 0.16, 0.06, 'square');
}
