import { PAGE_SEGMENTS, type AppPage } from './routeDefs';
import {
  LEGACY_PATH_PAGES,
  MOVED_PATH_PAGES,
  NESTED_PAGES,
  SIMPLE_ROUTES as GENERATED_SIMPLE_ROUTES,
} from './routeManifest.generated';

export type { AppPage };

/**
 * One plain page navigation: leave the studio behind, set the route, push the
 * page's canonical URL. `learnMode` additionally flips the workspace into learn
 * mode, which the learning surfaces do on the way in so the chrome they share
 * with the studio does not come up in whatever mode the last problem left it.
 */
export interface SimpleRoute {
  readonly page: AppPage;
  readonly learnMode?: true;
  /**
   * A sub-path inside a page that owns its own router (`'/resumes'` under
   * `/jobs`), or a section hash (`'#jobs'` on `/profile`). The navigation lands
   * there with no carried-over query string.
   */
  readonly path?: `/${string}` | `#${string}`;
}

/** Scheduling's home inside Jobs mode, under `/jobs`. Learn's `/calendly` hands off to it. */
export const JOBS_SCHEDULER_SUBPATH = '/pipeline/scheduler';

/**
 * Pages whose `enter*` navigator is nothing but that plain navigation, keyed by
 * the navigator's own name. Generated from each page's `nav.navigators` in its
 * `*.route.ts` declaration.
 *
 * WHY a table rather than a navigator apiece: these were byte-identical bodies
 * differing only in the page name, and each one cost a `useCallback` in
 * `useAppNavigation` plus an entry in the navigation context's dependency
 * array. A page added by copy-paste could silently lose the
 * `guardPendingRecordingNavigation` wrapper that asks before walking away from
 * a live interview recording, or land in the object but not the dep array and
 * go stale. Navigators built from this table cannot drop the guard and have no
 * dep array to forget.
 *
 * Only genuinely plain pages belong here. Anything that touches more state than
 * these three steps stays a hand-written callback: `enterLearn` resets the
 * track/category and picks a hub page, `enterMobile` writes a deck hash,
 * `enterAdmin` reloads the document. Interviews, Scheduling, and Certifications
 * are My Learning tabs, so their navigators go straight to `enterLearn(tab)`
 * rather than through the redirect pages.
 */
export const SIMPLE_ROUTES = GENERATED_SIMPLE_ROUTES satisfies Readonly<
  Record<`enter${string}`, SimpleRoute>
>;

/** Navigator names this table owns. */
export type SimpleRouteName = keyof typeof SIMPLE_ROUTES;

/**
 * The plain half of the workspace navigation context, derived from the table so
 * the two can never disagree: `WorkspaceNavigationCtx extends SimpleEnters`
 * rather than restating each member, and a table entry is therefore a typed
 * context member the moment it is written.
 *
 * `-readonly` because the table is `as const`: without it the mapped type would
 * inherit that modifier and hand the context read-only members, which is a
 * needless difference from every other navigator on it.
 */
export type SimpleEnters = { -readonly [K in keyof typeof SIMPLE_ROUTES]: () => void };

/**
 * Pre-nesting top-level paths that redirect to their page: each page's exact
 * `redirects` in its `*.route.ts`. `dojo` also covers the legacy standalone-app
 * path — the hash body (game/level target) carries over unchanged since the
 * hash scheme is identical nested.
 */
export const LEGACY_LEARN_PATHS: Readonly<Record<string, AppPage>> = LEGACY_PATH_PAGES;

/**
 * Pages that own every deeper segment under their own path (`nested: true` in
 * their `*.route.ts`). Exported so the transport-status allowlist test can walk
 * the real families instead of restating them — a family the static server does
 * not answer 200 for is a deep link that 404s.
 */
export const NESTED_PAGE_FAMILIES: ReadonlySet<AppPage> = new Set<AppPage>(NESTED_PAGES);

