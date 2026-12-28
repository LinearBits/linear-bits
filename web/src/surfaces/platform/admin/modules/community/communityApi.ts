import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import { apiUrl } from '@linearbits/shared/api/request';

/** Entity kinds a comment or an orbit reaction can hang on. */
export const COMMENT_ENTITY_TYPES = [
  'item',
  'memory_room',
  'plan_template',
  'topic',
  'course',
  'scene',
  'article',
] as const;
/** Entity kinds a content reaction can hang on. Room votes live on the orbit (migration 320). */
export const CONTENT_REACTION_ENTITY_TYPES = ['scene', 'animation', 'game'] as const;
export const COMMUNITY_ENTITY_TYPES = [...COMMENT_ENTITY_TYPES, 'animation', 'game'] as const;
export type CommunityEntityType = (typeof COMMUNITY_ENTITY_TYPES)[number];

/** Orbit shell vocabulary (migration 296), in display order. */
export const ORBIT_REACTIONS = ['locks-in', 'over-the-top', 'hard-to-picture'] as const;

export type CommunityOverview = {
  available: boolean;
  comments: { total: number; live: number; deleted: number; last7d: number; last30d: number };
  reactions: {
    orbitTotal: number;
    orbitLast7d: number;
    contentTotal: number;
    contentLast7d: number;
  };
  topEntities: {
    entityType: string;
    entityId: string;
    comments: number;
    reactions: number;
  }[];
};

export type CommunityComment = {
  id: string;
  entityType: string;
  entityId: string;
  profileId: string | null;
  authorEmail: string | null;
  authorName: string | null;
  reaction: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  deletedByProfileId: string | null;
  /** The author removed it; Restore is refused (409) for such rows. */
  deletedBySelf?: boolean;
};

export type CommunityCommentDetail = CommunityComment & { thread: CommunityComment[] };

export type CommentStatusFilter = 'live' | 'deleted' | 'all';

export const COMMENT_STATUS_FILTERS: readonly CommentStatusFilter[] = ['live', 'deleted', 'all'];

export function parseCommentStatus(value: string | null): CommentStatusFilter {
  return value === 'deleted' || value === 'all' ? value : 'live';
}

/** The comment list's filter, exactly as it lives in the URL (all strings). */
export type CommentFilters = {
  q: string;
  entityType: string;
  status: CommentStatusFilter;
  profileId: string;
};

export const EMPTY_COMMENT_FILTERS: CommentFilters = {
  q: '',
  entityType: '',
  status: 'live',
  profileId: '',
};

/** One entity's reaction tallies; `counts` keys are the reaction vocabulary. */
export type ReactionRow = {
  entityType: string;
  entityId: string;
  counts: Record<string, number>;
  total: number;
  lastAt: string | null;
};

export type ReactionSort = 'total' | 'recent';

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** `available` is false when the backing table is missing on this environment. */
export type Page<T> = { available: boolean; items: T[]; total: number };

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validPage<T>(data: unknown): data is Page<T> {
  const page = data as { items?: unknown; total?: unknown } | null;
  return Array.isArray(page?.items) && isCount(page.total);
}

async function getPage<T>(path: string, invalid: string): Promise<Result<Page<T>>> {
  const res = await platformFetchStatus<{
    available?: boolean;
    items: T[] | null;
    total: number;
  }>(path);
  if (!res.ok) return { ok: false, error: res.error };
  if (res.data?.available === false) {
    return { ok: true, data: { available: false, items: [], total: 0 } };
  }
  const data = { available: true, items: res.data?.items ?? [], total: res.data?.total };
  if (!validPage<T>(data)) return { ok: false, error: invalid };
  return { ok: true, data };
}

const BASE = '/api/admin/community';

export async function fetchCommunityOverview(): Promise<Result<CommunityOverview>> {
  const res = await platformFetchStatus<Partial<CommunityOverview>>(`${BASE}/overview`);
  if (!res.ok) return { ok: false, error: res.error };
  const body = res.data;
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Community overview response is invalid.' };
  }
  const zero = { total: 0, live: 0, deleted: 0, last7d: 0, last30d: 0 };
  return {
    ok: true,
    data: {
      available: body.available !== false,
      comments: { ...zero, ...(body.comments ?? {}) },
      reactions: {
        orbitTotal: 0,
        orbitLast7d: 0,
        contentTotal: 0,
        contentLast7d: 0,
        ...(body.reactions ?? {}),
      },
      topEntities: Array.isArray(body.topEntities) ? body.topEntities : [],
    },
  };
}

/** `GET /api/admin/community/comments` query for a filter and a page window. */
function commentListQuery(filters: CommentFilters, page: number, pageSize: number): string {
  const qs = new URLSearchParams();
  if (filters.q.trim()) qs.set('q', filters.q.trim());
  if (filters.entityType) qs.set('entityType', filters.entityType);
  qs.set('status', filters.status);
  if (filters.profileId.trim()) qs.set('profileId', filters.profileId.trim());
  qs.set('page', String(page + 1));
  qs.set('pageSize', String(pageSize));
  return qs.toString();
}

