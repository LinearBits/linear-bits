import type { XpAward, XpAwardKind, XpData } from './xp';

/**
 * Learning badges, derived — not stored.
 *
 * Every badge is a threshold over the XP ledger, and the ledger already carries a
 * first-observed timestamp per award, so a badge's earned date is the timestamp of
 * the award that tipped it over. That means badges need no store, no sync and no
 * sign-out cleanup of their own: they cannot disagree with the XP the learner can
 * see, and they cannot leak to the next account on a shared browser.
 */
export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  /** Award family that counts toward this badge. */
  kind: XpAwardKind;
  /** How many qualifying awards are needed. */
  threshold: number;
  /** When present, only awards with these exact keys count. */
  keys?: readonly string[];
}

export interface BadgeStatus extends BadgeDefinition {
  /** Qualifying awards so far, capped at `threshold`. */
  progress: number;
  earned: boolean;
  /** Epoch ms the badge was earned, or 0 while it is still locked. */
  earnedAt: number;
}

export const LEARNING_BADGES: readonly BadgeDefinition[] = [
  {
    id: 'first-solve',
    title: 'First blood',
    description: 'Pass every canonical test on your first problem.',
    kind: 'solved',
    threshold: 1,
  },
  {
    id: 'ten-solves',
    title: 'Ten down',
    description: 'Solve ten problems end to end.',
    kind: 'solved',
    threshold: 10,
  },
  {
    id: 'fifty-solves',
    title: 'Half a hundred',
    description: 'Solve fifty problems end to end.',
    kind: 'solved',
    threshold: 50,
  },
  {
    id: 'week-streak',
    title: 'Seven straight',
    description: 'Study seven days in a row.',
    kind: 'streak',
    threshold: 1,
    keys: ['streak:7'],
  },
  {
    id: 'month-streak',
    title: 'Thirty straight',
    description: 'Study thirty days in a row.',
    kind: 'streak',
    threshold: 1,
    keys: ['streak:30'],
  },
  {
    id: 'century-streak',
    title: 'One hundred straight',
    description: 'Study one hundred days in a row.',
    kind: 'streak',
    threshold: 1,
    keys: ['streak:100'],
  },
  {
    id: 'daily-week',
    title: 'Daily habit',
    description: 'Finish seven daily challenges.',
    kind: 'daily',
    threshold: 7,
  },
  {
    id: 'daily-month',
    title: 'Daily devotion',
    description: 'Finish thirty daily challenges.',
    kind: 'daily',
    threshold: 30,
  },
  {
    id: 'recall-ten',
    title: 'Memory keeper',
    description: 'Bring ten problems back for spaced review.',
    kind: 'review',
    threshold: 10,
  },
  {
    id: 'course-complete',
    title: 'Course cleared',
    description: 'Finish every required item in a course.',
    kind: 'course',
    threshold: 1,
  },
];

function qualifies(definition: BadgeDefinition, award: XpAward): boolean {
  if (award.kind !== definition.kind) return false;
  return definition.keys ? definition.keys.includes(award.key) : true;
}

/**
 * Status of every badge, in catalog order. Earned ones carry the timestamp of the
 * award that completed them, so the list is stable across reloads and devices.
 */
export function badgeStatuses(data: XpData): BadgeStatus[] {
  const awards = Object.values(data.awards);
  return LEARNING_BADGES.map((definition) => {
    const matching = awards
      .filter((award) => qualifies(definition, award))
      .sort((left, right) => left.at - right.at);
    const earned = matching.length >= definition.threshold;
    // `at` can be 0 on a ledger row a server sent without a timestamp; treat that
    // as "earned, date unknown" rather than pretending it happened at the epoch.
    const tipping = earned ? matching[definition.threshold - 1] : undefined;
    return {
      ...definition,
      progress: Math.min(matching.length, definition.threshold),
      earned,
      earnedAt: tipping?.at ?? 0,
    };
  });
}
