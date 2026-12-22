import {
  createSyncStore as createSyncStoreCore,
  type SyncStore,
} from '@linearbits/shared/store/createSyncStore';
import { SYNC_OK } from '@/lib/network/syncResult';
import { eachStorageKey, safeLocalStorage } from '@/lib/persistence/safeStorage';
import { isRecord } from '@/lib/utils/isRecord';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  pullSyncedRecords,
  pushSyncedRecords,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
} from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { announceStorageKey } from './announceStorageKey';
import { learningEventQueueIsAccountScope, learningEventQueueScope } from './learningEventQueue';
import {
  applyAccountSyncedScratches,
  getAccountSyncedScratches,
  subscribeScratchSync,
} from './multiScratchStore';
import {
  onStorageKeyWrite,
  readStorageJson,
  removeStorageValue,
  writeStorageJson,
  writeStorageText,
} from './storage';
import { createServerSync, type ServerSync } from './sync/syncEngine';
import { pushRowsInChunksOrPending, utf8Bytes } from './sync/requestBudget';
import { isStarterStamp } from './multiScratch/defaults';

/**
 * Account sync for learner work that is born in the browser and used to stay
 * there on every plan: scratch pads other than My Notes, Run Studio and lesson
 * run history and snapshots, and type-along per-item records and weak keys.
 *
 * Each collection is a set of records — one pad, one history ring, one
 * type-along best — keyed the same on every device, each stamped with the time
 * this browser last changed it. A Pro account that saves to the account pushes
 * the records that changed since the last sync and the deletes it made; Free,
 * guests and "keep on this device" keep the browser copy only, because
 * `createServerSync` never pushes or pulls while `isSyncActive()` is false.
 *
 * A per-account baseline (record → time the account last held) is what tells a
 * delete made on another device (synced here before, gone from the account now)
 * from work this device never synced (kept, merged up). Without it, a Pro
 * learner's existing pads would be replaced by the account's empty set on the
 * first load after this shipped.
 */
import {
  mergeTimedLists,
  patchSyncedRecordMap,
  recordSingleStorageWrite,
  type SyncedRecordEntry as SyncedRecord,
  type SyncedRecordMap as SyncedRecordSet,
  type SyncedRecordPatch,
} from './syncedRecordsPatch';
export { mergeTimedLists };

/** Mirrors the server's per-record and per-key caps (synced_records.go). */
const MAX_RECORD_BYTES = 512 << 10;
const MAX_RECORD_KEY_LENGTH = 512;
const MAX_PUSH_REQUESTS = 16;

/** Reset's value. Compared by identity: only a sign-out passes this object. */
const EMPTY: SyncedRecordSet = Object.freeze({});

interface SyncedRecordSource {
  /** This browser's records for the signed-in account. */
  read(): Record<string, SyncedRecord>;
  /** Make the browser hold exactly `records` (a pull that replaced or merged). */
  write(records: SyncedRecordSet): void;
  /** Sign-out leaves the browser copy alone (pads live under the account's own scope). */
  keepOnReset: boolean;
  /** `local`: this tab changed records (optionally naming one changed key). `loaded`: storage changed under it. */
  watch(onLocal: (patch?: SyncedRecordPatch) => void, onLoaded: () => void): void;
  /** Combine two versions of one record; `newer` has the later time. Default: newer wins. */
  mergeValue?(key: string, newer: unknown, older: unknown): unknown;
  /** A record every new browser starts with. An account that has records but not this one dropped it. */
  isSeed?(record: SyncedRecord): boolean;
  /**
   * A key that leaves the source on a local change was deleted by the learner,
   * so the delete is remembered until the account confirms it.
   */
  remembersDeletes?: boolean;
}

function stampOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(1, Math.round(value)) : 1;
}

function isTimeMap(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((t) => typeof t === 'number');
}

function sameStamps(a: SyncedRecordSet, b: SyncedRecordSet): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => b[key]?.t === a[key]!.t);
}

function serialized(value: unknown): string | null {
  try {
    return JSON.stringify(value) ?? null;
  } catch {
    return null;
  }
}

function rowsToSet(rows: readonly SyncedRecordRow[]): Record<string, SyncedRecord> {
  const out: Record<string, SyncedRecord> = {};
  for (const row of rows) {
    if (!row || typeof row.key !== 'string' || !row.key || row.body === undefined) continue;
    out[row.key] = { v: row.body, t: stampOf(Date.parse(row.updatedAt)) };
  }
  return out;
}

type PushOp =
  { kind: 'put'; row: SyncedRecordRow; t: number } | { kind: 'delete'; row: SyncedRecordDeleteRow };

interface RecordCollectionSync {
  engine: ServerSync<SyncedRecordSet>;
  store: SyncStore<SyncedRecordSet>;
  /** Pure merge used by hydrate (exported for tests). */
  merge(local: SyncedRecordSet, remote: SyncedRecordSet): SyncedRecordSet;
}

