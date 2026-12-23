/**
 * The personal mnemonic: the learner's own sentence for a room.
 *
 * Every room ships an authored turn. The one that survives the week is usually
 * the one the learner wrote — so this is learning state, sharing the boundary
 * `recallGrades` and `drillScores` draw against `studyPrefs` (viewing habits).
 * Local-first: this module owns the browser copy, and `studySync` carries it
 * to the account for signed-in learners (see the sync surface at the bottom).
 *
 * Rows carry their last-written time as well as the body. The room cap has to
 * evict the note nobody has touched in months, not whichever key happened to
 * be written first — and only a timestamp can tell those apart.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { canonicalItemId } from '@/lib/content/itemAliases';
import {
  announceStudyLocalWrite,
  forgetRoomNoteDeleted,
  markRoomNoteDeleted,
} from './studySyncLedger';
import { hasOwn } from '@/lib/runtime/hasOwn';

export const MEMORY_ROOM_NOTES_KEY = STORAGE_KEYS.MEMORY_ROOM_NOTES;

/** One note's ceiling. The panel's textarea enforces the same number. */
export const MAX_ROOM_NOTE = 2000;

/** Item ids are slugs, not essays — anything longer is not one of ours. */
const MAX_ITEM_ID = 200;

/** Rooms kept at all. The house is ~381 doors; this is the backstop. */
const MAX_ROOMS = 500;

/**
 * Whole-payload ceiling in UTF-8 bytes. localStorage quotas are counted in
 * UTF-16 code units by most browsers, so this is deliberately conservative:
 * the point is to refuse a write we can name a reason for rather than let the
 * browser throw a quota error we can only guess at.
 */
const MAX_PAYLOAD_BYTES = 64 * 1024;

type NoteRow = Readonly<{ body: string; at: number }>;
type NotesLog = Readonly<Record<string, NoteRow>>;

/** Bodies only — what every reader outside this module actually wants. */
export type MemoryRoomNotesLog = Readonly<Record<string, string>>;

/**
 * Why a write did or did not land. Callers must be able to say "too long"
 * instead of quietly losing what the learner typed.
 */
export type RoomNoteWriteResult =
  'saved' | 'cleared' | 'too-long' | 'full' | 'unavailable' | 'invalid';

const ROOM_NOTES_EVENT = 'linearbits:room-notes-changed';

function emit() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(ROOM_NOTES_EVENT));
}

function subscribe(listener: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onEvent = () => listener();
  const onStorageEvent = (event: StorageEvent) => {
    if (event.key === MEMORY_ROOM_NOTES_KEY || event.key === null) listener();
  };
  window.addEventListener(ROOM_NOTES_EVENT, onEvent);
  window.addEventListener('storage', onStorageEvent);
  return () => {
    window.removeEventListener(ROOM_NOTES_EVENT, onEvent);
    window.removeEventListener('storage', onStorageEvent);
  };
}

function isNote(value: unknown): value is NoteRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as { body?: unknown; at?: unknown };
  return (
    typeof row.body === 'string' &&
    row.body.length > 0 &&
    row.body.length <= MAX_ROOM_NOTE &&
    typeof row.at === 'number' &&
    Number.isFinite(row.at)
  );
}

function parseLog(raw: string | null): NotesLog {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const log: Record<string, NoteRow> = {};
  for (const [rawId, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!rawId || rawId.length > MAX_ITEM_ID) continue;
    if (!isNote(value)) continue;
    const itemId = canonicalItemId(rawId);
    const existing = log[itemId];
    if (!existing) log[itemId] = value;
    else
      log[itemId] =
        rawId === itemId ? foldRoomNote(value, existing) : foldRoomNote(existing, value);
  }
  return log;
}

/**
 * Two notes landing on one item: a retired twin's room note folds into its
 * primary's (migration 375). The alias's body is appended unless the canonical
 * already contains it — the server's rule — or the sum would not fit, when the
 * newer one wins.
 */
function foldRoomNote(canonical: NoteRow, alias: NoteRow): NoteRow {
  const at = Math.max(canonical.at, alias.at);
  if (canonical.body.includes(alias.body)) return { body: canonical.body, at };
  const body = `${canonical.body}\n\n${alias.body}`;
  if (body.length <= MAX_ROOM_NOTE) return { body, at };
  return alias.at > canonical.at ? alias : canonical;
}

/** Garbage in storage must not reach state — normalize on read. */
function readLog(): NotesLog {
  try {
    return parseLog(localStorage.getItem(MEMORY_ROOM_NOTES_KEY));
  } catch {
    return {};
  }
}

/** True when the payload actually reached storage. */
function writeLog(json: string): boolean {
  try {
    localStorage.setItem(MEMORY_ROOM_NOTES_KEY, json);
  } catch {
    // Private mode or a full store. The note is still in the textarea; the
    // caller says so rather than reporting a save that did not happen.
    return false;
  }
  emit();
  return true;
}

/**
 * Evict by last-written time, never by insertion order: the note revised this
 * morning is the last one that should fall out because its room happened to be
 * the first one ever opened.
 */