/**
 * Jobs sub-paths that stay public while the module is an admin preview: the
 * Job Companion's privacy policy and support page, which the Chrome Web Store
 * listing links to. Learn's route table serves them without the audience gate.
 */
const JOBS_PUBLIC_SUBPATHS = [
  '/legal/browser-extension-privacy',
  '/support/browser-extension',
] as const;

/** A résumé shared by link: `/r/{slug}`. Public, like the extension pages. */
const JOBS_SHARED_RESUME = /^\/r\/(?:[a-z0-9]+-){0,8}[a-z0-9]{10,32}$/;

/** The public Jobs sub-path `pathname` names (trailing slash ignored), if any. */
export function jobsPublicSubpath(pathname: string): string | null {
  const base = pagePath('jobs');
  if (!pathname.startsWith(`${base}/`)) return null;
  const rest = pathname.slice(base.length).replace(/\/+$/, '');
  if (JOBS_SHARED_RESUME.test(rest)) return rest;
  return (JOBS_PUBLIC_SUBPATHS as readonly string[]).includes(rest) ? rest : null;
}

/**
 * Sub-trees that moved out from under another page, keyed by their old path
 * prefix: each page's `subtree` redirects in its `*.route.ts`. Trailing segments
 * carry over, so `/experiments/mind-map-atlas/graphs` lands on
 * `/learn/mind-maps/graphs`.
 */
export const MOVED_PATH_PREFIXES: Readonly<Record<string, Pick<SimpleRoute, 'page' | 'path'>>> =
  MOVED_PATH_PAGES;

import { hasOwn } from '@/lib/runtime/hasOwn';
import { searchForAppPage } from './shareQuery';

/**
 * The legacy page a bare top-level segment redirects to. Own keys only: the
 * segment comes straight from the address bar, and a plain lookup (or `in`)
 * answers `/constructor` and `/__proto__` with an `Object.prototype` member.
 */
function legacyLearnPage(rest: string): AppPage | null {
  return hasOwn(LEGACY_LEARN_PATHS, rest) ? (LEGACY_LEARN_PATHS[rest] ?? null) : null;
}

