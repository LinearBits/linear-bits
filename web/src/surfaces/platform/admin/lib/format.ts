import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { currencyExponent, minorToMajor } from '@linearbits/shared/billing/money';

interface Formatters {
  readonly dateTime: Map<string, Intl.DateTimeFormat>;
  readonly number: Map<string, Intl.NumberFormat>;
}

const FORMATTERS_TOKEN = createRuntimeToken<Formatters>('admin/lib/format');

function formatters(): Formatters {
  return currentAppRuntime().get(FORMATTERS_TOKEN, () => ({
    dateTime: new Map(),
    number: new Map(),
  }));
}

/** What `Date.prototype.toLocaleString()` resolves to when given no options. */
const LOCALE_DATE_TIME: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
};

export const READABLE_DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
};

/**
 * The runtime-locale formatter for `options`, built once per distinct options.
 * Throws the way the constructor does (an invalid `timeZone`).
 */
export function dateTimeFormat(
  options: Intl.DateTimeFormatOptions = LOCALE_DATE_TIME,
): Intl.DateTimeFormat {
  const { dateTime } = formatters();
  const key = JSON.stringify(options);
  let format = dateTime.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, options);
    dateTime.set(key, format);
  }
  return format;
}

/**
 * Formats an ISO timestamp with `toLocaleString()` semantics (or the given
 * options). An unparseable value reads 'Invalid Date', as before.
 */
export function formatDateTime(iso: string, options?: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  return dateTimeFormat(options).format(date);
}

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const { number } = formatters();
  const key = JSON.stringify(options);
  let format = number.get(key);
  if (!format) {
    format = new Intl.NumberFormat(undefined, options);
    number.set(key, format);
  }
  return format;
}

export type MoneyOptions = {
  /** ISO code: the locale's currency style; a code Intl rejects falls back to "12.34 CODE". */
  currency?: string;
  /** Fraction digits of the plain `$` form (whole dollars by default) and the code form (two). */
  fraction?: number;
  /** `code` renders "12.34 USD" with the code exactly as given — no locale styling. */
  style?: 'symbol' | 'code';
};

export function formatMoney(
  cents: number,
  { currency, fraction, style = 'symbol' }: MoneyOptions = {},
): string {
  const exp = currencyExponent(currency || 'usd');
  const amount = minorToMajor(cents, currency || 'usd');
  if (!currency) {
    // The sign leads the symbol: a negative margin read "$-1,234".
    const digits = fraction ?? 0;
    const magnitude = Math.abs(amount);
    const negative = amount < 0 && Number(magnitude.toFixed(digits)) !== 0;
    return `${negative ? '-' : ''}$${numberFormat({ maximumFractionDigits: digits }).format(magnitude)}`;
  }
  if (style === 'symbol') {
    const code = currency.toUpperCase();
    try {
      return numberFormat({ style: 'currency', currency: code }).format(amount);
    } catch {
      return `${amount.toFixed(fraction ?? exp)} ${code}`;
    }
  }
  return `${amount.toFixed(fraction ?? exp)} ${currency}`;
}

/** A 0–1 ratio as a whole percentage. */
export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

const STAMP_DATE_TIME: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

/** "3h ago · Sep 22, 2026, 3:04 PM" — relative for scanning, absolute for "when exactly". */
export function stampedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${relativeTime(iso)} · ${dateTimeFormat(STAMP_DATE_TIME).format(date)}`;
}
