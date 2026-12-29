import { safeLocal } from '@/lib/persistence/safeStorage';
import { platformFetchResult, platformRefusalWords } from '@/platform/api/platformClient';
import {
  FREE_RESOURCES,
  type FreeResource,
  type FreeResourceSource,
  type ResourceLaneId,
} from './freeResources';

const LOCAL_KEY = 'linear-youtube-studio:resources:v1';
const LANES = new Set<ResourceLaneId>([
  'ideas',
  'script',
  'record',
  'edit',
  'images',
  'footage',
  'sound',
  'post',
]);

export type ResourcePersistence = 'database' | 'memory';

export interface ResourceLibrarySnapshot {
  resources: FreeResource[];
  seededAt: string | null;
  persisted: ResourcePersistence;
}

export interface ResourceDraft {
  name: string;
  url: string;
  lane: ResourceLaneId;
  summary: string;
  license: string;
  sourceUrl: string;
}

interface ResourceWire {
  id?: string;
  name?: string;
  url?: string;
  lane?: string;
  summary?: string;
  license?: string;
  source?: { url?: string; forge?: string } | null;
  sortOrder?: number;
  /** The server sends archivedAt; the browser cache also keeps archived. */
  archived?: boolean;
  archivedAt?: string | null;
}

function canSyncResources(): boolean {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return false;
  if (import.meta.env.MODE !== 'test') return true;
  return Boolean((window.fetch as { mock?: unknown }).mock);
}

function isLane(value: string): value is ResourceLaneId {
  return LANES.has(value as ResourceLaneId);
}

function forgeOf(url: string, explicit?: string): FreeResourceSource['forge'] {
  if (explicit === 'github' || explicit === 'gitlab' || explicit === 'other') return explicit;
  try {
    const host = new URL(url).hostname;
    if (host === 'github.com') return 'github';
    if (host === 'gitlab.com' || host.startsWith('gitlab.')) return 'gitlab';
  } catch {
    return 'other';
  }
  return 'other';
}

