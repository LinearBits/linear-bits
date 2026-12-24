export type DocId =
  | 'ml'
  | 'models'
  | 'ml-operations'
  | 'ai-features'
  | 'system'
  | 'learning'
  | 'platform'
  | 'delivery'
  | 'interface';

export type DocPage = {
  id: DocId;
  group: 'Machine learning' | 'Application';
  title: string;
  description: string;
  keywords: string;
  sources: readonly string[];
};

export const DOC_PAGES: readonly DocPage[] = [
  {
    id: 'ml',
    group: 'Machine learning',
    title: 'ML architecture',
    description:
      'Deterministic helpers, the shared core, the gateway, consumers, and trust boundaries.',
    keywords: 'ml ai python postgres gateway deterministic helpers hub',
    sources: [
      'ml/README.md',
      'ml/docs/architecture.md',
      'ml/docs/serving-contract.md',
      'backend/internal/domains/learning/learning/ml_gateway.go',
    ],
  },
  {
    id: 'models',
    group: 'Machine learning',
    title: 'Pad helpers',
    description: 'The deterministic Pad helpers, their method, input, and product use.',
    keywords:
      'study time plan pacing near duplicate anomaly codelang skills roles sentiment fsrs retired rules',
    sources: [
      'web/src/surfaces/platform/admin/modules/ml/mlModules.ts',
      'ml/services/pad/src/linearml_pad/serving/deterministic.py',
    ],
  },
  {
    id: 'ml-operations',
    group: 'Machine learning',
    title: 'Services & serving',
    description: 'The ML gateway, its services, and how a missing capability fails safely.',
    keywords: 'gateway pad resume news voice hub readyz 410 retired unavailable railway release',
    sources: [
      'ml/docs/architecture.md',
      'ml/docs/serving-contract.md',
      'ml/docs/deploy.md',
      'backend/internal/domains/learning/learning/ml_gateway.go',
    ],
  },
  {
    id: 'ai-features',
    group: 'Machine learning',
    title: 'AI & embeddings',
    description:
      'Hosted generation, model selection, safety boundaries, and distinct vector spaces.',
    keywords: 'ai coach studio openai byok provider llm embeddings minilm resume news semantic',
    sources: [
      'docs/ARCHITECTURE.md',
      'backend/internal/domains/learning/learning/ai_gateway.go',
      'backend/internal/domains/learning/learning/ai_provider.go',
      'backend/internal/domains/admin/youtubestudio/youtube_studio_ai.go',
      'backend/shared/llm/client.go',
      'ml/docs/architecture.md',
    ],
  },
  {
    id: 'system',
    group: 'Application',
    title: 'System map',
    description: 'The web app, native app, API, collaboration, runner, assets, and ML services.',
    keywords: 'react vite go api hocuspocus yjs postgres piston native expo',
    sources: ['docs/ARCHITECTURE.md', 'docs/ADMIN-CONSOLE.md'],
  },
  {
    id: 'learning',
    group: 'Application',
    title: 'Learning & practice',
    description: 'Catalog, Memory Rooms, animation, code runs, collaboration, and creators.',
    keywords: 'courses lessons problems memory rooms animation judge board studio articles video',
    sources: ['docs/ARCHITECTURE.md', 'docs/code-run.md', 'web/content/articles/README.md'],
  },
  {
    id: 'platform',
    group: 'Application',
    title: 'Platform & data',
    description: 'Ownership of state, entitlements, flags, billing, feedback, and admin access.',
    keywords: 'database migration entitlement billing stripe feature flags feedback permissions',
    sources: [
      'docs/DATABASE.md',
      'docs/BILLING-ENGINE.md',
      'docs/FEATURE-FLAGS.md',
      'docs/ADMIN-CONSOLE.md',
    ],
  },
  {
    id: 'delivery',
    group: 'Application',
    title: 'Delivery & operations',
    description: 'Build artifacts, deployment topology, validation, and runbooks.',
    keywords: 'build release railway deploy health migration seed testing',
    sources: [
      'docs/BUILD.md',
      'docs/DEPLOYMENT.md',
      'docs/RELEASE_CHECKLIST.md',
      'docs/TESTING.md',
    ],
  },
  {
    id: 'interface',
    group: 'Application',
    title: 'Interface parts',
    description: 'The shared parts of every page, working, each with the rule for using it.',
    keywords:
      'design system components gallery examples rules page width tabs dialog sheet panel empty form card button link shortcut input field password upload table list filter sort tree feedback alert banner loading skeleton progress chart number timer sidebar menu navigation breadcrumbs code json diff trace',
    sources: ['web/DESIGN.md', 'packages/design/README.md', 'packages/sdk/README.md'],
  },
];

