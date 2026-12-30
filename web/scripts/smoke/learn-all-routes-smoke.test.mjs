import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAllSmokeRoutes } from './allRoutesCatalog.mjs';
import {
  createAllRoutesBrowserAudit,
  isExpectedRouteCancellation,
} from '../lib/all-routes-browser-audit.mjs';
import {
  acquisitionSeoDetailRoutes,
  assertCompleteRouteReport,
  assertSemanticRouteContracts,
  assertSmokeIdentity,
  canonicalAppRoutePaths,
  uncoveredPageRoutes,
  collectActionableBrowserErrors,
  collectExpectationIssues,
  collectForbiddenSelectorIssues,
  collectLocationIssues,
  collectStructureIssues,
  expectedRoutePath,
  expectedRouteUrl,
  findExpectedVisibleText,
  freePracticeMemoryRoomRoutes,
  isAwaitedImageTimedOut,
  isBrokenImageState,
  isImageRectInViewport,
  isVisibleSelectorState,
  isVisibleTextRect,
  matchesExpectedState,
  paidContentExpectation,
  parseSmokeTimeout,
  profileContentExpectation,
  requireSiteFeatureFlag,
  resolveSmokeSession,
  scratchContentExpectation,
  shouldAwaitImageState,
  studioContentExpectation,
  studioProblemRunExpectation,
  techRouteContract,
} from '../lib/all-routes-smoke-contract.mjs';

const seoRouteShells = JSON.parse(
  readFileSync(new globalThis.URL('../../public/seo-route-shells.json', import.meta.url), 'utf8'),
);

function publicRoutes(overrides = {}) {
  return buildAllSmokeRoutes({
    baseUrl: new URL('http://127.0.0.1:4432'),
    isLocalBase: true,
    smokeRole: 'public',
    authenticated: false,
    canOpenPaidRoutes: false,
    techEnabled: false,
    mindMapsEnabled: true,
    jobsEnabled: true,
    jobsOpen: true,
    feedbackEnabled: false,
    acquisitionRoutes: [],
    checksStudioRun: false,
    runnerDisabled: true,
    ...overrides,
  });
}

test('question sets use the Tech gate and require an interview link when enabled', () => {
  const lookup = (techEnabled) =>
    publicRoutes({ techEnabled }).find((route) => route.id === 'page-question-sets');
  assert.equal(lookup(false).expectedPath, 'learn/studio?page=gallery');
  assert.equal(lookup(false).expectedSelector, '.studio-gallery-body');
  assert.equal(lookup(true).expectedStateMode, 'all');
  assert.deepEqual(lookup(true).expectedAnyText, ['Open the full link from your interviewer.']);
  assert.match(lookup(true).expectedSelector, /question-sets.*alert/);
});

test('legal aliases may render at their own exact paths only on loopback', () => {
  for (const name of ['terms', 'privacy']) {
    for (const isLocalBase of [true, false]) {
      const route = publicRoutes({ isLocalBase }).find((r) => r.id === 'legal-' + name + '-alias');
      const origin = 'http://127.0.0.1:4432/';
      const check = (path) =>
        collectLocationIssues(
          origin + path,
          origin + route.expectedPath,
          '',
          false,
          route.alternatePath,
        );
      assert.equal(check(name).length, 0);
      assert.equal(check('pages/' + name).length === 0, isLocalBase);
      assert.ok(check('pages/other').length);
    }
  }
});

test('Jobs redirects depend on access and the current viewer', () => {
  const find = (id, overrides) => publicRoutes(overrides).find((r) => r.id === id);
  assert.equal(find('jobs-companies').expectedPath, 'jobs/search?view=companies');
  assert.equal(find('jobs-companies', { jobsOpen: false }).expectedPath, undefined);
  assert.equal(find('jobs-get-started').expectedPath, 'jobs/overview');
  assert.equal(find('jobs-get-started', { authenticated: true }).expectedPath, undefined);
});

test('acquisition route smoke covers the exact generated 15 chapter details', () => {
  const routes = acquisitionSeoDetailRoutes(seoRouteShells);
  assert.equal(routes.length, 15);
  assert.equal(
    routes.filter((route) => route.id.startsWith('memory-language-chapter-')).length,
    15,
  );
  assert.equal(new Set(routes.map((route) => route.path)).size, 15);
  assert.deepEqual(
    routes.find((route) => route.id === 'memory-language-chapter-read-between-the-clues'),
    {
      id: 'memory-language-chapter-read-between-the-clues',
      path: 'learn/memory/grammar/read-between-the-clues',
      expectedSelector: '[data-testid="memory-hub-page"]',
    },
  );
  const canonicalRooms = freePracticeMemoryRoomRoutes();
  assert.equal(canonicalRooms.length, 24);
  assert.equal(canonicalRooms[0]?.path, 'learn/memory/rooms#p/prep-arrays-two-sum');
  assert.equal(new Set(canonicalRooms.map((route) => route.path)).size, 24);
  assert.ok(
    routes.some(
      (route) =>
        route.path === 'learn/memory/grammar/search-and-order' &&
        route.expectedSelector === '[data-testid="memory-hub-page"]',
    ),
  );
});

test('acquisition route smoke rejects a missing inference chapter', () => {
  const incomplete = { ...seoRouteShells };
  delete incomplete['/learn/memory/grammar/read-between-the-clues'];
  assert.throws(
    () => acquisitionSeoDetailRoutes(incomplete),
    /must contain 15 Memory Language chapters/,
  );
});

