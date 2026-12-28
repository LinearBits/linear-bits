/**
 * The article studio's server reads: what the reading room learns about
 * published articles, and the documents a member keeps in their private studio.
 * The studio reads the rows; the wire shapes here are only what the server sends.
 */
import { apiUrl } from '@linearbits/shared/api/request';
import { isRecord } from '@/lib/utils/isRecord';
import { accountQuery, PlatformQueryError, type AccountQuery } from '../query/accountQuery';

async function readJson(path: string, init: RequestInit): Promise<unknown> {
  const response = await window.fetch(apiUrl(path), { credentials: 'include', ...init });
  if (!response.ok) {
    if (response.status >= 500 && response.status !== 501 && response.status !== 503) {
      throw new PlatformQueryError({
        ok: false,
        status: response.status,
        error: `Server error (${response.status}). Please try again.`,
      });
    }
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
      error?: unknown;
      title?: unknown;
    } | null;
    const message =
      (typeof body?.detail === 'string' && body.detail.trim()) ||
      (typeof body?.error === 'string' && body.error.trim()) ||
      (typeof body?.title === 'string' && body.title.trim()) ||
      '';
    throw new PlatformQueryError({
      ok: false,
      status: response.status,
      error: message || `Workspace request failed (${response.status}).`,
    });
  }
  return response.json();
}

export interface PublishedArticles {
  statusBySlug?: Record<string, string>;
  /** The studio's rows for every published article; the studio reads their fields. */
  articles?: readonly unknown[];
  /** `Date.now()` as the list was asked for: a save the server took later is newer. */
  requestedAt: number;
}

/**
 * Which articles are published, and the status of every one a reader may have
 * seen. Read again on every visit: the reading room folds each answer into
 * what this browser holds.
 */
export function publishedArticlesQuery(): AccountQuery<PublishedArticles> {
  return accountQuery(
    ['learning', 'article-published'],
    async (signal) => {
      const requestedAt = Date.now();
      const body = await readJson('/api/articles/published', { signal });
      const answer: PublishedArticles = { requestedAt };
      if (!isRecord(body)) return answer;
      if (isRecord(body.statusBySlug)) {
        answer.statusBySlug = body.statusBySlug as Record<string, string>;
      }
      if (Array.isArray(body.articles)) answer.articles = body.articles;
      return answer;
    },
    { staleTime: 0 },
  );
}

export type StudioDocumentKind = 'article' | 'resource';

/** One stored document; its `revision` guards every save and delete against a stale copy. */
export interface StudioDocumentRecord {
  id: string;
  document: object;
  revision: number;
}

export interface StudioDocumentList {
  records: readonly StudioDocumentRecord[];
  /**
   * When the server sent this list; a write keeps it, so readers can tell a
   * fresh list from a write. 0 while only writes, and no list, have landed.
   */
  listedAt: number;
}

function documentId(kind: StudioDocumentKind, document: object): unknown {
  return (document as Record<string, unknown>)[kind === 'article' ? 'slug' : 'id'];
}

/** A wire row the studio can trust: its id names its document, and its revision is whole. */
export function isStudioDocumentRecord(
  kind: StudioDocumentKind,
  row: unknown,
): row is StudioDocumentRecord {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    isRecord(row.document) &&
    documentId(kind, row.document) === row.id &&
    Number.isSafeInteger(row.revision)
  );
}

export function studioDocumentsPath(kind: StudioDocumentKind, id?: string): string {
  return `/api/studio/youtube/documents/${kind}${id ? `/${encodeURIComponent(id)}` : ''}`;
}

/**
 * A member's private studio documents of one kind, read fresh on every mount:
 * another tab or device can change them.
 */
export function memberStudioDocumentsQuery(
  accountId: string,
  kind: StudioDocumentKind,
): AccountQuery<StudioDocumentList> {
  return accountQuery(
    ['learning', 'article-member-documents', accountId, kind],
    async (signal) => {
      const rows = await readJson(studioDocumentsPath(kind), {
        headers: { 'X-LinearBits-Studio-Account': accountId },
        signal,
      });
      if (!Array.isArray(rows)) throw new Error('Workspace returned an invalid document list.');
      return {
        records: rows.filter((row) => isStudioDocumentRecord(kind, row)),
        listedAt: Date.now(),
      };
    },
    { staleTime: 0 },
  );
}
