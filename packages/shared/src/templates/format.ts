import type { TemplateFilterCall } from './parse';
import type { TemplateVariable, TemplateVariableType } from './types';

export interface TemplateFormatOptions {
  readonly locale?: string | undefined;
  /** ISO 4217 code used for `money` values that do not name their own currency. */
  readonly currency?: string | undefined;
  readonly now?: Date | undefined;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 86_400_000;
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

/**
 * Work out a default such as `@today`, `@today+7d`, `@today+3b` (working days),
 * `@today-1m`, `@next:monday`, `@monthStart`, `@monthEnd`, `@month`, `@year`,
 * `@quarter`, `@now` or `@now+30`. Anything else is already the value.
 */
export function resolveDynamicValue(value: string, options: TemplateFormatOptions = {}): string {
  if (!value.startsWith('@')) return value;
  const now = options.now ?? new Date();
  const shift = /^@today(?:([+-]\d{1,4})([dbwmy]))?$/.exec(value);
  if (shift) return isoDay(shift[1] ? shiftDate(now, Number(shift[1]), shift[2] ?? 'd') : now);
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
  switch (value) {
    case '@tomorrow':
      return isoDay(shiftDate(now, 1, 'd'));
    case '@monthStart':
      return isoDay(new Date(now.getFullYear(), now.getMonth(), 1));
    case '@monthEnd':
      return isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    case '@month':
      return new Intl.DateTimeFormat(options.locale ?? 'en', {
        month: 'long',
        year: 'numeric',
      }).format(now);
    case '@year':
      return String(now.getFullYear());
    case '@quarter':
      return `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`;
    default:
      return value;
  }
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

function formatMoney(value: string, currency: string | undefined, locale: string): string {
  const amount = parseAmount(value);
  if (amount === null) return value;
  if (!currency) return new Intl.NumberFormat(locale).format(amount);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      ...(Number.isInteger(amount) ? { minimumFractionDigits: 0 } : {}),
    }).format(amount);
  } catch {
    return `${currency} ${new Intl.NumberFormat(locale).format(amount)}`;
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
    return amount === null ? value : new Intl.NumberFormat(locale).format(amount);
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
  label: (value, _args, _options, variable) =>
    variable?.options?.find((option) => option.value === value)?.label ?? value,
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
