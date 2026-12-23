import { minuteToTime, timeToMinute } from './schedulingShared';
import type { AvailabilityRule } from './schedulingApi';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export type RangeDraft = { start: string; end: string };
export type DayDraft = { enabled: boolean; ranges: RangeDraft[] };

export const DEFAULT_RANGE: RangeDraft = { start: '09:00', end: '17:00' };

export const END_OF_DAY = '24:00';

/**
 * A stored end of 1440 (midnight) reads back as "24:00", which a time input
 * cannot hold: the browser blanked the field. It shows as 23:59, the last time
 * the input can draw, while the draft keeps "24:00" so an untouched day still
 * saves its full evening.
 */
export function timeInputValue(value: string) {
  return value === END_OF_DAY ? '23:59' : value;
}

/**
 * Every stored rule, grouped by day. The owner's own editor saves split days
 * (09:00–12:00 and 13:00–17:00), and keeping only the first rule per day meant
 * the next console save silently deleted the afternoon.
 */
export function rulesToDays(rules: readonly AvailabilityRule[]): DayDraft[] {
  return DAYS.map((_, day) => {
    const ranges = rules
      .filter((rule) => rule.dayOfWeek === day)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((rule) => ({
        start: minuteToTime(rule.startMinute),
        end: minuteToTime(rule.endMinute),
      }));
    return ranges.length ? { enabled: true, ranges } : { enabled: false, ranges: [DEFAULT_RANGE] };
  });
}

/** The PUT body for a week, or the first day whose hours cannot be saved. */
export function daysToRules(days: readonly DayDraft[]): AvailabilityRule[] | { problem: string } {
  const rules: AvailabilityRule[] = [];
  for (let day = 0; day < days.length; day += 1) {
    const value = days[day]!;
    if (!value.enabled) continue;
    const ranges = value.ranges
      .map((range) => ({
        startMinute: timeToMinute(range.start),
        endMinute: timeToMinute(range.end),
      }))
      .sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < ranges.length; i += 1) {
      const { startMinute, endMinute } = ranges[i]!;
      if (
        !Number.isFinite(startMinute) ||
        !Number.isFinite(endMinute) ||
        endMinute <= startMinute
      ) {
        return { problem: `${DAYS[day]} needs an end time after its start time.` };
      }
      if (i > 0 && startMinute < ranges[i - 1]!.endMinute) {
        return { problem: `${DAYS[day]} has overlapping hours.` };
      }
      rules.push({ dayOfWeek: day, startMinute, endMinute });
    }
  }
  return rules;
}
