/**
 * The app's one product-analytics seam.
 *
 * Everything here is INERT until the visitor accepts analytics cookies: `track`
 * drops the event on the floor rather than buffering it, because a buffer that
 * flushes on a later "Accept" would retroactively measure someone who had not
 * yet agreed to be measured.
 *
 * Events go to `window.dataLayer`, which the consent bootstrap in index.html
 * defines before paint. Google Tag Manager always loads after denied Consent
 * Mode defaults, but typed product events and replay still fail closed here
 * until the visitor grants analytics storage.
 *
 * The push carries an `event` key on purpose: that is the only key GTM
 * evaluates Custom Event triggers against. `gtag('event', …)` would not do,
 * because the shim in index.html pushes an `arguments` object with no `event`
 * key and this page loads gtm.js rather than gtag.js.
 *
 * Payloads carry no free text, no identifiers and no URLs. Analytics answers
 * "did this step happen", and anything richer belongs in the product database
 * where it is covered by the privacy policy and deletable on request.
 */
import { analyticsAllowed } from '@/lib/consent/consentStore';
import {
  currentAcquisitionCampaign,
  type AcquisitionCampaign,
} from '@/lib/analytics/acquisitionCampaign';
import { capturePostHogEvent } from '@/lib/analytics/posthogClient';
import {
  getAnalyticsProviderConfig,
  isProviderDebugMode,
  isProviderEnabled,
  shouldDispatchToProvider,
} from '@/lib/analytics/runtimeConfig';
import { type AnalyticsSurface } from '@/lib/analytics/surfaces';
import { recordTelemetryEntry } from '@/lib/analytics/telemetryLog';
import {
  ALLOWED_PARAMS,
  ANALYTICS_PATTERN_VALUES,
  BLINDSPOT_QUESTION_IDS,
  CLEARED_GTM_PARAMS,
  JOBS_MARKET_ACTIONS,
  isAnalyticsLanguage,
  sanitizeAnalyticsParams,
} from '@/lib/analytics/trackSchema';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

export {
  ANALYTICS_PATTERN_VALUES,
  BLINDSPOT_QUESTION_IDS,
  isAnalyticsLanguage,
  sanitizeAnalyticsParams,
};

/**
 * The funnel, end to end. Keep this list closed and small — an open string
 * parameter turns into an unreviewable firehose of ad-hoc events. The GA4
 * Custom Event tag in GTM-TLLQ6NR3 forwards these names and their
 * approved parameters; Google Ads converts only explicitly configured events.
 */