test('Free route smoke opens the authored Easy rooms inside the consolidated Memory hub', () => {
  const acquisition = acquisitionSeoDetailRoutes(seoRouteShells, 'free');
  const rooms = freePracticeMemoryRoomRoutes('free');
  assert.equal(acquisition.length, 15);
  for (const itemId of [
    'prep-arrays-two-sum',
    'valid-palindrome-core',
    'reverse-linked-list',
    'validate-parentheses-core',
    'binary-search',
    'climbing-stairs',
  ]) {
    const roomRoute = rooms.find((entry) => entry.id === `free-practice-memory-room-${itemId}`);
    assert.equal(roomRoute?.expectedPath, `learn/memory/rooms#p/${itemId}`);
    assert.equal(roomRoute?.expectedSelector, 'main#main-content[data-route="learn-memory"]');
  }
  assert.equal(
    rooms.find((route) => route.id === 'free-practice-memory-room-prep-arrays-two-sum')
      ?.expectedPath,
    'learn/memory/rooms#p/prep-arrays-two-sum',
  );
});

/**
 * Every page the app can route to has to be in the smoke list.
 */
test('the smoke list covers every page in ROUTE_DEFS', () => {
  const smoke = readFileSync(
    new globalThis.URL('./learn-all-routes-smoke.mjs', import.meta.url),
    'utf8',
  );
  const catalog = readFileSync(
    new globalThis.URL('./allRoutesCatalog.mjs', import.meta.url),
    'utf8',
  );
  const block = catalog.split('const allRoutes = [')[1]?.split('\n  ];')[0] ?? '';
  assert.ok(block, 'could not read the allRoutes list');
  const covered = new Set([
    ...[...block.matchAll(/path: '([^']*)'/g)].map((match) => match[1]),
    // Routes declared through a helper: (id, path, selector).
    ...[...block.matchAll(/Route\(\s*'[^']*',\s*'([^']*)'/g)].map((match) => match[1]),
  ]);

  const routeDefs = readFileSync(
    new globalThis.URL('../../src/lib/navigation/routeManifest.generated.ts', import.meta.url),
    'utf8',
  );
  const paths = canonicalAppRoutePaths(routeDefs);
  assert.ok(paths.length > 20, `parsed only ${paths.length} pages`);
  assert.match(
    smoke,
    /allRoutes\.push\(\s*\.\.\.uncoveredPageRoutes\(/,
    'the smoke list no longer appends a default entry for pages it does not name',
  );
  const defaults = uncoveredPageRoutes(
    routeDefs,
    [...covered].map((path) => ({ path })),
  );
  for (const route of defaults) {
    assert.match(route.expectedSelector, /^main\[data-route=/);
    covered.add(route.path);
  }

  for (const path of paths) {
    const hit = [...covered].some((entry) => entry.split(/[?#]/)[0] === path);
    assert.ok(hit, `/${path} has no route in the all-routes smoke list`);
  }
});

function completeReport(routes) {
  const viewports = [{ name: 'desktop' }, { name: 'mobile' }];
  const results = routes.flatMap(({ id }) =>
    viewports.map(({ name }) => ({ route: id, viewport: name, status: 'passed' })),
  );
  return { role: 'public', routes, viewports, results, passed: results.length, failed: 0 };
}

test('the full audit verifies the exact published inventory and every canonical app page', () => {
  const generatedRoutes = acquisitionSeoDetailRoutes(seoRouteShells);
  const appRoute = { id: 'studio-gallery', path: 'learn/studio?page=gallery' };
  const options = { role: 'public', generatedRoutes, appRoutePaths: ['learn/studio'] };
  assert.doesNotThrow(() =>
    assertCompleteRouteReport(completeReport([...generatedRoutes, appRoute]), options),
  );
  const [first, ...others] = generatedRoutes;
  assert.throws(
    () => assertCompleteRouteReport(completeReport([...others, appRoute]), options),
    /do not match the SEO manifest/,
  );
  assert.throws(
    () =>
      assertCompleteRouteReport(
        completeReport([{ ...first, path: 'wrong' }, ...others, appRoute]),
        options,
      ),
    /do not match the SEO manifest/,
  );
  assert.throws(
    () => assertCompleteRouteReport(completeReport(generatedRoutes), options),
    /missing canonical app routes/,
  );
});

test('a focused audit checks exactly the requested IDs and rejects duplicate viewport proof', () => {
  const routes = [{ id: 'studio-gallery', path: 'learn/studio?page=gallery' }];
  const report = completeReport(routes);
  const options = { role: 'public', selectedRouteIds: ['studio-gallery'] };
  assert.doesNotThrow(() => assertCompleteRouteReport(report, options));
  assert.throws(
    () => assertCompleteRouteReport(report, { ...options, selectedRouteIds: ['learn'] }),
    /focused selection/,
  );
  report.results[1] = report.results[0];
  assert.throws(() => assertCompleteRouteReport(report, options), /duplicate check/);
});

test('ordinary routes cannot rely on generic landmarks alone', () => {
  assert.doesNotThrow(() =>
    assertSemanticRouteContracts([
      { id: 'content', path: 'content', expectedSelector: '[data-testid="content"]' },
      { id: 'fallback', path: 'fallback', expectedAnyText: ['Unavailable'] },
      { id: 'legacy', path: 'legacy', kind: 'local-redirect' },
    ]),
  );
  assert.throws(
    () =>
      assertSemanticRouteContracts([
        { id: 'empty-selector', path: 'one', expectedSelector: ' ' },
        { id: 'empty-text', path: 'two', expectedAnyText: ['', ' '] },
      ]),
    /missing: empty-selector, empty-text/,
  );
  const smoke = readFileSync(
    new globalThis.URL('./learn-all-routes-smoke.mjs', import.meta.url),
    'utf8',
  );
  assert.match(smoke, /assertSemanticRouteContracts\(allRoutes\);/);
});

test('all-routes timeout is bounded and rejects malformed overrides', () => {
  assert.equal(parseSmokeTimeout(''), 25_000);
  assert.equal(parseSmokeTimeout('30000'), 30_000);
  for (const invalid of ['0', '4999', '120001', '1.5', 'forever']) {
    assert.throws(() => parseSmokeTimeout(invalid), /LINEAR_LEARN_SMOKE_TIMEOUT_MS/);
  }
});

test('smoke roles cannot claim authenticated evidence without a matching cookie contract', () => {
  assert.deepEqual(resolveSmokeSession('', ''), {
    role: 'public',
    sessionCookie: '',
    authenticated: false,
    canOpenPaidRoutes: false,
  });
  assert.deepEqual(resolveSmokeSession(' free ', ' session '), {
    role: 'free',
    sessionCookie: 'session',
    authenticated: true,
    canOpenPaidRoutes: false,
  });
  assert.deepEqual(resolveSmokeSession('pro', 'session'), {
    role: 'pro',
    sessionCookie: 'session',
    authenticated: true,
    canOpenPaidRoutes: true,
  });
  assert.throws(() => resolveSmokeSession('public', 'session'), /must be empty/);
  assert.throws(() => resolveSmokeSession('free', ''), /required for the free/);
  assert.throws(() => resolveSmokeSession('pro', ''), /required for the pro/);
  assert.throws(() => resolveSmokeSession('admin', 'session'), /must be one of public, free, pro/);
  assert.throws(() => resolveSmokeSession('pr0', 'session'), /must be one of public, free, pro/);
});

test('smoke identity must prove the declared viewer state', () => {
  assert.doesNotThrow(() => assertSmokeIdentity('public', { status: 204, body: null }));
  assert.doesNotThrow(() => assertSmokeIdentity('public', { status: 401, body: null }));
  assert.doesNotThrow(() =>
    assertSmokeIdentity('public', {
      status: 200,
      body: { id: 'anonymous', is_anonymous: true },
    }),
  );
  assert.doesNotThrow(() =>
    assertSmokeIdentity('free', {
      status: 200,
      body: { id: 'learner-1', is_anonymous: false, plan_id: 'free' },
    }),
  );
  assert.doesNotThrow(() =>
    assertSmokeIdentity('pro', {
      status: 200,
      body: { id: 'learner-2', is_anonymous: false, plan_id: 'pro' },
    }),
  );
  assert.throws(
    () =>
      assertSmokeIdentity('pro', {
        status: 200,
        body: { id: 'learner-1', is_anonymous: false, plan_id: 'free' },
      }),
    /resolved to plan free/,
  );
  assert.throws(
    () =>
      assertSmokeIdentity('free', {
        status: 200,
        body: { id: 'anonymous', is_anonymous: true, plan_id: 'free' },
      }),
    /did not resolve to a signed-in learner/,
  );
  for (const identity of [
    { status: 200, body: { id: 'learner-1', is_anonymous: false, plan_id: 'free' } },
    { status: 401, body: { id: 'learner-1', is_anonymous: false, plan_id: 'free' } },
    { status: 200, body: null },
    { status: 204, body: { id: 'learner-1', is_anonymous: false, plan_id: 'free' } },
    { status: 500, body: null },
  ]) {
    assert.throws(
      () => assertSmokeIdentity('public', identity),
      /did not resolve to a signed-out viewer/,
    );
  }
});

test('paid content contracts require the exact locked or entitled state for each role', () => {
  const contract = {
    paidSelector: '.paid-content',
    gateSelector: '.paid-gate',
    gateTextByRole: {
      public: ['Problem scenes are a Pro feature'],
      free: ['Problem scenes are a Pro feature'],
    },
  };
  for (const role of ['public', 'free']) {
    assert.deepEqual(paidContentExpectation(role, contract), {
      expectedSelector: '.paid-gate',
      expectedAnyText: ['Problem scenes are a Pro feature'],
      expectedStateMode: 'all',
      forbiddenSelector: '.paid-content',
    });
  }
  assert.deepEqual(paidContentExpectation('pro', contract), {
    expectedSelector: '.paid-content',
    forbiddenSelector: '.paid-gate',
  });
  assert.throws(
    () =>
      paidContentExpectation('free', {
        paidSelector: '.paid-content',
        gateSelector: '.paid-gate',
        gateTextByRole: { public: ['Problem scenes are a Pro feature'] },
      }),
    /role-specific paid gate text contract is required for free/,
  );
});

test('every Studio reader role requires its content surface', () => {
  for (const role of ['public', 'free', 'pro']) {
    assert.deepEqual(studioContentExpectation(role, '.studio-content'), {
      expectedSelector: '.studio-content',
    });
  }
});

test('Studio Run checks the action gate for each viewer', () => {
  const signIn = 'button[aria-label="Run code on LinearBits, sign in to continue"]';
  const upgrade = 'button[aria-label="Run code, requires Pro"]';
  assert.deepEqual(studioProblemRunExpectation('public'), { expectedSelector: signIn });
  assert.deepEqual(studioProblemRunExpectation('free', { freeQuota: { remaining: 0, limit: 3 } }), {
    expectedSelector: upgrade,
  });
  assert.deepEqual(studioProblemRunExpectation('free', { freeQuota: { remaining: 1, limit: 3 } }), {
    expectedSelector: 'button[aria-label^="Run code, 1 of 3 runs left"]:enabled',
    forbiddenSelector: `${signIn}, ${upgrade}`,
  });
  assert.match(
    studioProblemRunExpectation('pro', { runnerDisabled: true }).expectedSelector,
    /:disabled/,
  );
  assert.deepEqual(studioProblemRunExpectation('pro'), {
    expectedSelector: '[aria-label="Solution workspace"]',
    forbiddenSelector: `${signIn}, ${upgrade}`,
  });
});

test('profile contracts prove the rendered viewer state, not only the identity endpoint', () => {
  assert.deepEqual(profileContentExpectation('public'), {
    expectedSelector: '[data-surface="profile"] .auth-button--signin',
    forbiddenSelector: '[data-surface="profile"] nav[aria-label="Profile sections"]',
  });
  for (const role of ['free', 'pro']) {
    assert.deepEqual(profileContentExpectation(role), {
      expectedSelector: '[data-surface="profile"] nav[aria-label="Profile sections"]',
      forbiddenSelector: '[data-surface="profile"] .auth-button--signin',
    });
  }
});

test('role-state selectors match the rendered profile and published content contracts', () => {
  const profilePage = readFileSync(
    new globalThis.URL('../../src/surfaces/account/profile/ProfilePage.tsx', import.meta.url),
    'utf8',
  );
  const profileSectionNav = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/account/profile/sections/ProfileSectionNav.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  const authButton = readFileSync(
    new globalThis.URL('../../src/shell/auth/AuthButton.tsx', import.meta.url),
    'utf8',
  );
  const upgradeDialog = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/commerce/billing/checkout/PremiumUpgradeDialog.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  const catalogGate = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/learning/learn/premium/CatalogItemGate.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  const lockedAffordances = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/learning/learn/premium/lockedAffordances.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  const runStudio = [
    '../../src/surfaces/learning/panels/problem/RunStudioBody.tsx',
    '../../src/surfaces/learning/panels/problem/run-studio/RunStudioStageView.tsx',
  ]
    .map((rel) => readFileSync(new globalThis.URL(rel, import.meta.url), 'utf8'))
    .join('\n');
  const runWorkspace = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/learning/panels/problem/run-studio/RunStudioWorkspace.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  const referencePeek = readFileSync(
    new globalThis.URL(
      '../../src/surfaces/learning/panels/problem/run-studio/ReferencePeek.tsx',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(profilePage, /data-surface="profile"/);
  assert.match(profilePage, /<ProfileSectionNav\b/);
  assert.match(profileSectionNav, /aria-label="Profile sections"/);
  assert.match(authButton, /auth-button--signin/);
  assert.match(upgradeDialog, /className="premium-upgrade-dialog__panel"/);
  assert.match(upgradeDialog, /role="dialog"/);
  assert.match(upgradeDialog, /aria-modal="true"/);
  assert.match(catalogGate, /className="catalog-item-gate__read/);
  assert.match(lockedAffordances, /data-testid="locked-ribbon"/);
  assert.match(lockedAffordances, /Reading “\{title\}” is free/);
  assert.match(runStudio, /'tal-run flex/);
  assert.match(runWorkspace, /aria-label="Solution workspace"/);
  assert.match(
    referencePeek,
    /aria-label=\{\s*alternativeMethodSelected \? `\$\{methodLabel\} solution source` : 'Reference solution'\s*\}/,
  );
});

test('Scratch opens the workspace for every viewer', () => {
  for (const role of ['public', 'free', 'pro']) {
    assert.deepEqual(scratchContentExpectation(role, '[data-testid="scratch-workspace"]'), {
      expectedSelector: '[data-testid="scratch-workspace"]',
      forbiddenSelector: '.product-auth-gate',
    });
  }
});

test('any accepted text or selector alternative satisfies a route state', () => {
  assert.equal(
    matchesExpectedState({
      expectedAnyText: ['Unavailable', 'Not found'],
      matchedText: 'Not found',
    }),
    true,
  );
  assert.equal(matchesExpectedState({ expectedSelector: '.ready', selectorFound: true }), true);
  assert.equal(
    matchesExpectedState({ expectedAnyText: ['Unavailable'], matchedText: null }),
    false,
  );
});

test('an all-state contract requires both its exact text and visible selector', () => {
  const contract = {
    expectedAnyText: ['Problem scenes are a Pro feature'],
    expectedSelector: '.paid-gate',
    expectedStateMode: 'all',
  };
  assert.equal(
    matchesExpectedState({
      ...contract,
      matchedText: contract.expectedAnyText[0],
      selectorFound: true,
    }),
    true,
  );
  assert.equal(
    matchesExpectedState({
      ...contract,
      matchedText: contract.expectedAnyText[0],
      selectorFound: false,
    }),
    false,
  );
  assert.equal(
    matchesExpectedState({ ...contract, matchedText: null, selectorFound: true }),
    false,
  );
});

test('selector visibility requires layout and visible CSS', () => {
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
    }),
    true,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 0,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      effectiveOpacity: 0,
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'none',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'hidden',
      opacity: '1',
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '0',
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'hidden',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      visibleWidth: 0,
      visibleHeight: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      visibleWidth: 20,
      visibleHeight: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
      fullyClipped: true,
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      visibleWidth: 20,
      visibleHeight: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
      checkVisibility: false,
    }),
    false,
  );
  assert.equal(
    isVisibleSelectorState({
      width: 20,
      height: 10,
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      contentVisibility: 'visible',
      treeHidden: true,
    }),
    false,
  );
});

test('visible text geometry rejects offscreen and ancestor-clipped ranges', () => {
  assert.equal(isVisibleTextRect({ left: 10, top: 20, right: 40, bottom: 35 }, 100, 100), true);
  assert.equal(isVisibleTextRect({ left: 10, top: 150, right: 40, bottom: 165 }, 100, 100), false);
  assert.equal(
    isVisibleTextRect({ left: 10, top: 20, right: 40, bottom: 35 }, 100, 100, [
      {
        clipX: false,
        clipY: true,
        rect: { left: 0, top: 0, right: 100, bottom: 10 },
      },
    ]),
    false,
  );
  assert.equal(
    isVisibleTextRect({ left: 10, top: 5, right: 40, bottom: 15 }, 100, 100, [
      {
        clipX: false,
        clipY: true,
        rect: { left: 0, top: 0, right: 100, bottom: 10 },
      },
    ]),
    true,
  );
});

test('expected route text is matched only from the visible text snapshot', () => {
  assert.equal(
    findExpectedVisibleText(['Problem scenes are a Pro feature'], 'Visible navigation only'),
    null,
  );
  assert.equal(
    findExpectedVisibleText(
      ['Problem scenes are a Pro feature'],
      'Problem scenes are a Pro feature Unlock with Pro',
    ),
    'Problem scenes are a Pro feature',
  );
  assert.equal(
    findExpectedVisibleText(['A   spaced phrase'], 'A spaced phrase'),
    'A   spaced phrase',
  );
});

test('visible text matching preserves inline punctuation without crossing blocks', () => {
  assert.equal(
    findExpectedVisibleText(['Reading “N-Queens” is free'], ['Reading “ N-Queens ” is free']),
    'Reading “N-Queens” is free',
  );
  assert.equal(
    findExpectedVisibleText(['Reading “N-Queens” is free'], ['Reading “', 'N-Queens', '” is free']),
    null,
  );
});

test('a navigation failure cannot invent missing landmark failures', () => {
  assert.deepEqual(collectStructureIssues(undefined), []);
  assert.deepEqual(collectStructureIssues(null), []);
  assert.deepEqual(
    collectStructureIssues({
      mainCount: 0,
      h1Count: 0,
      mainTextLength: 0,
      h1Texts: [],
    }),
    ['structure: expected exactly one <main>, found 0', 'structure: expected at least one <h1>'],
  );
});

test('route locations preserve the requested path, query, and hash', () => {
  const expected = 'https://learn.example/learn/studio?item=n-queens#panel';
  assert.deepEqual(collectLocationIssues(expected, expected), []);
  assert.deepEqual(
    collectLocationIssues('https://learn.example/learn/studio?item=two-sum#panel', expected),
    [
      'location: expected https://learn.example/learn/studio?item=n-queens#panel, received https://learn.example/learn/studio?item=two-sum#panel',
    ],
  );
  assert.deepEqual(
    collectLocationIssues('https://learn.example/learn/studio?item=n-queens#overview', expected),
    [
      'location: expected https://learn.example/learn/studio?item=n-queens#panel, received https://learn.example/learn/studio?item=n-queens#overview',
    ],
  );
});

test('a saved light or dark theme may follow the route without hiding other query drift', () => {
  const expected = 'https://learn.example/learn/studio?item=n-queens#panel';
  assert.deepEqual(
    collectLocationIssues(
      'https://learn.example/learn/studio?item=n-queens&theme=dark#panel',
      expected,
    ),
    [],
  );
  assert.deepEqual(
    collectLocationIssues(
      'https://learn.example/learn/studio?item=n-queens&theme=light#panel',
      expected,
    ),
    [],
  );
  for (const query of [
    'item=n-queens&theme=unknown',
    'item=n-queens&theme=dark&view=hub',
    'item=n-queens&theme=dark&theme=light',
  ]) {
    assert.equal(
      collectLocationIssues(`https://learn.example/learn/studio?${query}#panel`, expected).length,
      1,
    );
  }
});

test('the home alias may serve directly or redirect to the canonical landing path', () => {
  const expected = 'https://learn.example/home';
  assert.deepEqual(collectLocationIssues(expected, expected, '', false, '/'), []);
  assert.deepEqual(collectLocationIssues('https://learn.example/', expected, '', false, '/'), []);
  for (const actual of ['https://learn.example/about', 'https://other.example/']) {
    assert.equal(collectLocationIssues(actual, expected, '', false, '/').length, 1);
  }
});

test('redirect target requires its mode while accepting runtime view parameters', () => {
  const expected = 'https://learn.example/interview?boardMode=video-creatives';
  assert.deepEqual(
    collectLocationIssues(
      'https://learn.example/interview?view=hub&boardMode=video-creatives&focus=canvas',
      expected,
      '',
      true,
    ),
    [],
  );
  assert.equal(
    collectLocationIssues('https://learn.example/interview?view=hub', expected, '', true).length,
    1,
  );
});

test('Memory House accepts a canonical problem hash inside the consolidated Memory hub', () => {
  const expected = 'https://learn.example/learn/memory/rooms';
  assert.deepEqual(
    collectLocationIssues(
      'https://learn.example/learn/memory/rooms#p/prep-arrays-move-all-zeros-to-end',
      expected,
      '#p/',
    ),
    [],
  );
  for (const actual of [
    'https://learn.example/learn/memory/rooms#p/',
    'https://learn.example/learn/memory/rooms#wrong/prep-arrays-two-sum',
    'https://learn.example/learn/studio#p/prep-arrays-two-sum',
  ]) {
    assert.equal(collectLocationIssues(actual, expected, '#p/').length, 1);
  }
});

test('route locations honor canonical and viewport-specific destinations', () => {
  const baseUrl = 'https://learn.example/';
  const requestedUrl = 'https://learn.example/vim#level/smoke';
  const route = {
    kind: 'local-redirect',
    expectedPath: 'learn/dojo#g/vim/smoke',
    expectedPathByViewport: { mobile: 'learn/dojo' },
  };
  assert.equal(expectedRoutePath(route, 'desktop'), 'learn/dojo#g/vim/smoke');
  assert.equal(expectedRoutePath(route, 'mobile'), 'learn/dojo');
  assert.equal(
    expectedRouteUrl(route, requestedUrl, baseUrl, 'desktop'),
    'https://learn.example/learn/dojo#g/vim/smoke',
  );
  assert.equal(
    expectedRouteUrl(route, requestedUrl, baseUrl, 'mobile'),
    'https://learn.example/learn/dojo',
  );
  assert.equal(
    expectedRouteUrl({ expectedPath: 'start#room' }, 'https://learn.example/start', baseUrl),
    'https://learn.example/start#room',
  );
  assert.equal(
    expectedRouteUrl({}, 'https://learn.example/about', baseUrl, 'mobile'),
    'https://learn.example/about',
  );
  assert.equal(
    expectedRouteUrl({ kind: 'sibling-redirect' }, requestedUrl, baseUrl, 'desktop'),
    null,
  );
});

test('image checks await only eager or visible work and reject only settled failures', () => {
  assert.equal(
    isImageRectInViewport(
      { width: 100, height: 100, top: 12, right: 112, bottom: 112, left: 12 },
      390,
      844,
    ),
    true,
  );
  assert.equal(
    isImageRectInViewport({ width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0 }, 390, 844),
    false,
  );
  assert.equal(
    isImageRectInViewport(
      { width: 100, height: 100, top: 844, right: 112, bottom: 944, left: 12 },
      390,
      844,
    ),
    false,
  );
  assert.equal(
    shouldAwaitImageState({ complete: false, loading: 'eager', inViewport: false }),
    true,
  );
  assert.equal(shouldAwaitImageState({ complete: false, loading: 'lazy', inViewport: true }), true);
  assert.equal(
    shouldAwaitImageState({ complete: false, loading: 'lazy', inViewport: false }),
    false,
  );
  assert.equal(
    shouldAwaitImageState({ complete: true, loading: 'eager', inViewport: true }),
    false,
  );

  assert.equal(isBrokenImageState({ complete: false, naturalWidth: 0 }), false);
  assert.equal(isBrokenImageState({ complete: false, naturalWidth: 1024 }), false);
  assert.equal(isBrokenImageState({ complete: true, naturalWidth: 1024 }), false);
  assert.equal(isBrokenImageState({ complete: true, naturalWidth: 0 }), true);
  assert.equal(isBrokenImageState({ complete: false, naturalWidth: 0, explicitError: true }), true);

  assert.equal(isAwaitedImageTimedOut({ complete: false, naturalWidth: 0 }), true);
  assert.equal(isAwaitedImageTimedOut({ complete: false, naturalWidth: 1024 }), false);
  assert.equal(isAwaitedImageTimedOut({ complete: true, naturalWidth: 0 }), true);
  assert.equal(isAwaitedImageTimedOut({ complete: true, naturalWidth: 1024 }), false);
});

test('Tech routes follow the authoritative site flag instead of the smoke role', () => {
  assert.equal(requireSiteFeatureFlag({ featureFlags: { tech: true } }, 'tech'), true);
  assert.equal(requireSiteFeatureFlag({ featureFlags: { tech: false } }, 'tech'), false);
  assert.throws(() => requireSiteFeatureFlag({ featureFlags: {} }, 'tech'), /must be a boolean/);
  assert.throws(() => requireSiteFeatureFlag(null, 'tech'), /must be a boolean/);

  assert.deepEqual(techRouteContract(true), {
    expectedSelector:
      'main[data-route="tech"][aria-label="Tech Encyclopedia — skills & tools knowledge base"]',
  });
  assert.deepEqual(techRouteContract(false), {
    expectedPath: 'learn/studio?page=gallery',
    expectedSelector: '.studio-gallery-body',
  });
  assert.throws(() => techRouteContract('false'), /must be a boolean/);
});

test('generic structure checks reject empty landmark shells', () => {
  assert.deepEqual(
    collectStructureIssues({ mainCount: 1, h1Count: 1, mainTextLength: 0, h1Texts: [''] }),
    ['structure: expected non-empty <main> content', 'structure: expected a non-empty <h1>'],
  );
  assert.deepEqual(
    collectStructureIssues({
      mainCount: 1,
      h1Count: 1,
      mainTextLength: 18,
      h1Texts: ['Learning Studio'],
    }),
    [],
  );
});

test('one matched route-state alternative suppresses failures for the others', () => {
  assert.deepEqual(
    collectExpectationIssues({
      expectedAnyText: ['Unavailable'],
      matchedText: 'Unavailable',
      expectedSelector: '.entitled-content',
      selectorFound: false,
    }),
    [],
  );
  assert.deepEqual(
    collectExpectationIssues({
      expectedAnyText: ['Unavailable'],
      matchedText: null,
      expectedSelector: '.entitled-content',
      selectorFound: false,
    }),
    [
      'state: expected text "Unavailable" or visible selector ".entitled-content" (0 visible of 0 matches)',
    ],
  );
});

test('forbidden selectors fail on DOM presence even when the node is hidden', () => {
  assert.deepEqual(
    collectForbiddenSelectorIssues({
      forbiddenSelector: '.paid-content',
      forbiddenSelectorFound: true,
      forbiddenSelectorMatchCount: 1,
      forbiddenSelectorVisibleCount: 0,
    }),
    ['state: forbidden selector ".paid-content" is present (1 matches, 0 visible)'],
  );
  assert.deepEqual(
    collectForbiddenSelectorIssues({
      forbiddenSelector: '.paid-content',
      forbiddenSelectorFound: false,
      forbiddenSelectorMatchCount: 0,
      forbiddenSelectorVisibleCount: 0,
    }),
    [],
  );
});

test('resource and CORS failures are actionable unless the route explicitly expects them', () => {
  const errors = [
    {
      kind: 'browser-log',
      text: 'https://api.example/api/pages/terms Failed to load resource: the server responded with a status of 429 (Too Many Requests)',
    },
  ];
  assert.deepEqual(collectActionableBrowserErrors(errors), errors);
  assert.deepEqual(collectActionableBrowserErrors(errors, { allowResourceErrors: true }), []);
  const runtimeError = [{ kind: 'exception', text: 'TypeError: broken route' }];
  assert.deepEqual(
    collectActionableBrowserErrors(runtimeError, { allowResourceErrors: true }),
    runtimeError,
  );
  assert.deepEqual(
    collectActionableBrowserErrors([
      { kind: 'browser-log', text: 'request blocked by CORS policy' },
    ]),
    [{ kind: 'browser-log', text: 'request blocked by CORS policy' }],
  );
  assert.deepEqual(
    collectActionableBrowserErrors(
      [{ kind: 'browser-log', text: 'request blocked by CORS policy' }],
      { allowResourceErrors: true },
    ),
    [{ kind: 'browser-log', text: 'request blocked by CORS policy' }],
  );
  assert.deepEqual(
    collectActionableBrowserErrors(
      [
        {
          kind: 'browser-log',
          text: "Access to fetch at 'https://api.example/api/pages/terms' was blocked by CORS policy",
        },
      ],
      { allowResourceErrors: true },
    ),
    [],
  );
  const brokenAsset = [
    {
      kind: 'browser-log',
      text: 'https://learn.example/assets/app.js Failed to load resource: the server responded with a status of 404',
    },
    {
      kind: 'browser-log',
      text: 'https://learn.example/api-client.js Failed to load resource: the server responded with a status of 404',
    },
  ];
  assert.deepEqual(
    collectActionableBrowserErrors(brokenAsset, { allowResourceErrors: true }),
    brokenAsset,
  );
  assert.deepEqual(
    collectActionableBrowserErrors(runtimeError, { kind: 'local-redirect' }),
    runtimeError,
  );
  const expectedNotFoundLog = [
    {
      kind: 'browser-log',
      text: 'https://learn.example/experiments Failed to load resource: the server responded with a status of 404',
    },
  ];
  assert.deepEqual(
    collectActionableBrowserErrors(expectedNotFoundLog, {}, [
      { method: 'GET', url: 'https://learn.example/experiments', status: 404 },
    ]),
    [],
  );
});

class FakeCdpSession {
  listeners = new Map();

  on(method, listener) {
    const listeners = this.listeners.get(method) ?? new Set();
    listeners.add(listener);
    this.listeners.set(method, listeners);
    return () => listeners.delete(listener);
  }

  emit(method, event) {
    for (const listener of this.listeners.get(method) ?? []) listener(event);
  }
}

const emitRequest = (browser, requestId, url, method = 'GET') => {
  browser.emit('Network.requestWillBeSent', {
    requestId,
    request: { url, method },
    type: 'Fetch',
  });
};

test('redirect-only audit releases pending requests but retains observed errors', async () => {
  const browser = new FakeCdpSession();
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins: new Set(['http://127.0.0.1:4321']),
    timeoutMs: 50,
    quietMs: 5,
    pollMs: 1,
  });
  audit.reset();
  emitRequest(browser, 'transition', 'http://127.0.0.1:4321/assets/old-route.js');
  emitRequest(browser, 'failed', 'http://127.0.0.1:4321/api/failure');
  browser.emit('Network.responseReceived', {
    requestId: 'failed',
    response: { url: 'http://127.0.0.1:4321/api/failure', status: 503 },
    type: 'Fetch',
  });
  browser.emit('Network.loadingFinished', { requestId: 'failed' });
  browser.emit('Runtime.consoleAPICalled', {
    type: 'error',
    args: [{ value: 'route error' }],
  });

  assert.equal(audit.releasePendingAfterRedirect(), 1);
  await audit.drain('canonical redirect');
  const snapshot = audit.snapshot();
  assert.equal(snapshot.networkErrors[0]?.status, 503);
  assert.equal(snapshot.browserErrors[0]?.text, 'route error');
  audit.close();
});

test('all-route CDP audit retains errors that arrive while a route is draining', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const browser = new FakeCdpSession();
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins: new Set(['http://127.0.0.1:4321']),
    timeoutMs: 250,
    quietMs: 20,
    pollMs: 2,
  });
  audit.reset();
  emitRequest(browser, 'late-1', 'http://127.0.0.1:4321/api/late');
  const draining = audit.drain('focused late response');
  globalThis.setTimeout(() => {
    browser.emit('Network.responseReceived', {
      requestId: 'late-1',
      response: { url: 'http://127.0.0.1:4321/api/late', status: 503 },
      type: 'Fetch',
    });
    browser.emit('Network.loadingFinished', { requestId: 'late-1' });
  }, 5);
  t.mock.timers.tick(5);
  await Promise.resolve();
  t.mock.timers.tick(20);
  await draining;
  assert.deepEqual(
    audit.snapshot().networkErrors.map((entry) => entry.text),
    ['GET http://127.0.0.1:4321/api/late answered HTTP 503'],
  );
  audit.reset();

  emitRequest(browser, 'late-2', 'http://127.0.0.1:4321/api/after-first-drain');
  browser.emit('Network.responseReceived', {
    requestId: 'late-2',
    response: { url: 'http://127.0.0.1:4321/api/after-first-drain', status: 500 },
    type: 'Fetch',
  });
  browser.emit('Network.loadingFinished', { requestId: 'late-2' });
  assert.throws(() => audit.reset(), /must drain before reset/);
  const drainingBeforeReset = audit.drain('focused pre-reset guard');
  t.mock.timers.tick(20);
  await drainingBeforeReset;
  assert.deepEqual(
    audit.snapshot().networkErrors.map((entry) => entry.text),
    ['GET http://127.0.0.1:4321/api/after-first-drain answered HTTP 500'],
  );
  audit.reset();
  audit.close();
});

test('all-route CDP audit drains requests explicitly served from browser cache', async () => {
  const browser = new FakeCdpSession();
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins: new Set(['http://127.0.0.1:4321']),
    timeoutMs: 100,
    quietMs: 5,
    pollMs: 1,
  });
  audit.reset();
  emitRequest(browser, 'cached-icon', 'http://127.0.0.1:4321/assets/apple-touch-icon.png');
  browser.emit('Network.requestServedFromCache', { requestId: 'cached-icon' });

  await audit.drain('cached icon');
  assert.deepEqual(audit.snapshot().networkErrors, []);
  audit.reset();
  audit.close();
});

