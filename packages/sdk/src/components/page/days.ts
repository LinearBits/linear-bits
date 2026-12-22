/**
 * Calendar days as `YYYY-MM-DD` strings. The ERP reports revenue on company
 * calendar days; doing the arithmetic in UTC keeps a day from shifting in
 * timezones west of Greenwich.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** A real calendar day as `YYYY-MM-DD` (not 2026-02-31, which `Date` rolls into March). */
export function isIsoDay(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** The first ten characters of a date or timestamp, when they are a day. */
export function isoDayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const day = value.slice(0, 10);
  return isIsoDay(day) ? day : null;
}

export function addDays(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);
}

/** The first day of the month `day` is in. */
export function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

/** The last day of the month `day` is in. */
export function monthEnd(day: string): string {
  const [year = 0, month = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** The Sunday on or before `day` (the week linear-erp's schedule presets count). */
export function weekStartOf(day: string): string {
  return addDays(day, -new Date(Date.parse(`${day}T00:00:00Z`)).getUTCDay());
}

/** Days from `from` to `to`, both included; empty when `to` is before `from`. */
export function daysBetween(from: string, to: string, limit = 366): string[] {
  if (!isIsoDay(from) || !isIsoDay(to) || to < from) return [];
  const out: string[] = [];
  for (let day = from; day <= to && out.length < limit; day = addDays(day, 1)) out.push(day);
  return out;
}

let companyZone: string | undefined;
let companyClock: Intl.DateTimeFormat | undefined;

/**
 * The IANA zone the open company keeps its books in. The server buckets its
 * reports on that zone's calendar days, so `localIsoDay`, `localDayStart` and
 * `localDayOf` follow it; with none set (Personal Mode, an unknown zone) they
 * follow the browser's.
 */
export function setCompanyTimeZone(zone: string | undefined): void {
  if (zone === companyZone) return;
  companyZone = undefined;
  companyClock = undefined;
  if (!zone) return;
  try {
    companyClock = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    companyZone = zone;
  } catch {
    // Not a zone this browser knows: its own stays in use.
  }
}

export function companyTimeZone(): string | undefined {
  return companyZone;
}

/** The company zone's wall clock at `at`, read as if it were UTC. */
function wallClock(clock: Intl.DateTimeFormat, at: number): number {
  const part: Record<string, number> = {};
  for (const { type, value } of clock.formatToParts(at)) part[type] = Number(value);
  const of = (type: string) => part[type] ?? 0;
  return Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'), of('second'));
}

/**
 * The calendar day an instant falls on in the company's time zone (the
 * browser's own when none is set). `date` is a real instant (now, a server
 * timestamp), never a `new Date(y, m, d)` standing for a calendar day: step
 * days with `addDays`, `monthStart`, `monthEnd` and `weekStartOf` on the string.
 */
export function localIsoDay(date: Date = new Date()): string {
  const at = date.getTime();
  if (companyClock && !Number.isNaN(at)) {
    return new Date(wallClock(companyClock, at)).toISOString().slice(0, 10);
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The instant a calendar day starts in the company's time zone (the
 * browser's when none is set), as an ISO timestamp: the bound a
 * `created_at >=` filter needs for the day the viewer means.
 */
export function localDayStart(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  if (!companyClock) return new Date(year, month - 1, date).toISOString();
  const wall = Date.UTC(year, month - 1, date);
  // The offset at UTC midnight finds the start; the offset there is the one that holds (DST).
  const near = 2 * wall - wallClock(companyClock, wall);
  const start = wall - (wallClock(companyClock, near) - near);
  // Where the clocks skip midnight, the day starts at the first hour that exists.
  const skipped = Math.max(0, wall - wallClock(companyClock, start));
  return new Date(start + skipped).toISOString();
}

/**
 * The hour an instant falls in, in the company's time zone (the browser's when
 * none is set): the hour of the day (0-23) and the instant that hour began.
 */
export function localHourOf(date: Date): { readonly hour: number; readonly start: Date } {
  const at = date.getTime();
  if (!companyClock || Number.isNaN(at)) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours());
    return { hour: date.getHours(), start };
  }
  const wall = wallClock(companyClock, at);
  const whole = Math.floor(at / 1000) * 1000;
  return {
    hour: new Date(wall).getUTCHours(),
    start: new Date(whole - (((wall % 3_600_000) + 3_600_000) % 3_600_000)),
  };
}

/**
 * The calendar day a timestamp falls on in the company's time zone (the
 * browser's when none is set), so a record made at 23:30 counts on that day,
 * not on UTC's. A bare `YYYY-MM-DD` is already a calendar day and is kept as
 * written.
 */
export function localDayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length <= 10) return isoDayOf(value);
  const time = Date.parse(value);
  return Number.isNaN(time) ? isoDayOf(value) : localIsoDay(new Date(time));
}

/**
 * The day a date field means, by the server's rule: a written day
 * (`2026-11-30`, or the API's `2026-11-30T00:00:00Z`) stays that day in every
 * zone, and any other instant (a bill dated at the company's midnight, a
 * sale's time) falls on the company's day.
 */
export function fieldDayOf(value: unknown): string | null {
  const written = isoDayOf(value);
  if (written === null || typeof value !== 'string' || value.length <= 10) return written;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return written;
  return time % DAY_MS === 0
    ? new Date(time).toISOString().slice(0, 10)
    : localIsoDay(new Date(time));
}

const weekdayFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short' });
const weekdayDayFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
});
const shortFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
});
const yearFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});
const mediumFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'medium' });
const dayOfMonthFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', day: 'numeric' });
const longFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** Axis label: the weekday in a short window, the date in a long one. `''` when not a day. */
export function dayAxisLabel(day: string, windowDays: number): string {
  return isIsoDay(day) ? (windowDays <= 14 ? weekdayFormat : shortFormat).format(asDate(day)) : '';
}

