import { isRecord } from '@/lib/utils/isRecord';
import { apiServerHttpBase } from '@/lib/network/apiServer';
import { isServerFailureStatus, SERVER_ERROR_MESSAGE, timeoutSignal } from '@linearbits/shared/api';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { reportBackendFailure } from '@/lib/network/backendStatus';
import { currentAccountSession } from '@/lib/session/accountSession';
import type { AIProviderId } from '@/lib/integrations/aiProviderLabels';
export type { AIProviderId } from '@/lib/integrations/aiProviderLabels';

/**
 * The account's outside connections on `/api/profiles/me/integrations`: the
 * AI-provider keys that AI Coach and the Jobs tools run on, and the storage
 * destinations Jobs exports write to. One client for Learn and Jobs.
 *
 * Every call returns a result rather than throwing or returning null: a null
 * meant both "nothing saved" and "could not reach the API", and a settings
 * panel that rendered the second as the first told someone with a saved key
 * that they had none. `status` is 0 for a transport failure; `error` is the
 * server's own sentence when it wrote one, never copy invented here.
 */

import {
  AI_PROVIDER_CATALOG,
  DEFAULT_CUSTOM_ENDPOINT_PRESETS,
  STORAGE_PROVIDER_CATALOG,
  isCustomEndpointProvider,
  isKeyOptionalProvider,
  type AIProviderDefinition,
  type AIProviderIntegrationStatus,
  type CustomEndpointPreset,
  type OpenAIIntegrationStatus,
  type StorageIntegrationStatus,
  type StorageProviderDefinition,
  type StorageProviderId,
} from './profileIntegrationsCatalog';
export {
  AI_PROVIDER_CATALOG,
  DEFAULT_CUSTOM_ENDPOINT_PRESETS,
  STORAGE_PROVIDER_CATALOG,
  isCustomEndpointProvider,
  isKeyOptionalProvider,
  type AIProviderDefinition,
  type AIProviderIntegrationStatus,
  type CustomEndpointPreset,
  type StorageIntegrationStatus,
  type StorageProviderDefinition,
  type StorageProviderId,
};

type OAuthStorageProviderId = Exclude<StorageProviderId, 's3'>;

const AI_PROVIDER_IDS = new Set<string>(AI_PROVIDER_CATALOG.map(({ id }) => id));
const STORAGE_PROVIDER_IDS = new Set<string>(STORAGE_PROVIDER_CATALOG.map(({ id }) => id));

function isAIProviderId(value: unknown): value is AIProviderId {
  return typeof value === 'string' && AI_PROVIDER_IDS.has(value);
}

export function isStorageProviderId(value: unknown): value is StorageProviderId {
  return typeof value === 'string' && STORAGE_PROVIDER_IDS.has(value);
}

export interface AIFeatureRouteConfig {
  provider: string;
  model: string;
}

export interface ProfileIntegrations {
  openai: OpenAIIntegrationStatus;
  ai?: {
    activeProvider?: AIProviderId;
    providers: AIProviderIntegrationStatus[];
    disabledProviders?: string[];
    routes?: Record<string, AIFeatureRouteConfig>;
  };
  storage?: { activeProvider?: StorageProviderId; providers: StorageIntegrationStatus[] };
}

export interface IntegrationCatalog {
  aiProviders: AIProviderDefinition[];
  customPresets?: CustomEndpointPreset[];
  localEndpointsAllowed?: boolean;
  storageProviders: StorageProviderDefinition[];
}

type Failure = { ok: false; status: number; error: string };

export type ProfileIntegrationsResult = { ok: true; data: ProfileIntegrations } | Failure;
type StorageOAuthStartResult = { ok: true; authorizationUrl: string } | Failure;
type StorageTestResult = { ok: true; testedAt: string } | Failure;

interface S3StorageConnectionInput {
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  activate?: boolean;
}

/** Raw fetches need their own cap or a hung backend never settles. */
const REQUEST_TIMEOUT_MS = 15_000;
/** The server checks a key and model with a real provider call for up to 20 seconds. */
const AI_PROVIDER_VALIDATION_TIMEOUT_MS = 30_000;
/** Storage writes verify the destination server-side before answering. */
const STORAGE_TIMEOUT_MS = 80_000;

