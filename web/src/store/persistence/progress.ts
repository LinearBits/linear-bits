import { STORAGE_KEYS } from '@/store/storageKeys';
import type { SyncResult } from '@/lib/network/syncResult';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { mergeMistakes, mergeProgress, mergeStat } from '@/store/persistence/sync/mergeStrategies';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { pullMistakes, pullProgress, type AttemptRow, type ProblemProgressRow } from '@/platform';
import { logActivityToday } from './activity';
import { learningEventQueueScope } from './learningEventQueue';
import { readStorageJson, writeStorageJson, type StorageKey } from './storage';
import { addPendingIncrement, pushWithIncrements } from './progressIncrements';
import { isRecord } from '@/lib/utils/isRecord';
import { clampedIsoDate, nonNegativeInt } from './normalize';
import { trimToNull } from '@/lib/utils/trimToNull';

export interface ProblemStat {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  mastered: boolean;
  /** Successful independent run against every canonical testcase. */
  runPassed?: boolean;
  runPassedVersion?: string;
  runPassedAt?: number;
  /** Epoch ms of the most recent attempt — drives the server-side streak merge. */
  lastAttemptAt?: number;
}

export interface Mistake {
  id: string;
  problemId: string;
  problemTitle: string;
  prompt: string;
  picked: string;
  answer: string;
}

export interface ProgressData {
  stats: Record<string, ProblemStat>;
  mistakes: Mistake[];
}

const KEY = STORAGE_KEYS.PROGRESS;
const EMPTY: Readonly<ProblemStat> = Object.freeze({
  attempts: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  mastered: false,
});

function emptyStat(): ProblemStat {
  return { ...EMPTY };
}

function normalizeProblemId(problemId: string): string | null {
  const id = trimToNull(problemId);
  return id ? canonicalItemId(id) : null;
}

/** Legacy and curated keys collapse to one id; their stats merge instead of one winning. */
function putStat(stats: Record<string, ProblemStat>, id: string, stat: ProblemStat): void {
  const existing = stats[id];
  stats[id] = existing ? mergeStat(existing, stat) : stat;
}

/** Never mirror-pushed: memory-house:* (retired loci; recall syncs via memory-room-study) and dojo:* (useDojoProgressSync). */
function isMemoryHouseProblemId(problemId: string): boolean {
  return problemId.startsWith('memory-house:') || problemId.startsWith('dojo:');
}

function normalizeStat(stat: ProblemStat): ProblemStat {
  const attempts = nonNegativeInt(stat.attempts);
  const correct = Math.min(nonNegativeInt(stat.correct), attempts);
  const streak = Math.min(nonNegativeInt(stat.streak), attempts);
  const lastAttemptAt =
    typeof stat.lastAttemptAt === 'number' &&
    Number.isFinite(stat.lastAttemptAt) &&
    stat.lastAttemptAt > 0
      ? Math.round(stat.lastAttemptAt)
      : undefined;
  const runPassedVersion =
    stat.runPassed === true && typeof stat.runPassedVersion === 'string'
      ? stat.runPassedVersion.trim().slice(0, 80)
      : '';
  const runPassed = stat.runPassed === true && runPassedVersion.length > 0;
  const runPassedAt =
    runPassed &&
    typeof stat.runPassedAt === 'number' &&
    Number.isFinite(stat.runPassedAt) &&
    stat.runPassedAt > 0
      ? Math.round(stat.runPassedAt)
      : runPassed
        ? lastAttemptAt
        : undefined;
  return {
    attempts,
    correct,
    streak,
    bestStreak: Math.min(attempts, Math.max(nonNegativeInt(stat.bestStreak), streak)),
    mastered: Boolean(stat.mastered),
    ...(runPassed ? { runPassed: true, runPassedVersion } : {}),
    ...(runPassedAt !== undefined ? { runPassedAt } : {}),
    ...(lastAttemptAt !== undefined ? { lastAttemptAt } : {}),
  };
}

