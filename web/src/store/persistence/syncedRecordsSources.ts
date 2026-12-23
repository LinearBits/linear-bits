import { eachStorageKey, safeLocalStorage } from '@/lib/persistence/safeStorage';
import { isRecord } from '@/lib/utils/isRecord';
import type { SyncedRecordCollection, SyncedRecordDeleteRow, SyncedRecordRow } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { announceStorageKey } from './announceStorageKey';
import { learningEventQueueIsAccountScope, learningEventQueueScope } from './learningEventQueue';
import { readStorageJson, removeStorageValue, writeStorageJson, writeStorageText } from './storage';
import {
  isTimeMap,
  mergeTimedLists,
  recordSingleStorageWrite,
  type SyncedRecordEntry as SyncedRecord,
  type SyncedRecordMap as SyncedRecordSet,
  type SyncedRecordPatch,
} from './syncedRecordsPatch';

export interface SyncedRecordSource {
  read(): Record<string, SyncedRecord>;
  write(records: SyncedRecordSet): void;
  keepOnReset: boolean;
  watch(onLocal: (patch?: SyncedRecordPatch) => void, onLoaded: () => void): void;
  mergeValue?(key: string, newer: unknown, older: unknown): unknown;
  isSeed?(record: SyncedRecord): boolean;
  remembersDeletes?: boolean;
}

export type PushOp =
  { kind: 'put'; row: SyncedRecordRow; t: number } | { kind: 'delete'; row: SyncedRecordDeleteRow };

export function stampOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(1, Math.round(value)) : 1;
}

export function serialized(value: unknown): string | null {
  try {
    return JSON.stringify(value) ?? null;
  } catch {
    return null;
  }
}

export function rowsToSet(rows: readonly SyncedRecordRow[]): Record<string, SyncedRecord> {
  const out: Record<string, SyncedRecord> = {};
  for (const row of rows) {
    if (!row || typeof row.key !== 'string' || !row.key || row.body === undefined) continue;
    out[row.key] = { v: row.body, t: stampOf(Date.parse(row.updatedAt)) };
  }
  return out;
}

/**
 * Each ring's own cap, as its writer applies it. Pinned to the writers'
 * constants by syncedRecords.test.ts.
 */
export const SYNCED_RING_LIMITS = {
  runHistory: 20, // runHistory.ts RUN_HISTORY_LIMIT
  lessonRunHistory: 8, // lessonRunnerModel.ts RUN_HISTORY_LIMIT
  lessonRunSnapshots: 3, // lessonRunnerModel.ts SNAPSHOT_LIMIT
  typeAlongHistory: 12, // typeAlongStats.ts HISTORY_LIMIT
} as const;

interface StorageCollectionSpec {
  collection: SyncedRecordCollection;
  recordKeyFor(storageKey: string): string | null;
  storageKeyFor(recordKey: string): string | null;
  scanPrefixes(): string[];
  mergeValue?(key: string, newer: unknown, older: unknown): unknown;
}

const NS_PREFIX = 'linear-pad:';

