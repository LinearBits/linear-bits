import { isRecord } from '@/lib/utils/isRecord';

export interface SyncedRecordEntry {
  readonly v: unknown;
  /** Epoch ms of this record's last change, at least 1. */
  readonly t: number;
}

export type SyncedRecordMap = Readonly<Record<string, SyncedRecordEntry>>;

export interface SyncedRecordPatch {
  readonly key: string;
  readonly record: SyncedRecordEntry | null;
}

export function isTimeMap(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((t) => typeof t === 'number');
}

export function sameStamps(a: SyncedRecordMap, b: SyncedRecordMap): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => b[key]?.t === a[key]!.t);
}

/**
 * Patch a single changed key into the hydrated record map without rescanning storage.
 * Returns null when the patch is a no-op.
 */
export function patchSyncedRecordMap(
  current: SyncedRecordMap,
  patch: SyncedRecordPatch,
): SyncedRecordMap | null {
  const hasKey = Object.hasOwn(current, patch.key);
  if (patch.record === null) {
    if (!hasKey) return null;
    const copy = { ...current };
    delete copy[patch.key];
    return copy;
  }
  if (hasKey && current[patch.key]!.t === patch.record.t) return null;
  return { ...current, [patch.key]: patch.record };
}

/** Parse one changed storage value into a single-key patch without scanning siblings. */
function buildSingleRecordPatch(
  key: string,
  raw: string | null,
  timestamp: number,
  stampOf: (value: unknown) => number,
): SyncedRecordPatch {
  if (raw === null) return { key, record: null };
  try {
    return { key, record: { v: JSON.parse(raw) as unknown, t: stampOf(timestamp) } };
  } catch {
    return { key, record: null };
  }
}

/** Apply one local storage write using `readTimes`/`writeTimes`, returning its patch or null if unchanged. */
export function recordSingleStorageWrite(opts: {
  storage: Storage | null;
  storageKey: string;
  recordKey: string;
  lastRaw: Map<string, string | null>;
  readTimes: () => Record<string, number>;
  writeTimes: (times: Record<string, number>) => void;
  stampOf: (value: unknown) => number;
}): SyncedRecordPatch | null {
  let raw: string | null = null;
  try {
    raw = opts.storage?.getItem(opts.storageKey) ?? null;
  } catch {
    return null;
  }
  if (opts.lastRaw.has(opts.storageKey) && opts.lastRaw.get(opts.storageKey) === raw) return null;
  opts.lastRaw.set(opts.storageKey, raw);
  const times = opts.readTimes();
  const now = Date.now();
  if (raw === null) delete times[opts.storageKey];
  else times[opts.storageKey] = now;
  opts.writeTimes(times);
  return buildSingleRecordPatch(opts.recordKey, raw, now, opts.stampOf);
}

interface Timed {
  at: number;
  id?: unknown;
}

function isTimedList(value: unknown): value is Timed[] {
  return (
    Array.isArray(value) && value.every((entry) => isRecord(entry) && typeof entry.at === 'number')
  );
}

function timedIdentity(entry: Timed): string {
  return typeof entry.id === 'string' ? `id:${entry.id}` : `at:${entry.at}`;
}

/**
 * Union two rings of `{ at }` entries (run history, snapshots, type-along runs),
 * keeping the newer side's copy of a shared entry, its order (newest first or
 * last), and at most `cap` entries.
 */
export function mergeTimedLists(newer: unknown, older: unknown, cap: number): unknown {
  if (!isTimedList(newer) || !isTimedList(older)) return newer;
  const byId = new Map<string, Timed>();
  for (const entry of older) byId.set(timedIdentity(entry), entry);
  for (const entry of newer) byId.set(timedIdentity(entry), entry);
  const sample = newer.length >= 2 ? newer : older;
  const newestFirst = sample.length >= 2 && sample[0]!.at > sample[sample.length - 1]!.at;
  const all = [...byId.values()].sort((a, b) => a.at - b.at);
  return newestFirst ? all.reverse().slice(0, cap) : all.slice(-cap);
}
