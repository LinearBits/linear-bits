import type { PostHog } from 'posthog-js';

import { analyticsAllowed, subscribeConsent } from '../consent/consentStore';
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

function currentUrl(): string {
  return safeCurrentUrl(semanticSurface);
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
      const initialized =
        loadedClient.init(config.token, buildPostHogConfig(config, currentUrl)) ?? loadedClient;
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
