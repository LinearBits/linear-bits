import type { SyncedRecordCollection } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { learningEventQueueIsAccountScope, learningEventQueueScope } from './learningEventQueue';
import { readStorageJson, removeStorageValue, writeStorageJson } from './storage';
import { isTimeMap, type SyncedRecordMap } from './syncedRecordsPatch';

export interface PendingDeletes {
  /** The learner deleted this record here and the last pull still held it. */
  has(recordKey: string): boolean;
  /** Record what a local change removed, and forget what it brought back. */
  noteLocal(before: SyncedRecordMap, after: SyncedRecordMap): void;
  /** Compare with the account just pulled. True when a delete still has to be pushed. */
  noteRemote(local: SyncedRecordMap, remote: SyncedRecordMap): boolean;
  /** The account confirmed these deletes. */
  settle(recordKeys: readonly string[]): void;
  reset(): void;
}

/**
 * Deletes the account has not confirmed, kept per account so a page that closed
 * before the push went out does not get the record back on the next load. Each
 * entry is record key → time of the version the learner deleted.
 */
export function createPendingDeletes(
  collection: SyncedRecordCollection,
  enabled: boolean,
): PendingDeletes {
  let held: ReadonlySet<string> = new Set();

  const storageKey = (): string | null =>
    enabled && learningEventQueueIsAccountScope()
      ? STORAGE_KEYS.SYNCED_RECORDS_DELETED(collection, learningEventQueueScope())
      : null;
  const read = (): Record<string, number> => {
    const at = storageKey();
    return at ? readStorageJson<Record<string, number>>(at, {}, isTimeMap) : {};
  };
  const write = (deleted: Record<string, number>): void => {
    const at = storageKey();
    if (!at) return;
    if (Object.keys(deleted).length === 0) removeStorageValue(at);
    else writeStorageJson(at, deleted);
  };

  return {
    has: (recordKey) => held.has(recordKey),
    noteLocal(before, after) {
      if (!storageKey()) return;
      const deleted = read();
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
      if (changed) write(deleted);
    },
    noteRemote(local, remote) {
      const still: Record<string, number> = {};
      for (const [recordKey, deletedVersion] of Object.entries(read())) {
        const theirs = remote[recordKey];
        // Gone already, or changed on another device after the version deleted here.
        if (!theirs || theirs.t > deletedVersion || recordKey in local) continue;
        still[recordKey] = deletedVersion;
      }
      held = new Set(Object.keys(still));
      write(still);
      return held.size > 0;
    },
    settle(recordKeys) {
      const deleted = read();
      const confirmed = recordKeys.filter((recordKey) => recordKey in deleted);
      if (confirmed.length === 0) return;
      for (const recordKey of confirmed) delete deleted[recordKey];
      write(deleted);
    },
    reset() {
      held = new Set();
    },
  };
}
