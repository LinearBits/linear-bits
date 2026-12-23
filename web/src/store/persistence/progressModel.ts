import type { SyncResult } from '@/lib/network/syncResult';
import { mergeStat } from '@/store/persistence/sync/mergeStrategies';
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { AttemptRow, ProblemProgressRow } from '@/platform';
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

const EMPTY: Readonly<ProblemStat> = Object.freeze({
  attempts: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  mastered: false,
});

export function emptyStat(): ProblemStat {
  return { ...EMPTY };
}

export function normalizeProblemId(problemId: string): string | null {
  const id = trimToNull(problemId);
  return id ? canonicalItemId(id) : null;
}

export function putStat(stats: Record<string, ProblemStat>, id: string, stat: ProblemStat): void {
  const existing = stats[id];
  stats[id] = existing ? mergeStat(existing, stat) : stat;
}

export function isMemoryHouseProblemId(problemId: string): boolean {
  return problemId.startsWith('memory-house:') || problemId.startsWith('dojo:');
}

export function normalizeStat(stat: ProblemStat): ProblemStat {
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

export function isProblemStat(value: unknown): value is ProblemStat {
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

export function isMistake(value: unknown): value is Mistake {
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

export type StoredProgress = { stats: Record<string, unknown>; mistakes: unknown[] };

export function isProgressShape(value: unknown): value is StoredProgress {
  const candidate = value as Partial<ProgressData>;
  if (!candidate || typeof candidate !== 'object') return false;
  return (
    !!candidate.stats && typeof candidate.stats === 'object' && Array.isArray(candidate.mistakes)
  );
}

export function newMistakeId(): string {
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `m-${unique}`;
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

export function attemptRowToMistake(row: AttemptRow): Mistake | null {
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

export function statFor(d: Pick<ProgressData, 'stats'>, problemId: string): ProblemStat {
  const id = normalizeProblemId(problemId);
  const stat = id ? d.stats?.[id] : undefined;
  return stat ? stat : emptyStat();
}

export function sameStat(a: ProblemStat, b: ProblemStat): boolean {
  if (a === b) return true;
  const keys = Object.keys(a) as Array<keyof ProblemStat>;
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}
