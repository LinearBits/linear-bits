import { isRecord } from '@/lib/utils/isRecord';
import { apiServerHttpBase } from '@/lib/network/apiServer';
import {
  isServerFailureStatus,
  requestAbortScope,
  SERVER_ERROR_MESSAGE,
} from '@linearbits/shared/api';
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
  isCustomEndpointProvider,
  isKeyOptionalProvider,
  type StorageProviderId,
} from './profileIntegrationsCatalog';
import {
  isAIProviderId,
  normalizeCatalog,
  normalizeProfileIntegrations,
  type AIFeatureRouteConfig,
  type IntegrationCatalog,
  type ProfileIntegrations,
} from './profileIntegrationsResponse';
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
} from './profileIntegrationsCatalog';

export {
  isStorageProviderId,
  type AIFeatureRouteConfig,
  type IntegrationCatalog,
  type ProfileIntegrations,
} from './profileIntegrationsResponse';

type OAuthStorageProviderId = Exclude<StorageProviderId, 's3'>;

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

const AUDIENCE_CHANGED: Failure = { ok: false, status: 0, error: 'Request audience changed' };
const NETWORK_FAILURE: Failure = { ok: false, status: 0, error: 'Network error' };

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
  const audience = currentAccountSession().signal;
  const request = requestAbortScope(audience, init.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${apiServerHttpBase()}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: request.signal,
      ...(init.body
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) }
        : {}),
    });
    if (audience.aborted) return AUDIENCE_CHANGED;
    if (res.status === 401) publishSessionUnauthorized(path);
    else if (res.status >= 500) reportBackendFailure(path.split(/[?#]/)[0] ?? path, res.status);
    const body: unknown = await res.json().catch(() => null);
    if (audience.aborted) return AUDIENCE_CHANGED;
    if (!res.ok) return { ok: false, status: res.status, error: serverError(body, res.status) };
    return { ok: true, status: res.status, body };
  } catch {
    return audience.aborted ? AUDIENCE_CHANGED : NETWORK_FAILURE;
  } finally {
    request.cleanup();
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