test('all-route CDP audit does not wait for persistent telemetry pings', async () => {
  const browser = new FakeCdpSession();
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins: new Set(['http://127.0.0.1:4321']),
    timeoutMs: 30,
    quietMs: 5,
    pollMs: 1,
  });
  audit.reset();
  emitRequest(browser, 'analytics', 'https://www.google-analytics.com/g/collect', 'POST');
  emitRequest(
    browser,
    'sentry-envelope',
    'https://o4511892491665408.ingest.us.sentry.io/api/4511892499857408/envelope/',
    'POST',
  );
  await audit.drain('persistent analytics request');
  assert.deepEqual(audit.snapshot().networkErrors, []);
  audit.reset();

  emitRequest(
    browser,
    'sentry-other',
    'https://o4511892491665408.ingest.us.sentry.io/api/4511892499857408/other/',
    'POST',
  );
  await audit.drain('non-telemetry Sentry request');
  assert.equal(audit.snapshot().networkErrors[0]?.kind, 'network-timeout');
  audit.reset();

  emitRequest(browser, 'app', 'http://127.0.0.1:4321/api/catalog');
  await audit.drain('persistent app request');
  assert.equal(audit.snapshot().networkErrors[0]?.kind, 'network-timeout');
  audit.close();
});

test('all-route CDP audit accepts an already quiet browser at the deadline', async () => {
  const browser = new FakeCdpSession();
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins: new Set(['http://127.0.0.1:4321']),
    timeoutMs: 0,
    quietMs: 0,
  });
  audit.reset();

  await audit.drain('already quiet browser');
  assert.deepEqual(audit.snapshot().networkErrors, []);
  audit.close();
});