/** "Tue, Nov 24, 2026" for tooltips and the chart's data table. `''` when not a day. */
export function dayLongLabel(day: string): string {
  return isIsoDay(day) ? longFormat.format(asDate(day)) : '';
}

/** "Nov 18, 2026" for one day in a list or a record. */
export function dayMediumLabel(day: string): string {
  return isIsoDay(day) ? mediumFormat.format(asDate(day)) : '';
}

/** "Nov 30": one day without its year, for chips and short lists. `''` when not a day. */
export function dayShortLabel(day: string): string {
  return isIsoDay(day) ? shortFormat.format(asDate(day)) : '';
}

/** "1" for `2026-12-01`: the day of the month in the viewer's digits, for a calendar cell. `''` when not a day. */
export function dayOfMonthLabel(day: string): string {
  return isIsoDay(day) ? dayOfMonthFormat.format(asDate(day)) : '';
}

/** The weekday and day of the month for a week grid's columns ("22 Sun" in en-US, "Sun 22" in en-GB). */
export function dayWeekdayLabel(day: string): string {
  return isIsoDay(day) ? weekdayDayFormat.format(asDate(day)) : '';
}

/**
 * "Nov 1 – Nov 28" (one day: "Nov 28"). `year: true` names the year
 * ("Jan 1 – 31, 2026"; across years "Dec 1, 2025 – Jan 31, 2026"), and `'auto'`
 * names it only when either end falls outside the viewer's current year.
 */
export function dayRangeLabel(
  from: string,
  to: string,
  { year = false }: { readonly year?: boolean | 'auto' | undefined } = {},
): string {
  if (!isIsoDay(from) || !isIsoDay(to)) return '';
  const thisYear = localIsoDay().slice(0, 4);
  const withYear = year === 'auto' ? !from.startsWith(thisYear) || !to.startsWith(thisYear) : year;
  if (withYear) {
    return to < from
      ? `${yearFormat.format(asDate(from))} – ${yearFormat.format(asDate(to))}`
      : yearFormat.formatRange(asDate(from), asDate(to));
  }
  return from === to
    ? shortFormat.format(asDate(to))
    : `${shortFormat.format(asDate(from))} – ${shortFormat.format(asDate(to))}`;
}
