/**
 * Learner notes + edge-case checklists synced via /api/notes.
 * Per-item localStorage keys (NOTES / EDGE_CASES) remain the UI surface; this
 * module mirrors them into a consolidated blob for offline-first server sync.
 *
 * Server contract: rows {itemId, kind, body, updatedAt, archivedAt?}, upsert-only (a cleared
 * note is a DELETE, see pendingDeletes), 50 KB per body and 2000 rows per PUT,
 * under the 2 MiB route ceiling every pad route shares — so the push is chunked
 * and an over-cap body is skipped rather than allowed to 400 the whole batch.
 * `archivedAt` is server-owned: the PUT never carries it, so it is written only
 * through `setItemNoteArchived` and every merge here keeps it.
 *
 * The server keeps a delete record per cleared note. Pulls and push acks carry
 * them as rows with `deletedAt`; a local copy stamped at or before one is the
 * deleted note and is dropped, so another device's delete sticks here too.
 */
import { useSyncExternalStore } from 'react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { getSyncStatusFor, subscribeSyncStatusFor } from '@/store/persistence/sync/syncStatus';
import {
  createCoalescedBlobWriter,
  createKeyedWriteQueue,
  type CoalescedBlobWriter,
} from '@/store/persistence/sync/coalescedWrites';
import { announceStorageKey } from '@/store/persistence/announceStorageKey';
import { pushRowsInChunksOrPending, utf8Bytes } from '@/store/persistence/sync/requestBudget';
import { deleteNote, pullNotes, pushNotes, setNoteArchived, type NoteRow } from '@/platform';
import { createPendingDeletes } from '@/store/persistence/sync/pendingDeletes';
import { canonicalItemId, legacyItemIdsFor } from '@/lib/content/itemAliases';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageText,
} from '@/store/persistence/storage';
import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { syncFailure } from '@/lib/network/syncResult';

export interface NoteEntry {
  body: string;
  updatedAt: number;
  /**
   * When the learner archived this note out of the notes library (epoch ms).
   * Archive only tidies the library list; the problem page still shows the note.
   */
  archivedAt?: number;
}

export interface NotesData {
  /** itemId → freeform note */
  notes: Record<string, NoteEntry>;
  /** itemId → JSON body of edge-case checklist */
  edgeCases: Record<string, NoteEntry>;
}

/**
 * Reserved pseudo-item id for the free-form My Scratch pad note. The store and
 * the /api/notes contract treat item ids as opaque, so the scratch note rides
 * the same sync, merge, and tombstone machinery as every per-problem note.
 * Problem-note surfaces (NotesLibraryPanel) must exclude it; only the scratch
 * pad renders it. The value is part of the synced on-disk contract — never
 * rename it.
 */
export const SCRATCH_PAD_ITEM_ID = 'my-scratch-pad';

const KEY = STORAGE_KEYS.LEARNER_NOTES;
const EMPTY: NotesData = { notes: {}, edgeCases: {} };

function isNoteEntry(v: unknown): v is NoteEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as NoteEntry;
  return (
    typeof e.body === 'string' &&
    typeof e.updatedAt === 'number' &&
    Number.isFinite(e.updatedAt) &&
    (e.archivedAt === undefined ||
      (typeof e.archivedAt === 'number' && Number.isFinite(e.archivedAt)))
  );
}

function isNotesData(v: unknown): v is NotesData {
  if (!v || typeof v !== 'object') return false;
  const d = v as NotesData;
  if (!d.notes || !d.edgeCases || typeof d.notes !== 'object' || typeof d.edgeCases !== 'object') {
    return false;
  }
  return Object.values(d.notes).every(isNoteEntry) && Object.values(d.edgeCases).every(isNoteEntry);
}

const NOTES_PREFIX = STORAGE_KEYS.NOTES('');
const EDGE_PREFIX = STORAGE_KEYS.EDGE_CASES('');

const isItemKey = (key: string, prefix: string): boolean =>
  key.startsWith(prefix) && key.length > prefix.length;

function legacyItemKeys(): string[] {
  const keys: string[] = [];
  eachStorageKey([NOTES_PREFIX, EDGE_PREFIX], (key) => {
    if (isItemKey(key, NOTES_PREFIX) || isItemKey(key, EDGE_PREFIX)) keys.push(key);
  });
  return keys;
}

function removeLegacyKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage blocked */
  }
}

/**
 * Per-item `NOTES(id)` writes, coalesced like the draft queue:
 * `NotesPanelBody.onChange` and `ScratchNoteCard.onChange` call `setItemNote` per
 * keystroke, and every synchronous write re-sent the whole body to storage.
 * `getItemNote` serves the queued value, so no reader in this tab lags. Only
 * note bodies ride it: a clear and an edge-case toggle are one write per action
 * and go straight to storage, where other tabs read them (see each writer).
 */
const ITEM_WRITE_INTERVAL_MS = 400;
const itemWrites = createKeyedWriteQueue(ITEM_WRITE_INTERVAL_MS);

/**
 * Mirror the consolidated blob back onto the per-item keys the UI reads, and
 * drop the per-item keys the blob no longer contains.
 *
 * The prune is what makes a delete stick: `getItemNote` falls back to the
 * per-item key, so a note deleted on another device came back on this one as
 * soon as a pull removed it from the blob but left the stale key behind. A
 * queued keystroke is cancelled for the same reason: landing 400ms after the
 * sync-applied value would silently clobber (or resurrect) it.
 */
