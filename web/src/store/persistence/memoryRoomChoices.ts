import { useCallback, useMemo } from 'react';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { pullMemoryRoomChoices, pushMemoryRoomChoices, type MemoryRoomChoiceRow } from '@/platform';
import { SYNC_OK } from '@/lib/network/syncResult';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { isRecord } from '@/lib/utils/isRecord';
import { readStorageJson } from './storage';
import { clampedIsoDate, normalizeCatalogItemId } from './normalize';

/**
 * Which memory room the learner picked for each problem — their default.
 *
 * A room only works as a memory hook if it is the SAME picture every time, so the
 * pick has to outlive the browser: it syncs to the account (last write wins on
 * `chosenAt`, matching the server's ON CONFLICT) and stays local for guests.
 */

interface MemoryRoomChoice {
  roomId: string;
  /** Epoch ms of the pick; the merge key on both sides. */
  chosenAt: number;
}

export interface MemoryRoomChoicesData {
  version: 1;
  choices: Record<string, MemoryRoomChoice>;
}

const KEY = STORAGE_KEYS.MEMORY_ROOM_CHOICES;
const MAX_ITEM_ID_LENGTH = 200;
/** Matches the server cap, so a full local set can never be rejected wholesale. */
const MAX_CHOICES = 1000;
/** Room ids are content slugs — the same shape the server's CHECK enforces. */
const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
/**
 * "Follow the site default" stored as a pick. The wire is upsert-only and last
 * write wins, so dropping the row locally would be resurrected by the next pull;
 * a newer row naming no real room wins the merge on every device instead, and
 * keeps following the default when an admin later moves it.
 */
const SITE_DEFAULT_ROOM_ID = 'site-default';

function pickedRoomId(choice: MemoryRoomChoice | undefined): string | undefined {
  return choice && choice.roomId !== SITE_DEFAULT_ROOM_ID ? choice.roomId : undefined;
}

export function createEmptyMemoryRoomChoices(): MemoryRoomChoicesData {
  return { version: 1, choices: {} };
}

function normalizeItemId(value: unknown): string | null {
  return normalizeCatalogItemId(value, MAX_ITEM_ID_LENGTH);
}

function normalizeRoomId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return ROOM_ID.test(id) ? id : null;
}

function normalizeChosenAt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return 0;
}

/** Keep the newest picks when a client has somehow exceeded the server's cap. */
function capChoices(choices: Record<string, MemoryRoomChoice>): Record<string, MemoryRoomChoice> {
  const entries = Object.entries(choices);
  if (entries.length <= MAX_CHOICES) return choices;
  entries.sort((a, b) => b[1].chosenAt - a[1].chosenAt);
  return Object.fromEntries(entries.slice(0, MAX_CHOICES));
}

/** A legacy alias and its curated twin collapse to one id; the newer pick wins, not the later row. */
function putChoice(
  choices: Record<string, MemoryRoomChoice>,
  itemId: string,
  choice: MemoryRoomChoice,
): void {
  const current = choices[itemId];
  if (!current || choice.chosenAt >= current.chosenAt) choices[itemId] = choice;
}

export function hydrateMemoryRoomChoices(value: unknown): MemoryRoomChoicesData {
  if (!isRecord(value)) return createEmptyMemoryRoomChoices();
  // `{ [itemId]: roomId }` is the pre-sync local shape; read it so a learner's
  // existing picks survive the upgrade instead of silently resetting.
  const raw = isRecord(value.choices) ? value.choices : value;
  const choices: Record<string, MemoryRoomChoice> = {};
  for (const [key, entry] of Object.entries(raw)) {
    const itemId = normalizeItemId(key);
    if (!itemId) continue;
    if (typeof entry === 'string') {
      const roomId = normalizeRoomId(entry);
      if (roomId) putChoice(choices, itemId, { roomId, chosenAt: 0 });
      continue;
    }
    if (!isRecord(entry)) continue;
    const roomId = normalizeRoomId(entry.roomId);
    if (!roomId) continue;
    putChoice(choices, itemId, { roomId, chosenAt: normalizeChosenAt(entry.chosenAt) });
  }
  return { version: 1, choices: capChoices(choices) };
}

/** Last write wins per item, ties to the remote — the server's ON CONFLICT rule. */
export function mergeMemoryRoomChoices(
  local: MemoryRoomChoicesData,
  remote: MemoryRoomChoicesData,
): MemoryRoomChoicesData {
  const choices: Record<string, MemoryRoomChoice> = { ...local.choices };
  for (const [itemId, incoming] of Object.entries(remote.choices)) {
    const current = choices[itemId];
    if (!current || incoming.chosenAt >= current.chosenAt) choices[itemId] = incoming;
  }
  return { version: 1, choices: capChoices(choices) };
}