function evict(log: Record<string, NoteRow>): void {
  const ids = Object.keys(log);
  if (ids.length <= MAX_ROOMS) return;
  const writtenAt = (id: string) => log[id]?.at ?? 0;
  const doomed = ids.sort((a, b) => writtenAt(a) - writtenAt(b)).slice(0, ids.length - MAX_ROOMS);
  for (const id of doomed) delete log[id];
}

export function roomNoteFor(itemId: string): string {
  return readLog()[canonicalItemId(itemId)]?.body ?? '';
}

/**
 * Write the learner's sentence for one room. An empty or whitespace-only body
 * deletes the note: an inert '' row would take a slot in the room cap and read
 * back as "there is a note here" everywhere that tests for one.
 */
export function setRoomNote(rawItemId: string, body: string): RoomNoteWriteResult {
  if (!rawItemId || rawItemId.length > MAX_ITEM_ID) return 'invalid';
  // The log is keyed by canonical id (readLog folds legacy aliases), so a room
  // opened under an alias must write and clear that key too: otherwise its
  // saved note read back empty and "clear" deleted nothing.
  const itemId = canonicalItemId(rawItemId);
  const log: Record<string, NoteRow> = { ...readLog() };
  const trimmed = body.trim();

  if (!trimmed) {
    if (!hasOwn(log, itemId)) return 'cleared';
    delete log[itemId];
    // A delete only shrinks the payload, so it never needs the size guard —
    // and must not be refused by it, or a full store could not be emptied.
    if (!writeLog(JSON.stringify(log))) return 'unavailable';
    // The clear has to outlive the next pull: without a tombstone the account
    // (or another device) hands the cleared sentence straight back.
    markRoomNoteDeleted(itemId);
    announceStudyLocalWrite();
    return 'cleared';
  }

  if (trimmed.length > MAX_ROOM_NOTE) return 'too-long';
  log[itemId] = { body: trimmed, at: Date.now() };
  evict(log);
  const json = JSON.stringify(log);
  if (new TextEncoder().encode(json).length > MAX_PAYLOAD_BYTES) return 'full';
  if (!writeLog(json)) return 'unavailable';
  forgetRoomNoteDeleted(itemId);
  announceStudyLocalWrite();
  return 'saved';
}

/** One stored note with its write stamp — the row the account sync merges on. */
export type MemoryRoomNoteRow = NoteRow;

/** Sync surface: every note exactly as stored, stamps included. */
export function readRoomNotesForSync(): Readonly<Record<string, MemoryRoomNoteRow>> {
  return readLog();
}

/**
 * Sync surface: replace the browser copy with a merged or account-held set.
 * Not a learner write — no tombstones, no announce, and no payload guard: the
 * account's notes are not this device's to refuse.
 */
export function applyRoomNotesFromSync(log: Readonly<Record<string, MemoryRoomNoteRow>>): void {
  try {
    if (Object.keys(log).length === 0) localStorage.removeItem(MEMORY_ROOM_NOTES_KEY);
    else localStorage.setItem(MEMORY_ROOM_NOTES_KEY, JSON.stringify(log));
  } catch {
    // Storage refused the write; the previous copy stays and the next pull retries.
  }
  emit();
}

const EMPTY_LOG: MemoryRoomNotesLog = {};

interface RoomNotesCacheState {
  cacheRaw: string | null | undefined;
  cacheBodies: MemoryRoomNotesLog;
}

const ROOM_NOTES_TOKEN = createRuntimeToken<RoomNotesCacheState>('learning/memory-room/roomNotes');

function notesCache(runtime: AppRuntime): MemoryRoomNotesLog {
  const state = runtime.get(ROOM_NOTES_TOKEN, (rt) => {
    const cache: RoomNotesCacheState = { cacheRaw: undefined, cacheBodies: EMPTY_LOG };
    rt.onAccountReset(() => {
      cache.cacheRaw = undefined;
      cache.cacheBodies = EMPTY_LOG;
    });
    return cache;
  });
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(MEMORY_ROOM_NOTES_KEY);
  } catch {
    raw = null;
  }
  if (raw !== state.cacheRaw) {
    state.cacheRaw = raw;
    if (!raw) {
      state.cacheBodies = EMPTY_LOG;
    } else {
      const bodies: Record<string, string> = {};
      const log = parseLog(raw);
      for (const [itemId, row] of Object.entries(log)) bodies[itemId] = row.body;
      state.cacheBodies = bodies;
    }
  }
  return state.cacheBodies;
}

export function useRoomNote(itemId: string): string {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const canonical = canonicalItemId(itemId);
  const read = useCallback(() => notesCache(runtime)[canonical] ?? '', [canonical, runtime]);
  const note = useSyncExternalStore(subscribe, read, () => '');
  return canSave ? note : '';
}

/** Every room's note as one reactive snapshot, for surfaces that count them. */
export function useRoomNotesLog(): MemoryRoomNotesLog {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const read = useCallback(() => notesCache(runtime), [runtime]);
  const log = useSyncExternalStore(subscribe, read, () => EMPTY_LOG);
  return canSave ? log : EMPTY_LOG;
}

/** Test hygiene: clear the store and notify subscribers. */
export function resetMemoryRoomNotesForTests(): void {
  try {
    localStorage.removeItem(MEMORY_ROOM_NOTES_KEY);
  } catch {
    // Nothing to clear.
  }
  emit();
}