function isProblemStat(value: unknown): value is ProblemStat {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ProblemStat>;
  return (
    typeof candidate.attempts === 'number' &&
    typeof candidate.correct === 'number' &&
    typeof candidate.streak === 'number' &&
    typeof candidate.bestStreak === 'number' &&
    typeof candidate.mastered === 'boolean'
  );
}

function isMistake(value: unknown): value is Mistake {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Mistake>;
  return (
    typeof item.id === 'string' &&
    typeof item.problemId === 'string' &&
    typeof item.problemTitle === 'string' &&
    typeof item.prompt === 'string' &&
    typeof item.picked === 'string' &&
    typeof item.answer === 'string'
  );
}

/**
 * The envelope only. Rows are checked one by one in `load`: rejecting the whole
 * blob for one malformed row loaded an empty store, and the next attempt then
 * saved `{one stat}` over every other problem's progress.
 */
type StoredProgress = { stats: Record<string, unknown>; mistakes: unknown[] };

function isProgressShape(value: unknown): value is StoredProgress {
  const candidate = value as Partial<ProgressData>;
  if (!candidate || typeof candidate !== 'object') return false;
  return (
    !!candidate.stats && typeof candidate.stats === 'object' && Array.isArray(candidate.mistakes)
  );
}

/**
 * Unique, never a sequence over the current list: after Clear the list is empty,
 * so a derived seq restarted at m0 and collided with the persisted Resolved ids —
 * the next pull then filtered the new mistakes out.
 */
function newMistakeId(): string {
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `m-${unique}`;
}

function load(): ProgressData {
  const data = readStorageJson<StoredProgress>(KEY, { stats: {}, mistakes: [] }, isProgressShape);
  const stats: Record<string, ProblemStat> = {};
  for (const [rawId, stat] of Object.entries(data.stats)) {
    const id = normalizeProblemId(rawId);
    if (id && isProblemStat(stat)) putStat(stats, id, normalizeStat(stat));
  }
  return {
    stats,
    mistakes: data.mistakes.filter(isMistake).flatMap((m) => {
      const id = normalizeProblemId(m.id);
      const problemId = normalizeProblemId(m.problemId);
      return id && problemId ? [{ ...m, id, problemId }] : [];
    }),
  };
}

export function progressStatsToRows(stats: Record<string, ProblemStat>): ProblemProgressRow[] {
  const now = new Date().toISOString();
  return Object.entries(stats).flatMap(([problemId, raw]) => {
    const id = normalizeProblemId(problemId);
    if (!id || isMemoryHouseProblemId(id)) return [];
    const s = normalizeStat(raw);
    return [
      {
        problemId: id,
        attempts: s.attempts,
        correct: s.correct,
        streak: s.streak,
        bestStreak: s.bestStreak,
        mastered: s.mastered,
        ...(s.runPassed === true ? { runPassed: true } : {}),
        ...(s.runPassed === true && s.runPassedVersion
          ? { runPassedVersion: s.runPassedVersion }
          : {}),
        ...(s.runPassed === true && s.runPassedAt
          ? { runPassedAt: clampedIsoDate(s.runPassedAt) }
          : {}),
        updatedAt: now,
        ...(s.lastAttemptAt ? { lastAttemptAt: clampedIsoDate(s.lastAttemptAt) } : {}),
      },
    ];
  });
}

