import type {
  MemoryRoomDrillScoreRow,
  MemoryRoomRecallAttemptRow,
  MemoryRoomStudyNoteRow,
  MemoryRoomStudyRows,
} from '@/platform/api/memoryRoomStudyApi';
import { MAX_SYNC_REQUEST_BYTES, utf8Bytes } from '@/store/persistence/sync/requestBudget';
import type { MemoryRoomDrillKind, MemoryRoomDrillScore } from './drillScores';
import type { MemoryRoomRecallGrade, StoredRecallAttempt } from './recallGrades';
import { MAX_ROOM_NOTE, type MemoryRoomNoteRow } from './roomNotes';
import {
  EMPTY_STUDY_TOMBSTONES,
  parseRecallTombstoneKey,
  recallTombstoneKey,
  type StudyTombstones,
} from './studySyncLedger';

/** A recall attempt with its write stamp filled in (`at` when it never had one). */
export type SyncedRecallAttempt = StoredRecallAttempt & Readonly<{ u: number }>;

/** Everything the engine carries, in one canonical (sorted, capped) shape. */
export interface StudySyncState {
  notes: Record<string, MemoryRoomNoteRow>;
  recall: Record<string, SyncedRecallAttempt[]>;
  drills: Record<string, MemoryRoomDrillScore[]>;
  deleted: StudyTombstones;
}

export const EMPTY_STATE: StudySyncState = {
  notes: {},
  recall: {},
  drills: {},
  deleted: EMPTY_STUDY_TOMBSTONES,
};

/** Mirrors MAX_ATTEMPTS / MAX_SCORES in the stores, and the server's per-room prune. */
const MAX_ROWS_PER_ROOM = 20;
/** Server caps (backend memory_room_study_api.go). */
const MAX_ITEM_ID = 200;
const MAX_RECALL_GRADES = 16;
const MAX_DRILL_ROUNDS = 100_000;
const MAX_DRILL_MS = 86_400_000;
/** Server takes 5000 rows per PUT; stay well under, and under the byte budget. */
const MAX_ROWS_PER_REQUEST = 2000;
/** Requests one push may cost — 16,000 rows, more than a full house holds. */
export const MAX_PUSH_REQUESTS = 8;

const DRILL_KINDS: ReadonlySet<string> = new Set<MemoryRoomDrillKind>(['dots', 'pairs', 'blitz']);

/** One side's view of a mutable row: `value` is null for a tombstone. */
type Entry<V> = { stamp: number; value: V | null };
type RecallEntry = Entry<readonly (MemoryRoomRecallGrade | null)[]> & {
  itemId: string;
  at: number;
};

function drillKey(itemId: string, score: MemoryRoomDrillScore): string {
  return `${score.at}:${score.kind}:${itemId}`;
}

function newer<E extends Entry<unknown>>(held: E | undefined, next: E): E {
  // Within one side a live row and its tombstone should never coexist; if they
  // do, the later write is the truth and a tie keeps the words.
  if (!held) return next;
  if (next.stamp !== held.stamp) return next.stamp > held.stamp ? next : held;
  return held.value !== null ? held : next;
}

function noteEntries(state: StudySyncState): Map<string, Entry<string>> {
  const entries = new Map<string, Entry<string>>();
  for (const [itemId, note] of Object.entries(state.notes)) {
    entries.set(itemId, { stamp: note.at, value: note.body });
  }
  for (const [itemId, at] of Object.entries(state.deleted.notes)) {
    entries.set(itemId, newer(entries.get(itemId), { stamp: at, value: null }));
  }
  return entries;
}

function recallEntries(state: StudySyncState): Map<string, RecallEntry> {
  const entries = new Map<string, RecallEntry>();
  for (const [itemId, attempts] of Object.entries(state.recall)) {
    for (const attempt of attempts) {
      const key = recallTombstoneKey(itemId, attempt.at);
      const entry = { itemId, at: attempt.at, stamp: attempt.u, value: attempt.grades };
      entries.set(key, newer(entries.get(key), entry));
    }
  }
  for (const [key, stamp] of Object.entries(state.deleted.recall)) {
    const parsed = parseRecallTombstoneKey(key);
    if (!parsed) continue;
    entries.set(key, newer(entries.get(key), { ...parsed, stamp, value: null }));
  }
  return entries;
}

