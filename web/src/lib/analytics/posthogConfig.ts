import type { CaptureResult, CapturedNetworkRequest, PostHogConfig } from 'posthog-js';
import { analyticsAllowed } from '../consent/consentStore';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { eachStorageKey, safeLocalStorage } from '../persistence/safeStorage';
import type { AnalyticsSurface } from './surfaces';
import type { AnalyticsEvent } from './track';

export const EXPERIMENT_VARIANTS = {
  'dashboard-primary-cta-copy': ['control', 'focused'],
  // Landing hero copy. The first arm is the shipped default: what every
  // visitor without analytics consent or a flag response sees.
  'landing-hero-copy': ['problem-first', 'category-first'],
} as const;

export type ExperimentKey = keyof typeof EXPERIMENT_VARIANTS;
export type ExperimentVariant<K extends ExperimentKey = ExperimentKey> =
  (typeof EXPERIMENT_VARIANTS)[K][number];

export type ExperimentResolution<K extends ExperimentKey = ExperimentKey> = {
  assigned: boolean;
  variant: ExperimentVariant<K>;
};

export type AnalyticsIdentity = {
  accountType: 'admin' | 'learner';
  impersonating: boolean;
  isAnonymous: boolean;
  plan: 'free' | 'starter' | 'pro';
  profileId: string | null;
};

export type RuntimeConfig = {
  assetHost: string;
  host: string;
  token: string;
};

export const FLAG_TIMEOUT_MS = 1_500;
const SAFE_REPLAY_URL = '/__analytics/';
/** Consent-gated last assigned arm so a later view can paint without waiting on `/flags`. */
const EXPERIMENT_STICKY_PREFIX = 'linear-pad:experiment:';

export const APPROVED_PRODUCT_EVENTS = new Set<AnalyticsEvent>([
  'auth_dialog_view',
  'billing_portal_open',
  'blindspot_quiz_answer',
  'blindspot_quiz_complete',
  'checkout_start',
  'coding_signin_gate_complete',
  'coding_signin_gate_view',
  'dashboard_primary_cta_click',
  'dashboard_recommendation_action',
  'first_run',
  'guest_to_account',
  'hero_cta_click',
  'hero_demo_start',
  'hero_demo_verdict',
  'jobs_application_move',
  'jobs_apply',
  'jobs_candidate_advance',
  'jobs_candidate_message',
  'jobs_candidate_reject',
  'jobs_follow_up',
  'jobs_interview_book',
  'jobs_job_open',
  'jobs_job_save',
  'jobs_market_action',
  'jobs_posting_publish',
  'jobs_resume_export',
  'jobs_resume_prepare',
  'jobs_resume_tailor',
  'jobs_resume_upload',
  'jobs_saved_search_create',
  'jobs_search',
  'landed_job_pay_it_forward',
  'learning_map_clicked',
  'lock_view',
  'mock_assessment_clicked',
  'mock_assessment_created',
  'onboarding_room_complete',
  'onboarding_skip',
  'onboarding_step_view',
  'paywall_view',
  'problem_solved',
  'public_problem_view',
  'public_recall_complete',
  'public_recall_start',
  'purchase',
  'quota_wall_view',
  'referral_claim',
  'reminder_opt_in',
  'review_session_complete',
  'review_session_start',
  'run_quota_exhausted',
  'screen_view',
  'share_click',
  'sign_in',
  'sign_up',
  'token_spend',
  'upgrade_dialog_view',
  'wallet_nudge_click',
  'wallet_nudge_view',
]);

const APPROVED_INTERNAL_EVENTS = new Set(['$feature_flag_called', '$identify', '$snapshot']);

