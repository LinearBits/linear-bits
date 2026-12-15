/**
 * SuperMemo SM-2 spaced repetition interval calculator and batch submission builder.
 */

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface SM2Item {
  repetition: number;
  intervalDays: number;
  easeFactor: number;
  dueDate: number; // Unix timestamp in ms
}

export const INITIAL_SM2_ITEM: SM2Item = {
  repetition: 0,
  intervalDays: 0,
  easeFactor: 2.5,
  dueDate: 0,
};

/**
 * Calculates the next review interval using SuperMemo SM-2.
 * - Minimum ease factor clamped to 1.3
 * - Resets repetition to 0 on 'again'
 * - Increments interval based on EF on success
 */
export function calculateSM2(item: SM2Item, rating: ReviewRating, now = Date.now()): SM2Item {
  let { repetition, intervalDays, easeFactor } = item;
  const ratingScore = rating === 'again' ? 1 : rating === 'hard' ? 3 : rating === 'good' ? 4 : 5;

  if (ratingScore >= 3) {
    if (repetition === 0) {
      intervalDays = 1;
    } else if (repetition === 1) {
      intervalDays = rating === 'hard' ? 3 : 6;
    } else {
      const modifier = rating === 'hard' ? 1.15 : rating === 'easy' ? 1.3 : 1.0;
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * modifier));
    }
    repetition += 1;
  } else {
    repetition = 0;
    intervalDays = 1;
  }

  // SM-2 Ease Factor formula: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  const newEF = easeFactor + (0.1 - (5 - ratingScore) * (0.08 + (5 - ratingScore) * 0.02));
  easeFactor = Math.max(1.3, Number(newEF.toFixed(2)));

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const dueDate = now + intervalDays * ONE_DAY_MS;

  return {
    repetition,
    intervalDays,
    easeFactor,
    dueDate,
  };
}

export interface ReviewSessionOutcome {
  cardId: string;
  rating: ReviewRating;
  timeSpentMs: number;
  nextDueDate: number;
}

export interface ReviewSessionSummary {
  totalReviewed: number;
  correctCount: number;
  xpEarned: number;
  streakIncremented: boolean;
  outcomes: ReviewSessionOutcome[];
}

/**
 * Batches individual card outcomes into a single submission payload,
 * calculating total XP and session stats to minimize network requests.
 */
export function buildSessionBatchPayload(
  outcomes: ReviewSessionOutcome[],
  baseXpPerCard = 10,
): ReviewSessionSummary {
  const correctCount = outcomes.filter((o) => o.rating === 'good' || o.rating === 'easy').length;
  const xpEarned = outcomes.reduce((sum, o) => {
    const bonus = o.rating === 'easy' ? 5 : o.rating === 'good' ? 2 : 0;
    return sum + baseXpPerCard + bonus;
  }, 0);

  return {
    totalReviewed: outcomes.length,
    correctCount,
    xpEarned,
    streakIncremented: outcomes.length > 0,
    outcomes,
  };
}
