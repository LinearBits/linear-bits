/**
 * The recall log: what happened the last few times this room was rebuilt from
 * memory.
 *
 * Learning state, not a viewing habit — kept apart from studyPrefs on purpose
 * (its header declares that boundary) under its own key. Local-first: this
 * module owns the browser copy, and `studySync` carries it to the account for
 * signed-in learners (see the sync surface at the bottom).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
// Storage goes through `@/store/persistence/storage`, not bare `localStorage`:
// a blocked or full write was swallowed here, so the learner's work silently
// failed to persist with nothing to say so. These helpers record the failure
// for `StorageWriteFailureNotice`. Keys and JSON format are unchanged.
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { keepUnchangedRooms } from './keepUnchangedRooms';
import {
  announceStudyLocalWrite,
  forgetRecallAttemptDeleted,
  markRecallAttemptDeleted,
} from './studySyncLedger';

export const MEMORY_ROOM_RECALL_LOG_KEY = STORAGE_KEYS.MEMORY_ROOM_RECALL_LOG;

/** Per-prompt verdicts in probe order; null = revealed but not graded. */
export type MemoryRoomRecallGrade = 'got' | 'missed';

export type MemoryRoomRecallAttempt = Readonly<{
  /** Epoch millis of the attempt's completion. */
  at: number;
  /** Verdict per probe question, index 0-3. */
  grades: readonly (MemoryRoomRecallGrade | null)[];
}>;

export type MemoryRoomRecallLog = Readonly<Record<string, readonly MemoryRoomRecallAttempt[]>>;
type RecallLog = MemoryRoomRecallLog;
const TEMPORARY_RECALL_LOG_KEY = `${MEMORY_ROOM_RECALL_LOG_KEY}:session`;

/**
 * An attempt as stored: `u` is when it was last written (epoch millis). A
 * session amends its own record under one `at`, so the account sync needs a
 * second clock to tell the amended row from the copy another device still
 * holds. Readers never see it — `readLog` hands out plain attempts.
 */
export type StoredRecallAttempt = MemoryRoomRecallAttempt & Readonly<{ u?: number }>;
type StoredRecallLog = Readonly<Record<string, readonly StoredRecallAttempt[]>>;

/** Attempts kept per room — enough for a streak, small enough to never matter. */
const MAX_ATTEMPTS = 20;
const RECALL_LOG_EVENT = 'linearbits:recall-log-changed';

function readRawTemporaryLog(): string | null {
  try {
    return typeof sessionStorage === 'undefined'
      ? null
      : sessionStorage.getItem(TEMPORARY_RECALL_LOG_KEY);
  } catch {
    return null;
  }
}

function parseRecallLog(raw: string | null): RecallLog {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const log: Record<string, readonly MemoryRoomRecallAttempt[]> = {};
    for (const [rawItemId, attempts] of Object.entries(parsed)) {
      if (!Array.isArray(attempts)) continue;
      const clean = attempts.filter(isAttempt).map(({ at, grades }) => ({ at, grades }));
      if (!clean.length) continue;
      const itemId = canonicalItemId(rawItemId);
      const held = log[itemId];
      log[itemId] = held ? foldAttempts(held, clean) : clean;
    }
    return log;
  } catch {
    return {};
  }
}

function writeTemporaryLog(log: RecallLog): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TEMPORARY_RECALL_LOG_KEY, JSON.stringify(log));
    }
  } catch {
    // Private mode or blocked sessionStorage: ignore gracefully.
  }
}

function clearTemporaryLog(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TEMPORARY_RECALL_LOG_KEY);
    }
  } catch {
    // Nothing to clear.
  }
}

function emit() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(RECALL_LOG_EVENT));
}

onAccountStateCleared(() => {
  clearTemporaryLog();
  emit();
});

function subscribe(listener: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onEvent = () => listener();
  const onStorageEvent = (event: StorageEvent) => {
    if (event.key === MEMORY_ROOM_RECALL_LOG_KEY || event.key === null) listener();
  };
  window.addEventListener(RECALL_LOG_EVENT, onEvent);
  window.addEventListener('storage', onStorageEvent);
  return () => {
    window.removeEventListener(RECALL_LOG_EVENT, onEvent);
    window.removeEventListener('storage', onStorageEvent);
  };
}

function isAttempt(value: unknown): value is MemoryRoomRecallAttempt {
  if (typeof value !== 'object' || value === null) return false;
  const attempt = value as { at?: unknown; grades?: unknown };
  return (
    typeof attempt.at === 'number' &&
    Number.isFinite(attempt.at) &&
    Array.isArray(attempt.grades) &&
    attempt.grades.every((grade) => grade === 'got' || grade === 'missed' || grade === null)
  );
}

