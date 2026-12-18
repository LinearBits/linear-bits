import {
  decodeRoutePart,
  getAppBasePath,
  getHashBody,
  pushAppUrl,
  readCurrentPage,
  replaceAppUrl,
} from './appRoute';
import { isMemoryRecallPath } from './memoryHubRoute';
import { parseSearchString, searchForAppPage } from './shareQuery';

/** Studio modes on `/learn/memory/recall?view=alphabet`. */
const MEMORY_ALPHABET_MODES = ['build', 'stories', 'spell', 'drill', 'rules'] as const;

export type MemoryAlphabetMode = (typeof MEMORY_ALPHABET_MODES)[number];

const MODE_SET = new Set<string>(MEMORY_ALPHABET_MODES);

export interface MemoryAlphabetHashTarget {
  mode: MemoryAlphabetMode;
}

function alphabetRouteBody(hash: string, pathname?: string): string | null {
  const path = pathname ?? (typeof location !== 'undefined' ? location.pathname : '');
  if (!isMemoryRecallPath(path)) return null;
  return getHashBody(hash);
}

/** True when the current URL is the Memory recall / alphabet route. */
export function isMemoryAlphabetHash(hash: string, pathname?: string): boolean {
  return alphabetRouteBody(hash, pathname) !== null;
}

/**
 * Parse Memory alphabet hashes on `/learn/memory/recall?view=alphabet`:
 * - `#` or `#build` — the build studio
 * - `#stories` / `#spell` / `#drill` / `#rules` — that studio / rules drawer
 *
 * Unknown bodies (`#room` and `#classic-board` among them) read as `build`.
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

/** Write a studio mode hash on `/learn/memory/recall?view=alphabet`. */
export function writeMemoryAlphabetHash(
  mode: MemoryAlphabetMode,
  opts?: { replace?: boolean },
): void {
  if (typeof location === 'undefined') return;
  if (!isMemoryRecallPath(location.pathname)) return;
  const search = searchForAppPage(location.search, 'learn-memory', readCurrentPage());
  const params = parseSearchString(search);
  params.set('view', 'alphabet');
  const qs = params.toString();
  const body = memoryAlphabetHashBody(mode);
  const url = `${getAppBasePath()}/learn/memory/recall${qs ? `?${qs}` : ''}${body ? `#${body}` : ''}`;
  if (opts?.replace === false) pushAppUrl(url);
  else replaceAppUrl(url);
}
