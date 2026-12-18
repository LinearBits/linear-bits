import {
  freePracticeMemoryRoomRoutes,
  profileContentExpectation,
  scratchContentExpectation,
  studioContentExpectation,
  studioProblemRunExpectation,
  techRouteContract,
} from '../lib/all-routes-smoke-contract.mjs';

export function buildAllSmokeRoutes({
  baseUrl,
  isLocalBase,
  smokeRole,
  authenticated,
  canOpenPaidRoutes,
  techEnabled,
  mindMapsEnabled,
  jobsEnabled,
  jobsOpen,
  feedbackEnabled,
  jobsClosedTitle,
  acquisitionRoutes,
  freeQuota,
  checksStudioRun,
  runnerDisabled,
}) {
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
          expectedSelector:
            '[role="dialog"] [role="radio"][data-kind="refund"][aria-checked="true"]',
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
    selectorRoute(
      'discord-bot',
      'integrations/discord',
      '[data-testid="discord-integration-page"]',
    ),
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
      ...featureGatedRoute(
        'memory-rooms',
        'learn/memory-rooms',
        '[data-testid="memory-rooms-page"]',
      ),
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
          expectedSelector:
            '[data-testid="memory-rooms-page"] [data-view="room"] .mroom-page__study',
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
    {
      id: 'analytics',
      path: 'learn/analytics',
      expectedSelector: '[data-testid="analytics-page"]',
    },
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
      expectedAnyText: [
        'Booking not found',
        ...(isLocalBase ? ['Couldn’t load this booking'] : []),
      ],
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

  return allRoutes;
}
