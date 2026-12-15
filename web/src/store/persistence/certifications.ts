import type { ProgressionSignals } from './xp';
import type { CertificationEvidence } from '@linearbits/shared/api/credentialsApi';
import { countLabel } from '@/lib/utils/plural';

/**
 * Certification rules, derived — not stored.
 *
 * Like badges (`achievements.ts`), a certification is a set of thresholds over
 * the learner's durable evidence (`ProgressionSignals`), so client-side status
 * needs no store, no sync and no sign-out cleanup. Unlike badges, an earned
 * certification is a credential: the server owns the award. What this module
 * computes is the learner's *standing* toward each certification for display;
 * only a server-side evaluation of the same rules may mint one.
 *
 * The rule catalog is mirrored in the backend at
 * `backend/internal/domains/learning/certifications/rules.go`, and
 * `certifications.parity.test.ts` compares the two field by field.
 * Every rule carries a `version`; the two catalogs must agree per version, and
 * a rule change is a new version — never an in-place edit — so an already
 * earned certification keeps naming the rules it was earned under.
 */

export type CertificationRequirement =
  /** Pass every canonical test (or reach mastered) on N distinct problems. */
  | { kind: 'problems_solved'; count: number }
  /** Finish every required item in N courses. */
  | { kind: 'courses_completed'; count: number }
  /** Study N days in a row (best streak, not current). */
  | { kind: 'day_streak'; days: number }
  /** Finish N daily challenges. */
  | { kind: 'daily_challenges'; count: number }
  /** Complete N spaced-review repetitions across all problems. */
  | { kind: 'review_reps'; count: number };

export interface CertificationDefinition {
  id: string;
  title: string;
  description: string;
  /** Rule-catalog version this definition belongs to (bump on any rule change). */
  version: string;
  /** All requirements must be met (AND) — there are no optional tracks. */
  requirements: readonly CertificationRequirement[];
}

export interface RequirementStatus {
  requirement: CertificationRequirement;
  /** Human-readable requirement line, e.g. "Solve 25 problems". */
  label: string;
  /** Qualifying evidence so far, capped at `target`. */
  progress: number;
  target: number;
  met: boolean;
}

export interface CertificationStatus extends CertificationDefinition {
  revoked?: boolean;
  requirements: readonly CertificationRequirement[];
  statuses: RequirementStatus[];
  /** Every requirement met — locally estimated; the server mints the credential. */
  eligible: boolean;
  /** Mean of per-requirement completion ratios, 0..1. */
  completion: number;
}

const CERTIFICATION_RULES_VERSION = '2026.08';

export const CERTIFICATION_RULES: readonly CertificationDefinition[] = [
  {
    id: 'dsa-foundations',
    title: 'DSA Foundations',
    description:
      'Core data structures and algorithms: consistent solves and a first completed course.',
    version: CERTIFICATION_RULES_VERSION,
    requirements: [
      { kind: 'problems_solved', count: 25 },
      { kind: 'courses_completed', count: 1 },
    ],
  },
  {
    id: 'dsa-practitioner',
    title: 'DSA Practitioner',
    description:
      'Sustained practice across the catalog: broad solving, several courses, and a weekly habit.',
    version: CERTIFICATION_RULES_VERSION,
    requirements: [
      { kind: 'problems_solved', count: 100 },
      { kind: 'courses_completed', count: 3 },
      { kind: 'day_streak', days: 7 },
      { kind: 'daily_challenges', count: 10 },
    ],
  },
  {
    id: 'dsa-master',
    title: 'DSA Master',
    description:
      'Interview-ready mastery: deep catalog coverage, long-term retention, and a durable streak.',
    version: CERTIFICATION_RULES_VERSION,
    requirements: [
      { kind: 'problems_solved', count: 250 },
      { kind: 'courses_completed', count: 6 },
      { kind: 'day_streak', days: 30 },
      { kind: 'review_reps', count: 100 },
    ],
  },
];

/**
 * Whole-percent standing for a track the learner has NOT yet earned.
 *
 * `Math.round` reported 99.6% as "100%" while the award was still locked and the
 * Claim button hidden — three surfaces did this independently. Not-eligible
 * caps at 99: the only thing allowed to say 100% is an award you can claim.
 */
export function certificationStandingPercent(completion: number, eligible: boolean): number {
  if (eligible) return 100;
  if (!Number.isFinite(completion) || completion <= 0) return 0;
  return Math.min(99, Math.floor(completion * 100));
}

export function requirementTarget(requirement: CertificationRequirement): number {
  return requirement.kind === 'day_streak' ? requirement.days : requirement.count;
}

function requirementLabel(requirement: CertificationRequirement): string {
  switch (requirement.kind) {
    case 'problems_solved':
      return requirement.count === 1 ? 'Solve a problem' : `Solve ${requirement.count} problems`;
    case 'courses_completed':
      return requirement.count === 1
        ? 'Complete a course'
        : `Complete ${countLabel(requirement.count, 'course')}`;
    case 'day_streak':
      return `Study ${requirement.days} days in a row`;
    case 'daily_challenges':
      return `Finish ${requirement.count} daily challenges`;
    case 'review_reps':
      return `Complete ${requirement.count} spaced reviews`;
  }
}

export function requirementProgress(
  requirement: CertificationRequirement,
  signals: ProgressionSignals,
): number {
  switch (requirement.kind) {
    case 'problems_solved':
      return signals.solvedIds.length;
    case 'courses_completed':
      return signals.completedCourseIds.length;
    case 'day_streak':
      return signals.bestDayStreak;
    case 'daily_challenges':
      return signals.completedDailyDates.length;
    case 'review_reps':
      return Object.values(signals.reviewReps).reduce((sum, reps) => sum + reps, 0);
  }
}

/** Standing toward every certification, in catalog order. */
export function certificationStatuses(
  signals: ProgressionSignals,
  definitions: readonly CertificationDefinition[] = CERTIFICATION_RULES,
  evidence?: CertificationEvidence,
): CertificationStatus[] {
  return definitions.map((definition) => {
    const statuses = definition.requirements.map((requirement): RequirementStatus => {
      const target = requirementTarget(requirement);
      const raw = evidence?.[requirement.kind] ?? requirementProgress(requirement, signals);
      const progress = Math.min(raw, target);
      return {
        requirement,
        label: requirementLabel(requirement),
        progress,
        target,
        met: raw >= target,
      };
    });
    const completion =
      statuses.reduce((sum, s) => sum + (s.target > 0 ? s.progress / s.target : 1), 0) /
      Math.max(statuses.length, 1);
    return {
      ...definition,
      statuses,
      eligible: statuses.every((s) => s.met),
      completion,
    };
  });
}
