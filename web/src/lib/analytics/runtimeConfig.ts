/**
 * Runtime analytics provider configuration fetched from `GET /api/analytics/config`.
 *
 * Bridges Admin Console integration toggles (`enabled`, `sample_rate`,
 * `debug_mode`, `consent_required`, `public_identifier`) into GTM, GA4
 * ecommerce, PostHog, and first-party engagement sinks while preserving strict
 * Consent Mode v2 fail-closed guarantees.
 */
import { apiUrl } from '@linearbits/shared/api';

export type AnalyticsProviderKey =
  | 'gtm'
  | 'ga4'
  | 'posthog'
  | 'first_party_engagement'
  | 'structured_logging';

export type AnalyticsProviderRuntimeConfig = {
  enabled: boolean;
  public_identifier: string;
  sample_rate: number;
  consent_required: boolean;
  debug_mode: boolean;
};

type AnalyticsConfigPayload = {
  providers?: Partial<Record<AnalyticsProviderKey, Partial<AnalyticsProviderRuntimeConfig>>>;
};

const DEFAULT_CONFIGS: Record<AnalyticsProviderKey, AnalyticsProviderRuntimeConfig> = {
  gtm: {
    enabled: true,
    public_identifier: '',
    sample_rate: 1,
    consent_required: true,
    debug_mode: false,
  },
  ga4: {
    enabled: true,
    public_identifier: '',
    sample_rate: 1,
    consent_required: true,
    debug_mode: false,
  },
  posthog: {
    enabled: true,
    public_identifier: '',
    sample_rate: 1,
    consent_required: true,
    debug_mode: false,
  },
  first_party_engagement: {
    enabled: true,
    public_identifier: '/api/engagement/events',
    sample_rate: 1,
    consent_required: true,
    debug_mode: false,
  },
  structured_logging: {
    enabled: true,
    public_identifier: 'telemetry.events',
    sample_rate: 1,
    consent_required: false,
    debug_mode: false,
  },
};

function cloneDefaults(): Record<AnalyticsProviderKey, AnalyticsProviderRuntimeConfig> {
  return {
    gtm: { ...DEFAULT_CONFIGS.gtm },
    ga4: { ...DEFAULT_CONFIGS.ga4 },
    posthog: { ...DEFAULT_CONFIGS.posthog },
    first_party_engagement: { ...DEFAULT_CONFIGS.first_party_engagement },
    structured_logging: { ...DEFAULT_CONFIGS.structured_logging },
  };
}

let activeConfigs: Record<AnalyticsProviderKey, AnalyticsProviderRuntimeConfig> = cloneDefaults();
let inflightFetch: Promise<Record<AnalyticsProviderKey, AnalyticsProviderRuntimeConfig>> | null =
  null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

function sanitizeConfig(
  key: AnalyticsProviderKey,
  raw?: Partial<AnalyticsProviderRuntimeConfig>,
): AnalyticsProviderRuntimeConfig {
  const fallback = DEFAULT_CONFIGS[key];
  if (!raw) return { ...fallback };
  const sample =
    typeof raw.sample_rate === 'number' && Number.isFinite(raw.sample_rate)
      ? Math.max(0, Math.min(1, raw.sample_rate))
      : fallback.sample_rate;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    public_identifier:
      typeof raw.public_identifier === 'string'
        ? raw.public_identifier
        : fallback.public_identifier,
    sample_rate: sample,
    consent_required:
      typeof raw.consent_required === 'boolean' ? raw.consent_required : fallback.consent_required,
    debug_mode: typeof raw.debug_mode === 'boolean' ? raw.debug_mode : fallback.debug_mode,
  };
}

export function applyAnalyticsRuntimeConfigPayload(payload: AnalyticsConfigPayload | null): void {
  const providers = payload?.providers;
  if (!providers) return;
  const next = cloneDefaults();
  (Object.keys(DEFAULT_CONFIGS) as AnalyticsProviderKey[]).forEach((key) => {
    if (providers[key]) {
      next[key] = sanitizeConfig(key, providers[key]);
    }
  });
  activeConfigs = next;
  notifyListeners();
}

/** Updates one analytics provider in place without resetting unrelated providers back to defaults. */
export function patchAnalyticsProviderConfig(
  provider: AnalyticsProviderKey,
  raw: Partial<AnalyticsProviderRuntimeConfig> | null | undefined,
): void {
  if (!raw || !Object.prototype.hasOwnProperty.call(DEFAULT_CONFIGS, provider)) return;
  activeConfigs = {
    ...activeConfigs,
    [provider]: sanitizeConfig(provider, { ...activeConfigs[provider], ...raw }),
  };
  notifyListeners();
}

export async function loadAnalyticsRuntimeConfig(
  force = false,
): Promise<Record<AnalyticsProviderKey, AnalyticsProviderRuntimeConfig>> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return activeConfigs;
  }
  if (!force && inflightFetch) return inflightFetch;
  const url = apiUrl('/api/analytics/config');
  inflightFetch = fetch(url, { credentials: 'omit' })
    .then(async (res) => {
      if (!res.ok) return activeConfigs;
      const payload = (await res.json()) as AnalyticsConfigPayload;
      applyAnalyticsRuntimeConfigPayload(payload);
      return activeConfigs;
    })
    .catch(() => activeConfigs)
    .finally(() => {
      inflightFetch = null;
    });
  return inflightFetch;
}

export function getAnalyticsProviderConfig(
  provider: AnalyticsProviderKey,
): AnalyticsProviderRuntimeConfig {
  return activeConfigs[provider] ?? DEFAULT_CONFIGS[provider];
}

export function isProviderEnabled(provider: AnalyticsProviderKey): boolean {
  return getAnalyticsProviderConfig(provider).enabled;
}

export function isProviderDebugMode(provider: AnalyticsProviderKey): boolean {
  return getAnalyticsProviderConfig(provider).debug_mode;
}

export function shouldDispatchToProvider(
  provider: AnalyticsProviderKey,
  roll: number = Math.random(),
): boolean {
  const cfg = getAnalyticsProviderConfig(provider);
  if (!cfg.enabled || cfg.sample_rate <= 0) return false;
  if (cfg.sample_rate >= 1) return true;
  return roll < cfg.sample_rate;
}

export function subscribeAnalyticsRuntimeConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setAnalyticsRuntimeConfigForTests(
  overrides: Partial<Record<AnalyticsProviderKey, Partial<AnalyticsProviderRuntimeConfig>>>,
): void {
  const next = cloneDefaults();
  (Object.keys(DEFAULT_CONFIGS) as AnalyticsProviderKey[]).forEach((key) => {
    if (overrides[key]) {
      next[key] = sanitizeConfig(key, overrides[key]);
    }
  });
  activeConfigs = next;
  notifyListeners();
}

export function resetAnalyticsRuntimeConfigForTests(): void {
  activeConfigs = cloneDefaults();
  inflightFetch = null;
  notifyListeners();
}
