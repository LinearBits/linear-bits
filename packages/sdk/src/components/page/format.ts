import { dayMediumLabel, dayShortLabel, isIsoDay, isoDayOf } from './days';

function plural(count: number, one: string, many?: string): string {
  return count === 1 ? one : (many ?? `${one}s`);
}

const countFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const quantityFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

function validCurrency(currency: string | undefined): string | undefined {
  return currency && /^[A-Z]{3}$/.test(currency) ? currency : undefined;
}

/** ISO 4217 minor units that are not 2 (the backend's `money.minorUnits` is the same table). */
const MINOR_UNITS: Readonly<Record<string, number>> = {
  ...Object.fromEntries(
    'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' ').map((c) => [c, 0]),
  ),
  ...Object.fromEntries('BHD IQD JOD KWD LYD OMR TND'.split(' ').map((c) => [c, 3])),
  CLF: 4,
  UYW: 4,
};

/** Decimals the currency is written and rounded with: 2 unless ISO 4217 says otherwise. */
export function currencyMinorUnits(currency: string | undefined): number {
  return MINOR_UNITS[(currency ?? '').trim().toUpperCase()] ?? 2;
}

const moneyFormats = new Map<string, Intl.NumberFormat>();
function moneyFormat(code: string | undefined, compact: boolean): Intl.NumberFormat {
  const key = `${code ?? ''}|${compact ? 'compact' : ''}`;
  let format = moneyFormats.get(key);
  if (!format) {
    const digits = currencyMinorUnits(code);
    const options: Intl.NumberFormatOptions = compact
      ? { notation: 'compact', maximumFractionDigits: 1 }
      : { maximumFractionDigits: digits, minimumFractionDigits: code ? digits : 0 };
    try {
      format = new Intl.NumberFormat(
        undefined,
        code ? { ...options, style: 'currency', currency: code } : options,
      );
    } catch {
      format = new Intl.NumberFormat(undefined, options);
    }
    moneyFormats.set(key, format);
  }
  return format;
}

/** A money value in the company currency; compact ("EGP 12K") for axis labels. */
export function formatMoney(value: number, currency: string | undefined, compact = false): string {
  return moneyFormat(validCurrency(currency), compact).format(Number.isFinite(value) ? value : 0);
}

/** An amount held in the currency's minor units (cents, fils, whole yen), as money. */
export function formatMinorUnits(minor: number, currency: string | undefined): string {
  const code = currency?.trim().toUpperCase();
  return formatMoney(minor / 10 ** currencyMinorUnits(code), code);
}

/** A column's total, written with the same minor units as the cells it sums. */
export function formatMoneyTotal(value: number, currency: string | undefined): string {
  return formatMoney(value, currency);
}

export function formatCount(value: number): string {
  return countFormat.format(Number.isFinite(value) ? value : 0);
}

/** A grouped count with a count-aware noun: `countOf(1, 'entry', 'entries')` → "1 entry". */
export function countOf(value: number, one: string, many?: string): string {
  const n = Number.isFinite(value) ? value : 0;
  return `${countFormat.format(n)} ${plural(n, one, many)}`;
}

export function formatQuantity(value: number): string {
  return quantityFormat.format(Number.isFinite(value) ? value : 0);
}

const fixedFormats = new Map<number, Intl.NumberFormat>();
function fixedFormat(digits: number): Intl.NumberFormat {
  let format = fixedFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    fixedFormats.set(digits, format);
  }
  return format;
}

/** A grouped number with exactly `digits` decimals, in the viewer's locale (not `toFixed`). */
export function formatDecimal(value: number, digits = 2): string {
  return fixedFormat(digits).format(Number.isFinite(value) ? value : 0);
}

const percentFormats = new Map<number, Intl.NumberFormat>();
function percentDigitsFormat(digits: number): Intl.NumberFormat {
  let format = percentFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat(undefined, { maximumFractionDigits: digits });
    percentFormats.set(digits, format);
  }
  return format;
}

/** A percentage already in percent units: `formatPercent(12.5)` → "12.5%". */
export function formatPercent(percent: number, digits = 1): string {
  return `${percentDigitsFormat(digits).format(Number.isFinite(percent) ? percent : 0)}%`;
}