export function parseDocId(value: string | null): DocId {
  return DOC_PAGES.find((page) => page.id === value)?.id ?? 'ml';
}

export type HelperDetail = {
  method: string;
  input: string;
  consumer: string;
};

export const HELPER_DETAILS: Readonly<Record<string, HelperDetail>> = {
  study_time: {
    method: 'Dirichlet-smoothed hour-of-week slots with a uniform prior',
    input: "Study timestamps and the learner's UTC offset.",
    consumer: 'Authenticated learner insight route for suggested study times.',
  },
  plan_pacing: {
    method: 'Gamma velocity with a fixed default prior',
    input: 'Plan start, item completions, total items, and target date.',
    consumer: 'Authenticated learner insight route for prep-plan ETA.',
  },
  neardup: {
    method: 'MinHash signatures over word shingles',
    input: 'A batch of texts and a match threshold.',
    consumer: 'Advisory possible-duplicate suggestions in Feedback.',
  },
  anomaly: {
    method: 'Seasonal robust z-score + CUSUM at a fixed sensitivity',
    input: 'A daily metric series and its name.',
    consumer: 'Owner-only anomaly charts in ML Lab.',
  },
};

export const OTHER_PAD_HELPERS: readonly [string, string][] = [
  ['codelang', 'Code language identification · keyword rules'],
  ['education', 'Education extraction · lexicon'],
  ['feedback_triage', 'Feedback category and priority · keyword rules'],
  ['fsrs', 'Spaced repetition schedule · default FSRS weights'],
  ['jobdigest', 'Job requirements, skills, and summary · extractive rules'],
  ['roles', 'Job role taxonomy · title and department rules'],
  ['sentiment', 'Text sentiment · lexicon'],
  ['skills', 'Skills extraction · lexicon'],
];

/** Mirrors RETIRED in ml/services/pad/src/linearml_pad/serving/deterministic.py. */
export const RETIRED_PAD_CAPABILITIES: readonly string[] = [
  'approach',
  'autotag',
  'churn',
  'complexity',
  'difficulty',
  'echoes',
  'ghostjobs',
  'item_analysis',
  'knowledge_trace',
  'mailintent',
  'prereq_graph',
  'recommend',
  'resume_sections',
  'retention',
  'solve_time',
  'spellfix',
  'streak_risk',
  'stuck',
  'text_embed',
  'upgrade',
];

export type ComponentGroup = 'Clients' | 'Learning systems' | 'Platform services';

export type SystemComponent = {
  id: string;
  group: ComponentGroup;
  title: string;
  summary: string;
  implementation: string;
  contract: string;
  whenUnavailable: string;
  sources: readonly string[];
  chapter: DocId;
};

