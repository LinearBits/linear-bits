import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  APP_PAGES,
  LEGACY_TOP_LEVEL_PATHS,
  pagePath,
  parsePageFromPathname,
  parseCmsPageSlugFromPathname,
} from '@/lib/navigation/appRoute';
import { pathRedirect } from '../../../scripts/productionServer.mjs';
import {
  CMS_PAGE_SEO_KEYS,
  DISALLOWED_PREFIXES,
  SEO_ROUTES,
  isIndexablePath,
  seoRoute,
} from './routes';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  LEARN_LANDING_PATH,
  PLATFORM_DESCRIPTION,
  PLATFORM_TITLE,
  TITLE_SUFFIX,
} from './site';

describe('SEO_ROUTES', () => {
  it('has a unique key and path per row', () => {
    const keys = SEO_ROUTES.map((route) => route.key);
    const paths = SEO_ROUTES.map((route) => route.path);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('uses canonical paths — leading slash, no trailing slash', () => {
    for (const route of SEO_ROUTES) {
      expect(route.path.startsWith('/')).toBe(true);
      if (route.path !== '/') expect(route.path.endsWith('/')).toBe(false);
    }
  });

  it('points every path at a route the app can actually resolve', () => {
    for (const route of SEO_ROUTES) {
      if (route.path === '/') continue;
      const resolved =
        parsePageFromPathname(route.path) ?? parseCmsPageSlugFromPathname(route.path);
      expect(resolved, `${route.path} does not resolve to a page`).toBeTruthy();
    }
  });

  it('brands every title except the two landings, which lead with the product name', () => {
    for (const route of SEO_ROUTES) {
      if (route.key === 'company') {
        expect(route.title).toBe(PLATFORM_TITLE);
        continue;
      }
      if (route.key === 'home') {
        expect(route.title).toBe(DEFAULT_TITLE);
        continue;
      }
      expect(route.title.endsWith(TITLE_SUFFIX)).toBe(true);
    }
  });

  it('keeps titles and descriptions inside what search results render', () => {
    for (const route of SEO_ROUTES) {
      expect(route.title.length, `${route.path} title`).toBeLessThanOrEqual(65);
      expect(route.description.length, `${route.path} description`).toBeLessThanOrEqual(165);
      expect(route.description.length, `${route.path} description`).toBeGreaterThan(30);
    }
  });

  it('gives every route a summary for llms.txt', () => {
    for (const route of SEO_ROUTES) expect(route.summary.trim().length).toBeGreaterThan(10);
  });

  it('assigns the Learn landing the top priority', () => {
    const home = seoRoute('home');
    expect(home.path).toBe('/');
    expect(home.priority).toBe(1.0);
    expect(seoRoute('company')).toMatchObject({
      path: '/company',
      description: PLATFORM_DESCRIPTION,
    });
    expect(home.description).toBe(DEFAULT_DESCRIPTION);
    for (const route of SEO_ROUTES) expect(route.priority).toBeLessThanOrEqual(home.priority);
  });

  it('keeps Learn’s landing, with Learn’s head, at /', () => {
    const landing = seoRoute('home');
    expect(landing.path).toBe(LEARN_LANDING_PATH);
    expect(landing.path).toBe(pagePath('home'));
    expect(landing.title).toBe(DEFAULT_TITLE);
    expect(landing.description).toBe(DEFAULT_DESCRIPTION);
    expect(landing.priority).toBe(1);
    expect(isIndexablePath(LEARN_LANDING_PATH)).toBe(true);
    expect(pathRedirect({ method: 'GET', url: LEARN_LANDING_PATH })).toBeNull();
  });

  it('indexes certifications while keeping Tech and personal verifier URLs out', () => {
    expect(isIndexablePath('/learn/certifications')).toBe(true);
    expect(isIndexablePath('/learn/tech')).toBe(false);
    expect(isIndexablePath('/verify')).toBe(false);
    expect(isIndexablePath('/verify/demo-slug')).toBe(false);
  });

  it('indexes the consolidated Memory System hub and redirects legacy hubs to it', () => {
    expect(isIndexablePath('/learn/memory')).toBe(true);
    expect(pathRedirect({ method: 'GET', url: '/learn/memory-rooms' })).toBe('/learn/memory/rooms');
    expect(pathRedirect({ method: 'GET', url: '/learn/scenes' })).toBe('/learn/memory/rooms');
    expect(pathRedirect({ method: 'GET', url: '/learn/memory-alphabet' })).toBe(
      '/learn/memory/recall?view=alphabet',
    );
    expect(pathRedirect({ method: 'GET', url: '/learn/mind-maps' })).toBe('/learn/memory/recall');
    expect(pathRedirect({ method: 'GET', url: '/learn/map/mathematics' })).toBe(
      '/learn/map/ext-math-calculus',
    );
    expect(pathRedirect({ method: 'GET', url: '/learn/map/math-limits' })).toBe(
      '/learn/map/ext-math-calculus?chapter=ext-math-limits',
    );
  });

  it('keeps priorities in the range sitemaps define', () => {
    for (const route of SEO_ROUTES) {
      expect(route.priority).toBeGreaterThan(0);
      expect(route.priority).toBeLessThanOrEqual(1);
    }
  });
});

describe('seoRoute', () => {
  it('throws on an unknown key rather than silently returning nothing', () => {
    // @ts-expect-error — the guard exists for a key that slipped past the type.
    expect(() => seoRoute('nope')).toThrow(/Unknown SEO route/);
  });
});

describe('isIndexablePath', () => {
  it('recognises listed paths and rejects app-shell ones', () => {
    expect(isIndexablePath('/pricing')).toBe(true);
    expect(isIndexablePath('/learn/studio')).toBe(false);
  });
});

const committedRedirects = new Map<string, string>(
  Object.entries(
    JSON.parse(
      readFileSync(join(__dirname, '..', '..', '..', 'public', 'seo-redirects.json'), 'utf8'),
    ) as Record<string, string>,
  ),
);

function isServerRedirected(path: string): boolean {
  return pathRedirect({ method: 'GET', url: path }, committedRedirects) !== null;
}

describe('DISALLOWED_PREFIXES', () => {
  it('states a reason for every entry', () => {
    for (const entry of DISALLOWED_PREFIXES) expect(entry.reason.trim()).not.toBe('');
  });

  it('lists no prefix twice', () => {
    const paths = DISALLOWED_PREFIXES.map((entry) => entry.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('never disallows the site root', () => {
    expect(DISALLOWED_PREFIXES.some((entry) => entry.path === '/')).toBe(false);
  });

  it('covers the unredirected legacy top-level aliases of nested learn surfaces', () => {
    // Aliases that still answer 200 on the server must stay Disallowed so they
    // cannot leak under a second URL; aliases with a server 301 must stay
    // crawlable so search engines can follow the redirect.
    const paths = DISALLOWED_PREFIXES.map((entry) => entry.path);
    for (const alias of LEGACY_TOP_LEVEL_PATHS) {
      if (isServerRedirected(alias)) expect(paths, alias).not.toContain(alias);
      else expect(paths, alias).toContain(alias);
    }
  });
});

describe('crawl-surface coverage', () => {
  // The reverse of "every SEO row resolves to a route": every route the app can
  // serve has to be a deliberate decision. Without this, a page added by a
  // future feature is silently absent from the sitemap AND from robots.txt —
  // it just quietly leaks into the index with the site-root canonical.
  function isDisallowed(path: string): boolean {
    return DISALLOWED_PREFIXES.some(
      (entry) => path === entry.path || path.startsWith(`${entry.path}/`),
    );
  }

  // A path the production server 301s elsewhere (a re-slugged problem's old URL)
  // is a decision too, and must stay crawlable so search engines see the redirect.
  function isRedirected(path: string): boolean {
    return isServerRedirected(path);
  }

  it('classifies every app page as indexable, disallowed or redirected', () => {
    for (const page of APP_PAGES) {
      const path = pagePath(page);
      expect(
        isIndexablePath(path) || isDisallowed(path) || isRedirected(path),
        `"${page}" (${path}) is neither in SEO_ROUTES nor DISALLOWED_PREFIXES, and the ` +
          'server does not redirect it — add a row to one of them so the crawl decision is explicit',
      ).toBe(true);
    }
  });

  it('never disallows a path the server redirects, so crawlers can follow the 301', () => {
    for (const page of APP_PAGES) {
      const path = pagePath(page);
      if (isRedirected(path)) expect(isDisallowed(path), `${path} is redirected`).toBe(false);
    }
  });

  it('never disallows a path it also advertises', () => {
    // `reAllowedPaths()` exists for indexable routes nested under a disallowed
    // prefix, so overlap is legal — but an exact collision means the sitemap
    // and robots.txt are giving a crawler opposite instructions for one URL.
    for (const route of SEO_ROUTES) {
      const collision = DISALLOWED_PREFIXES.find((entry) => entry.path === route.path);
      expect(
        collision,
        `${route.path} is both a sitemap entry and a Disallow line`,
      ).toBeUndefined();
    }
  });

  it('redirects every /pages/* alias whose canonical route is top-level with zero chains', () => {
    for (const [slug, key] of Object.entries(CMS_PAGE_SEO_KEYS)) {
      const alias = `/pages/${slug}`;
      const canonical = seoRoute(key).path;
      if (canonical === alias) continue;
      expect(committedRedirects.get(alias), alias).toBe(canonical);
    }
    for (const [from, to] of committedRedirects) {
      const targetPath = to.split(/[?#]/)[0]!;
      expect(committedRedirects.has(targetPath), `redirect chain: ${from} -> ${to}`).toBe(false);
    }
  });
});
