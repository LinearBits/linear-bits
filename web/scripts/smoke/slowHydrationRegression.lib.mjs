export function learnPerformanceRoutes(authenticated = false) {
  return [
    '/learn',
    '/learn/plans',
    '/learn/pattern-verse',
    '/learn/map',
    '/learn/dojo',
    '/learn/mind-maps',
    '/learn/certifications',
    '/start',
    '/pricing',
    '/learn/memory-rooms#p/two-sum-sorted',
    '/learn/studio?item=two-sum-sorted&focus=problem',
    ...(authenticated ? ['/admin/users'] : []),
  ];
}

const ADMIN_FORBIDDEN_PERFORMANCE_STATES = [
  'Access denied',
  'Admin API unreachable',
  'Backend unavailable',
  'Viewing as another user',
];

export function routePerformanceSurfaceContract(pathname) {
  if (pathname === '/learn/plans') {
    return {
      expectedPathname: pathname,
      expectedSelector: '[data-surface="plans"]',
      meaningfulSelector: '[data-surface="plans"]',
      readySelector: '[data-surface="plans"] h1',
      pendingSelector: '[aria-label="Checking your session"]',
      errorSelector: '.error-boundary',
      minimumMeaningfulText: 40,
      forbiddenText: [],
    };
  }
  if (pathname === '/learn/dojo') {
    return {
      expectedPathname: pathname,
      expectedSelector: '[data-surface="dojo-hub"]',
      meaningfulSelector: '[aria-label="Algorithm dojo catalog"]',
      readySelector: '[data-dojo-catalog-state="ready"], #dojo-patterns-panel .dojo-hub__grid',
      pendingSelector: '[data-dojo-catalog-state="loading"]',
      errorSelector: '.error-boundary',
      minimumMeaningfulText: 40,
      forbiddenText: [],
    };
  }
  if (pathname === '/learn/memory-rooms') {
    const readySelector = '.mroom-preview, .mroom-page__study, .mroom-page__empty';
    return {
      expectedPathname: pathname,
      expectedSelector: '.memory-rooms-page',
      meaningfulSelector: readySelector,
      readySelector,
      pendingSelector: '[data-testid="memory-rooms-chunk-loading"]',
      errorSelector: '.error-boundary',
      minimumMeaningfulText: 40,
      forbiddenText: [],
    };
  }
  if (expectedRoute(pathname) !== 'admin') return null;
  return {
    expectedPathname: pathname,
    expectedSelector: '.admin-app-shell',
    meaningfulSelector: '.admin-users-page',
    readySelector: '[data-admin-workbench="users"][data-admin-workbench-state="ready"]',
    pendingSelector: '[data-admin-workbench="users"][data-admin-workbench-state="loading"]',
    errorSelector: '[data-admin-workbench="users"][data-admin-workbench-state="error"]',
    minimumMeaningfulText: 40,
    forbiddenText: ADMIN_FORBIDDEN_PERFORMANCE_STATES,
  };
}

export function routePerformanceSurfaceFailures(state, contract) {
  if (!contract) return [];
  const failures = [];
  if (state?.pathname !== contract.expectedPathname) {
    failures.push(`pathname is ${state?.pathname || 'missing'}, want ${contract.expectedPathname}`);
  }
  if (!state?.surfaceFound) {
    failures.push(`expected authenticated surface ${contract.expectedSelector}`);
  }
  if ((state?.meaningfulContentLength ?? 0) < contract.minimumMeaningfulText) {
    failures.push(
      `authenticated workbench content is ${state?.meaningfulContentLength ?? 0} characters; minimum is ${contract.minimumMeaningfulText}`,
    );
  }
  if (!state?.workbenchReady) {
    failures.push(`expected data-ready admin workbench ${contract.readySelector}`);
  }
  if (state?.workbenchPending) failures.push('admin workbench data is still loading');
  if (state?.workbenchFailed) failures.push('admin workbench data failed to load');
  for (const text of state?.workbenchErrors ?? []) {
    failures.push(`admin workbench error rendered: ${text}`);
  }
  if (state?.gateFound) failures.push('authentication or entitlement gate rendered');
  for (const text of state?.forbiddenTextFound ?? []) {
    failures.push(`forbidden gate state rendered: ${text}`);
  }
  return failures;
}

