import assert from 'node:assert/strict';
import test from 'node:test';
import {
  expectedRoute,
  hydrationFailures,
  hydrationTimingFailures,
  learnPerformanceRoutes,
  routePerformanceContentReadyMs,
  routePerformanceFailures,
  routePerformanceSurfaceContract,
  routePerformanceSurfaceFailures,
} from './slowHydrationRegression.lib.mjs';

test('maps release-gate paths to their app route', () => {
  assert.equal(expectedRoute('/'), 'home');
  assert.equal(expectedRoute('/learn'), 'learn');
  assert.equal(expectedRoute('/learn/plans'), 'plans');
  assert.equal(expectedRoute('/learn/memory'), 'learn-memory');
  assert.equal(expectedRoute('/start'), 'onboarding');
  assert.equal(expectedRoute('/pricing'), 'pricing');
  assert.equal(expectedRoute('/learn/map'), 'course');
  assert.equal(expectedRoute('/learn/map/graphs'), 'course');
  assert.equal(expectedRoute('/learn/dojo'), 'dojo');
  assert.equal(expectedRoute('/dojo'), 'dojo');
  assert.equal(expectedRoute('/learn/memory/recall'), 'learn-memory');
  assert.equal(expectedRoute('/learn/memory/recall/graphs'), 'learn-memory');
  assert.equal(expectedRoute('/learn/certifications'), 'certifications');
  assert.equal(expectedRoute('/learn/memory/rooms'), 'learn-memory');
  assert.equal(expectedRoute('/learn/studio'), 'workspace');
  assert.equal(expectedRoute('/learn/studio/two-sum'), 'workspace');
  assert.equal(expectedRoute('/admin'), 'admin');
  assert.equal(expectedRoute('/admin/users'), 'admin');
  assert.equal(expectedRoute('/verify/missing'), 'verify');
});

test('waits for the signed-out Plans page instead of its session spinner', () => {
  const contract = routePerformanceSurfaceContract('/learn/plans');
  assert.equal(contract?.readySelector, '[data-surface="plans"] h1');
  assert.equal(contract?.pendingSelector, '[aria-label="Checking your session"]');

  const pending = {
    route: 'plans',
    pathname: '/learn/plans',
    shellReadyMs: 100,
    instrumentedContentReadyMs: 120,
    surfaceReadyMs: undefined,
    surfaceFound: true,
    meaningfulContentLength: 0,
    workbenchReady: false,
    workbenchPending: true,
    workbenchFailed: false,
    workbenchErrors: [],
    gateFound: false,
    forbiddenTextFound: [],
  };
  assert.equal(
    routePerformanceContentReadyMs(pending, {
      expectedRouteName: 'plans',
      surfaceContract: contract,
    }),
    undefined,
  );
  assert.equal(
    routePerformanceContentReadyMs(
      {
        ...pending,
        surfaceReadyMs: 460,
        meaningfulContentLength: 200,
        workbenchReady: true,
        workbenchPending: false,
      },
      { expectedRouteName: 'plans', surfaceContract: contract },
    ),
    460,
  );
});

test('covers Memory Rooms for every viewer and admin for authenticated viewers', () => {
  const memoryRooms = '/learn/memory/rooms#p/two-sum-sorted';
  const studio = '/learn/studio?item=two-sum-sorted&focus=problem';
  const publicRoutes = [
    '/learn',
    '/learn/plans',
    '/learn/memory',
    '/learn/map',
    '/learn/dojo',
    '/learn/memory/recall',
    '/learn/certifications',
    '/start',
    '/pricing',
    memoryRooms,
    studio,
  ];
  assert.deepEqual(learnPerformanceRoutes(false), publicRoutes);
  assert.deepEqual(learnPerformanceRoutes(true), [...publicRoutes, '/admin/users']);
});