const NETWORK_FAILURE: Failure = { ok: false, status: 0, error: 'Network error' };

function pickOptionalStrings<K extends string>(
  raw: Record<string, unknown>,
  keys: readonly K[],
): Partial<Record<K, string>> | null {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = raw[key];
    if (value !== undefined && typeof value !== 'string') return null;
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function normalizeAIStatus(raw: unknown): AIProviderIntegrationStatus | null {
  if (!isRecord(raw)) return null;
  const { provider, configured, model, active, hasKey } = raw;
  const opt = pickOptionalStrings(raw, ['hint', 'updatedAt', 'baseUrl', 'label'] as const);
  if (
    !opt ||
    !isAIProviderId(provider) ||
    typeof configured !== 'boolean' ||
    typeof model !== 'string' ||
    !model.trim() ||
    typeof active !== 'boolean' ||
    (hasKey !== undefined && typeof hasKey !== 'boolean')
  ) {
    return null;
  }
  return {
    provider,
    configured,
    ...(typeof hasKey === 'boolean' ? { hasKey } : {}),
    model: model.trim(),
    active,
    ...opt,
  };
}

function normalizeStorageStatus(raw: unknown): StorageIntegrationStatus | null {
  if (!isRecord(raw)) return null;
  const { provider, configured, authKind, active, scopes } = raw;
  const opt = pickOptionalStrings(raw, ['hint', 'accountLabel', 'tokenExpiresAt', 'updatedAt']);
  if (
    !opt ||
    !isStorageProviderId(provider) ||
    typeof configured !== 'boolean' ||
    (authKind !== 'oauth' && authKind !== 's3') ||
    typeof active !== 'boolean' ||
    (scopes !== undefined && (!Array.isArray(scopes) || scopes.some((s) => typeof s !== 'string')))
  ) {
    return null;
  }
  const config =
    raw.config === undefined
      ? undefined
      : isRecord(raw.config)
        ? pickOptionalStrings(raw.config, ['endpoint', 'region', 'bucket', 'prefix'] as const)
        : null;
  if (config === null) return null;
  return {
    provider,
    configured,
    authKind,
    active,
    ...opt,
    ...(config === undefined ? {} : { config }),
    ...(scopes === undefined ? {} : { scopes: scopes as string[] }),
  };
}

function normalizeProviderList<T extends { provider: string }>(
  raw: unknown,
  normalize: (value: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of raw) {
    const status = normalize(item);
    if (!status || seen.has(status.provider)) return null;
    seen.add(status.provider);
    out.push(status);
  }
  return out;
}

/** The one shape check every read and write answer goes through. */
function normalizeProfileIntegrations(value: unknown): ProfileIntegrations | null {
  if (!isRecord(value) || !isRecord(value.openai)) return null;
  const openaiOpt = pickOptionalStrings(value.openai, ['hint'] as const);
  const { configured } = value.openai;
  if (!openaiOpt || typeof configured !== 'boolean') return null;
  const result: ProfileIntegrations = { openai: { configured, ...openaiOpt } };
  if (value.ai !== undefined) {
    if (!isRecord(value.ai)) return null;
    const providers = normalizeProviderList(value.ai.providers, normalizeAIStatus);
    const activeProvider = value.ai.activeProvider;
    if (!providers || (activeProvider !== undefined && !isAIProviderId(activeProvider))) {
      return null;
    }
    const disabledProviders = Array.isArray(value.ai.disabledProviders)
      ? value.ai.disabledProviders.filter((p): p is string => typeof p === 'string')
      : undefined;
    let routes: Record<string, AIFeatureRouteConfig> | undefined;
    if (isRecord(value.ai.routes)) {
      routes = {};
      for (const [feat, r] of Object.entries(value.ai.routes)) {
        if (isRecord(r) && typeof r.provider === 'string' && typeof r.model === 'string') {
          routes[feat] = { provider: r.provider, model: r.model };
        }
      }
    }
    result.ai = {
      providers,
      ...(activeProvider === undefined ? {} : { activeProvider }),
      ...(disabledProviders === undefined ? {} : { disabledProviders }),
      ...(routes === undefined ? {} : { routes }),
    };
  }
  if (value.storage !== undefined) {
    if (!isRecord(value.storage)) return null;
    const providers = normalizeProviderList(value.storage.providers, normalizeStorageStatus);
    const activeProvider = value.storage.activeProvider;
    if (!providers || (activeProvider !== undefined && !isStorageProviderId(activeProvider))) {
      return null;
    }
    result.storage = { providers, ...(activeProvider === undefined ? {} : { activeProvider }) };
  }
  return result;
}

function serverError(body: unknown, status: number): string {
  if (isServerFailureStatus(status)) {
    return SERVER_ERROR_MESSAGE;
  }
  if (isRecord(body)) {
    const nested = isRecord(body.error) ? body.error.message : undefined;
    const candidate = [
      body.detail,
      typeof body.error === 'string' ? body.error : undefined,
      nested,
      body.title,
    ].find((v): v is string => typeof v === 'string' && v.trim() !== '');
    if (candidate) return candidate.trim();
  }
  return `Request failed (${status})`;
}

async function send(
  path: string,
  init: { method?: 'GET' | 'PUT' | 'PATCH' | 'DELETE' | 'POST'; body?: object; timeoutMs?: number },
): Promise<{ ok: true; status: number; body: unknown } | Failure> {
  const identityEpoch = currentAccountSession().identityEpoch;
  try {
    const res = await fetch(`${apiServerHttpBase()}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: timeoutSignal(init.timeoutMs ?? REQUEST_TIMEOUT_MS),
      ...(init.body
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) }
        : {}),
    });
    if (currentAccountSession().identityEpoch !== identityEpoch) {
      return { ok: false, status: 0, error: 'Request audience changed' };
    }
    if (res.status === 401) publishSessionUnauthorized(path);
    else if (res.status >= 500) reportBackendFailure(path.split(/[?#]/)[0] ?? path, res.status);
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, error: serverError(body, res.status) };
    return { ok: true, status: res.status, body };
  } catch {
    return NETWORK_FAILURE;
  }
}

async function integrationsCall(
  path: string,
  init: Parameters<typeof send>[1] = {},
): Promise<ProfileIntegrationsResult> {
  const res = await send(path, init);
  if (!res.ok) return res;
  const data = normalizeProfileIntegrations(res.body);
  return data
    ? { ok: true, data }
    : { ok: false, status: res.status, error: 'Unexpected response' };
}

const INTEGRATIONS_PATH = '/api/profiles/me/integrations';

function invalid(error: string): Promise<Failure> {
  return Promise.resolve({ ok: false, status: 400, error });
}

/** Read the account's integration status. */
export function getProfileIntegrations(): Promise<ProfileIntegrationsResult> {
  return integrationsCall(INTEGRATIONS_PATH);
}

function normalizeCatalog(value: unknown): IntegrationCatalog | null {
  if (!isRecord(value) || !Array.isArray(value.aiProviders)) return null;
  if (!Array.isArray(value.storageProviders)) return null;
  const aiProviders: AIProviderDefinition[] = [];
  for (const raw of value.aiProviders) {
    if (
      !isRecord(raw) ||
      !isAIProviderId(raw.id) ||
      typeof raw.label !== 'string' ||
      typeof raw.defaultModel !== 'string' ||
      typeof raw.keyPlaceholder !== 'string' ||
      typeof raw.description !== 'string'
    ) {
      return null;
    }
    const category =
      raw.category === 'cloud' || raw.category === 'local' || raw.category === 'custom'
        ? raw.category
        : undefined;
    const suggestedModels = Array.isArray(raw.suggestedModels)
      ? raw.suggestedModels.filter((m): m is string => typeof m === 'string')
      : undefined;
    const keyPrefixes = Array.isArray(raw.keyPrefixes)
      ? raw.keyPrefixes.filter((p): p is string => typeof p === 'string')
      : undefined;
    aiProviders.push({
      id: raw.id,
      label: raw.label,
      ...(category !== undefined ? { category } : {}),
      defaultModel: raw.defaultModel,
      ...(suggestedModels !== undefined ? { suggestedModels } : {}),
      keyPlaceholder: raw.keyPlaceholder,
      ...(keyPrefixes !== undefined ? { keyPrefixes } : {}),
      ...(typeof raw.requiresKey === 'boolean' ? { requiresKey: raw.requiresKey } : {}),
      ...(typeof raw.requiresBaseUrl === 'boolean' ? { requiresBaseUrl: raw.requiresBaseUrl } : {}),
      ...(typeof raw.defaultBaseUrl === 'string' ? { defaultBaseUrl: raw.defaultBaseUrl } : {}),
      ...(typeof raw.createKeyUrl === 'string' ? { createKeyUrl: raw.createKeyUrl } : {}),
      description: raw.description,
    });
  }
  const customPresets: CustomEndpointPreset[] = [];
  if (Array.isArray(value.customPresets)) {
    for (const preset of value.customPresets) {
      if (
        isRecord(preset) &&
        typeof preset.id === 'string' &&
        typeof preset.label === 'string' &&
        typeof preset.baseUrl === 'string' &&
        typeof preset.defaultModel === 'string' &&
        typeof preset.description === 'string'
      ) {
        const presetModels = Array.isArray(preset.suggestedModels)
          ? preset.suggestedModels.filter((m): m is string => typeof m === 'string')
          : undefined;
        customPresets.push({
          id: preset.id,
          label: preset.label,
          baseUrl: preset.baseUrl,
          defaultModel: preset.defaultModel,
          ...(presetModels !== undefined ? { suggestedModels: presetModels } : {}),
          ...(typeof preset.createKeyUrl === 'string' ? { createKeyUrl: preset.createKeyUrl } : {}),
          description: preset.description,
        });
      }
    }
  }
  const storageProviders: StorageProviderDefinition[] = [];
  for (const raw of value.storageProviders) {
    if (
      !isRecord(raw) ||
      !isStorageProviderId(raw.id) ||
      typeof raw.label !== 'string' ||
      (raw.authKind !== 'oauth' && raw.authKind !== 's3') ||
      typeof raw.description !== 'string' ||
      typeof raw.available !== 'boolean'
    ) {
      return null;
    }
    storageProviders.push({
      id: raw.id,
      label: raw.label,
      authKind: raw.authKind,
      description: raw.description,
      available: raw.available,
    });
  }
  return {
    aiProviders,
    customPresets: customPresets.length > 0 ? customPresets : [...DEFAULT_CUSTOM_ENDPOINT_PRESETS],
    localEndpointsAllowed:
      typeof value.localEndpointsAllowed === 'boolean' ? value.localEndpointsAllowed : false,
    storageProviders,
  };
}

/** The server's provider catalog (which storage providers are configured); null when unreadable. */
export async function getIntegrationCatalog(): Promise<IntegrationCatalog | null> {
  const res = await send('/api/integrations/catalog', {});
  return res.ok ? normalizeCatalog(res.body) : null;
}

function emitAIProviderChanged(res: ProfileIntegrationsResult): ProfileIntegrationsResult {
  if (res.ok && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('linearbits:ai-provider-changed'));
  }
  return res;
}

export function connectAIProvider(input: {
  provider: AIProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
  label?: string;
  activate?: boolean;
}): Promise<ProfileIntegrationsResult> {
  const apiKey = input.apiKey.trim();
  const model = input.model.trim();
  const baseUrl = input.baseUrl?.trim() ?? '';
  const label = input.label?.trim() ?? '';
  if (!isAIProviderId(input.provider)) return invalid('Unsupported AI provider.');
  if (!apiKey && !isKeyOptionalProvider(input.provider)) return invalid('Enter an API key.');
  if (input.provider === 'custom' && !baseUrl) return invalid('Enter a base URL.');
  if (!model) return invalid('Enter a model.');
  const body: Record<string, unknown> = {
    apiKey,
    model,
    activate: input.activate ?? false,
  };
  if (isCustomEndpointProvider(input.provider) && baseUrl) {
    body.baseUrl = baseUrl;
  }
  if (label) {
    body.label = label;
  }
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/${encodeURIComponent(input.provider)}`, {
    method: 'PUT',
    body,
    timeoutMs: AI_PROVIDER_VALIDATION_TIMEOUT_MS,
  }).then(emitAIProviderChanged);
}

export function updateAIProviderModel(
  provider: AIProviderId,
  model: string,
  extra?: { baseUrl?: string; label?: string },
): Promise<ProfileIntegrationsResult> {
  const trimmed = model.trim();
  if (!trimmed) return invalid('Enter a model.');
  const body: Record<string, unknown> = { model: trimmed };
  if (extra?.baseUrl !== undefined) body.baseUrl = extra.baseUrl.trim();
  if (extra?.label !== undefined) body.label = extra.label.trim();
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/${encodeURIComponent(provider)}`, {
    method: 'PATCH',
    body,
    timeoutMs: AI_PROVIDER_VALIDATION_TIMEOUT_MS,
  }).then(emitAIProviderChanged);
}

export function verifyAIProvider(provider: AIProviderId): Promise<ProfileIntegrationsResult> {
  if (!isAIProviderId(provider)) return invalid('Unsupported AI provider.');
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/${encodeURIComponent(provider)}/verify`, {
    method: 'POST',
    timeoutMs: AI_PROVIDER_VALIDATION_TIMEOUT_MS,
  }).then(emitAIProviderChanged);
}

export function disconnectAIProvider(provider: AIProviderId): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/${encodeURIComponent(provider)}`, {
    method: 'DELETE',
  }).then(emitAIProviderChanged);
}

export function activateAIProvider(
  provider: AIProviderId | 'platform',
): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/runtime`, {
    method: 'PATCH',
    body: { provider },
  }).then(emitAIProviderChanged);
}

