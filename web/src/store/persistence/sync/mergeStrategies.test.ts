import { describe, expect, it } from 'vitest';
import type { ProblemStat, ProgressData } from '@/store/persistence/progress';
import type { SrsCard, SrsData } from '@/store/persistence/srs';
import type { ReadingData } from '@/store/persistence/reading';
import type { AssessmentData } from '@/store/persistence/assessments';
import type { ActivityData } from '@/store/persistence/activity';
import {
  mergeActivity,
  mergeAssessmentRecord,
  setOwnAssessmentRecord,
  mergeProgress,
  mergeReadings,
  mergeSrs,
  mergeSrsCard,
  mergeStat,
} from './mergeStrategies';

function stat(p: Partial<ProblemStat>): ProblemStat {
  return { attempts: 0, correct: 0, streak: 0, bestStreak: 0, mastered: false, ...p };
}

function card(p: Partial<SrsCard> & { fsrs?: NonNullable<SrsCard['fsrs']> }): SrsCard {
  const { fsrs, ...rest } = p;
  return {
    problemId: 'x',
    due: 0,
    intervalDays: 0,
    reps: 0,
    ...rest,
    ...(fsrs ? { fsrs } : {}),
  };
}

describe('mergeStat', () => {
  it('is field-wise monotonic; streak follows the later attempt', () => {
    const a = stat({ attempts: 3, correct: 2, streak: 1, bestStreak: 2, lastAttemptAt: 1000 });
    const b = stat({
      attempts: 2,
      correct: 1,
      streak: 5,
      bestStreak: 1,
      mastered: true,
      lastAttemptAt: 2000,
    });
    expect(mergeStat(a, b)).toEqual({
      attempts: 3, // greatest
      correct: 2, // min(max(2,1), attempts)
      streak: 5, // b has later lastAttemptAt
      bestStreak: 2, // greatest
      mastered: true, // latches
      lastAttemptAt: 2000, // max
    });
  });

  it('clamps correct to attempts and never un-masters', () => {
    const a = stat({ attempts: 5, correct: 5, mastered: true });
    const b = stat({ attempts: 1, correct: 1, mastered: false });
    const m = mergeStat(a, b);
    expect(m.correct).toBeLessThanOrEqual(m.attempts);
    expect(m.mastered).toBe(true);
  });

  it('keeps the newest versioned canonical-run evidence across devices', () => {
    const older = stat({
      mastered: true,
      runPassed: true,
      runPassedVersion: 'v1',
      runPassedAt: 100,
      lastAttemptAt: 500,
    });
    const newer = stat({
      mastered: true,
      runPassed: true,
      runPassedVersion: 'v2',
      runPassedAt: 200,
      lastAttemptAt: 200,
    });

    expect(mergeStat(older, newer)).toMatchObject({
      runPassed: true,
      runPassedVersion: 'v2',
      runPassedAt: 200,
    });
  });
});

describe('mergeProgress', () => {
  it('merges shared stats, adds remote-only stats, and preserves local mistakes', () => {
    const local: ProgressData = {
      stats: { x: stat({ attempts: 2, bestStreak: 1 }) },
      mistakes: [
        { id: 'm0', problemId: 'x', problemTitle: 'X', prompt: 'p', picked: 'a', answer: 'b' },
      ],
    };
    const remote: ProgressData = {
      stats: { x: stat({ attempts: 5, bestStreak: 3 }), y: stat({ attempts: 1 }) },
      mistakes: [],
    };
    const m = mergeProgress(local, remote);
    expect(m.stats.x?.attempts).toBe(5);
    expect(m.stats.x?.bestStreak).toBe(3);
    expect(m.stats.y?.attempts).toBe(1);
    expect(m.mistakes).toHaveLength(1); // local mistake kept (remote returns none)
  });
});

describe('mergeSrsCard', () => {
  it('higher reps wins over later last_review (mirrors SQL UpsertReviewCard)', () => {
    const older = card({
      reps: 5,
      due: 100,
      fsrs: { last_review: new Date(1_000), stability: 10 } as NonNullable<SrsCard['fsrs']>,
    });
    const newer = card({
      reps: 1,
      due: 50,
      fsrs: { last_review: new Date(2_000), stability: 1 } as NonNullable<SrsCard['fsrs']>,
    });
    expect(mergeSrsCard(older, newer)).toBe(older);
    expect(mergeSrsCard(newer, older)).toBe(older);
  });

  it('higher reps wins', () => {
    expect(mergeSrsCard(card({ reps: 1, due: 100 }), card({ reps: 3, due: 50 })).reps).toBe(3);
    expect(mergeSrsCard(card({ reps: 3, due: 100 }), card({ reps: 1, due: 999 })).reps).toBe(3);
  });

  it('tie on reps → later due', () => {
    expect(mergeSrsCard(card({ reps: 2, due: 100 }), card({ reps: 2, due: 200 })).due).toBe(200);
    expect(mergeSrsCard(card({ reps: 2, due: 300 }), card({ reps: 2, due: 200 })).due).toBe(300);
  });

  it('tie on reps → prefer card with real FSRS stability over empty blob', () => {
    const withFsrs = card({
      reps: 2,
      due: 100,
      fsrs: { last_review: new Date(1_000), stability: 8 } as NonNullable<SrsCard['fsrs']>,
    });
    const emptyFsrs = card({ reps: 2, due: 200 });
    expect(mergeSrsCard(withFsrs, emptyFsrs)).toBe(withFsrs);
    expect(mergeSrsCard(emptyFsrs, withFsrs)).toBe(withFsrs);
  });

  it('does not attach an older FSRS blob to a higher-reps card', () => {
    const rich = card({
      reps: 1,
      due: 50,
      fsrs: { last_review: new Date(1_000), stability: 9 } as NonNullable<SrsCard['fsrs']>,
    });
    const winner = card({ reps: 3, due: 200 });
    expect(mergeSrsCard(rich, winner)).toEqual(winner);
    expect(mergeSrsCard(winner, rich)).toEqual(winner);
  });
});

