import { apiUrl } from '@linearbits/shared/api';
import { analyticsAllowed, subscribeConsent } from '@/lib/consent/consentStore';
import { shouldDispatchToProvider } from '@/lib/analytics/runtimeConfig';
import type { AnalyticsEvent, AnalyticsParams } from '@/lib/analytics/track';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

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
/**
 * A refused guest session (impersonation 403, suspension, the per-IP guest
 * limit, a DB outage) is answered the same way for a while; without a pause
 * every screen view and editor action spent another guest POST on it.
 */
const IDENTITY_RETRY_MS = 60_000;
const MAX_BATCH_SIZE = 20;
const FLUSH_THRESHOLD = 10;
const FLUSH_INTERVAL_MS = 2_500;

type QueuedEngagementPayload = EngagementDimensions & {
  id: string;
  sessionId: string;
  name: EngagementName;
};

interface EngagementState {
  volatileSession: string;
  identityReady: Promise<boolean> | null;
  identityRetryAt: number;
  pendingBatch: QueuedEngagementPayload[];
  flushTimer: ReturnType<typeof setTimeout> | null;
  lifecycleHooked: boolean;
}

const ENGAGEMENT_TOKEN = createRuntimeToken<EngagementState>('lib/analytics/engagement');

function clearPendingBatch(state: EngagementState): void {
  state.pendingBatch.length = 0;
  if (state.flushTimer !== null) {
    clearTimeout(state.flushTimer);
    state.flushTimer = null;
  }
}

function clearEngagementSession(state: EngagementState): void {
  clearPendingBatch(state);
  state.volatileSession = '';
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage may be disabled */
    }
  }
}

function engagementState(runtime: AppRuntime): EngagementState {
  return runtime.get(ENGAGEMENT_TOKEN, (rt) => {
    const state: EngagementState = {
      volatileSession: '',
      identityReady: null,
      identityRetryAt: 0,
      pendingBatch: [],
      flushTimer: null,
      lifecycleHooked: false,
    };
    if (typeof window !== 'undefined') {
      subscribeConsent(() => {
        if (analyticsAllowed(rt)) return;
        clearEngagementSession(state);
      });
    }
    rt.onAccountReset(() => {
      state.identityReady = null;
      state.identityRetryAt = 0;
      clearEngagementSession(state);
    });
    return state;
  });
}

function ensureIdentity(state: EngagementState): Promise<boolean> {
  if (!state.identityReady) {
    if (Date.now() < state.identityRetryAt) return Promise.resolve(false);
    const failed = () => {
      state.identityReady = null;
      state.identityRetryAt = Date.now() + IDENTITY_RETRY_MS;
      return false;
    };
    // The Vite dev server does not proxy /api (only the Google callback).
    // apiUrl is the pad API in local dev and this origin where Learn reverse-proxies it.
    state.identityReady = fetch(apiUrl('/api/auth/guest'), {
      method: 'POST',
      credentials: 'include',
    })
      .then((response) => (response.ok ? true : failed()))
      .catch(failed);
  }
  return state.identityReady;
}

function sessionId(state?: EngagementState): string | null {
  if (typeof window === 'undefined' || typeof crypto.randomUUID !== 'function') return null;
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    if (!state) return crypto.randomUUID();
    if (!state.volatileSession) state.volatileSession = crypto.randomUUID();
    return state.volatileSession;
  }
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

function canSendEngagement(runtime?: AppRuntime): boolean {
  return (
    analyticsAllowed(runtime) &&
    typeof window !== 'undefined' &&
    typeof fetch === 'function' &&
    !/^\/admin(?:\/|$)/.test(window.location.pathname)
  );
}

function buildPayload(
  name: EngagementName,
  dimensions: EngagementDimensions = {},
  runtime?: AppRuntime,
): QueuedEngagementPayload | null {
  if (
    !canSendEngagement(runtime) ||
    !shouldDispatchToProvider('first_party_engagement', undefined, runtime)
  )
    return null;
  const session = sessionId(runtime ? engagementState(runtime) : undefined);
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
  runtime?: AppRuntime,
): void {
  const payload = buildPayload(name, dimensions, runtime);
  if (!payload) return;
  const body = JSON.stringify(payload);
  const send = () =>
    fetch(apiUrl('/api/engagement/events'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Analytics-Consent': 'granted' },
      body,
      keepalive: true,
    });
  if (!runtime) {
    void fetch(apiUrl('/api/auth/guest'), { method: 'POST', credentials: 'include' })
      .then((res) => (res.ok && analyticsAllowed() ? send() : undefined))
      .catch(() => undefined);
    return;
  }
  const state = engagementState(runtime);
  void ensureIdentity(state).then(async (ready) => {
    if (!ready || !analyticsAllowed(runtime)) return;
    try {
      const response = await send();
      if (response.status !== 401 || !analyticsAllowed(runtime)) return;
      state.identityReady = null;
      if ((await ensureIdentity(state)) && analyticsAllowed(runtime)) await send();
    } catch {
      /* analytics are best effort */
    }
  });
}

function installLifecycleFlush(state: EngagementState, runtime: AppRuntime): void {
  if (state.lifecycleHooked || typeof window === 'undefined' || typeof document === 'undefined')
    return;
  state.lifecycleHooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushEngagementBatch(runtime);
  });
  window.addEventListener('pagehide', () => {
    void flushEngagementBatch(runtime);
  });
}

