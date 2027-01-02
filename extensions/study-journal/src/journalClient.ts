import type { PlatformHost } from '@linearbits/sdk';

export interface JournalEntry {
  itemId: string;
  language: string;
  takeaway: string;
  invariantNote: string;
  verifiedSolves: number;
  createdAt: string;
  updatedAt: string;
  /** Written while the journal API was off: only this device holds it until it is sent. */
  unsent?: boolean;
}

/** What the journal reads and writes through: the viewer, module state and the API. */
export type JournalHost = Pick<PlatformHost, 'viewer' | 'state' | 'fetch'>;

const LOCAL_ENTRIES_KEY = 'entries';

/** The journal API is off (or the entry is already gone): this device's copy is the journal. */
const NOT_FOUND = 404;

const BAD_REQUEST = 400;
const CONFLICT = 409;
const PAYLOAD_TOO_LARGE = 413;

export interface SaveInput {
  readonly itemId: string;
  readonly takeaway: string;
  readonly invariantNote: string;
  readonly language: string;
}

export type JournalSyncMode = 'cloud' | 'local-fallback' | 'local';

/** The journal's own limits, so a field never takes more than a save can keep. */
export const TAKEAWAY_MAX = 4000;
export const INVARIANT_MAX = 2000;

/** What the journal accepts as an item ID (the server's rule). */
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function isValidItemId(itemId: string): boolean {
  return ITEM_ID.test(itemId.trim());
}

/** The journal API answered a write with an error status. */
class JournalRefused extends Error {
  readonly status: number;

  constructor(status: number, what: string) {
    super(`The journal refused the ${what} (${status}).`);
    this.name = 'JournalRefused';
    this.status = status;
  }
}

/** True when the journal turned an entry away because its item ID breaks the ID rule. */
export function refusedForItemId(error: unknown, itemId: string): boolean {
  return (
    error instanceof JournalRefused && error.status === BAD_REQUEST && !ITEM_ID.test(itemId.trim())
  );
}

/** True when the user reached the 500-entry journal limit (HTTP 409). */
export function refusedForLimit(error: unknown): boolean {
  return error instanceof JournalRefused && error.status === CONFLICT;
}

/** True when the journal payload exceeded server size limits (HTTP 413). */
export function refusedForTooLarge(error: unknown): boolean {
  return error instanceof JournalRefused && error.status === PAYLOAD_TOO_LARGE;
}

function readLocalEntries(host: JournalHost): JournalEntry[] {
  const stored = host.state.getLocal<unknown>(LOCAL_ENTRIES_KEY, []);
  return Array.isArray(stored)
    ? stored.filter(
        (entry: Partial<JournalEntry> | null): entry is JournalEntry =>
          typeof entry?.itemId === 'string' &&
          typeof entry.takeaway === 'string' &&
          typeof entry.invariantNote === 'string',
      )
    : [];
}

function writeLocalEntries(host: JournalHost, entries: JournalEntry[]): void {
  host.state.setLocal(LOCAL_ENTRIES_KEY, entries);
}

/** True when the entry's ID, takeaway or invariant contains `needle` (already lower-cased). */
export function entryMatches(entry: JournalEntry, needle: string): boolean {
  return [entry.itemId, entry.takeaway, entry.invariantNote].some((text) =>
    text.toLowerCase().includes(needle),
  );
}

export function searchCachedEntries(host: JournalHost, query: string): JournalEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return readLocalEntries(host).filter((entry) => entryMatches(entry, q));
}

/**
 * Sends the notes written while the journal API was off, now that it answers. One the journal
 * will not take stays on this device; one the journal holds a newer version of is dropped.
 */
function isJournalEntry(value: unknown): value is JournalEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as JournalEntry).itemId === 'string' &&
    typeof (value as JournalEntry).takeaway === 'string'
  );
}

async function sendUnsent(host: JournalHost, cloud: JournalEntry[]): Promise<JournalEntry[]> {
  let entries = cloud;
  for (const note of readLocalEntries(host).filter((entry) => entry.unsent)) {
    const held = cloud.find((entry) => entry.itemId === note.itemId);
    if (held && Date.parse(held.updatedAt) >= Date.parse(note.updatedAt)) continue;
    const sent = await putEntry(host, note).catch(() => null);
    let kept: JournalEntry = note;
    if (sent?.ok) {
      const parsed = (await sent.json().catch(() => null)) as { entry?: unknown } | null;
      if (isJournalEntry(parsed?.entry)) kept = parsed.entry;
    }
    entries = [kept, ...entries.filter((entry) => entry.itemId !== note.itemId)];
  }
  return entries;
}

