/**
 * The drill log: how the rooms held up under the three drills.
 *
 * Learning state, sharing the boundary `recallGrades` draws — kept out of
 * `studyPrefs`, which is viewing habits. One store for all three drills rather
 * than three, because they are the same kind of evidence (a timed attempt with
 * a result against one room) and three stores would mean three quota budgets
 * to reason about instead of one.
 *
 *  - `dots`  — place the cue on the plate; score is 1 minus the normalised
 *              miss distance, averaged over the round's cues.
 *  - `pairs` — two rooms that are easily confused; score is the hit rate.
 *  - `blitz` — name the turn against the clock; ONE ROW PER ROOM swept, not
 *              one per sweep, so a weak room is visible whichever drill found
 *              it. The sweep's own summary rides the reserved house id.
 *
 * Distinct from the recall log on purpose: recall is the room rebuilt from
 * memory in full, and its four verdicts drive the Leitner boxes. A drill is a
 * narrower probe and must not reschedule anything.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
// Storage goes through `@/store/persistence/storage`, not bare `localStorage`:
// a blocked or full write was swallowed here, so the learner's work silently
// failed to persist with nothing to say so. These helpers record the failure
// for `StorageWriteFailureNotice`. Keys and JSON format are unchanged.
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { keepUnchangedRooms } from './keepUnchangedRooms';
import { announceStudyLocalWrite } from './studySyncLedger';

export const MEMORY_ROOM_DRILL_SCORES_KEY = STORAGE_KEYS.MEMORY_ROOM_DRILL_SCORES;

export type MemoryRoomDrillKind = 'dots' | 'pairs' | 'blitz';

/**
 * The id a whole-house result is filed under. Not a real item id, and
 * deliberately shaped so it cannot collide with one.
 */
export const MEMORY_ROOM_HOUSE_SCORE_ID = '__house__';

export type MemoryRoomDrillScore = Readonly<{
  /** Epoch millis the attempt finished. */
  at: number;
  kind: MemoryRoomDrillKind;
  /** 0–1. Fraction right, or 1 minus the normalised miss for a placement. */
  score: number;
  /** Prompts in the attempt — a 1-of-1 and a 9-of-10 are not the same evidence. */
  rounds: number;
  /** Elapsed milliseconds, for the drills that are timed. */
  ms?: number | undefined;
}>;

type DrillLog = Readonly<Record<string, readonly MemoryRoomDrillScore[]>>;
const TEMPORARY_DRILL_SCORES_KEY = `${MEMORY_ROOM_DRILL_SCORES_KEY}:session`;

/** Attempts kept per room — enough to read a trend, small enough to never matter. */
const MAX_SCORES = 20;
/**
 * Rooms kept at all. The house is ~381 doors; the cap is the backstop for a
 * store that would otherwise only ever grow, and it evicts the LEAST RECENTLY
 * scored room rather than whichever key happened to be written first.
 */
const MAX_ROOMS = 400;

const DRILL_KINDS = new Set<string>(['dots', 'pairs', 'blitz']);
const DRILL_SCORES_EVENT = 'linearbits:drill-scores-changed';

function readRawTemporaryLog(): string | null {
  try {
    return typeof sessionStorage === 'undefined'
      ? null
      : sessionStorage.getItem(TEMPORARY_DRILL_SCORES_KEY);
  } catch {
    return null;
  }
}

function parseLog(raw: string | null): DrillLog {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const log: Record<string, readonly MemoryRoomDrillScore[]> = {};
  for (const [rawItemId, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue;
    const scores = value.filter(isScore);
    if (!scores.length) continue;
    // A legacy alias id folds onto its curated twin, where every reader looks;
    // the next write stores the folded log.
    const itemId = canonicalItemId(rawItemId);
    const held = log[itemId];
    log[itemId] = (held ? foldScores(held, scores) : scores).slice(-MAX_SCORES);
  }
  return log;
}

function readTemporaryLog(): DrillLog {
  return parseLog(readRawTemporaryLog());
}

function writeTemporaryLog(log: DrillLog): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TEMPORARY_DRILL_SCORES_KEY, JSON.stringify(log));
    }
  } catch {
    // Private mode or blocked sessionStorage: ignore gracefully.
  }
}

function clearTemporaryLog(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TEMPORARY_DRILL_SCORES_KEY);
    }
  } catch {
    // Nothing to clear.
  }
}