/** Vite base path without trailing slash, e.g. "" or "/linear-pad". */
export function getAppBasePath(): string {
  const base = (import.meta.env.BASE_URL || '/').trim() || '/';
  if (base === '/') return '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

/** Canonical pathname for a page, e.g. "/learn/mobile" or "/linear-pad/". */
export function pagePath(page: AppPage): string {
  return `${getAppBasePath()}/${PAGE_SEGMENTS[page]}`;
}

/**
 * Every top-level page. Exhaustive by construction — `PAGE_SEGMENTS` and the
 * `AppPage` union are both read from `ROUTE_DEFS`, so a page cannot be in one
 * and not the other.
 * The SEO suite walks this to prove each page is either indexable or disallowed.
 */
export const APP_PAGES = Object.keys(PAGE_SEGMENTS) as readonly AppPage[];

/**
 * Pre-nesting top-level pathnames the SPA still answers with 200 (`/plans`,
 * `/dojo`, …). Each one is a second URL for a page that already has a canonical
 * path, so robots.txt has to name them or the alias competes with its own target.
 */
export const LEGACY_TOP_LEVEL_PATHS = Object.keys(LEGACY_LEARN_PATHS).map(
  (segment) => `/${segment}`,
) as readonly string[];

/** Hash body without the leading `#`. */
export function getHashBody(hash: string): string {
  if (!hash || hash === '#') return '';
  const body = hash.startsWith('#') ? hash.slice(1) : hash;
  return body.trim();
}

/** Decode a single hash/path segment; trims and tolerates malformed URI encoding. */
export function decodeRoutePart(value: string): string {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

/** Strip app base and leading/trailing slashes from a pathname. */
export function pathnameRest(pathname: string): string {
  const base = getAppBasePath();
  let rest = pathname.trim();
  if (base && rest === base) rest = '';
  else if (base && rest.startsWith(`${base}/`)) rest = rest.slice(base.length);
  return rest.replace(/^\/+|\/+$/g, '');
}

/** Canonical pathname for a CMS page, e.g. "/pages/terms". */
export function cmsPagePath(slug: string): string {
  return `${getAppBasePath()}/pages/${encodeURIComponent(slug)}`;
}

/** Parse `/pages/{slug}` from pathname; null when not a CMS page route. */
export function parseCmsPageSlugFromPathname(pathname: string): string | null {
  const rest = pathnameRest(pathname);
  const parts = rest.split('/');
  if (parts.length !== 2 || parts[0] !== 'pages' || !parts[1]) return null;
  return decodeRoutePart(parts[1]) || null;
}

/** PAGE_SEGMENTS longest-first, sorted once: the parser runs from render paths and store snapshots. */
const PAGE_SEGMENTS_LONGEST_FIRST: readonly (readonly [AppPage, string])[] = (
  Object.entries(PAGE_SEGMENTS) as [AppPage, string][]
).sort((a, b) => b[1].length - a[1].length);

/**
 * Parse the page from a pathname (longest segment match first).
 * Accepts both nested learn paths and legacy top-level `/plans|/workspace|/mobile`.
 */
export function parsePageFromPathname(pathname: string): AppPage | null {
  const rest = pathnameRest(pathname);
  if (!rest) return 'home';

  for (const [page, seg] of PAGE_SEGMENTS_LONGEST_FIRST) {
    if (rest === seg) return page;
    if (NESTED_PAGE_FAMILIES.has(page) && rest.startsWith(`${seg}/`)) return page;
  }

  return legacyLearnPage(rest);
}

/** True when pathname is a legacy top-level learn path that should redirect. */
export function isLegacyLearnPathname(pathname: string): boolean {
  return legacyLearnPage(pathnameRest(pathname)) !== null;
}

/**
 * Rewrite a pathname that still points at a moved sub-tree; null when it does
 * not. Only exported for tests — callers use `redirectMovedPath`.
 */
export function movedPathname(pathname: string): string | null {
  const rest = pathnameRest(pathname);
  for (const [from, target] of Object.entries(MOVED_PATH_PREFIXES)) {
    if (rest !== from && !rest.startsWith(`${from}/`)) continue;
    const tail = rest.slice(from.length);
    return `${pagePath(target.page)}${target.path ?? ''}${tail}`;
  }
  return null;
}

/** `/login` is a durable external deep link; the auth UI itself remains a modal. */
export function loginRedirectTarget(pathname: string, search = '', hash = ''): string | null {
  if (pathnameRest(pathname) !== 'login') return null;
  const params = new URLSearchParams(search);
  params.set('auth', 'login');
  const query = params.toString();
  return `${getAppBasePath() || ''}/${query ? `?${query}` : ''}${hash}`;
}

export function redirectLoginPath(): boolean {
  if (typeof location === 'undefined' || typeof history === 'undefined') return false;
  const next = loginRedirectTarget(location.pathname, location.search, location.hash);
  if (!next) return false;
  replaceAppUrl(next);
  return true;
}

/** Redirect moved sub-trees (old experiment paths → their own page). */
export function redirectMovedPath(): boolean {
  if (typeof location === 'undefined' || typeof history === 'undefined') return false;
  const next = movedPathname(location.pathname);
  if (!next) return false;
  replaceAppUrl(`${next}${location.search}${location.hash}`);
  return true;
}

export function readCurrentPage(pathname?: string): AppPage | null {
  if (pathname !== undefined) return parsePageFromPathname(pathname);
  if (typeof location === 'undefined') return null;
  return parsePageFromPathname(location.pathname);
}

/** Build a full in-app URL: `/page?search#hashBody`. */
export function buildAppUrl(page: AppPage, hashBody = '', search = ''): string {
  const body = getHashBody(hashBody);
  const hash = body ? `#${body}` : '';
  const qs = search ? (search.startsWith('?') ? search : `?${search.replace(/^\?+/, '')}`) : '';
  return `${pagePath(page)}${qs}${hash}`;
}

type AppUrlWrite = 'push' | 'replace';
type AppUrlListener = (write: AppUrlWrite) => void;

const APP_URL_EVENT = 'linearbits:app-url';
const SHELL_PAGE_SYNC_EVENT = 'linearbits:shell-page-sync';
const ROUTER_NAVIGATE_EVENT = 'linearbits:router-navigate';
const ROUTER_LOCATION_CHANGED_EVENT = 'linearbits:router-location-changed';

type RouterNavigateDetail = {
  url: string;
  opts?: { replace?: boolean; state?: unknown };
  handled: boolean;
};

/**
 * Subscribe to programmatic URL writes. `history.replaceState`/`pushState`
 * never fire `popstate`, so URL watchers must pair a `popstate` listener with
 * this emitter to observe every change. Returns an unsubscribe function.
 */
export function subscribeAppUrl(listener: AppUrlListener): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    try {
      listener((event as CustomEvent<AppUrlWrite>).detail);
    } catch (error) {
      if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
      else console.error('App URL listener failed', error);
    }
  };
  window.addEventListener(APP_URL_EVENT, handler);
  return () => {
    window.removeEventListener(APP_URL_EVENT, handler);
  };
}

