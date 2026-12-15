import { describe, expect, it } from 'vitest';
import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import { hubPageForItemKind, resolveActiveHubPage } from '@/store/workspace/useAppNavigation';
import { pagePath } from '@/lib/navigation/appRoute';
import { isIndexablePath, seoRoute } from '@/lib/seo';
import type { AppRoute } from '@/store/workspace';
import { ROUTES, routeFeatureAvailability, routeNeedsCatalog } from './routes';

describe('ROUTES feature guards', () => {
  it.each([
    ['learn', ['learn'], 'Learn'],
    ['workspace', ['learn'], 'Learn'],
    ['scenes', ['learn', 'scenes'], 'Scene Book'],
    // Companion to BigO City: own surface toggle, not the Scene Book's.
    ['memory-rooms', ['learn', 'memory_rooms'], 'Memory House'],
    ['memory-alphabet', ['learn', 'memory_alphabet'], 'Memory alphabet'],
    ['plans', ['learn', 'plans'], 'Practice'],
    ['course', ['learn'], 'Learn'],
    ['mind-maps', ['learn', 'mind_maps'], 'Mind maps'],
    ['certifications', ['learn', 'certifications'], 'Certifications'],
    ['memory-language', ['learn', 'memory_language'], 'BigO City'],
    ['articles', ['learn', 'articles'], 'Articles Studio'],
    ['problems', ['learn'], 'Learn'],
    ['pattern-verse', ['pattern_verse'], 'BigO City'],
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
    expect(ROUTES.scenes.seo).toBe('learn-scenes');
    expect(ROUTES['memory-rooms'].seo).toBe('learn-memory-rooms');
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
    'why-you-forget',
    'spaced-repetition',
    'anki-vs-memory-room',
    'blindspot-test',
    'company-prep',
    'big-o-atlas',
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
        ROUTES['pattern-verse'],
        { featureFlags: { learn: false, pattern_verse: true } },
        true,
        true,
      ),
    ).toBe('disabled');
    expect(
      routeFeatureAvailability(
        ROUTES['pattern-verse'],
        { featureFlags: { learn: true, pattern_verse: true } },
        false,
        true,
      ),
    ).toBe('resolving');
    expect(
      routeFeatureAvailability(
        ROUTES['pattern-verse'],
        { featureFlags: { learn: true, pattern_verse: true } },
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
    'dojo',
    'workspace',
    'interviews',
    'interview',
    'certifications',
    'memory-rooms',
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
    'why-you-forget',
    'spaced-repetition',
    'anki-vs-memory-room',
    'terms',
    'privacy',
    'pattern-verse',
    'scenes',
    'tech',
    'verify',
    'book',
    'manage',
    'admin',
    'reset-password',
    'not-found',
    'problems',
    'memory-language',
    'articles',
    'blindspot-test',
    'company-prep',
    'big-o-atlas',
    'dojo-duel',
  ] as const)('skips catalog hydration on %s', (route) => {
    expect(routeNeedsCatalog(route)).toBe(false);
  });

  it('hides learner chrome on the public verify page', () => {
    expect(ROUTES.verify.chrome).toBe('none');
  });

  it('keeps the global AppHeader on BigO City instead of a local page bar', () => {
    expect(ROUTES['memory-language'].chrome).toBeUndefined();
    expect(ROUTES['memory-language'].sync).toBe(true);
  });

  // Learn infra flaw audit item 10: the quiz progress store on this page is a
  // real `createServerSync` engine, but account hydrate only runs from
  // `ProductSyncHooks`, mounted solely on `sync: true` routes. Without this a
  // learner who only visits BigO City keeps quiz progress device-only.
  it('mounts sync on BigO City so quiz progress uploads', () => {
    expect(ROUTES['memory-language'].sync).toBe(true);
  });

  it('keeps the global AppHeader on the memory rooms page', () => {
    expect(ROUTES['memory-rooms'].chrome).toBeUndefined();
  });

  it('closes Memory alphabet with its own flag, independent of Memory rooms', () => {
    const entry = ROUTES['memory-alphabet'];
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, memory_rooms: true, memory_alphabet: false } },
        true,
        true,
      ),
    ).toBe('disabled');
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, memory_rooms: false, memory_alphabet: true } },
        true,
        true,
      ),
    ).toBe('available');
  });

  it('keeps memory rooms open when scenes is off, and closes with its own flag', () => {
    const entry = ROUTES['memory-rooms'];
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, scenes: false, memory_rooms: true } },
        true,
        true,
      ),
    ).toBe('available');
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, scenes: true, memory_rooms: false } },
        true,
        true,
      ),
    ).toBe('disabled');
    expect(
      routeFeatureAvailability(
        entry,
        { featureFlags: { learn: true, scenes: true, memory_rooms: true } },
        true,
        true,
      ),
    ).toBe('available');
    // Unread site config (backend down) must not impersonate the kill switch.
    expect(routeFeatureAvailability(entry, { featureFlags: {} }, true, false)).toBe('available');
  });

  it('keeps Scene Book open when site config is unread', () => {
    expect(routeFeatureAvailability(ROUTES.scenes, { featureFlags: {} }, true, false)).toBe(
      'available',
    );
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