function emit() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(DRILL_SCORES_EVENT));
}

onAccountStateCleared(() => {
  clearTemporaryLog();
  emit();
});

function subscribe(listener: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onEvent = () => listener();
  const onStorageEvent = (event: StorageEvent) => {
    if (event.key === MEMORY_ROOM_DRILL_SCORES_KEY || event.key === null) listener();
  };
  window.addEventListener(DRILL_SCORES_EVENT, onEvent);
  window.addEventListener('storage', onStorageEvent);
  return () => {
    window.removeEventListener(DRILL_SCORES_EVENT, onEvent);
    window.removeEventListener('storage', onStorageEvent);
  };
}

function isScore(value: unknown): value is MemoryRoomDrillScore {
  if (typeof value !== 'object' || value === null) return false;
  const score = value as { at?: unknown; kind?: unknown; score?: unknown; rounds?: unknown };
  return (
    typeof score.at === 'number' &&
    Number.isFinite(score.at) &&
    typeof score.kind === 'string' &&
    DRILL_KINDS.has(score.kind) &&
    typeof score.score === 'number' &&
    Number.isFinite(score.score) &&
    typeof score.rounds === 'number' &&
    Number.isFinite(score.rounds)
  );
}

/** Garbage in storage must not reach state — normalize on read. */
function readLog(): DrillLog {
  try {
    return parseLog(readStorageText(MEMORY_ROOM_DRILL_SCORES_KEY));
  } catch {
    return {};
  }
}

/** One room's scores from two keys, in time order, without a score twice. */
function foldScores(
  held: readonly MemoryRoomDrillScore[],
  incoming: readonly MemoryRoomDrillScore[],
): MemoryRoomDrillScore[] {
  const byKey = new Map<string, MemoryRoomDrillScore>();
  for (const score of [...held, ...incoming]) byKey.set(`${score.at}:${score.kind}`, score);
  return [...byKey.values()].sort((a, b) => a.at - b.at);
}

function writeLog(log: DrillLog): void {
  try {
    writeStorageText(MEMORY_ROOM_DRILL_SCORES_KEY, JSON.stringify(log));
  } catch {
    // Private mode or a full quota: the drill still ran, it is just not
    // remembered. Losing a score is not worth breaking the drill over.
  }
  emit();
}

/** Most recent first. */
export function drillScoresFor(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): readonly MemoryRoomDrillScore[] {
  const log = drillLogCache(runtime);
  return log[canonicalItemId(itemId)] ?? EMPTY_SCORES;
}

/**
 * Evict by last-scored time, never by insertion order: a room drilled every
 * day is the last one that should fall out because it was first written.
 */
function evict(log: Record<string, readonly MemoryRoomDrillScore[]>): void {
  const ids = Object.keys(log);
  if (ids.length <= MAX_ROOMS) return;
  const lastAt = (id: string) => log[id]?.[log[id]!.length - 1]?.at ?? 0;
  const doomed = ids.sort((a, b) => lastAt(a) - lastAt(b)).slice(0, ids.length - MAX_ROOMS);
  for (const id of doomed) delete log[id];
}

export function recordDrillScore(
  rawItemId: string,
  score: MemoryRoomDrillScore,
  savePersonalization = true,
): void {
  if (!rawItemId) return;
  const itemId = canonicalItemId(rawItemId);
  const log = { ...(savePersonalization ? readLog() : readTemporaryLog()) };
  const kept = [...(log[itemId] ?? []), score].slice(-MAX_SCORES);
  log[itemId] = kept;
  evict(log);
  if (savePersonalization) {
    writeLog(log);
    announceStudyLocalWrite();
  } else {
    writeTemporaryLog(log);
    emit();
  }
}

/** The best score seen for one drill on one room, or null if it never ran. */
export function bestDrillScore(
  scores: readonly MemoryRoomDrillScore[],
  kind: MemoryRoomDrillKind,
): MemoryRoomDrillScore | null {
  let best: MemoryRoomDrillScore | null = null;
  for (const score of scores) {
    if (score.kind !== kind) continue;
    if (!best || score.score > best.score) best = score;
  }
  return best;
}

/**
 * How shaky a room looks, 0 (solid) to 1 (never held up) — or null when
 * nothing has probed it. Averaged over the last few attempts of any kind, so
 * one bad night does not condemn a room and one lucky round does not clear it.
 */