test('waits for the real Dojo catalog instead of its nested loading fallback', () => {
  const contract = routePerformanceSurfaceContract('/learn/dojo');
  assert.equal(
    contract?.readySelector,
    '[data-dojo-catalog-state="ready"], #dojo-patterns-panel .dojo-hub__grid',
  );
  assert.equal(contract?.pendingSelector, '[data-dojo-catalog-state="loading"]');

  const pending = {
    route: 'dojo',
    pathname: '/learn/dojo',
    shellReadyMs: 100,
    instrumentedContentReadyMs: 120,
    surfaceReadyMs: undefined,
    surfaceFound: true,
    meaningfulContentLength: 72,
    workbenchReady: false,
    workbenchPending: true,
    workbenchFailed: false,
    workbenchErrors: [],
    gateFound: false,
    forbiddenTextFound: [],
  };
  assert.equal(
    routePerformanceContentReadyMs(pending, {
      expectedRouteName: 'dojo',
      surfaceContract: contract,
    }),
    undefined,
  );
  assert.equal(
    routePerformanceContentReadyMs(
      {
        ...pending,
        surfaceReadyMs: 520,
        meaningfulContentLength: 320,
        workbenchReady: true,
        workbenchPending: false,
      },
      { expectedRouteName: 'dojo', surfaceContract: contract },
    ),
    520,
  );
});

test('waits for meaningful Memory Rooms content instead of its outer route wrapper', () => {
  const contract = routePerformanceSurfaceContract('/learn/memory/rooms');
  assert.equal(contract?.expectedSelector, '[data-testid="memory-hub-page"]');
  assert.match(contract?.readySelector ?? '', /memory-rooms-foyer/);

  const pending = {
    route: 'learn-memory',
    pathname: '/learn/memory/rooms',
    shellReadyMs: 100,
    instrumentedContentReadyMs: 120,
    sampledAtMs: 140,
    surfaceReadyMs: undefined,
    surfaceFound: true,
    meaningfulContentLength: 0,
    workbenchReady: false,
    workbenchPending: true,
    workbenchFailed: false,
    workbenchErrors: [],
    gateFound: false,
    forbiddenTextFound: [],
  };
  assert.equal(
    routePerformanceContentReadyMs(pending, {
      expectedRouteName: 'learn-memory',
      surfaceContract: contract,
    }),
    undefined,
  );

  const ready = {
    ...pending,
    sampledAtMs: 4_800,
    surfaceReadyMs: 480,
    meaningfulContentLength: 240,
    workbenchReady: true,
    workbenchPending: false,
  };
  assert.equal(
    routePerformanceContentReadyMs(ready, {
      expectedRouteName: 'learn-memory',
      surfaceContract: contract,
    }),
    480,
  );
});

