import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
import { pushRowsInChunksOrPending } from '@/store/persistence/sync/requestBudget';
import { deleteNote, pullNotes, pushNotes, setNoteArchived, type NoteRow } from '@/platform';
import { createPendingDeletes } from '@/store/persistence/sync/pendingDeletes';
import { legacyItemIdsFor } from '@/lib/content/itemAliases';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { acknowledgeRows } from './sync/uploadPlan';
import { createDeviceOnlyRetention } from './sync/deviceOnlyRetention';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageText,
} from '@/store/persistence/storage';
import { syncFailure } from '@/lib/network/syncResult';
import {
  EMPTY_NOTES,
  SCRATCH_PAD_ITEM_ID,
  applyNoteAckToLegacyKeys,
  applyNotesToLegacyKeys,
  buildNoteRowsForPush,
  countWrittenNotes,
  dropDeletedNotes,
  edgeCaseBodyCleared,
  foldAliasedNotes,
  isNotesData,
  legacyItemKeys,
  mergeNoteEntry,
  mergeNotes,
  noteTombstoneKey,
  removeLegacyKey,
  reuseUnchangedNotes,
  rowTombstones,
  rowsToNotesData,
  sameProblemNotes,
  withArchivedAt,
  type NoteEntry,
  type NoteTombstones,
  type NotesData,
} from './notesModel';

export { SCRATCH_PAD_ITEM_ID, foldAliasedNotes, type NoteEntry, type NotesData };

const KEY = STORAGE_KEYS.LEARNER_NOTES;
const ITEM_WRITE_INTERVAL_MS = 400;
const itemWrites = createKeyedWriteQueue(ITEM_WRITE_INTERVAL_MS);

let resettingNotes = false;

export function isResettingNotes(): boolean {
  return resettingNotes;
}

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

const BLOB_WRITE_INTERVAL_MS = 500;
const blob: CoalescedBlobWriter<NotesData> = createCoalescedBlobWriter(
  KEY,
  () => store,
  BLOB_WRITE_INTERVAL_MS,
);

function load(): NotesData {
  const pending = blob.pending();
  if (pending) return pending;
  return foldAliasedNotes(readStorageJson<NotesData>(KEY, EMPTY_NOTES, isNotesData));
}

let pulledTombstones: NoteTombstones = new Map();

/** Server cap (backend maxNoteBody) — an oversized note stays device-local. */
const MAX_NOTE_BODY_BYTES = 50_000;
/** Requests one converge push may cost (see sync/requestBudget). */
const MAX_NOTE_PUSH_REQUESTS = 8;

const warnedOversized = new Set<string>();

function withinNoteBodyCap(itemId: string, kind: NoteRow['kind'], body: string): boolean {
  if (!retention.exceedsCap(body)) return true;
  const warnKey = `${kind}:${itemId}`;
  if (!warnedOversized.has(warnKey)) {
    warnedOversized.add(warnKey);
    console.warn(
      `[storage] Note "${warnKey}" exceeds the 50 KB sync cap; it stays on this device only.`,
    );
  }
  return false;
}

let serverHeld = new WeakSet<NoteEntry>();

function markServerHeld(data: NotesData): void {
  for (const entry of Object.values(data.notes)) serverHeld.add(entry);
  for (const entry of Object.values(data.edgeCases)) serverHeld.add(entry);
}

const retention = createDeviceOnlyRetention(KEY, MAX_NOTE_BODY_BYTES);

function keepDeviceOnlyNotes(
  remote: NotesData,
  local: NotesData,
  tombstones: NoteTombstones,
): NotesData {
  const keep = retention.forPull();
  if (!keep) return remote;
  const carry = (
    from: Record<string, NoteEntry>,
    into: Record<string, NoteEntry>,
    kind: NoteRow['kind'],
  ): Record<string, NoteEntry> => {
    let out: Record<string, NoteEntry> | null = null;
    for (const [id, entry] of Object.entries(from)) {
      const theirs = Object.hasOwn(into, id) ? into[id] : undefined;
      const deletedAt = tombstones.get(noteTombstoneKey(kind, id));
      if (!keep(entry.body, entry.updatedAt, theirs?.updatedAt, deletedAt)) continue;
      out ??= { ...into };
      out[id] = theirs ? mergeNoteEntry(entry, theirs) : entry;
    }
    return out ?? into;
  };
  const notes = carry(local.notes, remote.notes, 'note');
  const edgeCases = carry(local.edgeCases, remote.edgeCases, 'edge_cases');
  return notes === remote.notes && edgeCases === remote.edgeCases ? remote : { notes, edgeCases };
}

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
    if (!pendingDeletes.has(noteTombstoneKey('note', id))) continue;
    delete notes[id];
    changed = true;
  }
  for (const id of Object.keys(edgeCases)) {
    if (!pendingDeletes.has(noteTombstoneKey('edge_cases', id))) continue;
    delete edgeCases[id];
    changed = true;
  }
  return changed ? { notes, edgeCases } : data;
}

