import type { Frame, ProblemPlugin } from '@linear-anim/runtime/core/types';
import {
  MAX_ACTIVE_RECORDING_BYTES,
  MAX_EFFECT_FRAMES,
  recordBoundedFrames,
} from '@linear-anim/runtime/core/recordFrames';
import { estimateRetainedBytes } from '@/lib/utils/estimateRetainedBytes';

export { MAX_ACTIVE_RECORDING_BYTES };

type PluginFrameCache = {
  bySampleId: Map<string, CachedRecording>;
  custom?: { input: unknown; entry: CachedRecording };
};

type CachedRecording = { frames: Frame<any>[]; bytes: number };

/**
 * Deep-cloned recordings are large (up to MAX_EFFECT_FRAMES snapshots per
 * sample) and the registry never drops a loaded plugin, so a WeakMap keyed by
 * plugin kept every visited problem's frames for the session. Keep only the
 * most recently used plugins (Map insertion order is the LRU order), and per
 * plugin only the most recently used samples. Passes that walk every sample
 * (verdicts, frame counts) read through peekPluginFrames/countPluginFrames and
 * never fill this cache, so the cap does not make them thrash. Byte limits also
 * stop a few large recordings from occupying the whole session's heap.
 */
const MAX_CACHED_PLUGINS = 4;
const MAX_CACHED_SAMPLES_PER_PLUGIN = 8;
export const MAX_CACHED_RECORDING_BYTES = 8 * 1024 * 1024;
const MAX_CACHED_FRAME_BYTES = 24 * 1024 * 1024;

const caches = new Map<ProblemPlugin<any, any>, PluginFrameCache>();
let totalCachedBytes = 0;

export function clearPluginFrameCache(): void {
  caches.clear();
  totalCachedBytes = 0;
}

function trimCachedBytes(): void {
  while (totalCachedBytes > MAX_CACHED_FRAME_BYTES) {
    const oldest = caches.entries().next().value as
      | [ProblemPlugin<any, any>, PluginFrameCache]
      | undefined;
    if (!oldest) break;
    const [plugin, cache] = oldest;
    const sample = cache.bySampleId.entries().next().value as [string, CachedRecording] | undefined;
    if (sample) {
      cache.bySampleId.delete(sample[0]);
      totalCachedBytes -= sample[1].bytes;
    } else if (cache.custom) {
      totalCachedBytes -= cache.custom.entry.bytes;
      delete cache.custom;
    }
    if (cache.bySampleId.size === 0 && !cache.custom) caches.delete(plugin);
  }
}

function touch<K, V>(
  map: Map<K, V>,
  key: K,
  value: V,
  max: number,
  onEvict?: (val: V) => void,
): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > max) {
    const oldestKey = map.keys().next().value as K;
    const oldestVal = map.get(oldestKey);
    map.delete(oldestKey);
    if (onEvict && oldestVal !== undefined) {
      onEvict(oldestVal);
    }
  }
}

function evictPluginCache(cache: PluginFrameCache): void {
  for (const entry of cache.bySampleId.values()) {
    totalCachedBytes -= entry.bytes;
  }
  if (cache.custom) {
    totalCachedBytes -= cache.custom.entry.bytes;
  }
}

function cacheFor(plugin: ProblemPlugin<any, any>): PluginFrameCache {
  const cache = caches.get(plugin) ?? { bySampleId: new Map() };
  touch(caches, plugin, cache, MAX_CACHED_PLUGINS, evictPluginCache);
  return cache;
}

function sampleIdFor(plugin: ProblemPlugin<any, any>, input: unknown): string | undefined {
  return plugin.inputs.find((sample) => Object.is(sample.value, input))?.id.trim() || undefined;
}

function remember(
  plugin: ProblemPlugin<any, any>,
  input: unknown,
  frames: Frame<any>[],
): Frame<any>[] {
  const sampleId = sampleIdFor(plugin, input);
  const bytes = estimateRetainedBytes(
    sampleId ? frames : [input, frames],
    MAX_CACHED_RECORDING_BYTES,
  );
  if (bytes > MAX_CACHED_RECORDING_BYTES) return frames;
  const cache = cacheFor(plugin);
  const entry = { frames, bytes };
  if (sampleId) {
    const prev = cache.bySampleId.get(sampleId);
    if (prev) totalCachedBytes -= prev.bytes;
    totalCachedBytes += bytes;
    touch(cache.bySampleId, sampleId, entry, MAX_CACHED_SAMPLES_PER_PLUGIN, (evicted) => {
      totalCachedBytes -= evicted.bytes;
    });
  } else {
    if (cache.custom) totalCachedBytes -= cache.custom.entry.bytes;
    totalCachedBytes += bytes;
    cache.custom = { input, entry };
  }
  trimCachedBytes();
  return frames;
}

function recalled(plugin: ProblemPlugin<any, any>, input: unknown): Frame<any>[] | undefined {
  const cache = caches.get(plugin);
  if (!cache) return undefined;
  const sampleId = sampleIdFor(plugin, input);
  if (sampleId) {
    const entry = cache.bySampleId.get(sampleId);
    if (entry) {
      touch(cache.bySampleId, sampleId, entry, MAX_CACHED_SAMPLES_PER_PLUGIN);
      touch(caches, plugin, cache, MAX_CACHED_PLUGINS);
    }
    return entry?.frames;
  }
  if (cache.custom && Object.is(cache.custom.input, input)) {
    touch(caches, plugin, cache, MAX_CACHED_PLUGINS);
    return cache.custom.entry.frames;
  }
  return undefined;
}

/**
 * One recorder pass per sample (and the latest custom input) for a plugin
 * instance. Open-problem counts and the player share the same frames.
 */
export function recordPluginFrames<I, S>(plugin: ProblemPlugin<I, S>, input: unknown): Frame<S>[] {
  const hit = recalled(plugin, input);
  if (hit) return hit as Frame<S>[];
  const frames = recordBoundedFrames(plugin, input as I);
  // An empty recording is the workspace's "no frames" error. Caching it would
  // pin that failure for the rest of the plugin instance.
  if (frames.length === 0) return frames;
  return remember(plugin, input, frames) as Frame<S>[];
}

/**
 * Frame count for a sample without cloning or caching its recording: a cached
 * recording is reused, otherwise the recorder runs once and its frames are
 * dropped. The player clones (via recordPluginFrames) only the sample it shows.
 */
export function countPluginFrames<I, S>(plugin: ProblemPlugin<I, S>, input: unknown): number {
  const hit = recalled(plugin, input);
  if (hit) return hit.length;
  const frames = plugin.record(input as I);
  return Array.isArray(frames) ? Math.min(frames.length, MAX_EFFECT_FRAMES) : 0;
}

/**
 * Frames for a one-off read such as a verdict: a cached recording is reused,
 * otherwise the recorder runs and its bounded frames are returned without
 * cloning or caching them. Callers must not keep or mutate the result.
 */
export function peekPluginFrames<I, S>(plugin: ProblemPlugin<I, S>, input: unknown): Frame<S>[] {
  const hit = recalled(plugin, input);
  if (hit) return hit as Frame<S>[];
  const frames = plugin.record(input as I);
  return Array.isArray(frames) ? frames.slice(0, MAX_EFFECT_FRAMES) : (frames as Frame<S>[]);
}
