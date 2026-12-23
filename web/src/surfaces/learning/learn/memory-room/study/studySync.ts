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
 * What the account is known to hold (`row key → write signature`), plus the
 * monotonic counters guarding in-flight pushes/pulls and the UI saved flag.
 *
 * Kept in `sessionStorage` (tab-scoped, wiped on reset/sign-out) rather than
 * module scope so no state outlives the account session or leaks across
 * runtimes or module reloads.
 */
const STUDY_SYNC_META_KEY = `${KEY}:meta`;
const STUDY_SAVED_EVENT = 'linearbits:study-saved-to-account';
const LOCAL_WRITE_SENTINEL: StudySyncState = Object.freeze({
  notes: {},
  recall: {},
  drills: {},
  deleted: EMPTY_STATE.deleted,
});

interface StudySyncMeta {
  scope: string;
  generation: number;
  localWrites: number;
  savedToAccount: boolean;
  acknowledged: Record<string, string>;
}

function emptyMeta(): StudySyncMeta {
  return {
    scope: learningEventQueueScope(),
    generation: 0,
    localWrites: 0,
    savedToAccount: false,
    acknowledged: {},
  };
}

function readMeta(): StudySyncMeta {
  try {
    if (typeof sessionStorage === 'undefined') return emptyMeta();
    const raw = sessionStorage.getItem(STUDY_SYNC_META_KEY);
    if (!raw) return emptyMeta();
    const parsed = JSON.parse(raw) as Partial<StudySyncMeta> | null;
    const scope = learningEventQueueScope();
    if (!parsed || typeof parsed !== 'object' || parsed.scope !== scope) return emptyMeta();
    return {
      scope,
      generation: typeof parsed.generation === 'number' ? parsed.generation : 0,
      localWrites: typeof parsed.localWrites === 'number' ? parsed.localWrites : 0,
      savedToAccount: parsed.savedToAccount === true,
      acknowledged:
        parsed.acknowledged && typeof parsed.acknowledged === 'object'
          ? (parsed.acknowledged as Record<string, string>)
          : {},
    };
  } catch {
    return emptyMeta();
  }
}

function writeMeta(meta: StudySyncMeta): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STUDY_SYNC_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Private mode or full sessionStorage: server merges are idempotent.
  }
}

function notifySavedListeners(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(STUDY_SAVED_EVENT));
}

function setSavedToAccount(next: boolean): void {
  const meta = readMeta();
  if (meta.savedToAccount === next) return;
  writeMeta({ ...meta, savedToAccount: next });
  notifySavedListeners();
}

function acknowledge(meta: StudySyncMeta, rows: readonly PendingRow[]): StudySyncMeta {
  const acknowledged = { ...meta.acknowledged };
  for (const row of rows) acknowledged[row.key] = row.signature;
  return { ...meta, acknowledged };
}

async function pushStudyState(
  state: StudySyncState,
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const initial = readMeta();
  const startedAt = { generation: initial.generation, localWrites: initial.localWrites };
  const pending = studyStateToRows(state)
    .filter((row) => initial.acknowledged[row.key] !== row.signature)
    // Newest first: the request budget drops from the tail.
    .sort((a, b) => b.stamp - a.stamp);
  const chunks = chunkRows(pending);
  let result: SyncResult = SYNC_OK;
  for (const chunk of chunks.slice(0, MAX_PUSH_REQUESTS)) {
    result = await pushMemoryRoomStudy(requestBody(chunk), opts);
    if (!result.ok) return result;
    const latest = readMeta();
    if (latest.generation !== startedAt.generation) return result;
    writeMeta(acknowledge(latest, chunk));
  }
  if (chunks.length > MAX_PUSH_REQUESTS) {
    // The tail is still only on this device; keep the unpushed marker armed so
    // the next load merges it instead of replacing it away.
    return { ok: false, retryable: true, status: result.status, code: 'rows_capped_pending' };
  }
  if (readMeta().localWrites === startedAt.localWrites) setSavedToAccount(true);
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

const studySync = createServerSync<StudySyncState>({
  key: KEY,
  empty: EMPTY_STATE,
  pull: async () => {
    const startedAt = readMeta().generation;
    const pulled = await pullMemoryRoomStudy();
    if (!pulled.ok || !pulled.data) return null;
    const remote = studyStateFromRows(pulled.data);
    const current = readMeta();
    if (current.generation !== startedAt) return remote;
    writeMeta(
      acknowledge(
        { ...current, acknowledged: {} },
        studyStateToRows(remote, Number.POSITIVE_INFINITY),
      ),
    );
    claimUnreconciledLocalWork();
    return remote;
  },
  push: pushStudyState,
  merge: mergeStudyState,
  // The stores wrote the learner's change themselves; only a value the engine
  // applies (a pull, a merge, a reset) is written back through them — and only
  // the sections that actually differ, so an unchanged room does not re-render.
  persist: (value) => {
    if (value === LOCAL_WRITE_SENTINEL) return;
    const held = snapshot();
    if (!sameJson(held.notes, value.notes)) applyRoomNotesFromSync(value.notes);
    if (!sameJson(held.recall, value.recall)) applyRecallLogFromSync(value.recall);
    if (!sameJson(held.drills, value.drills)) applyDrillLogFromSync(value.drills);
    adoptStudyTombstones(value.deleted);
  },
  onReset: () => {
    const prev = readMeta();
    writeMeta({
      ...emptyMeta(),
      generation: prev.generation + 1,
      savedToAccount: false,
    });
    // Gone entirely, not merely emptied: the next session on this browser has
    // not been reconciled with anyone's account yet.
    clearStudySyncLedger();
    notifySavedListeners();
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
  const meta = readMeta();
  const changed = meta.savedToAccount;
  writeMeta({ ...meta, localWrites: meta.localWrites + 1, savedToAccount: false });
  if (changed) notifySavedListeners();
  // The engine only forwards this sentinel to `persist`, which skips it here:
  // the store already wrote the change, and the push re-reads the copy.
  studySync.save(LOCAL_WRITE_SENTINEL);
});

function subscribeSaved(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(STUDY_SAVED_EVENT, handler);
  return () => {
    window.removeEventListener(STUDY_SAVED_EVENT, handler);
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
    () => readMeta().savedToAccount,
    () => false,
  );
}

/** @internal test-only */
export const studySyncForTests = studySync;

/** @internal test-only — back to a signed-out, never-reconciled browser. */
export function resetStudySyncForTests(): void {
  studySync.reset();
}
