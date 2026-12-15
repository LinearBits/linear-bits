import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { pushRowsInChunksOrPending, utf8Bytes } from '@/store/persistence/sync/requestBudget';
import { createPendingDeletes } from '@/store/persistence/sync/pendingDeletes';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import {
  deleteProblemMemoryCardSection,
  problemMemoryCardTombstoneRows,
  pullProblemMemoryCards,
  pushProblemMemoryCards,
  type ProblemMemoryCardRow,
} from '@/platform';
import { SYNC_OK, type SyncResult } from '@/lib/network/syncResult';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  cleanSceneText,
  hydrateStudioMemoryScene,
  isPersistableMemoryScene,
  memoryScenePayload,
} from '@/lib/memory/memoryScene';
import { readStorageJson } from './storage';
import { isRecord } from '@/lib/utils/isRecord';
import { clampedIsoDate, normalizeCatalogItemId } from './normalize';

export interface PersonalProblemMemoryCard {
  title: string;
  body: string;
  updatedAt: number;
}

export interface SceneProblemMemoryCard {
  payload: Record<string, unknown>;
  updatedAt: number;
}

export interface ProblemMemoryCard {
  problemId: string;
  personal?: PersonalProblemMemoryCard;
  scene?: SceneProblemMemoryCard;
}

export interface ProblemMemoryCardsData {
  version: 1;
  cards: Record<string, ProblemMemoryCard>;
}

const KEY = STORAGE_KEYS.PROBLEM_MEMORY_CARDS;
const MAX_PROBLEM_ID_LENGTH = 200;
const MAX_SCENE_BYTES = 64 * 1024;
const MAX_CARDS = 500;
/** Requests one converge push may cost (see sync/requestBudget). */
const MAX_CARD_PUSH_REQUESTS = 8;
const DEFAULT_PERSONAL_TITLE = 'Personal memory cue';

function normalizeProblemId(value: unknown): string | null {
  return normalizeCatalogItemId(value, MAX_PROBLEM_ID_LENGTH);
}

function normalizeText(value: unknown, maxLength: number): string {
  return cleanSceneText(value, maxLength);
}

function normalizeUpdatedAt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

/**
 * Coerce a scene into the exact payload the API accepts.
 *
 * This used to be a JSON round-trip plus a size check, which accepted ANY object —
 * so a scene missing `background`/`templateId`, carrying an unknown key, or holding
 * zero shapes reached the server and failed the whole batch with a non-retryable 400.
 * Routing through the shared validator strips unknown keys and guarantees every
 * server-side constraint up front.
 */
function normalizeScenePayload(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const scene = hydrateStudioMemoryScene(value);
  // The server requires 1..24 shapes; an empty scene is not persistable at all.
  if (!isPersistableMemoryScene(scene)) return null;
  const payload = memoryScenePayload(scene);
  try {
    if (utf8Bytes(JSON.stringify(payload)) > MAX_SCENE_BYTES) return null;
  } catch {
    return null;
  }
  return payload;
}

function normalizePersonal(value: unknown): PersonalProblemMemoryCard | undefined {
  if (!isRecord(value)) return undefined;
  const rawTitle = normalizeText(value.title, 72);
  const body = normalizeText(value.body, 720);
  if (!body) return undefined;
  return {
    title: rawTitle || DEFAULT_PERSONAL_TITLE,
    body,
    updatedAt: normalizeUpdatedAt(value.updatedAt),
  };
}

function normalizeScene(value: unknown): SceneProblemMemoryCard | undefined {
  if (!isRecord(value)) return undefined;
  const payload = normalizeScenePayload(value.payload);
  if (!payload) return undefined;
  return { payload, updatedAt: normalizeUpdatedAt(value.updatedAt) };
}

function normalizeCard(value: unknown, fallbackProblemId?: string): ProblemMemoryCard | null {
  if (!isRecord(value)) return null;
  const problemId = normalizeProblemId(value.problemId ?? fallbackProblemId);
  if (!problemId) return null;
  const personal = normalizePersonal(value.personal);
  const scene = normalizeScene(value.scene);
  if (!personal && !scene) return null;
  return {
    problemId,
    ...(personal ? { personal } : {}),
    ...(scene ? { scene } : {}),
  };
}

