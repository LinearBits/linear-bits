import { describe, expect, it } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { ProgressData, SrsData } from '@/store/persistence';
import { computeReadinessPillars, computeRetentionCurve, computeSkillRadar } from './analyticsData';

function deck(dues: Record<string, number>): SrsData {
  return {
    cards: Object.fromEntries(
      Object.entries(dues).map(([id, due]) => [
        id,
        { problemId: id, due, intervalDays: 3, reps: 1 },
      ]),
    ),
  };
}

describe('computeRetentionCurve due counts', () => {
  it('keeps due counts without inventing a retention curve before a graded review', () => {
    const now = new Date(2026, 9, 20, 9).getTime();
    const srs = deck({ 'new-card': now });
    srs.cards['new-card']!.reps = 0;
    expect(computeRetentionCurve(srs, now)).toEqual({
      dueToday: 1,
      dueThisWeek: 1,
      points: [],
      stabilityScore: null,
    });
    expect(computeRetentionCurve(undefined, now).stabilityScore).toBeNull();
  });

  it('counts calendar days, not a rolling 24-hour window', () => {
    const now = new Date(2026, 9, 20, 9, 0).getTime();
    const curve = computeRetentionCurve(
      deck({
        overdue: new Date(2026, 9, 19, 12, 0).getTime(),
        tonight: new Date(2026, 9, 20, 22, 0).getTime(),
        // Inside now + 24h, but tomorrow on the learner's calendar.
        tomorrowMorning: new Date(2026, 9, 21, 8, 0).getTime(),
        sixDaysOut: new Date(2026, 9, 26, 20, 0).getTime(),
        // Inside now + 7 days, but past the last calendar day of the week.
        sevenDaysOut: new Date(2026, 9, 27, 8, 0).getTime(),
      }),
      now,
    );
    expect(curve.dueToday).toBe(2);
    expect(curve.dueThisWeek).toBe(4);
  });
});

describe('computeReadinessPillars', () => {
  it('scores only what was measured and never invents pacing or code quality', () => {
    const progress = {
      stats: { 'two-sum': { attempts: 1, correct: 0 } },
    } as unknown as ProgressData;

    const { pillars, overallScore, tier } = computeReadinessPillars(progress);

    const byName = Object.fromEntries(pillars.map((pillar) => [pillar.name, pillar]));
    expect(byName['Concept Accuracy']?.score).toBe(0);
    expect(byName['Mastery Coverage']?.score).toBe(0);
    expect(byName['Pacing & Speed']).toMatchObject({ score: null, rating: 'Not enough data' });
    expect(byName['Code Cleanliness']).toMatchObject({ score: null, rating: 'Not enough data' });
    expect(overallScore).toBe(0);
    expect(tier).toBe('Apprentice');
  });

  it('reports no overall score before any attempt', () => {
    const { pillars, overallScore, tier } = computeReadinessPillars({
      stats: {},
    } as unknown as ProgressData);
    expect(pillars.every((pillar) => pillar.score === null)).toBe(true);
    expect(overallScore).toBeNull();
    expect(tier).toBe('Not started');
  });

  it('credits canonical runPassed solutions with zero quiz attempts in readiness pillars and skill radar', () => {
    const progress = {
      stats: {
        'two-sum': { attempts: 0, correct: 0, runPassed: true, mastered: true },
      },
    } as unknown as ProgressData;
    const { pillars, overallScore } = computeReadinessPillars(progress);
    const byName = Object.fromEntries(pillars.map((pillar) => [pillar.name, pillar]));
    expect(byName['Concept Accuracy']?.score).toBe(100);
    expect(byName['Mastery Coverage']?.score).toBe(100);
    expect(overallScore).toBe(100);

    const catalog = {
      items: [{ id: 'two-sum', pluginId: 'two-sum', tags: ['array', 'two-pointer'] }],
    } as unknown as Catalog;
    const radar = computeSkillRadar(catalog, progress);
    const arraysAxis = radar.find((axis) => axis.axis === 'Arrays & Strings');
    expect(arraysAxis?.learnerScore).toBe(100);
  });

  it('places problems on axes by whole tag, and counts problems only', () => {
    const progress = {
      stats: {
        'linked-list-cycle': { attempts: 2, correct: 2 },
        'course-schedule': { attempts: 2, correct: 1 },
        'arrays-lesson': { attempts: 4, correct: 4 },
      },
    } as unknown as ProgressData;
    const catalog = {
      items: [
        // `memory-room` is not memoization; `topological-sort` is not binary search.
        { id: 'linked-list-cycle', pluginId: 'p1', tags: ['two-pointers', 'memory-room'] },
        { id: 'course-schedule', pluginId: 'p2', tags: ['graphs', 'topological-sort'] },
        { id: 'arrays-lesson', tags: ['arrays'] },
      ],
    } as unknown as Catalog;
    const score = Object.fromEntries(
      computeSkillRadar(catalog, progress).map((axis) => [axis.axis, axis.learnerScore]),
    );
    expect(score['Arrays & Strings']).toBe(100);
    expect(score['Dynamic Prog.']).toBe(0);
    expect(score['Graphs & Trees']).toBe(50);
    expect(score['Binary Search']).toBe(0);
  });

  it('keeps the bit and traversal tags the substring patterns used to catch', () => {
    const progress = {
      stats: {
        'subsets-bitmask': { attempts: 1, correct: 1 },
        'walk-tree': { attempts: 1, correct: 1 },
      },
    } as unknown as ProgressData;
    const catalog = {
      items: [
        // Catalog problems tagged only this way had no axis at all.
        { id: 'subsets-bitmask', pluginId: 'p1', tags: ['backtracking', 'bitmask'] },
        { id: 'walk-tree', pluginId: 'p2', tags: ['tree-traversal'] },
      ],
    } as unknown as Catalog;
    const score = Object.fromEntries(
      computeSkillRadar(catalog, progress).map((axis) => [axis.axis, axis.learnerScore]),
    );
    expect(score['Math & Bitwise']).toBe(100);
    expect(score['Graphs & Trees']).toBe(100);
  });
});
