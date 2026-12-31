/** @vitest-environment happy-dom */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  jobsPublicSubpath,
  buildAppUrl,
  decodeRoutePart,
  getHashBody,
  isLegacyLearnPathname,
  loginRedirectTarget,
  movedPathname,
  navigateToAppUrl,
  pagePath,
  pathnameRest,
  parseCmsPageSlugFromPathname,
  parsePageFromPathname,
  pushAppUrl,
  redirectLegacyLearnPath,
  redirectMovedPath,
  registerShellPageSync,
  replaceAppUrl,
  SIMPLE_ROUTES,
  subscribeAppUrl,
  writeAppUrl,
} from './appRoute';

describe('appRoute', () => {
  beforeEach(() => {
    vi.stubGlobal('history', { replaceState: vi.fn(), pushState: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('builds nested learn page paths', () => {
    expect(pagePath('learn')).toMatch(/\/learn$/);
    expect(pagePath('learn-memory')).toMatch(/\/learn\/memory$/);
    expect(pagePath('plans')).toMatch(/\/learn\/plans$/);
    expect(pagePath('workspace')).toMatch(/\/learn\/studio$/);
    expect(pagePath('mobile')).toMatch(/\/learn\/mobile$/);
    expect(pagePath('dojo')).toMatch(/\/learn\/dojo$/);
    expect(buildAppUrl('mobile', 'track/interview-prep')).toMatch(
      /\/learn\/mobile#track\/interview-prep$/,
    );
  });

  it.each([
    'home',
    'about',
    'mobile',
    'workspace',
    'learn',
    'learn-memory',
    'course',
    'plans',
    'scratch',
    'dojo',
    'profile',
    'subscribed',
    'terms',
    'privacy',
    'help',
    'book',
    'manage',
    'reset-password',
    'interviews',
    'experiments',
    'tech',
    'question-sets',
    'certifications',
    'verify',
  ] as const)('round-trips the canonical %s page path', (page) => {
    expect(parsePageFromPathname(pagePath(page))).toBe(page);
  });

  it('resolves nested verify slugs', () => {
    expect(parsePageFromPathname('/verify/abc-123')).toBe('verify');
    expect(parsePageFromPathname('/verify')).toBe('verify');
  });

  it('parses canonical and bare legacy learn pathnames', () => {
    expect(parsePageFromPathname('/learn')).toBe('learn');
    expect(parsePageFromPathname('/learn/memory')).toBe('learn-memory');
    expect(parsePageFromPathname('/learn/memory/rooms')).toBe('learn-memory');
    expect(parsePageFromPathname('/learn/memory/worlds')).toBe('learn-memory');
    expect(parsePageFromPathname('/learn/memory/recall')).toBe('learn-memory');
    expect(parsePageFromPathname('/learn/memory-rooms')).toBeNull();
    expect(parsePageFromPathname('/learn/plans')).toBe('plans');
    expect(parsePageFromPathname('/learn/studio')).toBe('workspace');
    expect(parsePageFromPathname('/learn/mobile')).toBe('mobile');
    expect(parsePageFromPathname('/learn/dojo')).toBe('dojo');
    expect(parsePageFromPathname('/plans')).toBe('plans');
    expect(parsePageFromPathname('/workspace')).toBe('workspace');
    expect(parsePageFromPathname('/mobile')).toBe('mobile');
    expect(parsePageFromPathname('/dojo')).toBe('dojo');
    expect(parsePageFromPathname('/home')).toBe('home');
    expect(parsePageFromPathname('/about')).toBe('about');
    expect(parsePageFromPathname('/terms')).toBe('terms');
    expect(parsePageFromPathname('/privacy')).toBe('privacy');
    expect(parsePageFromPathname('/reset-password')).toBe('reset-password');
    expect(parsePageFromPathname('/')).toBe('home');
  });

  it('replaces a legacy home URL without changing its query or fragment', () => {
    vi.stubEnv('BASE_URL', '/linear-pad/');
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/linear-pad/home/',
      search: '?ref=one%20two&ref=three',
      hash: '#recall',
    });
    expect(redirectLegacyLearnPath()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/linear-pad/?ref=one%20two&ref=three#recall',
    );
  });

  it.each(['contact', 'products', 'studio-features', 'suite'])(
    'keeps old root bookmarks to the company %s section reachable',
    (section) => {
      const replaceState = vi.fn();
      vi.stubGlobal('history', { replaceState });
      vi.stubGlobal('location', { pathname: '/', search: '?from=mail', hash: `#${section}` });
      expect(redirectLegacyLearnPath()).toBe(true);
      expect(replaceState).toHaveBeenCalledWith(null, '', `/company?from=mail#${section}`);
    },
  );

  it.each(['top', 'faq', 'recall', 'interview-prep', 'craft-reel', 'animations'])(
    'keeps the Learn %s section at the root',
    (section) => {
      vi.stubGlobal('location', { pathname: '/', search: '', hash: `#${section}` });
      expect(redirectLegacyLearnPath()).toBe(false);
    },
  );

  it('strips only a complete configured base-path segment', () => {
    vi.stubEnv('BASE_URL', '/linear-pad/');
    expect(pathnameRest('/linear-pad/about')).toBe('about');
    expect(pathnameRest('/linear-pad')).toBe('');
    expect(pathnameRest('/linear-padabout')).toBe('linear-padabout');
    expect(parsePageFromPathname('/linear-padabout')).toBeNull();
  });

  it.each([
    ['/learn/map/micro-coding-go', 'course'],
    ['/experiments/memorize-dp', 'experiments'],
    ['/learn/memory/recall/graphs', 'learn-memory'],
    ['/learn/tech/kubernetes', 'tech'],
    ['/learn/questions', 'question-sets'],
    ['/learn/memory/rooms/two-sum-sorted', 'learn-memory'],
    ['/learn/memory/grammar/search-and-order', 'learn-memory'],
    ['/learn/memory/worlds/big-o-city', 'learn-memory'],
    ['/book/ahmed-intro-call', 'book'],
    ['/manage/booking-code', 'manage'],
    // The admin console runs its own router under /admin, so every module path
    // has to resolve to the one page that hosts it.
    ['/admin', 'admin'],
    ['/admin/content', 'admin'],
    ['/admin/billing-catalog', 'admin'],
    // Jobs owns its router under /jobs the same way.
    ['/jobs', 'jobs'],
    ['/jobs/search', 'jobs'],
    ['/jobs/employer/candidates', 'jobs'],
  ] as const)('accepts intentional nested route %s', (pathname, page) => {
    expect(parsePageFromPathname(pathname)).toBe(page);
  });

  it('does not treat a look-alike path as the admin console', () => {
    expect(parsePageFromPathname('/administration')).toBeNull();
    expect(parsePageFromPathname('/adminfoo')).toBeNull();
  });

  it('does not treat a look-alike path as the Jobs module', () => {
    expect(parsePageFromPathname('/jobsite')).toBeNull();
    expect(parsePageFromPathname('/jobs-board')).toBeNull();
  });

  it('names the Jobs extension pages that stay public', () => {
    expect(jobsPublicSubpath('/jobs/legal/browser-extension-privacy')).toBe(
      '/legal/browser-extension-privacy',
    );
    expect(jobsPublicSubpath('/jobs/support/browser-extension/')).toBe(
      '/support/browser-extension',
    );
    expect(jobsPublicSubpath('/jobs/search')).toBeNull();
    expect(jobsPublicSubpath('/jobs')).toBeNull();
    expect(jobsPublicSubpath('/legal/browser-extension-privacy')).toBeNull();
  });

  it('keeps a shared résumé link public', () => {
    expect(jobsPublicSubpath('/jobs/r/adp79msbu77v')).toBe('/r/adp79msbu77v');
    expect(jobsPublicSubpath('/jobs/r/maya-okonkwo-adp79msbu77v')).toBe(
      '/r/maya-okonkwo-adp79msbu77v',
    );
    expect(jobsPublicSubpath('/jobs/r/short')).toBeNull();
    expect(jobsPublicSubpath('/jobs/r/adp79msbu77v/extra')).toBeNull();
  });

  it.each(['/constructor', '/toString', '/__proto__', '/hasOwnProperty'])(
    'treats the Object.prototype-named path %s as unknown, not a legacy page',
    (pathname) => {
      // The legacy table is a plain object: an inherited member used to come
      // back as the "page", and `in` called every one of them a legacy path.
      expect(parsePageFromPathname(pathname)).toBeNull();
      expect(isLegacyLearnPathname(pathname)).toBe(false);
    },
  );

  it('rewrites the retired mind map atlas paths onto the consolidated memory recall route', () => {
    expect(movedPathname('/experiments/mind-map-atlas')).toBe('/learn/memory/recall');
    expect(movedPathname('/experiments/mind-map-atlas/graphs')).toBe('/learn/memory/recall/graphs');
    expect(movedPathname('/experiments/memorize-dp')).toBeNull();
    expect(movedPathname('/accept-invite')).toBe('/erp/accept-invite');
    expect(movedPathname('/apps')).toBe('/ext');
    expect(movedPathname('/erp/company')).toBe('/company');
    expect(movedPathname('/erp/company/plans')).toBe('/company/plans');
    expect(movedPathname('/erp/companies')).toBeNull();
    expect(movedPathname('/erp/games/room/ABCD')).toBe('/games/room/ABCD');
    expect(movedPathname('/erp/resume-parser')).toBe('/jobs/resume-parser');
    expect(movedPathname('/erp/resume-parser/templates')).toBe('/jobs/resume-parser/templates');
    expect(movedPathname('/learn/memory/recall/graphs')).toBeNull();
  });

  it('sends the retired Resume Studio to the Jobs résumé studio', () => {
    expect(movedPathname('/resume')).toBe('/jobs/resumes');
    expect(movedPathname('/resume/')).toBe('/jobs/resumes');
    expect(movedPathname('/resumes')).toBeNull();
    expect(parsePageFromPathname('/resume')).toBeNull();
    expect(SIMPLE_ROUTES.enterResume).toEqual({ page: 'jobs', path: '/resumes' });
  });

  it('turns /login into the stable sign-in modal deep link', () => {
    expect(loginRedirectTarget('/login')).toBe('/?auth=login');
    expect(loginRedirectTarget('/login', '?next=%2Flearn')).toBe('/?next=%2Flearn&auth=login');
    expect(loginRedirectTarget('/pricing')).toBeNull();
  });

  it('keeps the hash of a /login deep link', () => {
    expect(loginRedirectTarget('/login', '', '#plan=pro')).toBe('/?auth=login#plan=pro');
    expect(loginRedirectTarget('/login', '?next=%2Flearn', '#plan=pro')).toBe(
      '/?next=%2Flearn&auth=login#plan=pro',
    );
  });

  it('redirects retired mind map atlas URLs in place, preserving search + hash', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState: vi.fn() });
    vi.stubGlobal('location', {
      pathname: '/experiments/mind-map-atlas/graphs',
      search: '?theme=dark',
      hash: '#recall',
    });
    expect(redirectMovedPath()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/learn/memory/recall/graphs?theme=dark#recall',
    );
  });

  it('does not redirect canonical memory recall URLs', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState: vi.fn() });
    vi.stubGlobal('location', {
      pathname: '/learn/memory/recall/graphs',
      search: '',
      hash: '',
    });
    expect(redirectMovedPath()).toBe(false);
    expect(replaceState).not.toHaveBeenCalled();
  });

  it.each([
    '/home/junk',
    '/about/team',
    '/learn/junk',
    '/learn/pattern-verse/extra',
    '/learn/scenes/extra',
    '/learn/memory-rooms/p/two-sum',
    '/learn/memory-rooms/extra',
    '/learn/plans/junk',
    '/learn/studio/extra',
    '/learn/mobile/track/interview-prep',
    '/profile/junk',
    '/store/upgrade',
    '/calendly/settings',
    '/reset-password/token',
    '/hub/applications',
    '/resumes/latest',
  ])('rejects unsupported route suffix %s', (pathname) => {
    expect(parsePageFromPathname(pathname)).toBeNull();
  });

  it('detects legacy top-level learn paths', () => {
    expect(isLegacyLearnPathname('/plans')).toBe(true);
    expect(isLegacyLearnPathname('/workspace')).toBe(true);
    expect(isLegacyLearnPathname('/mobile')).toBe(true);
    expect(isLegacyLearnPathname('/dojo')).toBe(true);
    expect(isLegacyLearnPathname('/learn/plans')).toBe(false);
    expect(isLegacyLearnPathname('/learn/studio')).toBe(false);
    expect(isLegacyLearnPathname('/learn/mobile')).toBe(false);
    expect(isLegacyLearnPathname('/learn/dojo')).toBe(false);
    expect(isLegacyLearnPathname('/learn')).toBe(false);
    expect(isLegacyLearnPathname('/plans/junk')).toBe(false);
    expect(isLegacyLearnPathname('/workspace/extra')).toBe(false);
  });

  it.each([
    {
      pathname: '/workspace',
      search: '?embed=1',
      hash: '#s=abc',
      next: '/learn/studio?embed=1#s=abc',
    },
    {
      pathname: '/plans',
      search: '',
      hash: '',
      next: '/learn/plans',
    },
    {
      pathname: '/mobile',
      search: '',
      hash: '#track/interview-prep',
      next: '/learn/mobile#track/interview-prep',
    },
    {
      pathname: '/dojo',
      search: '',
      hash: '#g/sliding-window',
      next: '/learn/dojo#g/sliding-window',
    },
    {
      pathname: '/ideas',
      search: '',
      hash: '',
      next: '/interview?view=ideas',
    },
    {
      pathname: '/board',
      search: '',
      hash: '',
      next: '/interview?view=ideas',
    },
  ])('redirects legacy $pathname to the nested learn tree', ({ pathname, search, hash, next }) => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', { pathname, search, hash });
    expect(redirectLegacyLearnPath()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(null, '', next);
  });

  it('does not redirect already-nested learn paths', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/learn/studio',
      search: '',
      hash: '#s=abc',
    });
    expect(redirectLegacyLearnPath()).toBe(false);
    expect(replaceState).not.toHaveBeenCalled();
  });

  // The legacy table is a plain object, so `/constructor` used to match it
  // through Object.prototype, parse as a function-valued page and rewrite the
  // address bar to `/undefined`.
  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'])(
    'treats the inherited object name /%s as an unknown path',
    (name) => {
      const replaceState = vi.fn();
      vi.stubGlobal('history', { replaceState });
      vi.stubGlobal('location', { pathname: `/${name}`, search: '?x=1', hash: '' });
      expect(parsePageFromPathname(`/${name}`)).toBeNull();
      expect(isLegacyLearnPathname(`/${name}`)).toBe(false);
      expect(redirectLegacyLearnPath()).toBe(false);
      expect(replaceState).not.toHaveBeenCalled();
    },
  );

  it('carries the memory hub deep link in the hash, not the path', () => {
    expect(buildAppUrl('learn-memory', 'p/two-sum')).toMatch(/\/learn\/memory#p\/two-sum$/);
    expect(buildAppUrl('learn-memory', 'p/two-sum/vs/three-sum')).toMatch(
      /\/learn\/memory#p\/two-sum\/vs\/three-sum$/,
    );
    expect(buildAppUrl('learn-memory')).toMatch(/\/learn\/memory$/);
  });

  it('strips hash bodies', () => {
    expect(getHashBody('#track/foo')).toBe('track/foo');
    expect(getHashBody('')).toBe('');
  });

  it('decodes route parts without crashing on malformed URI input', () => {
    expect(decodeRoutePart('kubernetes%20basics')).toBe('kubernetes basics');
    expect(decodeRoutePart('%E0%A4%A')).toBe('%E0%A4%A');
    expect(parseCmsPageSlugFromPathname('/pages/system%20design')).toBe('system design');
    expect(parseCmsPageSlugFromPathname('/pages/terms/')).toBe('terms');
    expect(parseCmsPageSlugFromPathname('/pages/%E0%A4%A')).toBe('%E0%A4%A');
  });

  it('rejects malformed CMS page paths instead of rendering a different document', () => {
    expect(parseCmsPageSlugFromPathname('/pages')).toBeNull();
    expect(parseCmsPageSlugFromPathname('/pages/%20')).toBeNull();
    expect(parseCmsPageSlugFromPathname('/pages//terms')).toBeNull();
    expect(parseCmsPageSlugFromPathname('/pages/terms/history')).toBeNull();
  });

  it('strips checkout markers and snapshots when navigating to My Learning', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/profile',
      search: '?billing=success&credits=success&state=abc&embed=1',
      hash: '',
    });
    writeAppUrl('learn');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn?embed=1');
  });

  it('keeps checkout markers when staying on profile', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/store',
      search: '?billing=success&item=two-sum',
      hash: '',
    });
    writeAppUrl('profile');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/profile?billing=success');
  });

  it('strips studio share params when navigating away from workspace', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/learn/studio',
      search: '?item=two-sum&tab=recall&embed=1',
      hash: '',
    });
    writeAppUrl('learn');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn?embed=1');
  });

  it('notifies subscribers on programmatic URL writes', () => {
    vi.stubGlobal('location', { pathname: '/learn/studio', search: '', hash: '' });
    const listener = vi.fn();
    const unsubscribe = subscribeAppUrl(listener);
    writeAppUrl('home');
    expect(listener).toHaveBeenNthCalledWith(1, 'replace');
    writeAppUrl('learn', '', { replace: false });
    expect(listener).toHaveBeenNthCalledWith(2, 'push');
    unsubscribe();
    writeAppUrl('learn');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('isolates URL subscribers so one failure cannot block the router', () => {
    vi.stubGlobal('location', { pathname: '/learn/studio', search: '', hash: '' });
    const reportError = vi.fn();
    vi.stubGlobal('reportError', reportError);
    const failed = subscribeAppUrl(() => {
      throw new Error('listener failed');
    });
    const listener = vi.fn();
    const succeeded = subscribeAppUrl(listener);

    expect(() => writeAppUrl('home')).not.toThrow();
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'listener failed' }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    failed();
    succeeded();
  });

  it('notifies subscribers when a legacy learn path redirects', () => {
    vi.stubGlobal('location', { pathname: '/plans', search: '', hash: '' });
    const listener = vi.fn();
    const unsubscribe = subscribeAppUrl(listener);
    expect(redirectLegacyLearnPath()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('keeps studio share params on workspace navigation', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState: vi.fn() });
    vi.stubGlobal('location', {
      pathname: '/learn',
      search: '?item=two-sum&embed=1',
      hash: '',
    });
    writeAppUrl('workspace');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn/studio?item=two-sum&embed=1');
  });

  it('pushes history when replace: false so browser back can traverse', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState });
    vi.stubGlobal('location', {
      pathname: '/home',
      search: '',
      hash: '',
    });
    writeAppUrl('learn', '', { replace: false });
    expect(pushState).toHaveBeenCalledWith(null, '', '/learn');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('skips no-op URL writes', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState: vi.fn() });
    vi.stubGlobal('location', {
      pathname: '/learn',
      search: '',
      hash: '',
    });
    writeAppUrl('learn');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('keeps page overlays on a same-page write and drops them on a hop', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState: vi.fn() });
    vi.stubGlobal('location', {
      pathname: '/learn/memory',
      search: '?house=map&scratch=pad-1',
      hash: '#p/two-sum',
    });
    writeAppUrl('learn-memory', 'p/three-sum');
    expect(replaceState).toHaveBeenLastCalledWith(
      null,
      '',
      '/learn/memory?house=map&scratch=pad-1#p/three-sum',
    );
    writeAppUrl('learn');
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/learn?scratch=pad-1');
  });

  it('keeps unrelated history.state on a replace and sets it on a push', () => {
    const replaceState = vi.fn();
    const pushState = vi.fn();
    vi.stubGlobal('history', { replaceState, pushState, state: { scroll: 4 } });
    vi.stubGlobal('location', { pathname: '/learn', search: '', hash: '' });
    replaceAppUrl('/learn#plans');
    expect(replaceState).toHaveBeenCalledWith({ scroll: 4 }, '', '/learn#plans');
    replaceAppUrl('/learn#dojo', null);
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/learn#dojo');
    pushAppUrl('/learn/plans', { marker: true });
    expect(pushState).toHaveBeenCalledWith({ marker: true }, '', '/learn/plans');
  });

  it('asks the shell to follow a navigateToAppUrl that lands on another page', () => {
    const loc = { pathname: '/', search: '', hash: '' };
    const move = (_state: unknown, _title: string, url: string) => {
      const next = new URL(url, 'https://linearbits.test');
      Object.assign(loc, { pathname: next.pathname, search: next.search, hash: next.hash });
    };
    vi.stubGlobal('history', { pushState: vi.fn(move), replaceState: vi.fn(move), state: null });
    vi.stubGlobal('location', loc);
    const sync = vi.fn();
    const unregister = registerShellPageSync(sync);
    try {
      navigateToAppUrl('/jobs');
      expect(sync).toHaveBeenCalledTimes(1);
      navigateToAppUrl('/jobs/companies');
      expect(sync).toHaveBeenCalledTimes(1);
      navigateToAppUrl('/learn', { replace: true });
      expect(sync).toHaveBeenCalledTimes(2);
    } finally {
      unregister();
    }
    navigateToAppUrl('/erp');
    expect(sync).toHaveBeenCalledTimes(2);
  });
});