function applyToLegacyKeys(data: NotesData): void {
  const keep = new Set<string>();
  for (const [itemId, entry] of Object.entries(data.notes)) {
    const key = STORAGE_KEYS.NOTES(itemId);
    keep.add(key);
    itemWrites.cancel(key);
    writeStorageText(key, entry.body);
    announceStorageKey(key, entry.body);
  }
  for (const [itemId, entry] of Object.entries(data.edgeCases)) {
    const key = STORAGE_KEYS.EDGE_CASES(itemId);
    keep.add(key);
    itemWrites.cancel(key);
    writeStorageText(key, entry.body);
    announceStorageKey(key, entry.body);
  }
  for (const key of itemWrites.keys()) {
    if (!keep.has(key)) itemWrites.cancel(key);
  }
  for (const key of legacyItemKeys()) {
    if (!keep.has(key)) {
      removeLegacyKey(key);
      announceStorageKey(key, null);
    }
  }
}

/**
 * `next` with every entry that matches `current` (same body and stamp) swapped
 * for the current object — and `current` itself when nothing differs, so a push
 * ack that only echoes what we sent is a no-op `store.set` instead of a fresh
 * object graph that wakes every note reader.
 */
function reuseUnchangedNotes(current: NotesData, next: NotesData): NotesData {
  const share = (
    prev: Record<string, NoteEntry>,
    incoming: Record<string, NoteEntry>,
  ): Record<string, NoteEntry> => {
    let same = Object.keys(prev).length === Object.keys(incoming).length;
    const out: Record<string, NoteEntry> = {};
    for (const [id, entry] of Object.entries(incoming)) {
      const old = Object.hasOwn(prev, id) ? prev[id] : undefined;
      if (
        old &&
        old.body === entry.body &&
        old.updatedAt === entry.updatedAt &&
        old.archivedAt === entry.archivedAt
      ) {
        out[id] = old;
      } else {
        out[id] = entry;
        same = false;
      }
    }
    return same ? prev : out;
  };
  const notes = share(current.notes, next.notes);
  const edgeCases = share(current.edgeCases, next.edgeCases);
  return notes === current.notes && edgeCases === current.edgeCases
    ? current
    : { notes, edgeCases };
}

/**
 * Push-ack variant of `applyToLegacyKeys`: the ack replaces `prev` with `next`,
 * so only the per-item keys that ack actually changed are written, announced,
 * or removed. A full mirror rewrote and re-announced every key on each typing
 * pause, and its storage-wide orphan sweep could delete a per-item key another
 * tab had just written ahead of its blob. Pull and merge keep the full sweep.
 */
function applyAckToLegacyKeys(prev: NotesData, next: NotesData): void {
  const mirror = (
    before: Record<string, NoteEntry>,
    after: Record<string, NoteEntry>,
    keyFor: (itemId: string) => string,
  ): void => {
    if (before === after) return;
    for (const [itemId, entry] of Object.entries(after)) {
      if (Object.hasOwn(before, itemId) && before[itemId]!.body === entry.body) continue;
      const key = keyFor(itemId);
      itemWrites.cancel(key);
      writeStorageText(key, entry.body);
      announceStorageKey(key, entry.body);
    }
    for (const itemId of Object.keys(before)) {
      if (Object.hasOwn(after, itemId)) continue;
      const key = keyFor(itemId);
      itemWrites.cancel(key);
      removeLegacyKey(key);
      announceStorageKey(key, null);
    }
  };
  mirror(prev.notes, next.notes, STORAGE_KEYS.NOTES);
  mirror(prev.edgeCases, next.edgeCases, STORAGE_KEYS.EDGE_CASES);
}

let resettingNotes = false;

export function isResettingNotes(): boolean {
  return resettingNotes;
}

/**
 * Sign-out cleanup. `reset` empties the consolidated blob, but `getItemNote` reads
 * the per-item keys directly — so without this the next account (or guest) on
 * this browser would see the previous learner's notes.
 */
function clearLegacyKeys(abandonedKeys: readonly string[] = []): void {
  const current = store.get();
  const keys = new Set<string>(legacyItemKeys());
  for (const key of abandonedKeys) keys.add(key);
  for (const itemId of Object.keys(current.notes)) keys.add(STORAGE_KEYS.NOTES(itemId));
  for (const itemId of Object.keys(current.edgeCases)) keys.add(STORAGE_KEYS.EDGE_CASES(itemId));
  resettingNotes = true;
  try {
    for (const key of keys) {
      removeLegacyKey(key);
      announceStorageKey(key, null);
    }
  } finally {
    resettingNotes = false;
  }
}

/**
 * Same trade `codeDrafts` already makes: the consolidated blob is a sync mirror,
 * the per-item `NOTES(id)` key is the durable read path — so paying a full
 * JSON.stringify of every note the learner owns on each keystroke bought
 * nothing. Coalesce the blob write; `load` serves the not-yet-written value so
 * nothing reads a stale blob.
 */
const BLOB_WRITE_INTERVAL_MS = 500;
// Annotated: the store is built from the engine's save, which is built from this writer.
const blob: CoalescedBlobWriter<NotesData> = createCoalescedBlobWriter(
  KEY,
  () => store,
  BLOB_WRITE_INTERVAL_MS,
);

/**
 * One note per problem: a note kept under an alias id (a retired same-problem
 * twin) moves onto the item it merged into. When both hold a note, both bodies
 * survive — the alias's is appended unless the canonical already contains it,
 * which is the server's rule in migration 375, so the two never stack copies.
 * An edge-case checklist is JSON, so the newer one wins there.
 */
