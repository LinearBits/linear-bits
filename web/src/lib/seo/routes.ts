/**
 * The public surface area of the app, as one table.
 *
 * Every machine-facing artifact reads from here instead of restating the route
 * list: the React routes call `seoRoute()` for their `<head>`, and
 * scripts/build-seo-assets.mts renders sitemap.xml, robots.txt, and llms.txt
 * from the same rows. A page's row, robots rule and noindex title live in its
 * `*.route.ts` (`seo`), and `scripts/generators/build-route-manifest.mts`
 * collects them into `routeSeo.generated.ts`; only the CMS-only pages below
 * are written here.
 *
 * Routes NOT listed here are `noindex` by default — that is the safe direction
 * for an app whose majority of routes are authenticated session views.
 */
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey } from '@/lib/siteConfig';
import {
  ROUTE_CRAWLABLE_NOINDEX_PATHS,
  ROUTE_DISALLOWED_PREFIXES,
  ROUTE_NOINDEX_SHELL_TITLES,
  ROUTE_SEO_ROWS,
  type RouteSeoKey,
} from './routeSeo.generated';
import { pageTitle } from './site';

type ChangeFreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

/** Stable key for a public route; also the lookup key used by `seoRoute()`. */
export type SeoRouteKey = RouteSeoKey | CmsOnlySeoKey;

/** Admin-CMS pages with no app route of their own: served at `/pages/<slug>`. */
type CmsOnlySeoKey = 'refunds' | 'cookies' | 'subprocessors';

export interface SeoRoute {
  key: SeoRouteKey;
  /** Internal previews keep their metadata for staff without entering public SEO assets. */
  audience?: 'admin';
  /** Canonical path, always leading-slash and never trailing-slash (except "/"). */
  path: string;
  /** Full `document.title`. */
  title: string;
  /** Meta description — also the og/twitter description. */
  description: string;
  /**
   * One line describing what a reader (or a model deciding whether to fetch the
   * page) would get from it. Rendered into llms.txt next to the link.
   */
  summary: string;
  changefreq: ChangeFreq;
  /** Sitemap priority, relative within this site only. */
  priority: number;
  /** llms.txt grouping. `optional` renders under the "Optional" heading per the spec. */
  section: 'product' | 'learn' | 'optional';
  /**
   * Every site-config flag this route is gated on — the page's `flags` in its
   * `*.route.ts`, copied by the generator. A route with any flag OFF is kept
   * out of the crawlable surface entirely: advertising a URL that answers
   * "feature unavailable" spends crawl budget and reads as a broken site. The
   * generated files are static, so the shipped defaults decide, not live config.
   *
   * `routes.seoFlags.test.ts` asserts this matches the enforcing table exactly.
   * It is the full set, not one representative flag, because a dependency being
   * switched off closes the route just as surely as the surface flag does.
   */
  flags?: readonly FeatureFlagKey[];
}

/**
 * Every row the site knows about, advertised or not.
 *
 * Exported because `SEO_ROUTES` below is this list already filtered by
 * `isRouteShipped`, which makes any assertion over `SEO_ROUTES` about shipped
 * defaults tautological. The guard test and the impact-map generator both need
 * the unfiltered input to say anything useful.
 */
export const ROUTE_LIST: readonly SeoRoute[] = [
  ...ROUTE_SEO_ROWS,
  ...([
    {
      key: 'refunds',
      path: '/pages/refunds',
      title: pageTitle('Refund and cancellation policy'),
      description:
        'How LinearBits subscription refunds, billing periods, and cancellations work.',
      summary: 'Refund and cancellation policy.',
      changefreq: 'yearly',
      priority: 0.3,
      section: 'optional',
    },
    {
      key: 'cookies',
      path: '/pages/cookies',
      title: pageTitle('Cookie policy'),
      description: 'Which cookies LinearBits sets, and how consent is stored.',
      summary: 'Cookie policy and consent-mode behavior.',
      changefreq: 'yearly',
      priority: 0.3,
      section: 'optional',
    },
    {
      key: 'subprocessors',
      path: '/pages/subprocessors',
      title: pageTitle('Sub-processors'),
      description:
        'The providers that process personal data for LinearBits, and what each one handles.',
      summary: 'Sub-processor list: every provider that handles personal data, and for what.',
      changefreq: 'yearly',
      priority: 0.3,
      section: 'optional',
    },
  ] satisfies (SeoRoute & { key: CmsOnlySeoKey })[]),
];

