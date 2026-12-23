import {
  createSyncStore as createSyncStoreCore,
  type SyncStore,
} from '@linearbits/shared/store/createSyncStore';
import { SYNC_OK } from '@/lib/network/syncResult';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  pullSyncedRecords,
  pushSyncedRecords,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
} from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { learningEventQueueIsAccountScope, learningEventQueueScope } from './learningEventQueue';
import {
  applyAccountSyncedScratches,
  getAccountSyncedScratches,
  subscribeScratchSync,
} from './multiScratchStore';
import { onStorageKeyWrite, readStorageJson, writeStorageJson, writeStorageText } from './storage';
import { createServerSync, type ServerSync } from './sync/syncEngine';
import { pushRowsInChunksOrPending, utf8Bytes } from './sync/requestBudget';
import { isStarterStamp } from './multiScratch/defaults';
import { createPendingDeletes } from './syncedRecordsDeletes';
import {
  isTimeMap,
  mergeTimedLists,
  patchSyncedRecordMap,
  sameStamps,
  type SyncedRecordEntry as SyncedRecord,
  type SyncedRecordMap as SyncedRecordSet,
} from './syncedRecordsPatch';
import {
  SYNCED_RING_LIMITS,
  createWatchedStorageCollectionSource,
  rowsToSet,
  runHistorySpec,
  serialized,
  stampOf,
  typeAlongSpec,
  type PushOp,
  type SyncedRecordSource,
} from './syncedRecordsSources';

export { SYNCED_RING_LIMITS, mergeTimedLists };

/** Mirrors the server's per-record and per-key caps (synced_records.go). */
const MAX_RECORD_BYTES = 512 << 10;
const MAX_RECORD_KEY_LENGTH = 512;
const MAX_PUSH_REQUESTS = 16;

/** Reset's value. Compared by identity: only a sign-out passes this object. */
const EMPTY: SyncedRecordSet = Object.freeze({});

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
  let fromSource = false;
  let writing = false;
  let deletedElsewhere: ReadonlySet<string> = new Set();
  const pendingDeletes = createPendingDeletes(collection, source.remembersDeletes === true);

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

  const merge = (local: SyncedRecordSet, remote: SyncedRecordSet): SyncedRecordSet => {
    const out: Record<string, SyncedRecord> = {};
    for (const [recordKey, theirs] of Object.entries(remote)) {
      const mine = local[recordKey];
      if (!mine && pendingDeletes.has(recordKey)) continue;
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
    if (pendingDeletes.noteRemote(local, remote)) unpushed = true;
    if (unpushed && learningEventQueueIsAccountScope()) {
      writeStorageText(`${key}:unpushed`, learningEventQueueScope());
    }
    const baseline: Record<string, number> = {};
    for (const [recordKey, theirs] of Object.entries(remote)) baseline[recordKey] = theirs.t;
    writeBaseline(baseline);
  };

  const settleChunk = (chunk: readonly PushOp[]): void => {
    const baseline = readBaseline();
    for (const op of chunk) {
      if (op.kind === 'put') baseline[op.row.key] = op.t;
      else delete baseline[op.row.key];
    }
    writeBaseline(baseline);
    pendingDeletes.settle(chunk.filter((op) => op.kind === 'delete').map((op) => op.row.key));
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
      pendingDeletes.reset();
      sourceHydrated = false;
    },
  });

  let sourceHydrated = false;
  const store: SyncStore<SyncedRecordSet> = createSyncStoreCore<SyncedRecordSet>(
    () => ({}),
    engine.save,
  );
  engine.attach(store);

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
        pendingDeletes.noteLocal(store.get(), next);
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
  createWatchedStorageCollectionSource(runHistorySpec, onStorageKeyWrite),
);
export const typeAlongRecordsSync = createRecordCollectionSync(
  'typealong-records',
  createWatchedStorageCollectionSource(typeAlongSpec, onStorageKeyWrite),
);