export type AnalyticsEvent =
  /** A semantic app surface became active; never contains a raw URL. */
  | 'screen_view'
  /** Account created (any provider). */
  | 'sign_up'
  /** Signed in to an existing account. */
  | 'sign_in'
  /** Guest progress merged into a real account — the conversion moment. */
  | 'guest_to_account'
  /** First code run of a session: the activation signal. */
  | 'first_run'
  /** A problem newly latched a canonical passing run — earned, not clicked. */
  | 'problem_solved'
  /** A locked surface was shown to a free user. */
  | 'paywall_view'
  /**
   * A readable surface was shown with something on it withheld.
   *
   * Distinct from `paywall_view`, which is the whole-page gate: this one fires
   * where the visitor CAN read the page and the lock sits inside it. The two
   * measure opposite halves of the read tier — how often a wall still stops
   * someone, versus how often they get in and meet a lock — so folding them
   * into one name would make neither answerable.
   */
  | 'lock_view'
  /** An indexable public problem preview became visible. */
  | 'public_problem_view'
  /** A visitor began the public room retrieval exercise. */
  | 'public_recall_start'
  /** A visitor submitted the public room retrieval exercise. */
  | 'public_recall_complete'
  /** The judged-code sign-in boundary became visible. */
  | 'coding_signin_gate_view'
  /** Sign-in completed from the judged-code boundary. */
  | 'coding_signin_gate_complete'
  /** A saved spaced-review session began. */
  | 'review_session_start'
  /** A saved spaced-review session completed. */
  | 'review_session_complete'
  | 'learning_map_clicked'
  | 'mock_assessment_clicked'
  | 'mock_assessment_created'
  /**
   * Tokens bought a lasting unlock. The wallet's activation signal: an account
   * that never fires this has never met the meter, so no allowance size and no
   * out-of-tokens pitch can reach it.
   */
  | 'token_spend'
  /** A wallet notice was shown in the app chrome (`level` says which). */
  | 'wallet_nudge_view'
  /** The wallet notice's primary action was taken. */
  | 'wallet_nudge_click'
  /** The sign-in panel opened (`origin` says what asked for it). */
  | 'auth_dialog_view'
  /**
   * The upgrade dialog opened — the step between meeting a wall and
   * `checkout_start`, which used to be invisible.
   */
  | 'upgrade_dialog_view'
  /** Checkout session requested. */
  | 'checkout_start'
  /** Entitlements actually flipped after checkout — not merely the redirect. */
  | 'purchase'
  /** A learner switched learning reminders on (onboarding done step or the dashboard strip). */
  | 'reminder_opt_in'
  /** A Free member hit today's sandbox-run allowance and saw the plan prompt. */
  | 'run_quota_exhausted'
  /** Opened the Stripe billing portal, where cancellation happens. */
  | 'billing_portal_open'
  /** The recommendation strip's primary CTA was activated. */
  | 'dashboard_primary_cta_click'
  /** A low-cardinality recommendation dismissal or feedback action. */
  | 'dashboard_recommendation_action'
  /** A `/start` screen became active. */
  | 'onboarding_step_view'
  /** Header "Skip" left the walk for Learn. */
  | 'onboarding_skip'
  /** Room recall quiz answered (activation). */
  | 'onboarding_room_complete'
  /** Landing: a primary CTA into the first room was activated (`placement` says which). */
  | 'hero_cta_click'
  /** Landing: the retrieval demo engaged — the walk played in view, or the question opened. */
  | 'hero_demo_start'
  /** Landing: the demo's notes-away question was answered (`outcome`). */
  | 'hero_demo_verdict'
  /** A page's share control carried the link out (`channel` says how). */
  | 'share_click'
  /** A referral code was redeemed for a free week after sign-up. */
  | 'referral_claim'
  /** The Free run-quota wall was shown (`signed_in` splits guest from member). */
  | 'quota_wall_view'
  /** Blindspot quiz question answered (`question`, `outcome`). */
  | 'blindspot_quiz_answer'
  /** Blindspot quiz finished and scored (`score`). */
  | 'blindspot_quiz_complete'
  /** Post-offer pay-it-forward gifts sent. */
  | 'landed_job_pay_it_forward'
  /** Jobs Market: a Pulse, Salaries or Companies interaction (`market_action`). */
  | 'jobs_market_action'
  /** Jobs: a job search ran from the home search box or the search page. */
  | 'jobs_search'
  /** Jobs: a posting's detail view opened. */
  | 'jobs_job_open'
  /** Jobs: a posting was saved to the pipeline. */
  | 'jobs_job_save'
  /** Jobs: a search was saved (with or without alerts). */
  | 'jobs_saved_search_create'
  /** Jobs: an application was submitted or handed off. */
  | 'jobs_apply'
  /** Jobs: a résumé was uploaded. */
  | 'jobs_resume_upload'
  /** Jobs: a tailored version of a résumé was made for a job. */
  | 'jobs_resume_tailor'
  /** Jobs: a résumé was exported (PDF, DOCX or to storage). */
  | 'jobs_resume_export'
  /** Jobs: a résumé was turned into Learn practice (problems, questions, a mock). */
  | 'jobs_resume_prepare'
  /** Jobs: an interview was booked or scheduled. */
  | 'jobs_interview_book'
  /** Jobs: an employer published a posting. */
  | 'jobs_posting_publish'
  /** Hiring: an employer moved a candidate forward (screening, interview, offer, hired). */
  | 'jobs_candidate_advance'
  /** Hiring: an employer rejected a candidate. */
  | 'jobs_candidate_reject'
  /** Hiring: an employer messaged a candidate. */
  | 'jobs_candidate_message'
  /** Jobs: an application moved to another pipeline stage. */
  | 'jobs_application_move'
  /** Jobs: a follow-up reminder was scheduled on an application. */
  | 'jobs_follow_up';

export type AnalyticsLanguage = 'go' | 'java' | 'javascript' | 'python' | 'rust' | 'typescript';

import { type AnalyticsFeature } from './analyticsFeatures';

export type { AnalyticsFeature };