/** "+12.5%" / "−3%" for a change against the previous period. */
export function formatChange(percent: number): string {
  return Number.isFinite(percent) ? `${percentFormat.format(percent)}%` : '—';
}

/** "Showing 20 of 134 invoices"; the plain count ("3 invoices") once everything is shown. */
export function showingOf(shown: number, total: number, one: string, many?: string): string {
  const all = countOf(total, one, many);
  return Number.isFinite(shown) && shown < total ? `Showing ${formatCount(shown)} of ${all}` : all;
}

const LIST_TYPES = { and: 'conjunction', or: 'disjunction', unit: 'unit' } as const;
const listFormats = new Map<string, Intl.ListFormat>();
function listFormat(join: keyof typeof LIST_TYPES, locale: string | undefined): Intl.ListFormat {
  const key = `${join}|${locale ?? ''}`;
  let format = listFormats.get(key);
  if (!format) {
    try {
      format = new Intl.ListFormat(locale, { type: LIST_TYPES[join] });
    } catch {
      format = new Intl.ListFormat(undefined, { type: LIST_TYPES[join] });
    }
    listFormats.set(key, format);
  }
  return format;
}

/**
 * Names joined for a sentence in the viewer's language: "Ana, Bo, and Cy"
 * (`'or'`: "Ana or Bo"; `'unit'`: "Ana, Bo, Cy" with no word). `locale` joins
 * them in a surface's own language instead; an invalid one falls back to the viewer's.
 */
export function formatList(
  items: readonly string[],
  join: 'and' | 'or' | 'unit' = 'and',
  locale?: string,
): string {
  return listFormat(join, locale).format(items.filter((item) => item.trim() !== ''));
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
function dateFormatOf(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    try {
      format = new Intl.DateTimeFormat(undefined, options);
    } catch {
      format = new Intl.DateTimeFormat(undefined, { ...options, timeZone: undefined });
    }
    dateFormats.set(key, format);
  }
  return format;
}

interface TimeOptions {
  /** Show the seconds too ("2:05:09 PM"). */
  readonly seconds?: boolean | undefined;
  /** An IANA zone ("Africa/Cairo") to read the instant in; the viewer's when absent or unknown. */
  readonly timeZone?: string | undefined;
  /** The clock: `'h23'` gives "14:05" and "00:05" in any locale; the locale's own when absent. */
  readonly hourCycle?: Intl.DateTimeFormatOptions['hourCycle'] | undefined;
}

interface DateOptions {
  /** `false` leaves the year out ("Nov 18"). */
  readonly year?: boolean | undefined;
  /** Name the weekday too: `'short'` "Tue, Dec 1, 2026" (with `year: false`, "Tue, Dec 1"). */
  readonly weekday?: 'short' | 'long' | undefined;
  /** An IANA zone ("Africa/Cairo") to read the instant in; the viewer's when absent or unknown. */
  readonly timeZone?: string | undefined;
}

const timeStyle = (seconds: boolean | undefined) => (seconds ? 'medium' : 'short');

const asUtcDay = (day: string) => new Date(`${day}T00:00:00Z`);

const DAY_PREFIX = /^\d{4}-\d{2}-\d{2}/;

