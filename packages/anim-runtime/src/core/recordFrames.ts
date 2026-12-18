import type { Frame, ProblemPlugin } from './types';
import { estimateRetainedBytes } from './retainedBytes';

export const MAX_EFFECT_FRAMES = 5_000;
export const MAX_ACTIVE_RECORDING_BYTES = 64 * 1024 * 1024;

function assertActiveRecordingFits(frames: readonly Frame<any>[]): void {
  const count = Math.min(frames.length, MAX_EFFECT_FRAMES);
  let bytes = count * 8;
  for (let i = 0; i < count; i += 1) {
    if (bytes >= MAX_ACTIVE_RECORDING_BYTES) {
      throw new Error('The preview exceeds the 64 MiB memory limit. Reduce the input size.');
    }
    // Each frame is cloned before playback, so a recorder that reuses one object
    // still pays for every copy.
    bytes += estimateRetainedBytes(frames[i], MAX_ACTIVE_RECORDING_BYTES - bytes);
    if (bytes > MAX_ACTIVE_RECORDING_BYTES) {
      throw new Error('The preview exceeds the 64 MiB memory limit. Reduce the input size.');
    }
  }
}

/**
 * Deep-copies a recorded state so later in-place mutation by the simulator
 * cannot rewrite it. Falls back to a shallow copy for uncloneable values.
 */
export function snapshotState<S>(state: S): S {
  try {
    return structuredClone(state);
  } catch {
    return state != null && typeof state === 'object'
      ? Array.isArray(state)
        ? ([...state] as S)
        : ({ ...(state as object) } as S)
      : state;
  }
}

// Detaches playback from the plugin's returned array. This cannot recover
// per-step history from a recorder that pushed one shared mutable object for
// every step: such recorders must snapshot at emit time (createRecorder does).
function snapshotFrame<S>(frame: Frame<S>): Frame<S> {
  return { ...frame, move: { ...frame.move }, state: snapshotState(frame.state) };
}

export function recordBoundedFrames<I, S>(plugin: ProblemPlugin<I, S>, input: I): Frame<S>[] {
  const frames: unknown = plugin.record(input);
  if (!Array.isArray(frames)) {
    throw new TypeError(
      `Plugin "${plugin.meta?.id ?? 'unknown'}" record() must return an array of frames, got ${
        frames === null ? 'null' : typeof frames
      }.`,
    );
  }
  if (frames.length === 0) return [];
  const count = Math.min(frames.length, MAX_EFFECT_FRAMES);
  for (let index = 0; index < count; index++) {
    const frame = frames[index];
    if (
      !frame ||
      typeof frame !== 'object' ||
      !('state' in frame) ||
      typeof frame.move?.type !== 'string'
    ) {
      throw new TypeError(
        `Plugin "${plugin.meta?.id ?? 'unknown'}" returned an invalid frame at index ${index}.`,
      );
    }
  }
  assertActiveRecordingFits(frames as Frame<S>[]);
  const out = new Array<Frame<S>>(count);
  for (let i = 0; i < count; i++) {
    out[i] = snapshotFrame(frames[i] as Frame<S>);
  }
  return out;
}