function applyNotePushAck(
  current: NotesData,
  rows: NoteRow[],
  acked = rowsToNotesData(rows),
): NotesData {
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

export function flushNotesPersistence(): void {
  blob.flush();
  itemWrites.flush();
}

const notesSync = createServerSync<NotesData>({
  key: KEY,
  empty: EMPTY_NOTES,
  pull: async () => {
    const pulled = await pullNotes();
    if (!pulled.ok) return null;
    tombstoneClearedEdgeCases(store.get());
    const rows = pulled.data ?? [];
    pulledTombstones = rowTombstones(rows);
    const remote = rowsToNotesData(rows);
    markServerHeld(remote);
    const data = applyPendingDeletes(keepDeviceOnlyNotes(remote, store.get(), pulledTombstones));
    pendingDeletes.resume();
    return data;
  },
  push: async (data, opts) => {
    tombstoneClearedEdgeCases(data);
    const { rows, entries, omittedBeforeChunking, oversizedNoteIds, deviceOnly } =
      buildNoteRowsForPush(applyPendingDeletes(data), serverHeld, withinNoteBodyCap);
    setOversizedNotes(oversizedNoteIds);
    retention.mark(deviceOnly);
    const acknowledged: NoteRow[] = [];
    const result = await pushRowsInChunksOrPending(
      rows,
      async (chunk) => {
        const response = await pushNotes(chunk, opts);
        if (!response.ok) return response;
        if (!Array.isArray(response.value)) return syncFailure(502, 'missing note acknowledgement');
        acknowledged.push(...(response.value as NoteRow[]));
        acknowledgeRows(chunk, entries, serverHeld);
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
    applyNotesToLegacyKeys(merged, itemWrites);
    return merged;
  },
  fromPushValue: (raw) => {
    if (!Array.isArray(raw)) return null;
    const current = store.get();
    const acked = rowsToNotesData(raw as NoteRow[]);
    const data = applyNotePushAck(current, raw as NoteRow[], acked);
    for (const id of Object.keys(acked.notes)) if (data.notes[id]) serverHeld.add(data.notes[id]);
    for (const id of Object.keys(acked.edgeCases)) {
      if (data.edgeCases[id]) serverHeld.add(data.edgeCases[id]);
    }
    applyNoteAckToLegacyKeys(current, data, itemWrites);
    return data;
  },
  onReplacedFromRemote: (data) => applyNotesToLegacyKeys(data, itemWrites),
  persist: blob.persist,
  flushPersist: flushNotesPersistence,
  pendingDeletes,
  onReset: () => {
    blob.flush();
    const abandonedKeys = itemWrites.abandon();
    pendingDeletes.clear();
    clearLegacyKeys(abandonedKeys);
    pulledTombstones = new Map();
    serverHeld = new WeakSet();
    setOversizedNotes([]);
    retention.mark(false);
  },
});

const store = createSyncStore<NotesData>(KEY, load, notesSync.save);
notesSync.attach(store);

export function useNotesSyncStatus() {
  const runtime = useAppRuntime();
  const subscribeNotesSync = useCallback(
    (listener: () => void) => subscribeSyncStatusFor(KEY, listener, runtime),
    [runtime],
  );
  const getNotesSync = useCallback(() => getSyncStatusFor(KEY, runtime), [runtime]);
  return useSyncExternalStore(subscribeNotesSync, getNotesSync, getNotesSync);
}

/** @internal test-only */
export const notesSyncForTests = notesSync;

const omittedListeners = new Set<() => void>();
let oversizedNotes: ReadonlySet<string> = new Set();

function setOversizedNotes(ids: readonly string[]): void {
  if (ids.length === oversizedNotes.size && ids.every((id) => oversizedNotes.has(id))) return;
  oversizedNotes = new Set(ids);
  for (const listener of omittedListeners) listener();
}

function subscribeOmitted(listener: () => void): () => void {
  omittedListeners.add(listener);
  return () => omittedListeners.delete(listener);
}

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

export function useProblemNotes(): Record<string, NoteEntry> {
  return store.useSelector((d) => d.notes, sameProblemNotes);
}

export function useScratchNoteUpdatedAt(): number | undefined {
  return store.useSelector((d) => d.notes[SCRATCH_PAD_ITEM_ID]?.updatedAt);
}

interface WrittenNoteCountCache {
  notes: Record<string, NoteEntry> | null;
  count: number;
}

const WRITTEN_NOTE_COUNT_TOKEN = createRuntimeToken<WrittenNoteCountCache>(
  'store/notes/writtenNoteCount',
);

export function useWrittenNoteCount(): number {
  const runtime = useAppRuntime();
  const selectWrittenNoteCount = useCallback(
    (d: NotesData): number => {
      const cache = runtime.get(WRITTEN_NOTE_COUNT_TOKEN, (rt) => {
        const state: WrittenNoteCountCache = { notes: null, count: 0 };
        rt.onAccountReset(() => {
          state.notes = null;
          state.count = 0;
        });
        return state;
      });
      if (cache.notes === d.notes) return cache.count;
      const count = countWrittenNotes(d.notes);
      cache.notes = d.notes;
      cache.count = count;
      return count;
    },
    [runtime],
  );
  return store.useSelector(selectWrittenNoteCount);
}

export function notesToRows(data: NotesData): NoteRow[] {
  return buildNoteRowsForPush(data, undefined, withinNoteBodyCap).rows;
}

export function setItemNote(itemId: string, body: string): void {
  const id = itemId.trim();
  if (!id) return;
  if (!body.trim()) {
    if (Object.hasOwn(store.get().notes, id) || getItemNote(id)) clearItemNote(id);
    return;
  }
  if (store.get().notes[id]?.body === body) return;
  pendingDeletes.forget(noteTombstoneKey('note', id));
  itemWrites.schedule(STORAGE_KEYS.NOTES(id), body);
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
    if (serverHeld.has(entry)) serverHeld.add(next);
    return { ...d, notes: { ...d.notes, [id]: next } };
  };
  if (notesSync.applyRemoteUpdate) notesSync.applyRemoteUpdate(recipe);
  else store.update(recipe);
}

export async function setItemNoteArchived(itemId: string, archived: boolean): Promise<boolean> {
  const id = itemId.trim();
  if (!id || id === SCRATCH_PAD_ITEM_ID || !store.get().notes[id]) return false;
  let result = await setNoteArchived(id, 'note', archived);
  if (!result.ok && result.status === 404 && notesSync.hasPendingWrites?.()) {
    await notesSync.flushAndWait();
    result = await setNoteArchived(id, 'note', archived);
  }
  if (result.ok) {
    const stamp = archived ? Date.parse(result.data?.archivedAt ?? '') : NaN;
    applyNoteArchivedAt(id, archived ? (Number.isFinite(stamp) ? stamp : Date.now()) : undefined);
    return true;
  }
  if (result.status === 404) {
    applyNoteArchivedAt(id, archived ? Date.now() : undefined);
    return true;
  }
  return false;
}

export function clearItemNote(itemId: string): void {
  const id = itemId.trim();
  if (!id) return;
  const key = STORAGE_KEYS.NOTES(id);
  itemWrites.cancel(key);
  removeStorageValue(key);
  store.update((d) => {
    if (!(id in d.notes)) return d;
    const notes = { ...d.notes };
    delete notes[id];
    return { ...d, notes };
  });
  pendingDeletes.track(noteTombstoneKey('note', id));
  for (const legacy of legacyItemIdsFor(id)) pendingDeletes.track(noteTombstoneKey('note', legacy));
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

function tombstoneClearedEdgeCases(data: NotesData): void {
  for (const [itemId, entry] of Object.entries(data.edgeCases)) {
    if (edgeCaseBodyCleared(entry.body))
      pendingDeletes.track(noteTombstoneKey('edge_cases', itemId));
  }
}

function clearItemEdgeCases(id: string): void {
  const key = STORAGE_KEYS.EDGE_CASES(id);
  removeStorageValue(key);
  store.update((d) => {
    if (!(id in d.edgeCases)) return d;
    const edgeCases = { ...d.edgeCases };
    delete edgeCases[id];
    return { ...d, edgeCases };
  });
  pendingDeletes.track(noteTombstoneKey('edge_cases', id));
  for (const legacy of legacyItemIdsFor(id))
    pendingDeletes.track(noteTombstoneKey('edge_cases', legacy));
}

export function setItemEdgeCasesBody(itemId: string, body: string): void {
  const id = itemId.trim();
  if (!id) return;
  if (edgeCaseBodyCleared(body)) {
    clearItemEdgeCases(id);
    return;
  }
  const key = STORAGE_KEYS.EDGE_CASES(id);
  if (store.get().edgeCases[id]?.body === body && readStorageText(key) === body) return;
  pendingDeletes.forget(noteTombstoneKey('edge_cases', id));
  writeStorageText(key, body);
  store.update((d) => ({
    ...d,
    edgeCases: { ...d.edgeCases, [id]: { body, updatedAt: Date.now() } },
  }));
}

export function readItemEdgeCases<T>(
  itemId: string,
  fallback: T,
  guard: (value: unknown) => value is T,
): T {
  const id = itemId.trim();
  return id ? readStorageJson(STORAGE_KEYS.EDGE_CASES(id), fallback, guard) : fallback;
}
