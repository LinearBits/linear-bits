import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { mergeReadings } from '@/store/persistence/sync/mergeStrategies';
import { deleteRead, pullReads, pushReads, type LessonReadRow } from '@/platform';
import { createPendingDeletes } from '@/store/persistence/sync/pendingDeletes';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { readStorageJson } from './storage';
import { emitPlatformEvent } from '@/lib/extensions/events';
import { trimToNull } from '@/lib/utils/trimToNull';

/**
 * Which lessons the learner has read. A read lesson satisfies the prerequisite
 * MasteryLookup and counts toward course completion. Synced to `lesson_reads`
 * when the user is signed in.
 */
export interface ReadingData {
  /** itemId → epoch ms when marked read. */
  readings: Record<string, number>;
}

const KEY = STORAGE_KEYS.READINGS;
const EMPTY: ReadingData = { readings: {} };

/**
 * Local tombstones for DELETE that hasn't been ack'd — survive hydrate merges,
 * and survive the tab: they are persisted under the active profile scope so an
 * offline unmark cannot be undone by the next hydrate, and so the previous
 * account's tombstones never apply to the next one on a shared browser.
 */
const pendingDeletes = createPendingDeletes({
  storageKey: () => `${KEY}:deletes:${learningEventQueueScope()}`,
  send: (id, deletedAt) => deleteRead(id, deletedAt),
});

function normalizeId(id: string): string | null {
  return trimToNull(id);
}

function applyPendingDeletes(data: ReadingData): ReadingData {
  if (pendingDeletes.size === 0) return data;
  const readings = { ...(data.readings ?? {}) };
  let changed = false;
  for (const id of Object.keys(readings)) {
    if (pendingDeletes.has(id)) {
      delete readings[id];
      changed = true;
    }
  }
  return changed ? { readings } : data;
}

function isPlainReadingsMap(value: unknown): value is Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every((n) => typeof n === 'number' && Number.isFinite(n));
}

function isReadingData(value: unknown): value is ReadingData {
  if (!value || typeof value !== 'object') return false;
  return isPlainReadingsMap((value as Partial<ReadingData>).readings);
}

function load(): ReadingData {
  const raw = readStorageJson<ReadingData>(KEY, { readings: {} }, isReadingData);
  const readings: Record<string, number> = {};
  for (const [id, at] of Object.entries(raw.readings)) {
    const key = normalizeId(id);
    if (key && at > 0) readings[key] = Math.round(at);
  }
  return { readings };
}

function rowsToData(rows: LessonReadRow[]): ReadingData {
  const readings: Record<string, number> = {};
  for (const row of rows) {
    if (row.deletedAt !== undefined) continue;
    const id = normalizeId(row.itemId);
    if (!id) continue;
    const at = Date.parse(row.readAt);
    if (Number.isFinite(at) && at > 0) readings[id] = at;
  }
  return { readings };
}

/**
 * Lessons the server says were marked unread (itemId → epoch ms), from the last
 * pull. `merge` drops this device's reads from before that, or the union would
 * mark the lesson read again everywhere.
 */
let pulledUnreads: ReadonlyMap<string, number> = new Map();

function rowUnreads(rows: LessonReadRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const id = row.deletedAt === undefined ? null : normalizeId(row.itemId);
    const at = row.deletedAt === undefined ? NaN : Date.parse(row.deletedAt);
    if (id && Number.isFinite(at)) out.set(id, Math.max(at, out.get(id) ?? 0));
  }
  return out;
}

function dropUnreads(data: ReadingData, unreads: ReadonlyMap<string, number>): ReadingData {
  if (unreads.size === 0) return data;
  let readings: Record<string, number> | null = null;
  for (const [id, at] of Object.entries(data.readings)) {
    const unreadAt = unreads.get(id);
    if (unreadAt === undefined || at > unreadAt) continue;
    readings ??= { ...data.readings };
    delete readings[id];
  }
  return readings ? { readings } : data;
}

