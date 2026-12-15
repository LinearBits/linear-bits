/**
 * `toLocaleDateString` with an options bag builds a fresh Intl.DateTimeFormat on
 * every call (V8 caches only the no-options form), and note lists format one
 * date per row on every render.
 */
const NOTE_DATE = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

/** "Jul 9, 2026" in the reader's locale — same output as the old per-call `toLocaleDateString`. */
export function formatNoteDate(at: number): string {
  const date = new Date(at);
  // `format` throws on an invalid date where `toLocaleDateString` returned this
  // string; a finite but out-of-range stamp passes the store's validation.
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : NOTE_DATE.format(date);
}