export function createEmptyProblemMemoryCards(): ProblemMemoryCardsData {
  return { version: 1, cards: {} };
}

export function hydrateProblemMemoryCards(value: unknown): ProblemMemoryCardsData {
  if (!isRecord(value) || !isRecord(value.cards)) return createEmptyProblemMemoryCards();
  // `version` is deliberately advisory. Discarding an unrecognised version would throw
  // away the user's local cards outright; every field is defensively normalized below
  // (and scenes are validated against the server's schema), so an unexpected shape
  // degrades to "drop the bad sections" rather than "drop everything".
  const cards: Record<string, ProblemMemoryCard> = {};
  for (const [rawProblemId, rawCard] of Object.entries(value.cards)) {
    const card = normalizeCard(rawCard, rawProblemId);
    if (!card) continue;
    putCard(cards, card);
  }
  return { version: 1, cards: capCards(cards) };
}

/** A legacy alias and its curated twin collapse to one id; each section keeps the newer copy. */
function putCard(cards: Record<string, ProblemMemoryCard>, card: ProblemMemoryCard): void {
  const existing = cards[card.problemId];
  if (!existing) {
    cards[card.problemId] = card;
    return;
  }
  const personal = newerSection(existing.personal, card.personal);
  const scene = newerSection(existing.scene, card.scene);
  cards[card.problemId] = {
    problemId: card.problemId,
    ...(personal ? { personal } : {}),
    ...(scene ? { scene } : {}),
  };
}

function newerSection<T extends { updatedAt: number }>(
  local: T | undefined,
  remote: T | undefined,
): T | undefined {
  if (!local) return remote;
  if (!remote) return local;
  // Local wins ties, and that DOES match the server. On a push this device's record is
  // the `excluded` row and the server's is `existing`, so the SQL's
  // `excluded.x_updated_at >= coalesce(existing, '-infinity')` also favours local.
  return remote.updatedAt > local.updatedAt ? remote : local;
}

/** Newest first, then by id — so truncation drops the same cards on every device. */
function byRecencyThenId(a: ProblemMemoryCard, b: ProblemMemoryCard): number {
  const aAt = Math.max(a.personal?.updatedAt ?? 0, a.scene?.updatedAt ?? 0);
  const bAt = Math.max(b.personal?.updatedAt ?? 0, b.scene?.updatedAt ?? 0);
  return bAt - aAt || a.problemId.localeCompare(b.problemId);
}

/** Keep the newest MAX_CARDS. Insertion order made this device-dependent before. */
function capCards(cards: Record<string, ProblemMemoryCard>): Record<string, ProblemMemoryCard> {
  const entries = Object.values(cards);
  if (entries.length <= MAX_CARDS) return cards;
  const kept: Record<string, ProblemMemoryCard> = {};
  for (const card of entries.sort(byRecencyThenId).slice(0, MAX_CARDS)) {
    kept[card.problemId] = card;
  }
  return kept;
}

export function mergeProblemMemoryCards(
  local: ProblemMemoryCardsData,
  remote: ProblemMemoryCardsData,
): ProblemMemoryCardsData {
  const cards: Record<string, ProblemMemoryCard> = {};
  const problemIds = new Set([...Object.keys(local.cards), ...Object.keys(remote.cards)]);
  for (const problemId of problemIds) {
    const localCard = local.cards[problemId];
    const remoteCard = remote.cards[problemId];
    const personal = newerSection(localCard?.personal, remoteCard?.personal);
    const scene = newerSection(localCard?.scene, remoteCard?.scene);
    if (!personal && !scene) continue;
    cards[problemId] = {
      problemId,
      ...(personal ? { personal } : {}),
      ...(scene ? { scene } : {}),
    };
  }
  return { version: 1, cards: capCards(cards) };
}

function loadProblemMemoryCards(): ProblemMemoryCardsData {
  return hydrateProblemMemoryCards(readStorageJson<unknown>(KEY, null));
}

