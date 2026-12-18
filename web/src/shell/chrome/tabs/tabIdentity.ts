/**
 * Tab identity: which URLs deserve a tab, and when two URLs are the same tab.
 *
 * A tab key is deliberately coarser than the URL. Sub-state a page owns itself
 * (studio mode, dojo level, theme params) must not fork a second tab for what
 * the learner experiences as one open document.
 */
import {
  decodeRoutePart,
  getHashBody,
  pagePath,
  parsePageFromPathname,
  pathnameRest,
  type AppPage,
} from '@/lib/navigation/appRoute';
import { HASH_KEY_SEGMENTS, PAGE_LABELS } from '@/lib/navigation/routeDefs';
import { hrefWithoutOverlays } from '@/lib/navigation/overlayRoute';
import { parseSearchString } from '@/lib/navigation/shareQuery';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { getLiveCatalog } from '@/content/catalogStore';

/**
 * Marketing and standalone surfaces never join the strip.
 *
 * This is NOT the same list as `SIDEBAR_FREE_ROUTES`, and a comment here used to
 * claim it mirrored one. The two answer different questions: the sidebar asks
 * "does this surface want the learner rail?", the strip asks "is this a document
 * the learner keeps open beside their work?". `dojo`, `interview`, `admin` and
 * `memory-language` hide the rail but DO keep a document tab
 * (`tabIdentity.test.ts` pins the dojo case), while `pattern-verse` is a single
 * reading surface that keeps the rail but never opens a tab.
 */
const NON_TABBABLE_PAGES: ReadonlySet<AppPage> = new Set<AppPage>([
  'home',
  'about',
  'terms',
  'privacy',
  'help',
  'mobile',
  'book',
  'manage',
  'reset-password',
  'verify',
  'onboarding',
]);

/** Pages whose trailing path segments select the document (`/learn/tech/kubernetes`).
 *  Mind maps are a slide deck — prev/next must update one tab, not fork one per topic. */
const NESTED_KEY_PAGES: ReadonlySet<AppPage> = new Set<AppPage>(['course', 'tech', 'experiments']);

export interface AppUrlParts {
  pathname: string;
  search: string;
  hash: string;
}

/** Split a same-origin URL (absolute or app-relative) into its three parts. */
export function splitAppUrl(url: string): AppUrlParts {
  const hashIndex = url.indexOf('#');
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  const beforeHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const searchIndex = beforeHash.indexOf('?');
  const search = searchIndex >= 0 ? beforeHash.slice(searchIndex) : '';
  const pathname = searchIndex >= 0 ? beforeHash.slice(0, searchIndex) : beforeHash;
  return { pathname, search, hash };
}

/**
 * Interview invite links carry `guestToken` — a live capability the collab-token
 * endpoint authorizes against. The strip persists tab URLs to localStorage, so
 * an unsanitized URL would leave that token on disk long after the interview
 * ended. Drop it from both halves; the token never contributes to tab identity.
 *
 * Open dialogs and drawers (`?anim=`, `?scratch=`, …) are dropped too: a tab
 * returns to its page, not to whatever was open over it when the learner left.
 */
export function sanitizeTabUrl(rawUrl: string): string {
  const url = hrefWithoutOverlays(rawUrl);
  if (!url.includes('guestToken')) return url;
  const { pathname, search, hash } = splitAppUrl(url);
  const params = parseSearchString(search);
  params.delete('guestToken');
  const query = params.toString();
  // Only `key=value` hashes can hold the token; document hashes (`#g/vim`) are
  // left byte-for-byte alone so the tab key they produce never shifts.
  const body = getHashBody(hash);
  let nextHash = hash;
  if (body.includes('=')) {
    const hashParams = new URLSearchParams(body);
    hashParams.delete('guestToken');
    const rest = hashParams.toString();
    nextHash = rest ? `#${rest}` : '';
  }
  return `${pathname}${query ? `?${query}` : ''}${nextHash}`;
}

/** The address bar as a tab URL: path + query + hash, no origin. */
export function currentAppUrl(): string {
  if (typeof location === 'undefined') return '';
  return sanitizeTabUrl(`${location.pathname}${location.search}${location.hash}`);
}

/** Path segments that follow a nested page's own segment, e.g. `kubernetes`. */
function nestedTail(page: AppPage, pathname: string): string {
  const rest = pathnameRest(pathname);
  const segment = pathnameRest(pagePath(page));
  if (rest === segment) return '';
  return rest.slice(segment.length).replace(/^\/+/, '');
}

/** Leading hash segments that identify the document, e.g. `g/vim` from `#g/vim/level-3`. */
function hashHead(hash: string, count: number): string {
  const body = getHashBody(hash);
  if (!body) return '';
  // Studio-style `key=value&key=value` hashes carry no document identity.
  if (body.includes('=')) return '';
  return body.split('/').filter(Boolean).slice(0, count).join('/');
}

/**
 * Workspace hosts several distinct surfaces behind one path, separated by
 * share query params rather than by pathname.
 */
function workspaceKey(search: string): string {
  const params = parseSearchString(search);
  if (params.get('focus') === 'canvas') return 'workspace:canvas';
  const item = params.get('item')?.trim();
  if (item) return `workspace:item:${canonicalItemId(item)}`;
  const id = params.get('id')?.trim();
  if (id) return `workspace:id:${id}`;
  const track = params.get('track')?.trim();
  if (track) return `workspace:track:${track}`;
  return 'workspace:gallery';
}

/**
 * Stable identity for a URL, or null when the URL should not open a tab.
 * Two URLs sharing a key reuse the same tab, which then remembers the newer URL.
 */
