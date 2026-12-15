import type { CaptureResult, CapturedNetworkRequest, PostHog, PostHogConfig } from 'posthog-js';

import { analyticsAllowed, subscribeConsent } from '../consent/consentStore';
import { eachStorageKey, safeLocalStorage } from '../persistence/safeStorage';
import {
  getAnalyticsProviderConfig,
  isProviderDebugMode,
  subscribeAnalyticsRuntimeConfig,
} from './runtimeConfig';
import type { AnalyticsSurface } from './surfaces';
import type { AnalyticsEvent, AnalyticsParams } from './track';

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

type RuntimeConfig = {
  assetHost: string;
  host: string;
  token: string;
};

type QueuedEvent = {
  event: AnalyticsEvent;
  params: AnalyticsParams;
};

type PostHogLoader = () => Promise<PostHog>;

const MAX_QUEUED_EVENTS = 100;
const FLAG_TIMEOUT_MS = 1_500;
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
  'lock_view',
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
const experimentContextListeners = new Set<() => void>();

let client: PostHog | null = null;
let clientPromise: Promise<PostHog | null> | null = null;
let unsubscribeConsent: (() => void) | null = null;
let loader: PostHogLoader = async () => (await import('posthog-js')).default;
let runtimeConfigOverride: RuntimeConfig | null | undefined;
let loadGeneration = 0;
let captureSuppressed = true;
let replayAllowed = false;
let semanticSurface: AnalyticsSurface | 'unknown' = 'unknown';
let desiredIdentity: AnalyticsIdentity | null = null;
let appliedIdentityId: string | null = null;
let appliedIdentityProperties = '';
let queuedEvents: QueuedEvent[] = [];
let experimentContextVersion = 0;

// Env values never change within a session; every capture re-parsed two URLs.
let runtimeConfigFromEnv: RuntimeConfig | null | undefined;

function readRuntimeConfig(): RuntimeConfig | null {
  if (runtimeConfigOverride !== undefined) return runtimeConfigOverride;
  if (runtimeConfigFromEnv === undefined) runtimeConfigFromEnv = readRuntimeConfigFromEnv();
  return runtimeConfigFromEnv;
}

