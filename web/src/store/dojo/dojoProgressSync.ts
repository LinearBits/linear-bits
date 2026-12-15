/**
 * Dojo → Learn progress sync via the shared `/api/progress` table.
 * Each game maps to one `dojo:<gameId>` row with a per-level score map and
 * completion totals for clients that predate per-level sync.
 */
import { SYNC_OK, syncFailure, type SyncResult } from '@/lib/network/syncResult';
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
  // Narrow on purpose. Retryable failures (offline, 5xx) recover on a later flush
  // and already reach the sink through platformFetch's own reporting, and 401/403
  // is an ordinary session expiry. What is left is a poison request whose rows are
  // dropped for good — the learner's dojo progress never reaches the account.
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
  // An older row carries only aggregates. When remote is ahead on completion count,
  // mark enough real level ids (in catalog order) so unlocks match hub stats.
  // `remoteStars` (the packed star total from `correct`) is never redistributed
  // onto invented level rows — it is only used to spot the phantom row below.
  const levelCount = levelIds.length;
  if (levelCount === 0) return local;
  // Completing a level always awards at least one star, so a row claiming
  // completions with a zero star total is the aggregate an older client wrote
  // from `Math.max(completed, 1)`. `attempts` is upserted with greatest(), so
  // that phantom is permanent server-side — ignore it rather than resurrect it.
  if (remoteStars <= 0 && !remoteMastered) return local;
  // Retired level ids still sit in the persisted map. Counting them made a
  // remote row of current completions look behind, and subtracted those stale
  // keys from how many current levels to fill.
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

let syncEnabled = false;
/**
 * Games whose local progress moved since their last successful push. Rows are
 * always read from the current local stores, so an id is only a dirty marker.
 */
let pendingGameIds = new Set<string>();
/**
 * The account whose pull + converge push already ran. Hydration is per
 * account, not per dialog mount: reopening a Dojo must not re-download every
 * progress row and re-PUT every game. Forgotten on account switch / sign-out.
 */
let hydratedUserId: string | null = null;
let targetUserId: string | null = null;
/**
 * Bumped by every enable and reset. Enabling takes several awaits (healthz,
 * /api/auth/me, pull), so an older request must not outlive a newer owner or
 * access decision.
 */
let generation = 0;

export function isDojoSyncEnabled(): boolean {
  return syncEnabled;
}

/** Cheap presence check so the full collect never opens a store for an unplayed game. */
function hasStoredProgress(gameId: string): boolean {
  return readStorageText(STORAGE_KEYS.DOJO_PROGRESS(gameId)) != null;
}

function allLocalGameIds(): Set<string> {
  const ids = new Set(listPersistedDojoGameIds());
  for (const gameId of CATALOG_DOJO_GAMES.keys()) {
    if (!ids.has(gameId) && hasStoredProgress(gameId)) ids.add(gameId);
  }
  return ids;
}

async function collectRows(gameIds?: Iterable<string>): Promise<ProblemProgressRow[]> {
  const ids = gameIds != null ? new Set(gameIds) : allLocalGameIds();
  const rows: ProblemProgressRow[] = [];
  for (const gameId of ids) {
    const game = CATALOG_DOJO_GAMES.get(gameId);
    if (!isSyncableDojoGameId(gameId)) continue;
    const levelIds = dojoLevelIdsFor(gameId);
    const levelCount = game?.levelCount ?? levelIds.length;
    if (levelCount === 0) continue;
    const row = progressToRow(gameId, getDojoProgressStore(gameId).read(), levelIds, levelCount);
    if (row.attempts > 0) rows.push(row);
  }
  return rows;
}

async function flushPush(): Promise<SyncResult> {
  if (!syncEnabled) return SYNC_OK;
  const ids = pendingGameIds;
  // Level completes push immediately and failures re-queue their ids, so an
  // empty set means the server already has everything — no full re-PUT on
  // every tab hide / dialog close.
  if (!ids.size) return SYNC_OK;
  pendingGameIds = new Set();
  const signal = currentDojoPushSignal();
  const rows = await collectRows(ids);
  if (signal.aborted || !rows.length) return SYNC_OK;
  const chunks = chunkRowsForKeepalive(rows);
  // Dispatched together: on pagehide there is no later turn to send the rest.
  const results = await Promise.all(
    chunks.map((chunk) => pushProgress(chunk, { keepalive: true, signal })),
  );
  if (signal.aborted) return SYNC_OK;
  let failure: SyncResult | null = null;
  results.forEach((result, index) => {
    if (result.ok) return;
    failure ??= result;
    // Retryable / auth: keep that batch pending for a later flush. Poison 4xx
    // would loop forever if re-queued — drop them like the learning-event queue does.
    if (result.retryable || result.status === 401 || result.status === 403) {
      for (const row of chunks[index] ?? []) {
        const gameId = parseModuleId(row.problemId);
        if (gameId) pendingGameIds.add(gameId);
      }
    }
    logSyncFailure('flushPush', result);
  });
  return failure ?? results.at(-1) ?? SYNC_OK;
}