export function foldAliasedNotes(data: NotesData): NotesData {
  const fold = (
    entries: Record<string, NoteEntry>,
    combine: (into: NoteEntry, from: NoteEntry) => NoteEntry,
  ): Record<string, NoteEntry> | null => {
    let out: Record<string, NoteEntry> | null = null;
    for (const [id, entry] of Object.entries(entries)) {
      const canonical = canonicalItemId(id);
      if (canonical === id) continue;
      out ??= { ...entries };
      delete out[id];
      const into = out[canonical];
      out[canonical] = into ? combine(into, entry) : entry;
    }
    return out;
  };
  const notes = fold(data.notes, (into, from) => {
    const extra = from.body.trim();
    const body =
      !extra || into.body.includes(extra)
        ? into.body
        : into.body.trim()
          ? `${into.body}\n\n${from.body}`
          : from.body;
    return { ...into, body, updatedAt: Math.max(into.updatedAt, from.updatedAt) };
  });
  const edgeCases = fold(data.edgeCases, (into, from) =>
    from.updatedAt > into.updatedAt ? from : into,
  );
  return notes || edgeCases
    ? { notes: notes ?? data.notes, edgeCases: edgeCases ?? data.edgeCases }
    : data;
}

function load(): NotesData {
  const pending = blob.pending();
  if (pending) return pending; // storage is behind us, memory is the truth
  return foldAliasedNotes(readStorageJson<NotesData>(KEY, EMPTY, isNotesData));
}

/** The entry with its archive stamp set to `archivedAt`, or dropped when undefined. */
function withArchivedAt(entry: NoteEntry, archivedAt: number | undefined): NoteEntry {
  if (entry.archivedAt === archivedAt) return entry;
  const { archivedAt: _dropped, ...rest } = entry;
  return archivedAt === undefined ? rest : { ...rest, archivedAt };
}

function rowArchivedAt(row: NoteRow): number | undefined {
  if (typeof row.archivedAt !== 'string') return undefined;
  const at = Date.parse(row.archivedAt);
  return Number.isFinite(at) ? at : undefined;
}

function rowsToData(rows: NoteRow[]): NotesData {
  const notes: Record<string, NoteEntry> = {};
  const edgeCases: Record<string, NoteEntry> = {};
  for (const row of rows) {
    if (row.deletedAt !== undefined) continue;
    const at = Date.parse(row.updatedAt);
    const updatedAt = Number.isFinite(at) ? at : Date.now();
    const archivedAt = rowArchivedAt(row);
    const entry: NoteEntry =
      archivedAt === undefined
        ? { body: row.body, updatedAt }
        : { body: row.body, updatedAt, archivedAt };
    const target = row.kind === 'edge_cases' ? edgeCases : notes;
    const itemId = canonicalItemId(row.itemId);
    const existing = target[itemId];
    if (!existing || existing.updatedAt < updatedAt) target[itemId] = entry;
  }
  return { notes, edgeCases };
}

/** `kind:itemId` → when the server deleted that note (epoch ms). */
type NoteTombstones = ReadonlyMap<string, number>;

function rowTombstones(rows: NoteRow[]): NoteTombstones {
  const out = new Map<string, number>();
  for (const row of rows) {
    if (row.deletedAt === undefined) continue;
    const at = Date.parse(row.deletedAt);
    if (!Number.isFinite(at)) continue;
    const key = tombstoneKey(row.kind, canonicalItemId(row.itemId));
    out.set(key, Math.max(at, out.get(key) ?? 0));
  }
  return out;
}

/**
 * Drop every entry a server delete covers: one stamped at or before the
 * delete is the deleted note itself. An edit made after it is a new note and
 * stays (the server accepts it the same way).
 */
function dropDeletedNotes(data: NotesData, tombstones: NoteTombstones): NotesData {
  if (tombstones.size === 0) return data;
  const drop = (
    entries: Record<string, NoteEntry>,
    kind: NoteRow['kind'],
  ): Record<string, NoteEntry> => {
    let out: Record<string, NoteEntry> | null = null;
    for (const [id, entry] of Object.entries(entries)) {
      const deletedAt = tombstones.get(tombstoneKey(kind, id));
      if (deletedAt === undefined || entry.updatedAt > deletedAt) continue;
      out ??= { ...entries };
      delete out[id];
    }
    return out ?? entries;
  };
  const notes = drop(data.notes, 'note');
  const edgeCases = drop(data.edgeCases, 'edge_cases');
  return notes === data.notes && edgeCases === data.edgeCases ? data : { notes, edgeCases };
}

/**
 * The delete records from the last pull. `merge` runs right after that pull and
 * must drop this device's copies of notes deleted elsewhere — the union would
 * otherwise keep them and the converge push would send them straight back.
 */
let pulledTombstones: NoteTombstones = new Map();

/** Server cap (backend maxNoteBody) — an oversized note stays device-local. */
const MAX_NOTE_BODY_BYTES = 50_000;
/** Server cap (backend maxNotesPush). */
const MAX_NOTE_ROWS = 2000;
/** Requests one converge push may cost (see sync/requestBudget). */
const MAX_NOTE_PUSH_REQUESTS = 8;

const warnedOversized = new Set<string>();

