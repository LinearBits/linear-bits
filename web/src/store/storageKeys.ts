/**
 * Single source of truth for every localStorage key in the app.
 *
 * Never inline an `linear-pad:` string anywhere else — declare it here so we keep
 * one collision-free namespace and can audit the entire persisted surface in one
 * place. Changing an existing value silently wipes users' saved data, so treat the
 * string values below as a stable on-disk contract.
 */

import { INTERVIEW_PREP_STORAGE_KEY } from '@/lib/interview/interviewLaunch';
import {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY,
} from '@/lib/memory/memoryLanguageStorageKeys';

const NS = 'linear-pad';
const keyPart = (part: string | number): string => {
  if (typeof part === 'number') return Number.isFinite(part) ? String(Math.round(part)) : '0';
  return part.trim().replace(/\s+/g, '-');
};
const k = (...parts: (string | number)[]): string => [NS, ...parts.map(keyPart)].join(':');
const VIM_DOJO_PROGRESS_KEY = k('vim-dojo');

export const STORAGE_KEYS = {
  // store / persistence
  PROJECTS: k('projects'),
  PROGRESS: k('progress'),
  ACTIVITY: k('activity'),
  READINGS: k('readings'),
  ASSESSMENTS: k('assessments'),
  PREP_PLAN_ACTIVE: k('prep-plan-active'),
  PREP_PLAN_ACTIVE_FOR_ACCOUNT: (accountId: string) => k('prep-plan-active', accountId),
  REVIEW_SESSION: k('review-session'),
  MULTI_SCRATCH_STORE: k('multi-scratch-store'),
  MULTI_SCRATCH_ACTIVE: k('multi-scratch-active'),
  MULTI_SCRATCH_SPLIT: k('multi-scratch-split'),
  MULTI_SCRATCH_COLUMNS: k('multi-scratch-columns'),
  MULTI_SCRATCH_COLUMN_WIDTHS: k('multi-scratch-column-widths'),
  MULTI_SCRATCH_STUDIO_FOCUS: k('multi-scratch-studio-focus'),
  MULTI_SCRATCH_SCOPED: (scope: string, part: string) => k('multi-scratch', scope, part),
  MULTI_SCRATCH_LEGACY_CLAIMED: k('multi-scratch-legacy-claimed'),
  /** Whether a scratch workspace docks its navigator (`page` or `dialog`); a viewer preference. */
  SCRATCH_NAVIGATOR: (variant: string) => k('scratch-navigator', variant),
  /**
   * sessionStorage flag set right before an OAuth redirect that started from a
   * guest session — a full-page nav loses the in-memory "was anonymous" flag,
   * so this durably tells the post-redirect boot to still run guest→account
   * migration instead of treating the return as a cold signed-in load.
   */
  PENDING_GUEST_MIGRATE: k('pending-guest-migrate'),
  /**
   * The account that last signed in from a guest session on this browser, and
   * which product migrators (Jobs) already moved their guest data into it. A
   * product whose code loads later (the user opens Jobs another day) migrates
   * only for this account, never for whoever happens to be signed in.
   */
  GUEST_PRODUCT_CLAIM: k('guest-product-claim'),
  /**
   * Oversized unload flushes that could not use keepalive — replayed on the next
   * sync, but only by the account that stashed them (each row records its owner),
   * and wiped with the rest of that account's local state at sign-out.
   */
  PENDING_UNLOAD_FLUSHES: k('pending-unload-flushes'),
  /** One-shot Idempotency-Key for the current guest→account import POST. */
  GUEST_IMPORT_IDEMPOTENCY: k('guest-import-idempotency'),
  /** A guest's checkpoint answers, replayed through the grader after sign-in. */
  GUEST_CHECKPOINT_ANSWERS: k('guest-checkpoint-answers'),
  /** Public recall → signup → judged-run continuation for this browser tab. */
  PENDING_PUBLIC_PROBLEM_ACTIVATION: k('pending-public-problem-activation'),
  /** Public preview recall answer, retained until the account handoff captures it. */
  PUBLIC_PROBLEM_RECALL: (itemId: string) => `linear-pad.public-recall.v1.${keyPart(itemId)}`,
  /**
   * A real account signed out on a route that never mounted the sync hooks, so
   * the account-data cleanup could not run. Consumed (and the cleanup executed)
   * by the next useLearningSync mount. localStorage, not sessionStorage — the
   * stale account state itself survives the tab, so the marker must too.
   */
  PENDING_ACCOUNT_CLEANUP: k('pending-account-cleanup'),
  /**
   * Profile id of the signed-in account that wrote the local-only learning data
   * on this browser (a Free session). A guest→account import skips it for any
   * other account. See `localLearningOwner.ts`.
   */
  LOCAL_LEARNING_OWNER: k('local-learning-owner'),
  /**
   * Accounts that chose to keep their learning on this device instead of
   * saving it to the account (a Pro choice; Free is device-only regardless).
   * A device preference, so it survives sign-out. See `learningStoragePrefs.ts`.
   */
  LEARNING_STORAGE_MODE: k('learning-storage-mode'),
  /** Validated paid-plan choice retained across a full-page OAuth round trip. */
  PENDING_PLAN_CHECKOUT: k('pending-plan-checkout'),
  /** Low-cardinality plan checkout context retained until purchase confirmation. */
  PENDING_PLAN_PURCHASE: k('pending-plan-purchase'),
  /** Locked Learn destination restored only after an authoritative paid-plan refresh. */
  PENDING_PREMIUM_ACTION: k('pending-premium-action'),
  /** sessionStorage: the company order typed before signing in or going to Stripe. */
  PENDING_COMPANY_ORDER: k('pending-company-order'),
  /**
   * Which provider button started an OAuth redirect. The callback only says
   * that sign-in succeeded, so without this the sign_up/sign_in event that
   * comes back has no `method` to report.
   */
  PENDING_OAUTH_METHOD: k('pending-oauth-method'),
  /**
   * sessionStorage latch set when the server reports a brand-new account, read
   * once by the app chrome to say what the free account now holds. A session
   * key on purpose: the welcome belongs to the tab that signed up, and an OAuth
   * round trip returns to that same tab.
   */
  PENDING_WALLET_WELCOME: k('pending-wallet-welcome'),
  /**
   * Which wallet notices (low / critical / empty) one account dismissed, and in
   * which token period. Per account so a shared browser never silences the next
   * learner; per period so next month's first low balance is said again.
   */
  WALLET_NUDGE: (accountId: string) => k('wallet-nudge', accountId),
  /**
   * Learning-event offline queue, scoped by profile id (signed-in or guest) so
   * events never leak across accounts on a shared browser.
   */
  LEARNING_EVENTS: (scope: string) => k('learning-events', scope),
  /** Poison 4xx batches parked out of the hot retry loop. */
  LEARNING_EVENTS_QUARANTINE: (scope: string) => k('learning-events-quarantine', scope),

  // store / canvas-layout
  LAYOUTS: k('layouts'),
  CANVAS_PREFS: k('canvas-prefs'),

  // store / workspace
  DEFAULTS: k('defaults'),
  LAST_ITEM: k('last-item'),
  /** Focus timer in the global header: preset, deadline and paused remainder. */
  FOCUS_TIMER: k('focus-timer'),
  /** Library row density for this tab (`compact` | `comfortable`). sessionStorage. */
  STUDIO_GALLERY_DENSITY: k('studio-gallery-density'),
  /** Last five committed library searches for this tab. sessionStorage. */
  STUDIO_GALLERY_RECENT_QUERIES: k('studio-gallery-recent-queries'),
  /**
   * Library table view for this tab — filters, sort, page, search and the row
   * last opened — so a trip into a problem comes back to the same place.
   * sessionStorage.
   */
  STUDIO_LIBRARY_VIEW: k('studio-library-view'),
  /** Active problem sequence from library gallery view for synced problem pagination. sessionStorage. */
  STUDIO_GALLERY_PAGER_SESSION: k('studio-gallery-pager-session'),
  /** Filter rail collapsed state for gallery view. sessionStorage. */
  STUDIO_GALLERY_RAIL_COLLAPSED: k('studio-gallery-rail-collapsed'),

  // store / user-prefs
  /** Global navigation sidebar: behavior mode + expanded-section state. */
  APP_SIDEBAR: k('app-sidebar'),
  /**
   * Open tabs in the shell tab strip: ordered list of `{ key, url, title, pinned }`.
   * The active tab is derived from the address bar, never stored, so two browser
   * windows can share this list without fighting over the selection.
   */
  APP_TABS: k('app-tabs'),
  /**
   * Tab-strip group chrome: `{ collapsedIds }` for the category groups the
   * learner collapsed. Kept apart from the tab list because group membership is
   * derived from the catalog, so only the collapse state is worth persisting.
   */
  APP_TAB_GROUP_UI: k('app-tab-group-ui'),
  /**
   * When true, open tabs live in sessionStorage so closing the browser tab
   * clears them. When false, tabs restore from localStorage across visits.
   */
  APP_TABS_CLEAR_ON_QUIT: k('app-tabs-clear-on-quit'),
  EDITOR_PREFS: k('editor-prefs'),
  /** Which My Learning drawers the learner left open. Chrome, not learning data. */
  LEARN_DECK: k('learn-deck'),
  PROGRAMMING_LANGUAGE: k('programming-language'),
  OVERVIEW_LAYOUT: k('overview-layout'),
  /** Problem overview aside: widget deck order + hidden ids. */
  ASIDE_WIDGETS: k('aside-widgets'),
  /** Offline-first personal + scene memory cards, keyed by problem id. */
  PROBLEM_MEMORY_CARDS: k('problem-memory-cards'),
  ASSEMBLE_LAYOUT: k('assemble-layout'),
  OVERVIEW_VIEW: (itemId: string) => k('overview-view', itemId),
  // Variant identity (`language:method`); a list index shifted with the catalog.
  CODE_PHASE: (itemId: string, variant: string | number) => k('code-phase', itemId, variant),
  REASSEMBLE_PROGRESS: (itemId: string, variant: string | number) =>
    k('reassemble-progress', itemId, variant),
  RECALL_RATED: (itemId: string, langIdx: number) => k('recall-rated', itemId, langIdx),
  TYPEALONG_BEST: (itemId: string, variant: string | number) =>
    k('typealong-best', itemId, variant),
  TYPEALONG_HISTORY: (itemId: string, variant: string | number) =>
    k('typealong-history', itemId, variant),
  /** Type-along practice record: run counts, per-line reps, resume line. */
  TYPEALONG_PRACTICE: (itemId: string, variant: string | number) =>
    k('typealong-practice', itemId, variant),
  TYPEALONG_PREFS: k('typealong-prefs'),
  /** Type-along: global per-character miss tally, powering the Weak-Key coach. */
  TYPEALONG_WEAKKEYS: k('typealong-weakkeys'),
  /** Problem brief: guided reading mode (scratch-circle key words). */
  BRIEF_GUIDED_MODE: k('brief-guided-mode'),
  /** Problem brief: learner-circled word token indexes, per item. */
  BRIEF_GUIDED_MARKS: (itemId: string) => k('brief-guided-marks', itemId),
  /** Problem brief: one-time Guided first-enable hint dismissed. */
  BRIEF_GUIDED_HINT_SEEN: k('brief-guided-hint-seen'),
  /** Problem overview book: paper theme + type size (Apple Books–style). */
  BOOK_APPEARANCE: k('book-appearance'),
  /** Code Echoes: which cross-problem pattern groups the learner has discovered. */
  ECHO_CONNECTIONS: k('echo-connections'),
  /** Scene Book: which memory scene the learner picked, per problem. */
  SCENE_CHOICES: k('scene-choices'),
  /** Scene Book: learner reactions and pinned default scenes, synced via /api/memory-scene-preferences. */
  SCENE_PREFERENCES: k('scene-preferences'),
  /** Scene Book: whether the notes column is rolled up so the art leads. */
  SCENE_NOTES_ROLLED: k('scene-notes-rolled'),
  /** Course-map memory-room intro: absolute 24-hour snooze deadline, per topic. */
  DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL: (courseId: string) =>
    k('data-structure-topic-intro-hidden-until', courseId),
  /**
   * Memory rooms: which room's painting the learner picked, per item.
   * Local mirror of the synced `/api/memory-room-choices` set.
   */
  MEMORY_ROOM_CHOICES: k('memory-room-choices'),
  /** Memory room: absolute 24-hour snooze deadline, per item. */
  MEMORY_ROOM_HIDDEN_UNTIL: (itemId: string) => k('memory-room-hidden-until', itemId),
  /**
   * City Decoder auto-open snooze: local calendar date (YYYY-MM-DD) the
   * learner asked not to see the dialog. Only hosts that opt into the
   * arrival prompt consult this. Cleared the next calendar day.
   */
  MEMORY_LANGUAGE_QUIZ_HIDDEN_ON: MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY,
  MEMORY_LANGUAGE_PROGRESS: MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  /** Memory Rooms house: the door (item id) the last visit ended at, for bare-visit resume. */
  MEMORY_ROOMS_LAST_DOOR: k('memory-rooms', 'last-door'),
  /** Memory room recall log: verdicts from past rebuild-from-memory attempts. */
  MEMORY_ROOM_RECALL_LOG: k('memory-room', 'recall-log', 'v1'),
  /**
   * Memory room drill scores: place-the-dots, confusion pairs, and blitz
   * sweeps. One store for all three — they are the same kind of evidence
   * (a timed attempt with a result), and splitting them would mean three
   * quota budgets to reason about instead of one.
   */
  MEMORY_ROOM_DRILL_SCORES: k('memory-room', 'drills', 'v1'),
  /** Memory room: the learner's own mnemonic for a room, per item. */
  MEMORY_ROOM_NOTES: k('memory-room', 'notes', 'v1'),
  /**
   * Memory room study sync ledger: tombstones for cleared notes and withdrawn
   * recall attempts, so a delete survives the next pull from the account.
   */
  MEMORY_ROOM_STUDY_SYNC: k('memory-room', 'study-sync', 'v1'),
  /** Memory room study: read the room sentence aloud while walking it. */
  MEMORY_ROOM_NARRATE: k('memory-room', 'narrate'),
  /** Memory Rooms house: the slice of the house the pager currently walks. */
  MEMORY_ROOM_WALK_SCOPE: k('memory-room', 'walk-scope', 'v1'),
  /** Rooms studio: density, guide layout, and which helper panels show. Device pref. */
  ROOMS_STUDIO_VIEW: k('rooms-studio-view'),
  /** Memory Rooms house: tonight's planned walk, as item ids plus a cursor. */
  MEMORY_ROOM_SESSION_PLAN: k('memory-room', 'session-plan', 'v1'),
  /** Memory Rooms jump palette: the doors most recently jumped to. */
  MEMORY_ROOMS_JUMP_RECENTS: k('memory-rooms', 'jump-recents', 'v1'),
  /** Memory Rooms console: the cipher signs met so far, as art keys per item. */
  MEMORY_ROOMS_SIGNS_MET: k('memory-rooms', 'signs-met', 'v1'),
  /** Memory Rooms console: whether the page's own letter keys (L, S) are on. */
  MEMORY_ROOMS_LETTER_KEYS: k('memory-rooms', 'letter-keys'),
  /** Legacy Memory Alphabet choices, retained for explicit account import only. */
  MEMORY_ALPHABET_CHOICES: k('memory-alphabet', 'choices', 'v1'),
  MEMORY_ALPHABET_SIGN_IN_DRAFT: k('memory-alphabet', 'sign-in-draft', 'v1'),
  /** Memory alphabet: language used for learner-facing copy on this surface. */
  MEMORY_ALPHABET_LANGUAGE: k('memory-alphabet', 'language', 'v1'),
  /** Memory alphabet: where the learner parked the numbers/letters divider. */
  MEMORY_ALPHABET_SPLIT: k('memory-alphabet', 'split', 'v1'),
  /** Lesson Edit & Run dialog: global appearance + auto-run preferences. */
  LESSON_RUN_PREFS: k('lesson-run-prefs'),
  /** Lesson Edit & Run dialog: learner-edited stdin, per lesson item + language. */
  LESSON_RUN_STDIN: (itemId: string, variant: string | number) =>
    k('lesson-run-stdin', itemId, variant),
  /** Lesson Edit & Run dialog: recent run outcomes with the draft that produced them. */
  LESSON_RUN_HISTORY: (itemId: string, variant: string | number) =>
    k('lesson-run-history', itemId, variant),
  /** Lesson Edit & Run dialog: manual draft checkpoints the learner can restore. */
  LESSON_RUN_SNAPSHOTS: (itemId: string, variant: string | number) =>
    k('lesson-run-snapshots', itemId, variant),

  // shell / canvas
  STUDIO_TAB: k('studio-tab'),
  BUILD_TAB: k('build-tab'),
  /** Run-mode editor draft + test input (stdin), per problem + language variant. */
  RUN_DRAFT: (itemId: string, variant: string | number) => k('run-draft', itemId, variant),
  /** Recall-first Run buffer. Leftover RUN_DRAFT rows migrate onto this key. */
  RUN_RECALL_DRAFT: (itemId: string, variant: string | number) =>
    k('run-recall-draft', itemId, variant),
  /** Synced eligibility/invalidation record for one recall attempt. */
  RUN_RECALL_ATTEMPT: (itemId: string, variant: string | number) =>
    k('run-recall-attempt', itemId, variant),
  RUN_DRAFT_INDEPENDENT: (itemId: string, variant: string | number) =>
    k('run-draft-independent', itemId, variant),
  RUN_STDIN: (itemId: string, variant: string | number) => k('run-stdin', itemId, variant),
  /** Last explicitly chosen solution file for one problem. */
  CODE_VARIANT: (itemId: string) => k('code-variant', itemId),
  /** Global Run-editor language keyword/snippet autocomplete preference. */
  RUN_AUTOCOMPLETE: k('run-autocomplete'),
  /** Global Run-editor solution ghost-assist preference (practice Tab accepts). */
  RUN_GHOST: k('run-ghost'),
  /** Global Run-editor Vim preference; defaults off so Run remains immediately typeable. */
  RUN_VIM: k('run-vim'),
  /** Whether the Run stage's first-column problem brief is expanded. */
  RUN_PROBLEM_COLUMN: k('run-problem-column'),
  /** Run stage split positions, console placement and whether the console is open. */
  RUN_LAYOUT: k('run-layout'),
  /** Testcases the learner wrote and kept for one problem. */
  RUN_CASES: (itemId: string) => k('run-cases', itemId),
  /** Which assemble drill the Run stage's puzzle workspace opens on. */
  RUN_PUZZLE_DRILL: k('run-puzzle-drill'),
  /** Run studio: account-scoped recent outcomes; the old unscoped ring has no provable owner. */
  RUN_HISTORY: (ownerId: string, itemId: string, variant: string | number) =>
    k('run-history', ownerId, itemId, variant),
  STUDIO_JOURNEY: (itemId: string) => k('studio-journey', itemId),
  STUDIO_LAYOUT_UNLOCKED: k('studio-layout-unlocked'),
  DRAFT: (itemId: string, variant: string | number) => k('draft', itemId, variant),
  NOTES: (itemId: string) => k('notes', itemId),
  EDGE_CASES: (itemId: string) => k('edgecases', itemId),
  /** Consolidated notes + edge-case checklist sync blob (server round-trip). */
  LEARNER_NOTES: k('learner-notes'),
  /** Bookmarked catalog item ids (server round-trip). */
  LEARNER_BOOKMARKS: k('learner-bookmarks'),
  /** Learner-defined tags per catalog item (server round-trip). */
  LEARNER_PROBLEM_TAGS: k('learner-problem-tags'),
  /** Consolidated per-(item, variant) code-draft sync blob (server round-trip). */
  LEARNER_DRAFTS: k('learner-drafts'),
  /** Course enrollment progress (server round-trip). */
  LEARNER_ENROLLMENTS: k('learner-enrollments'),
  /** Best type-along progress per curriculum item (server round-trip). */
  TYPEALONG_PROGRESS: k('typealong-progress'),
  /**
   * Account sync for learner records that are born in the browser (scratch pads,
   * run history, type-along records). The engine key itself holds nothing; its
   * `:unpushed` marker, the record times and each account's last-synced baseline
   * hang off it.
   */
  SYNCED_RECORDS: (collection: string) => k('synced-records', collection),
  SYNCED_RECORDS_TIMES: (collection: string) => k('synced-records', collection, 'times'),
  SYNCED_RECORDS_BASELINE: (collection: string, owner: string) =>
    k('synced-records', collection, 'baseline', owner),
  SYNCED_RECORDS_DELETED: (collection: string, owner: string) =>
    k('synced-records', collection, 'deleted', owner),
  RUSH_BEST: (itemId: string, variant: string | number) => k('rush-best', itemId, variant),
  ASSEMBLE_GAME_BEST: (gameId: string, scope: string) => k('assemble-best', gameId, scope),

  // shell / mobile
  MOBILE_SESSION: k('mobile-session'),
  SRS_DECK: k('srs-deck'),
  INSTALL_PROMPT_DISMISSED: k('install-prompt-dismissed'),
  MOBILE_SWIPE_HINT_SEEN: k('mobile-swipe-hint-seen'),

  // shell / home
  SWIPE_QR_DISMISSED: k('swipe-qr-dismissed'),

  // shell / workspace
  COMMAND_PALETTE_RECENTS: k('command-palette-recents'),

  // shell / experiments
  MEMORIZE_ARRAY_STATE: k('memorize-array-state'),
  MEMORIZE_DP_STATE: k('memorize-dp-state'),
  MEMORY_HUB_STATE: (hubId: string) => k('memory-hub-state', hubId),
  CHESS_PUZZLE_STATE: k('chess-puzzle-state'),

  // shell / interview
  INTERVIEW_HOST_ROOM: k('interview-host-room'),
  /** Timed multi-problem mock assessment: session clock + problem picks. */
  MOCK_ASSESSMENT: k('mock-assessment'),
  // (legacy un-namespaced values — the stored strings are a stable on-disk
  // contract, so they move here verbatim rather than being re-namespaced)
  INTERVIEW_CONSOLE_CONFIG: 'interview-console-config-v1',
  INTERVIEW_STUDIO_LAUNCH: 'interview-studio-launch-v1',
  INTERVIEW_CONSOLE_TEMPLATES: 'interview-console-templates-v1',
  INTERVIEW_CONSOLE_DOCK: 'interview-console-dock-v1',
  /** Pinned interview sidebar channels and session tools. */
  INTERVIEW_SIDEBAR_PINS: k('interview-sidebar-pins'),
  INTERVIEW_CODE_DISPLAY: k('interview-code-display'),
  INTERVIEW_BOARD_SNAPSHOTS: 'interview-board-snapshots-v1',
  INTERVIEW_STUDIO_LAYOUT: 'interview-studio-layout',
  INTERVIEW_STUDIO_PREP_FOCUS: 'interview-studio-prep-focus',
  /**
   * sessionStorage copy of the interview invite token, so a refresh mid-interview
   * keeps the guest in the session. This tab only, removed when the guest leaves.
   */
  INTERVIEW_GUEST_INVITE_TOKEN: 'interview:guest-invite-token',
  /** sessionStorage room code the latched invite token was validated for (same lifetime). */
  INTERVIEW_GUEST_INVITE_ROOM: 'interview:guest-invite-room',
  /** sessionStorage copy of a "pin to the canvas" request waiting for a board to open. */
  PENDING_CANVAS_ADDITION: 'linear:pending_canvas_addition',
  /** sessionStorage first-candidate-join latch, keyed by room code. */
  INTERVIEW_CANDIDATE_JOINED: (room: string) => `interview:candidate-joined:${room}`,
  /**
   * sessionStorage copy of the host's live interview session (durable id,
   * settings, timer/lock runtime), keyed by room code, so a host tab reload
   * rejoins as the same session. This tab only, removed when the host leaves.
   */
  INTERVIEW_HOST_SESSION: (room: string) => `interview:host-session:${room}`,
  // Defined in lib (its consumer's layer — lib cannot import this registry);
  // re-exposed here so the audit surface stays complete.
  INTERVIEW_STUDIO_PREP: INTERVIEW_PREP_STORAGE_KEY,

  // shell / learn studio (legacy string values — keep stable for prefs)
  /** Learning Studio dock layout (left rail + right/bottom slots). */
  STUDIO_DOCK: 'learning-studio-dock-v2',
  /** Ephemeral learning-event session id (sessionStorage). */
  LEARNING_SESSION: 'linear-learn:learning-session:v1',
  /** Notebook-skin "Check your knowledge" quiz: best/last score per lesson id. */
  NOTEBOOK_QUIZ: (lessonId: string) => k('notebook-quiz', lessonId),

  // guest persistence (local-only until sign-in migration)
  GUEST_PREP_PLANS: k('guest-prep-plans'),
  GUEST_SYNC_REMINDER_DISMISSED: k('guest-sync-reminder-dismissed'),
  /** Cross-tab ping (timestamp) that the signed-in identity changed. */
  AUTH_CHANGED_PING: k('auth-changed-ping'),
  /**
   * `'1'` while the last verified session was a real (non-anonymous) account.
   * A layout hint only — read synchronously so signed-in chrome (the global
   * sidebar) does not flash out and back in on every cold load while
   * `/api/auth/me` is still in flight. Never trusted for access decisions.
   */
  AUTH_SIGNED_IN_HINT: k('auth-signed-in-hint'),
  /** Last verified account owning the shared browser's local learner stores. */
  AUTH_SIGNED_IN_OWNER: k('auth-signed-in-owner'),

  // learn dashboard
  /** Weekly problem target (number as string). */
  LEARN_WEEKLY_GOAL: k('learn-weekly-goal'),
  /** Learner-facing interview target and study cadence for the command center. */
  LEARN_PROFILE: k('learn-profile'),
  /** Per-account Coach opt-in (`1` / `0`); unset means on. */
  AI_COACH_OPT_IN_ACCOUNT: (accountId: string) => k('ai-coach-opt-in-account', accountId),
  /** Bounded, account-scoped anchors for saved Coach answers; no answer text. */
  AI_COACH_HIGHLIGHTS: (accountId: string) => k('ai-coach-highlights', accountId),
  AI_COACH_HISTORY_INVALIDATION: k('ai-coach-history-invalidation'),
  /** Account-scoped Resume Studio draft, ATS score, generated questions, and practice answers. */
  RESUME_STUDIO_STATE: (scope: string) => k('resume-studio-state', scope),
  /** First-run dashboard welcome card dismissed. */
  LEARN_WELCOME_DISMISSED: k('learn-welcome-dismissed'),
  /**
   * Interview setup dialog skipped for this account. Opening the chip still
   * shows it; auto-prompt after Pro confirmation does not.
   */
  INTERVIEW_SETUP_SKIPPED: (userId: string) => k('interview-setup-skipped', userId),
  /** Placement diagnostic: resume state, answers, and the terminal skip/complete flag. */
  PLACEMENT_DIAGNOSTIC: k('placement-diagnostic'),
  /** `/start` onboarding walk: answers, chosen room, furthest step, completion flag. */
  LEARN_ONBOARDING: k('learn-onboarding'),
  /** "Try free room" asked for the welcome dock on Two Sum; consumed when the dock opens. */
  WELCOME_DOCK_REQUEST: k('welcome-dock-request'),
  /** Welcome dock on the free room: current step and whether it was finished or closed. */
  WELCOME_DOCK_STATE: k('welcome-dock-state'),
  /** In-app first-run walkthrough shown once per browser; set on finish OR skip. */
  LEARN_TOUR_SEEN: k('learn-tour-seen'),
  /** Screens whose page tour this browser has been shown (JSON list of surface ids). */
  LEARN_PAGE_TOURS_SEEN: k('learn-page-tours-seen'),
  /** "Don't show page tours": no automatic page tour on this browser. */
  LEARN_PAGE_TOURS_OFF: k('learn-page-tours-off'),

  /**
   * The `id` of the operator announcement the learner dismissed. A new
   * announcement carries a new id, so it is shown again.
   */
  ANNOUNCEMENT_DISMISSED: k('announcement-dismissed'),
  // consent
  /**
   * Cookie/analytics consent decision: `{ v: 1, analytics: boolean, ts: number }`.
   * The index.html consent bootstrap reads and writes this key before paint —
   * it has to decide whether to inject GTM before React exists — so the literal
   * string is duplicated there. Changing this value re-prompts every visitor.
   */
  CONSENT: k('consent'),
  /**
   * First-touch acquisition campaign (`deadline_v1` | …). Written by the
   * index.html bootstrap and `captureFirstTouchCampaign`; product analytics
   * and checkout read it. Changing the string orphans every attributed visit.
   */
  ACQUISITION: k('acquisition'),
  /**
   * Referral code from a `/start?ref=CODE` landing, held until the visitor
   * creates an account and `claimPendingReferral` redeems it. First touch only.
   */
  REFERRAL: k('referral'),
  /**
   * The signed-in member's own referral code, remembered when their invite
   * card loads so a click on their own share link is not counted as a visit.
   */
  REFERRAL_OWN: k('referral-own'),
  /**
   * sessionStorage: share codes whose landing visit was already reported this
   * browser session (`POST /api/referrals/visit` fires once per code).
   */
  REFERRAL_VISITS_SENT: k('referral-visits'),
  /**
   * Checkout promo code from a `?promo=CODE` link or an applied code:
   * `{ v: 1, code, ts }`, offered for seven days. Written by
   * `capturePromoCode`; cleared after a confirmed purchase or a refusal.
   */
  PROMO: k('promo'),

  // canvas debug / viz prefs
  /** When set to "1", DEV-only performance.mark around workflow frame rebuild. */
  CANVAS_PERF_MARKS: k('canvas-perf-marks'),
  /** When "1", show Δ chips for changed frame state keys. */
  HIGHLIGHT_FRAME_CHANGES: k('highlight-frame-changes'),
  /** Frame-anchored comments (pluginId + session). */
  FRAME_COMMENTS: (pluginId: string, sessionKey: string) =>
    k('frame-comments', pluginId, sessionKey),

  // shell / dojo (Dojo Hub — nested at /learn/dojo)
  VIM_PROGRESS: VIM_DOJO_PROGRESS_KEY,
  /**
   * The `game` segment keeps per-game progress structurally separate from the
   * fixed `dojo:*` settings below: without it a game whose id was `muted`,
   * `theme`, or `accent` would write its progress over that setting's key. Vim
   * retains its original key as a stable on-disk compatibility alias.
   */
  DOJO_PROGRESS: (gameId: string) =>
    gameId === 'vim' ? VIM_DOJO_PROGRESS_KEY : k('dojo', 'game', gameId),
  DOJO_MUTED: k('dojo', 'muted'),
  DOJO_THEME: k('dojo', 'theme'),
  DOJO_ACCENT: k('dojo', 'accent'),
  /** Dojo pattern duel personal best score, streak, accuracy and speed. */
  DOJO_DUEL_STATS: k('dojo', 'duel-stats', 'v1'),

  // Interview prep triage, mind-map mastery, and behavioral story bank
  /** Per-problem interview confidence triage (`solid` | `shaky` | `revisit` | `tricky-edge`) + gotcha cue. */
  PROBLEM_CONFIDENCE: k('problem-confidence', 'v1'),
  /** Persisted Mind Map recall completion and puzzle completion state. */
  MIND_MAP_PROGRESS: k('mind-map-progress', 'v1'),
  /** Personal STAR behavioral & technical leadership story bank in Scratch. */
  STAR_STORIES: k('star-stories', 'v1'),
} as const;

