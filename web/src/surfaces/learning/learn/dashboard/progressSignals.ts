import { dayKey } from '@/store/persistence/activity';
import type { SrsCard } from '@/store/persistence/srs';
import { completionPercent } from '@/lib/utils/completionPercent';

export interface ReviewForecast {
  today: number;
  tomorrow: number;
  week: number;
}

/** Exclusive end of the local calendar day `daysAhead` days from `now`. */
function dayEnd(now: Date, daysAhead: number): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead + 1).getTime();
}

/** `today` includes overdue cards; `week` is cumulative over the next seven days. */
export function reviewForecast(
  cards: Record<string, Pick<SrsCard, 'due'>>,
  now: Date = new Date(),
): ReviewForecast {
  const todayEnd = dayEnd(now, 0);
  const tomorrowEnd = dayEnd(now, 1);
  const weekEnd = dayEnd(now, 6);
  let today = 0;
  let tomorrow = 0;
  let week = 0;
  for (const { due } of Object.values(cards)) {
    if (due < todayEnd) today += 1;
    else if (due < tomorrowEnd) tomorrow += 1;
    if (due < weekEnd) week += 1;
  }
  return { today, tomorrow, week };
}

/** Activity logged over the last seven local days, today included. */
export function weekActivityDays(days: Record<string, number>, now = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index - 6);
    const key = dayKey(date);
    return { date, key, count: days[key] ?? 0 };
  });
}

export function weekActivityCount(days: Record<string, number>, now = new Date()): number {
  return weekActivityDays(days, now).reduce((total, entry) => total + entry.count, 0);
}

export function formatReviewForecast({ today, tomorrow, week }: ReviewForecast): string {
  // "by end of day" (calendar boundary) — deliberately distinct from the
  // Memory metric's "due now" count, which uses the current instant.
  return `${today} due by end of day · ${tomorrow} tomorrow · ${week} this week`;
}

/** Accuracy and coverage readings; `null` means "not measured yet", not zero. */
export function percentage(value: number | null): string {
  return value == null ? '—' : `${completionPercent(value, 1)}%`;
}

const STREAK_MILESTONES = [7, 30, 100] as const;

export function streakMilestoneLabel(streak: number): string | null {
  if (streak <= 0) return null;
  const next = STREAK_MILESTONES.find((target) => streak < target);
  if (!next) return `Day ${streak} — 100-day milestone reached`;
  const remaining = next - streak;
  return `Day ${streak} — ${next}-day milestone in ${remaining} ${remaining === 1 ? 'day' : 'days'}`;
}

export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count < 3) return 1;
  if (count < 6) return 2;
  if (count < 10) return 3;
  return 4;
}
