import type { CalendlyOverride, CalendlyRuleInput } from '@/platform/api/calendlyApi';

export interface DayRange {
  start: number;
  end: number;
}

export interface DayRow {
  enabled: boolean;
  ranges: DayRange[];
}

export interface SchedulePreset {
  id: string;
  label: string;
  description: string;
  createDays: () => DayRow[];
}

export const DEFAULT_RANGE: DayRange = { start: 540, end: 1020 };

export const NO_OVERRIDES: CalendlyOverride[] = [];

export function defaultDays(): DayRow[] {
  // Mon–Fri 09:00–17:00 on by default; weekends off.
  return Array.from({ length: 7 }, (_, d) => ({
    enabled: d >= 1 && d <= 5,
    ranges: [{ ...DEFAULT_RANGE }],
  }));
}

export const SCHEDULE_PRESETS: readonly SchedulePreset[] = [
  {
    id: 'standard-9-5',
    label: 'Standard 9–5',
    description: 'Mon–Fri 09:00–17:00, weekends off',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 540, end: 1020 }],
      })),
  },
  {
    id: 'afternoon-1-5',
    label: 'Afternoon Focus 1–5pm',
    description: 'Mon–Fri 13:00–17:00 (mornings protected for deep work)',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 780, end: 1020 }],
      })),
  },
  {
    id: 'evening-mentorship',
    label: 'Evening Mentorship',
    description: 'Mon–Thu 17:00–21:00 + Sat 10:00–16:00',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => {
        if (d >= 1 && d <= 4) {
          return { enabled: true, ranges: [{ start: 1020, end: 1260 }] };
        }
        if (d === 6) {
          return { enabled: true, ranges: [{ start: 600, end: 960 }] };
        }
        return { enabled: false, ranges: [{ start: 540, end: 1020 }] };
      }),
  },
  {
    id: 'weekend-clinic',
    label: 'Weekend Focus',
    description: 'Sat–Sun 10:00–16:00, weekdays off',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d === 0 || d === 6,
        ranges: [{ start: 600, end: 960 }],
      })),
  },
  {
    id: 'open-schedule',
    label: 'Extended 8am–6pm',
    description: 'Mon–Fri 08:00–18:00, maximum booking slots',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 480, end: 1080 }],
      })),
  },
];

/** First problem with a day's ranges, or null when they are valid. */
export function dayRangeProblem(day: string, ranges: DayRange[]): string | null {
  const len = ranges.length;
  if (len === 0) return null;
  if (len === 1) {
    const r = ranges[0]!;
    return r.end <= r.start ? `${day}: end time must be after start time.` : null;
  }
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  for (let i = 0; i < len; i += 1) {
    if (sorted[i]!.end <= sorted[i]!.start) return `${day}: end time must be after start time.`;
  }
  for (let i = 1; i < len; i += 1) {
    if (sorted[i]!.start < sorted[i - 1]!.end)
      return `${day}: hours overlap — merge or adjust them.`;
  }
  return null;
}

/**
 * The block "Add hours" appends: an hour, an hour after the day's latest end.
 * Clamping the start to 23:00 put it before a block ending at 23:30, which the
 * save check then rejected as an overlap. Null when the day ends at midnight.
 */
export function nextRangeAfter(ranges: readonly DayRange[]): DayRange | null {
  if (ranges.length === 0) return { ...DEFAULT_RANGE };
  let latestEnd = ranges[0]!.end;
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i]!.end > latestEnd) latestEnd = ranges[i]!.end;
  }
  if (latestEnd >= 1440) return null;
  const start = Math.min(latestEnd + 60, Math.max(latestEnd, 1380));
  return { start, end: Math.min(start + 60, 1440) };
}

/** Days from today to the coming Monday (a week out when today is Monday). */
export function daysUntilNextMonday(today: Date = new Date()): number {
  return (8 - today.getDay()) % 7 || 7;
}

/** "18½ hr/week" style total across enabled days. */
export function weeklyTotalLabel(days: DayRow[]): string | null {
  let minutes = 0;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d?.enabled) {
      for (let j = 0; j < d.ranges.length; j++) {
        const r = d.ranges[j];
        if (r && r.end > r.start) {
          minutes += r.end - r.start;
        }
      }
    }
  }
  if (minutes <= 0) return null;
  const hours = minutes / 60;
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)} hr/week`;
}

export function ruleInputs(rules: readonly CalendlyRuleInput[]): CalendlyRuleInput[] {
  return rules.map(({ dayOfWeek, startMinute, endMinute }) => ({
    dayOfWeek,
    startMinute,
    endMinute,
  }));
}

/** A brand-new owner keeps the Mon–Fri default; saved rules load exactly as stored, every
 * range per day, so a split schedule survives the next save intact. */
export function daysFromRules(rules: readonly CalendlyRuleInput[]): DayRow[] {
  if (rules.length === 0) return defaultDays();
  return defaultDays().map((row, d) => {
    const ranges = rules
      .filter((r) => r.dayOfWeek === d)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((r) => ({ start: r.startMinute, end: r.endMinute }));
    return ranges.length > 0 ? { enabled: true, ranges } : { ...row, enabled: false };
  });
}

export const byDate = (a: CalendlyOverride, b: CalendlyOverride) =>
  a.onDate.localeCompare(b.onDate);
