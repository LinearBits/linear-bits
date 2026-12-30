import { hasOwn } from '@/lib/runtime/hasOwn';

/** Studio share keys (`track`/`category` map to their `*Id` fields). */
export const SHARE_QUERY_KEYS = [
  'page',
  'item',
  'id',
  'tab',
  'drill',
  'coach',
  'input',
  'animation',
  'mode',
  'focus',
  'track',
  'category',
  'theme',
  'palette',
  'themePreset',
  'dir',
  'room',
  'sessionKind',
  'guestToken',
  'variant',
] as const;

/** Route filters belong to their page and must not leak into another route. */
const ROUTE_QUERY_KEYS = ['palace', 'chamber', 'series', 'topic', 'tag', 'q', 'sort'] as const;

/**
 * One-shot params read by specific pages. A hop to any other page drops them, so
 * an article's `recall=1` or an onboarding `pattern=` never rides along into the
 * next screen and changes what it shows.
 */
const PAGE_SCOPED_QUERY_KEYS: Readonly<Record<string, readonly string[]>> = {
  recall: ['articles', 'workspace', 'course'],
  recallResult: ['onboarding', 'course'],
  poker: ['home', 'interview'],
  tool: ['interview'],
  pattern: ['onboarding'],
  addProblem: ['workspace'],
  view: ['interview', 'learn-memory', 'workspace', 'course'],
};

/**
 * Which document a page shows, carried in its URL: `canvas` is the problem
 * whose study canvas `/interview` opens. It survives the page's own share
 * rewrites (a reload reopens the same canvas) and drops on a hop elsewhere.
 */
const PAGE_STATE_KEYS: Readonly<Record<string, string>> = {
  skills: 'tech',
  question: 'tech',
  interviewer: 'tech',
  review: 'tech',
  canvas: 'interview',
  company: 'plans',
  practiceSet: 'plans',
  practiceView: 'plans',
  mock: 'plans',
  graph: 'course',
  chapter: 'learn-memory',
  drawer: 'learn-memory',
  world: 'learn-memory',
  kind: 'learn-memory',
  map: 'learn-memory',
  mcp: 'profile',
};

/**
 * Overlays a page component hosts (problem replay, memory room, quiz, …). They
 * survive in-page rewrites — paging the studio keeps the room open — and drop
 * on a hop to another page, whose components could not reopen them.
 */
const PAGE_OVERLAY_KEYS = [
  'anim',
  'animv',
  'memroom',
  'plate',
  'similar',
  'scribble',
  'quiz',
  'scene',
  'house',
  'extdrawer',
] as const;

/** Overlays the app chrome hosts (Quick Scratch, Game Dojo, settings); they follow every page. */
export const GLOBAL_OVERLAY_KEYS = ['scratch', 'game', 'level', 'settings'] as const;

// Practice's sheet is also a page-owned deep link (PAGE_STATE_KEYS).
export const OVERLAY_QUERY_KEYS = [
  'practiceSet',
  ...PAGE_OVERLAY_KEYS,
  ...GLOBAL_OVERLAY_KEYS,
] as const;

export type OverlayKey = (typeof OVERLAY_QUERY_KEYS)[number];

const PAGE_OVERLAY_KEY_SET = new Set<string>(PAGE_OVERLAY_KEYS);
const GLOBAL_OVERLAY_KEY_SET = new Set<string>(GLOBAL_OVERLAY_KEYS);

/** Non-share query params preserved across share rewrites (e.g. project snapshots). */
const PRESERVED_SEARCH_KEYS = new Set(['state', 'embed', 'ro', 'frame']);

/** Studio Library gallery filter/view params preserved across in-place rewrites (e.g. theme toggle). */
const STUDIO_LIBRARY_QUERY_KEYS = new Set([
  'view',
  'blind',
  'sheet',
  'list',
  'diff',
  'status',
  'access',
  'q',
  'pattern',
  'company',
]);

/**
 * Whether a share rewrite keeps `key`: snapshot/embed flags and chrome overlays
 * always, page overlays only while the rewrite stays on the same page, and
 * Studio Library filter/view params while staying in the gallery view.
 */