export function updateAIFeatureRoutes(
  routes: Record<string, AIFeatureRouteConfig>,
): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/ai/routes`, {
    method: 'PUT',
    body: { routes },
  }).then(emitAIProviderChanged);
}

const OAUTH_HOSTS: Record<OAuthStorageProviderId, string> = {
  google_drive: 'accounts.google.com',
  onedrive: 'login.microsoftonline.com',
  dropbox: 'www.dropbox.com',
};

/**
 * Start a storage OAuth grant. The provider redirects back to the API, which
 * lands the browser on `/profile?storageProvider=…&storageStatus=…#integrations`.
 */
export async function startStorageOAuth(
  provider: OAuthStorageProviderId,
  activate = false,
): Promise<StorageOAuthStartResult> {
  const res = await send(
    `${INTEGRATIONS_PATH}/storage/${encodeURIComponent(provider)}/oauth/start`,
    { method: 'POST', body: { activate }, timeoutMs: STORAGE_TIMEOUT_MS },
  );
  if (!res.ok) return res;
  const url = isRecord(res.body) ? res.body.authorizationUrl : undefined;
  let parsed: URL | null = null;
  try {
    parsed = typeof url === 'string' ? new URL(url) : null;
  } catch {
    parsed = null;
  }
  if (!parsed || parsed.protocol !== 'https:' || parsed.hostname !== OAUTH_HOSTS[provider]) {
    return { ok: false, status: res.status, error: 'Unexpected response' };
  }
  return { ok: true, authorizationUrl: parsed.toString() };
}