function putEntry(
  host: JournalHost,
  { itemId, takeaway, invariantNote, language }: SaveInput,
): Promise<Response> {
  return host.fetch(`/api/ext/study-journal/entries/${encodeURIComponent(itemId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ takeaway, invariantNote, language }),
  });
}

export async function listJournalEntriesWithSync(
  host: JournalHost,
  itemId?: string,
): Promise<{ readonly entries: JournalEntry[]; readonly syncMode: JournalSyncMode }> {
  if (!host.viewer.signedIn) {
    const all = readLocalEntries(host);
    return {
      entries: itemId ? all.filter((entry) => entry.itemId === itemId) : all,
      syncMode: 'local',
    };
  }
  const suffix = itemId ? `?itemId=${encodeURIComponent(itemId)}` : '';
  const res = await host.fetch(`/api/ext/study-journal/entries${suffix}`);
  if (!res.ok) {
    if (res.status !== NOT_FOUND) throw new JournalRefused(res.status, 'read');
    const fallback = readLocalEntries(host);
    return {
      entries: itemId ? fallback.filter((entry) => entry.itemId === itemId) : fallback,
      syncMode: 'local-fallback',
    };
  }
  const body = (await res.json().catch(() => null)) as { entries?: unknown } | null;
  if (!body || typeof body !== 'object' || !Array.isArray(body.entries)) {
    throw new JournalRefused(res.status, 'read');
  }
  const cloud = body.entries.filter(isJournalEntry);
  if (itemId) {
    const unsent = readLocalEntries(host).find((entry) => entry.unsent && entry.itemId === itemId);
    const newer =
      unsent && !(Date.parse(cloud[0]?.updatedAt ?? '') >= Date.parse(unsent.updatedAt));
    return { entries: newer ? [unsent] : cloud, syncMode: 'cloud' };
  }
  const entries = await sendUnsent(host, cloud);
  writeLocalEntries(host, entries);
  return { entries, syncMode: 'cloud' };
}

export async function listJournalEntries(
  host: JournalHost,
  itemId?: string,
): Promise<JournalEntry[]> {
  const { entries } = await listJournalEntriesWithSync(host, itemId);
  return entries;
}

export async function saveJournalEntryWithSync(
  host: JournalHost,
  input: SaveInput,
): Promise<{ readonly entry: JournalEntry; readonly syncMode: JournalSyncMode }> {
  const trimmedItem = input.itemId.trim();
  const trimmedTakeaway = input.takeaway.trim();
  const trimmedInvariant = input.invariantNote.trim();
  const trimmedLanguage = input.language.trim();
  let syncMode: JournalSyncMode = 'local';

  if (host.viewer.signedIn) {
    const res = await putEntry(host, {
      itemId: trimmedItem,
      takeaway: trimmedTakeaway,
      invariantNote: trimmedInvariant,
      language: trimmedLanguage,
    });
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { entry?: unknown } | null;
      if (!isJournalEntry(body?.entry)) {
        throw new JournalRefused(res.status, 'entry');
      }
      const next = [
        body.entry,
        ...readLocalEntries(host).filter((entry) => entry.itemId !== trimmedItem),
      ];
      writeLocalEntries(host, next);
      return { entry: body.entry, syncMode: 'cloud' };
    }
    if (res.status !== NOT_FOUND) throw new JournalRefused(res.status, 'entry');
    syncMode = 'local-fallback';
  }

  const now = new Date().toISOString();
  const current = readLocalEntries(host);
  const existing = current.find((entry) => entry.itemId === trimmedItem);
  const localEntry: JournalEntry = {
    itemId: trimmedItem,
    language: trimmedLanguage,
    takeaway: trimmedTakeaway,
    invariantNote: trimmedInvariant,
    verifiedSolves: existing?.verifiedSolves ?? 0,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ...(syncMode === 'local-fallback' ? { unsent: true } : null),
  };
  writeLocalEntries(host, [localEntry, ...current.filter((entry) => entry.itemId !== trimmedItem)]);
  return { entry: localEntry, syncMode };
}

export async function saveJournalEntry(host: JournalHost, input: SaveInput): Promise<JournalEntry> {
  const { entry } = await saveJournalEntryWithSync(host, input);
  return entry;
}

export async function deleteJournalEntry(host: JournalHost, itemId: string): Promise<void> {
  const trimmed = itemId.trim();
  if (host.viewer.signedIn) {
    const res = await host.fetch(`/api/ext/study-journal/entries/${encodeURIComponent(trimmed)}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== NOT_FOUND) {
      throw new JournalRefused(res.status, 'delete');
    }
  }
  writeLocalEntries(
    host,
    readLocalEntries(host).filter((entry) => entry.itemId !== trimmed),
  );
}

/** What the entry form holds before it is saved. */
export interface EntryDraft {
  readonly itemId: string;
  readonly takeaway: string;
  readonly invariantNote: string;
}