export async function flushEngagementBatch(runtime?: AppRuntime): Promise<void> {
  if (!runtime) return;
  const state = engagementState(runtime);
  if (state.flushTimer !== null) {
    clearTimeout(state.flushTimer);
    state.flushTimer = null;
  }
  if (!canSendEngagement(runtime)) {
    clearPendingBatch(state);
    return;
  }
  if (state.pendingBatch.length === 0) return;
  const ready = await ensureIdentity(state);
  if (!ready || !analyticsAllowed(runtime)) {
    clearPendingBatch(state);
    return;
  }
  while (state.pendingBatch.length > 0 && analyticsAllowed(runtime)) {
    const chunk = state.pendingBatch.splice(0, MAX_BATCH_SIZE);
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
      if (response.status === 401 && analyticsAllowed(runtime)) {
        state.identityReady = null;
        if ((await ensureIdentity(state)) && analyticsAllowed(runtime)) await send();
      }
    } catch {
      /* analytics are best effort */
    }
  }
}

export function recordEngagementBatched(
  name: EngagementName,
  dimensions: EngagementDimensions = {},
  runtime?: AppRuntime,
): void {
  if (!runtime) {
    recordEngagement(name, dimensions);
    return;
  }
  const payload = buildPayload(name, dimensions, runtime);
  if (!payload) return;
  const state = engagementState(runtime);
  installLifecycleFlush(state, runtime);
  state.pendingBatch.push(payload);
  if (state.pendingBatch.length >= FLUSH_THRESHOLD) {
    void flushEngagementBatch(runtime);
    return;
  }
  if (state.flushTimer === null) {
    state.flushTimer = setTimeout(() => {
      state.flushTimer = null;
      void flushEngagementBatch(runtime);
    }, FLUSH_INTERVAL_MS);
  }
}

export function recordTrackedEngagement(
  event: AnalyticsEvent,
  params: AnalyticsParams,
  runtime?: AppRuntime,
): void {
  switch (event) {
    case 'screen_view':
      recordEngagement('screen_view', { section: params.surface }, runtime);
      if (params.surface === 'booking')
        recordEngagement('schedule_viewed', { section: 'booking', feature: 'scheduling' }, runtime);
      break;
    case 'sign_in':
    case 'sign_up':
      recordEngagement(event, { action: params.method }, runtime);
      break;
    case 'onboarding_step_view':
    case 'onboarding_skip':
      recordEngagement(event, { section: 'onboarding', action: params.step }, runtime);
      break;
    case 'onboarding_room_complete':
      recordEngagement(
        event,
        {
          section: 'onboarding',
          pattern: params.pattern,
          outcome: params.outcome,
        },
        runtime,
      );
      break;
    case 'paywall_view':
    case 'lock_view':
      recordEngagementBatched(
        event,
        {
          section: 'billing',
          feature: params.feature,
          outcome: params.reason,
          planId: params.plan,
        },
        runtime,
      );
      break;
    case 'upgrade_dialog_view':
      recordEngagementBatched(
        event,
        {
          section: 'billing',
          feature: params.feature,
          action: params.origin,
        },
        runtime,
      );
      break;
    case 'checkout_start':
    case 'purchase':
      recordEngagement(
        event,
        {
          section: 'billing',
          planId: params.plan,
          action: params.price_book,
        },
        runtime,
      );
      break;
    case 'run_quota_exhausted':
    case 'quota_wall_view':
      recordEngagement(
        event,
        {
          section: 'quota',
          feature: params.feature ?? 'code_run',
          action: params.origin,
          outcome: params.signed_in,
        },
        runtime,
      );
      break;
    case 'billing_portal_open':
      recordEngagementBatched(event, { section: 'billing', planId: params.plan }, runtime);
      break;
    case 'token_spend':
      recordEngagementBatched(
        event,
        {
          section: 'wallet',
          action: params.token_action,
        },
        runtime,
      );
      break;
    case 'wallet_nudge_view':
    case 'wallet_nudge_click':
      recordEngagementBatched(
        event,
        {
          section: 'wallet',
          action: params.level,
        },
        runtime,
      );
      break;
    case 'first_run':
      recordEngagementBatched(event, { section: 'practice', action: params.language }, runtime);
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
      recordEngagementBatched(
        event,
        {
          section: params.surface ?? 'learn',
          feature: params.feature,
          pattern: params.pattern,
        },
        runtime,
      );
      break;
    case 'hero_cta_click':
    case 'hero_demo_start':
    case 'hero_demo_verdict':
    case 'dashboard_primary_cta_click':
    case 'dashboard_recommendation_action':
    case 'share_click':
    case 'blindspot_quiz_answer':
    case 'blindspot_quiz_complete':
      recordEngagementBatched(
        event,
        {
          section: params.placement ?? params.context ?? 'learn',
          action: params.action ?? params.channel ?? params.question ?? params.step,
          outcome: params.outcome ?? params.score ?? params.feedback,
        },
        runtime,
      );
      break;
    default:
      if (event.startsWith('jobs_')) {
        recordEngagementBatched(
          event,
          {
            section: 'jobs',
            action: params.market_action ?? params.surface,
          },
          runtime,
        );
      }
      break;
  }
}
