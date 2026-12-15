import { describe, expect, it } from 'vitest';
import type { ProgressionSignals } from './xp';
import {
  CERTIFICATION_RULES,
  certificationStandingPercent,
  certificationStatuses,
  requirementProgress,
  requirementTarget,
} from './certifications';

const EMPTY: ProgressionSignals = {
  solvedIds: [],
  reviewReps: {},
  bestDayStreak: 0,
  completedDailyDates: [],
  completedCourseIds: [],
};

function signalsWith(partial: Partial<ProgressionSignals>): ProgressionSignals {
  return { ...EMPTY, ...partial };
}

describe('certification rule catalog', () => {
  it('keeps ids unique and every rule versioned with positive targets', () => {
    const ids = CERTIFICATION_RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of CERTIFICATION_RULES) {
      expect(rule.version).not.toBe('');
      expect(rule.requirements.length).toBeGreaterThan(0);
      for (const requirement of rule.requirements) {
        expect(requirementTarget(requirement)).toBeGreaterThan(0);
      }
    }
  });
});

describe('certificationStatuses', () => {
  it('reports zero standing and no eligibility on empty evidence', () => {
    for (const status of certificationStatuses(EMPTY)) {
      expect(status.eligible).toBe(false);
      expect(status.completion).toBe(0);
      for (const requirement of status.statuses) {
        expect(requirement.progress).toBe(0);
        expect(requirement.met).toBe(false);
      }
    }
  });

  it('marks a certification eligible only when every requirement is met', () => {
    const solved = Array.from({ length: 25 }, (_, i) => `p${i}`);
    const oneShort = certificationStatuses(
      signalsWith({ solvedIds: solved.slice(1), completedCourseIds: ['arrays'] }),
    ).find((status) => status.id === 'dsa-foundations');
    expect(oneShort?.eligible).toBe(false);

    const complete = certificationStatuses(
      signalsWith({ solvedIds: solved, completedCourseIds: ['arrays'] }),
    ).find((status) => status.id === 'dsa-foundations');
    expect(complete?.eligible).toBe(true);
    expect(complete?.completion).toBe(1);
  });

  it('caps requirement progress at the target so surplus evidence cannot exceed 100%', () => {
    const statuses = certificationStatuses(
      signalsWith({ solvedIds: Array.from({ length: 500 }, (_, i) => `p${i}`) }),
    );
    for (const status of statuses) {
      for (const requirement of status.statuses) {
        expect(requirement.progress).toBeLessThanOrEqual(requirement.target);
      }
      expect(status.completion).toBeLessThanOrEqual(1);
    }
  });

  it('sums spaced-review reps across problems', () => {
    const signals = signalsWith({ reviewReps: { a: 40, b: 35, c: 30 } });
    const master = certificationStatuses(signals).find((status) => status.id === 'dsa-master');
    const reviews = master?.statuses.find(
      (requirement) => requirement.requirement.kind === 'review_reps',
    );
    expect(reviews?.met).toBe(true);
    expect(requirementProgress({ kind: 'review_reps', count: 100 }, signals)).toBe(105);
  });
});

describe('certificationStandingPercent', () => {
  it('never rounds an unearned track up to 100%', () => {
    // 99.6% used to render as "100% toward this award" beside a hidden Claim
    // button — the learner was told they were done and given nothing to click.
    expect(certificationStandingPercent(0.996, false)).toBe(99);
    expect(certificationStandingPercent(0.999, false)).toBe(99);
    expect(certificationStandingPercent(1, false)).toBe(99);
  });

  it('says 100% exactly when the award can be claimed', () => {
    expect(certificationStandingPercent(1, true)).toBe(100);
    expect(certificationStandingPercent(0.5, true)).toBe(100);
  });

  it('floors partial progress and never leaks NaN', () => {
    expect(certificationStandingPercent(0.457, false)).toBe(45);
    expect(certificationStandingPercent(0, false)).toBe(0);
    expect(certificationStandingPercent(Number.NaN, false)).toBe(0);
  });
});
