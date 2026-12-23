import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { mergeMistakes, mergeProgress } from '@/store/persistence/sync/mergeStrategies';
import { pullMistakes, pullProgress } from '@/platform';
import { logActivityToday } from './activity';
import { learningEventQueueScope } from './learningEventQueue';
import { readStorageJson, writeStorageJson, type StorageKey } from './storage';
import { addPendingIncrement, pushWithIncrements } from './progressIncrements';
import {
  attemptRowToMistake,
  emptyStat,
  isMistake,
  isMemoryHouseProblemId,
  isProblemStat,
  isProgressShape,
  newMistakeId,
  normalizeProblemId,
  normalizeStat,
  progressRowsToStats,
  progressStatsToRows,
  putStat,
  reportLockedProgressDropAsPending,
  sameStat,
  statFor,
  type Mistake,
  type ProblemStat,
  type ProgressData,
  type StoredProgress,
} from './progressModel';

export {
  progressRowsToStats,
  progressStatsToRows,
  reportLockedProgressDropAsPending,
  statFor,
  type Mistake,
  type ProblemStat,
  type ProgressData,
};

const KEY = STORAGE_KEYS.PROGRESS;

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
  const added = new Set(add);
  const next = [...readSuppressedMistakes().filter((id) => !added.has(id)), ...add];
  writeStorageJson(suppressedKey(), next.slice(-MAX_SUPPRESSED_MISTAKES));
}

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

const progressSync = createServerSync<ProgressData>({
  key: KEY,
  hydratePriority: 0,
  empty: { stats: {}, mistakes: [] },
  pull: async (): Promise<ProgressData | null> => {
    const [pulled, mistakePull] = await Promise.all([pullProgress(), pullMistakes()]);
    if (!pulled.ok) return null;
    if (!mistakePull.ok) return null;
    const suppressed = new Set(readSuppressedMistakes());
    const mistakes = (mistakePull.data ?? [])
      .map(attemptRowToMistake)
      .filter((m): m is Mistake => m != null)
      .filter((m) => !suppressed.has(m.id))
      .slice(0, 50);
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
          mastered: true,
          runPassed: true,
          runPassedVersion: version,
          runPassedAt: passedAt,
          lastAttemptAt: passedAt,
        },
      },
    };
  });
  return newlyLatched;
}

export function logMistake(m: Omit<Mistake, 'id'>): void {
  const problemId = normalizeProblemId(m.problemId);
  if (!problemId) return;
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

export function resolveMistake(id: string): void {
  const key = id.trim();
  if (!key) return;
  suppressMistakes([key]);
  store.update((data) => ({
    ...data,
    mistakes: data.mistakes.filter((m) => m.id !== key),
  }));
}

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

export function useProgress(): ProgressData {
  return store.use();
}

const selectStats = (data: ProgressData): Record<string, ProblemStat> => data.stats;

export function useProgressStats(): Record<string, ProblemStat> {
  return store.useSelector(selectStats);
}

export function useProgressMistakes(): Mistake[] {
  return store.useSelector((data) => data.mistakes);
}

export function progressSnapshot(): ProgressData {
  return store.get();
}

export function useProblemStat(problemId: string): ProblemStat {
  return store.useSelector((d) => statFor(d, problemId), sameStat);
}

export function useProblemStreak(problemId: string): number {
  return store.useSelector((d) => statFor(d, problemId).streak);
}