function rowsToData(rows: MemoryRoomChoiceRow[]): MemoryRoomChoicesData {
  const choices: Record<string, MemoryRoomChoice> = {};
  for (const row of rows) {
    const itemId = normalizeItemId(row.itemId);
    const roomId = normalizeRoomId(row.roomId);
    if (!itemId || !roomId) continue;
    putChoice(choices, itemId, { roomId, chosenAt: normalizeChosenAt(row.chosenAt) });
  }
  return { version: 1, choices: capChoices(choices) };
}

function dataToRows(data: MemoryRoomChoicesData): MemoryRoomChoiceRow[] {
  return Object.entries(capChoices(data.choices)).map(([itemId, choice]) => ({
    itemId,
    roomId: choice.roomId,
    chosenAt: clampedIsoDate(choice.chosenAt),
  }));
}

const choicesSync = createServerSync<MemoryRoomChoicesData>({
  key: KEY,
  empty: createEmptyMemoryRoomChoices(),
  pull: async () => {
    const pulled = await pullMemoryRoomChoices();
    if (!pulled.ok) return null;
    return rowsToData(pulled.data ?? []);
  },
  push: async (data, opts) => {
    const rows = dataToRows(data);
    // Nothing to send: `hydrate` converge-pushes unconditionally, so a learner
    // with no picks would otherwise PUT an empty set on every load.
    if (rows.length === 0) return SYNC_OK;
    return pushMemoryRoomChoices(rows, opts);
  },
  merge: mergeMemoryRoomChoices,
  debounceMs: 350,
});

const store = createSyncStore<MemoryRoomChoicesData>(
  KEY,
  () => hydrateMemoryRoomChoices(readStorageJson<unknown>(KEY, null)),
  choicesSync.save,
);
choicesSync.attach(store);

/** Read one item's chosen room without subscribing (non-React callers). */
export function readMemoryRoomChoice(itemId: string): string | undefined {
  const id = normalizeItemId(itemId);
  return id ? pickedRoomId(store.get().choices[id]) : undefined;
}

export function memoryRoomChoicesSnapshot(): MemoryRoomChoicesData {
  return store.get();
}

export function memoryRoomChoicesToRows(data: MemoryRoomChoicesData): MemoryRoomChoiceRow[] {
  return dataToRows(data);
}

export function chooseMemoryRoom(itemId: string, roomId: string, chosenAt = Date.now()): void {
  const id = normalizeItemId(itemId);
  const room = normalizeRoomId(roomId);
  if (!id || !room) {
    if (import.meta.env.DEV) {
      console.warn(`[memoryRoomChoices] ignored unslugged pick ${itemId} -> ${roomId}`);
    }
    return;
  }
  // Tapping the room already chosen must not mint a newer chosenAt. Merge keeps
  // the later stamp, so a re-tap would undo a different room picked on another device.
  if (store.get().choices[id]?.roomId === room) return;
  store.update((data) => ({
    version: 1,
    choices: capChoices({ ...data.choices, [id]: { roomId: room, chosenAt } }),
  }));
}

/** Drop this problem's pick so it follows the site default again. */
export function resetMemoryRoomChoice(itemId: string, chosenAt = Date.now()): void {
  const id = normalizeItemId(itemId);
  if (!id || !store.get().choices[id]) return;
  store.update((data) => ({
    version: 1,
    choices: capChoices({
      ...data.choices,
      [id]: { roomId: SITE_DEFAULT_ROOM_ID, chosenAt },
    }),
  }));
}

/**
 * `[itemId → roomId, choose]` for render paths. The flat map keeps callers from
 * having to know about merge timestamps.
 */
export function useMemoryRoomChoices(): [
  Readonly<Record<string, string>>,
  (itemId: string, roomId: string) => void,
] {
  const current = store.use();
  const choose = useCallback((itemId: string, roomId: string) => {
    chooseMemoryRoom(itemId, roomId);
  }, []);
  // Stable until the store moves, so memos keyed on the map survive re-renders.
  const flat = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [itemId, choice] of Object.entries(current.choices)) {
      const roomId = pickedRoomId(choice);
      if (roomId) out[itemId] = roomId;
    }
    return out;
  }, [current.choices]);
  return [flat, choose];
}

/**
 * The saved room for ONE item. Readers of a single door subscribe to just that
 * pick, so a pick for another problem (or a sync merge that leaves this one
 * alone) does not re-render them.
 *
 * Picks are stored under the canonical item id (load and pull fold a legacy
 * alias onto its curated twin), so a door still carrying the alias reads there too.
 */
export function useMemoryRoomChoice(itemId: string): string | undefined {
  const id = normalizeItemId(itemId) ?? itemId;
  return store.useSelector((data) => pickedRoomId(data.choices[id]));
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetMemoryRoomChoicesForTests(): void {
  store.set(hydrateMemoryRoomChoices(readStorageJson<unknown>(KEY, null)));
}
