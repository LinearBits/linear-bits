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

  // The landing shell renders its own <main> inside the app's route region.
  const LANDING_SELECTOR = '[data-route="home"] main#main-content';

  const landingRedirect = (path) => ({
    id: path,
    path,
    expectedPath: 'home',
    expectedSelector: LANDING_SELECTOR,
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
    { id: 'root', path: '', expectedSelector: LANDING_SELECTOR },
    {
      id: 'home',
      path: 'home',
      expectedSelector: LANDING_SELECTOR,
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
    landingRedirect('why-you-forget'),
    landingRedirect('spaced-repetition'),
    landingRedirect('anki-vs-memory-room'),
    selectorRoute('blindspot-test', 'learn/dojo/quiz', '.blindspot-container'),
    selectorRoute('company-prep', 'learn/plans?practiceView=companies', '.plans-hub'),
    selectorRoute('dojo-duel', 'learn/dojo/duel', '.duel-arena'),
    selectorRoute('embed-room', 'embed/room', '[data-testid="embed-room-container"]'),
    selectorRoute('streak-badge', 'streak-badge', '.lb-badge-tool-title'),
    selectorRoute('sql-sandbox', 'sql-sandbox', '[data-testid="sql-sandbox-page"]'),
    landingRedirect('why-you-blank'),
    selectorRoute('code-to-pattern', 'learn/memory/code-to-pattern', '.lb-c2p-editor-header'),
    landingRedirect('vs-coding-drills'),
    selectorRoute(
      'discord-bot',
      'integrations/discord',
      '[data-testid="discord-integration-page"]',
    ),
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
      id: 'learn-memory',
      path: 'learn/memory',
      expectedSelector: '[data-testid="memory-hub-page"]',
    },
    {
      id: 'certifications',
      path: 'learn/certifications',
      expectedSelector: '[aria-label="Certification ladder"]',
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
    {
      id: 'animation-hub',
      path: 'learn/animation-hub',
      ...expectedNotFound('learn/animation-hub'),
    },
    ...acquisitionRoutes,
    ...freePracticeMemoryRoomRoutes(smokeRole),
    {
      ...featureGatedRoute(
        'memory-rooms',
        'learn/memory/rooms',
        '[data-testid="memory-rooms-foyer"]',
      ),
      expectedPath: 'learn/memory/rooms',
    },
    {
      id: 'memory-rooms-problem',
      path: 'learn/memory/rooms#p/two-sum',
      expectedStateMode: 'all',
      ...{
        public: {
          expectedSelector: '[role="dialog"] input[type="password"]',
          expectedAnyText: ['Create your free account'],
        },
        free: {
          expectedPath: 'learn/memory/rooms',
          expectedHashPrefix: '#p/',
          expectedSelector: '[data-view="room"] .mroom-page__study',
        },
        pro: {
          expectedPath: 'learn/memory/rooms#p/two-sum-sorted',
          expectedSelector: '[data-view="room"] .mroom-page__study',
        },
      }[smokeRole],
    },
    {
      id: 'memory-worlds',
      path: 'learn/memory/worlds',
      expectedSelector: '[data-testid="memory-hub-page"]',
    },
    featureGatedRoute(
      'memory-recall',
      'learn/memory/recall',
      '[data-testid="memory-hub-page"]',
      mindMapsEnabled,
    ),
    featureGatedRoute(
      'memory-recall-graphs',
      'learn/memory/recall/graphs',
      '.mind-map-puzzle__core',
      mindMapsEnabled,
    ),
    {
      id: 'memory-alphabet',
      path: 'learn/memory/recall?view=alphabet',
      expectedSelector: '[data-testid="memory-hub-page"]',
    },
    semanticRoute('course-map', 'learn/map', 'course', 'Course map'),
    semanticRoute('course-map-arrays', 'learn/map/arrays', 'course', 'Course map'),
    semanticRoute('plans', 'learn/plans', 'plans', 'Practice'),
    {
      id: 'studio-gallery',
      path: 'learn/studio?page=gallery',
      expectedSelector: '.studio-gallery-body',
    },
    {
      ...studioContentRoute(
        'studio-lesson',
        'learn/studio?item=backtracking-pruning',
        '.lesson-layout',
      ),
    },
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
      id: 'page-question-sets',
      path: 'learn/questions',
      ...(techEnabled
        ? {
            expectedSelector:
              'main[data-route="question-sets"] [aria-label="Shared interview questions"] [role="alert"]',
            expectedAnyText: ['Open the full link from your interviewer.'],
            expectedStateMode: 'all',
          }
        : techRouteContract(techEnabled)),
    },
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
    {
      ...semanticRoute('store', 'store', 'pricing', 'Pricing — plans & billing'),
      expectedPath: 'pricing',
    },
    {
      id: 'company',
      path: 'company',
      expectedSelector: '[data-route="company"] main#main-content',
    },
    {
      id: 'subscribed',
      path: 'subscribed',
      expectedAnyText: ['After checkout', 'Pro is on', 'Looking for your plan?'],
    },
    {
      id: 'calendly',
      path: 'calendly',
      expectedPath: 'interviews/scheduling',
      expectedSelector: '[role="dialog"] #scheduling-panel-events:not([hidden])',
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
      expectedSelector: '[role="radiogroup"][aria-label="Learning goal"]',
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
    {
      id: 'legacy-mind-map-atlas',
      path: 'experiments/mind-map-atlas',
      kind: 'local-redirect',
      expectedPath: 'learn/memory/recall',
    },
    {
      id: 'legacy-mind-map-atlas-topic',
      path: 'experiments/mind-map-atlas/graphs',
      kind: 'local-redirect',
      expectedPath: 'learn/memory/recall/graphs',
    },
    jobsOpen && !authenticated
      ? selectorRoute('jobs-home', 'jobs', '[data-testid="jobs-overview-page"] #jobs-hero-title')
      : semanticRoute('jobs-home', 'jobs', 'jobs', 'Jobs'),
    // The `erp` flag ships off, so the page is either the ERP app or its gate.
    featureGatedRoute('erp-home', 'erp', 'main[data-route="erp"][aria-label="Linear ERP"]', false),
    {
      ...semanticRoute('jobs-companies', 'jobs/companies', 'jobs', 'Jobs'),
      ...(jobsOpen ? { expectedPath: 'jobs/search?view=companies' } : {}),
    },
    jobsOpen && !authenticated
      ? {
          ...selectorRoute(
            'jobs-get-started',
            'jobs/get-started',
            '[data-testid="jobs-overview-page"] #jobs-hero-title',
          ),
          expectedPath: 'jobs/overview',
        }
      : semanticRoute('jobs-get-started', 'jobs/get-started', 'jobs', 'Jobs'),
    ...[
      'search',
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
    {
      ...legalRoute('legal-terms-alias', 'pages/terms', 'Terms of service'),
      expectedPath: 'terms',
      ...(isLocalBase ? { alternatePath: '/pages/terms' } : {}),
    },
    {
      ...legalRoute('legal-privacy-alias', 'pages/privacy', 'Privacy policy'),
      expectedPath: 'privacy',
      ...(isLocalBase ? { alternatePath: '/pages/privacy' } : {}),
    },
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