/** Namespace prefix for every persisted key. */
export const STORAGE_NS = NS;

/**
 * Key prefix covering Dojo progress and Dojo settings only.
 *
 * Dojo's "export / import / reset progress" controls must never widen to the
 * whole `linear-pad:` namespace: that namespace also holds notes, drafts, prep
 * plans, SRS state and interview mirrors, so a reset scoped to `NS` erases the
 * learner's entire local workspace.
 */
export const STORAGE_DOJO_PREFIX = `${k('dojo')}:`;

/** Dojo progress keys that predate the `dojo:` prefix. */
export const STORAGE_DOJO_EXTRA_PROGRESS_KEYS: readonly string[] = [STORAGE_KEYS.VIM_PROGRESS];

/**
 * Per-item type-along record prefixes (`…:typealong-best:<itemId>:<langIdx>`).
 *
 * Pro accounts sync these records (store/persistence/syncedRecords.ts); every
 * plan keeps a browser copy, so signing out has to set them aside or clear them
 * by prefix or the next account on a shared browser inherits them. Type-along
 * *preferences* are excluded on purpose — those ride the settings blob.
 */
export const STORAGE_TYPEALONG_RECORD_PREFIXES: readonly string[] = [
  `${k('typealong-best')}:`,
  `${k('typealong-history')}:`,
  `${k('typealong-practice')}:`,
];