function createRecordCollectionSync(
  collection: SyncedRecordCollection,
  source: SyncedRecordSource,
  hydratePriority = 90,
): RecordCollectionSync {
  const key = STORAGE_KEYS.SYNCED_RECORDS(collection);
  /** Set while a value that came from the source is fed back into the store. */
  let fromSource = false;
  /** Set while the engine writes a pulled value into the source. */
  let writing = false;
  /**
   * Records this browser synced before the last pull, has not changed since,
   * and the account no longer has: deleted on another device. A merge drops them.
   */
  let deletedElsewhere: ReadonlySet<string> = new Set();
  /**
   * Records deleted in this browser that the last pull still held: the page
   * closed before the delete went out. A merge leaves them out, and the push
   * that follows deletes them from the account.
   */
  let deletedHere: ReadonlySet<string> = new Set();

  const baselineKey = (): string | null =>
    learningEventQueueIsAccountScope()
      ? STORAGE_KEYS.SYNCED_RECORDS_BASELINE(collection, learningEventQueueScope())
      : null;
  const readBaseline = (): Record<string, number> => {
    const at = baselineKey();
    return at ? readStorageJson<Record<string, number>>(at, {}, isTimeMap) : {};
  };
  const writeBaseline = (baseline: Record<string, number>): void => {
    const at = baselineKey();
    if (at) writeStorageJson(at, baseline);
  };

  /** Record key → time of the version the learner deleted. */
  const deletedKey = (): string | null =>
    source.remembersDeletes && learningEventQueueIsAccountScope()
      ? STORAGE_KEYS.SYNCED_RECORDS_DELETED(collection, learningEventQueueScope())
      : null;
  const readDeleted = (): Record<string, number> => {
    const at = deletedKey();
    return at ? readStorageJson<Record<string, number>>(at, {}, isTimeMap) : {};
  };
  const writeDeleted = (deleted: Record<string, number>): void => {
    const at = deletedKey();
    if (!at) return;
    if (Object.keys(deleted).length === 0) removeStorageValue(at);
    else writeStorageJson(at, deleted);
  };
  const noteLocalDeletes = (before: SyncedRecordSet, after: SyncedRecordSet): void => {
    if (!deletedKey()) return;
    const deleted = readDeleted();
    let changed = false;
    for (const [recordKey, record] of Object.entries(before)) {
      if (recordKey in after) continue;
      deleted[recordKey] = record.t;
      changed = true;
    }
    for (const recordKey of Object.keys(deleted)) {
      if (!(recordKey in after)) continue;
      delete deleted[recordKey];
      changed = true;
    }
    if (changed) writeDeleted(deleted);
  };

  const merge = (local: SyncedRecordSet, remote: SyncedRecordSet): SyncedRecordSet => {
    const out: Record<string, SyncedRecord> = {};
    for (const [recordKey, theirs] of Object.entries(remote)) {
      const mine = local[recordKey];
      if (!mine && deletedHere.has(recordKey)) continue;
      if (!mine || mine.t === theirs.t) {
        out[recordKey] = theirs;
        continue;
      }
      const newer = mine.t > theirs.t ? mine : theirs;
      const older = newer === mine ? theirs : mine;
      if (!source.mergeValue) {
        out[recordKey] = newer;
        continue;
      }
      const combined = source.mergeValue(recordKey, newer.v, older.v);
      // A combination neither side had is a new version: stamp it past both so
      // it reaches the account instead of losing to the remote's equal stamp.
      out[recordKey] =
        serialized(combined) === serialized(newer.v)
          ? newer
          : { v: combined, t: Math.max(mine.t, theirs.t) + 1 };
    }
    for (const [recordKey, mine] of Object.entries(local)) {
      if (recordKey in remote || deletedElsewhere.has(recordKey)) continue;
      out[recordKey] = mine;
    }
    return out;
  };

  /**
   * Compare this browser with the account just pulled: note deletes made
   * elsewhere, and arm the engine's unpushed marker when this browser holds
   * work the account lacks, so `hydrateReplace` merges instead of replacing it
   * away. The marker is the engine's own (`<key>:unpushed` = profile scope).
   */
  const noteRemote = (local: SyncedRecordSet, remote: SyncedRecordSet): void => {
    const before = readBaseline();
    const gone = new Set<string>();
    let unpushed = false;
    const accountHasRecords = Object.keys(remote).length > 0;
    for (const [recordKey, mine] of Object.entries(local)) {
      const theirs = remote[recordKey];
      if (theirs) {
        if (mine.t > theirs.t) unpushed = true;
        continue;
      }
      const synced = before[recordKey];
      if (synced !== undefined ? mine.t <= synced : accountHasRecords && source.isSeed?.(mine))
        gone.add(recordKey);
      else unpushed = true;
    }
    deletedElsewhere = gone;
    const stillDeleted: Record<string, number> = {};
    for (const [recordKey, deletedVersion] of Object.entries(readDeleted())) {
      const theirs = remote[recordKey];
      // Gone already, or changed on another device after the version deleted here.
      if (!theirs || theirs.t > deletedVersion || recordKey in local) continue;
      stillDeleted[recordKey] = deletedVersion;
      unpushed = true;
    }
    deletedHere = new Set(Object.keys(stillDeleted));
    writeDeleted(stillDeleted);
    if (unpushed && learningEventQueueIsAccountScope()) {
      writeStorageText(`${key}:unpushed`, learningEventQueueScope());
    }
    const baseline: Record<string, number> = {};
    for (const [recordKey, theirs] of Object.entries(remote)) baseline[recordKey] = theirs.t;
    writeBaseline(baseline);
  };

  const settleChunk = (chunk: readonly PushOp[]): void => {
    const baseline = readBaseline();
    const deleted = readDeleted();
    let released = false;
    for (const op of chunk) {
      if (op.kind === 'put') {
        baseline[op.row.key] = op.t;
        continue;
      }
      delete baseline[op.row.key];
      released ||= op.row.key in deleted;
      delete deleted[op.row.key];
    }
    writeBaseline(baseline);
    if (released) writeDeleted(deleted);
  };

  const engine: ServerSync<SyncedRecordSet> = createServerSync<SyncedRecordSet>({
    key,
    hydratePriority,
    empty: EMPTY,
    pull: async () => {
      refreshFromSource();
      const result = await pullSyncedRecords(collection);
      if (!result.ok) return null;
      const remote = rowsToSet(result.data ?? []);
      noteRemote(store.get(), remote);
      return remote;
    },
    push: async (value, opts) => {
      const baseline = readBaseline();
      const ops: PushOp[] = [];
      let omitted = false;
      for (const [recordKey, synced] of Object.entries(baseline)) {
        if (!(recordKey in value)) {
          ops.push({
            kind: 'delete',
            row: { key: recordKey, updatedAt: new Date(stampOf(synced)).toISOString() },
          });
        }
      }
      for (const [recordKey, record] of Object.entries(value)) {
        if (baseline[recordKey] === record.t) continue;
        const body = serialized(record.v);
        if (
          body === null ||
          recordKey.length > MAX_RECORD_KEY_LENGTH ||
          utf8Bytes(body) > MAX_RECORD_BYTES
        ) {
          // Stays on this device; the marker keeps the next load merging it.
          omitted = true;
          continue;
        }
        ops.push({
          kind: 'put',
          row: { key: recordKey, body: record.v, updatedAt: new Date(record.t).toISOString() },
          t: record.t,
        });
      }
      if (ops.length === 0 && !omitted) return SYNC_OK;
      return pushRowsInChunksOrPending(
        ops,
        async (chunk) => {
          const records: SyncedRecordRow[] = [];
          const deleted: SyncedRecordDeleteRow[] = [];
          for (const op of chunk) {
            if (op.kind === 'put') records.push(op.row);
            else deleted.push(op.row);
          }
          const result = await pushSyncedRecords(collection, records, deleted, opts);
          if (result.ok) settleChunk(chunk);
          return result;
        },
        { omittedBeforeChunking: omitted, maxRequests: MAX_PUSH_REQUESTS },
      );
    },
    merge,
    persist: (value) => {
      if (fromSource) return;
      if (value === EMPTY && source.keepOnReset) return;
      writing = true;
      try {
        source.write(value);
      } finally {
        writing = false;
      }
    },
    onReset: () => {
      deletedElsewhere = new Set();
      deletedHere = new Set();
      sourceHydrated = false;
    },
  });

  // Tracks whether `store` has been seeded from `source.read()` since boot/reset
  // so subsequent single-key writes can patch O(1) without rescanning storage.
  let sourceHydrated = false;

  // Starts empty: the first pull (or the first local edit) reads the browser
  // copy, under the account scope it belongs to. Reading at module load would
  // scan storage on every boot for a guest who never syncs.
  const store: SyncStore<SyncedRecordSet> = createSyncStoreCore<SyncedRecordSet>(
    () => ({}),
    engine.save,
  );
  engine.attach(store);

  /** Adopt storage that changed under the store without counting it as an edit. */
  function refreshFromSource(): void {
    const next = source.read();
    sourceHydrated = true;
    if (sameStamps(next, store.get())) return;
    fromSource = true;
    try {
      engine.applyRemoteUpdate?.(() => next);
    } finally {
      fromSource = false;
    }
  }

  // These run inside storage events and other stores' emits: a failure here
  // is reported, never thrown into the code that wrote the key.
  source.watch(
    (patch) => {
      if (writing) return;
      try {
        let next: SyncedRecordSet | null;
        if (patch && sourceHydrated) {
          next = patchSyncedRecordMap(store.get(), patch);
          if (!next) return;
        } else {
          const full = source.read();
          sourceHydrated = true;
          if (sameStamps(full, store.get())) return;
          next = full;
        }
        noteLocalDeletes(store.get(), next);
        fromSource = true;
        try {
          store.set(next);
        } finally {
          fromSource = false;
        }
      } catch (error) {
        reportCrash(error, { where: 'synced-records-local', extra: { collection } });
      }
    },
    () => {
      if (writing) return;
      try {
        refreshFromSource();
      } catch (error) {
        reportCrash(error, { where: 'synced-records-loaded', extra: { collection } });
      }
    },
  );

  return { engine, store, merge };
}