function readRuntimeConfigFromEnv(): RuntimeConfig | null {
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

function safeCurrentUrl(): string {
  const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  return `${origin}${SAFE_REPLAY_URL}${semanticSurface}`;
}

function stripCapturedNetworkRequest(
  request: CapturedNetworkRequest,
): CapturedNetworkRequest | null {
  if (!request.isInitial) return null;
  return {
    duration: request.duration,
    entryType: request.entryType,
    isInitial: true,
    name: safeCurrentUrl(),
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

function buildConfig(config: RuntimeConfig): Partial<PostHogConfig> {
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
    get_current_url: safeCurrentUrl,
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
      maskCapturedNetworkRequestFn: stripCapturedNetworkRequest,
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

function identifiedProfileId(identity: AnalyticsIdentity | null): string | null {
  if (!identity || identity.isAnonymous || identity.impersonating || !identity.profileId)
    return null;
  return identity.profileId;
}

function shouldSuppressCapture(identity: AnalyticsIdentity | null): boolean {
  return !identity || identity.impersonating || (!identity.isAnonymous && !identity.profileId);
}

function experimentIdentityScope(identity: AnalyticsIdentity | null): string {
  if (!identity) return 'unresolved';
  if (identity.impersonating) return 'suppressed';
  if (identity.isAnonymous) return 'anonymous';
  return identity.profileId ? `profile:${identity.profileId}` : 'unresolved';
}

function invalidateExperimentContext(): void {
  experimentContextVersion += 1;
  for (const listener of experimentContextListeners) listener();
}

function resetClientIdentity(activeClient: PostHog): void {
  activeClient.opt_out_capturing();
  activeClient.stopSessionRecording();
  activeClient.reset(true);
  appliedIdentityId = null;
  appliedIdentityProperties = '';
}

function applyIdentity(activeClient: PostHog): void {
  const nextId = identifiedProfileId(desiredIdentity);
  const nextProperties = desiredIdentity
    ? `${desiredIdentity.plan}:${desiredIdentity.accountType}`
    : '';
  if (nextId === appliedIdentityId && nextProperties === appliedIdentityProperties) return;

  if (nextId !== appliedIdentityId) {
    resetClientIdentity(activeClient);
    if (!analyticsAllowed() || captureSuppressed) {
      activeClient.opt_out_capturing();
      return;
    }
    activeClient.opt_in_capturing({ captureEventName: false });
  }

  if (nextId && desiredIdentity) {
    activeClient.identify(nextId, {
      account_type: desiredIdentity.accountType,
      plan: desiredIdentity.plan,
    });
  }
  appliedIdentityId = nextId;
  appliedIdentityProperties = nextProperties;
}

function syncReplay(activeClient: PostHog): void {
  if (analyticsAllowed() && !captureSuppressed && replayAllowed) {
    activeClient.startSessionRecording();
  } else {
    activeClient.stopSessionRecording();
  }
}

function flushQueue(activeClient: PostHog): void {
  if (!analyticsAllowed() || captureSuppressed) {
    queuedEvents = [];
    return;
  }
  const events = queuedEvents;
  queuedEvents = [];
  for (const { event, params } of events) activeClient.capture(event, params);
}

async function loadClient(): Promise<PostHog | null> {
  if (client) return client;
  if (clientPromise) return clientPromise;
  const config = readRuntimeConfig();
  if (!config || !analyticsAllowed() || captureSuppressed) return null;

  const generation = loadGeneration;
  clientPromise = loader()
    .then((loadedClient) => {
      if (generation !== loadGeneration || !analyticsAllowed() || captureSuppressed) return null;
      const initialized = loadedClient.init(config.token, buildConfig(config)) ?? loadedClient;
      client = initialized;
      initialized.opt_in_capturing({ captureEventName: false });
      applyIdentity(initialized);
      initialized.reloadFeatureFlags();
      syncReplay(initialized);
      flushQueue(initialized);
      return initialized;
    })
    .catch(() => {
      queuedEvents = [];
      return null;
    })
    .finally(() => {
      clientPromise = null;
      if (generation !== loadGeneration && analyticsAllowed() && !captureSuppressed) {
        void loadClient();
      }
    });
  return clientPromise;
}

function stopAndReset(): void {
  loadGeneration += 1;
  queuedEvents = [];
  appliedIdentityId = null;
  appliedIdentityProperties = '';
  if (!client) return;
  client.set_config({ advanced_disable_flags: true });
  client.opt_out_capturing();
  client.stopSessionRecording();
  client.reset(true);
  client.opt_out_capturing();
}

function syncConsent(): void {
  const phRuntime = getAnalyticsProviderConfig('posthog');
  if (!analyticsAllowed() || !phRuntime.enabled || phRuntime.sample_rate <= 0) {
    clearRememberedExperimentVariants();
    stopAndReset();
    return;
  }
  if (captureSuppressed) {
    stopAndReset();
    return;
  }
  if (client) {
    client.set_config({ advanced_disable_flags: false });
    client.opt_in_capturing({ captureEventName: false });
    if (typeof (client as PostHog & { debug?: (enabled?: boolean) => void }).debug === 'function') {
      (client as PostHog & { debug: (enabled?: boolean) => void }).debug(
        isProviderDebugMode('posthog'),
      );
    }
    applyIdentity(client);
    client.reloadFeatureFlags();
    syncReplay(client);
    flushQueue(client);
    return;
  }
  void loadClient();
}

export function initProductAnalytics(): () => void {
  if (unsubscribeConsent) return unsubscribeConsent;
  const stopConsent = subscribeConsent(syncConsent);
  const stopRuntime = subscribeAnalyticsRuntimeConfig(syncConsent);
  unsubscribeConsent = () => {
    stopConsent();
    stopRuntime();
  };
  syncConsent();
  return () => {
    unsubscribeConsent?.();
    unsubscribeConsent = null;
  };
}

export function capturePostHogEvent(event: AnalyticsEvent, params: AnalyticsParams): void {
  const phRuntime = getAnalyticsProviderConfig('posthog');
  if (
    !analyticsAllowed() ||
    captureSuppressed ||
    !phRuntime.enabled ||
    phRuntime.sample_rate <= 0 ||
    !readRuntimeConfig()
  )
    return;
  if (client) {
    client.capture(event, params);
    return;
  }
  if (queuedEvents.length < MAX_QUEUED_EVENTS) queuedEvents.push({ event, params });
  void loadClient();
}

export function setAnalyticsIdentity(identity: AnalyticsIdentity | null): void {
  const contextChanged =
    experimentIdentityScope(desiredIdentity) !== experimentIdentityScope(identity);
  const wasSuppressed = captureSuppressed;
  desiredIdentity = identity;
  captureSuppressed = shouldSuppressCapture(identity);
  if (contextChanged) invalidateExperimentContext();

  if (captureSuppressed) {
    stopAndReset();
    return;
  }
  if (wasSuppressed) {
    syncConsent();
    return;
  }
  if (client) {
    applyIdentity(client);
    syncReplay(client);
  }
}

export function setAnalyticsSurface(surface: AnalyticsSurface, allowReplay: boolean): void {
  semanticSurface = surface;
  replayAllowed = allowReplay;
  if (client) syncReplay(client);
}

function isKnownVariant<K extends ExperimentKey>(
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
): ExperimentVariant<K> | null {
  if (!analyticsAllowed()) return null;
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
): void {
  if (!analyticsAllowed() || !isKnownVariant(key, variant)) return;
  const store = safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(experimentStickyStorageKey(key), variant);
  } catch {
    // Private mode / quota: the next view falls back to control until `/flags`.
  }
}

function clearRememberedExperimentVariants(): void {
  eachStorageKey(EXPERIMENT_STICKY_PREFIX, (key, storage) => {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  });
}

export async function resolveExperimentVariant<K extends ExperimentKey>(
  key: K,
): Promise<ExperimentResolution<K>> {
  const control = EXPERIMENT_VARIANTS[key][0] as ExperimentVariant<K>;
  const fallback = { assigned: false, variant: control };
  if (!analyticsAllowed() || captureSuppressed || !readRuntimeConfig()) return fallback;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const activeClient = await Promise.race([
    loadClient(),
    new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), FLAG_TIMEOUT_MS);
    }),
  ]);
  if (timeoutId) clearTimeout(timeoutId);
  if (!activeClient || !analyticsAllowed() || captureSuppressed) return fallback;

  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe: () => void = () => undefined;
    const finish = (resolution: ExperimentResolution<K>) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      clearTimeout(timeout);
      resolve(resolution);
    };
    const timeout = window.setTimeout(() => finish(fallback), FLAG_TIMEOUT_MS);
    // A vendor SDK throw (in the subscription or a flag read) must settle as
    // control, not reject: callers fire-and-forget this from render effects.
    let stopListening: () => void;
    try {
      stopListening = activeClient.onFeatureFlags((_flags, _variants, details) => {
        if (details?.errorsLoading || !analyticsAllowed() || captureSuppressed) {
          finish(fallback);
          return;
        }
        let value: unknown;
        try {
          value = activeClient.getFeatureFlag(key, { fresh: true, send_event: false });
        } catch {
          finish(fallback);
          return;
        }
        if (!isKnownVariant(key, value)) {
          if (typeof value === 'string') finish(fallback);
          return;
        }
        finish({ assigned: true, variant: value });
      });
    } catch {
      finish(fallback);
      return;
    }
    unsubscribe = stopListening;
    if (settled) stopListening();
  });
}