export function fetchComments(
  filters: CommentFilters,
  page: number,
  pageSize: number,
): Promise<Result<Page<CommunityComment>>> {
  return getPage<CommunityComment>(
    `${BASE}/comments?${commentListQuery(filters, page, pageSize)}`,
    'Comment list response is invalid.',
  );
}

export async function fetchComment(id: string): Promise<Result<CommunityCommentDetail>> {
  const res = await platformFetchStatus<{
    available?: boolean;
    item: CommunityComment | null;
    thread: CommunityComment[] | null;
  }>(`${BASE}/comments/${encodeURIComponent(id)}`);
  if (!res.ok) {
    return { ok: false, error: res.status === 404 ? 'Comment not found.' : res.error };
  }
  if (res.data?.available === false) {
    return { ok: false, error: 'Community tables are not installed on this environment.' };
  }
  const item = res.data?.item;
  if (typeof item?.id !== 'string' || typeof item.body !== 'string') {
    return { ok: false, error: 'Comment response is invalid.' };
  }
  return { ok: true, data: { ...item, thread: res.data.thread ?? [] } };
}

type Moderated = { ok: boolean; item: CommunityComment };

/** Soft-deletes a comment; a 409 means someone removed it first. */
export async function deleteComment(id: string, reason: string): Promise<Result<CommunityComment>> {
  const res = await platformAuthRequest<Moderated>(`${BASE}/comments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    return {
      ok: false,
      error: res.status === 409 ? 'This comment was already removed.' : res.error,
    };
  }
  return { ok: true, data: res.data.item };
}

/**
 * Restores a removed comment. A 409 says why it cannot come back — the
 * server's own words ("author removed this comment") when it gives them,
 * otherwise the comment is already live.
 */
export async function restoreComment(
  id: string,
  reason: string,
): Promise<Result<CommunityComment>> {
  const res = await platformAuthRequest<Moderated>(
    `${BASE}/comments/${encodeURIComponent(id)}/restore`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
  if (!res.ok) {
    if (res.status !== 409) return { ok: false, error: res.error };
    const generic = /^Request failed \(\d+\)$/.test(res.error);
    return { ok: false, error: generic ? 'This comment is not removed.' : res.error };
  }
  return { ok: true, data: res.data.item };
}

export type ReactionQuery = {
  entityType: string;
  q: string;
  page: number;
  pageSize: number;
  sort?: ReactionSort;
};

function reactionQuery(params: ReactionQuery): string {
  const qs = new URLSearchParams();
  if (params.entityType) qs.set('entityType', params.entityType);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('page', String(params.page + 1));
  qs.set('pageSize', String(params.pageSize));
  if (params.sort) qs.set('sort', params.sort);
  return qs.toString();
}

export function fetchOrbitReactions(params: ReactionQuery): Promise<Result<Page<ReactionRow>>> {
  return getPage<ReactionRow>(
    `${BASE}/reactions?${reactionQuery(params)}`,
    'Reaction list response is invalid.',
  );
}

export function fetchContentReactions(params: ReactionQuery): Promise<Result<Page<ReactionRow>>> {
  return getPage<ReactionRow>(
    `${BASE}/content-reactions?${reactionQuery(params)}`,
    'Content reaction list response is invalid.',
  );
}

/** The server's CSV route; the server writes the export audit row itself. */
export function commentExportPath(filters: CommentFilters): string {
  const qs = new URLSearchParams();
  qs.set('status', filters.status);
  if (filters.entityType) qs.set('entityType', filters.entityType);
  if (filters.q.trim()) qs.set('q', filters.q.trim());
  if (filters.profileId.trim()) qs.set('profileId', filters.profileId.trim());
  return `${BASE}/export.csv?${qs.toString()}`;
}

/** A server-built CSV, or `available:false` when the tables are not installed. */
export type CommentExport = { available: true; csv: string } | { available: false };

export const COMMUNITY_TABLES_MISSING = 'Community tables are not installed';

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const body = JSON.parse(text) as unknown;
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Downloads the server-built CSV. The file is fetched rather than opened in a
 * tab so a refused export (403, a missing table) reads as an error here
 * instead of as a blank page. A 200 that is not `text/csv` — the route's
 * `{available:false}` JSON when the community tables are missing — is never
 * written to disk as if it were the file.
 */
export async function fetchCommentExport(filters: CommentFilters): Promise<Result<CommentExport>> {
  try {
    const res = await fetch(apiUrl(commentExportPath(filters)), { credentials: 'include' });
    const text = await res.text();
    if (!res.ok) {
      if (res.status >= 500 && res.status !== 501 && res.status !== 503) {
        return { ok: false, error: `Export failed (${res.status}). Please try again.` };
      }
      const body = parseJson(text);
      const message =
        (typeof body?.detail === 'string' && body.detail.trim()) ||
        (typeof body?.error === 'string' && body.error.trim()) ||
        (typeof body?.title === 'string' && body.title.trim()) ||
        '';
      return { ok: false, error: message || `Export failed (${res.status})` };
    }
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('text/csv')) {
      const body = parseJson(text);
      if (body?.available === false) return { ok: true, data: { available: false } };
      return { ok: false, error: 'The export did not return a CSV file.' };
    }
    return { ok: true, data: { available: true, csv: text } };
  } catch {
    return { ok: false, error: 'Network error while exporting.' };
  }
}
