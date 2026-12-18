import { platformFetchResult, type PlatformResult } from './platformClient';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import type { ServerSearchHit } from '@/lib/search/types';

interface SearchApiResponse {
  hits: ServerSearchHit[];
}

/**
 * Full-text search over signed-in user data (plans, resumes, interviews, canvases).
 * Pass an AbortSignal to cancel a superseded query so a slow earlier typeahead
 * request can't resolve after a newer one and clobber the results.
 */
export async function searchServer(
  query: string,
  limit = 20,
  signal?: AbortSignal,
  options?: {
    scope?: ActiveProductMode;
    tenantId?: string;
  },
): Promise<PlatformResult<ServerSearchHit[]>> {
  const q = query.trim();
  if (q.length < 2) return { ok: true, status: 200, data: [] };
  const params = new URLSearchParams({ q, limit: String(limit) });
  if (options?.scope) params.set('scope', options.scope);
  if (options?.tenantId) params.set('tenant_id', options.tenantId);
  const res = await platformFetchResult<SearchApiResponse>(
    `/api/search?${params}`,
    signal ? { signal } : {},
  );
  if (!res.ok) return res;
  return { ok: true, status: res.status, data: res.data?.hits ?? [] };
}