function instantOf(value: unknown): Date | null {
  if (typeof value === 'string' && DAY_PREFIX.test(value) && isoDayOf(value) === null) return null;
  const date =
    value instanceof Date
      ? value
      : typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
        ? new Date(value)
        : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/**
 * "Nov 18, 2026, 2:05 PM" in the viewer's zone and locale (`seconds`,
 * `timeZone` on request); a calendar day (`YYYY-MM-DD`) has no time and shows
 * as the day. `''` when not a date.
 */
export function formatDateTime(value: unknown, options: TimeOptions = {}): string {
  if (isIsoDay(value)) return dayMediumLabel(value);
  const date = instantOf(value);
  if (!date) return '';
  return dateFormatOf({
    dateStyle: 'medium',
    timeStyle: timeStyle(options.seconds),
    timeZone: options.timeZone,
    hourCycle: options.hourCycle,
  }).format(date);
}

/**
 * "2:05 PM": the time of day of an instant in the viewer's zone (`seconds`:
 * "2:05:09 PM"; `timeZone`: on that zone's clock; `hourCycle: 'h23'`:
 * "14:05"); `''` for a calendar day.
 */
export function formatTime(value: unknown, options: TimeOptions = {}): string {
  if (isIsoDay(value)) return '';
  const date = instantOf(value);
  if (!date) return '';
  return dateFormatOf({
    timeStyle: timeStyle(options.seconds),
    timeZone: options.timeZone,
    hourCycle: options.hourCycle,
  }).format(date);
}

/**
 * "Nov 18, 2026" (`year: false`: "Nov 18"; `weekday: 'short'`: "Wed, Nov 18,
 * 2026", or "Wed, Nov 18" without the year). A calendar day (`YYYY-MM-DD`)
 * stays the same day in every zone; an instant shows the viewer's local date,
 * or the date in `timeZone`. `''` when not a date.
 */
export function formatDate(value: unknown, options: DateOptions = {}): string {
  const withYear = options.year !== false;
  const { weekday } = options;
  const day = isIsoDay(value) ? value : null;
  if (day !== null && weekday === undefined) {
    return withYear ? dayMediumLabel(day) : dayShortLabel(day);
  }
  const date = day !== null ? asUtcDay(day) : instantOf(value);
  if (!date) return '';
  const timeZone = day !== null ? 'UTC' : options.timeZone;
  if (weekday === undefined) {
    return dateFormatOf(
      withYear ? { dateStyle: 'medium', timeZone } : { month: 'short', day: 'numeric', timeZone },
    ).format(date);
  }
  return dateFormatOf({
    weekday,
    month: 'short',
    day: 'numeric',
    year: withYear ? 'numeric' : undefined,
    timeZone,
  }).format(date);
}

/**
 * "Monday" (`'short'`: "Mon"; `'narrow'`: "M", for a month grid's column): a
 * calendar day's weekday, or an instant's in the viewer's zone (or in
 * `timeZone`). `''` when not a date.
 */
export function formatWeekday(
  value: unknown,
  style: 'long' | 'short' | 'narrow' = 'long',
  options: { readonly timeZone?: string | undefined } = {},
): string {
  if (isIsoDay(value)) {
    return dateFormatOf({ weekday: style, timeZone: 'UTC' }).format(asUtcDay(value));
  }
  const date = instantOf(value);
  return date ? dateFormatOf({ weekday: style, timeZone: options.timeZone }).format(date) : '';
}

const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_STYLES = {
  short: { month: 'short', year: 'numeric' },
  long: { month: 'long', year: 'numeric' },
  axis: { month: 'short' },
  axisYear: { month: 'short', year: '2-digit' },
  name: { month: 'long' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * A month: `'short'` "Nov 2026" (default), `'long'` "November 2026", `'axis'`
 * "Nov", `'axisYear'` "Nov 26" (an axis that spans years), `'name'`
 * "November" (no year). A `YYYY-MM` month or `YYYY-MM-DD` day is a calendar
 * value and never shifts zone; an instant reads in the viewer's zone. `''`
 * when not a date.
 */
export function monthLabel(value: unknown, style: keyof typeof MONTH_STYLES = 'short'): string {
  const day = typeof value === 'string' && ISO_MONTH.test(value) ? `${value}-01` : value;
  if (isIsoDay(day)) {
    return dateFormatOf({ ...MONTH_STYLES[style], timeZone: 'UTC' }).format(asUtcDay(day));
  }
  const date = instantOf(value);
  return date ? dateFormatOf(MONTH_STYLES[style]).format(date) : '';
}

/** "9 AM": an hour of the day (0–23) in the viewer's locale and clock; `''` otherwise. */
export function hourLabel(hour: number): string {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return '';
  return dateFormatOf({ hour: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 0, 1, hour)),
  );
}

const ageFormats = new Map<string, Intl.NumberFormat>();
function ageFormat(unit: 'minute' | 'hour' | 'day'): Intl.NumberFormat {
  let format = ageFormats.get(unit);
  if (!format) {
    format = new Intl.NumberFormat(undefined, { style: 'unit', unit, unitDisplay: 'short' });
    ageFormats.set(unit, format);
  }
  return format;
}

/**
 * How long ago an instant was, as a compact age with no cutoff: "3 min",
 * "5 hr", "12 days" (at least "1 min"; a future time counts as now). `''` when
 * not a date.
 */
export function formatAge(value: unknown, now: number = Date.now()): string {
  const date = instantOf(value);
  if (!date) return '';
  const elapsed = Math.max(0, now - date.getTime());
  const minutes = Math.round(elapsed / 60_000);
  if (minutes < 60) return ageFormat('minute').format(Math.max(1, minutes));
  const hours = Math.round(elapsed / 3_600_000);
  if (hours < 48) return ageFormat('hour').format(hours);
  return ageFormat('day').format(Math.round(elapsed / 86_400_000));
}

/**
 * The freshness of a screen built from several reads: the oldest `updatedAt`
 * (epoch ms), so "Updated …" never claims more than the stalest figure shows.
 * `null` until every read has landed (`null` or `undefined`: loading or
 * failed). `false` marks a read that does not apply to this viewer (switched
 * off, or refused: see `readTimeOf`); it is skipped, and `null` when none
 * applies.
 */
export function oldestRead(
  ...times: readonly (number | null | undefined | false)[]
): number | null {
  const applicable = times.filter((time) => time !== false);
  const known = applicable.filter((time): time is number => Number.isFinite(time));
  return known.length > 0 && known.length === applicable.length ? Math.min(...known) : null;
}

/** The parts of a read (`useErpResource`'s result) that `readTimeOf` looks at. */
interface TimedRead {
  readonly updatedAt?: number | null | undefined;
  readonly loading?: boolean | undefined;
  readonly error?: string | null | undefined;
  readonly errorStatus?: number | null | undefined;
  readonly lastErrorStatus?: number | null | undefined;
}

/**
 * A read's time for `oldestRead`: its `updatedAt` once it has succeeded;
 * `false` (skipped) while it can never land: refused for permission (401 or
 * 403, still while a reload of it is in flight) or not made at all
 * (`useErpResource(null, …)`); else `null`.
 */
export function readTimeOf(read: TimedRead): number | null | false {
  const at = read.updatedAt;
  if (typeof at === 'number' && Number.isFinite(at)) return at;
  const status = read.errorStatus ?? read.lastErrorStatus;
  if (status === 401 || status === 403) return false;
  if (read.loading === false && !read.error) return false;
  return null;
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();
function relativeFormat(locale: string | undefined): Intl.RelativeTimeFormat {
  const key = locale ?? '';
  let format = relativeFormats.get(key);
  if (!format) {
    const options = { numeric: 'auto', style: 'short' } as const;
    try {
      format = new Intl.RelativeTimeFormat(locale, options);
    } catch {
      format = new Intl.RelativeTimeFormat(undefined, options);
    }
    relativeFormats.set(key, format);
  }
  return format;
}

function justNow(locale: string | undefined): string {
  if (locale === undefined) return 'just now';
  const format = relativeFormat(locale);
  return new Intl.Locale(format.resolvedOptions().locale).language === 'en'
    ? 'just now'
    : format.format(0, 'second');
}

/**
 * "3 hr. ago" / "in 2 days" within a week of `now`; null further out (show the
 * date). `locale` words it in a surface's own language ("قبل 3 دقائق", and
 * "الآن" for under a minute); an invalid one falls back to the viewer's.
 */
export function relativeTime(
  value: unknown,
  now: number = Date.now(),
  locale?: string,
): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const at = new Date(value).getTime();
  if (Number.isNaN(at)) return null;
  const diff = at - now;
  if (Math.abs(diff) > 7 * 86_400_000) return null;
  if (Math.abs(diff) < 60_000) return justNow(locale);
  for (const [unit, ms] of RELATIVE_UNITS) {
    if (Math.abs(diff) >= ms) return relativeFormat(locale).format(Math.round(diff / ms), unit);
  }
  return null;
}
