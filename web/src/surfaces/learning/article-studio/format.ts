import { plural } from '@/lib/utils/plural';
import { memoizePure, once } from '@/lib/utils/pureMemo';

const countFormat = once(() => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }));

const decimalFormat = memoizePure(
  (digits: number) =>
    new Intl.NumberFormat(undefined, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  16,
);

const percentFormat = memoizePure(
  (digits: number) =>
    new Intl.NumberFormat(undefined, {
      style: 'percent',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  16,
);

function finite(value: number): number {
  return Number.isFinite(value) ? value || 0 : 0;
}

/** A whole number in the reader's locale. */
export function formatCount(value: number): string {
  return countFormat().format(finite(value));
}

/** Count and noun together, with the count in the reader's locale: `countOf(1, 'room')` → "1 room". */
export function countOf(count: number, one: string, many?: string): string {
  const n = finite(count);
  return `${formatCount(n)} ${plural(n, one, many)}`;
}

/** A figure with a fixed number of decimals, in the reader's locale. */
export function formatDecimal(value: number, digits = 2): string {
  return decimalFormat(digits).format(finite(value));
}

/** A 0–1 fraction as a percentage: `formatPercent(0.425)` → "43%". */
export function formatPercent(fraction: number, digits = 0): string {
  return percentFormat(digits).format(finite(fraction));
}

/** Reading time: `formatDuration(125)` → "2h 5m", `formatDuration(45)` → "45m". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(finite(minutes)));
  const hours = Math.floor(total / 60);
  return hours ? `${formatCount(hours)}h ${total % 60}m` : `${total}m`;
}

/** How much of a list is on screen: "Showing 3 of 12 articles", or "12 articles" when it all is. */
export function showingOf(shown: number, total: number, one: string, many?: string): string {
  if (shown >= total) return countOf(total, one, many);
  return `Showing ${formatCount(shown)} of ${countOf(total, one, many)}`;
}
