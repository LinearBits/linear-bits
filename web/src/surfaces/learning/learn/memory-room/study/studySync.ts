/**
 * Account sync for the memory-room study state: the learner's own sentence per
 * room (`roomNotes`), the recall log that drives the Leitner queue
 * (`recallGrades`) and the drill scores (`drillScores`).
 *
 * The three stores stay the browser copy and keep their own keys and formats;
 * this module plugs them into the shared local-first engine so they follow the
 * same lifecycle as every other synced store — hydrate on sign-in, merge a
 * guest's work up on sign-up, push debounced edits, flush before sign-out,
 * reset on account cleanup.
 *
 * Server contract (`/api/learning/memory-room-study`): rows merge per key.
 * Notes and recall attempts are last-write-wins on the client's write stamp,
 * and a cleared one is a tombstone row carrying the clear time, so it is
 * ordered against an edit made on another device instead of being undone by
 * it. Drill scores are immutable observations and simply union.
 */
import { useSyncExternalStore } from 'react';
import type { SyncStore } from '@/store/createSyncStore';
import { SYNC_OK, type SyncResult } from '@/lib/network/syncResult';
import { pullMemoryRoomStudy, pushMemoryRoomStudy } from '@/platform/api/memoryRoomStudyApi';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { writeStorageText } from '@/store/persistence/storage';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { applyDrillLogFromSync, readDrillLogForSync } from './drillScores';
import { applyRecallLogFromSync, readRecallLogForSync } from './recallGrades';
import { applyRoomNotesFromSync, readRoomNotesForSync } from './roomNotes';
import {
  adoptStudyTombstones,
  clearStudySyncLedger,
  MEMORY_ROOM_STUDY_SYNC_KEY,
  onStudyLocalWrite,
  readStudyTombstones,
  studySyncAdopted,
} from './studySyncLedger';
import {
  canonical,
  chunkRows,
  EMPTY_STATE,
  hasRows,
  MAX_PUSH_REQUESTS,
  mergeStudyState,
  requestBody,
  studyStateFromRows,
  studyStateToRows,
  type PendingRow,
  type StudySyncState,
  type SyncedRecallAttempt,
} from './studySyncRows';

export { mergeStudyState, studyStateFromRows, studyStateToRows };

const KEY = MEMORY_ROOM_STUDY_SYNC_KEY;

/** The browser copy, read fresh from the three stores and the tombstone ledger. */
function snapshot(): StudySyncState {
  const recall: Record<string, SyncedRecallAttempt[]> = {};
  for (const [itemId, attempts] of Object.entries(readRecallLogForSync())) {
    recall[itemId] = attempts.map((attempt) => ({ ...attempt, u: attempt.u ?? attempt.at }));
  }
  return canonical({
    notes: { ...readRoomNotesForSync() },
    recall,
    drills: Object.fromEntries(
      Object.entries(readDrillLogForSync()).map(([itemId, scores]) => [itemId, [...scores]]),
    ),
    deleted: readStudyTombstones(),
  });
}

/**
 * What the account is known to hold, as `row key → write signature`. The
 * engine hands `push` the whole store on every edit; without this, grading one
 * recall prompt would re-send every attempt and score the learner has ever
 * made. Seeded from each pull and extended by each acknowledged push. Memory
 * only: a reload simply starts from the next pull.
 */
const acknowledged = new Map<string, string>();
/** Bumped on reset, so a request that outlives its account cannot mark rows. */
let generation = 0;

function acknowledge(rows: readonly PendingRow[]): void {
  for (const row of rows) acknowledged.set(row.key, row.signature);
}

/** Bumped by every learner write, so an ack for older state cannot claim the newer one. */
let localWrites = 0;
let savedToAccount = false;
const savedListeners = new Set<() => void>();

function setSavedToAccount(next: boolean): void {
  if (savedToAccount === next) return;
  savedToAccount = next;
  for (const listener of savedListeners) listener();
}