export function progressRowsToStats(rows: ProblemProgressRow[]): Record<string, ProblemStat> {
  const stats: Record<string, ProblemStat> = {};
  for (const r of rows) {
    const id = normalizeProblemId(r.problemId);
    if (!id || isMemoryHouseProblemId(id)) continue;
    const parsedTs = r.lastAttemptAt ? Date.parse(r.lastAttemptAt) : NaN;
    const parsedRunTs = r.runPassedAt ? Date.parse(r.runPassedAt) : NaN;
    putStat(
      stats,
      id,
      normalizeStat({
        attempts: r.attempts,
        correct: r.correct,
        streak: r.streak,
        bestStreak: r.bestStreak,
        mastered: r.mastered,
        ...(r.runPassed === true ? { runPassed: true } : {}),
        ...(r.runPassed === true && r.runPassedVersion
          ? { runPassedVersion: r.runPassedVersion }
          : {}),
        ...(Number.isFinite(parsedRunTs) ? { runPassedAt: parsedRunTs } : {}),
        ...(Number.isFinite(parsedTs) ? { lastAttemptAt: parsedTs } : {}),
      }),
    );
  }
  return stats;
}

/**
 * Ids the learner has resolved or cleared.
 *
 * Mistakes are derived from `problem_attempts`, which the server never deletes —
 * so "Resolved" only removed the row from the local store and the very next
 * hydrate pulled it straight back. There is no DELETE endpoint to tombstone
 * against (unlike notes), so suppression is local and persistent.
 *
 * Scoped to the learning-event profile so one account's resolutions cannot hide
 * another account's mistakes on a shared browser, and bounded so a learner who
 * clears the log for years cannot grow the key without limit.
 */
const MAX_SUPPRESSED_MISTAKES = 2000;

function suppressedKeyFor(scope: string): StorageKey {
  return `${KEY}:resolved:${scope}` as StorageKey;
}

function suppressedKey(): StorageKey {
  return suppressedKeyFor(learningEventQueueScope());
}

