import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { pushRowsInChunksOrPending } from '@/store/persistence/sync/requestBudget';
import { createPendingDeletes } from '@/store/persistence/sync/pendingDeletes';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import {
  deleteProblemMemoryCardSection,
  problemMemoryCardTombstoneRows,
  pullProblemMemoryCards,
  pushProblemMemoryCards,
  type ProblemMemoryCardRow,
} from '@/platform';
import { SYNC_OK } from '@/lib/network/syncResult';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readStorageJson } from './storage';
import {
  capCards,
  cardsWereCapped,
  clampFutureCardTimestamps,
  createEmptyProblemMemoryCards,
  hasLockedRejections,
  hydrateProblemMemoryCards,
  memoryCardsDataToRows,
  mergeProblemMemoryCards,
  normalizePersonal,
  normalizeProblemId,
  normalizeScene,
  rowSectionTombstones,
  rowsToMemoryCardsData,
  sectionTombstoneKey,
  type CardSection,
  type PersonalProblemMemoryCard,
  type ProblemMemoryCard,
  type ProblemMemoryCardsData,
  type SceneProblemMemoryCard,
  type SectionTombstones,
} from './problemMemoryCardsModel';

export {
  createEmptyProblemMemoryCards,
  hydrateProblemMemoryCards,
  mergeProblemMemoryCards,
  type PersonalProblemMemoryCard,
  type ProblemMemoryCard,
  type ProblemMemoryCardsData,
  type SceneProblemMemoryCard,
};

const KEY = STORAGE_KEYS.PROBLEM_MEMORY_CARDS;
/** Requests one converge push may cost (see sync/requestBudget). */
const MAX_CARD_PUSH_REQUESTS = 8;

function loadProblemMemoryCards(): ProblemMemoryCardsData {
  return hydrateProblemMemoryCards(readStorageJson<unknown>(KEY, null));
}

let memoryCardsStore: ReturnType<typeof createSyncStore<ProblemMemoryCardsData>> | null = null;

const pendingDeletes = createPendingDeletes({
  storageKey: () => `${KEY}:deletes:${learningEventQueueScope()}`,
  send: (id, deletedAt) => {
    const sep = id.indexOf(':');
    return deleteProblemMemoryCardSection(
      id.slice(sep + 1),
      id.slice(0, sep) as CardSection,
      deletedAt,
    );
  },
});

function withoutClearedSections(
  data: ProblemMemoryCardsData,
  cleared: SectionTombstones = new Map(),
): ProblemMemoryCardsData {
  if (pendingDeletes.size === 0 && cleared.size === 0) return data;
  const covers = (section: CardSection, problemId: string, updatedAt: number): boolean => {
    const key = sectionTombstoneKey(section, problemId);
    if (pendingDeletes.has(key)) return true;
    const at = cleared.get(key);
    return at !== undefined && updatedAt <= at;
  };
  let cards: Record<string, ProblemMemoryCard> | null = null;
  for (const [problemId, card] of Object.entries(data.cards)) {
    const dropPersonal = !!card.personal && covers('personal', problemId, card.personal.updatedAt);
    const dropScene = !!card.scene && covers('scene', problemId, card.scene.updatedAt);
    if (!dropPersonal && !dropScene) continue;
    cards ??= { ...data.cards };
    const personal = dropPersonal ? undefined : card.personal;
    const scene = dropScene ? undefined : card.scene;
    if (!personal && !scene) delete cards[problemId];
    else
      cards[problemId] = {
        problemId,
        ...(personal ? { personal } : {}),
        ...(scene ? { scene } : {}),
      };
  }
  return cards ? { version: 1, cards } : data;
}

/** Server clears from the last pull, for `merge` (see notes.ts pulledTombstones). */
let pulledClears: SectionTombstones = new Map();

const memoryCardsSync = createServerSync<ProblemMemoryCardsData>({
  key: KEY,
  empty: createEmptyProblemMemoryCards(),
  pull: async () => {
    const pulled = await pullProblemMemoryCards();
    if (!pulled.ok) return null;
    pulledClears = rowSectionTombstones(pulled.data ?? []);
    const data = withoutClearedSections(rowsToMemoryCardsData(pulled.data ?? []));
    pendingDeletes.resume();
    return data;
  },
  push: async (data, opts) => {
    const clamped = clampFutureCardTimestamps(data);
    if (clamped.changed) memoryCardsStore?.set(clamped.data);
    const rows = memoryCardsDataToRows(withoutClearedSections(clamped.data));
    if (rows.length === 0) return SYNC_OK;
    let lockedPending = false;
    const result = await pushRowsInChunksOrPending(
      rows,
      async (chunk) => {
        const sent = await pushProblemMemoryCards(chunk, opts);
        if (hasLockedRejections(sent)) lockedPending = true;
        const cleared = sent.ok
          ? rowSectionTombstones(problemMemoryCardTombstoneRows(sent.value))
          : null;
        if (cleared && cleared.size > 0) {
          memoryCardsSync.applyRemoteUpdate?.((current) =>
            withoutClearedSections(current, cleared),
          );
        }
        return sent;
      },
      {
        maxRequests: MAX_CARD_PUSH_REQUESTS,
        omittedBeforeChunking: cardsWereCapped(clamped.data.cards),
      },
    );
    return result.ok && lockedPending
      ? { ok: false, retryable: true, status: result.status, code: 'locked_rows_pending' }
      : result;
  },
  merge: (local, remote) =>
    withoutClearedSections(mergeProblemMemoryCards(local, remote), pulledClears),
  pendingDeletes,
  onReset: () => {
    pendingDeletes.clear();
    pulledClears = new Map();
  },
  debounceMs: 350,
});

