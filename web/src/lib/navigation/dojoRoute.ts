import {
  currentAppHref,
  decodeRoutePart,
  getAppBasePath,
  getHashBody,
  readCurrentPage,
  writeAppUrl,
} from './appRoute';

export type DojoTab = 'arcade' | 'duel' | 'quiz';

export function readDojoTab(pathname?: string): DojoTab {
  const path = pathname ?? (typeof location !== 'undefined' ? location.pathname : '/learn/dojo');
  if (readCurrentPage(path) !== 'dojo') return 'arcade';
  const base = getAppBasePath();
  const stripped = base && path.startsWith(base) ? path.slice(base.length) : path;
  if (stripped.startsWith('/learn/dojo/duel') || stripped.startsWith('/dojo/duel')) return 'duel';
  if (stripped.startsWith('/learn/dojo/quiz') || stripped.startsWith('/blindspot-test')) {
    return 'quiz';
  }
  return 'arcade';
}

export function dojoTabHref(tab: DojoTab): string {
  const base = `${getAppBasePath()}/learn/dojo`;
  if (tab === 'arcade') return base;
  return `${base}/${tab}`;
}

/** Parsed Dojo Hub deep-link target from the URL hash. */
export interface DojoHashTarget {
  /** Which dojo game is open; absent means the hub grid. */
  gameId?: string | undefined;
  /** Level within the game. */
  levelId?: string | undefined;
}

function dojoRouteBody(hash: string, pathname?: string): string | null {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page !== 'dojo') return null;
  return getHashBody(hash);
}

/**
 * Parse Dojo hash routes on `/learn/dojo`:
 * - `/learn/dojo#` — the hub grid
 * - `/learn/dojo#g/{gameId}` — a game at its resume point
 * - `/learn/dojo#g/{gameId}/{levelId}` — a specific level
 */
export function parseDojoHash(hash: string, pathname?: string): DojoHashTarget | null {
  const rest = dojoRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest) return {};
  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  if (parts[0] === 'g' && parts[1]) {
    const target: DojoHashTarget = { gameId: parts[1] };
    if (parts[2]) target.levelId = parts[2];
    return target;
  }
  return {};
}

/**
 * Fired on window after every {@link writeDojoHash}. Prefer
 * {@link subscribeAppUrl} for new listeners — writeDojoHash goes through
 * writeAppUrl — but keep this for existing dojo/vim same-route sync.
 */
const DOJO_NAVIGATE_EVENT = 'dojo:navigate';

/**
 * `history.state` key: how many entries a game opened from the hub grid has
 * stacked above it. In-place rewrites keep the entry's state, so the level
 * sync's replaces carry it along.
 */
const HUB_DEPTH_KEY = 'dojoHubDepth';

function hubDepthOf(state: unknown): number | null {
  if (!state || typeof state !== 'object') return null;
  const value = (state as Record<string, unknown>)[HUB_DEPTH_KEY];
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** Depth the next pushed game entry sits at, or null when the current entry is not hub-rooted. */
function nextHubDepth(): number | null {
  if (typeof history === 'undefined') return null;
  const here = parseDojoHash(location.hash, location.pathname);
  if (here === null) return null;
  if (!here.gameId) return 1;
  const depth = hubDepthOf(history.state);
  return depth === null ? null : depth + 1;
}

/**
 * Write the Dojo route without a full page reload. Uses `writeAppUrl` so
 * `subscribeAppUrl` listeners fire. Defaults to push (back/forward between
 * games); pass `{ replace: true }` for in-place corrections.
 */
export function writeDojoHash(target?: DojoHashTarget | null, opts?: { replace?: boolean }): void {
  if (typeof location === 'undefined') return;
  let hashBody = '';
  const gameId = target?.gameId?.trim();
  const levelId = target?.levelId?.trim();
  if (gameId) {
    hashBody = `g/${encodeURIComponent(gameId)}`;
    if (levelId) {
      hashBody += `/${encodeURIComponent(levelId)}`;
    }
  }
  const replace = opts?.replace === true;
  const depth = replace || !gameId ? null : nextHubDepth();
  const before = currentAppHref();
  // Push-by-default (unlike writeAppUrl's replace default) so game hops stack.
  writeAppUrl('dojo', hashBody, { replace });
  if (depth !== null && currentAppHref() !== before && typeof history !== 'undefined') {
    // Mark the entry just pushed with how far it sits above the hub grid.
    const state: unknown = history.state;
    history.replaceState(
      { ...(state && typeof state === 'object' ? state : {}), [HUB_DEPTH_KEY]: depth },
      '',
      location.href,
    );
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DOJO_NAVIGATE_EVENT));
  }
}

/** Close anyway if the browser never reports the traversal. */
const RETURN_TO_HUB_FALLBACK_MS = 600;
const RETURN_TO_HUB_CHECK_EVENT = 'dojo:return-to-hub-check';
const RETURN_TO_HUB_RESET_EVENT = 'dojo:return-to-hub-reset';

function isReturningToHub(): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { busy: false };
  window.dispatchEvent(new CustomEvent(RETURN_TO_HUB_CHECK_EVENT, { detail }));
  return detail.busy;
}

/**
 * Leave a game for the hub grid, then run `onArrive`. A game opened from the
 * hub stacked entries above it, so this goes back over them: rewriting the top
 * entry into the hub left a second copy of the hub in history, and the next
 * Back did nothing (or reopened the game at an earlier level). A deep-linked
 * game has no hub entry under it and is rewritten in place, as before.
 */
export function returnToDojoHub(onArrive: () => void): void {
  if (isReturningToHub()) return;
  const depth = typeof history === 'undefined' ? null : hubDepthOf(history.state);
  if (depth === null || typeof window === 'undefined') {
    writeDojoHash(null, { replace: true });
    onArrive();
    return;
  }
  let settled = false;
  let timer = 0;
  const markBusy = (event: Event) => {
    const detail = (event as CustomEvent<{ busy: boolean }>).detail;
    if (detail) detail.busy = true;
  };
  const cleanup = () => {
    settled = true;
    window.removeEventListener('popstate', arrive);
    window.removeEventListener(RETURN_TO_HUB_CHECK_EVENT, markBusy);
    window.removeEventListener(RETURN_TO_HUB_RESET_EVENT, cleanup);
    window.clearTimeout(timer);
  };
  const arrive = () => {
    if (settled) return;
    cleanup();
    // A traversal that did not land on the hub grid is corrected in place.
    if (parseDojoHash(location.hash, location.pathname)?.gameId) {
      writeDojoHash(null, { replace: true });
    }
    onArrive();
  };
  window.addEventListener(RETURN_TO_HUB_CHECK_EVENT, markBusy);
  window.addEventListener(RETURN_TO_HUB_RESET_EVENT, cleanup);
  window.addEventListener('popstate', arrive);
  timer = window.setTimeout(arrive, RETURN_TO_HUB_FALLBACK_MS);
  history.go(-depth);
}

/** Test seam: forget a traversal a test left in flight. */
export function resetDojoRouteForTests(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(RETURN_TO_HUB_RESET_EVENT));
}
