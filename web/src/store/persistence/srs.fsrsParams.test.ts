import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generatorParameters } from 'ts-fsrs';

vi.mock('@/platform/api/learningApi', () => ({
  gradeReview: vi.fn(async () => ({ ok: true, status: 200 })),
  pushReviews: vi.fn(async () => ({ ok: true, retryable: false, status: 200, code: 'synced' })),
}));

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});

describe('local FSRS scheduling', () => {
  it('uses canonical defaults across accounts without requesting optimizer weights', async () => {
    const [{ setSyncActive }, { setLearningEventQueueScope }, { scheduleReview }] =
      await Promise.all([
        import('@/store/persistence/sync/syncSession'),
        import('@/store/persistence/learningEventQueue'),
        import('./srs'),
      ]);
    const defaultStability = generatorParameters().w[2];
    setSyncActive(true);
    setLearningEventQueueScope('user-a');
    expect(scheduleReview('p1', true).fsrs?.stability).toBe(defaultStability);

    setLearningEventQueueScope('user-b');
    expect(scheduleReview('p2', true).fsrs?.stability).toBe(defaultStability);
    setSyncActive(false);
  });
});