async function pushStudyState(
  state: StudySyncState,
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const startedAt = { generation, localWrites };
  const pending = studyStateToRows(state)
    .filter((row) => acknowledged.get(row.key) !== row.signature)
    // Newest first: the request budget drops from the tail.
    .sort((a, b) => b.stamp - a.stamp);
  const chunks = chunkRows(pending);
  let result: SyncResult = SYNC_OK;
  for (const chunk of chunks.slice(0, MAX_PUSH_REQUESTS)) {
    result = await pushMemoryRoomStudy(requestBody(chunk), opts);
    if (!result.ok) return result;
    if (generation !== startedAt.generation) return result;
    acknowledge(chunk);
  }
  if (chunks.length > MAX_PUSH_REQUESTS) {
    // The tail is still only on this device; keep the unpushed marker armed so
    // the next load merges it instead of replacing it away.
    return { ok: false, retryable: true, status: result.status, code: 'rows_capped_pending' };
  }
  if (localWrites === startedAt.localWrites) setSavedToAccount(true);
  return result;
}

/**
 * Study state written before this sync existed has no reconciled mark and no
 * unpushed marker, so an account load would REPLACE it with the account's
 * (empty) copy — deleting exactly the notes and recall history sync is meant
 * to rescue. Sign-out and account switches wipe these keys, so whatever is
 * still here belongs to the session being hydrated: claim it as unpushed, and
 * the engine merges it up instead. The marker is the engine's own
 * (`<key>:unpushed`, value = owning profile scope).
 */
function claimUnreconciledLocalWork(): void {
  if (studySyncAdopted() || !hasRows(snapshot())) return;
  writeStorageText(`${KEY}:unpushed`, learningEventQueueScope());
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** True while a learner write is being reported to the engine (already on disk). */
let reportingLocalWrite = false;

const studySync = createServerSync<StudySyncState>({
  key: KEY,
  empty: EMPTY_STATE,
  pull: async () => {
    const startedAt = generation;
    const pulled = await pullMemoryRoomStudy();
    if (!pulled.ok || !pulled.data) return null;
    const remote = studyStateFromRows(pulled.data);
    if (generation !== startedAt) return remote;
    acknowledged.clear();
    acknowledge(studyStateToRows(remote, Number.POSITIVE_INFINITY));
    claimUnreconciledLocalWork();
    return remote;
  },
  push: pushStudyState,
  merge: mergeStudyState,
  // The stores wrote the learner's change themselves; only a value the engine
  // applies (a pull, a merge, a reset) is written back through them — and only
  // the sections that actually differ, so an unchanged room does not re-render.
  persist: (value) => {
    if (reportingLocalWrite) return;
    const held = snapshot();
    if (!sameJson(held.notes, value.notes)) applyRoomNotesFromSync(value.notes);
    if (!sameJson(held.recall, value.recall)) applyRecallLogFromSync(value.recall);
    if (!sameJson(held.drills, value.drills)) applyDrillLogFromSync(value.drills);
    adoptStudyTombstones(value.deleted);
  },
  onReset: () => {
    generation += 1;
    acknowledged.clear();
    // Gone entirely, not merely emptied: the next session on this browser has
    // not been reconciled with anyone's account yet.
    clearStudySyncLedger();
    setSavedToAccount(false);
  },
  debounceMs: 800,
});

// The engine reads and writes the browser copy through `get` / `set` alone, and
// the copy lives in the three stores' own keys — so this is a live view over
// them rather than a second in-memory value that could drift from storage.
studySync.attach({
  get: snapshot,
  set: (next: StudySyncState) => {
    studySync.save(next);
  },
} as SyncStore<StudySyncState>);

onStudyLocalWrite(() => {
  localWrites += 1;
  setSavedToAccount(false);
  reportingLocalWrite = true;
  try {
    // The engine only forwards this value to `persist`, which skips it here:
    // the store already wrote the change, and the push re-reads the copy.
    studySync.save(EMPTY_STATE);
  } finally {
    reportingLocalWrite = false;
  }
});

function subscribeSaved(listener: () => void): () => void {
  savedListeners.add(listener);
  return () => {
    savedListeners.delete(listener);
  };
}

/**
 * True once the account has acknowledged everything the learner has written.
 * False for guests, while a push is pending, and after one failed — which is
 * exactly when "saved" still only means "on this device".
 */
export function useStudySavedToAccount(): boolean {
  return useSyncExternalStore(
    subscribeSaved,
    () => savedToAccount,
    () => false,
  );
}

/** @internal test-only */
export const studySyncForTests = studySync;

/** @internal test-only — back to a signed-out, never-reconciled browser. */
export function resetStudySyncForTests(): void {
  studySync.reset();
}