export function connectS3Storage(
  input: S3StorageConnectionInput,
): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/storage/s3`, {
    method: 'PUT',
    timeoutMs: STORAGE_TIMEOUT_MS,
    body: {
      endpoint: input.endpoint.trim(),
      region: input.region.trim(),
      bucket: input.bucket.trim(),
      prefix: input.prefix.trim(),
      accessKeyId: input.accessKeyId.trim(),
      secretAccessKey: input.secretAccessKey.trim(),
      sessionToken: input.sessionToken?.trim() ?? '',
      activate: input.activate ?? false,
    },
  });
}

export function disconnectStorageProvider(
  provider: StorageProviderId,
): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/storage/${encodeURIComponent(provider)}`, {
    method: 'DELETE',
  });
}

export function activateStorageProvider(
  provider: StorageProviderId,
): Promise<ProfileIntegrationsResult> {
  return integrationsCall(`${INTEGRATIONS_PATH}/storage/runtime`, {
    method: 'PATCH',
    body: { provider },
  });
}

export async function testStorageProvider(provider: StorageProviderId): Promise<StorageTestResult> {
  const res = await send(`${INTEGRATIONS_PATH}/storage/${encodeURIComponent(provider)}/test`, {
    method: 'POST',
    timeoutMs: STORAGE_TIMEOUT_MS,
  });
  if (!res.ok) return res;
  const testedAt = isRecord(res.body) ? res.body.testedAt : undefined;
  return typeof testedAt === 'string'
    ? { ok: true, testedAt }
    : { ok: false, status: res.status, error: 'Unexpected response' };
}