export function shareRewriteKeeps(
  key: string,
  samePage: boolean,
  page?: string,
  galleryOpen = false,
): boolean {
  if (PRESERVED_SEARCH_KEYS.has(key) || GLOBAL_OVERLAY_KEY_SET.has(key)) return true;
  if (samePage && page === 'tech' && key === 'tab') return true;
  if (samePage && galleryOpen && page === 'workspace' && STUDIO_LIBRARY_QUERY_KEYS.has(key))
    return true;
  if (samePage && page !== undefined && hasOwn(PAGE_STATE_KEYS, key))
    return PAGE_STATE_KEYS[key] === page;
  return samePage && PAGE_OVERLAY_KEY_SET.has(key);
}

const SHARE_QUERY_KEY_SET = new Set<string>([...SHARE_QUERY_KEYS, ...ROUTE_QUERY_KEYS]);

export function parseSearchString(search: string): URLSearchParams {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  return new URLSearchParams(raw);
}

/** Drop studio share keys and route filters; keep embed/state and other params. */
export function searchWithoutShareParams(search: string, keepCourseTopic = false): string {
  const params = parseSearchString(search);
  const kept = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (!SHARE_QUERY_KEY_SET.has(key) || (keepCourseTopic && key === 'topic'))
      kept.append(key, value);
  }
  const qs = kept.toString();
  return qs ? `?${qs}` : '';
}

const CHECKOUT_RETURN_KEYS = ['billing', 'credits'] as const;

/**
 * Search string for a non-workspace app page: drop studio share keys, then
 * drop checkout-return markers and project snapshots that belong on another
 * route. Profile, onboarding, and `/subscribed` keep `billing`/`credits` so
 * Stripe returns still land. Snapshots stay only on the studio path.
 */
function keepsCheckoutReturn(page: string): boolean {
  return page === 'profile' || page === 'onboarding' || page === 'subscribed';
}

/**
 * Drop page-scoped keys this page does not own, and — on a hop off the page —
 * its route filters and page overlays; true when anything was removed.
 */
function dropPageScopedKeys(params: URLSearchParams, page: string, fromPage?: string): boolean {
  let dropped = false;
  const drop = (key: string) => {
    if (!params.has(key)) return;
    params.delete(key);
    dropped = true;
  };
  for (const [key, owners] of Object.entries(PAGE_SCOPED_QUERY_KEYS)) {
    if (!owners.includes(page)) drop(key);
  }
  // Studio Library owns only `view=grouped`; drop other pages' `view` values on hops in.
  if (page === 'workspace' && fromPage !== 'workspace' && params.get('view') !== 'grouped') {
    drop('view');
  }
  const hadCompany = params.has('company');
  for (const [key, owner] of Object.entries(PAGE_STATE_KEYS)) {
    if (owner !== page) drop(key);
  }
  // `/learn/plans?company=<id>&level=mid` uses `level` as the target engineering
  // seniority; drop it on hops off `plans` unless a Game Dojo overlay owns it.
  if (page !== 'plans' && !params.has('game') && (fromPage === 'plans' || hadCompany)) {
    drop('level');
  }
  if (fromPage !== page) {
    for (const key of ROUTE_QUERY_KEYS) drop(key);
    for (const key of PAGE_OVERLAY_KEYS) drop(key);
  }
  return dropped;
}

/**
 * `fromPage` is the page the URL is on now: page overlays (and, on the studio,
 * route filters) survive only while it equals `page`. Omitted, the write is
 * treated as a hop.
 */
export function searchForAppPage(
  search: string,
  page: 'workspace' | 'profile' | 'onboarding' | string,
  fromPage?: string | null,
): string {
  const from = fromPage ?? undefined;
  if (page === 'workspace') {
    const params = parseSearchString(search);
    // Re-serialise only when something was dropped, so studio URLs keep their encoding.
    if (!dropPageScopedKeys(params, page, from)) {
      return search.startsWith('?') || search === '' ? search : `?${search}`;
    }
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }
  // Route filters drop even on a same-page write: the nav entry for the page you
  // are on is how a learner gets back to its unfiltered home. Pages that keep a
  // filter in the URL write it through `replaceAppUrl` themselves.
  const params = parseSearchString(
    searchWithoutShareParams(search, page === 'course' && from === page),
  );
  if (!keepsCheckoutReturn(page)) {
    for (const key of CHECKOUT_RETURN_KEYS) params.delete(key);
  }
  params.delete('state');
  dropPageScopedKeys(params, page, from);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
