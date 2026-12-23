import type { PostHog } from 'posthog-js';

import { analyticsAllowed, subscribeConsent } from '../consent/consentStore';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  getAnalyticsProviderConfig,
  isProviderDebugMode,
  subscribeAnalyticsRuntimeConfig,
} from './runtimeConfig';
import type { AnalyticsSurface } from './surfaces';
import type { AnalyticsEvent, AnalyticsParams } from './track';
import {
  buildPostHogConfig,
  clearRememberedExperimentVariants,
  EXPERIMENT_VARIANTS,
  FLAG_TIMEOUT_MS,
  isKnownVariant,
  readRuntimeConfigFromEnv,
  safeCurrentUrl,
  type AnalyticsIdentity,
  type ExperimentKey,
  type ExperimentResolution,
  type ExperimentVariant,
  type RuntimeConfig,
} from './posthogConfig';

export {
  APPROVED_PRODUCT_EVENTS,
  EXPERIMENT_VARIANTS,
  experimentStickyStorageKey,
  peekExperimentVariant,
  rememberExperimentVariant,
  type AnalyticsIdentity,
  type ExperimentKey,
  type ExperimentResolution,
  type ExperimentVariant,
} from './posthogConfig';

type QueuedEvent = {
  event: AnalyticsEvent;
  params: AnalyticsParams;
};

type PostHogLoader = () => Promise<PostHog>;

const MAX_QUEUED_EVENTS = 100;
const defaultLoader: PostHogLoader = async () => (await import('posthog-js')).default;

interface PostHogClientState {
  experimentContextListeners: Set<() => void>;
  client: PostHog | null;
  clientPromise: Promise<PostHog | null> | null;
  unsubscribeConsent: (() => void) | null;
  loader: PostHogLoader;
  runtimeConfigOverride: RuntimeConfig | null | undefined;
  loadGeneration: number;
  captureSuppressed: boolean;
  replayAllowed: boolean;
  semanticSurface: AnalyticsSurface | 'unknown';
  desiredIdentity: AnalyticsIdentity | null;
  appliedIdentityId: string | null;
  appliedIdentityProperties: string;
  queuedEvents: QueuedEvent[];
  experimentContextVersion: number;
  // Env values never change within a session; every capture re-parsed two URLs.
  runtimeConfigFromEnv: RuntimeConfig | null | undefined;
}

const POSTHOG_CLIENT_TOKEN = createRuntimeToken<PostHogClientState>('lib/analytics/posthogClient');

function posthogState(runtime: AppRuntime): PostHogClientState {
  return runtime.get(POSTHOG_CLIENT_TOKEN, (rt) => {
    const state: PostHogClientState = {
      experimentContextListeners: new Set(),
      client: null,
      clientPromise: null,
      unsubscribeConsent: null,
      loader: defaultLoader,
      runtimeConfigOverride: undefined,
      loadGeneration: 0,
      captureSuppressed: true,
      replayAllowed: false,
      semanticSurface: 'unknown',
      desiredIdentity: null,
      appliedIdentityId: null,
      appliedIdentityProperties: '',
      queuedEvents: [],
      experimentContextVersion: 0,
      runtimeConfigFromEnv: undefined,
    };
    rt.onAccountReset(() => {
      stopAndReset(state);
      state.desiredIdentity = null;
      state.captureSuppressed = true;
      invalidateExperimentContext(state);
    });
    return state;
  });
}

function readRuntimeConfig(state: PostHogClientState): RuntimeConfig | null {
  if (state.runtimeConfigOverride !== undefined) return state.runtimeConfigOverride;
  if (state.runtimeConfigFromEnv === undefined) {
    state.runtimeConfigFromEnv = readRuntimeConfigFromEnv();
  }
  return state.runtimeConfigFromEnv;
}