export function routePerformanceContentReadyMs(
  state,
  { expectedRouteName, expectedContentSurface, surfaceContract = null } = {},
) {
  if (state?.route !== expectedRouteName) return undefined;
  if (expectedContentSurface && state?.contentSurface !== expectedContentSurface) return undefined;
  if (!Number.isFinite(state?.shellReadyMs)) return undefined;
  if (!Number.isFinite(state?.instrumentedContentReadyMs)) return undefined;
  if (routePerformanceSurfaceFailures(state, surfaceContract).length) return undefined;
  return surfaceContract ? state?.surfaceReadyMs : state.instrumentedContentReadyMs;
}

export function expectedRoute(pathname) {
  if (pathname === '/' || pathname === '/home') return 'home';
  if (pathname === '/learn') return 'learn';
  if (pathname === '/learn/plans') return 'plans';
  if (pathname === '/learn/pattern-verse') return 'pattern-verse';
  if (pathname === '/start') return 'onboarding';
  if (pathname === '/pricing') return 'pricing';
  if (pathname === '/learn/map' || pathname.startsWith('/learn/map/')) return 'course';
  if (pathname === '/learn/dojo' || pathname === '/dojo') return 'dojo';
  if (pathname === '/learn/mind-maps' || pathname.startsWith('/learn/mind-maps/')) {
    return 'mind-maps';
  }
  if (pathname === '/learn/certifications') return 'certifications';
  if (pathname === '/learn/memory-rooms') return 'memory-rooms';
  if (pathname === '/learn/studio' || pathname.startsWith('/learn/studio/')) return 'workspace';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  if (pathname.startsWith('/verify')) return 'verify';
  return null;
}

export function hydrationFailures(state, { route, maxCls = 0.25 } = {}) {
  const failures = [];
  if (!state?.root) failures.push('React root is missing');
  if (!state?.main) failures.push('application main region is missing');
  if (route && state?.route !== route)
    failures.push(`route is ${state?.route || 'missing'}, want ${route}`);
  if (state?.bootError) failures.push('boot error boundary rendered');
  if ((state?.h1Count ?? 0) !== 1) failures.push(`expected one h1, found ${state?.h1Count ?? 0}`);
  if ((state?.bodyLength ?? 0) < 40) failures.push('page body is effectively empty');
  if ((state?.overflowPx ?? 0) > 2) failures.push(`horizontal overflow is ${state.overflowPx}px`);
  if ((state?.cls ?? 0) > maxCls) failures.push(`CLS ${state.cls.toFixed(3)} exceeds ${maxCls}`);
  for (const error of state?.errors ?? []) failures.push(`browser error: ${error}`);
  return failures;
}

export function hydrationTimingFailures(elapsedMs, { maxElapsedMs = 15_000 } = {}) {
  return elapsedMs > maxElapsedMs
    ? [`hydration took ${elapsedMs}ms; limit is ${maxElapsedMs}ms`]
    : [];
}

export function routePerformanceFailures(
  state,
  { shellMs = 1_000, contentMs = 2_000, warmMs = 500, maxCls = 0.1 } = {},
) {
  const failures = [];
  if (!Number.isFinite(state?.shellReadyMs)) failures.push('route-shell mark is missing');
  else if (state.shellReadyMs > shellMs)
    failures.push(`route shell took ${Math.round(state.shellReadyMs)}ms; limit is ${shellMs}ms`);
  if (!Number.isFinite(state?.contentReadyMs))
    failures.push('first-useful-content mark is missing');
  else if (state.contentReadyMs > contentMs)
    failures.push(
      `first useful content took ${Math.round(state.contentReadyMs)}ms; limit is ${contentMs}ms`,
    );
  if (Number.isFinite(state?.warmReadyMs) && state.warmReadyMs > warmMs)
    failures.push(`warm navigation took ${Math.round(state.warmReadyMs)}ms; limit is ${warmMs}ms`);
  if ((state?.cls ?? 0) > maxCls) failures.push(`CLS ${state.cls.toFixed(3)} exceeds ${maxCls}`);
  return failures;
}
