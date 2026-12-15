import { apiUrl } from '@linearbits/shared/api';
import { analyticsAllowed, subscribeConsent } from '@/lib/consent/consentStore';
import { shouldDispatchToProvider } from '@/lib/analytics/runtimeConfig';
import type { AnalyticsEvent, AnalyticsParams } from '@/lib/analytics/track';

export type EngagementName =
  | AnalyticsEvent
  | 'problem_opened'
  | 'room_opened'
  | 'room_interaction'
  | 'animation_started'
  | 'animation_completed'
  | 'dojo_started'
  | 'dojo_completed'
  | 'similarity_opened'
  | 'similar_problem_opened'
  | 'explanation_requested'
  | 'room_3d_activated'
  | 'editor_action'
  | 'run_completed'
  | 'plan_template_viewed'
  | 'plan_viewed'
  | 'plan_run_started'
  | 'plan_run_finished'
  | 'plan_item_completed'
  | 'schedule_viewed'
  | 'collaboration_started'
  | 'collaboration_joined'
  | 'collaboration_left'
  | 'interview_started'
  | 'interview_completed'
  | 'library_viewed'
  | 'big_o_viewed'
  | 'alphabet_viewed';

export type EngagementDimensions = {
  section?: string | undefined;
  feature?: string | undefined;
  action?: string | undefined;
  outcome?: string | undefined;
  problemId?: string | undefined;
  roomId?: string | undefined;
  planId?: string | undefined;
  pattern?: string | undefined;
  contentId?: string | undefined;
};

const SESSION_KEY = 'linear-pad:engagement-session';
let volatileSession = '';
let identityReady: Promise<boolean> | null = null;
/**
 * A refused guest session (impersonation 403, suspension, the per-IP guest
 * limit, a DB outage) is answered the same way for a while; without a pause
 * every screen view and editor action spent another guest POST on it.
 */
const IDENTITY_RETRY_MS = 60_000;
let identityRetryAt = 0;

function ensureIdentity(): Promise<boolean> {
  if (!identityReady) {
    if (Date.now() < identityRetryAt) return Promise.resolve(false);
    const failed = () => {
      identityReady = null;
      identityRetryAt = Date.now() + IDENTITY_RETRY_MS;
      return false;
    };
    // The Vite dev server does not proxy /api (only the Google callback).
    // apiUrl is the pad API in local dev and this origin where Learn reverse-proxies it.
    identityReady = fetch(apiUrl('/api/auth/guest'), { method: 'POST', credentials: 'include' })
      .then((response) => (response.ok ? true : failed()))
      .catch(failed);
  }
  return identityReady;
}

function sessionId(): string | null {
  if (typeof window === 'undefined' || typeof crypto.randomUUID !== 'function') return null;
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    if (!volatileSession) volatileSession = crypto.randomUUID();
    return volatileSession;
  }
}

type QueuedEngagementPayload = EngagementDimensions & {
  id: string;
  sessionId: string;
  name: EngagementName;
};

const MAX_BATCH_SIZE = 20;
const FLUSH_THRESHOLD = 10;
const FLUSH_INTERVAL_MS = 2_500;
const pendingBatch: QueuedEngagementPayload[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lifecycleHooked = false;

function clearPendingBatch(): void {
  pendingBatch.length = 0;
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

if (typeof window !== 'undefined') {
  subscribeConsent(() => {
    if (analyticsAllowed()) return;
    clearPendingBatch();
    volatileSession = '';
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage may be disabled */
    }
  });
}

const slug = /^[a-z0-9][a-z0-9_-]*$/;
const entityId = /^[A-Za-z0-9][A-Za-z0-9_./:-]*$/;

function cleanDimensions(input: EngagementDimensions): EngagementDimensions {
  const out: EngagementDimensions = {};
  for (const key of ['section', 'feature', 'action', 'outcome', 'pattern'] as const) {
    const value = input[key];
    const max = key === 'outcome' ? 32 : key === 'pattern' ? 80 : 48;
    if (value && value.length <= max && slug.test(value)) out[key] = value;
  }
  for (const key of ['problemId', 'roomId', 'planId', 'contentId'] as const) {
    const value = input[key];
    if (value && value.length <= 160 && !value.includes('://') && entityId.test(value))
      out[key] = value;
  }
  return out;
}

function canSendEngagement(): boolean {
  return (
    analyticsAllowed() &&
    typeof window !== 'undefined' &&
    typeof fetch === 'function' &&
    !/^\/admin(?:\/|$)/.test(window.location.pathname)
  );
}

function buildPayload(
  name: EngagementName,
  dimensions: EngagementDimensions = {},
): QueuedEngagementPayload | null {
  if (!canSendEngagement() || !shouldDispatchToProvider('first_party_engagement')) return null;
  const session = sessionId();
  if (!session) return null;
  return {
    id: crypto.randomUUID(),
    sessionId: session,
    name,
    ...cleanDimensions(dimensions),
  };
}

/** A best-effort, consented measurement write. The API supplies the profile and timestamp. */
export function recordEngagement(
  name: EngagementName,
  dimensions: EngagementDimensions = {},
): void {
  const payload = buildPayload(name, dimensions);
  if (!payload) return;
  const body = JSON.stringify(payload);
  void ensureIdentity().then(async (ready) => {
    if (!ready || !analyticsAllowed()) return;
    const send = () =>
      fetch(apiUrl('/api/engagement/events'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Analytics-Consent': 'granted' },
        body,
        keepalive: true,
      });
    try {
      const response = await send();
      if (response.status !== 401 || !analyticsAllowed()) return;
      identityReady = null;
      if ((await ensureIdentity()) && analyticsAllowed()) await send();
    } catch {
      /* analytics are best effort */
    }
  });
}

function installLifecycleFlush(): void {
  if (lifecycleHooked || typeof window === 'undefined' || typeof document === 'undefined') return;
  lifecycleHooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushEngagementBatch();
  });
  window.addEventListener('pagehide', () => {
    void flushEngagementBatch();
  });
}