export function tabKeyForUrl(url: string): string | null {
  const { pathname, search, hash } = splitAppUrl(url);
  const page = parsePageFromPathname(pathname);
  if (!page || NON_TABBABLE_PAGES.has(page)) return null;
  if (page === 'workspace') return workspaceKey(search);
  if (page === 'learn-memory') {
    const tail = nestedTail(page, pathname).split('/').filter(Boolean)[0] ?? 'grammar';
    if (tail === 'rooms' || tail === 'worlds' || tail === 'recall' || tail === 'grammar') {
      return `learn-memory:${tail}`;
    }
    return 'learn-memory:grammar';
  }
  if (NESTED_KEY_PAGES.has(page)) {
    const tail = nestedTail(page, pathname);
    return tail ? `${page}:${tail}` : page;
  }
  const hashSegments = HASH_KEY_SEGMENTS[page];
  if (hashSegments) {
    const head = hashHead(hash, hashSegments);
    return head ? `${page}:${head}` : page;
  }
  return page;
}

export function isTabbableUrl(url: string): boolean {
  return tabKeyForUrl(url) !== null;
}

/**
 * Visual class for the tab strip icon: studio catalog items vs ordinary pages.
 * Lessons are `reading` items; unknown `?item=` tabs default to problem until the
 * catalog resolves (most studio opens are problems).
 */
export type TabSurfaceKind = 'problem' | 'lesson' | 'quiz' | 'page';

/** Studio / scene item id carried by the URL, if any. */
export function tabItemIdForUrl(url: string): string | null {
  const { pathname, search, hash } = splitAppUrl(url);
  const page = parsePageFromPathname(pathname);
  if (page === 'workspace') {
    const params = parseSearchString(search);
    if (params.get('focus') === 'canvas') return null;
    const item = params.get('item')?.trim();
    return item ? canonicalItemId(item) : null;
  }
  if (page === 'learn-memory') {
    const body = getHashBody(hash);
    if (body && !body.includes('=')) {
      const [mark, problem] = body.split('/').filter(Boolean);
      if (mark === 'p' && problem) return problem;
    }
  }
  return null;
}

export function tabSurfaceKindForUrl(
  url: string,
  getItem?: (id: string) => { kind: string } | undefined,
): TabSurfaceKind {
  const { pathname, search } = splitAppUrl(url);
  const page = parsePageFromPathname(pathname);
  if (!page) return 'page';

  if (page === 'workspace') {
    const params = parseSearchString(search);
    if (params.get('focus') === 'canvas') return 'page';
    const itemId = tabItemIdForUrl(url);
    if (itemId) {
      const kind = getItem?.(itemId)?.kind;
      if (kind === 'reading') return 'lesson';
      if (kind === 'quiz') return 'quiz';
      return 'problem';
    }
    // Manifest-number links without `item` are still focused problems.
    if (params.get('id')?.trim()) return 'problem';
    return 'page';
  }

  if (tabItemIdForUrl(url)) return 'problem';
  return 'page';
}

/** `two-sum` → `Two Sum`. Slugs are the only identifier some tabs ever get. */
function titleize(slug: string): string {
  const text = decodeRoutePart(slug).replace(/[-_]+/g, ' ').trim();
  if (!text) return '';
  return text.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * Best label derivable from the URL alone. Used until the page mounts and
 * publishes a real title, and for restored tabs that were never opened.
 */
export function fallbackTitleForUrl(url: string): string {
  const { pathname, search, hash } = splitAppUrl(url);
  const page = parsePageFromPathname(pathname);
  if (!page) return 'Page';
  if (page === 'workspace') {
    const params = parseSearchString(search);
    if (params.get('focus') === 'canvas') return 'Canvas';
    const item = params.get('item')?.trim();
    if (item) return titleize(item) || PAGE_LABELS.workspace;
    return PAGE_LABELS.workspace;
  }
  if (NESTED_KEY_PAGES.has(page)) {
    const tail = nestedTail(page, pathname).split('/').filter(Boolean).pop();
    if (tail) return titleize(tail) || PAGE_LABELS[page];
    return PAGE_LABELS[page];
  }
  if (page === 'learn-memory') {
    const parts = nestedTail(page, pathname).split('/').filter(Boolean);
    const body = getHashBody(hash);
    if (parts[0] === 'rooms' && body && !body.includes('=')) {
      const problem = body.split('/').filter(Boolean)[1];
      if (problem) {
        const title = getLiveCatalog().getItem(canonicalItemId(decodeRoutePart(problem)))?.title;
        if (title) return `Memory room · ${title}`;
        return titleize(problem) || PAGE_LABELS[page];
      }
    }
    if (parts[0] === 'rooms' && parts[1]) {
      return `Memory room · ${titleize(parts[1])}`;
    }
    if (parts[0] === 'worlds') {
      return parts[1] ? `2D/3D Worlds · ${titleize(parts[1])}` : '2D/3D Worlds';
    }
    if (parts[0] === 'recall') {
      const view = parseSearchString(search).get('view');
      if (view === 'alphabet') return 'Memory Alphabet';
      return parts[1] ? `Mind map · ${titleize(parts[1])}` : 'Mind Maps';
    }
    if (parts[0] === 'grammar' && parts[1]) {
      return `Grammar · ${titleize(parts[1])}`;
    }
    return PAGE_LABELS[page];
  }
  if (HASH_KEY_SEGMENTS[page]) {
    const head = hashHead(hash, HASH_KEY_SEGMENTS[page] ?? 0)
      .split('/')
      .filter(Boolean)
      .pop();
    if (head) return titleize(head) || PAGE_LABELS[page];
  }
  return PAGE_LABELS[page];
}
