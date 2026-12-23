import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { readStorageJson, removeStorageValue } from '@/store/persistence/storage';
import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import {
  STORAGE_DOJO_EXTRA_PROGRESS_KEYS,
  STORAGE_DOJO_PREFIX,
  STORAGE_KEYS,
} from '@/store/storageKeys';
import { isRecord } from '@/lib/utils/isRecord';

export interface DojoLevelProgress {
  completed: boolean;
  /** Best (lowest) action count for the level; drives star ratings. */
  bestMoves: number | null;
  /** Best star rating earned (1–3); games compute this against their own par. */
  stars: number;
}

export interface DojoProgress {
  levels: Record<string, DojoLevelProgress>;
}

export interface DojoProgressStore {
  read(): DojoProgress;
  write(progress: DojoProgress): void;
  use(): DojoProgress;
  /** Subscribe to changes; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Mark a level complete, keeping the lowest action count and best stars. Returns the new progress. */
  markLevelComplete(levelId: string, moves: number, stars: number): DojoProgress;
}

function emptyProgress(): DojoProgress {
  return { levels: {} };
}

function normalizeId(value: string): string | null {
  const id = value.trim();
  return id ? id : null;
}

function normalizeBestMoves(value: unknown): number | null {
  // Zero-move clears are valid for some puzzles; reject only non-finite / negative.
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : null;
}

function normalizeStars(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(3, Math.max(0, Math.trunc(value)))
    : 0;
}

/**
 * Values this module built. Every store value is one (load, write and
 * markLevelComplete all normalize), so the readers below take them as-is
 * instead of rebuilding every persisted level on each unlock check.
 */
const normalizedProgress = new WeakSet<DojoProgress>();

function markNormalized(progress: DojoProgress): DojoProgress {
  normalizedProgress.add(progress);
  return progress;
}

function normalizeProgress(value: unknown): DojoProgress {
  if (!isRecord(value) || !isRecord(value.levels)) return markNormalized(emptyProgress());
  const levels: Record<string, DojoLevelProgress> = {};
  for (const [rawId, rawProgress] of Object.entries(value.levels)) {
    const levelId = normalizeId(rawId);
    if (!levelId || !isRecord(rawProgress)) continue;
    levels[levelId] = {
      completed: rawProgress.completed === true,
      bestMoves: normalizeBestMoves(rawProgress.bestMoves),
      stars: normalizeStars(rawProgress.stars),
    };
  }
  return markNormalized({ levels });
}

/** Reader view: store values pass straight through; anything else is normalized. */
function normalizedView(progress: DojoProgress): DojoProgress {
  return normalizedProgress.has(progress) ? progress : normalizeProgress(progress);
}

