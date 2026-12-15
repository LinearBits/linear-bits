import { decodeRoutePart, getHashBody, readCurrentPage, writeAppUrl } from './appRoute';

const SECTION_BODIES = new Set(['city-cast', 'memory-rooms']);

/** Parsed Pattern Verse character focus from the URL hash. */
export interface PatternVerseHashTarget {
  /** Which cast member is in focus; absent means the gallery. */
  characterId?: string | undefined;
}

function verseRouteBody(hash: string, pathname?: string): string | null {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page !== 'pattern-verse') return null;
  return getHashBody(hash);
}

/** True when the current URL is the Pattern Verse route. */
export function isPatternVerseHash(hash: string, pathname?: string): boolean {
  return verseRouteBody(hash, pathname) !== null;
}

/**
 * Parse Pattern Verse hashes on `/learn/pattern-verse`:
 * - `#c/{characterId}` — focus that cast member
 * - `#city-cast` / `#memory-rooms` — in-page section anchors (gallery)
 * - empty / anything else — gallery
 */
export function parsePatternVerseHash(
  hash: string,
  pathname?: string,
): PatternVerseHashTarget | null {
  const rest = verseRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest || SECTION_BODIES.has(rest)) return {};
  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  if (parts[0] === 'c' && parts[1]) return { characterId: parts[1] };
  return {};
}

/** Hash body for a character focus — `c/{id}`, or '' for the gallery. */
export function patternVerseHashBody(characterId?: string | null): string {
  const id = typeof characterId === 'string' ? characterId.trim() : '';
  return id ? `c/${encodeURIComponent(id)}` : '';
}

/**
 * Write character focus. Clearing a `#c/…` hash returns to the gallery.
 * Section anchors (`#city-cast`, `#memory-rooms`) are left in place.
 */
export function writePatternVerseHash(
  characterId?: string | null,
  opts?: { replace?: boolean },
): void {
  if (typeof location === 'undefined') return;
  if (readCurrentPage() !== 'pattern-verse') return;
  const body = patternVerseHashBody(characterId);
  if (!body) {
    const current = getHashBody(location.hash);
    if (SECTION_BODIES.has(current)) return;
    if (current && !current.startsWith('c/')) return;
  }
  writeAppUrl('pattern-verse', body, { replace: opts?.replace !== false });
}
