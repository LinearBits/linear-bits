import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { DataStructureMemoryHubId } from '@/content/dataStructureMemoryHubSpecs';
import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { normalizeRecordItemId } from '@/store/persistence/normalize';
import {
  normalizeNoteList,
  normalizeNoteText,
  normalizeNoteTimestamp,
} from '@/store/persistence/normalizeNoteList';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { randomId } from '@linearbits/shared';
import { isRecord } from '@/lib/utils/isRecord';

const DATA_STRUCTURE_MEMORY_HUB_STATE_VERSION = 2 as const;

const DATA_STRUCTURE_MEMORY_RECALL_LEVELS = ['needs-work', 'learning', 'solid'] as const;

export type DataStructureMemoryRecallLevel = (typeof DATA_STRUCTURE_MEMORY_RECALL_LEVELS)[number];

export type DataStructureMemoryRecallMark = {
  level: DataStructureMemoryRecallLevel;
  attempts: number;
  reviewedAt: number;
};

export type DataStructureMemoryHubNote = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  problemId: string | null;
  familyId: string | null;
};

export type DataStructureMemoryHubState = {
  version: typeof DATA_STRUCTURE_MEMORY_HUB_STATE_VERSION;
  notes: DataStructureMemoryHubNote[];
  lastCardId: string | null;
  guidedMode: boolean;
  seenCardIds: string[];
  recallByCardId: Record<string, DataStructureMemoryRecallMark>;
};

export const MAX_NOTES = 24;
const MAX_ID_LENGTH = 160;
const MAX_TITLE_LENGTH = 72;
const MAX_BODY_LENGTH = 720;
const MAX_TRACKED_CARDS = 512;
const STORES_TOKEN = createRuntimeToken<
  Map<DataStructureMemoryHubId, SyncStore<DataStructureMemoryHubState>>
>('labs/data-structure-memory-hub-stores');

function storesOf(
  runtime: AppRuntime,
): Map<DataStructureMemoryHubId, SyncStore<DataStructureMemoryHubState>> {
  return runtime.get(STORES_TOKEN, () => new Map());
}

function normalizeId(value: unknown): string | null {
  return normalizeRecordItemId(value, MAX_ID_LENGTH);
}

function normalizeNotes(value: unknown): DataStructureMemoryHubNote[] {
  return normalizeNoteList<DataStructureMemoryHubNote>(value, {
    max: MAX_NOTES,
    maxId: MAX_ID_LENGTH,
    maxTitle: MAX_TITLE_LENGTH,
    maxBody: MAX_BODY_LENGTH,
    // A note written before this hub grew an `updatedAt` reads as untouched
    // since it was created, not as edited at the epoch.
    extra: (raw, base) => ({
      updatedAt: normalizeNoteTimestamp(raw.updatedAt) || base.createdAt,
      problemId: normalizeId(raw.problemId),
      familyId: normalizeId(raw.familyId),
    }),
  });
}

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const candidate of value) {
    const id = normalizeId(candidate);
    if (id) ids.add(id);
    if (ids.size === MAX_TRACKED_CARDS) break;
  }
  return [...ids];
}

function normalizeRecallLevel(value: unknown): DataStructureMemoryRecallLevel | null {
  return typeof value === 'string' &&
    (DATA_STRUCTURE_MEMORY_RECALL_LEVELS as readonly string[]).includes(value)
    ? (value as DataStructureMemoryRecallLevel)
    : null;
}

function normalizeRecallMark(value: unknown): DataStructureMemoryRecallMark | null {
  if (!isRecord(value)) return null;
  const level = normalizeRecallLevel(value.level);
  const attempts =
    typeof value.attempts === 'number' && Number.isFinite(value.attempts)
      ? Math.max(1, Math.min(999, Math.trunc(value.attempts)))
      : 1;
  if (!level) return null;
  return {
    level,
    attempts,
    reviewedAt: normalizeNoteTimestamp(value.reviewedAt),
  };
}

function normalizeRecallByCardId(value: unknown): Record<string, DataStructureMemoryRecallMark> {
  if (!isRecord(value)) return {};
  const result: Record<string, DataStructureMemoryRecallMark> = {};
  for (const [rawId, rawMark] of Object.entries(value)) {
    const id = normalizeId(rawId);
    const mark = normalizeRecallMark(rawMark);
    if (id && mark) result[id] = mark;
    if (Object.keys(result).length === MAX_TRACKED_CARDS) break;
  }
  return result;
}

export function createEmptyDataStructureMemoryHubState(): DataStructureMemoryHubState {
  return {
    version: DATA_STRUCTURE_MEMORY_HUB_STATE_VERSION,
    notes: [],
    lastCardId: null,
    guidedMode: true,
    seenCardIds: [],
    recallByCardId: {},
  };
}

export function hydrateDataStructureMemoryHubState(value: unknown): DataStructureMemoryHubState {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2)) {
    return createEmptyDataStructureMemoryHubState();
  }
  return {
    version: DATA_STRUCTURE_MEMORY_HUB_STATE_VERSION,
    notes: normalizeNotes(value.notes),
    lastCardId: normalizeId(value.lastCardId),
    guidedMode: typeof value.guidedMode === 'boolean' ? value.guidedMode : true,
    seenCardIds: normalizeIds(value.seenCardIds),
    recallByCardId: normalizeRecallByCardId(value.recallByCardId),
  };
}