test('delayed, pending, or failed admin data cannot satisfy useful-content readiness', () => {
  const contract = routePerformanceSurfaceContract('/admin/users');
  assert.deepEqual(routePerformanceSurfaceContract('/learn/studio'), null);
  assert.equal(contract?.expectedSelector, '.admin-app-shell');
  assert.equal(contract?.meaningfulSelector, '.admin-users-page');

  const earlyRouteWrapper = {
    route: 'admin',
    pathname: '/admin/users',
    shellReadyMs: 120,
    instrumentedContentReadyMs: 160,
    sampledAtMs: 190,
    surfaceFound: false,
    meaningfulContentLength: 0,
    workbenchReady: false,
    workbenchPending: false,
    workbenchFailed: false,
    workbenchErrors: [],
    gateFound: false,
    forbiddenTextFound: [],
  };
  assert.equal(
    routePerformanceContentReadyMs(earlyRouteWrapper, {
      expectedRouteName: 'admin',
      surfaceContract: contract,
    }),
    undefined,
  );
  assert.deepEqual(routePerformanceSurfaceFailures(earlyRouteWrapper, contract), [
    'expected authenticated surface .admin-app-shell',
    'authenticated workbench content is 0 characters; minimum is 40',
    'expected data-ready admin workbench [data-admin-workbench="users"][data-admin-workbench-state="ready"]',
  ]);

  const pendingWorkbench = {
    ...earlyRouteWrapper,
    surfaceFound: true,
    meaningfulContentLength: 240,
    workbenchPending: true,
  };
  assert.equal(
    routePerformanceContentReadyMs(pendingWorkbench, {
      expectedRouteName: 'admin',
      surfaceContract: contract,
    }),
    undefined,
  );
  assert.deepEqual(routePerformanceSurfaceFailures(pendingWorkbench, contract), [
    'expected data-ready admin workbench [data-admin-workbench="users"][data-admin-workbench-state="ready"]',
    'admin workbench data is still loading',
  ]);

  const failedWorkbench = {
    ...pendingWorkbench,
    surfaceReadyMs: 210,
    workbenchPending: false,
    workbenchFailed: true,
    workbenchErrors: ['Users are offline'],
  };
  assert.equal(
    routePerformanceContentReadyMs(failedWorkbench, {
      expectedRouteName: 'admin',
      surfaceContract: contract,
    }),
    undefined,
  );
  assert.deepEqual(routePerformanceSurfaceFailures(failedWorkbench, contract), [
    'expected data-ready admin workbench [data-admin-workbench="users"][data-admin-workbench-state="ready"]',
    'admin workbench data failed to load',
    'admin workbench error rendered: Users are offline',
  ]);

  const authorizedWorkbench = {
    ...failedWorkbench,
    sampledAtMs: 6_400,
    surfaceReadyMs: 640,
    workbenchReady: true,
    workbenchFailed: false,
    workbenchErrors: [],
  };
  assert.deepEqual(routePerformanceSurfaceFailures(authorizedWorkbench, contract), []);
  assert.equal(
    routePerformanceContentReadyMs(authorizedWorkbench, {
      expectedRouteName: 'admin',
      surfaceContract: contract,
    }),
    640,
  );
});

test('keeps Studio useful-content timing on its existing route mark', () => {
  const state = {
    route: 'workspace',
    shellReadyMs: 80,
    instrumentedContentReadyMs: 310,
    sampledAtMs: 900,
    contentSurface: 'Studio',
  };
  const options = { expectedRouteName: 'workspace', expectedContentSurface: 'Studio' };
  assert.equal(routePerformanceContentReadyMs(state, options), 310);
  assert.equal(
    routePerformanceContentReadyMs({ ...state, contentSurface: 'Get started' }, options),
    undefined,
  );
});

test('enforces the slow hydration acceptance target', () => {
  assert.deepEqual(hydrationTimingFailures(14_999), []);
  assert.deepEqual(hydrationTimingFailures(15_001), ['hydration took 15001ms; limit is 15000ms']);
});

test('enforces cold shell, useful-content, warm-navigation, and CLS targets', () => {
  assert.deepEqual(
    routePerformanceFailures({
      shellReadyMs: 999,
      contentReadyMs: 1_999,
      warmReadyMs: 499,
      cls: 0.1,
    }),
    [],
  );
  assert.deepEqual(
    routePerformanceFailures({
      shellReadyMs: 1_001,
      contentReadyMs: 2_001,
      warmReadyMs: 501,
      cls: 0.11,
    }),
    [
      'route shell took 1001ms; limit is 1000ms',
      'first useful content took 2001ms; limit is 2000ms',
      'warm navigation took 501ms; limit is 500ms',
      'CLS 0.110 exceeds 0.1',
    ],
  );
});

test('accepts a stable, hydrated page', () => {
  assert.deepEqual(
    hydrationFailures(
      {
        root: true,
        main: true,
        route: 'learn',
        bootError: false,
        h1Count: 1,
        bodyLength: 200,
        overflowPx: 0,
        cls: 0.04,
        errors: [],
      },
      { route: 'learn' },
    ),
    [],
  );
});

test('reports blank, unstable, errored hydration', () => {
  const failures = hydrationFailures(
    {
      root: true,
      main: false,
      route: '',
      bootError: true,
      h1Count: 0,
      bodyLength: 0,
      overflowPx: 20,
      cls: 0.4,
      errors: ['boom'],
    },
    { route: 'learn' },
  );
  assert.equal(failures.length, 8);
});