export async function flushEngagementBatch(): Promise<void> {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!canSendEngagement()) {
    clearPendingBatch();
    return;
  }
  if (pendingBatch.length === 0) return;
  const ready = await ensureIdentity();
  if (!ready || !analyticsAllowed()) {
    clearPendingBatch();
    return;
  }
  while (pendingBatch.length > 0 && analyticsAllowed()) {
    const chunk = pendingBatch.splice(0, MAX_BATCH_SIZE);
    const body = JSON.stringify({ events: chunk });
    const send = () =>
      fetch(apiUrl('/api/engagement/events/batch'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Analytics-Consent': 'granted' },
        body,
        keepalive: true,
      });
    try {
      const response = await send();
      if (response.status === 401 && analyticsAllowed()) {
        identityReady = null;
        if ((await ensureIdentity()) && analyticsAllowed()) await send();
      }
    } catch {
      /* analytics are best effort */
    }
  }
}

export function recordEngagementBatched(
  name: EngagementName,
  dimensions: EngagementDimensions = {},
): void {
  const payload = buildPayload(name, dimensions);
  if (!payload) return;
  installLifecycleFlush();
  pendingBatch.push(payload);
  if (pendingBatch.length >= FLUSH_THRESHOLD) {
    void flushEngagementBatch();
    return;
  }
  if (flushTimer === null) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushEngagementBatch();
    }, FLUSH_INTERVAL_MS);
  }
}

export function recordTrackedEngagement(event: AnalyticsEvent, params: AnalyticsParams): void {
  switch (event) {
    case 'screen_view':
      recordEngagement('screen_view', { section: params.surface });
      if (params.surface === 'booking')
        recordEngagement('schedule_viewed', { section: 'booking', feature: 'scheduling' });
      break;
    case 'sign_in':
    case 'sign_up':
      recordEngagement(event, { action: params.method });
      break;
    case 'onboarding_step_view':
    case 'onboarding_skip':
      recordEngagement(event, { section: 'onboarding', action: params.step });
      break;
    case 'onboarding_room_complete':
      recordEngagement(event, {
        section: 'onboarding',
        pattern: params.pattern,
        outcome: params.outcome,
      });
      break;
    case 'paywall_view':
    case 'lock_view':
      recordEngagementBatched(event, {
        section: 'billing',
        feature: params.feature,
        outcome: params.reason,
        planId: params.plan,
      });
      break;
    case 'upgrade_dialog_view':
      recordEngagementBatched(event, {
        section: 'billing',
        feature: params.feature,
        action: params.origin,
      });
      break;
    case 'checkout_start':
    case 'purchase':
      recordEngagement(event, {
        section: 'billing',
        planId: params.plan,
        action: params.price_book,
      });
      break;
    case 'run_quota_exhausted':
    case 'quota_wall_view':
      recordEngagement(event, {
        section: 'quota',
        feature: params.feature ?? 'code_run',
        action: params.origin,
        outcome: params.signed_in,
      });
      break;
    case 'billing_portal_open':
      recordEngagementBatched(event, { section: 'billing', planId: params.plan });
      break;
    case 'token_spend':
      recordEngagementBatched(event, {
        section: 'wallet',
        action: params.token_action,
      });
      break;
    case 'wallet_nudge_view':
    case 'wallet_nudge_click':
      recordEngagementBatched(event, {
        section: 'wallet',
        action: params.level,
      });
      break;
    case 'first_run':
      recordEngagementBatched(event, { section: 'practice', action: params.language });
      break;
    case 'problem_solved':
    case 'guest_to_account':
    case 'coding_signin_gate_view':
    case 'coding_signin_gate_complete':
    case 'review_session_start':
    case 'review_session_complete':
    case 'public_problem_view':
    case 'public_recall_start':
    case 'public_recall_complete':
    case 'reminder_opt_in':
    case 'referral_claim':
    case 'landed_job_pay_it_forward':
      recordEngagementBatched(event, {
        section: params.surface ?? 'learn',
        feature: params.feature,
        pattern: params.pattern,
      });
      break;
    case 'hero_cta_click':
    case 'hero_demo_start':
    case 'hero_demo_verdict':
    case 'dashboard_primary_cta_click':
    case 'dashboard_recommendation_action':
    case 'share_click':
    case 'blindspot_quiz_answer':
    case 'blindspot_quiz_complete':
      recordEngagementBatched(event, {
        section: params.placement ?? params.context ?? 'learn',
        action: params.action ?? params.channel ?? params.question ?? params.step,
        outcome: params.outcome ?? params.score ?? params.feedback,
      });
      break;
    default:
      if (event.startsWith('jobs_')) {
        recordEngagementBatched(event, {
          section: 'jobs',
          action: params.market_action ?? params.surface,
        });
      }
      break;
  }
}
