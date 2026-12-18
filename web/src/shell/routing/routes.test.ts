import { describe, expect, it } from 'vitest';
import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import { hubPageForItemKind, resolveActiveHubPage } from '@/store/workspace/useAppNavigation';
import { pagePath } from '@/lib/navigation/appRoute';
import { ROUTE_CHROME } from '@/lib/navigation/routeManifest.generated';
import { isIndexablePath, seoRoute } from '@/lib/seo';
import type { AppRoute } from '@/store/workspace';
import { ROUTES, routeFeatureAvailability, routeNeedsCatalog } from './routes';

describe('ROUTES feature guards', () => {
  it.each([
    ['learn', ['learn'], 'Learn'],
    ['workspace', ['learn'], 'Learn'],
    ['learn-memory', ['learn', 'memory_language'], 'Memory System'],
    ['plans', ['learn', 'plans'], 'Practice'],
    ['course', ['learn'], 'Learn'],
    ['certifications', ['learn', 'certifications'], 'Certifications'],
    ['articles', ['learn', 'articles'], 'Articles Studio'],
    ['dojo', ['dojo'], DOJO_HUB_TITLE],
    ['mobile', ['mobile'], 'Mobile practice'],
    ['interviews', ['interview'], 'Interviews'],
    // Standalone canvas: the product kill switch AND its own surface toggle.
    ['interview', ['interview', 'interview_canvas'], 'Interview canvas'],
    ['calendly', ['interview'], 'Interviews'],
    ['tech', ['tech'], 'Tech Encyclopedia'],
    ['store', ['billing'], 'Plans & unlocks'],
    ['pricing', ['billing'], 'Pricing'],
    ['book', ['interview'], 'Booking'],
    ['manage', ['interview'], 'Booking'],
    ['experiments', ['experiments'], 'Experiments Lab'],
  ] as const)('route %s requires flags %s', (route, keys, feature) => {
    expect(ROUTES[route].requiredFlags).toEqual({ keys, feature });
  });

  it('walls plan-held routes on the billing feature the admin moves between plans', () => {
    expect(ROUTES.interviews.planFeature).toBe('canvas');
    expect(ROUTES.calendly.planFeature).toBe('scheduling');
    // Scratch pads save in this browser on every plan (migration 20261122070000).
    expect(ROUTES.scratch.planFeature).toBeUndefined();
    // Free learning routes never wait on a plan.
    expect(ROUTES.learn.planFeature).toBeUndefined();
    expect(ROUTES.pricing.planFeature).toBeUndefined();
  });

  it('keeps the page own SEO row on a plan wall that stands in for an indexable page', () => {
    for (const route of Object.keys(ROUTES) as AppRoute[]) {
      const entry = ROUTES[route];
      if (!entry.planFeature || route === 'not-found') continue;
      const path = pagePath(route);
      if (entry.seo) expect(seoRoute(entry.seo).path, route).toBe(path);
      else
        expect(isIndexablePath(path), `${route} is indexable but declares no seo row`).toBe(false);
    }
    expect(seoRoute('learn-memory').path).toBe(pagePath('learn-memory'));
  });

  it('mounts /learn and /plans through the Learning Studio shell (not a bare dashboard)', () => {
    expect(ROUTES.learn.Component).toBe(ROUTES.plans.Component);
    expect(ROUTES.learn.Component).not.toBe(ROUTES.workspace.Component);
  });

  it('replaces a disabled Tech deep link with Library', () => {
    expect(ROUTES.tech.disabledRedirect).toBe('library');
  });

  it('gates Jobs on its flag and leaves the audience check to the route body', () => {
    expect(ROUTES.jobs.requiredFlags).toEqual({ keys: ['jobs'], feature: 'Jobs' });
    expect(ROUTES.jobs.adminOnly).toBeUndefined();
    expect(ROUTES.jobs.chrome).toBeUndefined();
    expect(ROUTES.jobs.seo).toBeUndefined();
  });

  it('keeps the unified /erp shell open; its company screens check the ERP runtime', () => {
    expect(ROUTES.erp.requiredFlags).toBeUndefined();
    expect(ROUTES.erp.label).toBe('Linear ERP');
  });

  it('names the root main region Home', () => {
    expect(ROUTES.home.label).toBe('Home');
  });

  it.each([
    'home',
    'erp',
    'terms',
    'privacy',
    'profile',
    'admin',
    'blindspot-test',
    'company-prep',
    'dojo-duel',
  ] as const)('route %s has no requiredFlags', (route) => {
    expect(ROUTES[route].requiredFlags).toBeUndefined();
  });

  it('closes the Store alias when billing config could not be read', () => {
    const config = { featureFlags: {} };
    expect(routeFeatureAvailability(ROUTES.store, config, true, true)).toBe('available');
    expect(routeFeatureAvailability(ROUTES.store, config, true, false)).toBe('disabled');
    expect(routeFeatureAvailability(ROUTES.learn, config, true, false)).toBe('available');
  });

  it('uses the same dependency-aware decision before render, sync, and prefetch', () => {
    expect(
      routeFeatureAvailability(
        ROUTES['learn-memory'],
        { featureFlags: { learn: false, memory_language: true } },
        true,
        true,
      ),
    ).toBe('disabled');
    expect(
      routeFeatureAvailability(
        ROUTES['learn-memory'],
        { featureFlags: { learn: true, memory_language: true } },
        false,
        true,
      ),
    ).toBe('resolving');
    expect(
      routeFeatureAvailability(
        ROUTES['learn-memory'],
        { featureFlags: { learn: true, memory_language: true } },
        true,
        true,
      ),
    ).toBe('available');
  });
});

