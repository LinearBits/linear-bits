import { STORAGE_KEYS } from '@/store/storageKeys';
import { announceStorageKey } from '@/store/persistence/announceStorageKey';
import type { KeyedWriteQueue } from '@/store/persistence/sync/coalescedWrites';
import type { NoteRow } from '@/platform';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { createUploadPlan } from './sync/uploadPlan';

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

export const SCRATCH_PAD_ITEM_ID = 'my-scratch-pad';
export const EMPTY_NOTES: NotesData = { notes: {}, edgeCases: {} };
export const MAX_NOTE_ROWS = 2000;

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

export function isNotesData(v: unknown): v is NotesData {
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

export function legacyItemKeys(): string[] {
  const keys: string[] = [];
  eachStorageKey([NOTES_PREFIX, EDGE_PREFIX], (key) => {
    if (isItemKey(key, NOTES_PREFIX) || isItemKey(key, EDGE_PREFIX)) keys.push(key);
  });
  return keys;
}

export function removeLegacyKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage blocked */
  }
}

export function applyNotesToLegacyKeys(data: NotesData, itemWrites: KeyedWriteQueue): void {
  const keep = new Set<string>();
  const syncKey = (key: string, body: string) => {
    keep.add(key);
    itemWrites.cancel(key);
    if (readStorageText(key) === body) return;
    writeStorageText(key, body);
    announceStorageKey(key, body);
  };
  for (const [id, entry] of Object.entries(data.notes)) syncKey(STORAGE_KEYS.NOTES(id), entry.body);
  for (const [id, entry] of Object.entries(data.edgeCases))
    syncKey(STORAGE_KEYS.EDGE_CASES(id), entry.body);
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

export function reuseUnchangedNotes(current: NotesData, next: NotesData): NotesData {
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

export function applyNoteAckToLegacyKeys(
  prev: NotesData,
  next: NotesData,
  itemWrites: KeyedWriteQueue,
): void {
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

export function withArchivedAt(entry: NoteEntry, archivedAt: number | undefined): NoteEntry {
  if (entry.archivedAt === archivedAt) return entry;
  const { archivedAt: _dropped, ...rest } = entry;
  return archivedAt === undefined ? rest : { ...rest, archivedAt };
}

function rowArchivedAt(row: NoteRow): number | undefined {
  if (typeof row.archivedAt !== 'string') return undefined;
  const at = Date.parse(row.archivedAt);
  return Number.isFinite(at) ? at : undefined;
}

export function rowsToNotesData(rows: NoteRow[]): NotesData {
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

export type NoteTombstones = ReadonlyMap<string, number>;

export function noteTombstoneKey(kind: NoteRow['kind'], itemId: string): string {
  return `${kind}:${itemId}`;
}

export function rowTombstones(rows: NoteRow[]): NoteTombstones {
  const out = new Map<string, number>();
  for (const row of rows) {
    if (row.deletedAt === undefined) continue;
    const at = Date.parse(row.deletedAt);
    if (!Number.isFinite(at)) continue;
    const key = noteTombstoneKey(row.kind, canonicalItemId(row.itemId));
    out.set(key, Math.max(at, out.get(key) ?? 0));
  }
  return out;
}

export function dropDeletedNotes(data: NotesData, tombstones: NoteTombstones): NotesData {
  if (tombstones.size === 0) return data;
  const drop = (
    entries: Record<string, NoteEntry>,
    kind: NoteRow['kind'],
  ): Record<string, NoteEntry> => {
    let out: Record<string, NoteEntry> | null = null;
    for (const [id, entry] of Object.entries(entries)) {
      const deletedAt = tombstones.get(noteTombstoneKey(kind, id));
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

function pushableStamp(updatedAt: number): string {
  return new Date(Math.min(updatedAt, Date.now())).toISOString();
}

function pushableBody(body: string): string {
  return body.includes('\u0000') ? body.replaceAll('\u0000', '') : body;
}

export function buildNoteRowsForPush(
  data: NotesData,
  held: WeakSet<NoteEntry> | undefined,
  withinCap: (itemId: string, kind: NoteRow['kind'], body: string) => boolean,
): {
  rows: NoteRow[];
  entries: Map<NoteRow, NoteEntry>;
  omittedBeforeChunking: boolean;
  oversizedNoteIds: string[];
  deviceOnly: boolean;
} {
  const plan = createUploadPlan<NoteRow, NoteEntry>(MAX_NOTE_ROWS, held);
  const oversizedNoteIds: string[] = [];
  let deviceOnly = false;
  for (const [itemId, entry] of Object.entries(data.notes)) {
    if (!entry.body.trim()) continue;
    if (!withinCap(itemId, 'note', entry.body)) {
      deviceOnly = true;
      oversizedNoteIds.push(itemId);
      continue;
    }
    plan.add(entry, () => ({
      itemId,
      kind: 'note',
      body: pushableBody(entry.body),
      updatedAt: pushableStamp(entry.updatedAt),
    }));
  }
  for (const [itemId, entry] of Object.entries(data.edgeCases)) {
    if (!entry.body.trim() || entry.body === '{}') continue;
    if (!withinCap(itemId, 'edge_cases', entry.body)) {
      deviceOnly = true;
      continue;
    }
    plan.add(entry, () => ({
      itemId,
      kind: 'edge_cases',
      body: pushableBody(entry.body),
      updatedAt: pushableStamp(entry.updatedAt),
    }));
  }
  return { ...plan.finish(), oversizedNoteIds, deviceOnly };
}

export function mergeNoteEntry(a: NoteEntry, b: NoteEntry): NoteEntry {
  return withArchivedAt(b.updatedAt >= a.updatedAt ? b : a, b.archivedAt);
}

export function mergeNotes(local: NotesData, remote: NotesData): NotesData {
  const notes = { ...local.notes };
  for (const [id, r] of Object.entries(remote.notes)) {
    notes[id] = notes[id] ? mergeNoteEntry(notes[id], r) : r;
  }
  const edgeCases = { ...local.edgeCases };
  for (const [id, r] of Object.entries(remote.edgeCases)) {
    edgeCases[id] = edgeCases[id] ? mergeNoteEntry(edgeCases[id], r) : r;
  }
  return { notes, edgeCases };
}

export function sameProblemNotes(
  a: Record<string, NoteEntry>,
  b: Record<string, NoteEntry>,
): boolean {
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

export function countWrittenNotes(notes: Record<string, NoteEntry>): number {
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

export function edgeCaseBodyCleared(body: string): boolean {
  return !body.trim() || body === '{}';
}
