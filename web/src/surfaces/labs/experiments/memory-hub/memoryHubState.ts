/**
 * Personal note decks for the memory labs, and the keyed store that backs them.
 *
 * `algorithmMemoryDeck` is the whole engine: one localStorage-backed deck of
 * short learner-written cards, addressed by storage key. The Memory Hub binds
 * it once per algorithm family; Memorize DP (`memorizeDpState.ts`) binds the
 * same engine to its single key, which is why that module is now a dozen lines
 * of naming rather than a second copy of this file.
 *
 * The cache is keyed by the resolved storage key rather than by family id on
 * purpose. `STORAGE_KEYS.MEMORY_HUB_STATE(id)` is shared with the
 * data-structure hubs, whose ids are all `memory-hub-*` while the algorithm
 * families here are bare (`graphs`, `sorting`, …); keying the map by the final
 * string means two id spaces can never quietly land on one store even if a
 * future id blurs that line.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { normalizeRecordItemId } from '@/store/persistence/normalize';
import {
  normalizeNoteList,
  normalizeNoteText,
  normalizeNoteTimestamp,
} from '@/store/persistence/normalizeNoteList';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { randomId } from '@linearbits/shared';
import type { AlgorithmMemoryFamilyId } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import { isRecord } from '@/lib/utils/isRecord';

const ALGORITHM_MEMORY_STATE_VERSION = 1 as const;

export type AlgorithmMemoryNote = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
};

export type AlgorithmMemoryState = {
  version: typeof ALGORITHM_MEMORY_STATE_VERSION;
  notes: AlgorithmMemoryNote[];
  lastCardId: string | null;
};

export const MAX_NOTES = 24;
const MAX_ID_LENGTH = 160;
const MAX_TITLE_LENGTH = 72;
const MAX_BODY_LENGTH = 720;

function normalizeId(value: unknown): string | null {
  return normalizeRecordItemId(value, MAX_ID_LENGTH);
}

export function createEmptyAlgorithmMemoryState(): AlgorithmMemoryState {
  return { version: ALGORITHM_MEMORY_STATE_VERSION, notes: [], lastCardId: null };
}

export function hydrateAlgorithmMemoryState(value: unknown): AlgorithmMemoryState {
  if (!isRecord(value) || value.version !== ALGORITHM_MEMORY_STATE_VERSION) {
    return createEmptyAlgorithmMemoryState();
  }
  return {
    version: ALGORITHM_MEMORY_STATE_VERSION,
    notes: normalizeNoteList<AlgorithmMemoryNote>(value.notes, {
      max: MAX_NOTES,
      maxId: MAX_ID_LENGTH,
      maxTitle: MAX_TITLE_LENGTH,
      maxBody: MAX_BODY_LENGTH,
    }),
    lastCardId: normalizeId(value.lastCardId),
  };
}

/** One lab's deck: the same surface whether it has one key or ten. */
export type AlgorithmMemoryDeck = {
  read: () => AlgorithmMemoryState;
  write: (value: unknown) => AlgorithmMemoryState;
  subscribe: (listener: () => void) => () => void;
  use: () => AlgorithmMemoryState;
  setLastCard: (cardId: string | null) => AlgorithmMemoryState;
  addNote: (
    input: Pick<AlgorithmMemoryNote, 'title' | 'body'>,
    createdAt?: number,
  ) => AlgorithmMemoryState;
  removeNote: (noteId: string) => AlgorithmMemoryState;
};

const DECKS_TOKEN = createRuntimeToken<Map<string, AlgorithmMemoryDeck>>(
  'labs/algorithm-memory-decks',
);

function decksOf(runtime: AppRuntime): Map<string, AlgorithmMemoryDeck> {
  return runtime.get(DECKS_TOKEN, () => new Map());
}

/**
 * The deck stored under `storageKey`, created on first use and shared after
 * that — two callers for one key must see one store, or a write through either
 * would leave the other's subscribers stale.
 *
 * `idPrefix` only shapes generated note ids, so a note can be traced back to
 * the deck that produced it when decks are read side by side.
 */
