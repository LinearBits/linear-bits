/**
 * The Leitner boxes over the recall log: how firmly each graded room is held.
 *
 * A readout, not the schedule. When a room comes back is its item's FSRS card,
 * which a fully graded recall grades (see `recallReview`); the house's due
 * queue reads that card, so rooms and problems share one due count.
 *
 * Derived, never stored. The box is a reading of the attempts already in
 * `recallGrades`, recomputed on demand — a second persisted copy would drift
 * from the log the moment a grade was withdrawn. The cost of deriving is that
 * the log keeps only the last twenty attempts per room, so a room with a
 * longer history replays from box one over its suffix; the boxes cap at six,
 * both trajectories converge within a handful of clean attempts, and a
 * scheduling nudge a day or two early is the safe direction to err.
 *
 * Only a FULLY graded attempt moves a box — all four prompts answered. Clean
 * promotes, any miss demotes. A half-graded session is not evidence either
 * way (the same boundary `recallStreak` draws), and crucially it must not
 * reschedule the room mid-session: the first missed prompt would otherwise
 * yank the room out of the due queue with three prompts still open.
 */
import type { MemoryRoomRecallAttempt } from './recallGrades';

/** Review intervals in days, by box. A clean attempt climbs, a miss steps down. */
export const MEMORY_ROOM_LEITNER_INTERVALS_DAYS: readonly number[] = [1, 2, 3, 5, 8, 13];

export type MemoryRoomLeitnerState = Readonly<{
  /** 1-based box; higher is better known, and waits longer. */
  box: number;
  /** Days box `box` waits between reviews. */
  intervalDays: number;
  /** Epoch millis of the attempt that last moved (or held) the box. */
  reviewedAt: number;
}>;

function isScored(attempt: MemoryRoomRecallAttempt): boolean {
  return attempt.grades.length >= 4 && attempt.grades.every((grade) => grade !== null);
}

/**
 * Replay the log into a box, or null for a room recall has never fully
 * graded — an ungraded room has no schedule, not an overdue one.
 */
export function leitnerStateFor(
  attempts: readonly MemoryRoomRecallAttempt[],
): MemoryRoomLeitnerState | null {
  // The log is append-ordered by session, but an amended session moves to the
  // tail — replay strictly by time so a late edit cannot reorder history.
  const scored = attempts
    .filter(isScored)
    .slice()
    .sort((a, b) => a.at - b.at);
  if (!scored.length) return null;
  let box = 1;
  for (const attempt of scored) {
    const clean = attempt.grades.every((grade) => grade === 'got');
    box = Math.min(MEMORY_ROOM_LEITNER_INTERVALS_DAYS.length, Math.max(1, box + (clean ? 1 : -1)));
  }
  const last = scored[scored.length - 1]!;
  return { box, intervalDays: MEMORY_ROOM_LEITNER_INTERVALS_DAYS[box - 1]!, reviewedAt: last.at };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(at: number): number {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * Local calendar days from `at` to `now`. Every "days ago" and "due in" reading
 * uses this, so labels and the schedule agree across midnight; the rounding
 * absorbs the odd-length days a DST switch leaves between two local midnights.
 */
export function localDaysBetween(at: number, now: number): number {
  return Math.round((startOfLocalDay(now) - startOfLocalDay(at)) / DAY_MS);
}

/** Local calendar days, so a recall just before midnight is still "today". */
export function recallAgo(at: number, now = Date.now()): string {
  const days = localDaysBetween(at, now);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} d ago`;
}

/**
 * Whole local days until the room comes due; zero or negative means due
 * today. Day-granular on purpose: a room graded at 11pm with a one-day
 * interval is due any time tomorrow, not at 11pm sharp. The rounding absorbs
 * the odd-length days a DST switch leaves between two local midnights.
 */
export function leitnerDaysUntilDue(state: MemoryRoomLeitnerState, now: number): number {
  return state.intervalDays - localDaysBetween(state.reviewedAt, now);
}