/** Garbage in storage must not reach state — normalize on read. */
function readStoredLog(): StoredRecallLog {
  try {
    const raw = readStorageText(MEMORY_ROOM_RECALL_LOG_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const log: Record<string, readonly StoredRecallAttempt[]> = {};
    for (const [rawItemId, attempts] of Object.entries(parsed)) {
      if (!Array.isArray(attempts)) continue;
      const clean = attempts.filter(isAttempt).map((attempt): StoredRecallAttempt => {
        const stamp = (attempt as StoredRecallAttempt).u;
        const row = { at: attempt.at, grades: attempt.grades };
        return typeof stamp === 'number' && Number.isFinite(stamp) ? { ...row, u: stamp } : row;
      });
      if (!clean.length) continue;
      // A legacy alias id folds onto its curated twin, where every reader looks;
      // the next write stores the folded log.
      const itemId = canonicalItemId(rawItemId);
      const held = log[itemId];
      log[itemId] = held ? foldAttempts(held, clean) : clean;
    }
    return log;
  } catch {
    return {};
  }
}

/** One room's attempts from two keys: one record per `at`, the later write wins. */
function foldAttempts(
  held: readonly StoredRecallAttempt[],
  incoming: readonly StoredRecallAttempt[],
): readonly StoredRecallAttempt[] {
  const byAt = new Map<number, StoredRecallAttempt>();
  for (const attempt of [...held, ...incoming]) {
    const current = byAt.get(attempt.at);
    if (!current || (attempt.u ?? attempt.at) >= (current.u ?? current.at)) {
      byAt.set(attempt.at, attempt);
    }
  }
  return [...byAt.values()].sort((a, b) => a.at - b.at).slice(-MAX_ATTEMPTS);
}

function readLog(): RecallLog {
  const log: Record<string, readonly MemoryRoomRecallAttempt[]> = {};
  for (const [itemId, attempts] of Object.entries(readStoredLog())) {
    log[itemId] = attempts.map(({ at, grades }) => ({ at, grades }));
  }
  return log;
}

function writeLog(log: StoredRecallLog): void {
  try {
    writeStorageText(MEMORY_ROOM_RECALL_LOG_KEY, JSON.stringify(log));
  } catch {
    // Private mode or a full store: the attempt simply does not persist.
  }
  emit();
}

export function recallAttemptsFor(itemId: string): readonly MemoryRoomRecallAttempt[] {
  return readLog()[canonicalItemId(itemId)] ?? EMPTY_ATTEMPTS;
}

/**
 * Upsert by start time: a session amends its own record as each prompt is
 * graded, so leaving mid-way loses nothing and never double-counts.
 */
export function recordRecallAttempt(
  rawItemId: string,
  attempt: MemoryRoomRecallAttempt,
  savePersonalization = true,
): void {
  const itemId = canonicalItemId(rawItemId);
  if (!savePersonalization) {
    const temporaryLog = parseRecallLog(readRawTemporaryLog());
    const others = (temporaryLog[itemId] ?? []).filter((held) => held.at !== attempt.at);
    writeTemporaryLog({ ...temporaryLog, [itemId]: [...others, attempt].slice(-MAX_ATTEMPTS) });
    emit();
    return;
  }
  const log = readStoredLog();
  const others = (log[itemId] ?? []).filter((held) => held.at !== attempt.at);
  const stored: StoredRecallAttempt = { at: attempt.at, grades: attempt.grades, u: Date.now() };
  const attempts = [...others, stored].slice(-MAX_ATTEMPTS);
  writeLog({ ...log, [itemId]: attempts });
  // Re-grading a withdrawn session brings its record back under the same `at`.
  forgetRecallAttemptDeleted(itemId, attempt.at);
  announceStudyLocalWrite();
}

/** Withdrawing the last grade of a session withdraws the record with it. */
export function removeRecallAttempt(
  rawItemId: string,
  at: number,
  savePersonalization = true,
): void {
  const itemId = canonicalItemId(rawItemId);
  if (!savePersonalization) {
    const next = { ...parseRecallLog(readRawTemporaryLog()) };
    const attempts = (next[itemId] ?? []).filter((attempt) => attempt.at !== at);
    if (attempts.length) next[itemId] = attempts;
    else delete next[itemId];
    writeTemporaryLog(next);
    emit();
    return;
  }
  const log = readStoredLog();
  const held = log[itemId] ?? [];
  const attempts = held.filter((attempt) => attempt.at !== at);
  const next = { ...log };
  if (attempts.length) next[itemId] = attempts;
  else delete next[itemId];
  writeLog(next);
  if (attempts.length === held.length) return;
  // The withdrawal has to outlive the next pull, or the account hands it back.
  markRecallAttemptDeleted(itemId, at);
  announceStudyLocalWrite();
}

/**
 * Consecutive latest attempts with ALL FOUR prompts graded right. A partial
 * attempt is not "clean" — counting it would let one lucky answer masquerade
 * as a rebuilt room.
 */
export function recallStreak(attempts: readonly MemoryRoomRecallAttempt[]): number {
  let streak = 0;
  for (let index = attempts.length - 1; index >= 0; index -= 1) {
    const { grades } = attempts[index]!;
    if (grades.length < 4 || grades.some((grade) => grade !== 'got')) break;
    streak += 1;
  }
  return streak;
}

const EMPTY_ATTEMPTS: readonly MemoryRoomRecallAttempt[] = [];

const EMPTY_LOG: RecallLog = {};

interface RecallLogCacheState {
  cacheRaw: string | null | undefined;
  cacheParsed: RecallLog;
  tempRaw: string | null | undefined;
  tempParsed: RecallLog;
}

const RECALL_LOG_TOKEN = createRuntimeToken<RecallLogCacheState>('learning/memory-room/recallLog');

function cacheStateOf(runtime: AppRuntime): RecallLogCacheState {
  return runtime.get(RECALL_LOG_TOKEN, (rt) => {
    const state: RecallLogCacheState = {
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

function recallLogCache(runtime: AppRuntime): RecallLog {
  const state = cacheStateOf(runtime);
  let raw: string | null = null;
  try {
    raw = readStorageText(MEMORY_ROOM_RECALL_LOG_KEY);
  } catch {
    raw = null;
  }
  if (raw !== state.cacheRaw) {
    state.cacheRaw = raw;
    state.cacheParsed = keepUnchangedRooms(
      state.cacheParsed,
      { ...parseRecallLog(raw) },
      sameAttempt,
    );
  }
  return state.cacheParsed;
}

function temporaryRecallLogCache(runtime: AppRuntime): RecallLog {
  const state = cacheStateOf(runtime);
  const raw = readRawTemporaryLog();
  if (raw !== state.tempRaw) {
    state.tempRaw = raw;
    state.tempParsed = keepUnchangedRooms(
      state.tempParsed,
      { ...parseRecallLog(raw) },
      sameAttempt,
    );
  }
  return state.tempParsed;
}

function sameAttempt(held: MemoryRoomRecallAttempt, fresh: MemoryRoomRecallAttempt): boolean {
  return (
    held.at === fresh.at &&
    held.grades.length === fresh.grades.length &&
    held.grades.every((grade, index) => grade === fresh.grades[index])
  );
}

export function useRecallAttempts(rawItemId: string): readonly MemoryRoomRecallAttempt[] {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const itemId = canonicalItemId(rawItemId);
  const read = useCallback(
    () =>
      (canSave ? recallLogCache(runtime)[itemId] : temporaryRecallLogCache(runtime)[itemId]) ??
      EMPTY_ATTEMPTS,
    [canSave, itemId, runtime],
  );
  return useSyncExternalStore(subscribe, read, () => EMPTY_ATTEMPTS);
}

/** Every room's attempts as one reactive snapshot — the due queue reads this. */
export function useRecallLog(): MemoryRoomRecallLog {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const read = useCallback(
    () => (canSave ? recallLogCache(runtime) : temporaryRecallLogCache(runtime)),
    [canSave, runtime],
  );
  return useSyncExternalStore(subscribe, read, () => EMPTY_LOG);
}

/** Sync surface: every attempt exactly as stored, write stamps included. */
export function readRecallLogForSync(): Readonly<Record<string, readonly StoredRecallAttempt[]>> {
  return readStoredLog();
}

/**
 * Sync surface: replace the browser copy with a merged or account-held log.
 * Not a learner write — no tombstones and no announce.
 */
export function applyRecallLogFromSync(
  log: Readonly<Record<string, readonly StoredRecallAttempt[]>>,
): void {
  if (Object.keys(log).length === 0) {
    try {
      removeStorageValue(MEMORY_ROOM_RECALL_LOG_KEY);
    } catch {
      // Nothing to clear.
    }
    emit();
    return;
  }
  writeLog(log);
}

/** Test hygiene: clear the log and notify subscribers. */
export function resetMemoryRoomRecallLogForTests(): void {
  try {
    removeStorageValue(MEMORY_ROOM_RECALL_LOG_KEY);
  } catch {
    // Nothing to clear.
  }
  clearTemporaryLog();
  emit();
}
