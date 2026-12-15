/**
 * Shared, lazily-created Web Audio context with the Safari `webkitAudioContext`
 * fallback. One AudioContext per document is the recommended pattern, so every
 * in-app sound source (games cues in utils/audio, per-frame tones in
 * useSoundCues) draws from this single instance.
 *
 * Returns null where Web Audio is unavailable (SSR, older browsers, or a
 * construction failure), so callers can no-op safely.
 */
let ctx: AudioContext | null = null;
let idleCloseTimer: ReturnType<typeof setTimeout> | null = null;
const AUDIO_IDLE_MS = 30_000;

type WebAudioWindow = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const audioWindow = window as WebAudioWindow;
    const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx || ctx.state === 'closed') ctx = new Ctor();
    // Browsers start the context suspended until a user gesture, and nothing else
    // resumed it — so every tone was scheduled into a context that never ran and
    // the app was simply silent. Callers reach here from real interactions
    // (keystrokes, game events), which is exactly when resuming is allowed.
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    ctx = null;
    return null;
  }
}

/** Park the shared audio clock; the next tone resumes it. */
export function suspendAudioContext(): void {
  if (ctx?.state === 'running') void ctx.suspend().catch(() => undefined);
}

/** Close the shared context once nothing has played for a while. */
export function closeAudioWhenIdle(audioContext: AudioContext, noteEndsInMs: number): void {
  if (idleCloseTimer !== null) clearTimeout(idleCloseTimer);
  idleCloseTimer = setTimeout(
    () => {
      idleCloseTimer = null;
      if (ctx !== audioContext) return;
      ctx = null;
      try {
        void audioContext.close().catch(() => undefined);
      } catch {
        // Closing is best-effort; a later tone can create a fresh context.
      }
    },
    Math.max(AUDIO_IDLE_MS, noteEndsInMs + 1_000),
  );
}

export function playOneShotTone({
  frequency,
  durationMs,
  type,
  peak,
  delayMs = 0,
  releaseMs = 20,
}: {
  frequency: number;
  durationMs: number;
  type: OscillatorType;
  peak: number;
  delayMs?: number;
  releaseMs?: number;
}): void {
  const audioContext = getAudioContext();
  if (!audioContext) return;

  let oscillator: OscillatorNode | undefined;
  let gain: GainNode | undefined;
  try {
    oscillator = audioContext.createOscillator();
    gain = audioContext.createGain();
    oscillator.type = type;
    const startAt = audioContext.currentTime + delayMs / 1000;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(peak, startAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationMs / 1000);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    const source = oscillator;
    const envelope = gain;
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
      source.onended = null;
    };
    oscillator.start(startAt);
    oscillator.stop(startAt + (durationMs + releaseMs) / 1000);
  } catch {
    oscillator?.disconnect();
    gain?.disconnect();
  }
  closeAudioWhenIdle(audioContext, delayMs + durationMs + releaseMs);
}