function sortedRecord<V>(entries: Iterable<[string, V]>): Record<string, V> {
  return Object.fromEntries([...entries].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
}

/**
 * One canonical state from resolved entries: sorted keys, rows in time order,
 * each room capped to its newest rows. Both sides of a merge go through here,
 * so "nothing local was newer" is a plain serialized comparison.
 */
function buildState(
  notes: Map<string, Entry<string>>,
  recall: Map<string, RecallEntry>,
  drills: Iterable<[string, MemoryRoomDrillScore]>,
): StudySyncState {
  const liveNotes: [string, MemoryRoomNoteRow][] = [];
  const deadNotes: [string, number][] = [];
  for (const [itemId, entry] of notes) {
    if (entry.value === null) deadNotes.push([itemId, entry.stamp]);
    else liveNotes.push([itemId, { body: entry.value, at: entry.stamp }]);
  }

  const attemptsByRoom = new Map<string, SyncedRecallAttempt[]>();
  const deadRecall: [string, number][] = [];
  for (const [key, entry] of recall) {
    if (entry.value === null) {
      deadRecall.push([key, entry.stamp]);
      continue;
    }
    const room = attemptsByRoom.get(entry.itemId) ?? [];
    room.push({ at: entry.at, grades: entry.value, u: entry.stamp });
    attemptsByRoom.set(entry.itemId, room);
  }
  const liveRecall: [string, SyncedRecallAttempt[]][] = [];
  for (const [itemId, attempts] of attemptsByRoom) {
    attempts.sort((a, b) => a.at - b.at);
    liveRecall.push([itemId, attempts.slice(-MAX_ROWS_PER_ROOM)]);
  }

  const scoresByRoom = new Map<string, Map<string, MemoryRoomDrillScore>>();
  for (const [itemId, score] of drills) {
    const room = scoresByRoom.get(itemId) ?? new Map<string, MemoryRoomDrillScore>();
    const key = drillKey(itemId, score);
    if (!room.has(key)) room.set(key, score);
    scoresByRoom.set(itemId, room);
  }
  const liveDrills: [string, MemoryRoomDrillScore[]][] = [];
  for (const [itemId, room] of scoresByRoom) {
    const scores = [...room.values()].sort(
      (a, b) => a.at - b.at || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0),
    );
    liveDrills.push([itemId, scores.slice(-MAX_ROWS_PER_ROOM)]);
  }

  return {
    notes: sortedRecord(liveNotes),
    recall: sortedRecord(liveRecall),
    drills: sortedRecord(liveDrills),
    deleted: { notes: sortedRecord(deadNotes), recall: sortedRecord(deadRecall) },
  };
}

function* drillPairs(
  log: Readonly<Record<string, readonly MemoryRoomDrillScore[]>>,
): Generator<[string, MemoryRoomDrillScore]> {
  for (const [itemId, scores] of Object.entries(log)) {
    for (const score of scores) {
      // Rebuilt field by field so an absent `ms` is absent, not `undefined`:
      // the canonical form has to serialize the same on both sides of a merge.
      const row: MemoryRoomDrillScore = {
        at: score.at,
        kind: score.kind,
        score: score.score,
        rounds: score.rounds,
        ...(typeof score.ms === 'number' ? { ms: score.ms } : {}),
      };
      yield [itemId, row];
    }
  }
}

export function canonical(state: StudySyncState): StudySyncState {
  return buildState(noteEntries(state), recallEntries(state), drillPairs(state.drills));
}

export function hasRows(state: StudySyncState): boolean {
  return [state.notes, state.recall, state.drills, state.deleted.notes, state.deleted.recall].some(
    (section) => Object.keys(section).length > 0,
  );
}