/**
 * Drop a note the server would reject, once, loudly.
 *
 * `handlePutNotes` answers 400 "note too large" for a single oversized body and
 * abandons the WHOLE batch, and `syncFailure` treats 400 as non-retryable — so
 * one long note used to stop every other note on the device from ever syncing
 * again. Nothing in the note editors caps length, so this is reachable by
 * typing. Mirrors the storage.ts / codeDrafts.ts warn-once pattern.
 */
function withinNoteBodyCap(itemId: string, kind: NoteRow['kind'], body: string): boolean {
  if (utf8Bytes(body) <= MAX_NOTE_BODY_BYTES) return true;
  const warnKey = `${kind}:${itemId}`;
  if (!warnedOversized.has(warnKey)) {
    warnedOversized.add(warnKey);
    console.warn(
      `[storage] Note "${warnKey}" exceeds the 50 KB sync cap; it stays on this device only.`,
    );
  }
  return false;
}

/**
 * The server rejects a whole batch for one row it cannot store: a stamp more
 * than a few minutes ahead of its clock, or a NUL byte Postgres text refuses.
 * A device with a fast clock otherwise synced no notes at all.
 */
function pushableStamp(updatedAt: number): string {
  return new Date(Math.min(updatedAt, Date.now())).toISOString();
}

function pushableBody(body: string): string {
  return body.includes('\u0000') ? body.replaceAll('\u0000', '') : body;
}

/**
 * Entry objects the server is known to hold: rows a pull returned or a push
 * stored. An edit replaces only its own entry object and shares the rest, so a
 * push sends just the entries missing from here — re-uploading every note the
 * learner owns on each typing pause cost data and server writes that scaled with
 * the corpus.
 */
let serverHeld = new WeakSet<NoteEntry>();

function markServerHeld(data: NotesData): void {
  for (const entry of Object.values(data.notes)) serverHeld.add(entry);
  for (const entry of Object.values(data.edgeCases)) serverHeld.add(entry);
}

/**
 * `rows` plus whether a non-empty note/edge-case was left out before it ever
 * reached the chunk budget — the per-row oversized-body cap, or the
 * collection's overall row-count cap. The push adapter needs this to keep
 * the unpushed marker armed for a converge push that omitted something, even
 * though every chunk it did send still succeeds. See Learn infra flaw audit
 * item 31.
 *
 * `oversizedNoteIds` names the notes the per-row cap kept off the server, so the
 * editor can say so on those notes alone. An over-cap body is not "pending":
 * it can never be sent, so it used to keep the unpushed marker armed forever.
 * It is device-only instead (`deviceOnly`), and the pull keeps it explicitly.
 * The row-count cap still sets `omittedBeforeChunking`.
 */
function dataToRowsForPush(
  data: NotesData,
  held?: WeakSet<NoteEntry>,
): {
  rows: NoteRow[];
  entries: Map<NoteRow, NoteEntry>;
  omittedBeforeChunking: boolean;
  oversizedNoteIds: string[];
  deviceOnly: boolean;
} {
  const rows: NoteRow[] = [];
  const entries = new Map<NoteRow, NoteEntry>();
  const oversizedNoteIds: string[] = [];
  let omittedBeforeChunking = false;
  let deviceOnly = false;
  for (const [itemId, entry] of Object.entries(data.notes)) {
    if (!entry.body.trim()) continue;
    if (!withinNoteBodyCap(itemId, 'note', entry.body)) {
      deviceOnly = true;
      oversizedNoteIds.push(itemId);
      continue;
    }
    if (held?.has(entry)) continue;
    const row: NoteRow = {
      itemId,
      kind: 'note',
      body: pushableBody(entry.body),
      updatedAt: pushableStamp(entry.updatedAt),
    };
    rows.push(row);
    entries.set(row, entry);
  }
  for (const [itemId, entry] of Object.entries(data.edgeCases)) {
    if (!entry.body.trim() || entry.body === '{}') continue;
    if (!withinNoteBodyCap(itemId, 'edge_cases', entry.body)) {
      deviceOnly = true;
      continue;
    }
    if (held?.has(entry)) continue;
    const row: NoteRow = {
      itemId,
      kind: 'edge_cases',
      body: pushableBody(entry.body),
      updatedAt: pushableStamp(entry.updatedAt),
    };
    rows.push(row);
    entries.set(row, entry);
  }
  // Newest first: both the row cap here and the chunk cap in the push drop from
  // the tail, so the ordering decides which notes survive a device that owns
  // more than one sync can carry.
  rows.sort((a, b) => (a.updatedAt === b.updatedAt ? 0 : a.updatedAt < b.updatedAt ? 1 : -1));
  if (rows.length > MAX_NOTE_ROWS) {
    rows.length = MAX_NOTE_ROWS;
    omittedBeforeChunking = true;
  }
  return { rows, entries, omittedBeforeChunking, oversizedNoteIds, deviceOnly };
}

/**
 * "This blob holds over-cap notes the server never gets", owned by the profile
 * scope that wrote them — the unpushed marker's ownership rule, so a pull for
 * another account never adopts this account's device-only notes.
 */
const DEVICE_ONLY_KEY = `${KEY}:device-only`;

function setDeviceOnly(on: boolean): void {
  const scope = learningEventQueueScope();
  if (!on) removeStorageValue(DEVICE_ONLY_KEY);
  else if (readStorageText(DEVICE_ONLY_KEY) !== scope) writeStorageText(DEVICE_ONLY_KEY, scope);
}