export const SYSTEM_COMPONENTS: readonly SystemComponent[] = [
  {
    id: 'learn-web',
    group: 'Clients',
    title: 'Learn web',
    summary: 'React/Vite learner app and lazy feature slices.',
    implementation:
      'The shell owns routes and chrome. Domain rules, platform clients, content, and shared primitives sit in downward-only layers checked by the boundary gate.',
    contract:
      'The browser reaches the Pad API through same-origin /api and consumes server-authorized catalog and account responses.',
    whenUnavailable:
      'A route-level boundary catches rendering failures; account data stays server-authoritative.',
    sources: ['web/src/App.tsx', 'web/src/shell/routing/routes.tsx', 'docs/ARCHITECTURE.md'],
    chapter: 'learning',
  },
  {
    id: 'native',
    group: 'Clients',
    title: 'Native learning app',
    summary: 'Expo client for iOS and Android.',
    implementation:
      'React Native screens reuse shared wire types and learning contracts, with native navigation, virtualized lists, and a separate dependency lockfile.',
    contract:
      'The app calls the Pad API with its own authenticated session; published content and entitlements remain authoritative on the server.',
    whenUnavailable:
      'Temporary request failures retain the current account view until a confirmed account change or session loss.',
    sources: ['docs/ARCHITECTURE.md'],
    chapter: 'learning',
  },
  {
    id: 'admin',
    group: 'Clients',
    title: 'Admin console',
    summary: 'Lazy, role-gated operations portal inside Learn.',
    implementation:
      'A nested router builds module routes from the admin registry. The launcher, navigation, command palette, and guard share that registry.',
    contract:
      'The console reuses the learner session; Go handlers enforce module read and manage grants for API actions.',
    whenUnavailable:
      'Revoked or missing module access redirects to the launcher; frontend visibility alone never authorizes a write.',
    sources: [
      'web/src/surfaces/platform/admin/AdminConsole.tsx',
      'web/src/surfaces/platform/admin/shell/adminRegistry.tsx',
      'docs/ADMIN-CONSOLE.md',
    ],
    chapter: 'platform',
  },
  {
    id: 'capture',
    group: 'Clients',
    title: 'Capture extension',
    summary:
      'Off-page recording dock, page highlighting, and a floating teleprompter for LinearBits.',
    implementation:
      'The Chrome extension runs only on LinearBits origins. Its dock and prompter are separate windows that window captures never include; a UI-free content script relays dock commands to the page overlay (or an injected copy). Studio sends a selected script through a same-origin content-script handoff.',
    contract:
      'Linked script text is edited in Studio; the extension retains a local copy and does not receive the Studio session cookie.',
    whenUnavailable:
      'Previously saved local copies remain available to the extension while the Studio tab is closed.',
    sources: ['web/scripts/sync-capture-extension.mjs', 'docs/ARCHITECTURE.md'],
    chapter: 'learning',
  },
  {
    id: 'catalog',
    group: 'Learning systems',
    title: 'Content catalog',
    summary: 'Courses, lessons, problems, checkpoints, and solutions.',
    implementation:
      'Source-authored content and generated seed artifacts meet operator edits in Content Studio. Published state and versions govern delivery.',
    contract:
      'The API checks publication and access tier before returning body, solution, or practice secrets.',
    whenUnavailable:
      'Unpublished or locked content stays outside the delivered response; clients render the access verdict.',
    sources: [
      'web/src/surfaces/platform/admin/modules/content/ContentWorkbench.tsx',
      'docs/ARCHITECTURE.md',
    ],
    chapter: 'learning',
  },
  {
    id: 'memory',
    group: 'Learning systems',
    title: 'Memory Rooms',
    summary: 'Problem-linked scenes, cues, artwork, and recall.',
    implementation:
      'Authored room specs and assets produce the published catalog. Room-scoped code cues connect a scene to the Type Along explanation.',
    contract:
      'Room reads follow the problem publication, feature-flag, and entitlement verdict; personal room choices can override a site default.',
    whenUnavailable:
      'A room without an eligible published asset is omitted rather than represented as a working scene.',
    sources: [
      'web/src/surfaces/platform/admin/modules/content/memory/MemoryRoomsPanel.tsx',
      'docs/ARCHITECTURE.md',
    ],
    chapter: 'learning',
  },
  {
    id: 'animations',
    group: 'Learning systems',
    title: 'Animation engine',
    summary: 'Reusable runtime, loader, and authored replays.',
    implementation:
      'The three in-repo animation packages ship inside the Learn bundle; problem plugins provide examples and record replay frames.',
    contract:
      'Every plugin exposes runnable examples and the replay surfaces share the selected input and frame contract.',
    whenUnavailable:
      'A missing or invalid animation does not turn an unverified code run into a solve.',
    sources: [
      'packages/anim-runtime/package.json',
      'packages/anim-animations/package.json',
      'docs/ARCHITECTURE.md',
    ],
    chapter: 'learning',
  },
  {
    id: 'runner',
    group: 'Learning systems',
    title: 'Code runner & judge',
    summary: 'Sandboxed execution followed by verified solve proof.',
    implementation:
      'JavaScript runs in a browser worker; Go, Python, Java, and TypeScript use the same-origin trusted runner proxy and generated harnesses.',
    contract:
      'The Pad API issues metered run tokens and verifies a challenge and judge proof before recording completion.',
    whenUnavailable:
      'A process exit, partial test shape, or interrupted proof never claims a verified solve.',
    sources: ['docs/code-run.md', 'web/server/judge/generateJudgeBundle.mts'],
    chapter: 'learning',
  },
  {
    id: 'boards',
    group: 'Learning systems',
    title: 'Collaboration boards',
    summary: 'Interview and study sessions over Yjs.',
    implementation:
      'The board stores shared cards and subdocuments in a Yjs document, synchronized by Hocuspocus through the Pad API /collab relay.',
    contract:
      'Session purpose, admission, host controls, and durable session metadata are enforced separately from shared canvas edits.',
    whenUnavailable:
      'A device-local draft can stage a new board until its first sync; an already joined room waits for the room document.',
    sources: [
      'web/src/surfaces/career/interview/board/IdeaBoardSurface.tsx',
      'linear-services/hocuspocus/package.json',
      'docs/ARCHITECTURE.md',
    ],
    chapter: 'learning',
  },
  {
    id: 'studios',
    group: 'Learning systems',
    title: 'Creator studios',
    summary: 'Articles, rooms, and animations; video preparation lives in Linear Video.',
    implementation:
      'Separate lazy routes own their authoring UI. Public article publishing remains an admin catalog. Video script authoring moved to Linear Video; the account-owned /api/studio/youtube/* routes remain for compatibility.',
    contract:
      'Published reader routes are read-only; private drafts and review states stay behind their own access checks.',
    whenUnavailable: 'An unpublished draft is not substituted for public content.',
    sources: ['web/src/surfaces/learning/article-studio/ArticleStudio.tsx', 'docs/ARCHITECTURE.md'],
    chapter: 'learning',
  },
  {
    id: 'api',
    group: 'Platform services',
    title: 'Pad API',
    summary: 'Go domain handlers, sessions, and access checks.',
    implementation:
      'Go packages own learning, feedback, billing, collaboration relay, admin operations, and the ML gateway.',
    contract:
      'The API owns authenticated account reads and writes and validates access independently of browser visibility.',
    whenUnavailable:
      'Clients show a failed or unavailable state rather than treating local UI state as an acknowledged server write.',
    sources: ['backend/go.mod', 'docs/ARCHITECTURE.md'],
    chapter: 'platform',
  },
  {
    id: 'postgres',
    group: 'Platform services',
    title: 'PostgreSQL & migrations',
    summary: 'Durable records and canonical schema changes.',
    implementation:
      'backend/db/migrations is the canonical source of schema changes; the Go backend embeds it directly and runs controlled seeds.',
    contract:
      'Accounts, learning progress, content, billing state, saved work, and collaboration persistence are server-owned.',
    whenUnavailable:
      'Migration and readiness gates block a mismatched deployment; a changed schema or seed requires a verified restore point.',
    sources: ['docs/DATABASE.md', 'scripts/migrate-db.sh'],
    chapter: 'platform',
  },
  {
    id: 'access',
    group: 'Platform services',
    title: 'Access policy',
    summary: 'Publication, flags, entitlements, and admin grants.',
    implementation:
      'Shared permission types and Go checks distinguish a public surface, an account entitlement, and a scoped operator grant.',
    contract:
      'A flag opens a feature globally; an entitlement admits one account; an experiment chooses a variant but never grants access.',
    whenUnavailable: 'The server denies or withholds gated data even if a browser has stale state.',
    sources: [
      'packages/shared/src/permissions.ts',
      'docs/FEATURE-FLAGS.md',
      'docs/ADMIN-CONSOLE.md',
    ],
    chapter: 'platform',
  },
  {
    id: 'billing',
    group: 'Platform services',
    title: 'Billing & subscriptions',
    summary: 'Plans, usage meters, and account entitlements.',
    implementation:
      'The billing engine records plan and period state in PostgreSQL and interprets provider events before granting access.',
    contract:
      'The server derives paid features and usage allowances; frontend price or plan displays are not an authorization source.',
    whenUnavailable:
      'Checkout, subscription status, and access must follow the reviewed billing and release contracts.',
    sources: ['docs/BILLING-ENGINE.md'],
    chapter: 'platform',
  },
  {
    id: 'feedback',
    group: 'Platform services',
    title: 'Feedback workflow',
    summary: 'Operator triage, audit, and optional helper suggestions.',
    implementation:
      'The feedback service stores reports, replies, merge history, and audit activity. The ML adapter batches advisory triage and duplicate reads.',
    contract:
      'Operator fields remain authoritative; edits and merges use the ordinary audited endpoints.',
    whenUnavailable:
      'A stopped helper service returns unavailable while the inbox and manual workflow remain usable.',
    sources: [
      'backend/internal/domains/enterprise/feedback/workflow.go',
      'backend/internal/domains/enterprise/feedback/ml.go',
    ],
    chapter: 'platform',
  },
  {
    id: 'ml-service',
    group: 'Platform services',
    title: 'Pad ML service',
    summary: 'Deterministic Python helpers; no trained models.',
    implementation:
      'The Python uv workspace uses linearml-core for config, health routes, and middleware; linearml-pad owns the deterministic Pad predictors.',
    contract:
      'The Go API mediates product requests; a retired trained capability answers 410 and reads as unavailable.',
    whenUnavailable: 'The gateway returns unavailable and first-party fallback behavior continues.',
    sources: [
      'ml/services/pad/src/linearml_pad/serving/deterministic.py',
      'ml/docs/serving-contract.md',
    ],
    chapter: 'ml',
  },
  {
    id: 'ai-gateway',
    group: 'Platform services',
    title: 'AI Coach & generation',
    summary: 'Action-driven, grounded guidance and separate creator generation.',
    implementation:
      'The learning AI gateway compacts entitled course material into a server-owned prompt and binds a configured provider model. Studio generation has its own handler and model selection.',
    contract:
      'AI Coach checks consent, account, publication, entitlement, policy, saved-answer identity, and metering before generation. Studio calls follow admin access and spend guards.',
    whenUnavailable:
      'Coach returns a deterministic fallback when its provider fails; Studio has a structured draft fallback, while spend ceilings report a refusal.',
    sources: [
      'backend/internal/domains/learning/learning/ai_gateway.go',
      'backend/internal/domains/learning/learning/ai_provider.go',
      'backend/internal/domains/admin/youtubestudio/youtube_studio_ai.go',
    ],
    chapter: 'ai-features',
  },
  {
    id: 'delivery',
    group: 'Platform services',
    title: 'Build & delivery',
    summary: 'Reviewed artifacts and environment-specific release gates.',
    implementation:
      'Learn, Pad API, Hocuspocus, and ML inference build and deploy through their owning scripts and guides.',
    contract:
      'Development precedes production; build, migration, health, public smoke, and authenticated persistence are distinct proofs.',
    whenUnavailable: 'A green unit suite alone does not establish customer readiness.',
    sources: ['docs/BUILD.md', 'docs/DEPLOYMENT.md', 'docs/RELEASE_CHECKLIST.md'],
    chapter: 'delivery',
  },
];
