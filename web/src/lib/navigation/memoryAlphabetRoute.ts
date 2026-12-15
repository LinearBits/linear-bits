import { decodeRoutePart, getHashBody, readCurrentPage, writeAppUrl } from './appRoute';

/** Studio modes on `/learn/memory-alphabet`. */
const MEMORY_ALPHABET_MODES = ['build', 'room', 'stories', 'spell', 'drill', 'rules'] as const;

export type MemoryAlphabetMode = (typeof MEMORY_ALPHABET_MODES)[number];

const MODE_SET = new Set<string>(MEMORY_ALPHABET_MODES);

export interface MemoryAlphabetHashTarget {
  mode: MemoryAlphabetMode;
}

function alphabetRouteBody(hash: string, pathname?: string): string | null {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page !== 'memory-alphabet') return null;
  return getHashBody(hash);
}

/** True when the current URL is the Memory alphabet route. */
export function isMemoryAlphabetHash(hash: string, pathname?: string): boolean {
  return alphabetRouteBody(hash, pathname) !== null;
}

/**
 * Parse Memory alphabet hashes on `/learn/memory-alphabet`:
 * - `#` or `#build` — the build studio
 * - `#room` / `#stories` / `#spell` / `#drill` / `#rules` — that studio
 *
 * Unknown bodies, the retired `#classic-board` among them, read as build.
 */
export function parseMemoryAlphabetHash(
  hash: string,
  pathname?: string,
): MemoryAlphabetHashTarget | null {
  const rest = alphabetRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest || rest === 'build') return { mode: 'build' };
  const body = decodeRoutePart(rest.split('/')[0] ?? '');
  if (MODE_SET.has(body)) return { mode: body as MemoryAlphabetMode };
  return { mode: 'build' };
}

/** Hash body for a studio mode. Build is the empty hash. */
function memoryAlphabetHashBody(mode: MemoryAlphabetMode): string {
  return mode === 'build' ? '' : mode;
}

/** Write a studio mode hash. */
export function writeMemoryAlphabetHash(
  mode: MemoryAlphabetMode,
  opts?: { replace?: boolean },
): void {
  if (typeof location === 'undefined') return;
  if (readCurrentPage() !== 'memory-alphabet') return;
  writeAppUrl('memory-alphabet', memoryAlphabetHashBody(mode), {
    replace: opts?.replace !== false,
  });
}