/**
 * Carry this device's over-cap notes into a pulled value, so a replace keeps
 * them like a merge would. A newer server copy or a server delete still wins.
 */
function keepDeviceOnlyNotes(
  remote: NotesData,
  local: NotesData,
  tombstones: NoteTombstones,
): NotesData {
  if (readStorageText(DEVICE_ONLY_KEY) !== learningEventQueueScope()) return remote;
  const carry = (
    from: Record<string, NoteEntry>,
    into: Record<string, NoteEntry>,
    kind: NoteRow['kind'],
  ): Record<string, NoteEntry> => {
    let out: Record<string, NoteEntry> | null = null;
    for (const [id, entry] of Object.entries(from)) {
      if (utf8Bytes(entry.body) <= MAX_NOTE_BODY_BYTES) continue;
      const theirs = Object.hasOwn(into, id) ? into[id] : undefined;
      if (theirs && theirs.updatedAt >= entry.updatedAt) continue;
      const deletedAt = tombstones.get(tombstoneKey(kind, id));
      if (deletedAt !== undefined && entry.updatedAt <= deletedAt) continue;
      out ??= { ...into };
      out[id] = theirs ? mergeEntry(entry, theirs) : entry;
    }
    return out ?? into;
  };
  const notes = carry(local.notes, remote.notes, 'note');
  const edgeCases = carry(local.edgeCases, remote.edgeCases, 'edge_cases');
  return notes === remote.notes && edgeCases === remote.edgeCases ? remote : { notes, edgeCases };
}

function dataToRows(data: NotesData): NoteRow[] {
  return dataToRowsForPush(data).rows;
}

function tombstoneKey(kind: NoteRow['kind'], itemId: string): string {
  return `${kind}:${itemId}`;
}

/**
 * Tombstones keyed by `kind:itemId`. `pushNotes` is upsert-only, so a cleared note
 * is deleted with its own request; without a tombstone an offline or failed DELETE
 * was undone by the very next hydrate, and the note the learner cleared came back.
 *
 * The store key rides the learning-event profile scope — the one identity signal
 * this layer already has — so the previous account's un-acked deletes cannot strip
 * rows from the next account on a shared browser.
 */
const pendingDeletes = createPendingDeletes({
  storageKey: () => `${KEY}:deletes:${learningEventQueueScope()}`,
  send: (id, deletedAt) => {
    const sep = id.indexOf(':');
    const kind = id.slice(0, sep) as NoteRow['kind'];
    return deleteNote(id.slice(sep + 1), kind, deletedAt);
  },
});

function applyPendingDeletes(data: NotesData): NotesData {
  if (pendingDeletes.size === 0) return data;
  const notes = { ...data.notes };
  const edgeCases = { ...data.edgeCases };
  let changed = false;
  for (const id of Object.keys(notes)) {
    if (!pendingDeletes.has(tombstoneKey('note', id))) continue;
    delete notes[id];
    changed = true;
  }
  for (const id of Object.keys(edgeCases)) {
    if (!pendingDeletes.has(tombstoneKey('edge_cases', id))) continue;
    delete edgeCases[id];
    changed = true;
  }
  return changed ? { notes, edgeCases } : data;
}

/**
 * The push ack is the rows the server stored, not a snapshot of this device.
 * Replacing the store with that list deleted notes the request never carried
 * (oversized, past the row cap, stripped as locked, or typed onto a sibling).
 *
 * The ack never reads `archived_at` back (the upsert does not touch it), so an
 * acked row without a stamp keeps the one this device already holds.
 */
function applyNotePushAck(current: NotesData, rows: NoteRow[]): NotesData {
  const acked = rowsToData(rows);
  const deleted = rowTombstones(rows);
  const notes = { ...current.notes };
  const edgeCases = { ...current.edgeCases };
  const keepArchive = (entry: NoteEntry, prev: NoteEntry | undefined): NoteEntry =>
    entry.archivedAt === undefined && prev?.archivedAt !== undefined
      ? withArchivedAt(entry, prev.archivedAt)
      : entry;
  for (const [id, entry] of Object.entries(acked.notes)) {
    notes[id] = keepArchive(
      entry,
      Object.hasOwn(current.notes, id) ? current.notes[id] : undefined,
    );
  }
  for (const [id, entry] of Object.entries(acked.edgeCases)) {
    edgeCases[id] = keepArchive(
      entry,
      Object.hasOwn(current.edgeCases, id) ? current.edgeCases[id] : undefined,
    );
  }
  return reuseUnchangedNotes(
    current,
    applyPendingDeletes(dropDeletedNotes({ notes, edgeCases }, deleted)),
  );
}

/**
 * Last write wins on the body. The archive stamp is not part of that race: the
 * server row (`b`, the pulled side) is the only place it is written, so it
 * rides along whichever body wins.
 */
function mergeEntry(a: NoteEntry, b: NoteEntry): NoteEntry {
  return withArchivedAt(b.updatedAt >= a.updatedAt ? b : a, b.archivedAt);
}

function mergeNotes(local: NotesData, remote: NotesData): NotesData {
  const notes = { ...local.notes };
  for (const [id, r] of Object.entries(remote.notes)) {
    notes[id] = notes[id] ? mergeEntry(notes[id], r) : r;
  }
  const edgeCases = { ...local.edgeCases };
  for (const [id, r] of Object.entries(remote.edgeCases)) {
    edgeCases[id] = edgeCases[id] ? mergeEntry(edgeCases[id], r) : r;
  }
  return { notes, edgeCases };
}