export function readRuntimeConfigFromEnv(): RuntimeConfig | null {
  if (!import.meta.env.PROD || import.meta.env.VITE_DISABLE_EXTERNAL_ANALYTICS === '1') return null;

  const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim();
  const host = import.meta.env.VITE_POSTHOG_HOST?.trim();
  const assetHost = import.meta.env.VITE_POSTHOG_ASSET_HOST?.trim();
  if (!token || !host || !assetHost) return null;

  try {
    if (new URL(host).protocol !== 'https:' || new URL(assetHost).protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }

  return { assetHost, host, token };
}

export function safeCurrentUrl(semanticSurface: AnalyticsSurface | 'unknown'): string {
  const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  return `${origin}${SAFE_REPLAY_URL}${semanticSurface}`;
}

function stripCapturedNetworkRequest(
  request: CapturedNetworkRequest,
  getCurrentUrl: () => string,
): CapturedNetworkRequest | null {
  if (!request.isInitial) return null;
  return {
    duration: request.duration,
    entryType: request.entryType,
    isInitial: true,
    name: getCurrentUrl(),
    startTime: request.startTime,
    ...(request.initiatorType !== undefined ? { initiatorType: request.initiatorType } : {}),
    ...(request.method !== undefined ? { method: request.method } : {}),
    ...(request.status !== undefined ? { status: request.status } : {}),
  };
}

function keepApprovedCapture(event: CaptureResult | null): CaptureResult | null {
  if (!event) return null;
  if (
    !APPROVED_INTERNAL_EVENTS.has(event.event) &&
    !APPROVED_PRODUCT_EVENTS.has(event.event as AnalyticsEvent)
  )
    return null;
  const properties: Record<string, unknown> = { ...event.properties, $geoip_disable: true };
  for (const key of Object.keys(properties)) {
    if (key.startsWith('$session_entry_')) delete properties[key];
  }
  return { ...event, properties };
}

export function buildPostHogConfig(
  config: RuntimeConfig,
  getCurrentUrl: () => string,
): Partial<PostHogConfig> {
  return {
    advanced_disable_feature_flags_on_first_load: true,
    advanced_disable_flags: false,
    advanced_feature_flags_dedup_per_session: true,
    api_host: config.host,
    asset_host: config.assetHost,
    autocapture: false,
    before_send: keepApprovedCapture,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_pageleave: false,
    capture_pageview: false,
    capture_performance: false,
    cross_subdomain_cookie: false,
    disable_capture_url_hashes: true,
    disableDeviceModel: true,
    disable_product_tours: true,
    disable_session_recording: true,
    disable_surveys: true,
    disable_web_experiments: true,
    enable_recording_console_log: false,
    feature_flag_request_timeout_ms: FLAG_TIMEOUT_MS,
    flag_keys: Object.keys(EXPERIMENT_VARIANTS),
    get_current_url: getCurrentUrl,
    ip: false,
    mask_personal_data_properties: true,
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,
    persistence: 'localStorage',
    person_profiles: 'identified_only',
    logs: { captureConsoleLogs: false },
    mask_all_element_attributes: true,
    property_denylist: [
      '$current_url',
      '$external_click_url',
      '$initial_current_url',
      '$initial_referrer',
      '$initial_referring_domain',
      '$pathname',
      '$referrer',
      '$referring_domain',
      '$search_engine',
      '$session_entry_url',
      'answer',
      'answers',
      'cms_slug',
      'code',
      'current_url',
      'display_name',
      'email',
      'href',
      'item_id',
      'name',
      'profile_id',
      'query',
      'recommendation_id',
      'room_token',
      'request_url',
      'search',
      'search_text',
      'url',
      'url.full',
    ],
    request_batching: false,
    respect_dnt: true,
    rageclick: false,
    save_campaign_params: false,
    save_referrer: false,
    session_recording: {
      blockClass: 'ph-no-capture',
      blockSelector:
        '.ph-no-capture,[data-analytics-sensitive="true"],[data-route-replay="blocked"],[role="dialog"],[role="alertdialog"],form,pre,code,.monaco-editor,[contenteditable="true"]',
      maskAllInputs: true,
      maskAllElementAttributes: true,
      maskCapturedNetworkRequestFn: (request) =>
        stripCapturedNetworkRequest(request, getCurrentUrl),
      maskTextSelector:
        'header,[data-analytics-mask="true"],[data-user-id],[data-profile-id],[class*="profile"],[class*="account"]',
      recordBody: false,
      captureCanvas: { recordCanvas: false },
      recordCrossOriginIframes: false,
      recordHeaders: false,
      sampleRate: 0.01,
    },
    strict_script_versioning: true,
  };
}

export function isKnownVariant<K extends ExperimentKey>(
  key: K,
  value: unknown,
): value is ExperimentVariant<K> {
  return (
    typeof value === 'string' && (EXPERIMENT_VARIANTS[key] as readonly string[]).includes(value)
  );
}

export function experimentStickyStorageKey(key: ExperimentKey): string {
  return `${EXPERIMENT_STICKY_PREFIX}${key}`;
}

/**
 * Last assigned arm for this visitor, if consent still allows us to read it.
 * Used so first paint can show the words without waiting on PostHog.
 */
export function peekExperimentVariant<K extends ExperimentKey>(
  key: K,
  runtime: AppRuntime = currentAppRuntime(),
): ExperimentVariant<K> | null {
  if (!analyticsAllowed(runtime)) return null;
  const store = safeLocalStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(experimentStickyStorageKey(key));
    return isKnownVariant(key, raw) ? raw : null;
  } catch {
    return null;
  }
}

export function rememberExperimentVariant<K extends ExperimentKey>(
  key: K,
  variant: ExperimentVariant<K>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!analyticsAllowed(runtime) || !isKnownVariant(key, variant)) return;
  const store = safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(experimentStickyStorageKey(key), variant);
  } catch {
    // Private mode / quota: the next view falls back to control until `/flags`.
  }
}

export function clearRememberedExperimentVariants(): void {
  eachStorageKey(EXPERIMENT_STICKY_PREFIX, (key, storage) => {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  });
}