/**
 * Last write wins per row, ties to the remote — the server keeps its stored
 * row on an equal stamp. A tombstone is just another write, so the same rule
 * decides between "cleared there" and "edited here".
 */
export function mergeStudyState(local: StudySyncState, remote: StudySyncState): StudySyncState {
  const pick = <E extends Entry<unknown>>(mine: Map<string, E>, theirs: Map<string, E>) => {
    const merged = new Map(mine);
    for (const [key, incoming] of theirs) {
      const held = merged.get(key);
      if (!held || incoming.stamp >= held.stamp) merged.set(key, incoming);
    }
    return merged;
  };
  return buildState(
    pick(noteEntries(local), noteEntries(remote)),
    pick(recallEntries(local), recallEntries(remote)),
    // Remote first: for the same (room, kind, time) the account's copy stands.
    [...drillPairs(remote.drills), ...drillPairs(local.drills)],
  );
}

function validItemId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ITEM_ID &&
    value.trim() === value &&
    !value.includes('\u0000')
  );
}

function validTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function validGrades(value: unknown): value is (MemoryRoomRecallGrade | null)[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_RECALL_GRADES &&
    value.every((grade) => grade === 'got' || grade === 'missed' || grade === null)
  );
}

function validDrill(score: {
  at: unknown;
  kind: unknown;
  score: unknown;
  rounds: unknown;
  ms?: unknown;
}): boolean {
  return (
    validTime(score.at) &&
    typeof score.kind === 'string' &&
    DRILL_KINDS.has(score.kind) &&
    typeof score.score === 'number' &&
    score.score >= 0 &&
    score.score <= 1 &&
    typeof score.rounds === 'number' &&
    Number.isInteger(score.rounds) &&
    score.rounds >= 0 &&
    score.rounds <= MAX_DRILL_ROUNDS &&
    (score.ms === undefined ||
      score.ms === null ||
      (typeof score.ms === 'number' && score.ms >= 0 && score.ms <= MAX_DRILL_MS))
  );
}

/** Wire rows → the store's shape. Anything malformed is dropped, never trusted. */
export function studyStateFromRows(rows: MemoryRoomStudyRows): StudySyncState {
  const notes = new Map<string, Entry<string>>();
  for (const row of rows.notes) {
    const stamp = Date.parse(row.updatedAt);
    if (!validItemId(row.itemId) || !Number.isFinite(stamp)) continue;
    if (row.deleted) {
      notes.set(row.itemId, { stamp, value: null });
    } else if (typeof row.body === 'string' && row.body && row.body.length <= MAX_ROOM_NOTE) {
      notes.set(row.itemId, { stamp, value: row.body });
    }
  }
  const recall = new Map<string, RecallEntry>();
  for (const row of rows.recall) {
    const stamp = Date.parse(row.updatedAt);
    if (!validItemId(row.itemId) || !validTime(row.at) || !Number.isFinite(stamp)) continue;
    const key = recallTombstoneKey(row.itemId, row.at);
    if (row.deleted) {
      recall.set(key, { itemId: row.itemId, at: row.at, stamp, value: null });
    } else if (validGrades(row.grades)) {
      recall.set(key, { itemId: row.itemId, at: row.at, stamp, value: row.grades });
    }
  }
  const drills: [string, MemoryRoomDrillScore][] = [];
  for (const row of rows.drills) {
    if (!validItemId(row.itemId) || !validDrill(row)) continue;
    drills.push([
      row.itemId,
      {
        at: row.at,
        kind: row.kind,
        score: row.score,
        rounds: row.rounds,
        ...(typeof row.ms === 'number' ? { ms: row.ms } : {}),
      },
    ]);
  }
  return buildState(notes, recall, drills);
}

export type PendingRow = { key: string; signature: string; stamp: number } & (
  | { section: 'notes'; row: MemoryRoomStudyNoteRow }
  | { section: 'recall'; row: MemoryRoomRecallAttemptRow }
  | { section: 'drills'; row: MemoryRoomDrillScoreRow }
);

/**
 * The server rejects a stamp more than a few minutes ahead of its clock, so a
 * device with a fast clock sends "now" instead of syncing nothing at all.
 */