describe('route catalog hydration', () => {
  it('uses the store catalog for public pricing without starting learner sync', () => {
    expect(routeNeedsCatalog('pricing')).toBe(true);
    expect(ROUTES.pricing.sync).not.toBe(true);
  });

  it.each([
    'mobile',
    'learn',
    'plans',
    'course',
    'learn-memory',
    'dojo',
    'workspace',
    'interviews',
    'interview',
    'certifications',
    'experiments',
    'profile',
    'store',
    'calendly',
  ] as const)('hydrates the catalog on %s', (route) => {
    expect(routeNeedsCatalog(route)).toBe(true);
  });

  it.each([
    'home',
    'about',
    'mcp',
    'terms',
    'privacy',
    'tech',
    'verify',
    'book',
    'manage',
    'admin',
    'reset-password',
    'not-found',
    'articles',
    'blindspot-test',
    'company-prep',
    'dojo-duel',
  ] as const)('skips catalog hydration on %s', (route) => {
    expect(routeNeedsCatalog(route)).toBe(false);
  });

  it('hides learner chrome on the public verify page', () => {
    expect(ROUTES.verify.chrome).toBe('none');
  });

  it('uses the rail chrome and mounts sync on the consolidated Memory hub', () => {
    expect(ROUTES['learn-memory'].chrome).toBeUndefined();
    expect(ROUTE_CHROME.unifiedRail).toContain('learn-memory');
    expect(ROUTE_CHROME.hiddenSidebar).toContain('learn-memory');
    expect(ROUTES['learn-memory'].sync).toBe(true);
    expect(
      routeFeatureAvailability(ROUTES['learn-memory'], { featureFlags: {} }, true, false),
    ).toBe('available');
  });

  it('keeps Articles open when learn and articles are on, and closes with articles flag', () => {
    const entry = ROUTES.articles;
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, articles: true } },
        true,
        true,
      ),
    ).toBe('available');
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, articles: false } },
        true,
        true,
      ),
    ).toBe('disabled');
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: false, articles: true } },
        true,
        true,
      ),
    ).toBe('disabled');
    // Unread site config (backend down) must not impersonate the kill switch (articles is failureMode: open).
    expect(routeFeatureAvailability(entry, { featureFlags: {} }, true, false)).toBe('available');
  });
});

describe('hub page switching', () => {
  it.each([
    { kind: 'reading', expected: 'lesson' },
    { kind: 'quiz', expected: 'quiz' },
    { kind: 'problem', expected: 'problem' },
    { kind: undefined, expected: 'problem' },
  ] as const)('hubPageForItemKind($kind) → $expected', ({ kind, expected }) => {
    expect(hubPageForItemKind(kind)).toBe(expected);
  });

  it.each([
    {
      name: 'browse gallery when not focused',
      input: { hubPage: 'gallery' as const, problemFocused: false, itemKind: 'problem' },
      expected: 'gallery',
    },
    {
      name: 'focused problem overrides hub page',
      input: { hubPage: 'gallery' as const, problemFocused: true, itemKind: 'problem' },
      expected: 'problem',
    },
    {
      name: 'focused reading → lesson',
      input: { hubPage: 'dashboard' as const, problemFocused: true, itemKind: 'reading' },
      expected: 'lesson',
    },
    {
      name: 'focused quiz → quiz',
      input: { hubPage: 'plans' as const, problemFocused: true, itemKind: 'quiz' },
      expected: 'quiz',
    },
  ])('$name', ({ input, expected }) => {
    expect(resolveActiveHubPage(input)).toBe(expected);
  });
});