function dateMs(value: unknown): number {
  if (typeof value !== 'string') return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function rowsToData(rows: ProblemMemoryCardRow[]): ProblemMemoryCardsData {
  const cards: Record<string, ProblemMemoryCard> = {};
  for (const row of rows) {
    if (row.deletedSection) continue;
    const problemId = normalizeProblemId(row.problemId);
    if (!problemId) continue;
    const personal = row.personal
      ? normalizePersonal({
          ...row.personal,
          updatedAt: dateMs(row.personal.updatedAt),
        })
      : undefined;
    let scene: SceneProblemMemoryCard | undefined;
    if (row.scene) {
      const payload = normalizeScenePayload(row.scene);
      if (payload) {
        scene = {
          payload,
          updatedAt: dateMs(row.scene.updatedAt),
        };
      }
    }
    if (!personal && !scene) continue;
    putCard(cards, {
      problemId,
      ...(personal ? { personal } : {}),
      ...(scene ? { scene } : {}),
    });
  }
  return { version: 1, cards };
}

/** Clamp future local timestamps so LWW cannot stay stuck ahead of wall time. */
function clampFutureCardTimestamps(data: ProblemMemoryCardsData): {
  data: ProblemMemoryCardsData;
  changed: boolean;
} {
  const now = Date.now();
  let changed = false;
  const cards: ProblemMemoryCardsData['cards'] = {};
  for (const [id, card] of Object.entries(data.cards)) {
    let next = card;
    if (card.personal && card.personal.updatedAt > now) {
      next = { ...next, personal: { ...card.personal, updatedAt: now } };
      changed = true;
    }
    if (card.scene && card.scene.updatedAt > now) {
      next = { ...next, scene: { ...card.scene, updatedAt: now } };
      changed = true;
    }
    cards[id] = next;
  }
  return changed ? { data: { ...data, cards }, changed } : { data, changed: false };
}

/**
 * Whether `capCards` dropped a card past `MAX_CARDS` — needed so the push
 * adapter can keep the unpushed marker armed for a converge push that
 * omitted a card, even though every chunk it did send still succeeds. See
 * Learn infra flaw audit item 31.
 */
function cardsWereCapped(cards: Record<string, ProblemMemoryCard>): boolean {
  return Object.keys(cards).length > MAX_CARDS;
}

function dataToRows(data: ProblemMemoryCardsData): ProblemMemoryCardRow[] {
  return Object.values(capCards(data.cards)).map((card) => ({
    problemId: card.problemId,
    ...(card.personal
      ? {
          personal: {
            title: card.personal.title,
            body: card.personal.body,
            updatedAt: clampedIsoDate(card.personal.updatedAt),
          },
        }
      : {}),
    ...(card.scene
      ? {
          scene: {
            ...card.scene.payload,
            updatedAt: clampedIsoDate(card.scene.updatedAt),
          },
        }
      : {}),
  }));
}

let memoryCardsStore: ReturnType<typeof createSyncStore<ProblemMemoryCardsData>> | null = null;

type CardSection = 'personal' | 'scene';

function sectionTombstoneKey(section: CardSection, problemId: string): string {
  return `${section}:${problemId}`;
}

/**
 * Cleared sections whose server DELETE is not acked yet, keyed
 * `section:problemId` under the profile scope (see pendingDeletes). The PUT is
 * upsert-only, so clearing a cue used to be local-only: the next pull put it
 * back on every device.
 */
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

/** `section:problemId` → when the server cleared it (epoch ms). */
type SectionTombstones = ReadonlyMap<string, number>;

function rowSectionTombstones(rows: ProblemMemoryCardRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const problemId = row.deletedSection ? normalizeProblemId(row.problemId) : null;
    const at = dateMs(row.deletedAt);
    if (!problemId || !row.deletedSection || at <= 0) continue;
    const key = sectionTombstoneKey(row.deletedSection, problemId);
    out.set(key, Math.max(at, out.get(key) ?? 0));
  }
  return out;
}

/**
 * Drop sections a pending local clear or a server clear covers. A server clear
 * only covers a copy stamped at or before it: a later edit is a new cue.
 */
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