export function flushNotesPersistence(): void {
  blob.flush();
  itemWrites.flush();
}

const notesSync = createServerSync<NotesData>({
  key: KEY,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullNotes();
    if (!pulled.ok) return null;
    // A checklist saved as `{}` before clears tombstoned: the push omits that
    // body, so the server row is still the old checks. Tombstone it before this
    // pull is applied or the checks come back.
    tombstoneClearedEdgeCases(store.get());
    const rows = pulled.data ?? [];
    pulledTombstones = rowTombstones(rows);
    const remote = rowsToData(rows);
    markServerHeld(remote);
    const data = applyPendingDeletes(keepDeviceOnlyNotes(remote, store.get(), pulledTombstones));
    // Deletes recorded while signed out (or abandoned by a failed retry loop) go
    // out now — after filtering this response, so an ack that lands mid-pull
    // cannot release the tombstone before it has been applied.
    pendingDeletes.resume();
    return data;
  },
  push: async (data, opts) => {
    tombstoneClearedEdgeCases(data);
    const { rows, entries, omittedBeforeChunking, oversizedNoteIds, deviceOnly } =
      dataToRowsForPush(applyPendingDeletes(data), serverHeld);
    setOversizedNotes(oversizedNoteIds);
    setDeviceOnly(deviceOnly);
    const acknowledged: NoteRow[] = [];
    const result = await pushRowsInChunksOrPending(
      rows,
      async (chunk) => {
        const response = await pushNotes(chunk, opts);
        if (!response.ok) return response;
        if (!Array.isArray(response.value)) return syncFailure(502, 'missing note acknowledgement');
        acknowledged.push(...(response.value as NoteRow[]));
        for (const row of chunk) {
          const entry = entries.get(row);
          if (entry) serverHeld.add(entry);
        }
        return response;
      },
      {
        maxRequests: MAX_NOTE_PUSH_REQUESTS,
        omittedBeforeChunking,
      },
    );
    return result.ok ? { ...result, value: acknowledged } : result;
  },
  merge: (local, remote) => {
    const merged = applyPendingDeletes(
      dropDeletedNotes(mergeNotes(local, remote), pulledTombstones),
    );
    applyToLegacyKeys(merged);
    return merged;
  },
  fromPushValue: (raw) => {
    if (!Array.isArray(raw)) return null;
    const current = store.get();
    const data = applyNotePushAck(current, raw as NoteRow[]);
    // The ack's own copy of a row (a restamp, an archive carried over) is what
    // the server holds now, so it must not go back up on the next push.
    const acked = rowsToData(raw as NoteRow[]);
    for (const id of Object.keys(acked.notes)) if (data.notes[id]) serverHeld.add(data.notes[id]);
    for (const id of Object.keys(acked.edgeCases)) {
      if (data.edgeCases[id]) serverHeld.add(data.edgeCases[id]);
    }
    applyAckToLegacyKeys(current, data);
    return data;
  },
  onReplacedFromRemote: applyToLegacyKeys,
  persist: blob.persist,
  flushPersist: flushNotesPersistence,
  pendingDeletes,
  // Sign-out must not leave the previous account's notes sitting in a coalesced
  // write that lands after the reset.
  onReset: () => {
    blob.flush();
    const abandonedKeys = itemWrites.abandon();
    // Stops this session's DELETEs; the account keeps its persisted tombstones.
    pendingDeletes.clear();
    clearLegacyKeys(abandonedKeys);
    pulledTombstones = new Map();
    serverHeld = new WeakSet();
    // The marks name the previous account's notes; the next push recomputes them.
    setOversizedNotes([]);
    setDeviceOnly(false);
  },
});

const store = createSyncStore<NotesData>(KEY, load, notesSync.save);
notesSync.attach(store);

const subscribeNotesSync = (listener: () => void) => subscribeSyncStatusFor(KEY, listener);
const getNotesSync = () => getSyncStatusFor(KEY);

export function useNotesSyncStatus() {
  return useSyncExternalStore(subscribeNotesSync, getNotesSync, getNotesSync);
}

/** @internal test-only */
export const notesSyncForTests = notesSync;

const omittedListeners = new Set<() => void>();
let oversizedNotes: ReadonlySet<string> = new Set();

/** Replace the set of notes the last push kept off the server; wakes readers only on a change. */
function setOversizedNotes(ids: readonly string[]): void {
  if (ids.length === oversizedNotes.size && ids.every((id) => oversizedNotes.has(id))) return;
  oversizedNotes = new Set(ids);
  for (const listener of omittedListeners) listener();
}

function subscribeOmitted(listener: () => void): () => void {
  omittedListeners.add(listener);
  return () => omittedListeners.delete(listener);
}

/** True when this item's note is over the 50 KB sync cap and stays on this device. */
export function useNoteStaysOnDevice(itemId: string): boolean {
  const id = itemId.trim();
  return useSyncExternalStore(
    subscribeOmitted,
    () => oversizedNotes.has(id),
    () => false,
  );
}

export function notesSnapshot(): NotesData {
  return store.get();
}

/**
 * True when both maps hold the same entry objects for every problem note. The
 * scratch row is ignored: the scratch pad autosaves it per keystroke, and
 * `setItemNote` replaces only the edited entry, so a scratch keystroke leaves
 * every other entry identical.
 */
