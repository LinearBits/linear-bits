import {
  type AdminContentAccess,
  type AdminContentAccessCourse,
  type AdminContentAccessRequirement,
} from '@linearbits/shared/billing/adminApi';
import {
  type ContentAccessDerived as Derived,
  type ContentAccessDrafts as Drafts,
  type ContentAccessProblemState as ProblemState,
  type ContentAccessTier as Tier,
} from './contentAccessFilter';

export const MAX_REASON = 500;

export const TIER_LABELS: Record<Tier, string> = {
  all: 'All',
  free: 'Free',
  pro: 'Pro',
  changed: 'Changed',
};

export type ChangeLine = {
  key: string;
  kind: 'Course' | 'Problem';
  title: string;
  from: boolean;
  to: boolean;
};

/** Only an entitlement wall reaches a signed-in member; offer rows are purchases. */
export function requirementWalls(requirement: AdminContentAccessRequirement | undefined): boolean {
  return requirement?.kind === 'entitlement';
}

export function courseLocks(course: AdminContentAccessCourse | undefined, drafts: Drafts) {
  if (!course) return false;
  return requirementWalls(course.requirement) || (drafts[course.id] ?? course.isPro);
}

/**
 * The server's rule for a signed-in Free member (content proCourseWall),
 * replayed over the drafts: Pro when the problem's own switch is on, its own
 * row is an entitlement wall, or any placement sits in a Pro course — unless
 * the problem is in the free practice set on any placement, which keeps every
 * placement open. Legacy item rows wall guests only; topic rows are off while
 * the free-learning policy is on.
 */
export function derive(
  data: AdminContentAccess,
  courseDrafts: Drafts,
  problemDrafts: Drafts,
): Derived {
  const courses = new Map(data.courses.map((course) => [course.id, course]));
  const problems = new Map<string, ProblemState>();
  const courseCounts = new Map(data.courses.map((c) => [c.id, { total: 0, pro: 0 }]));
  let pro = 0;
  for (const problem of data.problems) {
    const ownPro = problemDrafts[problem.id] ?? problem.isPro;
    const viaCourses: string[] = [];
    let viaOther = false;
    const inFreeSet = problem.placements.some((placement) => placement.freeSet);
    for (const placement of problem.placements) {
      if (placement.gate === 'item') viaOther = true;
      // The course rule ignores legacy rows on the same placement, as the server does.
      if (!inFreeSet && courseLocks(courses.get(placement.courseId), courseDrafts)) {
        if (!viaCourses.includes(placement.courseId)) viaCourses.push(placement.courseId);
      }
    }
    const effectivePro = ownPro || requirementWalls(problem.requirement) || viaCourses.length > 0;
    if (effectivePro) pro += 1;
    problems.set(problem.id, {
      ownPro,
      viaCourses,
      viaOther,
      effectivePro,
      changed: problem.id in problemDrafts || effectivePro !== problem.effectivePro,
    });
    const counted = new Set<string>();
    for (const placement of problem.placements) {
      if (counted.has(placement.courseId)) continue;
      counted.add(placement.courseId);
      const counts = courseCounts.get(placement.courseId);
      if (!counts) continue;
      counts.total += 1;
      if (effectivePro) counts.pro += 1;
    }
  }
  return {
    courseIsPro: (course) => courseDrafts[course.id] ?? course.isPro,
    problems,
    courseCounts,
    totals: { problems: data.problems.length, free: data.problems.length - pro, pro },
  };
}

/** Sets `id` to `value`, dropping the draft when it matches the saved state. */
export function withDraft(drafts: Drafts, id: string, value: boolean, saved: boolean): Drafts {
  const { [id]: _previous, ...rest } = drafts;
  return value === saved ? rest : { ...rest, [id]: value };
}

/**
 * Drops drafts a fresh read made moot: the row is gone (archived), turned into
 * a sold-separately or other non-plan wall this lens cannot edit, or already
 * holds the drafted value. Without this a stale draft kept every later save
 * failing (400/409) until Discard threw away the operator's other edits.
 */
export function pruneDrafts<T extends { id: string; isPro: boolean; requirement?: unknown }>(
  drafts: Drafts,
  rows: readonly T[],
): Drafts {
  const byId = new Map(rows.map((row) => [row.id, row]));
  let changed = false;
  const out: Drafts = {};
  for (const [id, value] of Object.entries(drafts)) {
    const row = byId.get(id);
    if (!row || row.requirement || row.isPro === value) {
      changed = true;
      continue;
    }
    out[id] = value;
  }
  return changed ? out : drafts;
}

export function requirementLabel(requirement: AdminContentAccessRequirement): string {
  switch (requirement.kind) {
    case 'offer':
      return 'Sold separately';
    case 'entitlement':
      return `Needs ${requirement.id ?? 'entitlement'}`;
    default:
      return 'Locked';
  }
}

export function requirementTitle(requirement: AdminContentAccessRequirement): string {
  const what =
    requirement.kind === 'offer'
      ? `Offer ${requirement.id ?? ''}${requirement.entitlement ? ` (or ${requirement.entitlement})` : ''}`
      : requirement.kind === 'entitlement'
        ? `Entitlement ${requirement.id ?? ''}`
        : 'Legacy row with no requirement: signed-in members are not walled by it';
  return `${what}. Edit it in Billing Catalog → Paywalls.`;
}
