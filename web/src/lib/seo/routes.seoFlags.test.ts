import { describe, expect, it } from 'vitest';
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';
import { FEATURE_FLAGS, featureFlagAncestors, type FeatureFlagKey } from '@/lib/featureFlags';
import { pagePath } from '@/lib/navigation/appRoute';
import { ROUTES } from '@/shell/routing/routes';
import { packCourses } from '@/plugins/authoringCatalog.testSupport';
import type { AppRoute } from '@/store/workspace';
import { CONTENT_ROUTES } from '../../../scripts/generators/build-seo-assets.mts';
import { ROUTE_LIST, SEO_ROUTES, seoRoute } from './routes';

/**
 * The advertised surface and the enforced surface have to agree.
 *
 * `/learn/pattern-verse` shipped in sitemap.xml, robots.txt and llms.txt while
 * its route flag (`pattern_verse`) defaulted OFF, so every crawler and visitor
 * who followed the advertised URL got "BigO City is unavailable". The SEO row
 * named `learn` — a flag that is on — which is why nothing caught it.
 *
 * These assertions run over `ROUTE_LIST`, the UNFILTERED table. `SEO_ROUTES` is
 * `ROUTE_LIST` already filtered by `isRouteShipped`, so anything asserted about
 * shipped defaults over `SEO_ROUTES` alone is guaranteed by the filter and can
 * never fail — which is exactly how a mis-declared row stays invisible.
 */
function appRouteForPath(path: string): AppRoute | null {
  // The landing page is advertised at '/' but its canonical page path is
  // '/home', so no segment comparison can find it.
  if (path === '/') return 'home';
  const match = (Object.keys(ROUTES) as AppRoute[]).find(
    // 'not-found' is an AppRoute but not an addressable AppPage.
    (route) => route !== 'not-found' && pagePath(route) === path,
  );
  return match ?? null;
}

/**
 * Advertised paths whose gate fails closed, each reviewed once.
 *
 * A fail-closed flag goes dark whenever the override store cannot be read, so
 * an advertised URL behind one is a sitemap entry waiting for a database
 * hiccup. `/pricing` is accepted because `billing` must fail closed — a
 * checkout the API is not enforcing is worse than a missing marketing page.
 * `/pro` and `/enterprise` sell through the same checkout, so they go with it.
 */
const FAIL_CLOSED_ADVERTISED = new Set(['/pricing', '/pro', '/enterprise']);

/**
 * Every flag a route really depends on.
 *
 * The gate table is inconsistent about spelling ancestors out — `scenes` lists
 * `learn`, `pattern-verse` lists only its leaf — so a guard reading the declared
 * keys alone is only as strong as whichever style a row happened to use. A page
 * gated on a leaf flag alone would have passed both checks below while
 * depending, through an ancestor, on a fail-closed flag.
 */
function gateClosure(keys: readonly FeatureFlagKey[]): FeatureFlagKey[] {
  const out = new Set<FeatureFlagKey>();
  for (const key of keys) {
    out.add(key);
    for (const ancestor of featureFlagAncestors(key)) out.add(ancestor);
  }
  return [...out];
}

describe('SEO routes vs the gates that enforce them', () => {
  it('indexes the course maps served by the installed course packs', () => {
    expect(CONTENT_ROUTES.map(({ path }) => path)).toEqual(
      expect.arrayContaining(packCourses.map(({ id }) => `/learn/map/${id}`)),
    );
  });

  it('declares exactly the flag set its route enforces, advertised or not', () => {
    for (const route of ROUTE_LIST) {
      const appRoute = appRouteForPath(route.path);
      // CMS pages (/pages/*) are not app routes; they are gated by publication.
      if (!appRoute) {
        expect(
          route.path.startsWith('/pages/'),
          `${route.path} resolves to no app route and is not a CMS page`,
        ).toBe(true);
        continue;
      }
      const required = [...(ROUTES[appRoute].requiredFlags?.keys ?? [])].sort();
      expect(
        [...(route.flags ?? [])].sort(),
        `${route.path} declares [${route.flags ?? []}] but its route enforces [${required}]`,
      ).toEqual(required);
    }
  });

  it('advertises a route only when every flag it enforces ships reachable', () => {
    const advertised = new Set(SEO_ROUTES.map((route) => route.path));
    for (const route of ROUTE_LIST) {
      const appRoute = appRouteForPath(route.path);
      if (!appRoute) continue;
      const required = gateClosure(ROUTES[appRoute].requiredFlags?.keys ?? []);
      const reachable =
        required.every(
          (key) =>
            DEFAULT_FEATURE_FLAGS[key] !== false && FEATURE_FLAGS[key].buildAvailability === 'all',
        ) && !ROUTES[appRoute].adminTierOnly;
      expect(
        advertised.has(route.path),
        reachable
          ? `${route.path} is reachable by default but is kept out of the crawlable surface`
          : `${route.path} is advertised to crawlers but its route requires [${required}], which does not ship reachable`,
      ).toBe(reachable);
    }
  });

  it('keeps advertised routes off fail-closed gates', () => {
    for (const route of SEO_ROUTES) {
      const appRoute = appRouteForPath(route.path);
      if (!appRoute || FAIL_CLOSED_ADVERTISED.has(route.path)) continue;
      for (const key of gateClosure(ROUTES[appRoute].requiredFlags?.keys ?? [])) {
        expect(
          FEATURE_FLAGS[key].failureMode,
          `${route.path} is advertised to crawlers but '${key}' fails closed — one unreadable config and the sitemap points at a dark page`,
        ).toBe('open');
      }
    }
  });
});

