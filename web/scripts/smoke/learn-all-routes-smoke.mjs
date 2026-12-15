#!/usr/bin/env node
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import { createAllRoutesBrowserAudit } from '../lib/all-routes-browser-audit.mjs';
import {
  acquisitionSeoDetailRoutes,
  assertSemanticRouteContracts,
  uncoveredPageRoutes,
  assertSmokeIdentity,
  collectActionableBrowserErrors,
  collectExpectationIssues,
  collectForbiddenSelectorIssues,
  collectLocationIssues,
  collectStructureIssues,
  elementVisibilityState,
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
  parseSmokeTimeout,
  profileContentExpectation,
  requireSiteFeatureFlag,
  resolveSmokeSession,
  scratchContentExpectation,
  shouldAwaitImageState,
  studioContentExpectation,
  studioProblemRunExpectation,
  techRouteContract,
  visibleBodyText,
} from '../lib/all-routes-smoke-contract.mjs';

const SMOKE_NAME = 'check:all-routes';

const rawBaseUrl = globalThis.process.env.LINEAR_LEARN_URL?.trim() || 'http://localhost:4321/';
const baseUrl = new globalThis.URL(rawBaseUrl);
assertDirectDevelopmentQaOrigin(baseUrl, 'LINEAR_LEARN_URL');
baseUrl.hash = '';
baseUrl.search = '';
baseUrl.pathname = `${baseUrl.pathname.replace(/\/+$/, '')}/`;
const isLocalBase = baseUrl.hostname === 'localhost' || baseUrl.hostname === '127.0.0.1';
const runnerDisabled = globalThis.process.env.LINEAR_LEARN_SMOKE_RUNNER_DISABLED === '1';
const configuredApiUrl = globalThis.process.env.LINEAR_LEARN_API_URL?.trim();
const apiUrl = configuredApiUrl
  ? new globalThis.URL(configuredApiUrl)
  : isLocalBase
    ? new globalThis.URL(`${baseUrl.protocol}//${baseUrl.hostname}:8070/`)
    : baseUrl;
assertDirectDevelopmentQaOrigin(apiUrl, 'LINEAR_LEARN_API_URL');
if (runnerDisabled && (!isLocalBase || !['localhost', '127.0.0.1'].includes(apiUrl.hostname))) {
  throw new Error('LINEAR_LEARN_SMOKE_RUNNER_DISABLED is only for a loopback stack');
}
const auditedOrigins = new Set([baseUrl.origin, apiUrl.origin]);
const configuredCatalogUrl = globalThis.process.env.LINEAR_LEARN_LOCAL_CATALOG_URL?.trim();
if (configuredCatalogUrl) auditedOrigins.add(new globalThis.URL(configuredCatalogUrl).origin);

const {
  role: smokeRole,
  sessionCookie,
  authenticated,
  canOpenPaidRoutes,
} = resolveSmokeSession(
  globalThis.process.env.LINEAR_LEARN_SMOKE_ROLE,
  globalThis.process.env.LINEAR_LEARN_SMOKE_SESSION_COOKIE,
);

const configuredOutput = globalThis.process.env.LEARN_ALL_ROUTES_SCREENSHOT_DIR?.trim();
const outputDir = configuredOutput
  ? resolve(configuredOutput)
  : await mkdtemp(join(tmpdir(), 'linear-learn-all-routes-'));
const timeoutMs = parseSmokeTimeout(globalThis.process.env.LINEAR_LEARN_SMOKE_TIMEOUT_MS);
const configuredRouteIds = globalThis.process.env.LINEAR_LEARN_SMOKE_ROUTES?.trim();
const checksStudioRun =
  !configuredRouteIds ||
  configuredRouteIds.split(',').some((id) => id.trim() === 'studio-problem-run');
const imageTimeoutMs = Math.min(timeoutMs, 15_000);
const seoRouteShells = JSON.parse(
  await readFile(new globalThis.URL('../../public/seo-route-shells.json', import.meta.url), 'utf8'),
);
const acquisitionRoutes = acquisitionSeoDetailRoutes(seoRouteShells, smokeRole);
const expectedNotFound = (path) => ({
  expectedAnyText: ['This page does not exist'],
  allowStateFailure: true,
  expectedHttpFailures: [
    {
      origin: baseUrl.origin,
      method: 'GET',
      pathname: `/${path}`,
      statuses: [404],
      required: false,
    },
  ],
});
const legalRoute = (id, path, title) => ({
  id,
  path,
  expectedAnyText: [title],
});

const semanticRoute = (id, path, route, label) => ({
  id,
  path,
  expectedSelector: `main[data-route=${JSON.stringify(route)}][aria-label=${JSON.stringify(label)}]`,
});

const selectorRoute = (id, path, expectedSelector) => ({ id, path, expectedSelector });

/** A feature-gated surface can resolve either to its body or its explicit gate. */
const featureGatedRoute = (id, path, selector, featureEnabled = true) => ({
  id,
  path,
  expectedSelector: selector,
  ...(!canOpenPaidRoutes || !featureEnabled
    ? {
        expectedAnyText: ['is unavailable', 'Pro feature', 'Unlock with Pro', 'Sign in'],
        allowStateFailure: true,
      }
    : {}),
});

const studioContentRoute = (id, path, selector) => ({
  id,
  path,
  ...studioContentExpectation(smokeRole, selector),
});

const scratchContentRoute = (id, path, selector) => ({
  id,
  path,
  ...scratchContentExpectation(smokeRole, selector),
});

