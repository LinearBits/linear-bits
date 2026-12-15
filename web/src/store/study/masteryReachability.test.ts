// @vitest-environment happy-dom

/**
 * Pins the memorization-gate mastery contract: `mastered` derives from write-
 * side grading (`scheduleReview`, called by run pass / quiz / reflect / deck),
 * which stays open for every tier — no review-SESSION event is required. A
 * free learner therefore still reaches 'mastered' purely by solving while the
 * review READ product is locked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';
import { scheduleReview, srsSnapshot } from '@/store/persistence/srs';
import { resolveLearningState } from '@/domain/learn/completion';
import { toReviewCard } from './index';
import { resetMemorizationGateForTests } from './memorizationGate';

vi.mock('@/platform/api/learningApi', () => ({
  gradeReview: vi.fn(async () => ({ ok: true, status: 200 })),
}));

const DAY = 86_400_000;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-08-01T12:00:00Z'));
  // The gate stays locked for the whole test: mastery must not need it.
  resetMemorizationGateForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('mastery reachability without the memorization entitlement', () => {
  it('reaches mastered from solving-side grading alone', () => {
    const item = staticCatalog.getItem('binary-search');
    expect(item).toBeDefined();

    // Two correct solving passes on separate days — the grades every tier's
    // run/quiz surfaces write. No review session is ever started.
    scheduleReview('binary-search', true);
    vi.setSystemTime(Date.now() + DAY);
    scheduleReview('binary-search', true);

    const card = srsSnapshot().cards['binary-search'];
    expect(card).toBeDefined();
    // Graduated FSRS Review card — exactly what hasSuccessfulScheduledReview needs.
    expect(card?.fsrs?.state).toBe(2);
    expect(card?.reps).toBeGreaterThanOrEqual(2);

    const review = toReviewCard(card);
    expect(review).toBeDefined();
    const state = resolveLearningState(item!, {
      stat: {
        attempts: 2,
        correct: 2,
        mastered: false,
        runPassed: true,
        runPassedVersion: item!.contentVersion,
      },
      ...(review ? { review } : {}),
    });
    expect(state.mastered).toBe(true);
  });
});