export function algorithmMemoryDeck(
  runtime: AppRuntime,
  storageKey: string,
  idPrefix: string,
): AlgorithmMemoryDeck {
  const decks = decksOf(runtime);
  const cached = decks.get(storageKey);
  if (cached) return cached;

  const store: SyncStore<AlgorithmMemoryState> = createSyncStore<AlgorithmMemoryState>(
    storageKey,
    () => hydrateAlgorithmMemoryState(readStorageJson<unknown>(storageKey, null)),
  );

  const deck: AlgorithmMemoryDeck = {
    read: () => store.get(),
    write: (value) => {
      const next = hydrateAlgorithmMemoryState(value);
      store.set(next);
      return next;
    },
    subscribe: (listener) => store.subscribe(listener),
    use: () => store.use(),
    setLastCard: (cardId) => {
      const lastCardId = normalizeId(cardId);
      const previous = store.get();
      if (previous.lastCardId === lastCardId) return previous;
      const next = { ...previous, lastCardId };
      store.set(next);
      return next;
    },
    addNote: (input, createdAt = Date.now()) => {
      const title = normalizeNoteText(input.title, MAX_TITLE_LENGTH);
      const body = normalizeNoteText(input.body, MAX_BODY_LENGTH);
      const previous = store.get();
      if (!title || !body || previous.notes.length >= MAX_NOTES) return previous;

      const timestamp = normalizeNoteTimestamp(createdAt);
      const baseId = randomId(`${idPrefix}-${timestamp.toString(36)}-`);
      let id = baseId;
      let suffix = 2;
      const ids = new Set(previous.notes.map((note) => note.id));
      while (ids.has(id)) id = `${baseId}-${suffix++}`;

      const next = {
        ...previous,
        notes: [...previous.notes, { id, title, body, createdAt: timestamp }],
      };
      store.set(next);
      return next;
    },
    removeNote: (noteId) => {
      const id = normalizeId(noteId);
      const previous = store.get();
      if (!id) return previous;
      const notes = previous.notes.filter((note) => note.id !== id);
      if (notes.length === previous.notes.length) return previous;
      const next = { ...previous, notes };
      store.set(next);
      return next;
    },
  };

  decks.set(storageKey, deck);
  return deck;
}

function deckFor(runtime: AppRuntime, familyId: AlgorithmMemoryFamilyId): AlgorithmMemoryDeck {
  return algorithmMemoryDeck(runtime, STORAGE_KEYS.MEMORY_HUB_STATE(familyId), familyId);
}

export function readAlgorithmMemoryState(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
): AlgorithmMemoryState {
  return deckFor(runtime, familyId).read();
}

export function writeAlgorithmMemoryState(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
  value: unknown,
): AlgorithmMemoryState {
  return deckFor(runtime, familyId).write(value);
}

export function subscribeAlgorithmMemoryState(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
  listener: () => void,
): () => void {
  return deckFor(runtime, familyId).subscribe(listener);
}

export function useAlgorithmMemoryState(familyId: AlgorithmMemoryFamilyId): AlgorithmMemoryState {
  const runtime = useAppRuntime();
  return deckFor(runtime, familyId).use();
}

export function setAlgorithmMemoryLastCard(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
  cardId: string | null,
): AlgorithmMemoryState {
  return deckFor(runtime, familyId).setLastCard(cardId);
}

export function addAlgorithmMemoryNote(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
  input: Pick<AlgorithmMemoryNote, 'title' | 'body'>,
  createdAt = Date.now(),
): AlgorithmMemoryState {
  return deckFor(runtime, familyId).addNote(input, createdAt);
}

export function removeAlgorithmMemoryNote(
  runtime: AppRuntime,
  familyId: AlgorithmMemoryFamilyId,
  noteId: string,
): AlgorithmMemoryState {
  return deckFor(runtime, familyId).removeNote(noteId);
}
