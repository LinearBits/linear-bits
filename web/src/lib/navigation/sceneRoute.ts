import { decodeRoutePart, getHashBody, pathnameRest, pushAppUrl, replaceAppUrl } from './appRoute';
import { memoryHubPath } from './memoryHubRoute';

/** Parsed Scene Book deep-link target from the URL hash. */
export interface SceneHashTarget {
  /** Which problem's spread is open; absent means the first spread. */
  problemId?: string | undefined;
}

function sceneRouteBody(hash: string, pathname?: string): string | null {
  const current =
    pathname !== undefined
      ? pathnameRest(pathname)
      : typeof location !== 'undefined'
        ? pathnameRest(location.pathname)
        : '';
  if (
    current === 'learn/scenes' ||
    current === 'learn/memory/rooms' ||
    current.startsWith('learn/memory/rooms/')
  ) {
    return getHashBody(hash);
  }
  return null;
}

/** True when the current URL is the Scene Book route. */
export function isSceneHash(hash: string, pathname?: string): boolean {
  return sceneRouteBody(hash, pathname) !== null;
}

/**
 * Parse Scene Book hash routes on `/learn/scenes`:
 * - `/learn/scenes#` — open at the first spread
 * - `/learn/scenes#p/{problemId}` — open the spread holding that problem
 */
export function parseSceneHash(hash: string, pathname?: string): SceneHashTarget | null {
  const rest = sceneRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest) return {};
  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  if (parts[0] === 'p' && parts[1]) return { problemId: parts[1] };
  return {};
}

/** Hash body for a Scene Book target — `p/{problemId}`, or '' for the first spread. */
export function sceneHashBody(problemId?: string | null): string {
  const id = typeof problemId === 'string' ? problemId.trim() : '';
  return id ? `p/${encodeURIComponent(id)}` : '';
}

/**
 * Write the Scene Book route without a reload. Replaces by default so paging
 * through the book does not stack history entries; pass `{ replace: false }`
 * when the navigation is a deliberate jump (e.g. from a problem surface).
 */
export function writeSceneHash(problemId?: string | null, opts?: { replace?: boolean }): void {
  if (typeof location === 'undefined') return;
  if (sceneRouteBody(location.hash, location.pathname) === null) return;
  const body = sceneHashBody(problemId);
  const url = `${memoryHubPath('rooms')}${location.search || ''}${body ? `#${body}` : ''}`;
  if (opts?.replace !== false) replaceAppUrl(url);
  else pushAppUrl(url);
}