function emitAppUrlChange(write: AppUrlWrite): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AppUrlWrite>(APP_URL_EVENT, { detail: write }));
}

function emitShellPageSync(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(SHELL_PAGE_SYNC_EVENT));
}

/** The address bar as an app-relative URL: path + query + hash. */
export function currentAppHref(): string {
  if (typeof location === 'undefined') return '';
  return `${location.pathname}${location.search}${location.hash}`;
}

type RouterNavigateFn = (url: string, opts?: { replace?: boolean; state?: unknown }) => void;

/**
 * Registers the mounted app router's `navigate` function (`AppRouter`) so
 * programmatic URL writes (`pushAppUrl`, `replaceAppUrl`, `navigateToAppUrl`)
 * drive it instead of mutating `window.history` behind its back.
 */
export function registerRouterNavigate(fn: RouterNavigateFn): () => void {
  if (typeof window === 'undefined') return () => {};
  let lastSyncedHref = currentAppHref();
  const onNavigate = (event: Event) => {
    const detail = (event as CustomEvent<RouterNavigateDetail>).detail;
    if (!detail || detail.handled) return;
    detail.handled = true;
    lastSyncedHref = detail.url;
    fn(detail.url, detail.opts);
  };
  const onLocationChanged = () => {
    const href = currentAppHref();
    if (href === lastSyncedHref) return;
    const previous = lastSyncedHref;
    lastSyncedHref = href;
    emitAppUrlChange('push');
    if (shellTargetChanged(previous, href)) emitShellPageSync();
  };
  window.addEventListener(ROUTER_NAVIGATE_EVENT, onNavigate);
  window.addEventListener(ROUTER_LOCATION_CHANGED_EVENT, onLocationChanged);
  return () => {
    window.removeEventListener(ROUTER_NAVIGATE_EVENT, onNavigate);
    window.removeEventListener(ROUTER_LOCATION_CHANGED_EVENT, onLocationChanged);
  };
}

