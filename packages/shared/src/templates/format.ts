import type { TemplateFilterCall } from './parse';
import type { TemplateVariable, TemplateVariableType } from './types';

export interface TemplateFormatOptions {
  readonly locale?: string | undefined;
  /** ISO 4217 code used for `money` values that do not name their own currency. */
  readonly currency?: string | undefined;
  readonly now?: Date | undefined;
  /** 0 for Sunday, 1 for Monday (the default), 6 for Saturday. */
  readonly weekStartsOn?: number | undefined;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 86_400_000;
/** Longer than any moving value, such as `@quarterStart+1000mT09:00`. */
const MOVING_LIMIT = 40;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const pad = (value: number) => String(value).padStart(2, '0');

/** The calendar day where the person is, as `2026-12-26`. */
export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseIsoDay(value: string): Date | null {
  const match = ISO_DATE.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function addWorkdays(from: Date, days: number): Date {
  const date = new Date(from);
  const step = days < 0 ? -1 : 1;
  let left = Math.abs(days);
  while (left > 0) {
    date.setDate(date.getDate() + step);
    if (date.getDay() !== 0 && date.getDay() !== 6) left -= 1;
  }
  return date;
}

function addMonths(from: Date, months: number): Date {
  const date = new Date(from.getFullYear(), from.getMonth() + months, 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(from.getDate(), last));
  return date;
}

function shiftDate(from: Date, amount: number, unit: string): Date {
  if (unit === 'b') return addWorkdays(from, amount);
  if (unit === 'm') return addMonths(from, amount);
  if (unit === 'y') return addMonths(from, amount * 12);
  const date = new Date(from);
  date.setDate(date.getDate() + amount * (unit === 'w' ? 7 : 1));
  return date;
}

/** The first and last day of the week, month, quarter or year around `at`. */
function periodDay(at: Date, period: string, edge: string, weekStartsOn: number): Date {
  const [year, month] = [at.getFullYear(), at.getMonth()];
  if (period === 'week') {
    const start = shiftDate(at, -((at.getDay() - weekStartsOn + 7) % 7), 'd');
    return edge === 'Start' ? start : shiftDate(start, 6, 'd');
  }
  const months = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const first = month - (month % months);
  return edge === 'Start' ? new Date(year, first, 1) : new Date(year, first + months, 0);
}

/**
 * Work out a moving value:
 * - a day: `@today`, `@tomorrow`, `@next:monday`
 * - the edge of a period: `@weekStart`, `@monthEnd`, `@quarterStart`, `@yearEnd`
 * - a name: `@month` ("December 2026"), `@quarter` ("Q4 2026"), `@year`
 * - a time: `@now`, `@now+30` (minutes)
 *
 * Days, edges and names take an offset in days, working days, weeks, months or
 * years: `@today+3b`, `@monthEnd+1m`. A day can carry a clock time, as in
 * `@next:mondayT09:00`. Anything else is already the value.
 */
export function resolveDynamicValue(value: string, options: TemplateFormatOptions = {}): string {
  if (!value.startsWith('@') || value.length > MOVING_LIMIT) return value;
  const timed = /^(@.+)(T(?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (timed?.[1]) {
    const day = resolveDynamicValue(timed[1], options);
    return ISO_DATE.test(day) ? `${day}${timed[2] ?? ''}` : value;
  }
  const now = options.now ?? new Date();
  const clock = /^@now(?:([+-]\d{1,4}))?$/.exec(value);
  if (clock) {
    const at = new Date(now.getTime() + Number(clock[1] ?? 0) * 60_000);
    return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  }
  const next = /^@next:([a-z]+)$/i.exec(value);
  if (next) {
    const target = WEEKDAYS.indexOf((next[1] ?? '').toLowerCase());
    if (target === -1) return value;
    return isoDay(shiftDate(now, (target - now.getDay() + 7) % 7 || 7, 'd'));
  }
  if (value === '@tomorrow') return isoDay(shiftDate(now, 1, 'd'));
  const moving =
    /^@(today|month|quarter|year|(week|month|quarter|year)(Start|End))(?:([+-]\d{1,4})([dbwmy]))?$/.exec(
      value,
    );
  if (!moving) return value;
  const at = moving[4] ? shiftDate(now, Number(moving[4]), moving[5] ?? 'd') : now;
  if (moving[2]) {
    return isoDay(periodDay(at, moving[2], moving[3] ?? 'Start', options.weekStartsOn ?? 1));
  }
  switch (moving[1]) {
    case 'month':
      return new Intl.DateTimeFormat(options.locale ?? 'en', {
        month: 'long',
        year: 'numeric',
      }).format(at);
    case 'quarter':
      return `Q${Math.floor(at.getMonth() / 3) + 1} ${at.getFullYear()}`;
    case 'year':
      return String(at.getFullYear());
    default:
      return isoDay(at);
  }
}

const MOVING_CODE =
  /^@(?:today|tomorrow|now|next:|(?:week|month|quarter|year)(?:Start|End)?)(?![\p{L}_])/iu;

/** Written as a moving value, but not one that can be worked out: `@today+7x`. `@acme` is only text. */
export function isBrokenMovingValue(value: string): boolean {
  return MOVING_CODE.test(value.trim()) && resolveDynamicValue(value.trim()) === value.trim();
}

/** Fill `{{@month}}` and other moving dates inside a longer text. Named variables stay. */
export function resolveDynamicText(text: string, options: TemplateFormatOptions = {}): string {
  if (text.startsWith('@')) return resolveDynamicValue(text, options);
  return text.replace(/\{\{\s*(@[^{}\s]+)\s*\}\}/g, (whole, token: string) => {
    const value = resolveDynamicValue(token, options);
    return value === token ? whole : value;
  });
}

function formatDay(value: string, style: string, options: TemplateFormatOptions): string {
  const date = parseIsoDay(value);
  if (!date) return value;
  const format = (parts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(options.locale ?? 'en', parts).format(date);
  switch (style) {
    case 'iso':
      return value.trim();
    case 'short':
      return format({ day: 'numeric', month: 'short' });
    case 'full':
      return format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    case 'weekday':
      return format({ weekday: 'long' });
    case 'month':
      return format({ month: 'long', year: 'numeric' });
    case 'year':
      return format({ year: 'numeric' });
    case 'relative': {
      const today = options.now ?? new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const days = Math.round((date.getTime() - start.getTime()) / DAY_MS);
      return new Intl.RelativeTimeFormat(options.locale ?? 'en', { numeric: 'auto' }).format(
        days,
        'day',
      );
    }
    default:
      return format({ day: 'numeric', month: 'long', year: 'numeric' });
  }
}

/** A plain amount such as `1200`, `1,200.50` or `-3`; null when it is not one. */
export function parseAmount(value: string): number | null {
  const text = value.trim().replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '');
  return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}

const decimalsIn = (value: string) => Math.min(/\.(\d+)$/.exec(value.trim())?.[1]?.length ?? 0, 20);

/** Grouped digits, with the decimals as typed: `19.50` is not `19.5`, nor `0.125` `0.13`. */
function formatNumber(amount: number, value: string, locale: string): string {
  const decimals = decimalsIn(value);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

function formatMoney(value: string, currency: string | undefined, locale: string): string {
  const amount = parseAmount(value);
  if (amount === null) return value;
  if (!currency) return formatNumber(amount, value, locale);
  try {
    const style = { style: 'currency', currency } as const;
    const usual = new Intl.NumberFormat(locale, style).resolvedOptions().maximumFractionDigits ?? 2;
    return new Intl.NumberFormat(locale, {
      ...style,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : usual,
      maximumFractionDigits: Math.max(usual, decimalsIn(value)),
    }).format(amount);
  } catch {
    return `${currency} ${formatNumber(amount, value, locale)}`;
  }
}

function formatClock(value: string, locale: string): string {
  const match = CLOCK.exec(value.trim());
  if (!match) return value;
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, Number(match[1]), Number(match[2])),
  );
}

/** How a value reads in a sentence when the tag names no filter. */
export function formatByType(
  value: string,
  type: TemplateVariableType | undefined,
  options: TemplateFormatOptions = {},
): string {
  const locale = options.locale ?? 'en';
  if (type === 'date') return formatDay(value, 'long', options);
  if (type === 'time') return formatClock(value, locale);
  if (type === 'money') return formatMoney(value, options.currency, locale);
  if (type === 'percent') {
    return parseAmount(value) === null ? value : `${value.trim()}%`;
  }
  if (type === 'number') {
    const amount = parseAmount(value);
    return amount === null ? value : formatNumber(amount, value, locale);
  }
  return value;
}

type FilterFn = (
  value: string,
  args: readonly string[],
  options: TemplateFormatOptions,
  variable: TemplateVariable | undefined,
) => string;

const words = (value: string) => value.trim().split(/\s+/).filter(Boolean);

const FILTERS: Readonly<Record<string, FilterFn>> = {
  // `default` is answered before the filters run, when the value is missing.
  default: (value) => value,
  upper: (value) => value.toLocaleUpperCase(),
  lower: (value) => value.toLocaleLowerCase(),
  capitalize: (value) => value.charAt(0).toLocaleUpperCase() + value.slice(1),
  title: (value) =>
    value.replace(
      /\p{L}[\p{L}\p{N}'’]*/gu,
      (word) => word.charAt(0).toLocaleUpperCase() + word.slice(1),
    ),
  trim: (value) => value.trim(),
  first: (value) => words(value)[0] ?? '',
  last: (value) => words(value).at(-1) ?? '',
  initials: (value) =>
    words(value)
      .map((word) => word.charAt(0).toLocaleUpperCase())
      .join(''),
  slug: (value) =>
    value
      .normalize('NFKD')
      .replace(/\p{M}+/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, ''),
  date: (value, args, options) => formatDay(value, args[0] ?? 'long', options),
  time: (value, _args, options) => formatClock(value, options.locale ?? 'en'),
  money: (value, args, options) =>
    formatMoney(value, args[0] || options.currency, options.locale ?? 'en'),
  number: (value, _args, options) => formatByType(value, 'number', options),
  percent: (value, _args, options) => formatByType(value, 'percent', options),
  plural: (value, args) => {
    const [one = '', many = `${one}s`] = args;
    return parseAmount(value) === 1 ? one : many;
  },
  list: (value) =>
    value
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
      .filter(Boolean)
      .map((line) => `• ${line}`)
      .join('\n'),
  label: (value, _args, options, variable) =>
    variable?.options?.find(
      (option) => option.value === value || resolveDynamicValue(option.value, options) === value,
    )?.label ?? value,
};

export const TEMPLATE_FILTERS: readonly string[] = Object.keys(FILTERS);

export function isTemplateFilter(name: string): boolean {
  return Object.hasOwn(FILTERS, name);
}

export function applyTemplateFilters(
  value: string,
  filters: readonly TemplateFilterCall[],
  options: TemplateFormatOptions,
  variable: TemplateVariable | undefined,
): string {
  const shaping = filters.filter((filter) => filter.name !== 'default');
  if (shaping.length === 0) return formatByType(value, variable?.type, options);
  return shaping.reduce(
    (current, filter) =>
      isTemplateFilter(filter.name)
        ? (FILTERS[filter.name]?.(current, filter.args, options, variable) ?? current)
        : current,
    value,
  );
}
