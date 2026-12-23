/**
 * What the three study stores (notes, recall log, drill scores) share with
 * their account sync, kept in a module none of them has to import the sync
 * engine to reach:
 *
 *  - Tombstones. The server merges last-write-wins per row, so "the learner
 *    cleared this" has to be a row too — otherwise the next pull, or another
 *    device still holding the old copy, brings the cleared note straight back.
 *    They are recorded for guests as well: a clear made before signing in must
 *    still win over whatever the account holds.
 *  - A local-write signal, so the engine learns that something changed without
 *    the stores depending on it.
 */
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';

export const MEMORY_ROOM_STUDY_SYNC_KEY = STORAGE_KEYS.MEMORY_ROOM_STUDY_SYNC;

/** Clear time (epoch ms) per cleared row. Recall rows are keyed by `recallTombstoneKey`. */
export type StudyTombstones = Readonly<{
  notes: Readonly<Record<string, number>>;
  recall: Readonly<Record<string, number>>;
}>;

export const EMPTY_STUDY_TOMBSTONES: StudyTombstones = { notes: {}, recall: {} };

/** Tombstones kept per section; the oldest fall out first. */
const MAX_TOMBSTONES = 1000;

/** `at` leads so the item id — which may itself contain a colon — stays whole. */
export function recallTombstoneKey(itemId: string, attemptAt: number): string {
  return `${attemptAt}:${itemId}`;
}

export function parseRecallTombstoneKey(key: string): { itemId: string; at: number } | null {
  const cut = key.indexOf(':');
  if (cut <= 0) return null;
  const at = Number(key.slice(0, cut));
  const itemId = key.slice(cut + 1);
  return Number.isSafeInteger(at) && at > 0 && itemId ? { itemId, at } : null;
}

function stamps(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return out;
  for (const [key, at] of Object.entries(value as Record<string, unknown>)) {
    if (key && typeof at === 'number' && Number.isFinite(at) && at > 0) out[key] = at;
  }
  return out;
}

type Ledger = StudyTombstones & Readonly<{ adopted: boolean }>;

/** Garbage in storage must not reach state — normalize on read. */
function readLedger(): Ledger {
  const raw = readStorageText(MEMORY_ROOM_STUDY_SYNC_KEY);
  if (!raw) return { ...EMPTY_STUDY_TOMBSTONES, adopted: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...EMPTY_STUDY_TOMBSTONES, adopted: false };
    }
    const ledger = parsed as { notes?: unknown; recall?: unknown; adopted?: unknown };
    return {
      notes: stamps(ledger.notes),
      recall: stamps(ledger.recall),
      adopted: ledger.adopted === true,
    };
  } catch {
    return { ...EMPTY_STUDY_TOMBSTONES, adopted: false };
  }
}

function newest(entries: Readonly<Record<string, number>>): Record<string, number> {
  const list = Object.entries(entries);
  if (list.length <= MAX_TOMBSTONES) return { ...entries };
  return Object.fromEntries(list.sort((a, b) => b[1] - a[1]).slice(0, MAX_TOMBSTONES));
}

function writeLedger(next: Ledger): void {
  writeStorageText(
    MEMORY_ROOM_STUDY_SYNC_KEY,
    JSON.stringify({
      v: 1,
      adopted: next.adopted,
      notes: newest(next.notes),
      recall: newest(next.recall),
    }),
  );
}

export function readStudyTombstones(): StudyTombstones {
  const { notes, recall } = readLedger();
  return { notes, recall };
}

/**
 * True once this browser's study state has been reconciled with an account.
 * Study state written before sync existed carries no such mark, which is how
 * the first pull knows to merge it up instead of replacing it away.
 */
export function studySyncAdopted(): boolean {
  return readLedger().adopted;
}

/** The sync engine's write: the account's tombstones, and the reconciled mark. */
export function adoptStudyTombstones(next: StudyTombstones): void {
  writeLedger({ notes: next.notes, recall: next.recall, adopted: true });
}

export function clearStudySyncLedger(): void {
  removeStorageValue(MEMORY_ROOM_STUDY_SYNC_KEY);
}

function withStamp(section: 'notes' | 'recall', key: string, at: number | null): void {
  const held = readLedger();
  if (at === null && !(key in held[section])) return;
  const entries = { ...held[section] };
  if (at === null) delete entries[key];
  else entries[key] = at;
  writeLedger({ ...held, [section]: entries });
}

export function markRoomNoteDeleted(itemId: string, at = Date.now()): void {
  withStamp('notes', itemId, at);
}

/** The note exists again, so a stale tombstone must not strip it on the next merge. */
export function forgetRoomNoteDeleted(itemId: string): void {
  withStamp('notes', itemId, null);
}

export function markRecallAttemptDeleted(itemId: string, attemptAt: number, at = Date.now()): void {
  withStamp('recall', recallTombstoneKey(itemId, attemptAt), at);
}

export function forgetRecallAttemptDeleted(itemId: string, attemptAt: number): void {
  withStamp('recall', recallTombstoneKey(itemId, attemptAt), null);
}

const STUDY_LOCAL_WRITE_EVENT = 'linearbits:study-local-write';

/** The sync engine subscribes here; the stores only ever announce. */
export function onStudyLocalWrite(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(STUDY_LOCAL_WRITE_EVENT, handler);
  return () => {
    window.removeEventListener(STUDY_LOCAL_WRITE_EVENT, handler);
  };
}

/** Call after a learner-made change reached storage — never for a sync-applied one. */
export function announceStudyLocalWrite(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(STUDY_LOCAL_WRITE_EVENT));
}