// Both smokes drive a REAL running app (dev server or a deployed origin) — the
// route list asserts server-rendered states like "Booking not found", so a bare
// static dist cannot satisfy it. Without this probe an unreachable base URL died
// with "Timed out waiting for Chrome event Page.loadEventFired", which reads as
// a browser bug rather than "nothing is listening".
async function requireReachableApp(url) {
  const target = new globalThis.URL(url);
  try {
    const controller = new globalThis.AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const response = await globalThis.fetch(target, { signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (response.ok || response.status === 304) return;
    globalThis.console.error(`${SMOKE_NAME}: ${target.href} answered HTTP ${response.status}.`);
  } catch (error) {
    globalThis.console.error(`${SMOKE_NAME}: cannot reach ${target.href} (${error.message}).`);
  }
  globalThis.console.error('');
  globalThis.console.error('This smoke needs the app AND its API running. Start one, then re-run:');
  globalThis.console.error(
    '  npm run dev                     # then LINEAR_LEARN_URL=http://localhost:4321/',
  );
  globalThis.console.error('  LINEAR_LEARN_URL=https://linearbits.com/ npm run ' + SMOKE_NAME);
  globalThis.process.exit(1);
}

async function assertSmokeSession(browser) {
  await browser.navigate(baseUrl.href, timeoutMs);
  const identity = await browser.evaluate(`fetch(${JSON.stringify(
    new globalThis.URL('api/auth/me', apiUrl).href,
  )}, {
    credentials: 'include',
    cache: 'no-store',
  }).then(async (response) => ({
    status: response.status,
    body: response.status === 204 ? null : await response.json().catch(() => null),
  }))`);
  assertSmokeIdentity(smokeRole, identity);
}

async function fetchSiteConfig() {
  const target = new globalThis.URL('api/config/site', apiUrl);
  const controller = new globalThis.AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await globalThis.fetch(target, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${target.href} answered HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${SMOKE_NAME}: could not read the authoritative site feature flags (${message})`,
      { cause: error },
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

await requireReachableApp(baseUrl);
const siteConfig = await fetchSiteConfig();
const techEnabled = requireSiteFeatureFlag(siteConfig, 'tech');
const mindMapsEnabled = requireSiteFeatureFlag(siteConfig, 'mind_maps');
const jobsEnabled = requireSiteFeatureFlag(siteConfig, 'jobs');
const jobsOpen = jobsEnabled && requireSiteFeatureFlag(siteConfig, 'jobs_customers');
const feedbackEnabled = requireSiteFeatureFlag(siteConfig, 'feedback');
const jobsClosedTitle = jobsEnabled ? 'This page does not exist' : 'Jobs is unavailable';
let freeQuota;
if (smokeRole === 'free' && checksStudioRun) {
  const response = await globalThis.fetch(new globalThis.URL('api/learning/run-quota', apiUrl), {
    headers: { Cookie: `linear_pad_session=${sessionCookie}` },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Free run allowance answered HTTP ${response.status}`);
  freeQuota = await response.json();
}

const allRoutes = [
  semanticRoute('root', '', 'home', 'Home'),
  {
    ...semanticRoute('home', 'home', 'home', 'Home'),
    alternatePath: '/',
  },
  semanticRoute('about', 'about', 'about', 'About LinearBits'),
  semanticRoute('help', 'help', 'help', 'Help'),
  feedbackEnabled
    ? {
        id: 'help-refund',
        path: 'help/refund',
        expectedSelector: '[role="dialog"] [role="radio"][data-kind="refund"][aria-checked="true"]',
        expectedAnyText: ['Help'],
        expectedStateMode: 'all',
      }
    : semanticRoute('help-refund', 'help/refund', 'help', 'Help'),
  { id: 'extension-root', path: 'ext', expectedAnyText: ['Extensions Hub'] },
  semanticRoute(
    'why-you-forget',
    'why-you-forget',
    'why-you-forget',
    'Why you forget solved problems',
  ),
  semanticRoute(
    'spaced-repetition',
    'spaced-repetition',
    'spaced-repetition',
    'Spaced repetition for coding interviews',
  ),
  semanticRoute(
    'anki-vs-memory-room',
    'anki-vs-memory-room',
    'anki-vs-memory-room',
    'Anki vs a memory room for DSA',
  ),
  selectorRoute('blindspot-test', 'blindspot-test', '.blindspot-title'),
  selectorRoute('company-prep', 'company-prep', '.company-portal-title'),
  selectorRoute('big-o-atlas', 'big-o-atlas', '.atlas-title'),
  selectorRoute('dojo-duel', 'dojo/duel', '.duel-arena'),
  selectorRoute('embed-room', 'embed/room', '[data-testid="embed-room-container"]'),
  selectorRoute('streak-badge', 'streak-badge', '.lb-badge-tool-title'),
  selectorRoute('why-you-blank', 'why-you-blank', '.lb-blank-title'),
  selectorRoute('code-to-pattern', 'code-to-pattern', '.lb-c2p-title'),
  selectorRoute('vs-coding-drills', 'vs-coding-drills', '.lb-compare-title'),
  selectorRoute('discord-bot', 'integrations/discord', '[data-testid="discord-integration-page"]'),
  selectorRoute('showcase', 'showcase', '[data-testid="memory-house-showcase-page"]'),
  {
    ...semanticRoute('pricing', 'pricing', 'pricing', 'Pricing — plans & billing'),
    expectedAnyText: ['Simple pricing. Start free.', "You're on"],
    expectedStateMode: 'all',
  },
  semanticRoute('learn', 'learn', 'learn', 'My Learning'),
  {
    ...semanticRoute('resume', 'resume', 'jobs', 'Jobs'),
    expectedPath: 'jobs/resumes',
  },
  {
    id: 'pattern-verse',
    path: 'learn/pattern-verse',
    expectedSelector: '[data-testid="pattern-verse-page"]',
  },
  {
    id: 'certifications',
    path: 'learn/certifications',
    expectedAnyText: ['Claim a shareable DSA award.'],
  },
  {
    id: 'memory-language',
    path: 'learn/memory-language',
    expectedSelector: '[data-testid="memory-language-page"]',
  },
  {
    id: 'articles',
    path: 'learn/articles',
    ...expectedNotFound('learn/articles'),
  },
  {
    id: 'legacy-youtube-studio',
    path: 'learn/youtube-studio',
    ...expectedNotFound('learn/youtube-studio'),
  },
  semanticRoute('rooms-studio', 'learn/rooms-studio', 'rooms-studio', '3D Rooms Studio'),
  {
    id: 'animation-hub',
    path: 'learn/animation-hub',
    ...expectedNotFound('learn/animation-hub'),
  },
  {
    id: 'memory-alphabet',
    path: 'learn/memory-alphabet',
    expectedSelector:
      '[data-testid="memory-alphabet-page"] [role="tabpanel"] [role="radio"][aria-checked="true"]',
    expectedAnyText: ['Memory alphabet is unavailable'],
    allowStateFailure: true,
  },
  {
    id: 'public-problems',
    path: 'learn/problems',
    expectedSelector: '.public-problems-hub',
  },
  ...acquisitionRoutes,
  ...freePracticeMemoryRoomRoutes(smokeRole),
  {
    ...featureGatedRoute('memory-rooms', 'learn/memory-rooms', '[data-testid="memory-rooms-page"]'),
    // A bare visit opens the foyer; choosing a door adds its hash.
    expectedPath: 'learn/memory-rooms',
  },
  // Deep link lives in the hash, so the page shell must still be the one that
  // answers `/learn/memory-rooms` — a path segment here would be a 404.
  {
    id: 'memory-rooms-problem',
    path: 'learn/memory-rooms#p/two-sum',
    expectedStateMode: 'all',
    ...{
      public: {
        expectedSelector: '[role="dialog"] input[type="password"]',
        expectedAnyText: ['Create your free account'],
      },
      free: {
        expectedPath: 'learn/memory-rooms',
        expectedHashPrefix: '#p/',
        expectedSelector: '[role="dialog"] h2',
        expectedAnyText: ['Two Sum II'],
      },
      pro: {
        expectedPath: 'learn/memory-rooms#p/two-sum-sorted',
        expectedSelector: '[data-testid="memory-rooms-page"] [data-view="room"] .mroom-page__study',
      },
    }[smokeRole],
  },
  {
    id: 'scenes',
    path: 'learn/scenes',
    expectedSelector: '.scene-book [role="region"]',
    expectedHashPrefix: '#p/',
  },
  semanticRoute('course-map', 'learn/map', 'course', 'Course map'),
  semanticRoute('course-map-arrays', 'learn/map/arrays', 'course', 'Course map'),
  semanticRoute('plans', 'learn/plans', 'plans', 'Practice'),
  {
    id: 'studio-gallery',
    path: 'learn/studio?page=gallery',
    expectedSelector: '.studio-gallery-body',
  },
  studioContentRoute('studio-lesson', 'learn/studio?item=backtracking-pruning', '.lesson-layout'),
  studioContentRoute(
    'studio-problem',
    'learn/studio?item=n-queens',
    '[data-testid="problem-studio-book"]',
  ),
  {
    id: 'studio-problem-run',
    path: 'learn/studio?item=prep-arrays-two-sum&tab=run',
    ...(!checksStudioRun
      ? { expectedSelector: '[aria-label="Run controls"]' }
      : studioProblemRunExpectation(smokeRole, { runnerDisabled, freeQuota })),
  },
  studioContentRoute(
    'studio-quiz',
    'learn/studio?item=backtracking-checkpoint',
    '.checkpoint-surface',
  ),
  semanticRoute(
    'studio-interview-canvas',
    'learn/studio?mode=visualize&focus=canvas&variant=interview',
    'workspace',
    'Studio',
  ),
  semanticRoute('mobile-mode', 'learn/mobile', 'mobile', 'Mobile swipe practice'),
  scratchContentRoute(
    'scratch',
    'learn/scratch',
    '[data-testid="my-scratch-page"] [data-testid="scratch-workspace"]',
  ),
  { id: 'analytics', path: 'learn/analytics', expectedSelector: '[data-testid="analytics-page"]' },
  semanticRoute('dojo', 'learn/dojo', 'dojo', 'Game Dojos — algorithm arcade'),
  { id: 'tech', path: 'learn/tech', ...techRouteContract(techEnabled) },
  { id: 'tech-typescript', path: 'learn/tech/typescript', ...techRouteContract(techEnabled) },
  {
    id: 'admin',
    path: 'admin',
    allowStateFailure: true,
    ...(smokeRole === 'public'
      ? {
          expectedAnyText: [
            'LinearBits Admin',
            'Access denied',
            'Backend unavailable',
            'Admin API unreachable',
          ],
        }
      : expectedNotFound('admin')),
    allowResourceErrors: true,
  },
  {
    id: 'profile',
    path: 'profile',
    ...profileContentExpectation(smokeRole),
  },
  semanticRoute('store', 'store', 'store', 'Pricing'),
  {
    id: 'subscribed',
    path: 'subscribed',
    expectedAnyText: ['After checkout', 'Pro is on', 'Looking for your plan?'],
  },
  {
    id: 'calendly',
    path: 'calendly',
    expectedPath: 'jobs/pipeline/scheduler',
    expectedSelector: '#scheduling-panel-events:not([hidden])',
    expectedAnyText: authenticated
      ? ['New event type']
      : ['Publish booking links and auto-provision interview rooms'],
    expectedStateMode: 'all',
  },
  semanticRoute('interviews', 'interviews', 'interviews', 'Collaboration'),
  {
    id: 'interview',
    path: 'interview',
    expectedAnyText: [
      'Make this space yours',
      'Interview Studio',
      'Ready room',
      'Interview host',
      'Set up the room',
      'Sign in free to create a board.',
      'Make room for your ideas',
      'is unavailable',
    ],
    expectedPath: 'interview?mode=visualize&focus=canvas&variant=interview',
    allowExtraSearchParams: true,
    allowStateFailure: true,
  },
  {
    id: 'verify',
    path: 'verify',
    expectedAnyText: ['Verify a LinearBits credential'],
  },
  {
    id: 'activate-missing-token',
    path: 'activate',
    expectedAnyText: ['Check your inbox', 'Already activated'],
  },
  {
    id: 'redeem-missing-token',
    path: 'redeem',
    expectedAnyText: ['This invitation isn’t available'],
  },
  {
    // /start retired on 2026-11-11: it opens the free Two Sum room with the
    // welcome dock (src/surfaces/account/onboarding/freeRoom.ts).
    id: 'onboarding',
    path: 'start',
    expectedPath: 'learn/studio?item=prep-arrays-two-sum',
    expectedSelector: '.wdock[role="dialog"]',
  },
  {
    id: 'experiments',
    path: 'experiments',
    ...expectedNotFound('experiments'),
  },
  {
    id: 'experiment-tokenizers',
    path: 'experiments/tokenizers',
    ...expectedNotFound('experiments/tokenizers'),
  },
  {
    id: 'experiment-algorithms',
    path: 'experiments/algorithms',
    ...expectedNotFound('experiments/algorithms'),
  },
  {
    id: 'experiment-design',
    path: 'experiments/design',
    ...expectedNotFound('experiments/design'),
  },
  {
    id: 'experiment-topology',
    path: 'experiments/topology',
    ...expectedNotFound('experiments/topology'),
  },
  featureGatedRoute(
    'mind-maps',
    'learn/mind-maps',
    '[data-testid="mind-maps-page"]',
    mindMapsEnabled,
  ),
  featureGatedRoute(
    'mind-maps-graphs',
    'learn/mind-maps/graphs',
    '[data-testid="mind-maps-page"]',
    mindMapsEnabled,
  ),
  {
    id: 'legacy-mind-map-atlas',
    path: 'experiments/mind-map-atlas',
    kind: 'local-redirect',
    expectedPath: 'learn/mind-maps',
  },
  {
    id: 'legacy-mind-map-atlas-topic',
    path: 'experiments/mind-map-atlas/graphs',
    kind: 'local-redirect',
    expectedPath: 'learn/mind-maps/graphs',
  },
  {
    ...semanticRoute('jobs-home', 'jobs', 'jobs', 'Jobs'),
  },
  // The `erp` flag ships off, so the page is either the ERP app or its gate.
  featureGatedRoute('erp-home', 'erp', 'main[data-route="erp"][aria-label="Linear ERP"]', false),
  ...[
    'search',
    'companies',
    'pipeline',
    'pipeline/inbox',
    'pipeline/interviews',
    'pipeline/interviews/mock',
    'pipeline/scheduler',
    'resumes',
    'apply/ai',
    'apply/profile',
    'apply/cover-letters',
    'apply/templates',
    'apply/kits',
    'market',
    'market/salaries',
    'settings',
    'get-started',
    'connect',
    'employer',
    'employer/jobs',
    'employer/candidates',
    'employer/inbox',
    'employer/settings',
    'work-search',
  ].map((path) => ({
    ...semanticRoute(`jobs-${path.replaceAll('/', '-')}`, `jobs/${path}`, 'jobs', 'Jobs'),
    allowExtraSearchParams: path === 'apply/templates',
  })),
  {
    ...semanticRoute('jobs-pipeline-network', 'jobs/pipeline/network', 'jobs', 'Jobs'),
    expectedAnyText: [
      jobsOpen
        ? authenticated
          ? 'Contacts at the companies you are applying to'
          : 'Turn every warm connection into an interview'
        : jobsClosedTitle,
    ],
    expectedStateMode: 'all',
  },
  legalRoute(
    'jobs-extension-privacy',
    'jobs/legal/browser-extension-privacy',
    jobsEnabled ? 'Browser extension privacy policy' : 'Jobs is unavailable',
  ),
  legalRoute(
    'jobs-extension-support',
    'jobs/support/browser-extension',
    jobsEnabled ? 'Browser extension support' : 'Jobs is unavailable',
  ),
  {
    id: 'jobs-shared-resume-missing',
    path: 'jobs/r/smokeinvalid01',
    expectedAnyText: [jobsEnabled ? 'This link is not active' : 'Jobs is unavailable'],
    allowStateFailure: true,
    ...(jobsEnabled
      ? {
          expectedHttpFailures: [
            { method: 'GET', pathname: '/api/public/resumes/smokeinvalid01', statuses: [404] },
          ],
        }
      : {}),
  },
  {
    id: 'jobs-not-found',
    path: 'jobs/smoke-missing-route',
    expectedAnyText: [jobsOpen ? 'This Jobs page doesn’t exist' : jobsClosedTitle],
    allowStateFailure: true,
  },
  {
    id: 'hub-not-found',
    path: 'hub',
    ...expectedNotFound('hub'),
  },
  {
    id: 'resumes-not-found',
    path: 'resumes',
    ...expectedNotFound('resumes'),
  },
  {
    id: 'book-missing-token',
    path: 'book',
    expectedAnyText: ['Invalid link'],
    allowStateFailure: true,
  },
  {
    id: 'book-invalid-token',
    path: 'book/smoke-invalid-token',
    expectedAnyText: [
      'This link is unavailable',
      ...(isLocalBase ? ['Couldn’t load this booking page'] : []),
    ],
    allowStateFailure: true,
    allowResourceErrors: true,
    expectedHttpFailures: [
      {
        method: 'GET',
        pathname: '/api/calendly/book/smoke-invalid-token',
        statuses: [404, 410],
      },
      {
        method: 'GET',
        pathname: '/api/calendly/book/smoke-invalid-token/slots',
        statuses: [404, 410],
      },
    ],
  },
  {
    id: 'manage-missing-token',
    path: 'manage',
    expectedAnyText: ['Invalid link'],
    allowStateFailure: true,
  },
  {
    id: 'manage-invalid-token',
    path: 'manage/smoke-invalid-token',
    expectedAnyText: ['Booking not found', ...(isLocalBase ? ['Couldn’t load this booking'] : [])],
    allowStateFailure: true,
    allowResourceErrors: true,
    expectedHttpFailures: [
      {
        method: 'GET',
        pathname: '/api/calendly/manage/smoke-invalid-token',
        statuses: [404, 410],
      },
    ],
  },
  {
    id: 'reset-password-missing-token',
    path: 'reset-password',
    expectedSelector: 'input[type="email"]',
  },
  legalRoute('legal-terms', 'terms', 'Terms of service'),
  legalRoute('legal-privacy', 'privacy', 'Privacy policy'),
  legalRoute('legal-terms-alias', 'pages/terms', 'Terms of service'),
  legalRoute('legal-privacy-alias', 'pages/privacy', 'Privacy policy'),
  legalRoute('legal-refunds', 'pages/refunds', 'Refund and cancellation policy'),
  legalRoute('legal-cookies', 'pages/cookies', 'Cookie policy'),
  legalRoute('legal-subprocessors', 'pages/subprocessors', 'Sub-processors'),
  {
    id: 'cms-missing-page',
    path: 'pages/smoke-missing-page',
    expectedAnyText: ['Page not found', 'Page unavailable'],
    allowStateFailure: true,
    allowResourceErrors: true,
    expectedHttpFailures: [
      {
        method: 'GET',
        pathname: '/api/pages/smoke-missing-page',
        statuses: [404],
      },
    ],
  },
  {
    id: 'not-found',
    path: 'smoke-missing-route',
    ...expectedNotFound('smoke-missing-route'),
  },
  {
    id: 'legacy-plans',
    path: 'plans',
    kind: 'local-redirect',
    expectedPath: 'learn/plans',
  },
  {
    id: 'legacy-workspace',
    path: 'workspace',
    kind: 'local-redirect',
    expectedPath: 'learn/studio?page=gallery',
  },
  {
    id: 'legacy-mobile',
    path: 'mobile',
    kind: 'local-redirect',
    expectedPath: 'learn/mobile',
  },
  {
    id: 'legacy-dojo',
    path: 'dojo',
    kind: 'local-redirect',
    expectedPath: 'learn/dojo',
  },
  {
    // The standalone Vim Dojo's old path. Its hash body is remapped too
    // (`#level/{id}` → `#g/vim/{id}`), so keep a concrete deep link in the
    // matrix and verify the complete destination URL.
    id: 'legacy-vim',
    path: 'vim#level/smoke',
    kind: 'local-redirect',
    expectedPath: 'learn/dojo#g/vim/smoke',
    // Vim is desktop-only. Mobile keeps the learner in the supported Dojo hub
    // and removes the unusable game target.
    expectedPathByViewport: { mobile: 'learn/dojo' },
  },
  {
    // A durable external deep link: `/login` opens the auth modal on the
    // landing page. productionServer answers it with a 302 and the app does the
    // same rewrite client-side, so both paths land on the same URL.
    id: 'login',
    path: 'login',
    kind: 'local-redirect',
    expectedPath: authenticated ? '/' : '?auth=login',
    ...(authenticated ? {} : { expectedSelector: '.auth-popover-panel[role="dialog"]' }),
  },
];

// Pages with no bespoke entry above are still visited, by their main region.
allRoutes.push(
  ...uncoveredPageRoutes(
    await readFile(
      new globalThis.URL('../../src/lib/navigation/routeManifest.generated.ts', import.meta.url),
      'utf8',
    ),
    allRoutes,
  ),
);

assertSemanticRouteContracts(allRoutes);

const routes = configuredRouteIds
  ? configuredRouteIds.split(',').map((rawId) => {
      const id = rawId.trim();
      const route = allRoutes.find((candidate) => candidate.id === id);
      if (!route) {
        throw new Error(
          `Unknown LINEAR_LEARN_SMOKE_ROUTES id "${id}". Expected one of: ${allRoutes
            .map((candidate) => candidate.id)
            .join(', ')}`,
        );
      }
      return route;
    })
  : allRoutes;

const viewports = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];
const parsedBrowserBatchSize = Number(globalThis.process.env.LINEAR_LEARN_SMOKE_BROWSER_BATCH_SIZE);
const browserBatchSize =
  Number.isInteger(parsedBrowserBatchSize) && parsedBrowserBatchSize > 0
    ? parsedBrowserBatchSize
    : 8;
const routeBatches = Array.from(
  { length: Math.ceil(routes.length / browserBatchSize) },
  (_, index) => routes.slice(index * browserBatchSize, (index + 1) * browserBatchSize),
);
const parsedBrowserConcurrency = Number(globalThis.process.env.LINEAR_LEARN_SMOKE_CONCURRENCY);
const browserConcurrency =
  Number.isInteger(parsedBrowserConcurrency) &&
  parsedBrowserConcurrency > 0 &&
  parsedBrowserConcurrency <= 8
    ? parsedBrowserConcurrency
    : 1;

const delay = (ms) => new Promise((resolveDelay) => globalThis.setTimeout(resolveDelay, ms));

function subscribeCdp(browser, method, listener) {
  if (!(browser?.listeners instanceof Map)) return () => {};
  const listeners = browser.listeners.get(method) ?? new Set();
  listeners.add(listener);
  browser.listeners.set(method, listeners);
  return () => listeners.delete(listener);
}

function createNavigationRecorder(browser) {
  const urls = [];
  const record = (value) => {
    if (typeof value === 'string' && value) urls.push(value);
  };
  const unsubscribe = [
    subscribeCdp(browser, 'Page.frameRequestedNavigation', (event) => record(event.url)),
    subscribeCdp(browser, 'Network.requestWillBeSent', (event) => {
      if (event.type === 'Document') record(event.request?.url);
    }),
  ];

  return {
    reset() {
      urls.length = 0;
    },
    snapshot() {
      return [...new Set(urls)];
    },
    close() {
      for (const remove of unsubscribe) remove();
    },
  };
}

function findSiblingRedirect(route, requestedUrl, navigationUrls) {
  for (const rawUrl of [...navigationUrls].reverse()) {
    try {
      const candidate = new globalThis.URL(rawUrl);
      const from = candidate.searchParams.get('from');
      if (
        candidate.origin !== baseUrl.origin &&
        candidate.pathname === route.expectedRedirectPath &&
        from === requestedUrl
      ) {
        return candidate.href;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function waitForSiblingRedirect(route, requestedUrl, navigationRecorder) {
  const deadline = Date.now() + Math.min(timeoutMs, 5_000);
  while (Date.now() < deadline) {
    const observed = findSiblingRedirect(route, requestedUrl, navigationRecorder.snapshot());
    if (observed) return observed;
    await delay(50);
  }
  return null;
}

async function waitForStablePage(browser, route, expectedUrl) {
  const deadline = Date.now() + timeoutMs;
  let previousSignature = '';
  let stableSamples = 0;
  let state;
  const expectedAnyText = route.expectedAnyText ?? [];
  const expectedSelector = route.expectedSelector ?? '';
  const expectedStateMode = route.expectedStateMode ?? 'any';
  const allowStateFailure = route.allowStateFailure === true;
  const requireStructure = route.kind !== 'sibling-redirect';

  while (Date.now() < deadline) {
    state = await browser.evaluate(String.raw`(() => {
      const elementVisibilityState = ${elementVisibilityState.toString()};
      const findExpectedVisibleText = ${findExpectedVisibleText.toString()};
      const isVisibleSelectorState = ${isVisibleSelectorState.toString()};
      const isVisibleTextRect = ${isVisibleTextRect.toString()};
      const matchesExpectedState = ${matchesExpectedState.toString()};
      const visibleBodyText = ${visibleBodyText.toString()};
      const expectedAnyText = ${JSON.stringify(expectedAnyText)};
      const expectedSelector = ${JSON.stringify(expectedSelector)};
      const expectedStateMode = ${JSON.stringify(expectedStateMode)};
      const allowStateFailure = ${JSON.stringify(allowStateFailure)};
      const requireStructure = ${JSON.stringify(requireStructure)};
      const root = document.getElementById('root');
      const textLength = root?.innerText?.trim().length ?? 0;
      const visibilityCache = new WeakMap();
      const visible = (element) => {
        const cached = visibilityCache.get(element);
        if (cached !== undefined) return cached;
        const next = isVisibleSelectorState(elementVisibilityState(element));
        visibilityCache.set(element, next);
        return next;
      };
      const selectorMatches = expectedSelector
        ? [...document.querySelectorAll(expectedSelector)]
        : [];
      const selectorVisibleCount = selectorMatches.filter(visible).length;
      const expectedVisibleText = visibleBodyText(visible, isVisibleTextRect);
      const normalizedRootText = root?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
      const statusElements = [...document.querySelectorAll('[role="status"]')].filter(visible);
      const pendingTexts = statusElements.flatMap((element) => {
        const text = element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        const loading = /^Loading(?:…|\.\.\.|\s)/i.test(text);
        const catalogConnecting = text.includes('Connecting…') && text.includes('Retry');
        const busy = element.getAttribute('aria-busy') === 'true';
        return loading || catalogConnecting || busy ? [text] : [];
      });
      const preparingLearn = document.querySelector(
        '[aria-label="Preparing your learning workspace"]',
      );
      if (preparingLearn && visible(preparingLearn)) {
        pendingTexts.push('Preparing your learning workspace');
      }
      const hasExpectedState = expectedAnyText.length > 0 || Boolean(expectedSelector);
      const expectation = {
        expectedAnyText,
        matchedText: findExpectedVisibleText(expectedAnyText, expectedVisibleText),
        expectedSelector,
        expectedStateMode,
        selectorFound: expectedSelector ? selectorVisibleCount > 0 : true,
      };
      const expectedStateReady =
        !hasExpectedState || matchesExpectedState(expectation);
      const pendingStateBlocks =
        pendingTexts.length > 0 && !(allowStateFailure && expectedStateReady);
      const documentReady = document.readyState === 'complete';
      const rootReady = Boolean(root?.firstElementChild);
      const textReady = textLength > 0;
      const structureReady =
        !requireStructure ||
        (document.querySelectorAll('main').length === 1 &&
          document.querySelectorAll('h1').length > 0 &&
          [...document.querySelectorAll('main')].some(
            (main) => (main.textContent?.trim().length ?? 0) > 0,
          ));
      return {
        href: location.href,
        ready:
          documentReady &&
          rootReady &&
          textReady &&
          structureReady &&
          !pendingStateBlocks &&
          expectedStateReady,
        documentReady,
        documentReadyState: document.readyState,
        rootReady,
        textReady,
        expectedStateReady,
        expectation,
        expectedTextDiagnostics: expectedAnyText.map((text) => {
          const normalizedText = String(text ?? '').replace(/\s+/g, ' ').trim();
          return {
            expected: normalizedText,
            rootIncludes: normalizedRootText.includes(normalizedText),
            visibleIncludes: Boolean(findExpectedVisibleText([normalizedText], expectedVisibleText)),
          };
        }),
        pendingTexts,
        signature: [
          location.href,
          document.title,
          root?.childElementCount ?? 0,
          textLength,
          document.images.length,
          document.querySelectorAll('main').length,
          document.querySelectorAll('h1').length,
          selectorMatches.length,
          selectorVisibleCount,
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ].join('|'),
      };
    })()`);

    if (state?.href?.startsWith('chrome-error://')) {
      throw new Error(`navigation reached Chrome error page: ${state.href}`);
    }
    if (
      state?.ready &&
      collectLocationIssues(
        state.href,
        expectedUrl,
        route.expectedHashPrefix,
        route.allowExtraSearchParams,
        route.alternatePath,
      ).length === 0 &&
      state.signature === previousSignature
    )
      stableSamples += 1;
    else stableSamples = 0;
    previousSignature = state?.signature ?? '';
    if (stableSamples >= (route.liveSurface ? 1 : 5)) return;
    await delay(200);
  }

  throw new Error(`page did not settle within ${timeoutMs}ms: ${JSON.stringify(state)}`);
}

async function settleImages(browser) {
  await browser.evaluate(`new Promise((resolve) => {
    const isAwaitedImageTimedOut = ${isAwaitedImageTimedOut.toString()};
    const isImageRectInViewport = ${isImageRectInViewport.toString()};
    const shouldAwaitImageState = ${shouldAwaitImageState.toString()};
    const images = [...document.images];
    const pending = images.filter((image) => {
      const rect = image.getBoundingClientRect();
      return shouldAwaitImageState({
        complete: image.complete,
        loading: image.loading,
        inViewport: isImageRectInViewport(rect, window.innerWidth, window.innerHeight),
      });
    });
    if (!pending.length) {
      resolve();
      return;
    }
    let remaining = pending.length;
    let settled = false;
    let timer = 0;
    const cleanups = [];
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      for (const cleanup of cleanups) cleanup();
      resolve();
    };
    const done = () => {
      if (settled) return;
      remaining -= 1;
      if (remaining === 0) finish();
    };
    timer = window.setTimeout(() => {
      for (const image of pending) {
        if (isAwaitedImageTimedOut(image)) {
          image.dataset.linearLearnSmokeImageError = 'true';
        }
      }
      finish();
    }, ${imageTimeoutMs});
    for (const image of pending) {
      let imageSettled = false;
      const settleImage = () => {
        if (imageSettled) return;
        imageSettled = true;
        done();
      };
      const loaded = () => settleImage();
      const failed = () => {
        image.dataset.linearLearnSmokeImageError = 'true';
        settleImage();
      };
      image.addEventListener('load', loaded, { once: true });
      image.addEventListener('error', failed, { once: true });
      cleanups.push(() => {
        image.removeEventListener('load', loaded);
        image.removeEventListener('error', failed);
      });
      if (image.complete) {
        if (image.naturalWidth === 0) image.dataset.linearLearnSmokeImageError = 'true';
        settleImage();
      }
    }
  })`);
}

async function inspectPage(browser, route) {
  const expectedAnyText = route.expectedAnyText ?? [];
  const expectedSelector = route.expectedSelector ?? '';
  const expectedStateMode = route.expectedStateMode ?? 'any';
  const forbiddenSelector = route.forbiddenSelector ?? '';
  return browser.evaluate(String.raw`(() => {
    const elementVisibilityState = ${elementVisibilityState.toString()};
    const findExpectedVisibleText = ${findExpectedVisibleText.toString()};
    const isBrokenImageState = ${isBrokenImageState.toString()};
    const isVisibleSelectorState = ${isVisibleSelectorState.toString()};
    const isVisibleTextRect = ${isVisibleTextRect.toString()};
    const visibleBodyText = ${visibleBodyText.toString()};
    const expectedAnyText = ${JSON.stringify(expectedAnyText)};
    const expectedSelector = ${JSON.stringify(expectedSelector)};
    const expectedStateMode = ${JSON.stringify(expectedStateMode)};
    const forbiddenSelector = ${JSON.stringify(forbiddenSelector)};
    const shorten = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
    const visibilityCache = new WeakMap();
    const visible = (element) => {
      const cached = visibilityCache.get(element);
      if (cached !== undefined) return cached;
      const next = isVisibleSelectorState(elementVisibilityState(element));
      visibilityCache.set(element, next);
      return next;
    };
    const inspectSelector = (selector) => {
      const matches = selector ? [...document.querySelectorAll(selector)] : [];
      return {
        matchCount: matches.length,
        visibleCount: matches.filter(visible).length,
      };
    };
    const bodyText = document.body?.innerText ?? '';
    const expectedVisibleText = visibleBodyText(visible, isVisibleTextRect);
    const fatalPatterns = [
      /Something went wrong/i,
      /Unexpected Application Error/i,
      /Application error(?::|$)/im,
      /ChunkLoadError/i,
      /Failed to fetch dynamically imported module/i,
      /Minified React error/i,
      /Cannot (?:read|set) properties of (?:undefined|null)/i,
      /(?:ReferenceError|TypeError):/i,
      /Maximum update depth exceeded/i,
      /Rendered (?:more|fewer) hooks/i,
    ];
    const runtimeErrorText = fatalPatterns.flatMap((pattern) => {
      const match = bodyText.match(pattern);
      return match ? [shorten(match[0])] : [];
    });
    const stateFailurePatterns = [
      /Checkpoint could not be refreshed/i,
      /Checkpoint unavailable/i,
      /Lesson could not be loaded/i,
      /Lesson content unavailable/i,
      /Workspace unavailable/i,
      /Page unavailable/i,
      /Page not found/i,
      /This page does not exist/i,
      /Invalid link/i,
      /This link is unavailable/i,
      /Booking not found/i,
    ];
    const stateFailureText = stateFailurePatterns.flatMap((pattern) => {
      const match = bodyText.match(pattern);
      return match ? [shorten(match[0])] : [];
    });
    const viteOverlay = document.querySelector('vite-error-overlay');
    const viteOverlayText = viteOverlay?.shadowRoot?.textContent ?? viteOverlay?.textContent ?? '';
    if (viteOverlayText.trim()) runtimeErrorText.push(shorten(viteOverlayText));

    const brokenImages = [...document.images].flatMap((image) => {
      const source = image.currentSrc || image.getAttribute('src') || '';
      if (!source || !isBrokenImageState({
        complete: image.complete,
        naturalWidth: image.naturalWidth,
        explicitError: image.dataset.linearLearnSmokeImageError === 'true',
      })) return [];
      return [{
        alt: shorten(image.alt || image.getAttribute('aria-label') || '(unlabelled image)'),
        source: shorten(source),
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      }];
    });

    const documentWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth ?? 0,
    );
    const viewportWidth = document.documentElement.clientWidth;
    const expectedSelectorState = inspectSelector(expectedSelector);
    const forbiddenSelectorState = inspectSelector(forbiddenSelector);

    return {
      finalUrl: location.href,
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      title: document.title,
      runtimeErrorText: [...new Set(runtimeErrorText)],
      stateFailureText: [...new Set(stateFailureText)],
      expectation: {
        expectedAnyText,
        matchedText: findExpectedVisibleText(expectedAnyText, expectedVisibleText),
        expectedSelector,
        expectedStateMode,
        selectorFound: expectedSelector ? expectedSelectorState.visibleCount > 0 : true,
        selectorMatchCount: expectedSelectorState.matchCount,
        selectorVisibleCount: expectedSelectorState.visibleCount,
        forbiddenSelector,
        forbiddenSelectorFound: forbiddenSelectorState.matchCount > 0,
        forbiddenSelectorMatchCount: forbiddenSelectorState.matchCount,
        forbiddenSelectorVisibleCount: forbiddenSelectorState.visibleCount,
      },
      brokenImages,
      horizontalOverflow: documentWidth > viewportWidth + 1,
      documentWidth,
      viewportWidth,
      imageCount: document.images.length,
      mainCount: document.querySelectorAll('main').length,
      h1Count: document.querySelectorAll('h1').length,
      mainTextLength: [...document.querySelectorAll('main')]
        .reduce((length, element) => length + (element.innerText?.trim().length ?? 0), 0),
      h1Texts: [...document.querySelectorAll('h1')]
        .map((element) => element.innerText?.replace(/\s+/g, ' ').trim() ?? ''),
    };
  })()`);
}

await mkdir(outputDir, { recursive: true });
const results = [];
const failures = [];

async function inspectBatch(viewport, routeBatch) {
  await withBrowser(async (browser) => {
    await browser.send('Log.enable');
    if (authenticated) {
      const cookie = await browser.send('Network.setCookie', {
        name: 'linear_pad_session',
        value: sessionCookie,
        url: apiUrl.href,
        path: '/',
        sameSite: 'Lax',
      });
      if (!cookie.success) {
        throw new Error(`Unable to install the ${smokeRole} test session.`);
      }
    }
    await assertSmokeSession(browser);
    await browser.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await browser.navigate('about:blank', timeoutMs);
    const browserAudit = createAllRoutesBrowserAudit(browser, {
      auditedOrigins,
      timeoutMs: Math.min(timeoutMs, 10_000),
    });
    const navigationRecorder = createNavigationRecorder(browser);
    let routeBatchError;

    try {
      await browser.send('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: viewport.mobile,
      });

      for (const route of routeBatch) {
        const requestedUrl = new globalThis.URL(route.path, baseUrl).href;
        const expectedUrl = expectedRouteUrl(route, requestedUrl, baseUrl, viewport.name);
        const screenshotPath = join(
          outputDir,
          `${viewport.name}-${route.id}-${viewport.width}x${viewport.height}.png`,
        );
        browserAudit.reset();
        for (const expectedFailure of route.expectedHttpFailures ?? []) {
          browserAudit.expectHttpFailure({
            ...expectedFailure,
            origin: expectedFailure.origin ?? apiUrl.origin,
          });
        }
        navigationRecorder.reset();
        let inspection;
        let routeError;
        let screenshotCaptured = false;
        let observedRedirect = null;
        let redirectPendingReleased = 0;

        try {
          await browser.navigate(
            requestedUrl,
            Math.min(timeoutMs * (route.redirectLoadTimeoutMultiplier ?? 1), 60_000),
          );
          if (route.kind === 'sibling-redirect') {
            observedRedirect = await waitForSiblingRedirect(
              route,
              requestedUrl,
              navigationRecorder,
            );
            if (!observedRedirect) {
              throw new Error(
                `expected sibling redirect to ${route.expectedRedirectPath} was not observed`,
              );
            }
          } else {
            await waitForStablePage(browser, route, expectedUrl);
            await settleImages(browser);
            await browser.evaluate(`(() => {
                window.scrollTo(0, 0);
                for (const element of document.querySelectorAll('.lp-scroll, main')) {
                  element.scrollTop = 0;
                  element.scrollLeft = 0;
                }
              })()`);
            inspection = await inspectPage(browser, route);
            if (
              route.auditRedirectOnly &&
              collectLocationIssues(
                inspection.finalUrl,
                expectedUrl,
                route.expectedHashPrefix,
                route.allowExtraSearchParams,
                route.alternatePath,
              ).length === 0 &&
              matchesExpectedState(inspection.expectation)
            ) {
              redirectPendingReleased = browserAudit.releasePendingAfterRedirect();
            }
          }
        } catch (error) {
          routeError = error instanceof Error ? error.message : String(error);
        }

        if (route.kind === 'sibling-redirect' && !observedRedirect) {
          observedRedirect = await waitForSiblingRedirect(route, requestedUrl, navigationRecorder);
          if (observedRedirect) routeError = undefined;
        }

        if (route.kind !== 'sibling-redirect' || !observedRedirect) {
          try {
            const screenshot = await browser.send('Page.captureScreenshot', {
              format: 'png',
              captureBeyondViewport: false,
            });
            await writeFile(screenshotPath, screenshot.data, 'base64');
            screenshotCaptured = true;
          } catch (error) {
            const screenshotError = error instanceof Error ? error.message : String(error);
            routeError = [routeError, `screenshot failed: ${screenshotError}`]
              .filter(Boolean)
              .join('; ');
          }
        }

        await browserAudit.drain(`${viewport.name}/${route.id} settled`);
        try {
          await browser.navigate('about:blank', timeoutMs);
        } catch (error) {
          const resetError = error instanceof Error ? error.message : String(error);
          routeError = [routeError, `browser reset failed: ${resetError}`]
            .filter(Boolean)
            .join('; ');
        }
        await browserAudit.drain(`${viewport.name}/${route.id} before reset`);

        const { browserErrors, networkErrors, networkCancellations, expectedHttpOutcomes } =
          browserAudit.snapshot();
        const navigationUrls = navigationRecorder.snapshot();
        const actionableBrowserErrors = collectActionableBrowserErrors(
          browserErrors,
          route,
          expectedHttpOutcomes,
        );
        const expectedStateMatched = matchesExpectedState(inspection?.expectation);
        const externalRedirectContract = route.kind === 'sibling-redirect';
        const issues = [
          ...(routeError ? [`navigation: ${routeError}`] : []),
          ...collectLocationIssues(
            inspection?.finalUrl,
            expectedUrl,
            route.expectedHashPrefix,
            route.allowExtraSearchParams,
            route.alternatePath,
          ),
          ...collectExpectationIssues(inspection?.expectation),
          ...collectForbiddenSelectorIssues(inspection?.expectation),
          ...(!route.allowStateFailure || !expectedStateMatched
            ? (inspection?.runtimeErrorText ?? []).map((text) => `runtime text: ${text}`)
            : []),
          ...(!route.allowStateFailure || !expectedStateMatched
            ? (inspection?.stateFailureText ?? []).map((text) => `state failure: ${text}`)
            : []),
          ...collectStructureIssues(inspection, externalRedirectContract),
          ...(!externalRedirectContract
            ? (inspection?.brokenImages ?? []).map(
                (image) => `broken image: ${image.alt} (${image.source})`,
              )
            : []),
          ...(!externalRedirectContract && inspection?.horizontalOverflow
            ? [
                `horizontal overflow: ${inspection.documentWidth}px document in ${inspection.viewportWidth}px viewport`,
              ]
            : []),
          ...networkErrors.map((entry) => `${entry.kind}: ${entry.text}`),
          ...actionableBrowserErrors.map((entry) => `${entry.kind}: ${entry.text}`),
        ];

        const result = {
          viewport: viewport.name,
          route: route.id,
          requestedUrl,
          screenshot: screenshotCaptured ? screenshotPath : null,
          inspection: inspection ?? null,
          browserErrors,
          networkErrors,
          networkCancellations,
          expectedHttpOutcomes,
          ...(route.auditRedirectOnly ? { redirectPendingReleased } : {}),
          redirect: route.kind?.endsWith('redirect')
            ? {
                expectedPath: expectedRoutePath(route, viewport.name) ?? route.expectedRedirectPath,
                observedUrl: observedRedirect ?? inspection?.finalUrl ?? null,
                navigationUrls,
              }
            : null,
          status: issues.length ? 'failed' : 'passed',
          issues,
        };
        results.push(result);
        if (issues.length) {
          failures.push({ key: `${viewport.name}/${route.id}`, issues });
        }
        browserAudit.reset();
      }
    } catch (error) {
      routeBatchError = error;
    }

    let cleanupError;
    try {
      await browserAudit.drain('browser close');
      const trailing = browserAudit.snapshot();
      const trailingErrors = [
        ...trailing.networkErrors.map((entry) => `${entry.kind}: ${entry.text}`),
        ...collectActionableBrowserErrors(trailing.browserErrors).map(
          (entry) => `${entry.kind}: ${entry.text}`,
        ),
      ];
      if (trailingErrors.length) {
        cleanupError = new Error(
          `late browser failures before close: ${trailingErrors.join('; ')}`,
        );
      }
    } catch (error) {
      cleanupError = error;
    }
    browserAudit.close();
    navigationRecorder.close();

    if (routeBatchError && cleanupError) {
      throw new AggregateError(
        [routeBatchError, cleanupError],
        'Route batch and browser cleanup both failed.',
      );
    }
    if (routeBatchError) throw routeBatchError;
    if (cleanupError) throw cleanupError;
  });
}

const browserJobs = viewports.flatMap((viewport) =>
  routeBatches.map((routeBatch) => ({ viewport, routeBatch })),
);
let nextBrowserJob = 0;
await Promise.all(
  Array.from({ length: Math.min(browserConcurrency, browserJobs.length) }, async () => {
    while (nextBrowserJob < browserJobs.length) {
      const { viewport, routeBatch } = browserJobs[nextBrowserJob++];
      try {
        await inspectBatch(viewport, routeBatch);
      } catch (error) {
        failures.push({
          key: `browser setup ${viewport.name}/${routeBatch[0]?.id ?? 'unknown'}`,
          issues: [error instanceof Error ? error.message : String(error)],
        });
      }
    }
  }),
);

const reportPath = join(outputDir, 'report.json');
await writeFile(
  reportPath,
  `${JSON.stringify(
    {
      baseUrl: baseUrl.href,
      apiUrl: apiUrl.href,
      role: smokeRole,
      authenticated,
      runnerDisabled,
      featureFlags: { tech: techEnabled, mind_maps: mindMapsEnabled },
      viewports,
      routes,
      browserBatchSize,
      passed: results.filter((result) => result.status === 'passed').length,
      failed: results.filter((result) => result.status === 'failed').length,
      results,
    },
    null,
    2,
  )}\n`,
);

if (failures.length) {
  globalThis.console.error(
    `All-route smoke found ${failures.length} failing route/viewport check${
      failures.length === 1 ? '' : 's'
    }:`,
  );
  for (const failure of failures) {
    const shown = failure.issues.slice(0, 3);
    const remainder = failure.issues.length - shown.length;
    globalThis.console.error(
      `  - ${failure.key}: ${shown.join('; ')}${remainder > 0 ? `; +${remainder} more` : ''}`,
    );
  }
  globalThis.console.error(`Report: ${reportPath}`);
  globalThis.process.exitCode = 1;
} else {
  globalThis.console.log(
    `All-route smoke passed for ${routes.length} routes at ${viewports.length} viewports (${results.length} checks).`,
  );
  globalThis.console.log(`Screenshots and report: ${outputDir}`);
}