/**
 * The PUT stores the cards it can and answers 200 with the rest under
 * `rejected`. A card for a locked problem never reaches the database, yet a
 * plain 200 cleared the unpushed marker, and the next replace-hydrate (whose
 * GET hides locked problems) deleted it from this device for good. Report it
 * as pending, like progress does (reportLockedProgressDropAsPending), so the
 * marker stays armed and hydrate merges until the problem unlocks. Invalid or
 * duplicate rows are not retried: resending them cannot succeed.
 */
function hasLockedRejections(result: SyncResult): boolean {
  if (!result.ok || !isRecord(result.value)) return false;
  const rejected = result.value.rejected;
  return (
    Array.isArray(rejected) &&
    rejected.some((row) => isRecord(row) && row.reason === 'this problem is locked')
  );
}

const memoryCardsSync = createServerSync<ProblemMemoryCardsData>({
  key: KEY,
  empty: createEmptyProblemMemoryCards(),
  pull: async () => {
    const pulled = await pullProblemMemoryCards();
    if (!pulled.ok) return null;
    pulledClears = rowSectionTombstones(pulled.data ?? []);
    const data = withoutClearedSections(rowsToData(pulled.data ?? []));
    // After filtering this response, as notes.ts does.
    pendingDeletes.resume();
    return data;
  },
  push: async (data, opts) => {
    const clamped = clampFutureCardTimestamps(data);
    // Persist the clamp locally so LWW cannot stay stuck on a future timestamp.
    if (clamped.changed) memoryCardsStore?.set(clamped.data);
    const rows = dataToRows(withoutClearedSections(clamped.data));
    // Nothing to send. `hydrate` converge-pushes unconditionally, and an empty pull
    // yields `{cards:{}}` rather than null — so a signed-in user with no memory cards
    // used to PUT `{"cards":[]}` on every page load and take a non-retryable 400,
    // leaving the store permanently dirty. Treat an empty set as already in sync.
    if (rows.length === 0) return SYNC_OK;
    // MAX_CARDS scenes at MAX_SCENE_BYTES each is 32 MB, and a realistic full
    // deck of scenes already reaches the 2 MiB route ceiling — which is a
    // non-retryable 413 that would strand the whole deck on this device.
    let lockedPending = false;
    const result = await pushRowsInChunksOrPending(
      rows,
      async (chunk) => {
        const sent = await pushProblemMemoryCards(chunk, opts);
        if (hasLockedRejections(sent)) lockedPending = true;
        // Sections the server skipped because another device cleared them
        // after this copy was written: drop them here too, without a push.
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
    // Stops this session's DELETEs; the account keeps its persisted tombstones.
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
  return dataToRows(data);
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
  // Writing the cue again cancels a pending clear (see notes.ts setItemNote).
  pendingDeletes.forget(sectionTombstoneKey('personal', id));
  // Re-saving the same cue must keep its stamp. A fresh one wins last-write-wins
  // over a newer cue written on another device.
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
      // capCards, not a raw spread: mergeProblemMemoryCards can already hold exactly
      // MAX_CARDS, and adding one more here pushed 501 rows — which the server rejects
      // outright ("too many cards"), taking the whole batch with it.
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
      // capCards, not a raw spread: mergeProblemMemoryCards can already hold exactly
      // MAX_CARDS, and adding one more here pushed 501 rows — which the server rejects
      // outright ("too many cards"), taking the whole batch with it.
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

/**
 * Drop the scene section for a problem. Keeps personal cue if present. The
 * server clear goes out as its own DELETE, held as a tombstone until acked.
 */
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
        [id]: {
          problemId: id,
          personal: current.personal,
        },
      },
    };
  });
}

/** Drop the personal cue for a problem. Keeps scene if present. Synced like the scene clear. */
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
        [id]: {
          problemId: id,
          scene: current.scene,
        },
      },
    };
  });
}

export function useProblemMemoryCard(problemId: string): ProblemMemoryCard | undefined {
  const id = normalizeProblemId(problemId);
  // A save to any other problem's card must not wake this one's cue/scene host.
  return store.useSelector((data) => (id ? data.cards[id] : undefined));
}

export function resetProblemMemoryCardsForTesting(): void {
  store.set(createEmptyProblemMemoryCards());
}