export type AnalyticsPlan =
  | 'credits'
  | 'free'
  | 'pro'
  | 'pro:month'
  | 'pro:week'
  | 'pro:year'
  | 'pro_annual'
  | 'starter'
  | 'starter:month'
  | 'starter:week'
  | 'starter:year'
  | 'starter_annual';

/**
 * Where a dialog was asked for, folded from the free-text `source` labels the
 * call sites carry. Closed on purpose: the labels themselves are unbounded.
 */
export type AnalyticsOrigin =
  | 'assessment'
  | 'dashboard'
  | 'dojo'
  | 'header'
  | 'link'
  | 'lock'
  | 'nudge'
  | 'onboarding'
  | 'other'
  | 'pricing'
  | 'run'
  | 'wall';

/** Onboarding screens: the welcome dock's steps, in the retired `/start` walk's ids (pace is `when`). */
type AnalyticsOnboardingStep = 'room' | 'when' | 'done';

type AnalyticsGoal = 'loop' | 'first' | 'sharp' | 'curious';
type AnalyticsWhen = 'sprint' | 'month' | 'quarter' | 'open';
export type AnalyticsPattern = (typeof ANALYTICS_PATTERN_VALUES)[number];

export type BlindspotQuestionId = (typeof BLINDSPOT_QUESTION_IDS)[number];

/** Low-cardinality context only — no ids, emails, titles, URLs or free text. */
export type AnalyticsParams = {
  action?:
    | 'dismissed'
    | 'feedback'
    | 'topic'
    | 'mock_interview'
    | 'encyclopedia'
    | 'roadmap'
    | 'flowchart';
  context?: 'recommendation';
  feedback?: 'helpful' | 'not_helpful' | 'too_easy' | 'too_hard';
  /** Which plan a billing event refers to, e.g. 'pro' / 'pro_annual'. */
  plan?: AnalyticsPlan;
  /** Regional billing book selected by the trusted edge. */
  price_book?: 'standard' | 'access';
  /** Base catalog currency; Stripe may present a supported local currency. */
  currency?: 'usd';
  /** Which sign-in provider, e.g. 'google' / 'password'. */
  method?: 'device' | 'email' | 'github' | 'google' | 'guest' | 'password' | 'phone' | 'wallet';
  /** Which gated feature triggered a paywall, e.g. 'problem_scenes'. */
  feature?: AnalyticsFeature;
  /** Which language a run used, e.g. 'go'. */
  language?: AnalyticsLanguage;
  surface?: AnalyticsSurface;
  /** Experiment arm: dashboard CTA (`control` | `focused`) or landing hero copy. */
  variant?: 'control' | 'focused' | 'problem-first' | 'category-first';
  /** Which landing CTA reached `/start#room`. */
  placement?: 'hero' | 'demo' | 'final' | 'pricing' | 'toolkit' | 'tracks';
  /** `/start` screen id, or the welcome dock step it maps to. */
  step?: AnalyticsOnboardingStep;
  /** Goal saved for the learner (set from the interview date on the finish). */
  goal?: AnalyticsGoal;
  /** Interview date chosen on the finish screen. */
  when?: AnalyticsWhen;
  /** Pattern walked in the room. */
  pattern?: AnalyticsPattern;
  /** Quiz outcome. */
  outcome?: 'correct' | 'wrong';
  /** Which Blindspot diagnostic question was answered. */
  question?: BlindspotQuestionId;
  /** Correct answers in a finished Blindspot run, "0" up to the question count. */
  score?: string;
  /** Whether a real session is present. */
  signed_in?: 'yes' | 'no';
  /**
   * Which of the three asks a lock actually put in front of the viewer — the
   * same precedence `UnlockAsk` resolves in shell/learn/premium/unlockOutcome.
   *
   * 'sign-in' — anonymous; the free step is an account, and they hold no wallet.
   * 'token'   — signed in with an allowance that covers the price: an OFFER,
   *             not a wall. It is counted because "how often is a spend offered"
   *             and "how often is it taken" is the whole token funnel; folding
   *             it into 'plan' would report every affordable unlock as a lost
   *             subscription and make the two denials unreadable.
   * 'plan'    — signed in with nothing left to spend, so a subscription is the
   *             honest ask.
   *
   * The one dimension that makes `lock_view` worth collecting: three asks with
   * three different fixes, arriving as one count without it.
   */
  reason?: 'sign-in' | 'token' | 'plan';
  /** Which wallet state a notice announced. */
  level?: 'welcome' | 'low' | 'critical' | 'empty';
  /** What the tokens bought. Unlock actions only — runs have `first_run`. */
  token_action?: 'problem_unlock' | 'dojo_session' | 'timed_assessment';
  /** What asked for a dialog — see {@link AnalyticsOrigin}. */
  origin?: AnalyticsOrigin;
  /** Which tab the sign-in panel opened on. */
  tab?: 'login' | 'signup';
  /**
   * First-touch acquisition campaign. Closed set — raw UTM strings are never
   * accepted. Attached automatically by `track` when the event allowlists it.
   */
  campaign?: AcquisitionCampaign;
  /** Which channel a share control actually used. */
  channel?:
    'native' | 'copy' | 'x' | 'linkedin' | 'facebook' | 'instagram_copy' | 'whatsapp' | 'email';
  /** Which Jobs Market control was used. */
  market_action?: (typeof JOBS_MARKET_ACTIONS)[number];
};