function stateStore(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
): SyncStore<DataStructureMemoryHubState> {
  const stores = storesOf(runtime);
  const existing = stores.get(hubId);
  if (existing) return existing;

  const key = STORAGE_KEYS.MEMORY_HUB_STATE(hubId);
  const load = () => hydrateDataStructureMemoryHubState(readStorageJson<unknown>(key, null));
  const store = createSyncStore<DataStructureMemoryHubState>(key, load, (state) =>
    writeStorageJson(key, state),
  );
  stores.set(hubId, store);
  return store;
}

export function readDataStructureMemoryHubState(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
): DataStructureMemoryHubState {
  return stateStore(runtime, hubId).get();
}

export function writeDataStructureMemoryHubState(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  value: unknown,
): DataStructureMemoryHubState {
  const next = hydrateDataStructureMemoryHubState(value);
  stateStore(runtime, hubId).set(next);
  return next;
}

export function useDataStructureMemoryHubState(
  hubId: DataStructureMemoryHubId,
): DataStructureMemoryHubState {
  const runtime = useAppRuntime();
  return stateStore(runtime, hubId).use();
}

export function setDataStructureMemoryHubLastCard(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  cardId: string | null,
): DataStructureMemoryHubState {
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  const lastCardId = normalizeId(cardId);
  if (previous.lastCardId === lastCardId) return previous;
  const next = { ...previous, lastCardId };
  store.set(next);
  return next;
}

export function setDataStructureMemoryHubGuidedMode(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  guidedMode: boolean,
): DataStructureMemoryHubState {
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (previous.guidedMode === guidedMode) return previous;
  const next = { ...previous, guidedMode };
  store.set(next);
  return next;
}

export function markDataStructureMemoryHubCardSeen(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  cardId: string,
): DataStructureMemoryHubState {
  const id = normalizeId(cardId);
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (!id || previous.seenCardIds.includes(id)) return previous;
  const next = {
    ...previous,
    seenCardIds: [...previous.seenCardIds, id].slice(-MAX_TRACKED_CARDS),
  };
  store.set(next);
  return next;
}

export function rateDataStructureMemoryHubCard(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  cardId: string,
  level: DataStructureMemoryRecallLevel,
  reviewedAt = Date.now(),
): DataStructureMemoryHubState {
  const id = normalizeId(cardId);
  const normalizedLevel = normalizeRecallLevel(level);
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (!id || !normalizedLevel) return previous;
  const priorMark = previous.recallByCardId[id];
  const next = {
    ...previous,
    seenCardIds: previous.seenCardIds.includes(id)
      ? previous.seenCardIds
      : [...previous.seenCardIds, id].slice(-MAX_TRACKED_CARDS),
    recallByCardId: {
      ...previous.recallByCardId,
      [id]: {
        level: normalizedLevel,
        attempts: Math.min(999, (priorMark?.attempts ?? 0) + 1),
        reviewedAt: normalizeNoteTimestamp(reviewedAt),
      },
    },
  };
  store.set(next);
  return next;
}

function nextNoteId(hubId: DataStructureMemoryHubId, createdAt: number): string {
  const scope = hubId.slice('memory-hub-'.length);
  return randomId(`${scope}-${createdAt.toString(36)}-`);
}

export function addDataStructureMemoryHubNote(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  input: Pick<DataStructureMemoryHubNote, 'title' | 'body'> &
    Partial<Pick<DataStructureMemoryHubNote, 'problemId' | 'familyId'>>,
  createdAt = Date.now(),
): DataStructureMemoryHubState {
  const title = normalizeNoteText(input.title, MAX_TITLE_LENGTH);
  const body = normalizeNoteText(input.body, MAX_BODY_LENGTH);
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (!title || !body || previous.notes.length >= MAX_NOTES) return previous;

  const baseId = nextNoteId(hubId, createdAt);
  const ids = new Set(previous.notes.map((note) => note.id));
  let id = baseId;
  let suffix = 2;
  while (ids.has(id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }

  const next = {
    ...previous,
    notes: [
      ...previous.notes,
      {
        id,
        title,
        body,
        createdAt: normalizeNoteTimestamp(createdAt),
        updatedAt: normalizeNoteTimestamp(createdAt),
        problemId: normalizeId(input.problemId),
        familyId: normalizeId(input.familyId),
      },
    ],
  };
  store.set(next);
  return next;
}

export function updateDataStructureMemoryHubNote(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  noteId: string,
  input: Pick<DataStructureMemoryHubNote, 'title' | 'body'>,
  updatedAt = Date.now(),
): DataStructureMemoryHubState {
  const id = normalizeId(noteId);
  const title = normalizeNoteText(input.title, MAX_TITLE_LENGTH);
  const body = normalizeNoteText(input.body, MAX_BODY_LENGTH);
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (!id || !title || !body) return previous;
  let changed = false;
  const notes = previous.notes.map((note) => {
    if (note.id !== id) return note;
    changed = true;
    return {
      ...note,
      title,
      body,
      updatedAt: normalizeNoteTimestamp(updatedAt),
    };
  });
  if (!changed) return previous;
  const next = { ...previous, notes };
  store.set(next);
  return next;
}

export function removeDataStructureMemoryHubNote(
  runtime: AppRuntime,
  hubId: DataStructureMemoryHubId,
  noteId: string,
): DataStructureMemoryHubState {
  const id = normalizeId(noteId);
  const store = stateStore(runtime, hubId);
  const previous = store.get();
  if (!id) return previous;
  const notes = previous.notes.filter((note) => note.id !== id);
  if (notes.length === previous.notes.length) return previous;
  const next = { ...previous, notes };
  store.set(next);
  return next;
}