export function createWatchedStorageCollectionSource(
  spec: StorageCollectionSpec,
  onStorageKeyWrite: (listener: (key: string) => void) => void,
): SyncedRecordSource {
  const timesKey = STORAGE_KEYS.SYNCED_RECORDS_TIMES(spec.collection);
  const readTimes = (): Record<string, number> =>
    readStorageJson<Record<string, number>>(timesKey, {}, isTimeMap);
  const writeTimes = (times: Record<string, number>): void => {
    if (Object.keys(times).length === 0) removeStorageValue(timesKey);
    else writeStorageJson(timesKey, times);
  };
  const lastRaw = new Map<string, string | null>();
  let applying = false;

  const read = (): Record<string, SyncedRecord> => {
    const out: Record<string, SyncedRecord> = {};
    if (!learningEventQueueIsAccountScope()) return out;
    const times = readTimes();
    lastRaw.clear();
    eachStorageKey(spec.scanPrefixes(), (storageKey, storage) => {
      const recordKey = spec.recordKeyFor(storageKey);
      if (!recordKey) return;
      try {
        const raw = storage.getItem(storageKey);
        if (raw === null) return;
        lastRaw.set(storageKey, raw);
        out[recordKey] = { v: JSON.parse(raw) as unknown, t: stampOf(times[storageKey]) };
      } catch {
        // An unreadable value is not a record; it stays on the device untouched.
      }
    });
    return out;
  };

  const applyRecords = (storage: Storage, records: SyncedRecordSet): void => {
    const times = readTimes();
    const wanted = new Map<string, SyncedRecord>();
    for (const [recordKey, record] of Object.entries(records)) {
      const storageKey = spec.storageKeyFor(recordKey);
      if (storageKey) wanted.set(storageKey, record);
    }
    eachStorageKey(spec.scanPrefixes(), (storageKey) => {
      if (!spec.recordKeyFor(storageKey) || wanted.has(storageKey)) return;
      removeStorageValue(storageKey);
      delete times[storageKey];
      lastRaw.delete(storageKey);
      announceStorageKey(storageKey, null);
    });
    for (const [storageKey, record] of wanted) {
      const raw = serialized(record.v);
      if (raw === null) continue;
      times[storageKey] = record.t;
      if (storage.getItem(storageKey) === raw) continue;
      writeStorageText(storageKey, raw);
      lastRaw.set(storageKey, raw);
      announceStorageKey(storageKey, raw);
    }
    for (const storageKey of Object.keys(times)) {
      if (!wanted.has(storageKey) && !storage.getItem(storageKey)) delete times[storageKey];
    }
    writeTimes(times);
  };

  const write = (records: SyncedRecordSet): void => {
    const storage = safeLocalStorage();
    if (!storage || !learningEventQueueIsAccountScope()) return;
    applying = true;
    try {
      applyRecords(storage, records);
    } finally {
      applying = false;
    }
  };

  const watch = (onLocal: (patch?: SyncedRecordPatch) => void, onLoaded: () => void): void => {
    onStorageKeyWrite((storageKey) => {
      if (applying || storageKey === timesKey || !learningEventQueueIsAccountScope()) return;
      const recordKey = spec.recordKeyFor(storageKey);
      if (!recordKey) return;
      const patch = recordSingleStorageWrite({
        storage: safeLocalStorage(),
        storageKey,
        recordKey,
        lastRaw,
        readTimes,
        writeTimes,
        stampOf,
      });
      if (patch) onLocal(patch);
    });
    if (typeof window === 'undefined') return;
    window.addEventListener('storage', (event) => {
      if (applying) return;
      if (event.key !== null && event.key !== timesKey && !spec.recordKeyFor(event.key)) return;
      onLoaded();
    });
  };

  return {
    read,
    write,
    keepOnReset: false,
    watch,
    ...(spec.mergeValue ? { mergeValue: spec.mergeValue } : {}),
  };
}

const RUN_HISTORY_PREFIX = `${NS_PREFIX}run-history:`;
const LESSON_HISTORY_PREFIX = `${NS_PREFIX}lesson-run-history:`;
const LESSON_SNAPSHOTS_PREFIX = `${NS_PREFIX}lesson-run-snapshots:`;

function runHistoryOwnerPrefix(): string | null {
  if (!learningEventQueueIsAccountScope()) return null;
  const owner = learningEventQueueScope().trim();
  return owner ? `${RUN_HISTORY_PREFIX}${owner}:` : null;
}