type DataLayerWindow = Window & { dataLayer?: unknown[] };

const TRACK_ONCE_TOKEN = createRuntimeToken<Set<AnalyticsEvent>>('lib/analytics/trackOnce');

function firedOnceSet(runtime: AppRuntime): Set<AnalyticsEvent> {
  return runtime.get(TRACK_ONCE_TOKEN, (rt) => {
    const fired = new Set<AnalyticsEvent>();
    rt.onAccountReset(() => {
      fired.clear();
    });
    return fired;
  });
}

export function track(
  event: AnalyticsEvent,
  params: AnalyticsParams = {},
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof window === 'undefined') return;
  if (!analyticsAllowed(runtime)) {
    recordTelemetryEntry(
      event,
      'dropped_no_consent',
      {
        gtm: false,
        posthog: false,
        firstParty: false,
      },
      {},
      runtime,
    );
    return;
  }
  const next: AnalyticsParams = { ...params };
  if (ALLOWED_PARAMS[event].includes('campaign') && next.campaign === undefined) {
    const campaign = currentAcquisitionCampaign();
    if (campaign) next.campaign = campaign;
  }
  const sanitized = sanitizeAnalyticsParams(event, next);
  const target = window as DataLayerWindow;
  const gtmDispatch = shouldDispatchToProvider('gtm', undefined, runtime);
  const gtmPushed = gtmDispatch && Array.isArray(target.dataLayer);
  if (gtmPushed) {
    target.dataLayer!.push({ ...CLEARED_GTM_PARAMS, event, ...sanitized });
  }
  const posthogEnabled =
    isProviderEnabled('posthog', runtime) &&
    getAnalyticsProviderConfig('posthog', runtime).sample_rate > 0;
  if (posthogEnabled) {
    capturePostHogEvent(event, sanitized, runtime);
  }
  const firstPartyDispatch = shouldDispatchToProvider('first_party_engagement', undefined, runtime);
  const debugActive =
    isProviderDebugMode('gtm', runtime) ||
    isProviderDebugMode('posthog', runtime) ||
    isProviderDebugMode('first_party_engagement', runtime);
  const anyAccepted = gtmDispatch || posthogEnabled || firstPartyDispatch;
  recordTelemetryEntry(
    event,
    anyAccepted ? 'sent' : 'dropped_disabled',
    {
      gtm: gtmPushed,
      posthog: posthogEnabled,
      firstParty: firstPartyDispatch,
      ...(debugActive ? { debug: true } : {}),
    },
    anyAccepted ? (sanitized as Record<string, string>) : {},
    runtime,
  );
  if (firstPartyDispatch) {
    void import('@/lib/analytics/engagement')
      .then(({ recordTrackedEngagement }) => recordTrackedEngagement(event, sanitized, runtime))
      .catch(() => undefined);
  }
}

/**
 * Fires an event at most once per page load. `first_run` is the activation
 * metric, so the tenth run of a session must not look like ten activations.
 */
export function trackOnce(
  event: AnalyticsEvent,
  params: AnalyticsParams = {},
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!analyticsAllowed(runtime)) return;
  if (runtime) {
    const fired = firedOnceSet(runtime);
    if (fired.has(event)) return;
    fired.add(event);
  }
  track(event, params, runtime);
}

/** Test-only: clears the once-per-load ledger. */
export function resetAnalyticsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  firedOnceSet(runtime).clear();
}
