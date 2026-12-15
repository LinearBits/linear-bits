import { describe, expect, it } from 'vitest';
import { isItemComplete, resolveLearningState, type LearningItem } from './completion';
import type { ItemStat, ReviewCard } from './ports';

const item = (kind: LearningItem['kind'], over: Partial<LearningItem> = {}): LearningItem => ({
  id: `${kind}-item`,
  kind,
  curriculumRole: kind === 'quiz' ? 'assessment' : kind === 'reading' ? 'core' : 'practice',
  requiredForCompletion: true,
  contentVersion: 'v1',
  ...over,
});

describe('isItemComplete', () => {
  it('only completes a lesson after it is explicitly read', () => {
    expect(isItemComplete(item('reading'), { read: false })).toBe(false);
    expect(isItemComplete(item('reading'), { read: true })).toBe(true);
  });

  it('requires 100% for a checkpoint', () => {
    const checkpoint = item('quiz');
    expect(isItemComplete(checkpoint, { assessment: { attempts: 1, bestPct: 99 } })).toBe(false);
    expect(isItemComplete(checkpoint, { assessment: { attempts: 1, bestPct: 100 } })).toBe(true);
  });

  it('holds every checkpoint to the server-wide 100% mark', () => {
    const checkpoint = item('quiz');
    // A pass latched under a lower authored mark is not course evidence on the server.
    expect(
      isItemComplete(checkpoint, { assessment: { attempts: 1, bestPct: 85, passedAt: 1 } }),
    ).toBe(false);
    expect(
      isItemComplete({ ...checkpoint, passPct: 85 } as LearningItem, {
        assessment: { attempts: 1, bestPct: 85, passedAt: 1 },
      }),
    ).toBe(false);
  });

  it('never completes a checkpoint the account did not grade', () => {
    const passed = { attempts: 1, bestPct: 100, passedAt: 1 };
    expect(isItemComplete(item('quiz'), { assessment: passed })).toBe(true);
    expect(isItemComplete(item('quiz'), { assessment: { ...passed, unverified: true } })).toBe(
      false,
    );
  });

  it('never gates completion on type-along progress', () => {
    expect(isItemComplete(item('reading'), { read: true, typeAlongBestPct: 0 })).toBe(true);
    const runPassed: ItemStat = {
      attempts: 1,
      correct: 1,
      mastered: false,
      runPassed: true,
      runPassedVersion: 'v1',
    };
    expect(isItemComplete(item('problem'), { stat: runPassed, typeAlongBestPct: 0 })).toBe(true);
    const reviewed: ReviewCard = { due: 20, stability: 5, reps: 2, lapses: 0, state: 2 };
    expect(
      resolveLearningState(item('problem'), { stat: runPassed, review: reviewed }).mastered,
    ).toBe(true);
    // Typing along still marks the item started.
    expect(resolveLearningState(item('reading'), { typeAlongBestPct: 0.05 }).status).toBe(
      'in-progress',
    );
  });

  it('completes a problem through a passed Recall Dojo, as the server does, without mastery', () => {
    const state = resolveLearningState(item('problem'), { recallPassed: true });
    expect(state.completed).toBe(true);
    expect(state.mastered).toBe(false);
    expect(state.countsTowardCompletion).toBe(true);
    expect(isItemComplete(item('reading'), { recallPassed: true })).toBe(false);
  });

  it('requires canonical run evidence for new problem completion', () => {
    const conceptualQuizOnly: ItemStat = { attempts: 4, correct: 4, mastered: false };
    const runPassed: ItemStat = {
      ...conceptualQuizOnly,
      runPassed: true,
      runPassedVersion: 'v1',
    };
    expect(isItemComplete(item('problem'), { stat: conceptualQuizOnly })).toBe(false);
    expect(isItemComplete(item('problem'), { stat: runPassed })).toBe(true);
  });

  it('keeps an old mastered record in progress until a current run is verified', () => {
    const oldRecord: ItemStat = { attempts: 3, correct: 3, mastered: true };
    const state = resolveLearningState(item('problem'), { stat: oldRecord });
    expect(state.attempted).toBe(true);
    expect(state.completed).toBe(false);
    expect(state.mastered).toBe(false);
    expect(state.status).toBe('in-progress');
    expect(
      resolveLearningState(item('problem'), {
        stat: { attempts: 0, correct: 0, mastered: true },
      }).status,
    ).toBe('not-started');
  });

  it('only grants problem mastery after completion and a successful scheduled review', () => {
    const stat: ItemStat = {
      attempts: 1,
      correct: 1,
      mastered: true,
      runPassed: true,
      runPassedVersion: 'v1',
    };
    const firstScheduling: ReviewCard = { due: 10, stability: 2, reps: 1 };
    const reviewed: ReviewCard = { due: 20, stability: 5, reps: 2, lapses: 0, state: 2 };
    expect(resolveLearningState(item('problem'), { stat, review: firstScheduling }).mastered).toBe(
      false,
    );
    expect(resolveLearningState(item('problem'), { stat, review: reviewed }).mastered).toBe(true);
  });

  it('does not grant mastery after Again-only Learning reviews', () => {
    const stat: ItemStat = {
      attempts: 2,
      correct: 0,
      mastered: false,
      runPassed: true,
      runPassedVersion: 'v1',
    };
    const againOnly: ReviewCard = {
      due: 20,
      stability: 0.4,
      reps: 2,
      lapses: 0,
      state: 1, // Learning
    };
    expect(resolveLearningState(item('problem'), { stat, review: againOnly }).mastered).toBe(false);
  });

  it('does not complete a problem with a run from an older content version', () => {
    const stale: ItemStat = {
      attempts: 3,
      correct: 3,
      mastered: true,
      runPassed: true,
      runPassedVersion: 'v1',
    };
    const state = resolveLearningState(item('problem', { contentVersion: 'v2' }), { stat: stale });
    expect(state.completed).toBe(false);
    expect(state.mastered).toBe(false);
  });

  it('never gives optional references completion credit', () => {
    const reference = item('problem', {
      curriculumRole: 'reference',
      requiredForCompletion: false,
    });
    const state = resolveLearningState(reference, {
      stat: {
        attempts: 1,
        correct: 1,
        mastered: false,
        runPassed: true,
        runPassedVersion: 'v1',
      },
    });
    expect(state.completed).toBe(true);
    expect(state.countsTowardCompletion).toBe(false);
  });
});
