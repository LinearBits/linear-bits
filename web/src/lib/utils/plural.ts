/**
 * Count-aware nouns for user-visible copy.
 *
 * Twenty-odd surfaces hardcoded the plural form beside a computed count, so a
 * one-item case read "1 problems", "1 tests", "1 topics", "1 moves",
 * "Delete 1 reports?" — and one announced "1 collaborator(s)" to screen readers.
 * Reach for these instead of writing the noun out beside a number.
 *
 * English-only by construction: the app ships one locale, and a fake i18n seam
 * here would be more misleading than an honest helper.
 */

/** The noun alone: `plural(1, 'problem')` → "problem". */
export function plural(count: number, one: string, many?: string): string {
  return count === 1 ? one : (many ?? `${one}s`);
}

/**
 * Count and noun together: `countLabel(1, 'problem')` → "1 problem".
 * Non-finite counts render as 0 rather than leaking "NaN" into copy.
 */
export function countLabel(count: number, one: string, many?: string): string {
  const n = Number.isFinite(count) ? count : 0;
  return `${n} ${plural(n, one, many)}`;
}
