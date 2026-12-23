import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Per-runtime, lazily-created Web Audio context with the Safari
 * `webkitAudioContext` fallback. One AudioContext per runtime is the
 * recommended pattern, so every in-app sound source (games cues in
 * utils/audio, per-frame tones in useSoundCues) draws from this instance.
 *
 * Returns null where Web Audio is unavailable (SSR, older browsers, or a
 * construction failure), so callers can no-op safely.
 */
interface AudioRuntimeState {
  ctx: AudioContext | null;
  idleCloseTimer: ReturnType<typeof setTimeout> | null;
}

const AUDIO_RUNTIME_TOKEN = createRuntimeToken<AudioRuntimeState>('webAudio');
const AUDIO_IDLE_MS = 30_000;

type WebAudioWindow = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

function audioState(runtime: AppRuntime = currentAppRuntime()): AudioRuntimeState | null {
  return runtime.get(AUDIO_RUNTIME_TOKEN, () => ({
    ctx: null,
    idleCloseTimer: null,
  }));
}

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const audioWindow = window as WebAudioWindow;
  const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  if (!Ctor) return null;
  return new Ctor();
}

export function getAudioContext(runtime: AppRuntime = currentAppRuntime()): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const state = audioState(runtime);
  try {
    if (!state) {
      const transient = createAudioContext();
      if (transient?.state === 'suspended') void transient.resume().catch(() => undefined);
      return transient;
    }
    if (!state.ctx || state.ctx.state === 'closed') state.ctx = createAudioContext();
    if (!state.ctx) return null;
    // Browsers start the context suspended until a user gesture, and nothing else
    // resumed it — so every tone was scheduled into a context that never ran and
    // the app was simply silent. Callers reach here from real interactions
    // (keystrokes, game events), which is exactly when resuming is allowed.
    if (state.ctx.state === 'suspended') void state.ctx.resume().catch(() => undefined);
    return state.ctx;
  } catch {
    if (state) state.ctx = null;
    return null;
  }
}

/** Park the shared audio clock; the next tone resumes it. */
export function suspendAudioContext(runtime: AppRuntime = currentAppRuntime()): void {
  const state = audioState(runtime);
  if (state?.ctx?.state === 'running') void state.ctx.suspend().catch(() => undefined);
}

/** Close the shared context once nothing has played for a while. */
export function closeAudioWhenIdle(
  audioContext: AudioContext,
  noteEndsInMs: number,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = audioState(runtime);
  const waitMs = Math.max(AUDIO_IDLE_MS, noteEndsInMs + 1_000);
  if (!state) {
    setTimeout(() => {
      try {
        void audioContext.close().catch(() => undefined);
      } catch {
        // Closing is best-effort; a later tone can create a fresh context.
      }
    }, waitMs);
    return;
  }
  if (state.idleCloseTimer !== null) clearTimeout(state.idleCloseTimer);
  state.idleCloseTimer = setTimeout(() => {
    state.idleCloseTimer = null;
    if (state.ctx !== audioContext) return;
    state.ctx = null;
    try {
      void audioContext.close().catch(() => undefined);
    } catch {
      // Closing is best-effort; a later tone can create a fresh context.
    }
  }, waitMs);
}

export function playOneShotTone({
  frequency,
  durationMs,
  type,
  peak,
  delayMs = 0,
  releaseMs = 20,
  runtime,
}: {
  frequency: number;
  durationMs: number;
  type: OscillatorType;
  peak: number;
  delayMs?: number;
  releaseMs?: number;
  runtime?: AppRuntime;
}): void {
  const audioContext = getAudioContext(runtime);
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
  closeAudioWhenIdle(audioContext, delayMs + durationMs + releaseMs, runtime);
}