function sameProblemNotes(a: Record<string, NoteEntry>, b: Record<string, NoteEntry>): boolean {
  if (a === b) return true;
  let count = 0;
  for (const key of Object.keys(a)) {
    if (key === SCRATCH_PAD_ITEM_ID) continue;
    if (a[key] !== b[key]) return false;
    count += 1;
  }
  for (const key of Object.keys(b)) {
    if (key !== SCRATCH_PAD_ITEM_ID) count -= 1;
  }
  return count === 0;
}

/**
 * Notes map for surfaces that never read the scratch row. They are not woken by
 * scratch-pad keystrokes or edge-case writes; the map they get back may hold a
 * stale scratch entry, which is why they must not read it.
 */
export function useProblemNotes(): Record<string, NoteEntry> {
  return store.useSelector((d) => d.notes, sameProblemNotes);
}

/** The scratch note's last-write stamp — the only field its card header shows. */
export function useScratchNoteUpdatedAt(): number | undefined {
  return store.useSelector((d) => d.notes[SCRATCH_PAD_ITEM_ID]?.updatedAt);
}

/**
 * Problem notes with writing in them that are not archived — the one census rule
 * every note count shares, so badges match the library's working list.
 */
function countWrittenNotes(notes: Record<string, NoteEntry>): number {
  let count = 0;
  for (const [itemId, entry] of Object.entries(notes)) {
    if (
      itemId !== SCRATCH_PAD_ITEM_ID &&
      entry.archivedAt === undefined &&
      entry.body.trim().length > 0
    ) {
      count += 1;
    }
  }
  return count;
}

// Keyed on the notes map identity: every scratch-pad keystroke changes the
// store, and walking every note per keystroke per reader added up.
let writtenNoteCountCache: { notes: Record<string, NoteEntry>; count: number } | null = null;

function selectWrittenNoteCount(d: NotesData): number {
  if (writtenNoteCountCache?.notes === d.notes) return writtenNoteCountCache.count;
  const count = countWrittenNotes(d.notes);
  writtenNoteCountCache = { notes: d.notes, count };
  return count;
}

export function useWrittenNoteCount(): number {
  return store.useSelector(selectWrittenNoteCount);
}

export function notesToRows(data: NotesData): NoteRow[] {
  return dataToRows(data);
}

/**
 * Persist a freeform note and schedule server push when sync is active. A
 * blank body is a clear: the push skips empty bodies, so storing one left the
 * server's old note in place and the next pull brought it back.
 */
export function setItemNote(itemId: string, body: string): void {
  const id = itemId.trim();
  if (!id) return;
  if (!body.trim()) {
    // Only a note that exists: a keystroke on an already-empty editor is not a delete.
    if (Object.hasOwn(store.get().notes, id) || getItemNote(id)) clearItemNote(id);
    return;
  }
  // Re-saving the body already in the store (the library's Save with no edit,
  // an editor re-committing its buffer) is a no-op. A fresh stamp re-pushed the
  // same text and, under server last-write-wins, overwrote a newer edit or
  // undid a delete made on another device in the meantime.
  if (store.get().notes[id]?.body === body) return;
  // Rewriting a cleared note cancels its tombstone: tombstones outlive the tab
  // now, so a stale one would strip the rewritten note on the next hydrate.
  pendingDeletes.forget(tombstoneKey('note', id));
  itemWrites.schedule(STORAGE_KEYS.NOTES(id), body);
  // An edit keeps the note archived: the server PUT never clears the flag, so
  // dropping it here would only flicker the note back into the library.
  store.update((d) => ({
    ...d,
    notes: {
      ...d.notes,
      [id]: withArchivedAt({ body, updatedAt: Date.now() }, d.notes[id]?.archivedAt),
    },
  }));
}

function applyNoteArchivedAt(id: string, archivedAt: number | undefined): void {
  const recipe = (d: NotesData): NotesData => {
    const entry = Object.hasOwn(d.notes, id) ? d.notes[id] : undefined;
    if (!entry || entry.archivedAt === archivedAt) return d;
    const next = withArchivedAt(entry, archivedAt);
    // archivedAt never rides the PUT: the body the server holds is unchanged.
    if (serverHeld.has(entry)) serverHeld.add(next);
    return { ...d, notes: { ...d.notes, [id]: next } };
  };
  // Server-confirmed state, not a local revision: applying it must not mark the
  // store dirty and re-push every note body.
  if (notesSync.applyRemoteUpdate) notesSync.applyRemoteUpdate(recipe);
  else store.update(recipe);
}

/**
 * Archive a problem note out of the notes library, or restore it. Archive never
 * deletes and never restamps the note, and the problem page keeps showing it.
 * The scratch pad note is not a library row and cannot be archived.
 *
 * Resolves false when the server refused (offline, signed out, a 5xx) and the
 * note was left as it was.
 */
export async function setItemNoteArchived(itemId: string, archived: boolean): Promise<boolean> {
  const id = itemId.trim();
  if (!id || id === SCRATCH_PAD_ITEM_ID || !store.get().notes[id]) return false;
  let result = await setNoteArchived(id, 'note', archived);
  // A note typed moments ago may still be in the debounced push; land it first
  // so the archive has a server row to mark.
  if (!result.ok && result.status === 404 && notesSync.hasPendingWrites?.()) {
    await notesSync.flushAndWait();
    result = await setNoteArchived(id, 'note', archived);
  }
  if (result.ok) {
    const stamp = archived ? Date.parse(result.data?.archivedAt ?? '') : NaN;
    applyNoteArchivedAt(id, archived ? (Number.isFinite(stamp) ? stamp : Date.now()) : undefined);
    return true;
  }
  // Still no server row: the note lives on this device only (over the sync cap),
  // so the flag can only live here too.
  if (result.status === 404) {
    applyNoteArchivedAt(id, archived ? Date.now() : undefined);
    return true;
  }
  return false;
}