export function captureExperimentExposure<K extends ExperimentKey>(
  key: K,
  variant: ExperimentVariant<K>,
): void {
  if (!client || !analyticsAllowed() || captureSuppressed) return;
  const current = client.getFeatureFlag(key, { fresh: true, send_event: false });
  if (!isKnownVariant(key, current) || current !== variant) return;
  client.getFeatureFlag(key, { fresh: true, send_event: true });
}

export function getExperimentContextVersion(): number {
  return experimentContextVersion;
}

export function subscribeExperimentContext(listener: () => void): () => void {
  experimentContextListeners.add(listener);
  return () => experimentContextListeners.delete(listener);
}

export function resetProductAnalyticsForTests(): void {
  unsubscribeConsent?.();
  unsubscribeConsent = null;
  clearRememberedExperimentVariants();
  stopAndReset();
  client = null;
  clientPromise = null;
  runtimeConfigOverride = undefined;
  loader = async () => (await import('posthog-js')).default;
  captureSuppressed = true;
  replayAllowed = false;
  semanticSurface = 'unknown';
  desiredIdentity = null;
  experimentContextVersion = 0;
  experimentContextListeners.clear();
}

export function setPostHogTestRuntime(
  config: RuntimeConfig | null,
  testLoader?: PostHogLoader,
): void {
  runtimeConfigOverride = config;
  captureSuppressed = false;
  if (testLoader) loader = testLoader;
}
