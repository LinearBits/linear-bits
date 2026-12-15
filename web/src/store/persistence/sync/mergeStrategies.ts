import type { ProblemStat, ProgressData, Mistake } from '@/store/persistence/progress';
import type { SrsCard, SrsData } from '@/store/persistence/srs';
import type { ReadingData } from '@/store/persistence/reading';
import type { AssessmentRecord } from '@/store/persistence/assessments';
import type { ActivityData } from '@/store/persistence/activity';

/**
 * Pure merge functions shared by the client sync engine and mirrored by the
 * server's ON CONFLICT clauses (backend/db/queries/learning.sql). Keeping them pure
 * makes them unit-testable and guarantees client and server converge to the same
 * value regardless of push order.
 */

const MAX_MISTAKES = 50;

/** Field-wise monotonic merge — counters never regress; streak follows the later attempt. */
export function mergeStat(a: ProblemStat, b: ProblemStat): ProblemStat {
  const attempts = Math.max(a.attempts, b.attempts);
  const aTs = a.lastAttemptAt ?? 0;
  const bTs = b.lastAttemptAt ?? 0;
  const lastTs = Math.max(aTs, bTs);
  const laterIsB = bTs >= aTs; // ties → remote, mirroring the server's `excluded >= existing`
  const aRunAt =
    a.runPassed === true && a.runPassedVersion ? (a.runPassedAt ?? a.lastAttemptAt ?? 0) : 0;
  const bRunAt =
    b.runPassed === true && b.runPassedVersion ? (b.runPassedAt ?? b.lastAttemptAt ?? 0) : 0;
  const runEvidence = aRunAt === 0 ? (bRunAt === 0 ? undefined : b) : bRunAt >= aRunAt ? b : a;
  return {
    attempts,
    correct: Math.min(Math.max(a.correct, b.correct), attempts),
    streak: laterIsB ? b.streak : a.streak,
    bestStreak: Math.max(a.bestStreak, b.bestStreak),
    mastered: a.mastered || b.mastered,
    ...(runEvidence?.runPassedVersion
      ? {
          runPassed: true,
          runPassedVersion: runEvidence.runPassedVersion,
          ...(runEvidence.runPassedAt ? { runPassedAt: runEvidence.runPassedAt } : {}),
        }
      : {}),
    ...(lastTs > 0 ? { lastAttemptAt: lastTs } : {}),
  };
}

export function mergeProgress(local: ProgressData, remote: ProgressData): ProgressData {
  const stats: Record<string, ProblemStat> = { ...local.stats };
  for (const [id, rstat] of Object.entries(remote.stats)) {
    const lstat = stats[id];
    stats[id] = lstat ? mergeStat(lstat, rstat) : rstat;
  }
  return { stats, mistakes: mergeMistakes(local.mistakes, remote.mistakes) };
}

/** Prefer the mistake with more filled content fields when ids collide. */
function richerMistake(a: Mistake, b: Mistake): Mistake {
  const score = (m: Mistake): number =>
    [m.prompt, m.picked, m.answer, m.problemTitle].filter((s) => s.trim().length > 0).length;
  return score(b) >= score(a) ? { ...a, ...b, id: a.id, problemId: a.problemId || b.problemId } : a;
}

/**
 * Union by id with content updates on collision; fair local/remote interleave so a
 * full local cap cannot drop every remote mistake (and vice versa).
 */
export function mergeMistakes(local: Mistake[], remote: Mistake[]): Mistake[] {
  const byId = new Map<string, Mistake>();
  for (const m of local) byId.set(m.id, m);
  for (const m of remote) {
    const prev = byId.get(m.id);
    byId.set(m.id, prev ? richerMistake(prev, m) : m);
  }

  const out: Mistake[] = [];
  const seen = new Set<string>();
  let i = 0;
  let j = 0;
  while (out.length < MAX_MISTAKES && (i < local.length || j < remote.length)) {
    if (i < local.length) {
      const id = local[i++]!.id;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(byId.get(id)!);
      }
    }
    if (out.length >= MAX_MISTAKES) break;
    if (j < remote.length) {
      const id = remote[j++]!.id;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(byId.get(id)!);
      }
    }
  }
  return out;
}

function fsrsStability(card: SrsCard): number | null {
  const s = card.fsrs?.stability;
  return typeof s === 'number' && Number.isFinite(s) && s > 0 ? s : null;
}

function withPreservedFsrs(winner: SrsCard, other: SrsCard): SrsCard {
  if (winner.fsrs || !other.fsrs) return winner;
  // A blob from a card with fewer reviews is an older schedule. Attaching it
  // to the higher-reps card makes the next grade jump backward.
  if (winner.reps !== other.reps) return winner;
  return { ...winner, fsrs: other.fsrs };
}

/**
 * Prefer higher reps, then richer FSRS stability, then later due (whole-card winner).
 * Mirrors SQL `UpsertReviewCard` on reps; stability tie-break protects against empty
 * `fsrs: {}` blobs wiping a remote card that still has real scheduler state.
 */
export function mergeSrsCard(a: SrsCard, b: SrsCard): SrsCard {
  if (b.reps !== a.reps) {
    const winner = b.reps > a.reps ? b : a;
    const loser = winner === b ? a : b;
    return withPreservedFsrs(winner, loser);
  }
  const aStab = fsrsStability(a);
  const bStab = fsrsStability(b);
  if (aStab != null && bStab == null) return a;
  if (bStab != null && aStab == null) return b;
  if (aStab != null && bStab != null && aStab !== bStab) return bStab > aStab ? b : a;
  const winner = b.due > a.due ? b : a;
  const loser = winner === b ? a : b;
  return withPreservedFsrs(winner, loser);
}

export function mergeSrs(local: SrsData, remote: SrsData): SrsData {
  const cards: Record<string, SrsCard> = { ...local.cards };
  for (const [id, rcard] of Object.entries(remote.cards)) {
    const lcard = cards[id];
    cards[id] = lcard ? mergeSrsCard(lcard, rcard) : rcard;
  }
  return { cards };
}

/** Earliest read_at wins — mirrors UpsertLessonRead ON CONFLICT. */
export function mergeReadings(local: ReadingData, remote: ReadingData): ReadingData {
  const readings: Record<string, number> = { ...(local.readings ?? {}) };
  for (const [id, at] of Object.entries(remote.readings ?? {})) {
    const prev = readings[id];
    readings[id] = prev == null ? at : Math.min(prev, at);
  }
  return { readings };
}

/** Max bestPct/attempts; latch first passedAt — mirrors UpsertAssessmentResult. */
export function mergeAssessmentRecord(a: AssessmentRecord, b: AssessmentRecord): AssessmentRecord {
  return {
    bestPct: Math.max(a.bestPct, b.bestPct),
    attempts: Math.max(a.attempts, b.attempts),
    ...(a.passedAt || b.passedAt
      ? { passedAt: Math.min(a.passedAt ?? Infinity, b.passedAt ?? Infinity) }
      : {}),
  };
}

/** Define the record as an own property, so a prototype-named id cannot poison the map. */
export function setOwnAssessmentRecord(
  results: Record<string, AssessmentRecord>,
  id: string,
  record: AssessmentRecord,
): void {
  Object.defineProperty(results, id, {
    value: record,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

/** Max count per day — mirrors UpsertActivityDay. */
export function mergeActivity(local: ActivityData, remote: ActivityData): ActivityData {
  const days: Record<string, number> = { ...local.days };
  for (const [d, n] of Object.entries(remote.days)) {
    days[d] = Math.max(days[d] ?? 0, n);
  }
  return { days };
}