/** Clear a freeform note locally and DELETE the server row when sync is active. */
export function clearItemNote(itemId: string): void {
  const id = itemId.trim();
  if (!id) return;
  // Removed now, never queued: the emptied blob can land before a queued removal,
  // and `load` in any tab rebuilds an empty blob from the per-item keys, so the
  // stale key brought the cleared note back. Cancel first so a queued keystroke
  // cannot land after the removal either.
  const key = STORAGE_KEYS.NOTES(id);
  itemWrites.cancel(key);
  removeStorageValue(key);
  store.update((d) => {
    if (!(id in d.notes)) return d;
    const notes = { ...d.notes };
    delete notes[id];
    return { ...d, notes };
  });
  // Tracked unconditionally: a delete made while sync is inactive left no record,
  // so the note came back on the first hydrate after signing in.
  pendingDeletes.track(tombstoneKey('note', id));
  for (const legacy of legacyItemIdsFor(id)) pendingDeletes.track(tombstoneKey('note', legacy));
}

export function getItemNote(itemId: string): string {
  const id = itemId.trim();
  if (!id) return '';
  const inMemory = store.get().notes[id]?.body;
  if (inMemory !== undefined) return inMemory;
  const key = STORAGE_KEYS.NOTES(id);
  const queued = itemWrites.pending(key);
  if (queued !== undefined) return queued ?? '';
  return readStorageText(key, '') ?? '';
}

/**
 * Notify when this item's note changes underneath a mounted editor — from a
 * server pull on this tab (via `announceNoteKey`) or from another tab.
 *
 * An editor seeds its buffer once and would otherwise keep serving a body the
 * pull has already superseded, pushing it back over the newer one on the next
 * keystroke. Callers should adopt the new value only while the field is not
 * being edited, so a pull never yanks text out from under someone typing.
 *
 * The fresh body rides the event (`null` = deleted) — callers must NOT re-read
 * through `getItemNote` at notification time: the synthetic announce fires
 * before the sync engine commits the pulled data to the store, and a cross-tab
 * per-item event lands up to 500ms before the consolidated blob that would
 * refresh this tab's store, so a store read here returns the superseded body.
 */
export function subscribeItemNote(
  itemId: string,
  onChanged: (body: string | null) => void,
): () => void {
  const id = itemId.trim();
  if (!id || typeof window === 'undefined') return () => undefined;
  const key = STORAGE_KEYS.NOTES(id);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key) onChanged(event.newValue);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

/** An empty checklist is not a row. The push skips `{}`, so leaving it in the blob kept the server's old checks and the next pull brought them back. */
function edgeCaseBodyCleared(body: string): boolean {
  return !body.trim() || body === '{}';
}

function tombstoneClearedEdgeCases(data: NotesData): void {
  for (const [itemId, entry] of Object.entries(data.edgeCases)) {
    if (edgeCaseBodyCleared(entry.body)) pendingDeletes.track(tombstoneKey('edge_cases', itemId));
  }
}

/** Drop one checklist locally and DELETE the server row, the same path a cleared note uses. */
function clearItemEdgeCases(id: string): void {
  const key = STORAGE_KEYS.EDGE_CASES(id);
  removeStorageValue(key);
  store.update((d) => {
    if (!(id in d.edgeCases)) return d;
    const edgeCases = { ...d.edgeCases };
    delete edgeCases[id];
    return { ...d, edgeCases };
  });
  pendingDeletes.track(tombstoneKey('edge_cases', id));
  for (const legacy of legacyItemIdsFor(id))
    pendingDeletes.track(tombstoneKey('edge_cases', legacy));
}

/** Persist edge-case checklist JSON body for server sync. */
export function setItemEdgeCasesBody(itemId: string, body: string): void {
  const id = itemId.trim();
  if (!id) return;
  if (edgeCaseBodyCleared(body)) {
    clearItemEdgeCases(id);
    return;
  }
  // Same rule as setItemNote: re-saving the checklist already stored mints a
  // stamp that wins last-write-wins over a newer checklist on another device.
  // The per-item key must agree too: it is what other tabs (and the next
  // toggle) read, and it can be cleared underneath the blob without an event.
  const key = STORAGE_KEYS.EDGE_CASES(id);
  if (store.get().edgeCases[id]?.body === body && readStorageText(key) === body) return;
  pendingDeletes.forget(tombstoneKey('edge_cases', id));
  // Written through, not queued: a toggle is one write per click, and a toggle
  // in another tab reads this key from storage to build its next checklist — a
  // queued value is invisible there, so the two toggles overwrote each other.
  writeStorageText(key, body);
  store.update((d) => ({
    ...d,
    edgeCases: { ...d.edgeCases, [id]: { body, updatedAt: Date.now() } },
  }));
}

/** Edge-case checklist for one item, parsed with `guard`. */
export function readItemEdgeCases<T>(
  itemId: string,
  fallback: T,
  guard: (value: unknown) => value is T,
): T {
  const id = itemId.trim();
  return id ? readStorageJson(STORAGE_KEYS.EDGE_CASES(id), fallback, guard) : fallback;
}