describe('mergeMistakes (via mergeProgress)', () => {
  it('interleaves remote mistakes when local is already at the cap', () => {
    const localMistakes = Array.from({ length: 50 }, (_, i) => ({
      id: `l${i}`,
      problemId: 'x',
      problemTitle: 'X',
      prompt: 'p',
      picked: 'a',
      answer: 'b',
    }));
    const remoteMistakes = [
      {
        id: 'r0',
        problemId: 'y',
        problemTitle: 'Y',
        prompt: 'remote',
        picked: 'a',
        answer: 'b',
      },
    ];
    const m = mergeProgress(
      { stats: {}, mistakes: localMistakes },
      { stats: {}, mistakes: remoteMistakes },
    );
    expect(m.mistakes).toHaveLength(50);
    expect(m.mistakes.some((item) => item.id === 'r0')).toBe(true);
  });

  it('updates same-id mistake content instead of keeping the first copy forever', () => {
    const local = {
      stats: {},
      mistakes: [
        {
          id: 'm1',
          problemId: 'x',
          problemTitle: 'X',
          prompt: '',
          picked: '',
          answer: '',
        },
      ],
    };
    const remote = {
      stats: {},
      mistakes: [
        {
          id: 'm1',
          problemId: 'x',
          problemTitle: 'Two Sum',
          prompt: 'What?',
          picked: 'A',
          answer: 'B',
        },
      ],
    };
    const m = mergeProgress(local, remote);
    expect(m.mistakes).toEqual([
      {
        id: 'm1',
        problemId: 'x',
        problemTitle: 'Two Sum',
        prompt: 'What?',
        picked: 'A',
        answer: 'B',
      },
    ]);
  });
});

describe('mergeSrs', () => {
  it('unions cards, merging shared ids', () => {
    const local: SrsData = { cards: { x: card({ problemId: 'x', reps: 1, due: 10 }) } };
    const remote: SrsData = {
      cards: {
        x: card({ problemId: 'x', reps: 4, due: 5 }),
        y: card({ problemId: 'y', reps: 2, due: 99 }),
      },
    };
    const m = mergeSrs(local, remote);
    expect(m.cards.x?.reps).toBe(4);
    expect(m.cards.y?.reps).toBe(2);
  });
});

describe('mergeReadings', () => {
  it('keeps the earliest read_at per item', () => {
    const local: ReadingData = { readings: { a: 1000, b: 5000 } };
    const remote: ReadingData = { readings: { a: 2000, c: 3000 } };
    expect(mergeReadings(local, remote)).toEqual({
      readings: { a: 1000, b: 5000, c: 3000 },
    });
  });
});

describe('mergeAssessmentRecord', () => {
  it('takes max bestPct/attempts and latches first passedAt', () => {
    const a = { bestPct: 60, attempts: 2, passedAt: 1000 };
    const b = { bestPct: 80, attempts: 1, passedAt: 2000 };
    expect(mergeAssessmentRecord(a, b)).toEqual({
      bestPct: 80,
      attempts: 2,
      passedAt: 1000,
    });
  });

  it('defines every prototype-named ID as a safe own record', () => {
    const record = { bestPct: 55, attempts: 2 };
    const results: AssessmentData['results'] = {};
    for (const id of ['toString', '__proto__', 'constructor', 'prototype']) {
      setOwnAssessmentRecord(results, id, record);
      expect(Object.hasOwn(results, id)).toBe(true);
      expect(results[id]).toEqual(record);
    }
    expect(Object.getPrototypeOf(results)).toBe(Object.prototype);
  });
});

describe('mergeActivity', () => {
  it('takes max count per day', () => {
    const local: ActivityData = { days: { '2026-01-01': 2, '2026-01-02': 1 } };
    const remote: ActivityData = { days: { '2026-01-01': 5, '2026-01-03': 3 } };
    expect(mergeActivity(local, remote)).toEqual({
      days: { '2026-01-01': 5, '2026-01-02': 1, '2026-01-03': 3 },
    });
  });
});
