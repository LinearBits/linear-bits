import { ACQUISITION_CAMPAIGNS } from '@/lib/analytics/acquisitionCampaign';
import { ANALYTICS_SURFACES } from '@/lib/analytics/surfaces';
import { ANALYTICS_FEATURES } from './analyticsFeatures';
import type { AnalyticsEvent, AnalyticsLanguage, AnalyticsParams } from './track';

/**
 * Closed pattern vocabulary shared by analytics events and engagement payloads.
 */
export const ANALYTICS_PATTERN_VALUES = [
  'arrays',
  'backtracking',
  'bfs',
  'binary-search',
  'database',
  'design',
  'dp',
  'dynamic-programming',
  'graphs',
  'greedy',
  'hash-map',
  'hash-maps',
  'heaps',
  'intervals',
  'linked-lists',
  'math',
  'matrices',
  'prefix-sum',
  'sliding-window',
  'sorting',
  'stacks-queues',
  'streams-io',
  'strings',
  'trees',
  'tries',
  'two-pointers',
] as const;

/**
 * The Blindspot diagnostic's questions, by id. Closed, so an answer can be
 * counted per question without an open string parameter; the quiz types its
 * question ids with it, so a new question has to be added here.
 */
export const BLINDSPOT_QUESTION_IDS = [
  'two-pointers',
  'sliding-window',
  'monotonic-stack',
  'prefix-sum',
  'cycle-detection',
] as const;

/** A finished Blindspot run's correct answers: "0" up to the question count. */
const BLINDSPOT_SCORES = Array.from({ length: BLINDSPOT_QUESTION_IDS.length + 1 }, (_, n) =>
  String(n),
);

/** Jobs Market interactions: drill-downs into search, Learn links and filters. */
export const JOBS_MARKET_ACTIONS = [
  'pulse_window',
  'drilldown_role',
  'drilldown_company',
  'drilldown_skill',
  'drilldown_remote',
  'drilldown_pay',
  'learn_skill',
  'salary_role',
  'salary_jobs',
  'company_search',
  'company_roles',
  'company_prep',
  'company_profile',
] as const;

export const ALLOWED_PARAMS: Record<AnalyticsEvent, readonly (keyof AnalyticsParams)[]> = {
  auth_dialog_view: ['origin', 'tab'],
  billing_portal_open: ['plan'],
  blindspot_quiz_answer: ['question', 'outcome'],
  blindspot_quiz_complete: ['score'],
  checkout_start: ['plan', 'price_book', 'currency', 'campaign'],
  coding_signin_gate_complete: ['method', 'pattern', 'surface'],
  coding_signin_gate_view: ['pattern', 'surface'],
  dashboard_primary_cta_click: ['context', 'variant'],
  dashboard_recommendation_action: ['action', 'context', 'feedback'],
  first_run: ['language'],
  guest_to_account: ['method'],
  hero_cta_click: ['placement', 'variant', 'surface', 'campaign'],
  hero_demo_start: ['variant', 'surface'],
  hero_demo_verdict: ['outcome', 'variant', 'surface'],
  jobs_application_move: ['signed_in'],
  jobs_candidate_advance: [],
  jobs_candidate_message: [],
  jobs_candidate_reject: [],
  jobs_apply: ['signed_in'],
  jobs_follow_up: [],
  jobs_interview_book: ['signed_in'],
  jobs_job_open: ['signed_in'],
  jobs_job_save: ['signed_in'],
  jobs_market_action: ['market_action'],
  jobs_posting_publish: [],
  jobs_resume_export: ['signed_in'],
  jobs_resume_prepare: ['signed_in'],
  jobs_resume_tailor: ['signed_in'],
  jobs_resume_upload: ['signed_in'],
  jobs_saved_search_create: ['signed_in'],
  jobs_search: ['signed_in'],
  landed_job_pay_it_forward: [],
  learning_map_clicked: ['action'],
  lock_view: ['reason', 'feature', 'surface'],
  mock_assessment_clicked: ['signed_in'],
  mock_assessment_created: ['signed_in'],
  onboarding_room_complete: ['pattern', 'outcome', 'surface', 'campaign'],
  onboarding_skip: ['step', 'surface'],
  onboarding_step_view: ['step', 'goal', 'when', 'surface'],
  // `reason` on the whole-page wall too: since tokens, a paywall is not
  // automatically a subscription pitch — the same three asks apply — and a
  // funnel that can split `lock_view` but not `paywall_view` still cannot say
  // which denials a plan would have fixed.
  paywall_view: ['feature', 'reason'],
  problem_solved: ['language'],
  public_problem_view: ['pattern', 'surface'],
  public_recall_complete: ['pattern', 'outcome', 'surface'],
  public_recall_start: ['pattern', 'surface'],
  purchase: ['plan', 'surface', 'price_book', 'currency', 'campaign'],
  reminder_opt_in: ['surface'],
  run_quota_exhausted: ['origin'],
  review_session_complete: ['surface'],
  review_session_start: ['surface'],
  quota_wall_view: ['surface', 'signed_in'],
  referral_claim: ['surface', 'campaign'],
  screen_view: ['surface'],
  share_click: ['surface', 'channel'],
  sign_in: ['method'],
  sign_up: ['method', 'campaign'],
  token_spend: ['token_action'],
  upgrade_dialog_view: ['origin', 'feature'],
  wallet_nudge_click: ['level'],
  wallet_nudge_view: ['level'],
};

