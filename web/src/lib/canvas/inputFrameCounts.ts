import { useEffect, useState } from 'react';
import type { ProblemPlugin, SampleInput } from '@linear-anim/runtime/core/types';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { countPluginFrames, recordPluginFrames } from './pluginRecordCache';
import { MAX_EFFECT_FRAMES } from './trace';

/**
 * Per-sample frame counts for a plugin (Examples / Big-O).
 * `null` means the recorder threw. A missing key means that sample has not been
 * recorded yet. `0` is a real empty recording.
 */
export type InputFrameCounts = ReadonlyMap<string, number | null>;

export type ComputeInputFrameCountsOptions = {
  /** When set, only these sample ids are recorded. */
  ids?: ReadonlySet<string>;
};

function countSample<I, S>(
  plugin: ProblemPlugin<I, S>,
  input: SampleInput<I>,
  counts: Map<string, number | null>,
  record: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const id = input.id.trim();
  if (!id) return;
  try {
    if (record) {
      const frames = recordPluginFrames(plugin, input.value, runtime);
      // Bound the count so a pathological recorder can't push an unbounded number into
      // the map (mirrors the player's own MAX_EFFECT_FRAMES clamp).
      counts.set(id, Array.isArray(frames) ? Math.min(frames.length, MAX_EFFECT_FRAMES) : 0);
    } else {
      counts.set(id, countPluginFrames(plugin, input.value, runtime));
    }
  } catch {
    counts.set(id, null);
  }
}

/**
 * Count frames per sample. Reuses a recording the player already cached but
 * never clones or caches one itself — callers only need the length.
 */
export function computeInputFrameCounts<I, S>(
  plugin: ProblemPlugin<I, S>,
  options: ComputeInputFrameCountsOptions = {},
  runtime: AppRuntime = currentAppRuntime(),
): InputFrameCounts {
  const counts = new Map<string, number | null>();
  for (const inp of plugin.inputs) {
    if (options.ids && !options.ids.has(inp.id.trim())) continue;
    countSample(plugin, inp, counts, false, runtime);
  }
  return counts;
}

function primaryInputId<I, S>(
  plugin: ProblemPlugin<I, S>,
  preferredId?: string,
): string | undefined {
  const preferred = preferredId?.trim();
  if (preferred && plugin.inputs.some((input) => input.id.trim() === preferred)) return preferred;
  return plugin.inputs.find((input) => input.id.trim())?.id.trim();
}

/**
 * Record only the active (or first) sample through the player's cache, so
 * whichever consumer runs first records it once for both.
 */
export function computePrimaryInputFrameCounts<I, S>(
  plugin: ProblemPlugin<I, S>,
  preferredId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): InputFrameCounts {
  const id = primaryInputId(plugin, preferredId);
  const counts = new Map<string, number | null>();
  const input = id ? plugin.inputs.find((inp) => inp.id.trim() === id) : undefined;
  if (input) countSample(plugin, input, counts, true, runtime);
  return counts;
}

const EMPTY_INPUT_FRAME_COUNTS: InputFrameCounts = new Map<string, number | null>([]);

const REMAINING_FRAME_COUNT_TIMEOUT_MS = 1000;

type IdleBudget = Pick<IdleDeadline, 'timeRemaining'>;

function scheduleIdle(work: (deadline: IdleBudget) => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    // A playing preview never goes idle. Without a timeout the other samples
    // stay unscored for the whole session.
    const id = requestIdleCallback(work, { timeout: REMAINING_FRAME_COUNT_TIMEOUT_MS });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(() => work({ timeRemaining: () => 0 }), 0);
  return () => clearTimeout(id);
}

/** Below this many idle ms, yield instead of starting another recorder run. */
const MIN_IDLE_SLICE_MS = 4;

/**
 * Primary sample after paint; remaining samples in idle slices. Recording a
 * large sample during render would hold the replay dialog's first paint.
 */
export function useInputFrameCounts<I, S>(
  plugin: ProblemPlugin<I, S> | null | undefined,
  preferredId?: string,
): InputFrameCounts {
  const runtime = useAppRuntime();
  const [completeFor, setCompleteFor] = useState<ProblemPlugin<I, S> | null>(null);
  const [all, setAll] = useState<InputFrameCounts>(EMPTY_INPUT_FRAME_COUNTS);
  const [primaryFor, setPrimaryFor] = useState<{
    plugin: ProblemPlugin<I, S>;
    preferredId: string | undefined;
    counts: InputFrameCounts;
  } | null>(null);
  useEffect(() => {
    if (!plugin) {
      setPrimaryFor(null);
      return;
    }
    if (completeFor === plugin) return;
    const timer = window.setTimeout(() => {
      setPrimaryFor({
        plugin,
        preferredId,
        counts: computePrimaryInputFrameCounts(plugin, preferredId, runtime),
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [plugin, preferredId, completeFor, runtime]);
  const primary =
    primaryFor != null && primaryFor.plugin === plugin && primaryFor.preferredId === preferredId
      ? primaryFor.counts
      : EMPTY_INPUT_FRAME_COUNTS;
  useEffect(() => {
    if (!plugin) {
      setCompleteFor(null);
      setAll(EMPTY_INPUT_FRAME_COUNTS);
      return;
    }
    if (completeFor === plugin || primary === EMPTY_INPUT_FRAME_COUNTS) return;
    const counts = new Map(primary);
    const remaining = plugin.inputs.filter((input) => {
      const id = input.id.trim();
      return id.length > 0 && !counts.has(id);
    });
    if (remaining.length === 0) {
      setAll(counts);
      setCompleteFor(plugin);
      return;
    }
    let next = 0;
    let cancel = scheduleIdle(function step(deadline) {
      // Always make progress, even on a timed-out callback with no idle time.
      do {
        const input = remaining[next++];
        if (input) countSample(plugin, input, counts, false, runtime);
      } while (next < remaining.length && deadline.timeRemaining() > MIN_IDLE_SLICE_MS);
      if (next < remaining.length) {
        cancel = scheduleIdle(step);
        return;
      }
      setAll(counts);
      setCompleteFor(plugin);
    });
    return () => cancel();
  }, [plugin, primary, completeFor, runtime]);

  return completeFor === plugin ? all : primary;
}

/** Look up a single input's frame count. Unknown and failed recordings are 0. */
export function inputFrameCount(counts: InputFrameCounts, inputId: string): number {
  const value = counts.get(inputId.trim());
  return typeof value === 'number' ? value : 0;
}

/**
 * Frame count for a sample that has been recorded.
 * `undefined` means the deferred pass has not reached this sample yet.
 * `null` means the recorder threw. `0` is a recorder that returned no frames.
 */
export function recordedInputFrameCount(
  counts: InputFrameCounts,
  inputId: string,
): number | null | undefined {
  const id = inputId.trim();
  if (!counts.has(id)) return undefined;
  const value = counts.get(id);
  return typeof value === 'number' ? value : null;
}

/** Stable dependency key for memoizing frame counts when plugin identity changes. */
export function inputFrameCountsKey(inputs: readonly SampleInput<unknown>[]): string {
  return inputs
    .map((i) => i.id.trim())
    .filter(Boolean)
    .join('\0');
}