/**
 * Browsers refuse a keepalive request whose body passes 64 KiB, and that budget
 * is shared by every keepalive request the page has in flight (the other stores
 * flush on the same pagehide). One request for a large pending set was refused
 * whole and re-queued whole on every flush, so the flush goes out in small
 * batches: the first ones land even when the whole set would not, and a batch
 * the browser refuses re-queues only its own games.
 */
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
    // +1 for the separating comma (an overestimate for the first row).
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
export async function pushDojoModuleNow(gameId: string): Promise<SyncResult> {
  if (!syncEnabled || !isSyncableDojoGameId(gameId)) return SYNC_OK;
  pendingGameIds.delete(gameId);
  const signal = currentDojoPushSignal();
  const rows = await collectRows([gameId]);
  if (signal.aborted || !rows.length) return SYNC_OK;
  const result = await pushProgress(rows, { signal });
  if (signal.aborted) return SYNC_OK;
  if (!result.ok) {
    if (result.retryable || result.status === 401 || result.status === 403) {
      pendingGameIds.add(gameId);
    }
    logSyncFailure('pushDojoModuleNow', result);
  }
  return result;
}

// Wire the level-complete signal from dojoProgress.ts (see setDojoLevelCompleteListener
// doc comment for why this is a callback registration rather than an import).
setDojoLevelCompleteListener((gameId) => {
  // A Free session's levels are local-only learning data like its notes: tagged,
  // so its sign-out sets them aside and no other account ever pushes them.
  noteLocalLearningWrite();
  if (!syncEnabled) {
    // Suspended between Dojo opens for an already-hydrated account: there is
    // no converge on the next open any more, so queue the game for it instead.
    if (hydratedUserId !== null && isSyncableDojoGameId(gameId)) pendingGameIds.add(gameId);
    return;
  }
  // Immediate push (level complete feeds the Learn streak).
  void pushDojoModuleNow(gameId);
});

// Sign-out / account reset wiped local progress: the next enable must pull again,
// and an enable still in flight belongs to the account that just left — its pull
// must not write that account's rows into the cleared stores.
// The reset also turns sync off, and nothing else re-enables it while the Dojo
// host stays mounted (its enable only re-runs on an auth change), so the clear
// is announced: the host re-enables for whichever account is signed in NOW.
// A converge or level push already awaiting the network would otherwise PUT the
// pre-reset rows (and, on a retryable failure, queue them again). Abort that
// generation of pushes; the replacement controller is what later sync uses.
let clearedEpoch = 0;
const clearedListeners = new Set<() => void>();
let dojoPushController = new AbortController();

function currentDojoPushSignal(): AbortSignal {
  return dojoPushController.signal;
}

function abortDojoPushes(): void {
  dojoPushController.abort();
  dojoPushController = new AbortController();
}

setDojoProgressClearedListener(() => {
  abortDojoPushes();
  resetDojoProgressSync();
  clearedEpoch += 1;
  for (const listener of clearedListeners) listener();
});

/** Bumps each time an account reset clears Dojo progress (see above). */
export function dojoProgressClearedEpoch(): number {
  return clearedEpoch;
}

export function subscribeDojoProgressCleared(listener: () => void): () => void {
  clearedListeners.add(listener);
  return () => clearedListeners.delete(listener);
}

/**
 * Pull server dojo:* rows and merge into local stores. `stale` is checked after
 * the request: a reset while the pull was open means the rows belong to an
 * account that is no longer here, so nothing is written.
 */
async function pullAndMergeDojoProgressInternal(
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
    const store = getDojoProgressStore(gameId);
    const local = store.read();
    const merged = mergeDojoProgress(local, row, mergeIds);
    if (merged !== local) store.write(merged);
  }
  return { result: SYNC_OK, remoteByGameId };
}

export async function pullAndMergeDojoProgress(
  stale: () => boolean = () => false,
): Promise<SyncResult> {
  const { result } = await pullAndMergeDojoProgressInternal(stale);
  return result;
}

function forgetDojoSyncAccount(): void {
  hydratedUserId = null;
  pendingGameIds = new Set();
}

function selectDojoSyncOwner(userId: string | null): void {
  if (targetUserId === userId) return;
  targetUserId = userId;
  syncEnabled = false;
  abortDojoPushes();
  forgetDojoSyncAccount();
}

