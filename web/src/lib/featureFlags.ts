import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { isCoreModuleFlag } from '@/lib/extensions/coreModules';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { isPackFeatureFlagEnabled } from './featureFlags/extensions';

export type FeatureFlagGroup =
  | 'core'
  | 'learning'
  | 'interviews'
  | 'jobs'
  | 'commerce'
  | 'platform'
  | 'labs'
  | 'external';

/**
 * Release stage. Shared vocabulary with the Go catalog — `internal/platform/featureflags`
 * generates its `Lifecycle` from this exact set, so do not add a value here
 * without regenerating (`npm run build-feature-flags`).
 */
type FeatureFlagLifecycle = 'ga' | 'preview' | 'development' | 'external';
type FeatureFlagBuildAvailability = 'all' | 'development';
/** Which product owns the surface. Distinct from `enforcement` — see below. */
type FeatureFlagApp = 'learn' | 'suite' | 'games';
/**
 * Which side actually enforces the flag. `client` flags only decide what the UI
 * paints; `server` and `client_server` flags are also checked by the API, so
 * turning one off is a real capability change rather than a cosmetic one.
 */
type FeatureFlagEnforcement = 'client' | 'server' | 'client_server';
/**
 * What to do when the flag's value cannot be read.
 *
 * `open` keeps the surface up (a cosmetic flag going dark during an outage is
 * worse than leaving it on); `closed` takes it down, because the surface is
 * unsafe or useless without the server enforcement that is currently missing.
 */
type FeatureFlagFailureMode = 'open' | 'closed';

type FeatureFlagDefinitionShape = {
  label: string;
  description: string;
  defaultOn: boolean;
  group: FeatureFlagGroup;
  /**
   * Flags that must be effective for this one to be. Transitive: a child does
   * not repeat its parent's parents. `check:flag-invariants` asserts that this
   * closure covers every `requiredFlags` set in the route table, so the admin
   * console can never report "Effective on" for a route that answers
   * "unavailable".
   */
  dependencies: readonly string[];
  lifecycle: FeatureFlagLifecycle;
  buildAvailability: FeatureFlagBuildAvailability;
  app: FeatureFlagApp;
  enforcement: FeatureFlagEnforcement;
  failureMode: FeatureFlagFailureMode;
  /**
   * Backed by a server capability (a configured secret, a reachable runtime).
   * An operator can only ever kill a derived flag, never force it on, so the
   * admin console sends `{reset: true}` instead of `{enabled: true}` for it.
   */
  derived: boolean;
};

const flag = <const T extends FeatureFlagDefinitionShape>(definition: T) => definition;

/**
 * Canonical product-flag registry.
 *
 * A new operational flag starts here. Learner defaults, the closed key union,
 * dependency evaluation, the admin catalog, the generated cross-repo contract,
 * and the Go catalog are all derived from this map. After editing, run
 * `npm run build-feature-flags`.
 */