function readSuppressedMistakesAt(scope: string): string[] {
  const raw = readStorageJson<unknown>(suppressedKeyFor(scope), []);
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

function readSuppressedMistakes(): string[] {
  return readSuppressedMistakesAt(learningEventQueueScope());
}

function suppressMistakes(ids: readonly string[]): void {
  const add = ids.map((id) => id.trim()).filter(Boolean);
  if (!add.length) return;
  // Newest last, so the oldest resolutions age out first when the cap bites.
  // Set membership, not `includes`: clearing the log passes every mistake id at
  // once against a list capped at 2000, which is a 2000 x N scan.
  const added = new Set(add);
  const next = [...readSuppressedMistakes().filter((id) => !added.has(id)), ...add];
  writeStorageJson(suppressedKey(), next.slice(-MAX_SUPPRESSED_MISTAKES));
}

/**
 * Carry this-device Resolved ids from a guest scope into the signed-in account.
 * Suppressions are keyed by profile; leaving them behind makes hydrate resurrect
 * the log the learner just cleared.
 */
export function transferSuppressedMistakes(
  fromScope: string | null | undefined,
  toScope: string | null | undefined,
): void {
  const from = typeof fromScope === 'string' ? fromScope.trim() : '';
  const to = typeof toScope === 'string' ? toScope.trim() : '';
  if (!from || !to || from === to) return;
  const fromIds = readSuppressedMistakesAt(from);
  if (!fromIds.length) return;
  const toIds = readSuppressedMistakesAt(to);
  const carried = new Set(fromIds);
  const next = [...toIds.filter((id) => !carried.has(id)), ...fromIds];
  writeStorageJson(suppressedKeyFor(to), next.slice(-MAX_SUPPRESSED_MISTAKES));
  const landed = new Set(readSuppressedMistakesAt(to));
  if (fromIds.every((id) => landed.has(id))) {
    writeStorageJson(suppressedKeyFor(from), []);
  }
}

/**
 * Map a server attempt row into the local mistake-log shape (best-effort from `detail`).
 *
 * `/api/progress/mistakes` returns every incorrect `problem_attempts` row, and
 * the only attempts this client writes are `learning_event` rows whose `detail`
 * is `{ learningEvent: … }` — none of the fields below. Mapping those anyway
 * produced a mistake log of blank prompts with the problem id standing in for
 * the title, which then replaced the real local log on hydrate. Rows that carry
 * no reviewable content are not mistakes we can render, so they are dropped.
 */
function attemptRowToMistake(row: AttemptRow): Mistake | null {
  const problemId = normalizeProblemId(row.problemId);
  const id = normalizeProblemId(row.id);
  if (!problemId || !id || row.correct) return null;
  if (row.kind === 'learning_event') return null;
  const detail = isRecord(row.detail) ? row.detail : {};
  const str = (key: string): string => {
    const value = detail[key];
    return typeof value === 'string' ? value : '';
  };
  const prompt = str('prompt');
  const picked = str('picked');
  const answer = str('answer');
  if (!prompt && !picked && !answer) return null;
  return {
    id,
    problemId,
    problemTitle: str('problemTitle') || problemId,
    prompt,
    picked,
    answer,
  };
}

// Server sync: stats round-trip to /api/progress; mistakes hydrate via /api/progress/mistakes
// and merge with the local list (empty/null remote mistakes preserve local).
const progressSync = createServerSync<ProgressData>({
  key: KEY,
  hydratePriority: 0,
  empty: { stats: {}, mistakes: [] },
  pull: async (): Promise<ProgressData | null> => {
    // The two GETs are independent, so neither waits a round trip on the other.
    // This briefly takes a fourth slot past the hydrate pool's concurrency of 3.
    const [pulled, mistakePull] = await Promise.all([pullProgress(), pullMistakes()]);
    // Transport/HTTP failure — leave local store alone (null = unavailable).
    if (!pulled.ok) return null;
    // Mistakes are secondary but returning [] would wipe local on hydrateReplace.
    // Abort the whole pull so createServerSync keeps the existing local store.
    if (!mistakePull.ok) return null;
    const suppressed = new Set(readSuppressedMistakes());
    const mistakes = (mistakePull.data ?? [])
      .map(attemptRowToMistake)
      .filter((m): m is Mistake => m != null)
      // Resolved/Cleared is a local decision the server has no row for, so it
      // has to be re-applied to every pull or the control is purely cosmetic.
      .filter((m) => !suppressed.has(m.id))
      .slice(0, 50);
    // The mistake log is written locally and never pushed (stats are), so the
    // server list is normally empty. hydrateReplace applies this result as-is
    // once the stats push is acked, which wiped the local log on every reload.
    // Carry the local log through; sign-out/account switch empties the store
    // before this runs, so it cannot leak across accounts.
    const local: Mistake[] = (store.get() as ProgressData).mistakes.filter(
      (m) => !suppressed.has(m.id),
    );
    return {
      stats: progressRowsToStats(pulled.data ?? []),
      mistakes: mergeMistakes(local, mistakes),
    };
  },
  push: (data, opts) =>
    pushWithIncrements(progressStatsToRows(data.stats), opts, reportLockedProgressDropAsPending),
  merge: mergeProgress,
});

/**
 * handlePutProgress drops a row for a currently-locked problem and still
 * answers 200 with only the rows it actually stored. Treating that ack as
 * complete cleared the unpushed marker, so the next hydrateReplace pulled
 * handleGetProgress's own locked-filtered list and replaced this device's
 * copy — the practice on the locked problem was gone with no way back once it
 * unlocked. Reporting the gap as a retryable failure instead keeps the
 * marker armed, so hydrateReplace merges (not replaces) until a push after
 * the problem unlocks finally lands every row. See Learn infra flaw audit
 * item 45.
 */
/**
 * The server keeps the streak of whichever side attempted last, not the larger
 * one, so a lower stored streak only means "clamped" when this push's attempt
 * time won. A later attempt elsewhere (another device, a server-stamped run)
 * keeps its own streak for good, and counting that as short retried the whole
 * map forever and held sign-out on a flush that could never land.
 */
function pushedStreakWins(row: ProblemProgressRow, ack: ProblemProgressRow): boolean {
  if (!row.lastAttemptAt || !ack.lastAttemptAt) return false;
  const pushed = Date.parse(row.lastAttemptAt);
  const stored = Date.parse(ack.lastAttemptAt);
  return Number.isFinite(pushed) && Number.isFinite(stored) && pushed >= stored;
}

export function reportLockedProgressDropAsPending(
  pushedRows: ProblemProgressRow[],
  result: SyncResult,
): SyncResult {
  if (!result.ok || pushedRows.length === 0) return result;
  const ack = isRecord(result.value) ? result.value : undefined;
  const stored = Array.isArray(ack?.problems) ? (ack.problems as ProblemProgressRow[]) : undefined;
  if (!stored) return result;
  const storedById = new Map<string, ProblemProgressRow>();
  for (const row of stored) {
    const id = normalizeProblemId(row.problemId);
    if (id) storedById.set(id, row);
  }
  const droppedAsLocked = pushedRows.some((row) => !storedById.has(row.problemId));
  if (droppedAsLocked) {
    return { ok: false, retryable: true, status: result.status, code: 'locked_rows_pending' };
  }
  // Soft-latch stores at most stored+1 and still answers 200. Treating that as
  // a full ack cleared the unpushed marker, and the next hydrate replaced the
  // real local counters with the clamped row. Keep pushing until the stored
  // counters catch the values this device sent.
  const countersShort = pushedRows.some((row) => {
    const ack = storedById.get(row.problemId);
    if (!ack) return false;
    return (
      ack.attempts < row.attempts ||
      ack.correct < row.correct ||
      (ack.streak < row.streak && pushedStreakWins(row, ack)) ||
      ack.bestStreak < row.bestStreak
    );
  });
  if (!countersShort) return result;
  return { ok: false, retryable: true, status: result.status, code: 'counters_short_pending' };
}

const store = createSyncStore<ProgressData>(KEY, load, progressSync.save);
progressSync.attach(store);

export function recordAttempt(problemId: string, correct: boolean): void {
  const id = normalizeProblemId(problemId);
  if (!id) return;
  logActivityToday();
  if (!isMemoryHouseProblemId(id)) addPendingIncrement(id, correct);
  store.update((data) => {
    const prev = data.stats[id] ?? emptyStat();
    const streak = correct ? prev.streak + 1 : 0;
    const stat: ProblemStat = {
      attempts: prev.attempts + 1,
      correct: prev.correct + (correct ? 1 : 0),
      streak,
      bestStreak: Math.max(prev.bestStreak, streak),
      // Conceptual quiz streaks are practice evidence, not completion/mastery.
      // `mastered` remains the legacy server-compatible completion latch and is
      // only raised by a canonical run.
      mastered: prev.mastered,
      ...(prev.runPassed === true ? { runPassed: true } : {}),
      ...(prev.runPassed === true && prev.runPassedVersion
        ? { runPassedVersion: prev.runPassedVersion }
        : {}),
      ...(prev.runPassed === true && prev.runPassedAt ? { runPassedAt: prev.runPassedAt } : {}),
      lastAttemptAt: Date.now(),
    };
    return { ...data, stats: { ...data.stats, [id]: stat } };
  });
}

export function setMastered(problemId: string, mastered: boolean): void {
  const id = normalizeProblemId(problemId);
  if (!id) return;
  store.update((data) => {
    const prev = data.stats[id] ?? emptyStat();
    return { ...data, stats: { ...data.stats, [id]: { ...prev, mastered } } };
  });
}

/**
 * Latch canonical-run completion; a later failing run never erases earned evidence.
 *
 * Returns true only when this call newly latched the pass. Callers hang one-shot
 * side effects off that (seeding the review card), so a learner who re-runs a
 * solved problem does not re-grade an existing FSRS card on every green run.
 */
export function recordRunPassed(problemId: string, contentVersion: string): boolean {
  const id = normalizeProblemId(problemId);
  const version = contentVersion.trim().slice(0, 80);
  if (!id || !version) return false;
  logActivityToday();
  const passedAt = Date.now();
  let newlyLatched = false;
  store.update((data) => {
    const prev = data.stats[id] ?? emptyStat();
    if (prev.runPassed && prev.runPassedVersion === version) return data;
    newlyLatched = true;
    return {
      ...data,
      stats: {
        ...data.stats,
        [id]: {
          ...prev,
          // Preserve completion on servers that have not added run-evidence
          // columns yet; the canonical resolver never treats this latch alone
          // as problem mastery.
          mastered: true,
          runPassed: true,
          runPassedVersion: version,
          runPassedAt: passedAt,
          lastAttemptAt: passedAt,
        },
      },
    };
  });
  // This latch is local Practice continuity only. Durable run_passed/mastered
  // evidence must come from a trusted runner through the profile-bound HMAC
  // endpoint; a browser cannot attest its own result.
  return newlyLatched;
}

export function logMistake(m: Omit<Mistake, 'id'>): void {
  const problemId = normalizeProblemId(m.problemId);
  if (!problemId) return;
  // keep the most recent 50.
  store.update((data) => {
    const entry: Mistake = { ...m, problemId, id: newMistakeId() };
    return { ...data, mistakes: [entry, ...data.mistakes].slice(0, 50) };
  });
}

export function clearMistakes(): void {
  store.update((data) => {
    suppressMistakes(data.mistakes.map((m) => m.id));
    return { ...data, mistakes: [] };
  });
}

/** Drop a single mistake from the review log (Resolved). */
export function resolveMistake(id: string): void {
  const key = id.trim();
  if (!key) return;
  suppressMistakes([key]);
  store.update((data) => ({
    ...data,
    mistakes: data.mistakes.filter((m) => m.id !== key),
  }));
}

/** Clear mistakes for one problem only — never wipes the global log. */
export function clearMistakesForProblem(problemId: string): void {
  const id = normalizeProblemId(problemId);
  if (!id) return;
  store.update((data) => {
    suppressMistakes(data.mistakes.filter((m) => m.problemId === id).map((m) => m.id));
    return {
      ...data,
      mistakes: data.mistakes.filter((m) => m.problemId !== id),
    };
  });
}

export function resetProgress(): void {
  store.set({ stats: {}, mistakes: [] });
}

/** The whole blob. Prefer a slice hook below unless both stats and mistakes are read. */
export function useProgress(): ProgressData {
  return store.use();
}

const selectStats = (data: ProgressData): Record<string, ProblemStat> => data.stats;

/** Just the per-problem stats. Mistake writes keep this map's identity, so readers skip them. */
export function useProgressStats(): Record<string, ProblemStat> {
  return store.useSelector(selectStats);
}

/**
 * Just the mistake log. Stat writes spread `...data` and keep this array's
 * identity, so readers skip re-rendering on every run/stat update.
 */
export function useProgressMistakes(): Mistake[] {
  return store.useSelector((data) => data.mistakes);
}

/** Non-reactive snapshot for imperative callers (e.g. session generation). */
export function progressSnapshot(): ProgressData {
  return store.get();
}

export function statFor(d: Pick<ProgressData, 'stats'>, problemId: string): ProblemStat {
  const id = normalizeProblemId(problemId);
  const stat = id ? d.stats?.[id] : undefined;
  return stat ? stat : emptyStat();
}

function sameStat(a: ProblemStat, b: ProblemStat): boolean {
  if (a === b) return true;
  const keys = Object.keys(a) as Array<keyof ProblemStat>;
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/**
 * One problem's stat, compared field by field: writes to other problems, and a
 * cross-tab reload that re-parses an unchanged entry, leave the reader asleep.
 */
export function useProblemStat(problemId: string): ProblemStat {
  return store.useSelector((d) => statFor(d, problemId), sameStat);
}

/** One problem's current streak — re-renders only when that number changes. */
export function useProblemStreak(problemId: string): number {
  return store.useSelector((d) => statFor(d, problemId).streak);
}