/**
 * The generated families — one row per course, free problem and Memory Language
 * chapter — are the large majority of sitemap.xml, and the
 * tests above cannot see them: they walk `ROUTE_LIST`, the hand-written table.
 *
 * Those rows were concatenated into the emitted set with no `isRouteShipped`
 * pass, so their `flags` were decoration and `courseRoutes()` declared none at
 * all while `/learn/map/:id` is gated on `learn`. That is the same shape as the
 * `/learn/pattern-verse` incident, at ~4x the URL count. So these assertions run
 * over `CONTENT_ROUTES` — what the generator EMITS, after its own filter —
 * rather than over the builders' declarations.
 */
/**
 * The families `scripts/generators/build-seo-assets.mts` emits with today's flag defaults.
 *
 * `learn-tech` is absent on purpose: runtime-edited encyclopedia entries have
 * no build-time URL rows. This list is a tripwire — it exists so a
 * family cannot appear in, or vanish from, the crawlable surface without a
 * human looking at it.
 */
const EXPECTED_EMITTED_FAMILIES = ['learn-dojo', 'learn-map', 'learn-memory'];

const FAMILY_TRIPWIRE = [
  'The families emitted into sitemap.xml/llms.txt changed.',
  '',
  'This assertion is a deliberate tripwire over EXPECTED_EMITTED_FAMILIES in',
  'src/lib/seo/routes.seoFlags.test.ts. Nothing is broken by definition — read the',
  'diff and decide which case this is:',
  '',
  '  A family APPEARED: a hub flag was turned on and its generated rows now',
  '  ship. A reviewed content launch is a legitimate',
  '  reason for this test to go red. Add the new key to EXPECTED_EMITTED_FAMILIES,',
  '  then run `npm run build-seo-assets` and commit the regenerated public/robots.txt,',
  '  public/sitemap.xml, public/llms.txt and public/llms-full.txt — otherwise',
  '  `npm run check-seo-assets` fails next.',
  '',
  '  A family DISAPPEARED: a hub went dark and its URLs are about to leave the',
  '  sitemap. That is almost never intended — check the flag change before editing',
  '  this list to match.',
].join('\n');

describe('generated SEO content families vs the gates that enforce them', () => {
  it('emits at least one row from every family, so the assertions below are not vacuous', () => {
    const keys = new Set(CONTENT_ROUTES.map((route) => route.key));
    expect([...keys].sort(), FAMILY_TRIPWIRE).toEqual(EXPECTED_EMITTED_FAMILIES);
    expect(
      CONTENT_ROUTES.length,
      `Only ${CONTENT_ROUTES.length} generated SEO rows are emitted; the per-row assertions ` +
        `below would be near-vacuous. ${FAMILY_TRIPWIRE}`,
    ).toBeGreaterThan(30);
  });

  it('declares exactly the flag set the app route serving its prefix enforces', () => {
    for (const route of CONTENT_ROUTES) {
      // A content row is a child of its hub: `learn-map` rows live under
      // /learn/map, and the hub's app route is what refuses them when dark.
      const hub = seoRoute(route.key);
      expect(route.path.startsWith(`${hub.path}/`), `${route.path} is not under ${hub.path}`).toBe(
        true,
      );
      const appRoute = appRouteForPath(hub.path);
      expect(appRoute, `${hub.path} resolves to no app route`).not.toBeNull();
      const required = [...(ROUTES[appRoute!].requiredFlags?.keys ?? [])].sort();
      expect(
        [...(route.flags ?? [])].sort(),
        `${route.path} declares [${route.flags ?? []}] but ${hub.path} enforces [${required}]`,
      ).toEqual(required);
    }
  });

  it('emits no row whose gate closure is default-off, preview-only or fail-closed', () => {
    for (const route of CONTENT_ROUTES) {
      for (const key of gateClosure(route.flags ?? [])) {
        expect(
          DEFAULT_FEATURE_FLAGS[key],
          `${route.path} is advertised to crawlers but '${key}' ships off — the URL answers "feature unavailable"`,
        ).not.toBe(false);
        // Same axis the hand-written ROUTE_LIST guard above enforces: a flag
        // only available in preview builds is dark in the production bundle no
        // matter what its default says, so its rows must not reach sitemap.xml.
        expect(
          FEATURE_FLAGS[key].buildAvailability,
          `${route.path} is advertised to crawlers but '${key}' is buildAvailability '${FEATURE_FLAGS[key].buildAvailability}' — the production bundle never ships it`,
        ).toBe('all');
        expect(
          FEATURE_FLAGS[key].failureMode,
          `${route.path} is advertised to crawlers but '${key}' fails closed — one unreadable config and the sitemap points at a dark page`,
        ).toBe('open');
      }
    }
  });
});