const store = createSyncStore<ProblemMemoryCardsData>(
  KEY,
  loadProblemMemoryCards,
  memoryCardsSync.save,
);
memoryCardsStore = store;
memoryCardsSync.attach(store);

/** @internal test-only */
export const problemMemoryCardsSyncForTests = memoryCardsSync;

export function problemMemoryCardsSnapshot(): ProblemMemoryCardsData {
  return store.get();
}

export function problemMemoryCardsToRows(data: ProblemMemoryCardsData): ProblemMemoryCardRow[] {
  return memoryCardsDataToRows(data);
}

export function readProblemMemoryCard(problemId: string): ProblemMemoryCard | undefined {
  const id = normalizeProblemId(problemId);
  return id ? store.get().cards[id] : undefined;
}

export function writePersonalProblemMemoryCard(
  problemId: string,
  value: { title: unknown; body: unknown },
  updatedAt = Date.now(),
): PersonalProblemMemoryCard | undefined {
  const id = normalizeProblemId(problemId);
  const personal = normalizePersonal({ ...value, updatedAt });
  if (!id || !personal) return undefined;
  const existingPersonal = store.get().cards[id]?.personal;
  pendingDeletes.forget(sectionTombstoneKey('personal', id));
  if (
    existingPersonal &&
    existingPersonal.title === personal.title &&
    existingPersonal.body === personal.body
  ) {
    return existingPersonal;
  }
  store.update((data) => {
    const current = data.cards[id];
    return {
      version: 1,
      cards: capCards({
        ...data.cards,
        [id]: {
          ...current,
          problemId: current?.problemId ?? id,
          personal,
        },
      }),
    };
  });
  return personal;
}

export function writeSceneProblemMemoryCard(
  problemId: string,
  payload: Record<string, unknown>,
  updatedAt = Date.now(),
): SceneProblemMemoryCard | undefined {
  const id = normalizeProblemId(problemId);
  const scene = normalizeScene({ payload, updatedAt });
  if (!id || !scene) return undefined;
  const existingScene = store.get().cards[id]?.scene;
  pendingDeletes.forget(sectionTombstoneKey('scene', id));
  if (existingScene && JSON.stringify(existingScene.payload) === JSON.stringify(scene.payload)) {
    return existingScene;
  }
  store.update((data) => {
    const current = data.cards[id];
    return {
      version: 1,
      cards: capCards({
        ...data.cards,
        [id]: {
          ...current,
          problemId: current?.problemId ?? id,
          scene,
        },
      }),
    };
  });
  return scene;
}

export function clearSceneProblemMemoryCard(problemId: string): void {
  const id = normalizeProblemId(problemId);
  if (!id) return;
  if (store.get().cards[id]?.scene) pendingDeletes.track(sectionTombstoneKey('scene', id));
  store.update((data) => {
    const current = data.cards[id];
    if (!current?.scene) return data;
    if (!current.personal) {
      const { [id]: _removed, ...cards } = data.cards;
      return { version: 1, cards };
    }
    return {
      version: 1,
      cards: {
        ...data.cards,
        [id]: { problemId: id, personal: current.personal },
      },
    };
  });
}

export function clearPersonalProblemMemoryCard(problemId: string): void {
  const id = normalizeProblemId(problemId);
  if (!id) return;
  if (store.get().cards[id]?.personal) pendingDeletes.track(sectionTombstoneKey('personal', id));
  store.update((data) => {
    const current = data.cards[id];
    if (!current?.personal) return data;
    if (!current.scene) {
      const { [id]: _removed, ...cards } = data.cards;
      return { version: 1, cards };
    }
    return {
      version: 1,
      cards: {
        ...data.cards,
        [id]: { problemId: id, scene: current.scene },
      },
    };
  });
}

export function useProblemMemoryCard(problemId: string): ProblemMemoryCard | undefined {
  const id = normalizeProblemId(problemId);
  return store.useSelector((data) => (id ? data.cards[id] : undefined));
}

export function resetProblemMemoryCardsForTesting(): void {
  store.set(createEmptyProblemMemoryCards());
}