test('all-route CDP audit exact-matches intentional HTTP failures and cancellations', async () => {
  const browser = new FakeCdpSession();
  const auditedOrigins = new Set(['http://127.0.0.1:4321', 'http://127.0.0.1:8070']);
  const audit = createAllRoutesBrowserAudit(browser, {
    auditedOrigins,
    timeoutMs: 250,
    quietMs: 5,
    pollMs: 1,
  });
  audit.reset();
  audit.expectHttpFailure({
    origin: 'http://127.0.0.1:8070',
    method: 'GET',
    pathname: '/api/pages/smoke-missing-page',
    statuses: [404],
  });
  emitRequest(browser, 'expected', 'http://127.0.0.1:8070/api/pages/smoke-missing-page');
  browser.emit('Network.responseReceived', {
    requestId: 'expected',
    response: { url: 'http://127.0.0.1:8070/api/pages/smoke-missing-page', status: 404 },
    type: 'Fetch',
  });
  browser.emit('Network.loadingFinished', { requestId: 'expected' });
  emitRequest(browser, 'wrong-status', 'http://127.0.0.1:8070/api/pages/smoke-missing-page');
  browser.emit('Network.responseReceived', {
    requestId: 'wrong-status',
    response: { url: 'http://127.0.0.1:8070/api/pages/smoke-missing-page', status: 500 },
    type: 'Fetch',
  });
  browser.emit('Network.loadingFinished', { requestId: 'wrong-status' });
  emitRequest(browser, 'canceled', 'http://127.0.0.1:4321/api/catalog');
  browser.emit('Network.loadingFailed', {
    requestId: 'canceled',
    canceled: true,
    errorText: 'net::ERR_ABORTED',
    type: 'Fetch',
  });
  await audit.drain('focused exact outcomes');
  const snapshot = audit.snapshot();
  assert.equal(snapshot.expectedHttpOutcomes.length, 1);
  assert.equal(snapshot.networkCancellations.length, 1);
  assert.deepEqual(
    snapshot.networkErrors.map((entry) => entry.text),
    ['GET http://127.0.0.1:8070/api/pages/smoke-missing-page answered HTTP 500'],
  );
  assert.equal(
    isExpectedRouteCancellation(
      'https://external.example/api/catalog',
      true,
      'net::ERR_ABORTED',
      auditedOrigins,
    ),
    false,
  );
  assert.equal(
    isExpectedRouteCancellation(
      'https://www.google-analytics.com/g/collect',
      true,
      'net::ERR_ABORTED',
      auditedOrigins,
    ),
    true,
  );
  assert.equal(
    isExpectedRouteCancellation(
      'https://pagead2.googlesyndication.com/ccm/collect',
      true,
      'net::ERR_ABORTED',
      auditedOrigins,
    ),
    true,
  );
  assert.equal(
    isExpectedRouteCancellation(
      'http://127.0.0.1:4321/api/catalog',
      false,
      'net::ERR_ABORTED',
      auditedOrigins,
    ),
    false,
  );
  assert.equal(
    isExpectedRouteCancellation(
      'http://127.0.0.1:4321/api/catalog',
      true,
      'net::ERR_FAILED',
      auditedOrigins,
    ),
    false,
  );
  audit.reset();
  audit.expectHttpFailure({
    origin: 'http://127.0.0.1:4321',
    method: 'GET',
    pathname: '/optional-cached-404',
    statuses: [404],
    required: false,
  });
  await audit.drain('optional cached outcome');
  assert.deepEqual(audit.snapshot().networkErrors, []);
  audit.reset();
  audit.close();
});

test('all-route runner drains CDP evidence before every reset and browser close', () => {
  const source = readFileSync(
    new globalThis.URL('./learn-all-routes-smoke.mjs', import.meta.url),
    'utf8',
  );
  assert.match(source, /createAllRoutesBrowserAudit\(browser/);
  assert.match(source, /browserAudit\.drain\(`\$\{viewport\.name\}\/\$\{route\.id\} settled`\)/);
  assert.match(
    source,
    /browserAudit\.drain\(`\$\{viewport\.name\}\/\$\{route\.id\} before reset`\)/,
  );
  assert.match(source, /browserAudit\.drain\('browser close'\)/);
  assert.match(source, /networkErrors\.map\(\(entry\) => `\$\{entry\.kind\}: \$\{entry\.text\}`\)/);
});