export const FEATURE_FLAGS = {
  learn: flag({
    label: 'Learning catalog',
    description: 'Core learning dashboard, course map, library, and studio.',
    defaultOn: true,
    group: 'core',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    // The learner sync API (progress, reviews, notes, drafts, enrollments, …)
    // refuses while this is off. As a client flag the kill switch only hid SPA
    // routes and left every one of those endpoints serving.
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  interview: flag({
    label: 'Interview workspace',
    description: 'Interview records, scheduling, and public booking flows.',
    defaultOn: true,
    group: 'interviews',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  interview_canvas: flag({
    label: 'Interview canvas',
    description: 'Standalone collaborative interview board and its launch actions.',
    defaultOn: true,
    group: 'interviews',
    dependencies: ['interview'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  resume_studio: flag({
    label: 'Interview résumé analysis',
    description:
      'Résumé ATS scoring and experience questions inside interview rooms. The résumé studio itself is part of Jobs.',
    defaultOn: true,
    group: 'interviews',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  jobs: flag({
    label: 'Jobs',
    description:
      'Master switch for /jobs: job search, companies, the application tracker and every Jobs module below, including for admins.',
    defaultOn: true,
    group: 'jobs',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  jobs_customers: flag({
    label: 'Jobs for everyone',
    description:
      'Open Jobs to every visitor and member. Off: an admin preview, where only the owner and admins can use it.',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  jobs_resumes: flag({
    label: 'Résumé Studio',
    description:
      'Jobs résumé editor, tailoring, parsing, exports, share links and skill interview prep (/jobs/resumes, /api/resumes).',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_ai_apply: flag({
    label: 'AI Apply',
    description:
      'Match deck, autopilot and AI-run applications (/jobs/apply/ai). Off also pauses the autopilot, email-apply and apply-identity workers.',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs_resumes'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_inbox: flag({
    label: 'Apply inbox',
    description:
      'Application email address, mail threads and recruiter messages (/jobs/pipeline/inbox). Off also pauses forwarding to personal mail.',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_interviews: flag({
    label: 'Interviews',
    description:
      'Interview events, scheduler, mock interviews and prep plans (/jobs/pipeline/interviews). Off also pauses interview reminders.',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_market: flag({
    label: 'Market & salaries',
    description:
      'Hiring trends, salary insights, pay benchmarks and offer comparison (/jobs/market).',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_writing_kit: flag({
    label: 'Writing Kit',
    description:
      'Saved answers, cover letters, templates and application kits (/jobs/apply/profile and siblings).',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_hiring: flag({
    label: 'Hiring studio',
    description:
      'Employer workspace: organisations, roles and applicants (/jobs/employer, /api/employer).',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_extension: flag({
    label: 'Job Companion',
    description:
      'Browser extension pairing, page capture and the companion pill (/api/extension/v1).',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  jobs_connectors: flag({
    label: 'Assistant connectors',
    description:
      'AI assistant connections over MCP/OAuth and the Telegram bot (/jobs/connect). Off also pauses Telegram summaries.',
    defaultOn: true,
    group: 'jobs',
    dependencies: ['jobs'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  plans: flag({
    label: 'Study plans',
    description: 'Practice plans, run queues, and plan-building surfaces.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  billing: flag({
    label: 'Billing surfaces',
    description: 'Pricing, Store, checkout entry points, and subscription management links.',
    defaultOn: true,
    group: 'commerce',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'suite',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  scenes: flag({
    label: 'Problem scenes',
    description: 'Scene Book, memory-scene previews, and scene navigation.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    // Fails open with Memory rooms: an unread config must not hide Scene Book
    // (sidebar, landing tile, `/learn/scenes`) while the rest of Learn stays.
    // Entitlement and GET scene payloads still gate the plates.
    failureMode: 'open',
    derived: false,
  }),
  orbit: flag({
    label: 'Orbit reactions',
    description:
      'Recall-grade reactions and short comments on problems, lessons, memory rooms and study plans.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    // Fails open like the other read-mostly learner surfaces: an unread config
    // must not hide the orbit button while the rest of the studio stays. The
    // Go routes still 503 when the stored value is readable and off.
    failureMode: 'open',
    derived: false,
  }),
  memory_rooms: flag({
    label: 'Memory rooms',
    description:
      'The walkable Memory House page, its room walk, room/solution comparisons, and GET /api/learn/memory-rooms.',
    defaultOn: true,
    group: 'learning',
    // Server kill switch for the rooms API. Independent of `scenes` so flipping
    // rooms does not take Scene Book down; the header pill tracks this flag.
    // Fails open: an unread `/api/config/site` must not hide Memory while
    // Library, Practice, and BigO City (learn / plans, fail-open) stay put.
    // The operator switch still works when the value is readable; learner room
    // routes still 503 when the flag is off.
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  memory_alphabet: flag({
    label: 'Memory alphabet',
    description:
      'The peg-alphabet page — one chosen picture per digit and letter — and its Memory-pill companion.',
    // Client-enforced, fail-open. The hub is a crawlable product page
    // (`learn-memory-alphabet` in seo/routes.ts).
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  mind_maps: flag({
    label: 'Mind maps',
    description: 'Topic mind-map deck and its discovery entry points.',
    // Ships on. Client-enforced and fail-open. The hub is a crawlable product
    // page (`learn-mind-maps` in seo/routes.ts). It shipped on from 306000f12
    // until 9afe8bdea flipped this one line inside an unrelated draft-
    // persistence refactor; `check:flag-invariants` now holds the pair.
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  tech: flag({
    label: 'Tech Encyclopedia',
    description: 'Searchable technical-skills encyclopedia and skill deep links.',
    defaultOn: false,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'preview',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  certifications: flag({
    label: 'Certification tracks',
    description: 'Certification standing, claim, and award-sharing surfaces.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  pattern_verse: flag({
    label: 'BigO City cast',
    description: 'Pattern Verse character district and its direct route.',
    // Public: the page is advertised in sitemap.xml / robots.txt / llms.txt, so
    // it has to answer. `seo/routes.ts` gates that row on this flag,
    // `routes.seoFlags.test.ts` fails the build if the two ever disagree, and
    // the generated contract keeps the Go catalog's default from disagreeing.
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  articles: flag({
    label: 'Articles Studio',
    description:
      'Research-backed articles on memory, spatial learning, study methods, and neural network history.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  memory_language: flag({
    label: 'BigO City memory language',
    description:
      'Memory-language field grammar, its chapter pages, and the City Decoder quiz dialog.',
    // Crawlable (`learn-memory-language` and its chapter family in
    // seo/routes.ts), so it fails open like every other advertised surface.
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  scratch: flag({
    label: 'My Scratch',
    description:
      'The My Scratch page, the Quick Scratch drawer, and every launcher that opens them.',
    // Client-only: the pinned note and marks ride `/api/notes` and
    // `/api/bookmarks`, which other surfaces read too, so the API stays on `learn`.
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  learning_analytics: flag({
    label: 'Learning analytics',
    description: 'Analytics & Mastery page: decay curves, skill radars, and activity telemetry.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  rooms_studio: flag({
    label: '3D Rooms Studio',
    description: 'The 3D Rooms Studio page and the room entries that open it from a board.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  study_canvas: flag({
    label: 'Problem study canvas',
    description:
      'Per-problem study canvas, the buttons that open it, and PUT /api/problem-canvases.',
    defaultOn: true,
    group: 'learning',
    // The canvas renders inside the interview board route (`/interview?canvas=`),
    // so it cannot outlive that board's own switch.
    dependencies: ['learn', 'interview_canvas'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  scribble_explainers: flag({
    label: 'Scribble explainers',
    description: 'Hand-drawn doodle walkthroughs of problem solutions and their board cards.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  animation_replay: flag({
    label: 'Animation replay',
    description: 'The problem animation replay dialog and the buttons that open it.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  similar_problems: flag({
    label: 'Similar problems',
    description:
      "The similar-problems dialog on problem pages and the board's offers to add similar problems.",
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  problem_marks: flag({
    label: 'Problem marks',
    description:
      'Save (bookmark) and tag buttons on problems, and the marks lists built from them.',
    // Client-only: stored marks keep syncing so nothing a learner saved is lost
    // while the buttons are hidden.
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  content_reactions: flag({
    label: 'Content reactions',
    description: 'Reaction bars on animations, illustrations, and dojo games.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  typealong: flag({
    label: 'Type-along',
    description: 'Guided type-along mode in lessons and Run Studio. Code snippets stay readable.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  credentials: flag({
    label: 'Credential issuing',
    description:
      'Issuing problem and track credentials (POST /api/credentials). Verification and revocation stay open.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  coaching: flag({
    label: 'Coaching & assignments',
    description: 'Educator assignments and evidence sharing in the profile, and their API.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  learn_tour: flag({
    label: 'Learn walkthrough',
    description:
      'First-run Learn walkthrough, per-screen page tours, and their "Replay walkthrough" / "Tour this page" Help rows.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  interview_setup: flag({
    label: 'Interview target setup',
    description: 'Target-interview setup dialog, its auto-open on Learn, and the header chip.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  dojo: flag({
    label: 'Dojo',
    description: 'Arcade-style keyboard and pattern drills.',
    defaultOn: true,
    group: 'learning',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  mobile: flag({
    label: 'Mobile deck',
    description: 'Phone-first swipe and spaced-review deck.',
    defaultOn: false,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'preview',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    // Client-only chrome. Closed hid the swipe pill on an unread config for no
    // server-safety reason; the operator switch still works when the value is
    // readable. Ships off, so a cold outage still withholds it.
    failureMode: 'open',
    derived: false,
  }),
  notebook_skin: flag({
    label: 'Notebook lesson skin',
    description: 'Hand-drawn notebook presentation for lessons and problem books.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  memorization: flag({
    label: 'Spaced review',
    description: 'Review queues, due forecasts, and memorization sessions.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  debug_trace: flag({
    label: 'Debug tracing',
    description: 'Step-through trace recording in Run Studio and lesson runners.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  ai_coach: flag({
    label: 'Cloud AI coach',
    description: 'Master switch for AI coaching and BYOK integration settings, including admins.',
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  ai_coach_customers: flag({
    label: 'AI Coach customer access',
    description:
      "Lets non-admin customers use AI Coach and the post-solve interviewer review. Replies spend the plan's AI allowance, which Free does not include.",
    defaultOn: true,
    group: 'learning',
    dependencies: ['learn', 'ai_coach'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  run_attestation: flag({
    label: 'Trusted-run attestation',
    description: 'Profile-bound trusted judge evidence; the server capability must also be ready.',
    defaultOn: false,
    group: 'platform',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: true,
  }),
  feedback: flag({
    label: 'Feedback collection',
    description: 'Learner feedback launcher and submission surfaces.',
    defaultOn: true,
    group: 'platform',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  signups: flag({
    label: 'New sign-ups',
    description:
      'Creating accounts: password sign-up, first-time Google/GitHub/phone/wallet sign-in, and guest-to-member upgrades. Members always sign in.',
    // Pauses growth, never access: existing members keep signing in and linking
    // providers, and anonymous guest sessions stay open because every visitor
    // gets one at boot. Fails open so an unread config never closes the door.
    defaultOn: true,
    group: 'platform',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'suite',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  code_runner: flag({
    label: 'Code execution',
    description:
      'Run and debug in Run Studio, lessons, scratch, and boards, and the sandbox run tokens they need.',
    // Not `code_execution`: that is the billing entitlement that sells runs.
    // This sits above it — off means nobody runs code, subscriber or not.
    // Fails open: an unread config must not stop every Run button while the
    // API's own run-token check (which reads the stored value) still decides.
    defaultOn: true,
    group: 'platform',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  global_search: flag({
    label: 'Global search',
    description: 'The ⌘K search palette, its keyboard shortcut, and its open buttons.',
    defaultOn: true,
    group: 'platform',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  narration: flag({
    label: 'Narration',
    description: 'Browser text-to-speech in the workspace, memory rooms, and story studio.',
    defaultOn: true,
    group: 'platform',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  token_unlocks: flag({
    label: 'Token unlocks',
    description:
      'Spending wallet tokens to unlock content (POST /api/learning/tokens/spend). Balances stay readable.',
    // Freezes spending, not holdings: the balance read stays open so nobody
    // loses sight of what they own while unlocks are paused.
    defaultOn: true,
    group: 'commerce',
    dependencies: ['learn'],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'open',
    derived: false,
  }),
  referrals: flag({
    label: 'Referrals',
    description: 'Referral card in the profile and the referral claim made at sign-up.',
    defaultOn: true,
    group: 'commerce',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  experiments: flag({
    label: 'Experiments Lab',
    description: 'Internal sandbox canvases compiled into development builds only.',
    defaultOn: false,
    group: 'labs',
    dependencies: [],
    lifecycle: 'development',
    buildAvailability: 'development',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'closed',
    derived: false,
  }),
  animation_hub: flag({
    label: 'Animation Hub',
    description:
      'Admin-only gallery, preview, and editor for the in-repo animation packages. Hidden from learners even when on.',
    defaultOn: true,
    group: 'labs',
    dependencies: ['learn'],
    lifecycle: 'development',
    buildAvailability: 'development',
    app: 'learn',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
  erp: flag({
    label: 'Linear ERP',
    description:
      'Unified multi-tenant ERP platform (/api/v1/*, /api/platform/*, ERP Workspaces Hub, and domain modules); the embedded ERP runtime must also be mounted.',
    defaultOn: false,
    group: 'platform',
    dependencies: [],
    lifecycle: 'ga',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: true,
  }),
  erp_self_serve_workspaces: flag({
    label: 'ERP self-service workspaces',
    description:
      'Allow verified signed-in members to provision a new ERP tenant workspace directly from Linear Learn.',
    defaultOn: false,
    group: 'platform',
    dependencies: ['erp'],
    lifecycle: 'preview',
    buildAvailability: 'all',
    app: 'learn',
    enforcement: 'client_server',
    failureMode: 'closed',
    derived: false,
  }),
  games: flag({
    label: 'Games arcade',
    description: 'Games product availability; gates the arcade (/games) and the games API.',
    defaultOn: true,
    group: 'external',
    dependencies: [],
    lifecycle: 'external',
    buildAvailability: 'all',
    app: 'games',
    enforcement: 'client',
    failureMode: 'open',
    derived: false,
  }),
} as const;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

export type FeatureFlagDefinition = {
  [K in FeatureFlagKey]: (typeof FEATURE_FLAGS)[K] & { key: K };
}[FeatureFlagKey];

export const FEATURE_FLAG_KEYS = Object.keys(FEATURE_FLAGS) as FeatureFlagKey[];

// `dependencies` has to stay `readonly string[]` for `as const` to infer the
// literal keys, so a typo type-checks. Left alone it surfaces as a TypeError
// deep inside a React render (`FEATURE_FLAGS['scenez'].buildAvailability`) — a
// white screen on every gated surface — or as an opaque crash in a generator.
// Checking at module load turns that into one named line, at the first import,
// in every test, build and script alike.
for (const key of FEATURE_FLAG_KEYS) {
  for (const dependency of FEATURE_FLAGS[key].dependencies) {
    if (!hasOwn(FEATURE_FLAGS, dependency)) {
      throw new Error(
        `Feature flag "${key}" depends on "${dependency}", which is not a registered flag.`,
      );
    }
  }
}

export const FEATURE_FLAG_CATALOG: readonly FeatureFlagDefinition[] = FEATURE_FLAG_KEYS.map(
  (key) => ({ key, ...FEATURE_FLAGS[key] }) as FeatureFlagDefinition,
);

export const DEFAULT_FEATURE_FLAGS = Object.fromEntries(
  FEATURE_FLAG_KEYS.map((key) => [key, FEATURE_FLAGS[key].defaultOn]),
) as Record<FeatureFlagKey, boolean>;

export const FEATURE_FLAG_GROUP_LABELS: Readonly<Record<FeatureFlagGroup, string>> = {
  core: 'Core product',
  learning: 'Learning tools',
  interviews: 'Interviews',
  jobs: 'Jobs',
  commerce: 'Commerce',
  platform: 'Platform controls',
  labs: 'Internal labs',
  external: 'External apps',
};

/** Every flag this one depends on, transitively, nearest first. */
export function featureFlagAncestors(key: FeatureFlagKey): FeatureFlagKey[] {
  const out: FeatureFlagKey[] = [];
  const walk = (current: FeatureFlagKey) => {
    for (const dependency of FEATURE_FLAGS[current].dependencies as readonly FeatureFlagKey[]) {
      if (out.includes(dependency)) continue;
      out.push(dependency);
      walk(dependency);
    }
  };
  walk(key);
  return out;
}

/** Every flag that would go dark if this one were turned off. */
export function featureFlagDescendants(key: FeatureFlagKey): FeatureFlagKey[] {
  return FEATURE_FLAG_KEYS.filter(
    (candidate) => candidate !== key && featureFlagAncestors(candidate).includes(key),
  );
}

type FeatureFlagDecisionState = 'enabled' | 'disabled' | 'blocked' | 'unavailable';
type FeatureFlagDecisionSource = 'stored' | 'default' | 'dependency' | 'build' | 'failsafe';

export type FeatureFlagDecision = {
  key: FeatureFlagKey;
  enabled: boolean;
  state: FeatureFlagDecisionState;
  source: FeatureFlagDecisionSource;
  configuredValue: boolean;
  blockedBy: readonly FeatureFlagKey[];
  reason: string;
};

export type FeatureFlagEvaluationOptions = {
  /** Test/build override; defaults to Vite's current build mode. */
  development?: boolean;
  /**
   * False once the site config has settled WITHOUT a server answer. Fail-closed
   * flags then resolve off, mirroring what the Go service does when its override
   * store is unreadable. Defaults to true so a missing signal never darkens a
   * surface — the pre-settled window must keep failing open or every gated
   * subtree flickers on first paint.
   */
  configTrusted?: boolean;
};

/**
 * The registry default is the ONLY fallback.
 *
 * A per-call-site override used to be accepted here, and it quietly became a
 * second source of truth: `debug_trace` shipped `defaultOn: true` while both of
 * its call sites asked for `false`. Inert, because the merge materialises every
 * key — but one merge change away from a surface that ships on and renders off.
 */
function flagValue(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
): { value: boolean; source: 'stored' | 'default' } {
  const value = config.featureFlags?.[key];
  if (typeof value === 'boolean') return { value, source: 'stored' };
  return { value: FEATURE_FLAGS[key].defaultOn, source: 'default' };
}

export { getExtendedFeatureFlags } from './featureFlags/extensions';

/**
 * Reads an extension feature flag, or the switch of a core module (`jobs`,
 * `billing`, …) so a pack that requires one turns off with it. Any other key
 * reads as off. Pass the site config's `configTrusted` so a fail-closed core
 * switch reads off exactly when its own routes do.
 */
export function isExtendedFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: string,
  options?: FeatureFlagEvaluationOptions,
): boolean {
  if (isCoreModuleFlag(key)) return isFeatureFlagEnabled(config, key, options);
  return isPackFeatureFlagEnabled(config, key);
}

/** Resolve build availability, dependencies, and the stored/default value together. */
export function featureFlagDecision(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
  options: FeatureFlagEvaluationOptions = {},
): FeatureFlagDecision {
  const definition = FEATURE_FLAGS[key];
  const development = options.development ?? import.meta.env.DEV;
  const configTrusted = options.configTrusted ?? true;
  const configured = flagValue(config, key);

  if (definition.buildAvailability === 'development' && !development) {
    return {
      key,
      enabled: false,
      state: 'unavailable',
      source: 'build',
      configuredValue: configured.value,
      blockedBy: [],
      reason: 'Not included in this production build.',
    };
  }

  // Before dependencies, so a fail-closed parent reports its own reason rather
  // than leaving a child to blame a dependency that is only off by failsafe.
  if (!configTrusted && definition.failureMode === 'closed') {
    return {
      key,
      enabled: false,
      state: 'disabled',
      source: 'failsafe',
      configuredValue: configured.value,
      blockedBy: [],
      reason: 'Site configuration is unavailable and this surface fails closed.',
    };
  }

  const blockedBy = definition.dependencies.filter(
    (dependency) =>
      !featureFlagDecision(config, dependency as FeatureFlagKey, { development, configTrusted })
        .enabled,
  ) as FeatureFlagKey[];
  if (blockedBy.length > 0) {
    return {
      key,
      enabled: false,
      state: 'blocked',
      source: 'dependency',
      configuredValue: configured.value,
      blockedBy,
      reason: `Requires ${blockedBy.map((dependency) => FEATURE_FLAGS[dependency].label).join(', ')}.`,
    };
  }

  return {
    key,
    enabled: configured.value,
    state: configured.value ? 'enabled' : 'disabled',
    source: configured.source,
    configuredValue: configured.value,
    blockedBy: [],
    reason: configured.value
      ? configured.source === 'stored'
        ? 'Enabled by stored configuration.'
        : 'Enabled by the shipped default.'
      : configured.source === 'stored'
        ? 'Disabled by stored configuration.'
        : 'Disabled by the shipped default.',
  };
}

/**
 * Answers per flag map. `useFeatureFlag` asks on every render at dozens of call
 * sites, and each ask walked the dependency tree and built decision objects and
 * reason strings, while the answer only moves when the site config does — and a
 * config change arrives as a new `featureFlags` object, never an in-place edit.
 */
const enabledMemo = new WeakMap<object, Map<string, boolean>>();

export function isFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
  options?: FeatureFlagEvaluationOptions,
): boolean {
  const flags = config.featureFlags;
  if (!flags) return featureFlagDecision(config, key, options).enabled;
  const development = options?.development ?? import.meta.env.DEV;
  const configTrusted = options?.configTrusted ?? true;
  const memoKey = `${key}|${development ? 1 : 0}${configTrusted ? 1 : 0}`;
  let answers = enabledMemo.get(flags);
  const hit = answers?.get(memoKey);
  if (hit !== undefined) return hit;
  const enabled = featureFlagDecision(config, key, { development, configTrusted }).enabled;
  if (!answers) enabledMemo.set(flags, (answers = new Map()));
  answers.set(memoKey, enabled);
  return enabled;
}