export function drillWeakness(scores: readonly MemoryRoomDrillScore[]): number | null {
  const recent = scores.slice(-5);
  if (!recent.length) return null;
  const total = recent.reduce((sum, score) => sum + score.score, 0);
  return 1 - total / recent.length;
}

const EMPTY_SCORES: readonly MemoryRoomDrillScore[] = [];
const EMPTY_LOG: DrillLog = {};

interface DrillLogCacheState {
  cacheRaw: string | null | undefined;
  cacheParsed: DrillLog;
  tempRaw: string | null | undefined;
  tempParsed: DrillLog;
}

const DRILL_LOG_TOKEN = createRuntimeToken<DrillLogCacheState>('learning/memory-room/drillScores');

function cacheStateOf(runtime: AppRuntime): DrillLogCacheState {
  return runtime.get(DRILL_LOG_TOKEN, (rt) => {
    const state: DrillLogCacheState = {
      cacheRaw: undefined,
      cacheParsed: EMPTY_LOG,
      tempRaw: undefined,
      tempParsed: EMPTY_LOG,
    };
    onAccountDeparture(rt, () => {
      state.cacheRaw = undefined;
      state.cacheParsed = EMPTY_LOG;
      state.tempRaw = undefined;
      state.tempParsed = EMPTY_LOG;
      clearTemporaryLog();
      emit();
    });
    return state;
  });
}

function drillLogCache(runtime: AppRuntime): DrillLog {
  const state = cacheStateOf(runtime);
  let raw: string | null = null;
  try {
    raw = readStorageText(MEMORY_ROOM_DRILL_SCORES_KEY);
  } catch {
    raw = null;
  }
  if (raw !== state.cacheRaw) {
    state.cacheRaw = raw;
    state.cacheParsed = keepUnchangedRooms(state.cacheParsed, { ...parseLog(raw) }, sameScore);
  }
  return state.cacheParsed;
}

function temporaryDrillLogCache(runtime: AppRuntime): DrillLog {
  const state = cacheStateOf(runtime);
  const raw = readRawTemporaryLog();
  if (raw !== state.tempRaw) {
    state.tempRaw = raw;
    state.tempParsed = keepUnchangedRooms(state.tempParsed, { ...parseLog(raw) }, sameScore);
  }
  return state.tempParsed;
}

function sameScore(held: MemoryRoomDrillScore, fresh: MemoryRoomDrillScore): boolean {
  return (
    held.at === fresh.at &&
    held.kind === fresh.kind &&
    held.score === fresh.score &&
    held.rounds === fresh.rounds &&
    held.ms === fresh.ms
  );
}

export function useDrillScores(rawItemId: string): readonly MemoryRoomDrillScore[] {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const itemId = canonicalItemId(rawItemId);
  const read = useCallback(
    () =>
      (canSave ? drillLogCache(runtime)[itemId] : temporaryDrillLogCache(runtime)[itemId]) ??
      EMPTY_SCORES,
    [canSave, itemId, runtime],
  );
  return useSyncExternalStore(subscribe, read, () => EMPTY_SCORES);
}

/** The whole log, for the surfaces that rank rooms against each other. */
export function useDrillLog(): DrillLog {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const read = useCallback(
    () => (canSave ? drillLogCache(runtime) : temporaryDrillLogCache(runtime)),
    [canSave, runtime],
  );
  return useSyncExternalStore(subscribe, read, () => EMPTY_LOG);
}

/** Sync surface: the whole log as stored. */
export function readDrillLogForSync(): Readonly<Record<string, readonly MemoryRoomDrillScore[]>> {
  return readLog();
}

/**
 * Sync surface: replace the browser copy with a merged or account-held log.
 * Not a learner write — no announce, and no room eviction: the account's rooms
 * are not this device's to drop.
 */
export function applyDrillLogFromSync(
  log: Readonly<Record<string, readonly MemoryRoomDrillScore[]>>,
): void {
  if (Object.keys(log).length === 0) {
    try {
      removeStorageValue(MEMORY_ROOM_DRILL_SCORES_KEY);
    } catch {
      // Nothing to clear.
    }
    emit();
    return;
  }
  writeLog(log);
}

/** Test hygiene: clear the log and notify subscribers. */
export function resetMemoryRoomDrillScoresForTests(): void {
  try {
    removeStorageValue(MEMORY_ROOM_DRILL_SCORES_KEY);
  } catch {
    // Nothing to clear.
  }
  clearTemporaryLog();
  emit();
}