/**
 * Enable sync when a signed-in (non-anonymous) session exists.
 * Pulls + converge-pushes once per account; later calls for the same account
 * only re-enable pushes and retry anything still pending.
 *
 * `userId` lets a caller that already knows identity (the real app hook, via
 * `useAuth()`) skip this module's own `/api/auth/me` fetch — pass the resolved
 * non-anonymous id, or `null` for a known guest/signed-out session. Omitting the
 * argument entirely (tests, or any caller without identity at hand) falls back to
 * fetching it here, unchanged from before.
 *
 * Several surfaces enable at once (Library, its game cells, a board card, the
 * dialog). A call for the account an untouched enable is already hydrating
 * joins that run, so the account is still pulled once.
 */
export function enableDojoProgressSync(userId?: string | null): Promise<boolean> {
  const running = joinableEnable;
  if (userId && running?.userId === userId && running.generation === generation) {
    return running.promise;
  }
  const promise = runEnableDojoProgressSync(userId);
  if (!userId) return promise;
  const entry = { userId, generation, promise };
  joinableEnable = entry;
  const release = () => {
    if (joinableEnable === entry) joinableEnable = null;
  };
  promise.then(release, release);
  return promise;
}

let joinableEnable: { userId: string; generation: number; promise: Promise<boolean> } | null = null;

async function runEnableDojoProgressSync(userId?: string | null): Promise<boolean> {
  const mine = ++generation;
  const stale = () => mine !== generation;
  if (userId !== undefined) selectDojoSyncOwner(userId);
  // A known guest stays local-only: no health probe for every surface it opens.
  if (userId === null) {
    syncEnabled = false;
    return false;
  }
  const configured = await isPlatformConfigured();
  if (stale()) return false;
  if (!configured) {
    syncEnabled = false;
    return false;
  }
  const resolvedUserId =
    userId === undefined ? ((await fetchSignedInProfile())?.id ?? null) : userId;
  if (stale()) return false;
  if (userId === undefined && resolvedUserId) selectDojoSyncOwner(resolvedUserId);
  if (!resolvedUserId) {
    syncEnabled = false;
    // A known guest / signed-out session: the previous account's sync state
    // must not carry over. (An unresolved /me lookup is not a sign-out.)
    return false;
  }
  if (hydratedUserId !== null && hydratedUserId !== resolvedUserId) forgetDojoSyncAccount();
  syncEnabled = true;
  if (hydratedUserId === resolvedUserId) {
    if (pendingGameIds.size) void flushPush();
    return true;
  }
  const { result: pullResult, remoteByGameId } = await pullAndMergeDojoProgressInternal(stale);
  if (stale()) return false;
  if (!pullResult.ok) {
    // A failed pull is a failed hydrate, same as notes/bookmarks (Learn infra
    // flaw audit item 17): `hydratedUserId` stays unset so the next enable — the
    // next mount, or the retry after this session recovers — pulls again
    // instead of skipping straight to push. Keep sync enabled so later
    // pushes/pulls can recover; do not converge-push on a failed pull (would
    // risk overwriting remote with stale local-only view).
    return true;
  }
  // Converge: push only local progress that is strictly ahead of what the server returned.
  // Levels another account's Free session left here are never this account's;
  // the sign-in's account reset clears them and re-enables a clean converge.
  const owner = localLearningOwner();
  const allRows = owner && owner !== resolvedUserId ? [] : await collectRows();
  const rows = allRows.filter((row) => {
    const gameId = parseModuleId(row.problemId);
    if (gameId && pendingGameIds.has(gameId)) return true;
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
  const signal = currentDojoPushSignal();
  if (signal.aborted) return false;
  // Marked only once the converge is actually sent: a teardown before this
  // point leaves the account unhydrated so the next enable converges again.
  hydratedUserId = resolvedUserId;
  if (rows.length) {
    const pushResult = await pushProgress(rows, { signal });
    // Account reset aborted this push and cleared the rows it captured.
    // Re-queuing them would PUT the wiped progress on the next flush.
    if (signal.aborted) return false;
    if (
      !pushResult.ok &&
      (pushResult.retryable || pushResult.status === 401 || pushResult.status === 403)
    ) {
      // Later flushes only push pending ids, so a failed converge must queue its rows.
      for (const row of rows) {
        const gameId = parseModuleId(row.problemId);
        if (gameId) pendingGameIds.add(gameId);
      }
    }
    logSyncFailure('enableDojoProgressSync.converge', pushResult);
  }
  return true;
}

export function resetDojoProgressSync(): void {
  generation += 1;
  syncEnabled = false;
  targetUserId = null;
  forgetDojoSyncAccount();
}

/**
 * Stop pushing when the Dojo surface unmounts, but keep the hydrated account and
 * any still-pending ids so the next open neither re-pulls nor loses a retry.
 * Invalidates an enable still in flight.
 */
export function suspendDojoProgressSync(): void {
  generation += 1;
  syncEnabled = false;
}

export function flushDojoProgressSync(): void {
  void flushPush();
}