/** Only http(s) resource URLs are accepted from storage, wire responses, or links. */
export function safeResourceUrl(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function resourceFromWire(raw: ResourceWire): FreeResource | null {
  if (!raw || !raw.id || !raw.name || !raw.url || !raw.lane || !isLane(raw.lane)) return null;
  const url = safeResourceUrl(raw.url);
  if (!url) return null;
  const sourceUrl = safeResourceUrl(raw.source?.url);
  const resource: FreeResource = {
    id: raw.id,
    name: raw.name,
    url,
    lane: raw.lane,
    summary: raw.summary ?? '',
    license: raw.license ?? '',
  };
  if (sourceUrl) {
    resource.source = { url: sourceUrl, forge: forgeOf(sourceUrl, raw.source?.forge) };
  }
  const archivedAt = typeof raw.archivedAt === 'string' ? raw.archivedAt : '';
  if (raw.archived === true || archivedAt) {
    resource.archived = true;
    if (archivedAt) resource.archivedAt = archivedAt;
  }
  return resource;
}

function readCache(): FreeResource[] | null {
  const raw = safeLocal.getItem(LOCAL_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { resources?: ResourceWire[] };
    if (!Array.isArray(parsed.resources)) return null;
    const resources = parsed.resources
      .map((item) => resourceFromWire(item))
      .filter((item): item is FreeResource => item !== null);
    return resources.length > 0 ? resources : null;
  } catch {
    return null;
  }
}

export function cachedResourceLibrary(): FreeResource[] {
  return readCache() ?? FREE_RESOURCES.map((item) => ({ ...item }));
}

export function rememberResourceLibrary(resources: readonly FreeResource[]) {
  safeLocal.setItem(LOCAL_KEY, JSON.stringify({ resources }));
}

type ResourceReply =
  { ok: true; data: Record<string, unknown> | null } | { ok: false; error: string };

const UNREACHABLE = 'Could not reach the studio database.';

/**
 * One studio-library request through the platform client, so a 401 reaches the
 * session signal like every other call. A refusal carries the server's own words
 * only when it wrote them for the reader; outages and bodiless replies get the
 * caller's `generic` and `fallback` sentences.
 */
async function resourceRequest(
  path: string,
  init: RequestInit,
  copy: { generic: string; fallback: string },
): Promise<ResourceReply> {
  const result = await platformFetchResult<Record<string, unknown>>(path, init);
  if (result.ok) return { ok: true, data: result.data };
  if (result.status === 0) return { ok: false, error: UNREACHABLE };
  if (result.status >= 500 && result.status !== 501 && result.status !== 503) {
    return { ok: false, error: copy.generic };
  }
  return { ok: false, error: platformRefusalWords(result) ?? copy.fallback };
}

function snapshotFrom(data: Record<string, unknown> | null): ResourceLibrarySnapshot | null {
  if (!data || !Array.isArray(data.resources)) return null;
  const persisted = data.persisted === 'database' ? 'database' : 'memory';
  const resources = data.resources
    .map((item) => resourceFromWire(item as ResourceWire))
    .filter((item): item is FreeResource => item !== null);
  return {
    resources,
    seededAt: typeof data.seededAt === 'string' ? data.seededAt : null,
    persisted,
  };
}

export async function loadResourceLibrary(
  signal?: AbortSignal,
): Promise<{ ok: true; snapshot: ResourceLibrarySnapshot } | { ok: false }> {
  if (!canSyncResources()) return { ok: false };
  const res = await resourceRequest('/api/admin/youtube/resources', signal ? { signal } : {}, {
    generic: '',
    fallback: '',
  });
  if (!res.ok) return { ok: false };
  const snapshot = snapshotFrom(res.data);
  return snapshot ? { ok: true, snapshot } : { ok: false };
}

export async function seedResourceLibrary(
  resources: readonly FreeResource[],
): Promise<{ ok: true; snapshot: ResourceLibrarySnapshot } | { ok: false; error: string }> {
  if (!canSyncResources()) return { ok: false, error: UNREACHABLE };
  const res = await resourceRequest(
    '/api/admin/youtube/resources/seed',
    {
      method: 'POST',
      body: JSON.stringify({
        resources: resources.map((item, index) => ({
          id: item.id,
          name: item.name,
          url: item.url,
          lane: item.lane,
          summary: item.summary,
          license: item.license,
          sourceUrl: item.source?.url ?? '',
          sourceForge: item.source?.forge ?? '',
          sortOrder: index,
        })),
      }),
    },
    {
      generic: 'Could not save the library. Please try again.',
      fallback: 'Could not save the library.',
    },
  );
  if (!res.ok) return res;
  const snapshot = snapshotFrom(res.data);
  return snapshot ? { ok: true, snapshot } : { ok: false, error: 'Could not save the library.' };
}

export async function saveStudioResource(
  draft: ResourceDraft,
  id?: string,
): Promise<
  | { ok: true; resource: FreeResource; persisted: ResourcePersistence }
  | { ok: false; error: string }
> {
  if (!canSyncResources()) return { ok: false, error: UNREACHABLE };
  const res = await resourceRequest(
    id ? `/api/admin/youtube/resources/${encodeURIComponent(id)}` : '/api/admin/youtube/resources',
    {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify({
        name: draft.name,
        url: draft.url,
        lane: draft.lane,
        summary: draft.summary,
        license: draft.license,
        sourceUrl: draft.sourceUrl,
      }),
    },
    { generic: 'Could not save the link. Please try again.', fallback: 'Could not save the link.' },
  );
  if (!res.ok) return res;
  const resource = resourceFromWire((res.data?.resource ?? null) as ResourceWire);
  if (!resource) return { ok: false, error: 'Could not save the link.' };
  return {
    ok: true,
    resource,
    persisted: res.data?.persisted === 'database' ? 'database' : 'memory',
  };
}

/** Archives (or restores) one link; nothing is deleted and the link keeps its fields. */
export async function setStudioResourceArchived(
  resource: FreeResource,
  archived: boolean,
): Promise<
  | { ok: true; resource: FreeResource; persisted: ResourcePersistence }
  | { ok: false; error: string }
> {
  if (!canSyncResources()) return { ok: false, error: UNREACHABLE };
  const res = await resourceRequest(
    `/api/admin/youtube/resources/${encodeURIComponent(resource.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        name: resource.name,
        url: resource.url,
        lane: resource.lane,
        summary: resource.summary,
        license: resource.license,
        sourceUrl: resource.source?.url ?? '',
        sourceForge: resource.source?.forge ?? '',
        archived,
      }),
    },
    {
      generic: 'Could not update the archive. Please try again.',
      fallback: 'Could not update the archive.',
    },
  );
  if (!res.ok) return res;
  const saved = resourceFromWire((res.data?.resource ?? null) as ResourceWire);
  if (!saved) return { ok: false, error: 'Could not update the archive.' };
  return {
    ok: true,
    resource: saved,
    persisted: res.data?.persisted === 'database' ? 'database' : 'memory',
  };
}

export async function deleteStudioResource(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canSyncResources()) return { ok: false, error: UNREACHABLE };
  const res = await resourceRequest(
    `/api/admin/youtube/resources/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    {
      generic: 'Could not remove the link. Please try again.',
      fallback: 'Could not remove the link.',
    },
  );
  return res.ok ? { ok: true } : res;
}

export function localResourceFromDraft(draft: ResourceDraft): FreeResource {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `local-${crypto.randomUUID().slice(0, 8)}`
      : `local-${Date.now().toString(36)}`;
  const resource: FreeResource = {
    id,
    name: draft.name.trim(),
    url: draft.url.trim(),
    lane: draft.lane,
    summary: draft.summary.trim(),
    license: draft.license.trim(),
  };
  const sourceUrl = draft.sourceUrl.trim();
  if (sourceUrl) resource.source = { url: sourceUrl, forge: forgeOf(sourceUrl) };
  return resource;
}