/* ---------------------------------------------------------------- merge helpers */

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

/* ------------------------------------------------------- storage-backed sources */

interface StorageCollectionSpec {
  collection: SyncedRecordCollection;
  /** Storage key → record key, or null when the key is not this account's record. */
  recordKeyFor(storageKey: string): string | null;
  /** Record key → storage key, or null for a record this build does not know. */
  storageKeyFor(recordKey: string): string | null;
  /** Prefixes (and exact keys) to scan for this account's records. */
  scanPrefixes(): string[];
  mergeValue?(key: string, newer: unknown, older: unknown): unknown;
}

const NS_PREFIX = 'linear-pad:';

/**
 * Records kept one per localStorage key by code that writes them directly
 * (runHistory, typeAlongStats, …). Local writes are heard through
 * `onStorageKeyWrite`; each record's time is kept beside them in
 * `synced-records:<collection>:times`, set aside and cleared with them.
 */
function createStorageCollectionSource(spec: StorageCollectionSpec): SyncedRecordSource {
  const timesKey = STORAGE_KEYS.SYNCED_RECORDS_TIMES(spec.collection);
  const readTimes = (): Record<string, number> =>
    readStorageJson<Record<string, number>>(timesKey, {}, isTimeMap);
  const writeTimes = (times: Record<string, number>): void => {
    if (Object.keys(times).length === 0) removeStorageValue(timesKey);
    else writeStorageJson(timesKey, times);
  };
  /** Raw value per storage key as last read, so a rewrite of the same bytes is not a change. */
  const lastRaw = new Map<string, string | null>();
  /** Set while `write` applies a pull, whose own writes are not local edits. */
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

/* ------------------------------------------------------------------ collections */

const RUN_HISTORY_PREFIX = `${NS_PREFIX}run-history:`;
const LESSON_HISTORY_PREFIX = `${NS_PREFIX}lesson-run-history:`;
const LESSON_SNAPSHOTS_PREFIX = `${NS_PREFIX}lesson-run-snapshots:`;

function runHistoryOwnerPrefix(): string | null {
  if (!learningEventQueueIsAccountScope()) return null;
  const owner = learningEventQueueScope().trim();
  return owner ? `${RUN_HISTORY_PREFIX}${owner}:` : null;
}

/**
 * Run Studio history (`run-history:<account>:<item>:<variant>`, synced without
 * the account segment so every device maps it to its own signed-in key) and
 * the lesson Edit & Run history and snapshots.
 */
const runHistorySpec: StorageCollectionSpec = {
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

/**
 * Personal bests keep the best of both devices; run lists union. Practice
 * records and the weak-key tally take the newer device's copy: adding two
 * tallies would count the same misses again on every merge.
 */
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

const typeAlongSpec: StorageCollectionSpec = {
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

/** Scratch pads: one record per pad, stamped with the pad's own `updatedAt`. */
const scratchPadSource: SyncedRecordSource = {
  read() {
    const out: Record<string, SyncedRecord> = {};
    for (const pad of getAccountSyncedScratches())
      out[pad.id] = { v: pad, t: stampOf(pad.updatedAt) };
    return out;
  },
  write(records) {
    applyAccountSyncedScratches(Object.values(records).map((record) => record.v));
  },
  keepOnReset: true,
  isSeed: (record) => isStarterStamp(record.t),
  remembersDeletes: true,
  watch(onLocal, onLoaded) {
    subscribeScratchSync((origin) => (origin === 'local' ? onLocal() : onLoaded()));
  },
};

export const scratchPadsSync = createRecordCollectionSync('scratch-pads', scratchPadSource);
export const runHistorySync = createRecordCollectionSync(
  'run-history',
  createStorageCollectionSource(runHistorySpec),
);
export const typeAlongRecordsSync = createRecordCollectionSync(
  'typealong-records',
  createStorageCollectionSource(typeAlongSpec),
);