function pushableStamp(stamp: number, now: number): string {
  return new Date(Math.max(1, Math.min(stamp, now))).toISOString();
}

/**
 * Every row of `state` as the wire would carry it, keyed for acknowledgement.
 * A row the server would refuse (a blank or over-long note, an attempt dated in
 * the future, a score out of range) is left out: it stays on this device
 * rather than taking the rest of the push down with it.
 */
export function studyStateToRows(state: StudySyncState, now = Date.now()): PendingRow[] {
  const rows: PendingRow[] = [];
  for (const [itemId, note] of Object.entries(state.notes)) {
    const body = note.body.replaceAll('\u0000', '');
    if (!validItemId(itemId) || !body.trim() || body.length > MAX_ROOM_NOTE) continue;
    rows.push({
      section: 'notes',
      key: `n:${itemId}`,
      signature: String(note.at),
      stamp: note.at,
      row: { itemId, body, updatedAt: pushableStamp(note.at, now) },
    });
  }
  for (const [itemId, at] of Object.entries(state.deleted.notes)) {
    if (!validItemId(itemId)) continue;
    rows.push({
      section: 'notes',
      key: `n:${itemId}`,
      signature: `x${at}`,
      stamp: at,
      row: { itemId, body: '', updatedAt: pushableStamp(at, now), deleted: true },
    });
  }
  for (const [itemId, attempts] of Object.entries(state.recall)) {
    if (!validItemId(itemId)) continue;
    for (const attempt of attempts) {
      if (!validTime(attempt.at) || attempt.at > now || !validGrades(attempt.grades)) continue;
      rows.push({
        section: 'recall',
        key: `r:${recallTombstoneKey(itemId, attempt.at)}`,
        signature: String(attempt.u),
        stamp: attempt.u,
        row: {
          itemId,
          at: attempt.at,
          grades: [...attempt.grades],
          updatedAt: pushableStamp(attempt.u, now),
        },
      });
    }
  }
  for (const [key, stamp] of Object.entries(state.deleted.recall)) {
    const parsed = parseRecallTombstoneKey(key);
    if (!parsed || !validItemId(parsed.itemId) || parsed.at > now) continue;
    rows.push({
      section: 'recall',
      key: `r:${key}`,
      signature: `x${stamp}`,
      stamp,
      row: {
        itemId: parsed.itemId,
        at: parsed.at,
        grades: [],
        updatedAt: pushableStamp(stamp, now),
        deleted: true,
      },
    });
  }
  for (const [itemId, scores] of Object.entries(state.drills)) {
    if (!validItemId(itemId)) continue;
    for (const score of scores) {
      if (!validDrill(score) || score.at > now) continue;
      rows.push({
        section: 'drills',
        key: `d:${drillKey(itemId, score)}`,
        signature: '1',
        stamp: score.at,
        row: {
          itemId,
          at: score.at,
          kind: score.kind,
          score: score.score,
          rounds: score.rounds,
          ...(typeof score.ms === 'number' ? { ms: score.ms } : {}),
        },
      });
    }
  }
  return rows;
}

export function chunkRows(rows: readonly PendingRow[]): PendingRow[][] {
  const chunks: PendingRow[][] = [];
  let current: PendingRow[] = [];
  let bytes = 0;
  for (const row of rows) {
    const size = utf8Bytes(JSON.stringify(row.row)) + 1;
    if (
      current.length > 0 &&
      (current.length >= MAX_ROWS_PER_REQUEST || bytes + size > MAX_SYNC_REQUEST_BYTES)
    ) {
      chunks.push(current);
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function requestBody(chunk: readonly PendingRow[]): MemoryRoomStudyRows {
  const body: MemoryRoomStudyRows = { notes: [], recall: [], drills: [] };
  for (const pending of chunk) {
    if (pending.section === 'notes') body.notes.push(pending.row);
    else if (pending.section === 'recall') body.recall.push(pending.row);
    else body.drills.push(pending.row);
  }
  return body;
}
