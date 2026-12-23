/**
 * Dojo → Learn progress sync via the shared `/api/progress` table.
 * Each game maps to one `dojo:<gameId>` row with a per-level score map and
 * completion totals for clients that predate per-level sync.
 */
import { SYNC_OK, syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { isPlatformConfigured, platformFetchResult } from '@/platform';
import { pullProgress, pushProgress, type ProblemProgressRow } from '@/platform';
import {
  getDojoProgressStore,
  listPersistedDojoGameIds,
  setDojoLevelCompleteListener,
  setDojoProgressClearedListener,
  type DojoProgress,
} from './dojoProgress';
import { localLearningOwner, noteLocalLearningWrite } from '@/store/persistence/localLearningOwner';
import { readStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { dojoLevelIdsFor } from '@/content/dojo/dojoLevelIds';
import { isAuthoredProblemDojoPluginId } from '@/content/dojo/problem/authoredProblemDojos';
import { pluginIdFromProblemArcadeGameId } from '@/content/dojo/problem-arcade/problemArcadeId';

const DOJO_PROBLEM_PREFIX = 'dojo:';

interface DojoAuthMe {
  id: string;
  is_anonymous?: boolean;
  display_name?: string;
}

/** Returns signed-in non-anonymous profile, or null for guests / offline. */
async function fetchSignedInProfile(): Promise<DojoAuthMe | null> {
  const result = await platformFetchResult<DojoAuthMe>('/api/auth/me');
  // Transport/5xx must not look like a guest — enable stays off until /me works.
  if (!result.ok) return null;
  const me = result.data;
  if (!me?.id || me.is_anonymous) return null;
  return me;
}

const CATALOG_DOJO_GAMES = new Map(DOJO_GAMES.map((game) => [game.id, game]));

function isSyncableDojoGameId(gameId: string): boolean {
  if (CATALOG_DOJO_GAMES.has(gameId)) return true;
  const pluginId = pluginIdFromProblemArcadeGameId(gameId);
  return pluginId != null && isAuthoredProblemDojoPluginId(pluginId);
}

function moduleProblemId(gameId: string): string {
  return `${DOJO_PROBLEM_PREFIX}${gameId}`;
}

function parseModuleId(problemId: string): string | null {
  if (!problemId.startsWith(DOJO_PROBLEM_PREFIX)) return null;
  const id = problemId.slice(DOJO_PROBLEM_PREFIX.length).trim();
  return id || null;
}

function logSyncFailure(op: string, result: SyncResult): void {
  if (result.ok) return;
  if (import.meta.env.DEV) {
    console.warn(`[dojoProgressSync] ${op} failed`, result.code, result.status);
  }
  if (result.retryable || result.status === 401 || result.status === 403) return;
  reportCrash(new Error(`Dojo progress ${op} failed (${result.code})`), {
    where: 'dojo-progress-sync',
    extra: { op, code: result.code, status: result.status },
  });
}

export function progressToRow(
  gameId: string,
  progress: DojoProgress,
  levelIds: readonly string[],
  levelCount = levelIds.length,
): ProblemProgressRow {
  let completed = 0;
  let stars = 0;
  const dojoLevels: NonNullable<ProblemProgressRow['dojoLevels']> = Object.create(null);
  for (const id of levelIds.length ? levelIds : Object.keys(progress.levels)) {
    const level = progress.levels[id];
    if (!level?.completed) continue;
    completed += 1;
    stars += Math.max(level.stars, 1);
    if (level.bestMoves !== null && Number.isSafeInteger(level.bestMoves) && level.stars > 0) {
      dojoLevels[id] = { stars: level.stars, bestMoves: level.bestMoves };
    }
  }
  const mastered = levelCount > 0 && completed >= levelCount;
  const now = new Date().toISOString();
  return {
    problemId: moduleProblemId(gameId),
    attempts: completed,
    correct: stars,
    streak: completed,
    bestStreak: Math.max(stars, completed),
    mastered,
    ...(Object.keys(dojoLevels).length ? { dojoLevels } : {}),
    lastAttemptAt: now,
    updatedAt: now,
  };
}

export function mergeLevelFlags(
  local: DojoProgress,
  remoteCompleted: number,
  remoteStars: number,
  remoteMastered: boolean,
  levelIds: readonly string[],
): DojoProgress {
  const levelCount = levelIds.length;
  if (levelCount === 0) return local;
  if (remoteStars <= 0 && !remoteMastered) return local;
  const localCompleted =
    levelIds.length > 0
      ? levelIds.filter((id) => local.levels[id]?.completed).length
      : Object.values(local.levels).filter((l) => l.completed).length;
  if (remoteCompleted <= localCompleted && !remoteMastered) return local;
  const target = remoteMastered
    ? levelCount
    : Math.max(localCompleted, Math.min(levelCount, remoteCompleted));
  if (target <= localCompleted) return local;

  const levels = { ...local.levels };
  let need = target - localCompleted;
  for (const id of levelIds) {
    if (need <= 0) break;
    if (levels[id]?.completed) continue;
    levels[id] = {
      completed: true,
      bestMoves: levels[id]?.bestMoves ?? null,
      stars: Math.max(levels[id]?.stars ?? 0, 1),
    };
    need -= 1;
  }
  return { levels };
}

export function mergeDojoProgress(
  local: DojoProgress,
  remote: Pick<ProblemProgressRow, 'attempts' | 'correct' | 'mastered' | 'dojoLevels'>,
  levelIds: readonly string[],
): DojoProgress {
  let levels = local.levels;
  for (const id of levelIds) {
    const result = remote.dojoLevels?.[id];
    if (
      !result ||
      !Number.isInteger(result.stars) ||
      result.stars < 1 ||
      result.stars > 3 ||
      !Number.isSafeInteger(result.bestMoves) ||
      result.bestMoves < 0
    )
      continue;
    const previous = levels[id];
    const stars = Math.max(previous?.stars ?? 0, result.stars);
    const bestMoves = Math.min(previous?.bestMoves ?? result.bestMoves, result.bestMoves);
    if (previous?.completed && previous.stars === stars && previous.bestMoves === bestMoves)
      continue;
    if (levels === local.levels) levels = { ...levels };
    levels[id] = { completed: true, bestMoves, stars };
  }
  const merged = levels === local.levels ? local : { levels };
  return mergeLevelFlags(merged, remote.attempts, remote.correct, remote.mastered, levelIds);
}

interface DojoProgressSyncState {
  syncEnabled: boolean;
  pendingGameIds: Set<string>;
  hydratedUserId: string | null;
  targetUserId: string | null;
  generation: number;
  clearedEpoch: number;
  readonly clearedListeners: Set<() => void>;
  dojoPushController: AbortController;
  joinableEnable: { userId: string; generation: number; promise: Promise<boolean> } | null;
}

const DOJO_PROGRESS_SYNC_TOKEN = createRuntimeToken<DojoProgressSyncState>(
  'store/dojo/dojoProgressSync',
);

function abortDojoPushes(state: DojoProgressSyncState): void {
  state.dojoPushController.abort();
  state.dojoPushController = new AbortController();
}

function forgetDojoSyncAccount(state: DojoProgressSyncState): void {
  state.hydratedUserId = null;
  state.pendingGameIds = new Set();
}

function resetState(state: DojoProgressSyncState): void {
  state.generation += 1;
  state.syncEnabled = false;
  state.targetUserId = null;
  forgetDojoSyncAccount(state);
}

function selectDojoSyncOwner(state: DojoProgressSyncState, userId: string | null): void {
  if (state.targetUserId === userId) return;
  state.targetUserId = userId;
  state.syncEnabled = false;
  abortDojoPushes(state);
  forgetDojoSyncAccount(state);
}

function stateOf(runtime: AppRuntime): DojoProgressSyncState {
  return runtime.get(DOJO_PROGRESS_SYNC_TOKEN, (rt) => {
    const state: DojoProgressSyncState = {
      syncEnabled: false,
      pendingGameIds: new Set(),
      hydratedUserId: null,
      targetUserId: null,
      generation: 0,
      clearedEpoch: 0,
      clearedListeners: new Set(),
      dojoPushController: new AbortController(),
      joinableEnable: null,
    };

    // Wire the level-complete signal from dojoProgress.ts.
    setDojoLevelCompleteListener((gameId) => {
      noteLocalLearningWrite();
      if (!state.syncEnabled) {
        if (state.hydratedUserId !== null && isSyncableDojoGameId(gameId)) {
          state.pendingGameIds.add(gameId);
        }
        return;
      }
      void pushDojoModuleNow(gameId, rt);
    }, rt);

    const onCleared = () => {
      abortDojoPushes(state);
      resetState(state);
      state.clearedEpoch += 1;
      for (const listener of [...state.clearedListeners]) listener();
    };
    setDojoProgressClearedListener(onCleared, rt);
    rt.onAccountReset(onCleared);
    return state;
  });
}

export function isDojoSyncEnabled(runtime: AppRuntime = currentAppRuntime()): boolean {
  return stateOf(runtime).syncEnabled;
}

/** Cheap presence check so the full collect never opens a store for an unplayed game. */
function hasStoredProgress(gameId: string): boolean {
  return readStorageText(STORAGE_KEYS.DOJO_PROGRESS(gameId)) != null;
}

function allLocalGameIds(runtime: AppRuntime): Set<string> {
  const ids = new Set(listPersistedDojoGameIds(runtime));
  for (const gameId of CATALOG_DOJO_GAMES.keys()) {
    if (!ids.has(gameId) && hasStoredProgress(gameId)) ids.add(gameId);
  }
  return ids;
}

async function collectRows(
  runtime: AppRuntime,
  gameIds?: Iterable<string>,
): Promise<ProblemProgressRow[]> {
  const ids = gameIds != null ? new Set(gameIds) : allLocalGameIds(runtime);
  const rows: ProblemProgressRow[] = [];
  for (const gameId of ids) {
    const game = CATALOG_DOJO_GAMES.get(gameId);
    if (!isSyncableDojoGameId(gameId)) continue;
    const levelIds = dojoLevelIdsFor(gameId);
    const levelCount = game?.levelCount ?? levelIds.length;
    if (levelCount === 0) continue;
    const row = progressToRow(
      gameId,
      getDojoProgressStore(gameId, runtime).read(),
      levelIds,
      levelCount,
    );
    if (row.attempts > 0) rows.push(row);
  }
  return rows;
}

async function flushPush(state: DojoProgressSyncState, runtime: AppRuntime): Promise<SyncResult> {
  if (!state.syncEnabled) return SYNC_OK;
  const ids = state.pendingGameIds;
  if (!ids.size) return SYNC_OK;
  state.pendingGameIds = new Set();
  const signal = state.dojoPushController.signal;
  const rows = await collectRows(runtime, ids);
  if (signal.aborted || !rows.length) return SYNC_OK;
  const chunks = chunkRowsForKeepalive(rows);
  const results = await Promise.all(
    chunks.map((chunk) => pushProgress(chunk, { keepalive: true, signal })),
  );
  if (signal.aborted) return SYNC_OK;
  let failure: SyncResult | null = null;
  results.forEach((result, index) => {
    if (result.ok) return;
    failure ??= result;
    if (result.retryable || result.status === 401 || result.status === 403) {
      for (const row of chunks[index] ?? []) {
        const gameId = parseModuleId(row.problemId);
        if (gameId) state.pendingGameIds.add(gameId);
      }
    }
    logSyncFailure('flushPush', result);
  });
  return failure ?? results.at(-1) ?? SYNC_OK;
}

export const DOJO_FLUSH_CHUNK_BYTES = 16 * 1024;
const PUSH_ENVELOPE_BYTES = '{"problems":[]}'.length;

function utf8Length(text: string): number {
  return typeof TextEncoder === 'undefined' ? text.length : new TextEncoder().encode(text).length;
}

/** Rows split into `{ problems }` bodies of at most `maxBytes` (a lone oversized row still goes). */
export function chunkRowsForKeepalive(
  rows: readonly ProblemProgressRow[],
  maxBytes = DOJO_FLUSH_CHUNK_BYTES,
): ProblemProgressRow[][] {
  const chunks: ProblemProgressRow[][] = [];
  let chunk: ProblemProgressRow[] = [];
  let bytes = PUSH_ENVELOPE_BYTES;
  for (const row of rows) {
    const rowBytes = utf8Length(JSON.stringify(row)) + 1;
    if (chunk.length > 0 && bytes + rowBytes > maxBytes) {
      chunks.push(chunk);
      chunk = [];
      bytes = PUSH_ENVELOPE_BYTES;
    }
    chunk.push(row);
    bytes += rowBytes;
  }
  if (chunk.length > 0) chunks.push(chunk);
  return chunks;
}

/** Immediate push (level complete → Learn streak). */
export async function pushDojoModuleNow(
  gameId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SyncResult> {
  const state = stateOf(runtime);
  if (!state.syncEnabled || !isSyncableDojoGameId(gameId)) return SYNC_OK;
  state.pendingGameIds.delete(gameId);
  const signal = state.dojoPushController.signal;
  const rows = await collectRows(runtime, [gameId]);
  if (signal.aborted || !rows.length) return SYNC_OK;
  const result = await pushProgress(rows, { signal });
  if (signal.aborted) return SYNC_OK;
  if (!result.ok) {
    if (result.retryable || result.status === 401 || result.status === 403) {
      state.pendingGameIds.add(gameId);
    }
    logSyncFailure('pushDojoModuleNow', result);
  }
  return result;
}

/** Bumps each time an account reset clears Dojo progress. */
export function dojoProgressClearedEpoch(runtime: AppRuntime = currentAppRuntime()): number {
  return stateOf(runtime).clearedEpoch;
}

export function subscribeDojoProgressCleared(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = stateOf(runtime);
  state.clearedListeners.add(listener);
  return () => {
    state.clearedListeners.delete(listener);
  };
}

async function pullAndMergeDojoProgressInternal(
  runtime: AppRuntime,
  stale: () => boolean = () => false,
): Promise<{ result: SyncResult; remoteByGameId: Map<string, ProblemProgressRow> }> {
  const remoteByGameId = new Map<string, ProblemProgressRow>();
  const pulled = await pullProgress();
  if (stale()) return { result: SYNC_OK, remoteByGameId };
  if (!pulled.ok) {
    const result = syncFailure(pulled.status, pulled.error);
    logSyncFailure('pullAndMergeDojoProgress', result);
    return { result, remoteByGameId };
  }
  const rows = pulled.data ?? [];
  for (const row of rows) {
    const gameId = parseModuleId(row.problemId);
    if (!gameId) continue;
    remoteByGameId.set(gameId, row);
    const game = CATALOG_DOJO_GAMES.get(gameId);
    if (!isSyncableDojoGameId(gameId)) continue;
    const levelIds = dojoLevelIdsFor(gameId);
    const levelCount = game?.levelCount ?? levelIds.length;
    if (levelCount === 0) continue;
    const mergeIds = levelIds.length
      ? levelIds
      : Array.from({ length: levelCount }, (_, i) => `level-${i}`);
    const store = getDojoProgressStore(gameId, runtime);
    const local = store.read();
    const merged = mergeDojoProgress(local, row, mergeIds);
    if (merged !== local) store.write(merged);
  }
  return { result: SYNC_OK, remoteByGameId };
}

export async function pullAndMergeDojoProgress(
  stale: () => boolean = () => false,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SyncResult> {
  const { result } = await pullAndMergeDojoProgressInternal(runtime, stale);
  return result;
}

/**
 * Enable sync when a signed-in (non-anonymous) session exists.
 * Pulls + converge-pushes once per account; later calls for the same account
 * only re-enable pushes and retry anything still pending.
 */
export function enableDojoProgressSync(
  userId?: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  const state = stateOf(runtime);
  const running = state.joinableEnable;
  if (userId && running?.userId === userId && running.generation === state.generation) {
    return running.promise;
  }
  const promise = runEnableDojoProgressSync(state, runtime, userId);
  if (!userId) return promise;
  const entry = { userId, generation: state.generation, promise };
  state.joinableEnable = entry;
  const release = () => {
    if (state.joinableEnable === entry) state.joinableEnable = null;
  };
  promise.then(release, release);
  return promise;
}

async function runEnableDojoProgressSync(
  state: DojoProgressSyncState,
  runtime: AppRuntime,
  userId?: string | null,
): Promise<boolean> {
  const mine = ++state.generation;
  const stale = () => mine !== state.generation;
  if (userId !== undefined) selectDojoSyncOwner(state, userId);
  if (userId === null) {
    state.syncEnabled = false;
    return false;
  }
  const configured = await isPlatformConfigured();
  if (stale()) return false;
  if (!configured) {
    state.syncEnabled = false;
    return false;
  }
  const resolvedUserId =
    userId === undefined ? ((await fetchSignedInProfile())?.id ?? null) : userId;
  if (stale()) return false;
  if (userId === undefined && resolvedUserId) selectDojoSyncOwner(state, resolvedUserId);
  if (!resolvedUserId) {
    state.syncEnabled = false;
    return false;
  }
  if (state.hydratedUserId !== null && state.hydratedUserId !== resolvedUserId) {
    forgetDojoSyncAccount(state);
  }
  state.syncEnabled = true;
  if (state.hydratedUserId === resolvedUserId) {
    if (state.pendingGameIds.size) void flushPush(state, runtime);
    return true;
  }
  const { result: pullResult, remoteByGameId } = await pullAndMergeDojoProgressInternal(
    runtime,
    stale,
  );
  if (stale()) return false;
  if (!pullResult.ok) return true;
  const owner = localLearningOwner();
  const allRows = owner && owner !== resolvedUserId ? [] : await collectRows(runtime);
  const rows = allRows.filter((row) => {
    const gameId = parseModuleId(row.problemId);
    if (gameId && state.pendingGameIds.has(gameId)) return true;
    const remote = gameId ? remoteByGameId.get(gameId) : undefined;
    if (!remote) return true;
    const betterLevel = Object.entries(row.dojoLevels ?? {}).some(([id, result]) => {
      const saved = remote.dojoLevels?.[id];
      return !saved || result.stars > saved.stars || result.bestMoves < saved.bestMoves;
    });
    return (
      row.attempts > remote.attempts ||
      row.correct > remote.correct ||
      (row.mastered && !remote.mastered) ||
      betterLevel
    );
  });
  if (stale()) return false;
  const signal = state.dojoPushController.signal;
  if (signal.aborted) return false;
  state.hydratedUserId = resolvedUserId;
  if (rows.length) {
    const pushResult = await pushProgress(rows, { signal });
    if (signal.aborted) return false;
    if (
      !pushResult.ok &&
      (pushResult.retryable || pushResult.status === 401 || pushResult.status === 403)
    ) {
      for (const row of rows) {
        const gameId = parseModuleId(row.problemId);
        if (gameId) state.pendingGameIds.add(gameId);
      }
    }
    logSyncFailure('enableDojoProgressSync.converge', pushResult);
  }
  return true;
}

export function resetDojoProgressSync(runtime: AppRuntime = currentAppRuntime()): void {
  resetState(stateOf(runtime));
}

/**
 * Stop pushing when the Dojo surface unmounts, but keep the hydrated account and
 * any still-pending ids so the next open neither re-pulls nor loses a retry.
 * Invalidates an enable still in flight.
 */
export function suspendDojoProgressSync(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.generation += 1;
  state.syncEnabled = false;
}

export function flushDojoProgressSync(runtime: AppRuntime = currentAppRuntime()): void {
  void flushPush(stateOf(runtime), runtime);
}