const ALLOWED_VALUES = {
  action: new Set([
    'dismissed',
    'feedback',
    'topic',
    'mock_interview',
    'encyclopedia',
    'roadmap',
    'flowchart',
  ]),
  context: new Set(['recommendation']),
  currency: new Set(['usd']),
  feature: new Set<string>(ANALYTICS_FEATURES),
  feedback: new Set(['helpful', 'not_helpful', 'too_easy', 'too_hard']),
  goal: new Set(['loop', 'first', 'sharp', 'curious']),
  language: new Set(['go', 'java', 'javascript', 'python', 'rust', 'typescript']),
  level: new Set(['welcome', 'low', 'critical', 'empty']),
  market_action: new Set(JOBS_MARKET_ACTIONS),
  method: new Set(['device', 'email', 'github', 'google', 'guest', 'password', 'phone', 'wallet']),
  origin: new Set([
    'assessment',
    'dashboard',
    'dojo',
    'header',
    'link',
    'lock',
    'nudge',
    'onboarding',
    'other',
    'pricing',
    'run',
    'wall',
  ]),
  outcome: new Set(['correct', 'wrong']),
  pattern: new Set(ANALYTICS_PATTERN_VALUES),
  question: new Set(BLINDSPOT_QUESTION_IDS),
  score: new Set(BLINDSPOT_SCORES),
  plan: new Set([
    'credits',
    'free',
    'pro',
    'pro:month',
    'pro:week',
    'pro:year',
    'pro_annual',
    'starter',
    'starter:month',
    'starter:week',
    'starter:year',
    'starter_annual',
  ]),
  placement: new Set(['hero', 'demo', 'final', 'pricing', 'toolkit', 'tracks']),
  price_book: new Set(['standard', 'access']),
  reason: new Set(['sign-in', 'token', 'plan']),
  signed_in: new Set(['yes', 'no']),
  step: new Set(['goal', 'when', 'pick', 'room', 'choose', 'done', 'account', 'upgrade']),
  surface: new Set(ANALYTICS_SURFACES),
  tab: new Set(['login', 'signup']),
  token_action: new Set(['problem_unlock', 'dojo_session', 'timed_assessment']),
  variant: new Set(['control', 'focused', 'problem-first', 'category-first']),
  when: new Set(['sprint', 'month', 'quarter', 'open']),
  // One closed list: the first-touch allowlist is the campaign vocabulary.
  campaign: new Set(ACQUISITION_CAMPAIGNS),
  channel: new Set([
    'native',
    'copy',
    'x',
    'linkedin',
    'facebook',
    'instagram_copy',
    'whatsapp',
    'email',
  ]),
} satisfies Record<keyof AnalyticsParams, ReadonlySet<string>>;

// GTM data layer variables retain earlier values unless each event clears keys
// that are absent from its own payload.
export const CLEARED_GTM_PARAMS = Object.fromEntries(
  Object.keys(ALLOWED_VALUES).map((key) => [key, undefined]),
);

export function sanitizeAnalyticsParams(
  event: AnalyticsEvent,
  params: AnalyticsParams,
): AnalyticsParams {
  const sanitized: AnalyticsParams = {};
  for (const key of ALLOWED_PARAMS[event]) {
    const value = params[key];
    const allowedValues = ALLOWED_VALUES[key] as ReadonlySet<string>;
    if (typeof value !== 'string' || !allowedValues.has(value)) continue;
    Object.assign(sanitized, { [key]: value });
  }
  return sanitized;
}

export function isAnalyticsLanguage(value: string): value is AnalyticsLanguage {
  return ALLOWED_VALUES.language.has(value);
}
