import type { Frame, Tone, Move } from '../core/types';
import { MAX_ACTIVE_RECORDING_BYTES, MAX_EFFECT_FRAMES, snapshotState } from '../core/recordFrames';
import { estimateRetainedBytes } from '../core/retainedBytes';

export interface Recorder<S> {
  /** Append a move frame; partial state merges over the recorder baseline. */
  emit: (type: string, note: string, caption: string, partial?: Partial<S>, tone?: Tone) => void;
  /** Collected frames (same array returned by `frames`). */
  frames: Frame<S>[];
  /** Latest merged state snapshot after the last emit. */
  getState: () => S;
  /** Replace the baseline that subsequent emits merge their partial onto. */
  setState: (next: S) => void;
}

/**
 * Standard frame recorder used by simulators. Each emit merges `partial` into
 * the baseline state snapshot (`makeBaseState()` until `setState` replaces it,
 * plus optional per-recorder merge). Emits do not accumulate: every frame states
 * its own fields, so an omitted field falls back to the baseline rather than to
 * whatever the previous frame happened to set. Each frame's state is a copy
 * taken at emit time, so mutating the baseline afterwards leaves it unchanged.
 */
export function createRecorder<S>(
  makeBaseState: () => S,
  options?: { merge?: (base: S, partial: Partial<S>) => S },
): Recorder<S> {
  const frames: Frame<S>[] = [];
  let makeBaseline = makeBaseState;
  let base = makeBaseState();
  const merge = options?.merge ?? ((b, p) => ({ ...b, ...p }));
  let snapshotBytes = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    partial: Partial<S> = {},
    tone?: Tone,
  ) => {
    base = merge(makeBaseline(), partial);
    const move: Move = { type, note, caption };
    if (tone !== undefined) move.tone = tone;
    // Snapshot now: simulators often mutate the baseline in place between emits.
    // Past the playback limits nothing more is copied: recordBoundedFrames drops
    // frames beyond MAX_EFFECT_FRAMES and refuses a recording over the byte cap,
    // so copies there would only exhaust memory before that refusal.
    if (frames.length >= MAX_EFFECT_FRAMES || snapshotBytes > MAX_ACTIVE_RECORDING_BYTES) {
      frames.push({ move, state: base });
      return;
    }
    const state = snapshotState(base);
    snapshotBytes += estimateRetainedBytes(state, MAX_ACTIVE_RECORDING_BYTES - snapshotBytes + 1);
    frames.push({ move, state });
  };

  return {
    emit,
    frames,
    getState: () => base,
    setState: (next) => {
      base = next;
      makeBaseline = () => next;
    },
  };
}
