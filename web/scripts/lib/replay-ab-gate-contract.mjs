export const REPLAY_TASK_OVERHEAD_LIMIT = 0.1;
export const REPLAY_HEAP_OVERHEAD_LIMIT_MIB = 15;

export const REPLAY_RECORDER_BLOCK_PATTERNS = [
  '*/static/recorder.js*',
  '*/static/recorder-v2.js*',
  '*/static/lazy-recorder.js*',
  '*/static/posthog-recorder.js*',
];

const RECORDER_ASSET = /\/(?:recorder(?:-v2)?|lazy-recorder|posthog-recorder)\.js(?:$|[?#])/i;

export function isRecorderAssetUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    return RECORDER_ASSET.test(new URL(value).href);
  } catch {
    return false;
  }
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

export function summarizeReplayArm(arm) {
  const heap = arm.samples.map((sample) => sample.heapMiB);
  const steadyHeapMiB = median(heap.slice(-Math.min(3, heap.length)));
  return {
    ...arm,
    baselineHeapMiB: heap[0] ?? 0,
    endHeapMiB: heap.at(-1) ?? 0,
    peakPostGcHeapMiB: Math.max(0, ...heap),
    steadyHeapMiB,
    retainedHeapDeltaMiB: steadyHeapMiB - (heap[0] ?? 0),
  };
}

export function assessReplayAb(enabledInput, blockedInput) {
  const enabled = summarizeReplayArm(enabledInput);
  const blocked = summarizeReplayArm(blockedInput);
  const taskOverheadFraction =
    blocked.taskDurationSeconds > 0
      ? (enabled.taskDurationSeconds - blocked.taskDurationSeconds) / blocked.taskDurationSeconds
      : enabled.taskDurationSeconds > 0
        ? Number.POSITIVE_INFINITY
        : 0;
  const addedHeapMiB = enabled.steadyHeapMiB - blocked.steadyHeapMiB;
  const thresholdChecks = {
    taskTime: taskOverheadFraction <= REPLAY_TASK_OVERHEAD_LIMIT,
    heap: addedHeapMiB <= REPLAY_HEAP_OVERHEAD_LIMIT_MIB,
  };
  const validityChecks = {
    enabledRecorderLoaded: enabled.recorderResponses > 0,
    blockedRecorderNotLoaded: blocked.recorderResponses === 0,
  };
  const thresholdExceeded = !Object.values(thresholdChecks).every(Boolean);
  const valid = Object.values(validityChecks).every(Boolean);

  return {
    passed: valid && !thresholdExceeded,
    valid,
    thresholdExceeded,
    thresholdChecks,
    validityChecks,
    taskOverheadFraction: Number.isFinite(taskOverheadFraction) ? taskOverheadFraction : null,
    taskOverheadUnbounded: !Number.isFinite(taskOverheadFraction),
    addedHeapMiB,
    enabled,
    blocked,
    recommendation: thresholdExceeded
      ? 'Remove or keep Memory Rooms, Scenes, Learning Map, and Pattern Verse out of the replay-safe list.'
      : valid
        ? 'Replay overhead stayed within the configured acceptance limits.'
        : 'The replay recorder was not observed in the enabled arm; rerun against a consented production preview with PostHog configured.',
  };
}
