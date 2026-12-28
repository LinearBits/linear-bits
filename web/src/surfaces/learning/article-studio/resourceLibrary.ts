import { safeLocal } from '@/lib/persistence/safeStorage';
import { apiUrl } from '@linearbits/shared/api/request';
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

async function readBody(res: Response): Promise<Record<string, unknown> | null> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return data;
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
  try {
    const res = await window.fetch(apiUrl('/api/admin/youtube/resources'), {
      credentials: 'include',
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) return { ok: false };
    const snapshot = snapshotFrom(await readBody(res));
    return snapshot ? { ok: true, snapshot } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function seedResourceLibrary(
  resources: readonly FreeResource[],
): Promise<{ ok: true; snapshot: ResourceLibrarySnapshot } | { ok: false; error: string }> {
  if (!canSyncResources()) return { ok: false, error: 'Could not reach the studio database.' };
  try {
    const res = await window.fetch(apiUrl('/api/admin/youtube/resources/seed'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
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
    });
    const data = await readBody(res);
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status >= 500 && res.status !== 501 && res.status !== 503
            ? 'Could not save the library. Please try again.'
            : (typeof data?.detail === 'string' && data.detail.trim()) ||
              (typeof data?.error === 'string' && data.error.trim()) ||
              (typeof data?.title === 'string' && data.title.trim()) ||
              'Could not save the library.',
      };
    }
    const snapshot = snapshotFrom(data);
    return snapshot ? { ok: true, snapshot } : { ok: false, error: 'Could not save the library.' };
  } catch {
    return { ok: false, error: 'Could not reach the studio database.' };
  }
}

export async function saveStudioResource(
  draft: ResourceDraft,
  id?: string,
): Promise<
  | { ok: true; resource: FreeResource; persisted: ResourcePersistence }
  | { ok: false; error: string }
> {
  if (!canSyncResources()) return { ok: false, error: 'Could not reach the studio database.' };
  try {
    const res = await window.fetch(
      apiUrl(
        id
          ? `/api/admin/youtube/resources/${encodeURIComponent(id)}`
          : '/api/admin/youtube/resources',
      ),
      {
        method: id ? 'PUT' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draft.name,
          url: draft.url,
          lane: draft.lane,
          summary: draft.summary,
          license: draft.license,
          sourceUrl: draft.sourceUrl,
        }),
      },
    );
    const data = await readBody(res);
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status >= 500 && res.status !== 501 && res.status !== 503
            ? 'Could not save the link. Please try again.'
            : (typeof data?.detail === 'string' && data.detail.trim()) ||
              (typeof data?.error === 'string' && data.error.trim()) ||
              (typeof data?.title === 'string' && data.title.trim()) ||
              'Could not save the link.',
      };
    }
    const resource = resourceFromWire((data?.resource ?? null) as ResourceWire);
    if (!resource) return { ok: false, error: 'Could not save the link.' };
    return {
      ok: true,
      resource,
      persisted: data?.persisted === 'database' ? 'database' : 'memory',
    };
  } catch {
    return { ok: false, error: 'Could not reach the studio database.' };
  }
}

/** Archives (or restores) one link; nothing is deleted and the link keeps its fields. */
export async function setStudioResourceArchived(
  resource: FreeResource,
  archived: boolean,
): Promise<
  | { ok: true; resource: FreeResource; persisted: ResourcePersistence }
  | { ok: false; error: string }
> {
  if (!canSyncResources()) return { ok: false, error: 'Could not reach the studio database.' };
  try {
    const res = await window.fetch(
      apiUrl(`/api/admin/youtube/resources/${encodeURIComponent(resource.id)}`),
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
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
    );
    const data = await readBody(res);
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status >= 500 && res.status !== 501 && res.status !== 503
            ? 'Could not update the archive. Please try again.'
            : (typeof data?.detail === 'string' && data.detail.trim()) ||
              (typeof data?.error === 'string' && data.error.trim()) ||
              (typeof data?.title === 'string' && data.title.trim()) ||
              'Could not update the archive.',
      };
    }
    const saved = resourceFromWire((data?.resource ?? null) as ResourceWire);
    if (!saved) return { ok: false, error: 'Could not update the archive.' };
    return {
      ok: true,
      resource: saved,
      persisted: data?.persisted === 'database' ? 'database' : 'memory',
    };
  } catch {
    return { ok: false, error: 'Could not reach the studio database.' };
  }
}

export async function deleteStudioResource(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canSyncResources()) return { ok: false, error: 'Could not reach the studio database.' };
  try {
    const res = await window.fetch(
      apiUrl(`/api/admin/youtube/resources/${encodeURIComponent(id)}`),
      {
        method: 'DELETE',
        credentials: 'include',
      },
    );
    if (!res.ok) {
      const data = await readBody(res);
      return {
        ok: false,
        error:
          res.status >= 500 && res.status !== 501 && res.status !== 503
            ? 'Could not remove the link. Please try again.'
            : (typeof data?.detail === 'string' && data.detail.trim()) ||
              (typeof data?.error === 'string' && data.error.trim()) ||
              (typeof data?.title === 'string' && data.title.trim()) ||
              'Could not remove the link.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the studio database.' };
  }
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