/**
 * Admin-CMS pages (bodies seeded by backend/db/migrations) that have a row above. The
 * client's PageView and the build-time crawler shell both take the document
 * title from that row, so the server-rendered and hydrated `<title>` agree.
 */
export const CMS_PAGE_SEO_KEYS: Readonly<Record<string, SeoRouteKey>> = {
  terms: 'terms',
  privacy: 'privacy',
  refunds: 'refunds',
  cookies: 'cookies',
  help: 'help',
  subprocessors: 'subprocessors',
};

/**
 * `<title>` for app routes kept out of the index (`seo.noindexTitle`). They have no crawler shell,
 * so a cold load used to answer with the landing page's title until the app
 * booted; the server now stamps these (with `noindex`) instead. The pages set
 * the same strings once they render.
 */
export const NOINDEX_SHELL_TITLES: Readonly<Record<string, string>> = ROUTE_NOINDEX_SHELL_TITLES;

/** The route-table row for a CMS page slug, when it has one. */
export function seoRouteForCmsSlug(slug: string): SeoRoute | undefined {
  const key = Object.prototype.hasOwnProperty.call(CMS_PAGE_SEO_KEYS, slug)
    ? CMS_PAGE_SEO_KEYS[slug]
    : undefined;
  return key ? BY_KEY.get(key) : undefined;
}

/** True when every one of the route's gating flags ships on (or it has none). */
export function isRouteShipped(route: SeoRoute): boolean {
  return (
    route.audience !== 'admin' &&
    (route.flags ?? []).every((key) => DEFAULT_FEATURE_FLAGS[key] !== false)
  );
}

/** Every indexable route, in sitemap order. Flag-dark routes are not indexable. */
export const SEO_ROUTES: readonly SeoRoute[] = ROUTE_LIST.filter(isRouteShipped);

// `seoRoute()` looks up the FULL list: a dark route still renders correct head
// tags for the operator who turns its flag on — it just is not advertised.
const BY_KEY = new Map(ROUTE_LIST.map((route) => [route.key, route]));
const BY_PATH = new Map(SEO_ROUTES.map((route) => [route.path, route]));

/**
 * Look up a route's canonical metadata. Throws on an unknown key so a typo is a
 * test failure rather than a silently `noindex` page.
 */
export function seoRoute(key: SeoRouteKey): SeoRoute {
  const route = BY_KEY.get(key);
  if (!route) throw new Error(`Unknown SEO route: ${key}`);
  return route;
}

/** True when `path` is one of the indexable routes. Used by the robots.txt builder. */
export function isIndexablePath(path: string): boolean {
  return BY_PATH.has(path);
}

/**
 * Path prefixes kept out of the index, each with the reason. Authenticated and
 * session-scoped surfaces have nothing to offer a search result, and crawling
 * them burns budget that belongs to the pages above. Declared per page as
 * `seo.disallow`, legacy aliases included: without those the disallowed page is
 * crawlable through its old top-level URL.
 */
export const DISALLOWED_PREFIXES: readonly { path: string; reason: string }[] =
  ROUTE_DISALLOWED_PREFIXES;

/**
 * Private routes crawlers may fetch only to consume their HTTP `noindex` tag.
 * The longer Allow overrides the parent `/learn` Disallow without advertising
 * the route in the sitemap.
 */
export const CRAWLABLE_NOINDEX_PATHS: readonly string[] = ROUTE_CRAWLABLE_NOINDEX_PATHS;

/**
 * Indexable paths that live under a disallowed prefix and must be allowed back
 * explicitly. `Disallow` is a raw prefix match and the longest match wins, so
 * `/learn/map` needs an `Allow` under `/learn`, as `/company-prep` does under `/company`.
 */
export function reAllowedPaths(): readonly string[] {
  const prefixes = DISALLOWED_PREFIXES.map((entry) => entry.path);
  return SEO_ROUTES.filter((r) => prefixes.some((p) => r.path.startsWith(p))).map((r) => r.path);
}