function currentUrl(state: PostHogClientState): string {
  return safeCurrentUrl(state.semanticSurface);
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

function invalidateExperimentContext(state: PostHogClientState): void {
  state.experimentContextVersion += 1;
  for (const listener of [...state.experimentContextListeners]) listener();
}

function resetClientIdentity(state: PostHogClientState, activeClient: PostHog): void {
  activeClient.opt_out_capturing();
  activeClient.stopSessionRecording();
  activeClient.reset(true);
  state.appliedIdentityId = null;
  state.appliedIdentityProperties = '';
}

function applyIdentity(
  state: PostHogClientState,
  runtime: AppRuntime,
  activeClient: PostHog,
): void {
  const nextId = identifiedProfileId(state.desiredIdentity);
  const nextProperties = state.desiredIdentity
    ? `${state.desiredIdentity.plan}:${state.desiredIdentity.accountType}`
    : '';
  if (nextId === state.appliedIdentityId && nextProperties === state.appliedIdentityProperties)
    return;

  if (nextId !== state.appliedIdentityId) {
    resetClientIdentity(state, activeClient);
    if (!analyticsAllowed(runtime) || state.captureSuppressed) {
      activeClient.opt_out_capturing();
      return;
    }
    activeClient.opt_in_capturing({ captureEventName: false });
  }

  if (nextId && state.desiredIdentity) {
    activeClient.identify(nextId, {
      account_type: state.desiredIdentity.accountType,
      plan: state.desiredIdentity.plan,
    });
  }
  state.appliedIdentityId = nextId;
  state.appliedIdentityProperties = nextProperties;
}

function syncReplay(state: PostHogClientState, runtime: AppRuntime, activeClient: PostHog): void {
  if (analyticsAllowed(runtime) && !state.captureSuppressed && state.replayAllowed) {
    activeClient.startSessionRecording();
  } else {
    activeClient.stopSessionRecording();
  }
}

function flushQueue(state: PostHogClientState, runtime: AppRuntime, activeClient: PostHog): void {
  if (!analyticsAllowed(runtime) || state.captureSuppressed) {
    state.queuedEvents = [];
    return;
  }
  const events = state.queuedEvents;
  state.queuedEvents = [];
  for (const { event, params } of events) activeClient.capture(event, params);
}

async function loadClient(state: PostHogClientState, runtime: AppRuntime): Promise<PostHog | null> {
  if (state.client) return state.client;
  if (state.clientPromise) return state.clientPromise;
  const config = readRuntimeConfig(state);
  if (!config || !analyticsAllowed(runtime) || state.captureSuppressed) return null;

  const generation = state.loadGeneration;
  state.clientPromise = state
    .loader()
    .then((loadedClient) => {
      if (
        generation !== state.loadGeneration ||
        !analyticsAllowed(runtime) ||
        state.captureSuppressed
      )
        return null;
      const initialized =
        loadedClient.init(
          config.token,
          buildPostHogConfig(config, () => currentUrl(state)),
        ) ?? loadedClient;
      state.client = initialized;
      initialized.opt_in_capturing({ captureEventName: false });
      applyIdentity(state, runtime, initialized);
      initialized.reloadFeatureFlags();
      syncReplay(state, runtime, initialized);
      flushQueue(state, runtime, initialized);
      return initialized;
    })
    .catch(() => {
      state.queuedEvents = [];
      return null;
    })
    .finally(() => {
      state.clientPromise = null;
      if (
        generation !== state.loadGeneration &&
        analyticsAllowed(runtime) &&
        !state.captureSuppressed
      ) {
        void loadClient(state, runtime);
      }
    });
  return state.clientPromise;
}

function stopAndReset(state: PostHogClientState): void {
  state.loadGeneration += 1;
  state.queuedEvents = [];
  state.appliedIdentityId = null;
  state.appliedIdentityProperties = '';
  if (!state.client) return;
  state.client.set_config({ advanced_disable_flags: true });
  state.client.opt_out_capturing();
  state.client.stopSessionRecording();
  state.client.reset(true);
  state.client.opt_out_capturing();
}

function syncConsent(state: PostHogClientState, runtime: AppRuntime): void {
  const phRuntime = getAnalyticsProviderConfig('posthog', runtime);
  if (!analyticsAllowed(runtime) || !phRuntime.enabled || phRuntime.sample_rate <= 0) {
    clearRememberedExperimentVariants();
    stopAndReset(state);
    return;
  }
  if (state.captureSuppressed) {
    stopAndReset(state);
    return;
  }
  if (state.client) {
    state.client.set_config({ advanced_disable_flags: false });
    state.client.opt_in_capturing({ captureEventName: false });
    if (
      typeof (state.client as PostHog & { debug?: (enabled?: boolean) => void }).debug ===
      'function'
    ) {
      (state.client as PostHog & { debug: (enabled?: boolean) => void }).debug(
        isProviderDebugMode('posthog', runtime),
      );
    }
    applyIdentity(state, runtime, state.client);
    state.client.reloadFeatureFlags();
    syncReplay(state, runtime, state.client);
    flushQueue(state, runtime, state.client);
    return;
  }
  void loadClient(state, runtime);
}

export function initProductAnalytics(runtime: AppRuntime = currentAppRuntime()): () => void {
  const state = posthogState(runtime);
  if (state.unsubscribeConsent) return state.unsubscribeConsent;
  const onSync = () => syncConsent(state, runtime);
  const stopConsent = subscribeConsent(onSync);
  const stopRuntime = subscribeAnalyticsRuntimeConfig(onSync, runtime);
  state.unsubscribeConsent = () => {
    stopConsent();
    stopRuntime();
  };
  onSync();
  return () => {
    state.unsubscribeConsent?.();
    state.unsubscribeConsent = null;
  };
}

export function capturePostHogEvent(
  event: AnalyticsEvent,
  params: AnalyticsParams,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = posthogState(runtime);
  const phRuntime = getAnalyticsProviderConfig('posthog', runtime);
  if (
    !analyticsAllowed(runtime) ||
    state.captureSuppressed ||
    !phRuntime.enabled ||
    phRuntime.sample_rate <= 0 ||
    !readRuntimeConfig(state)
  )
    return;
  if (state.client) {
    state.client.capture(event, params);
    return;
  }
  if (state.queuedEvents.length < MAX_QUEUED_EVENTS) state.queuedEvents.push({ event, params });
  void loadClient(state, runtime);
}

export function setAnalyticsIdentity(
  identity: AnalyticsIdentity | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = posthogState(runtime);
  const contextChanged =
    experimentIdentityScope(state.desiredIdentity) !== experimentIdentityScope(identity);
  const wasSuppressed = state.captureSuppressed;
  state.desiredIdentity = identity;
  state.captureSuppressed = shouldSuppressCapture(identity);
  if (contextChanged) invalidateExperimentContext(state);

  if (state.captureSuppressed) {
    stopAndReset(state);
    return;
  }
  if (wasSuppressed) {
    syncConsent(state, runtime);
    return;
  }
  if (state.client) {
    applyIdentity(state, runtime, state.client);
    syncReplay(state, runtime, state.client);
  }
}

export function setAnalyticsSurface(
  surface: AnalyticsSurface,
  allowReplay: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = posthogState(runtime);
  state.semanticSurface = surface;
  state.replayAllowed = allowReplay;
  if (state.client) syncReplay(state, runtime, state.client);
}

export async function resolveExperimentVariant<K extends ExperimentKey>(
  key: K,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ExperimentResolution<K>> {
  const control = EXPERIMENT_VARIANTS[key][0] as ExperimentVariant<K>;
  const fallback = { assigned: false, variant: control };
  const state = posthogState(runtime);
  if (!analyticsAllowed(runtime) || state.captureSuppressed || !readRuntimeConfig(state))
    return fallback;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const activeClient = await Promise.race([
    loadClient(state, runtime),
    new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), FLAG_TIMEOUT_MS);
    }),
  ]);
  if (timeoutId) clearTimeout(timeoutId);
  if (!activeClient || !analyticsAllowed(runtime) || state.captureSuppressed) return fallback;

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
    let stopListening: () => void;
    try {
      stopListening = activeClient.onFeatureFlags((_flags, _variants, details) => {
        if (details?.errorsLoading || !analyticsAllowed(runtime) || state.captureSuppressed) {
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
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = posthogState(runtime);
  if (!state.client || !analyticsAllowed(runtime) || state.captureSuppressed) return;
  const current = state.client.getFeatureFlag(key, { fresh: true, send_event: false });
  if (!isKnownVariant(key, current) || current !== variant) return;
  state.client.getFeatureFlag(key, { fresh: true, send_event: true });
}

export function getExperimentContextVersion(runtime: AppRuntime = currentAppRuntime()): number {
  return posthogState(runtime).experimentContextVersion;
}

export function subscribeExperimentContext(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = posthogState(runtime);
  state.experimentContextListeners.add(listener);
  return () => state.experimentContextListeners.delete(listener);
}

export function resetProductAnalyticsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = posthogState(runtime);
  state.unsubscribeConsent?.();
  state.unsubscribeConsent = null;
  clearRememberedExperimentVariants();
  stopAndReset(state);
  state.client = null;
  state.clientPromise = null;
  state.runtimeConfigOverride = undefined;
  state.loader = defaultLoader;
  state.captureSuppressed = true;
  state.replayAllowed = false;
  state.semanticSurface = 'unknown';
  state.desiredIdentity = null;
  state.experimentContextVersion = 0;
  state.experimentContextListeners.clear();
}

export function setPostHogTestRuntime(
  config: RuntimeConfig | null,
  testLoader?: PostHogLoader,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = posthogState(runtime);
  state.runtimeConfigOverride = config;
  state.captureSuppressed = false;
  if (testLoader) state.loader = testLoader;
}