function normalizeLevelIds(levelIds: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const rawId of levelIds) {
    const id = normalizeId(rawId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

const DOJO_PROGRESS_STORAGE_PREFIX = STORAGE_KEYS.DOJO_PROGRESS('');

function gameIdFromProgressStorageKey(key: string): string | null {
  if (!key.startsWith(DOJO_PROGRESS_STORAGE_PREFIX)) return null;
  const gameId = key.slice(DOJO_PROGRESS_STORAGE_PREFIX.length);
  if (!gameId || gameId !== gameId.trim()) return null;
  return STORAGE_KEYS.DOJO_PROGRESS(gameId) === key ? gameId : null;
}

interface DojoProgressRuntimeState {
  onLevelComplete: ((gameId: string) => void) | null;
  onProgressCleared: (() => void) | null;
  readonly stores: Map<string, DojoProgressStore>;
  /**
   * Game ids with a live or persisted store: one storage scan seeds the set, then
   * store creation and other tabs' writes keep it current, so a sync flush no
   * longer walks every localStorage key. Null means "scan on next read".
   */
  knownGameIds: Set<string> | null;
  watchingOtherTabs: boolean;
  /**
   * One counter for "some game's progress moved": every store write, another
   * tab's write, and a sign-out clear bump it. Views that summarize many games
   * (the Library's Game column and filters) watch this instead of opening a
   * store — and a storage listener — for every game in the catalog.
   */
  progressEpoch: number;
  readonly epochListeners: Set<() => void>;
}

const DOJO_PROGRESS_TOKEN = createRuntimeToken<DojoProgressRuntimeState>('store/dojo/dojoProgress');

function stateOf(runtime: AppRuntime): DojoProgressRuntimeState {
  return runtime.get(DOJO_PROGRESS_TOKEN, (rt) => {
    const state: DojoProgressRuntimeState = {
      onLevelComplete: null,
      onProgressCleared: null,
      stores: new Map(),
      knownGameIds: null,
      watchingOtherTabs: false,
      progressEpoch: 0,
      epochListeners: new Set(),
    };
    rt.onAccountReset(() => {
      state.knownGameIds = null;
      bumpProgressEpoch(state);
    });
    return state;
  });
}

function bumpProgressEpoch(state: DojoProgressRuntimeState): void {
  state.progressEpoch += 1;
  for (const listener of [...state.epochListeners]) listener();
}

/**
 * Register a callback fired after a level completes. Used by
 * `dojoProgressSync` to trigger a server push without this module having to
 * import it back (which would create a store/store import cycle).
 */
export function setDojoLevelCompleteListener(
  cb: ((gameId: string) => void) | null,
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  stateOf(runtime).onLevelComplete = cb;
}

/**
 * Register a callback fired when `clearDojoProgress` drops every game's progress
 * (sign-out / account reset). `dojoProgressSync` uses it to forget the account it
 * hydrated, so the next enable pulls again instead of trusting wiped local stores.
 */
export function setDojoProgressClearedListener(
  cb: (() => void) | null,
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  stateOf(runtime).onProgressCleared = cb;
}

export function getDojoProgressEpoch(runtime?: AppRuntime): number {
  return runtime ? stateOf(runtime).progressEpoch : 0;
}

export function subscribeDojoProgressEpoch(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => {};
  const state = stateOf(runtime);
  state.epochListeners.add(listener);
  return () => {
    state.epochListeners.delete(listener);
  };
}

function scanKnownGameIds(state: DojoProgressRuntimeState): Set<string> {
  // Unreadable storage visits nothing: in-memory stores still converge.
  const gameIds = new Set(state.stores.keys());
  eachStorageKey(DOJO_PROGRESS_STORAGE_PREFIX, (key) => {
    const gameId = gameIdFromProgressStorageKey(key);
    if (gameId) gameIds.add(gameId);
  });
  if (!state.watchingOtherTabs && typeof window !== 'undefined') {
    state.watchingOtherTabs = true;
    window.addEventListener('storage', (event) => {
      if (event.key === null) {
        state.knownGameIds = null;
        bumpProgressEpoch(state);
        return;
      }
      const gameId = gameIdFromProgressStorageKey(event.key);
      if (!gameId) return;
      if (state.knownGameIds) {
        if (event.newValue !== null) state.knownGameIds.add(gameId);
        else if (!state.stores.has(gameId)) state.knownGameIds.delete(gameId);
      }
      // A live store bumps through its own reload; a game this tab never opened cannot.
      if (!state.stores.has(gameId)) bumpProgressEpoch(state);
    });
  }
  return gameIds;
}

/** Exact game ids with a live or persisted local progress store. */
export function listPersistedDojoGameIds(runtime?: AppRuntime): string[] {
  if (!runtime) {
    const gameIds = new Set<string>();
    eachStorageKey(DOJO_PROGRESS_STORAGE_PREFIX, (key) => {
      const gameId = gameIdFromProgressStorageKey(key);
      if (gameId) gameIds.add(gameId);
    });
    return [...gameIds].sort();
  }
  const state = stateOf(runtime);
  state.knownGameIds ??= scanKnownGameIds(state);
  return [...state.knownGameIds].sort();
}

function createDojoProgressApi(
  normalizedGameId: string,
  state?: DojoProgressRuntimeState,
): DojoProgressStore {
  const key = STORAGE_KEYS.DOJO_PROGRESS(normalizedGameId);
  const store: SyncStore<DojoProgress> = createSyncStore(key, () =>
    normalizeProgress(readStorageJson(key, emptyProgress())),
  );
  if (state) store.subscribe(() => bumpProgressEpoch(state));

  return {
    read: () => store.get(),
    write: (progress) => store.set(normalizeProgress(progress)),
    use: () => store.use(),
    subscribe: (listener) => store.subscribe(listener),
    markLevelComplete(levelId, moves, stars) {
      const id = normalizeId(levelId);
      const moveCount = normalizeBestMoves(moves);
      if (!id || moveCount === null) return store.get();
      let next!: DojoProgress;
      store.update((progress) => {
        const normalized = normalizedView(progress);
        const prev = normalized.levels[id];
        const bestMoves = prev?.bestMoves != null ? Math.min(prev.bestMoves, moveCount) : moveCount;
        const bestStars = Math.max(prev?.stars ?? 0, normalizeStars(stars));
        next = markNormalized({
          levels: {
            ...normalized.levels,
            [id]: { completed: true, bestMoves, stars: bestStars },
          },
        });
        return next;
      });
      state?.onLevelComplete?.(normalizedGameId);
      return next;
    },
  };
}

/**
 * Per-game persisted progress for Dojo Hub games, keyed by game id.
 * Same shape as the Vim Dojo progress so star logic is shared.
 */
export function getDojoProgressStore(gameId: string, runtime?: AppRuntime): DojoProgressStore {
  const normalizedGameId = normalizeId(gameId) ?? 'dojo';
  if (!runtime) return createDojoProgressApi(normalizedGameId);
  const state = stateOf(runtime);
  const existing = state.stores.get(normalizedGameId);
  if (existing) return existing;

  const api = createDojoProgressApi(normalizedGameId, state);
  state.stores.set(normalizedGameId, api);
  state.knownGameIds?.add(normalizedGameId);
  return api;
}

const DOJO_SETTINGS_KEYS = new Set<string>([
  STORAGE_KEYS.DOJO_THEME,
  STORAGE_KEYS.DOJO_ACCENT,
  STORAGE_KEYS.DOJO_MUTED,
]);

/**
 * Drop every game's Dojo progress on sign-out, so the next account on a shared
 * browser neither sees the previous one's cleared levels nor converge-pushes
 * them up. Live stores are written empty first: a key sweep alone leaves their
 * in-memory value intact, and the next write would persist it again. Theme,
 * accent and mute belong to the device and are kept.
 */
export function clearDojoProgress(runtime?: AppRuntime): void {
  const state = runtime ? stateOf(runtime) : undefined;
  if (state) {
    for (const store of state.stores.values()) store.write(emptyProgress());
    state.knownGameIds = null;
  }
  eachStorageKey('', (key) => {
    if (DOJO_SETTINGS_KEYS.has(key)) return;
    if (key.startsWith(STORAGE_DOJO_PREFIX) || STORAGE_DOJO_EXTRA_PROGRESS_KEYS.includes(key)) {
      removeStorageValue(key);
    }
  });
  state?.onProgressCleared?.();
}

/** A level is unlocked when it is first or its predecessor is complete. */
export function isDojoLevelUnlocked(
  levelIds: readonly string[],
  index: number,
  progress: DojoProgress,
): boolean {
  const ids = normalizeLevelIds(levelIds);
  if (!Number.isInteger(index) || index < 0 || index >= ids.length) return false;
  if (index === 0) return true;
  const prevId = ids[index - 1];
  return prevId ? normalizedView(progress).levels[prevId]?.completed === true : false;
}

/** First not-yet-completed level, falling back to the first level. */
export function firstIncompleteDojoLevelId(
  levelIds: readonly string[],
  progress: DojoProgress,
): string | null {
  const ids = normalizeLevelIds(levelIds);
  const normalized = normalizedView(progress);
  for (const id of ids) {
    if (!normalized.levels[id]?.completed) return id;
  }
  return ids[0] ?? null;
}

/** Completed-level count for a game. */
export function dojoCompletedCount(levelIds: readonly string[], progress: DojoProgress): number {
  const normalized = normalizedView(progress);
  return normalizeLevelIds(levelIds).filter((id) => normalized.levels[id]?.completed).length;
}

/** Total stars earned across all completed levels of a game. */
export function dojoStarTotal(progress: DojoProgress): number {
  return Object.values(normalizedView(progress).levels).reduce(
    (sum, level) => sum + (level.completed ? (level.stars ?? 0) : 0),
    0,
  );
}

/**
 * Star total across a game's canonical levels only. Persisted maps can carry
 * keys from earlier level sets, so the unscoped total can exceed the game's
 * maximum — anything user-facing or synced must count against `levelIds`.
 */
export function dojoScopedStarTotal(levelIds: readonly string[], progress: DojoProgress): number {
  const normalized = normalizedView(progress);
  return normalizeLevelIds(levelIds).reduce((sum, id) => {
    const level = normalized.levels[id];
    return sum + (level?.completed ? (level.stars ?? 0) : 0);
  }, 0);
}