function dataToRows(data: ReadingData): LessonReadRow[] {
  return Object.entries(data.readings).map(([itemId, readAt]) => ({
    itemId,
    readAt: new Date(readAt).toISOString(),
  }));
}

const readingSync = createServerSync<ReadingData>({
  key: KEY,
  // Same wave as activity: first-run tour and the welcome card treat empty
  // readings as "never studied". Marking hydrate complete before this pull
  // would burn the one-shot walkthrough on a returning learner.
  hydratePriority: 2,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullReads();
    if (!pulled.ok) return null;
    pulledUnreads = rowUnreads(pulled.data ?? []);
    const data = applyPendingDeletes(rowsToData(pulled.data ?? []));
    // Deletes recorded while signed out (or abandoned by a failed retry loop) go
    // out now — after filtering this response, so an ack that lands mid-pull
    // cannot release the tombstone before it has been applied.
    pendingDeletes.resume();
    return data;
  },
  push: (data, opts) => pushReads(dataToRows(applyPendingDeletes(data)), opts),
  fromPushValue: (rows) =>
    Array.isArray(rows) ? applyPendingDeletes(rowsToData(rows as LessonReadRow[])) : null,
  merge: (local, remote) =>
    applyPendingDeletes(dropUnreads(mergeReadings(local, remote), pulledUnreads)),
  pendingDeletes,
  // Sign-out / account switch stops this session's DELETEs. The tombstones stay
  // persisted under the account's profile scope for its next session; user B's
  // scope key differs, so A's un-acked delete never strips B's readings.
  onReset: () => {
    pendingDeletes.clear();
    pulledUnreads = new Map();
  },
});

const store = createSyncStore<ReadingData>(KEY, load, readingSync.save);
readingSync.attach(store);

/** @internal test-only */
export const readingSyncForTests = readingSync;

export function useReadings(): ReadingData {
  return store.use();
}

export function readingSnapshot(): ReadingData {
  return store.get();
}

export function readingToRows(data: ReadingData): LessonReadRow[] {
  return dataToRows(data);
}

export function markRead(itemId: string, courseId: string | null = null): void {
  const id = normalizeId(itemId);
  if (!id) return;
  // Re-reading a lesson cancels the pending delete: the tombstone outlives the
  // tab now, so leaving it armed would strip the fresh read on the next hydrate.
  pendingDeletes.forget(id);
  let transitioned = false;
  store.update((d) => {
    const readings = d.readings ?? {};
    if (readings[id]) return d;
    transitioned = true;
    return { readings: { ...readings, [id]: Date.now() } };
  });
  if (transitioned) {
    emitPlatformEvent('lesson.completed', { lessonId: id, courseId });
  }
}

export function unmarkRead(itemId: string): void {
  const id = normalizeId(itemId);
  if (!id) return;
  store.update((d) => {
    const readings = d.readings ?? {};
    if (!readings[id]) return d;
    const next = { ...readings };
    delete next[id];
    return { readings: next };
  });
  // PUT is upsert-only — clear the server row so the next hydrate cannot restore it.
  // Keep a tombstone until DELETE is ack'd so a failed delete can't resurrect on pull.
  // Tracked even while sync is inactive: an offline unmark left no record at all,
  // so the first hydrate after signing in marked the lesson read again.
  pendingDeletes.track(id);
}

export function isRead(itemId: string): boolean {
  const id = normalizeId(itemId);
  return id ? !!store.get().readings?.[id] : false;
}

export function readFor(data: ReadingData, itemId: string): boolean {
  const id = normalizeId(itemId);
  return id ? !!data.readings?.[id] : false;
}

/** Whether one lesson is marked read — re-renders only when that flag flips. */
export function useReadingDone(itemId: string): boolean {
  return store.useSelector((d) => readFor(d, itemId));
}