function shellTargetChanged(previous: string, next: string): boolean {
  if (previous === next) return false;
  const before = previous.split(/[?#]/, 1)[0] ?? '/';
  const after = next.split(/[?#]/, 1)[0] ?? '/';
  const page = parsePageFromPathname(after);
  if (parsePageFromPathname(before) !== page) return true;
  if (!page && before !== after) return true;
  if (page === 'mobile') return previous.split('#')[1] !== next.split('#')[1];
  // The shell selects the Studio screen from share links, including links on the bare root.
  if (page !== 'workspace' && page !== 'interview' && pathnameRest(after)) return false;
  const from = new URLSearchParams(previous.slice(before.length).split('#')[0]);
  const to = new URLSearchParams(next.slice(after.length).split('#')[0]);
  return ['item', 'id', 'focus', 'track', 'category', 'page', 'mode', 'variant'].some(
    (key) => from.get(key) !== to.get(key),
  );
}

export function currentAppHistoryState(): unknown {
  const state = typeof history === 'undefined' ? null : history.state;
  // BrowserRouter wraps the caller's state alongside its own key and history index.
  if (state && typeof state === 'object' && 'usr' in state && 'idx' in state && 'key' in state)
    return state.usr;
  return state ?? null;
}

/**
 * Called by the app router's sync bridge whenever React Router
 * commits a navigation (e.g. `<Link>` or `useNavigate()`), keeping shell state
 * and `useAppLocation` subscribers aligned without extra follower hooks.
 */
export function notifyRouterLocationChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(ROUTER_LOCATION_CHANGED_EVENT));
}

function dispatchRouterNavigate(url: string, opts: { replace: boolean; state: unknown }): boolean {
  if (typeof window === 'undefined') return false;
  const detail: RouterNavigateDetail = { url, opts, handled: false };
  window.dispatchEvent(new CustomEvent<RouterNavigateDetail>(ROUTER_NAVIGATE_EVENT, { detail }));
  return detail.handled;
}

function canonicalLandingUrl(url: string): string {
  const pathname = url.split(/[?#]/, 1)[0] ?? '';
  if (!pathname.startsWith('/')) return url;
  const rest = pathnameRest(pathname).toLowerCase();
  if (rest === 'home') return pagePath('home') + url.slice(pathname.length);
  if (!rest && /#(?:contact|products|studio-features|suite)$/i.test(url)) {
    return pagePath('company') + url.slice(pathname.length);
  }
  return url;
}

/**
 * Resolve an isolated sibling product URL when `VITE_ISOLATED_PRODUCT_SHELLS=true`.
 * Returns null for Core routes or when running in integrated monolith mode.
 */
export function resolveExternalProductUrl(target: string): string | null {
  if (import.meta.env?.VITE_ISOLATED_PRODUCT_SHELLS !== 'true') return null;
  if (!target.startsWith('/')) return null;
  const pathname = target.split(/[?#]/, 1)[0] ?? '';
  const suffix = target.slice(pathname.length);
  const trimBase = (raw: string | undefined) => (raw ?? '').trim().replace(/\/+$/, '');
  const learnOrigin = trimBase(import.meta.env?.VITE_LEARN_APP_URL as string | undefined);
  const erpOrigin = trimBase(import.meta.env?.VITE_ERP_APP_URL as string | undefined);
  const jobsOrigin = trimBase(import.meta.env?.VITE_JOBS_APP_URL as string | undefined);
  if (/^\/(?:learn|courses|workspace|dojo|experiments|articles|games)(?:\/|$)/.test(pathname)) {
    return `${learnOrigin}${pathname}${suffix}`;
  }
  if (/^\/(?:erp|accept-invite)(?:\/|$)/.test(pathname)) {
    return `${erpOrigin}${pathname}${suffix}`;
  }
  if (/^\/(?:jobs|r|__runner)(?:\/|$)/.test(pathname)) {
    return `${jobsOrigin}${pathname}${suffix}`;
  }
  return null;
}

/**
 * Replace the URL with a fully-built path and notify subscribers. For nested
 * routes `writeAppUrl` can't express (a course id or experiment section in the
 * path), so callers build the path but still emit through the seam.
 *
 * The entry's `history.state` is kept unless `state` is passed: it carries
 * per-entry markers (the overlay Back marker, stale-chunk retry guards) that an
 * in-place rewrite of the same entry must not drop.
 */
export function replaceAppUrl(target: string, state?: unknown): void {
  const external = resolveExternalProductUrl(target);
  if (external !== null) {
    if (typeof window !== 'undefined') window.location.assign(external);
    return;
  }
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  const url = canonicalLandingUrl(target);
  if (currentAppHref() === url) return;
  const nextState = state === undefined ? currentAppHistoryState() : state;
  if (!dispatchRouterNavigate(url, { replace: true, state: nextState })) {
    history.replaceState(nextState, '', url);
  }
  emitAppUrlChange('replace');
}

/**
 * Push a fully-built path (e.g. course map drill-in) and notify subscribers.
 * `state` is stored on the new entry (see `overlayRoute`).
 */
export function pushAppUrl(target: string, state: unknown = null): void {
  const external = resolveExternalProductUrl(target);
  if (external !== null) {
    if (typeof window !== 'undefined') window.location.assign(external);
    return;
  }
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  const url = canonicalLandingUrl(target);
  if (currentAppHref() === url) return;
  if (!dispatchRouterNavigate(url, { replace: false, state })) {
    history.pushState(state, '', url);
  }
  emitAppUrlChange('push');
}

/**
 * Push or replace an app-relative URL (`/erp`, `/learn`, `/jobs`, `/`) and
 * notify subscribers so shell navigation reacts immediately.
 */
export function navigateToAppUrl(url: string, opts?: { replace?: boolean }): void {
  const previous = currentAppHref();
  if (opts?.replace) replaceAppUrl(url);
  else pushAppUrl(url);
  if (shellTargetChanged(previous, currentAppHref())) emitShellPageSync();
}

/**
 * The Learn shell registers how it re-reads the URL, so `navigateToAppUrl`
 * callers outside its navigation context (sealed apps, the ERP rail) move it
 * to the page they opened. Returns the unregister function.
 */
export function registerShellPageSync(sync: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => sync();
  window.addEventListener(SHELL_PAGE_SYNC_EVENT, handler);
  return () => {
    window.removeEventListener(SHELL_PAGE_SYNC_EVENT, handler);
  };
}

/**
 * Update the browser URL to a page + optional hash body.
 * Defaults to replace (in-place sync / redirects). Pass `{ replace: false }` for
 * user navigations so browser back/forward can traverse them.
 */
export function writeAppUrl(
  page: AppPage,
  hashBody = '',
  opts?: { replace?: boolean; search?: string },
): void {
  if (typeof location === 'undefined') return;
  const rawSearch = opts?.search ?? location.search;
  const search = searchForAppPage(rawSearch, page, parsePageFromPathname(location.pathname));
  const url = buildAppUrl(page, hashBody, search);
  if (opts?.replace === false) pushAppUrl(url);
  else replaceAppUrl(url);
}

/**
 * Redirect `/plans`, `/workspace`, `/mobile` → nested `/learn/...` equivalents.
 * Preserves search + hash. Returns true when a redirect was issued.
 */
export function redirectLegacyLearnPath(): boolean {
  if (typeof location === 'undefined' || typeof history === 'undefined') return false;
  const rest = pathnameRest(location.pathname);
  const href = currentAppHref();
  const landing = canonicalLandingUrl(href);
  if (landing !== href) {
    replaceAppUrl(landing);
    return true;
  }
  if (!isLegacyLearnPathname(location.pathname)) return false;
  const page = parsePageFromPathname(location.pathname);
  if (!page) return false;
  const searchParams = new URLSearchParams(location.search);
  if ((rest === 'ideas' || rest === 'board') && !searchParams.has('view')) {
    searchParams.set('view', 'ideas');
  }
  const hashBody = getHashBody(location.hash);
  const search = searchParams.toString() ? `?${searchParams.toString()}` : '';
  replaceAppUrl(buildAppUrl(page, hashBody, search));
  return true;
}