export const runHistorySpec: StorageCollectionSpec = {
  collection: 'run-history',
  recordKeyFor(storageKey) {
    if (
      storageKey.startsWith(LESSON_HISTORY_PREFIX) ||
      storageKey.startsWith(LESSON_SNAPSHOTS_PREFIX)
    ) {
      return storageKey.slice(NS_PREFIX.length);
    }
    if (!storageKey.startsWith(RUN_HISTORY_PREFIX)) return null;
    const owner = runHistoryOwnerPrefix();
    if (owner && storageKey.startsWith(owner) && storageKey.length > owner.length) {
      return `run-history:${storageKey.slice(owner.length)}`;
    }
    return null;
  },
  storageKeyFor(recordKey) {
    if (
      recordKey.startsWith('lesson-run-history:') ||
      recordKey.startsWith('lesson-run-snapshots:')
    ) {
      return `${NS_PREFIX}${recordKey}`;
    }
    const owner = runHistoryOwnerPrefix();
    if (owner && recordKey.startsWith('run-history:') && recordKey.length > 'run-history:'.length) {
      return `${owner}${recordKey.slice('run-history:'.length)}`;
    }
    return null;
  },
  scanPrefixes() {
    const owner = runHistoryOwnerPrefix();
    return [LESSON_HISTORY_PREFIX, LESSON_SNAPSHOTS_PREFIX, ...(owner ? [owner] : [])];
  },
  mergeValue: (key, newer, older) =>
    mergeTimedLists(
      newer,
      older,
      key.startsWith('lesson-run-snapshots:')
        ? SYNCED_RING_LIMITS.lessonRunSnapshots
        : key.startsWith('lesson-run-history:')
          ? SYNCED_RING_LIMITS.lessonRunHistory
          : SYNCED_RING_LIMITS.runHistory,
    ),
};

const TYPEALONG_PREFIXES = [
  `${NS_PREFIX}typealong-best:`,
  `${NS_PREFIX}typealong-history:`,
  `${NS_PREFIX}typealong-practice:`,
];
const TYPEALONG_WEAKKEYS = STORAGE_KEYS.TYPEALONG_WEAKKEYS;

function isTypeAlongRecordKey(storageKey: string): boolean {
  return (
    storageKey === TYPEALONG_WEAKKEYS ||
    TYPEALONG_PREFIXES.some(
      (prefix) => storageKey.startsWith(prefix) && storageKey.length > prefix.length,
    )
  );
}

function bestOf(value: unknown): { wpm: number; accuracy: number; seconds: number } | null {
  if (!isRecord(value) || !isRecord(value.best)) return null;
  const { wpm, accuracy, seconds } = value.best;
  return typeof wpm === 'number' && typeof accuracy === 'number' && typeof seconds === 'number'
    ? { wpm, accuracy, seconds }
    : null;
}

function mergeTypeAlongRecord(key: string, newer: unknown, older: unknown): unknown {
  if (key.startsWith('typealong-best:')) {
    const a = bestOf(newer);
    const b = bestOf(older);
    if (
      !a ||
      !b ||
      !isRecord(newer) ||
      newer.version !== (older as { version?: unknown }).version
    ) {
      return newer;
    }
    const seconds = [a.seconds, b.seconds].filter((s) => s > 0);
    return {
      ...newer,
      best: {
        wpm: Math.max(a.wpm, b.wpm),
        accuracy: Math.max(a.accuracy, b.accuracy),
        seconds: seconds.length > 0 ? Math.min(...seconds) : 0,
      },
    };
  }
  if (key.startsWith('typealong-history:')) {
    if (!isRecord(newer) || !isRecord(older) || newer.version !== older.version) return newer;
    return {
      ...newer,
      runs: mergeTimedLists(newer.runs, older.runs, SYNCED_RING_LIMITS.typeAlongHistory),
    };
  }
  return newer;
}

export const typeAlongSpec: StorageCollectionSpec = {
  collection: 'typealong-records',
  recordKeyFor: (storageKey) =>
    isTypeAlongRecordKey(storageKey) ? storageKey.slice(NS_PREFIX.length) : null,
  storageKeyFor: (recordKey) => {
    const storageKey = `${NS_PREFIX}${recordKey}`;
    return isTypeAlongRecordKey(storageKey) ? storageKey : null;
  },
  scanPrefixes: () => [...TYPEALONG_PREFIXES, TYPEALONG_WEAKKEYS],
  mergeValue: mergeTypeAlongRecord,
};
