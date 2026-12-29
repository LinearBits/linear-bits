import {
  platformFetchResult,
  platformRefusalWords,
  type PlatformResult,
} from '@/platform/api/platformClient';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  isStudioDocumentRecord,
  memberStudioDocumentsQuery,
  studioDocumentsPath,
  type StudioDocumentKind as Kind,
  type StudioDocumentList,
  type StudioDocumentRecord,
} from '@/platform/api/queries/articleStudioQueries';
import {
  cancelAccountQuery,
  fetchAccountQuery,
  invalidateAccountQueries,
  readAccountQueryData,
  setAccountQueryData,
} from '@/platform/api/query/accountQuery';
import type { Article } from '@/surfaces/learning/article-studio/types';
import type { FreeResource } from './freeResources';

type CreativeDocument = Article | FreeResource;

const headers = (accountId: string) => ({ 'X-LinearBits-Studio-Account': accountId });

/**
 * Archive state rides inside the stored document: an archived document leaves
 * the working list and stays readable and restorable under Archived.
 */
export interface ArchiveFields {
  archived?: boolean;
  archivedAt?: string;
}

/** The archive fields a document holds, dropping any that are not well formed. */
export function archiveFields(doc: object | null | undefined): ArchiveFields {
  const row = (doc ?? {}) as Record<string, unknown>;
  if (row.archived !== true) return {};
  return {
    archived: true,
    ...(typeof row.archivedAt === 'string' && row.archivedAt ? { archivedAt: row.archivedAt } : {}),
  };
}

export function isArchivedDocument(doc: object): boolean {
  return archiveFields(doc).archived === true;
}

/** The document with its archive fields normalized: kept when true, gone otherwise. */
function normalizeArchive<T extends CreativeDocument>(doc: T): T {
  const { archived: _archived, archivedAt: _archivedAt, ...rest } = doc as T & ArchiveFields;
  return { ...rest, ...archiveFields(doc) } as T;
}

function withArchived<T extends CreativeDocument>(doc: T, archived: boolean): T {
  const { archived: _archived, archivedAt: _archivedAt, ...rest } = doc as T & ArchiveFields;
  return (archived ? { ...rest, archived: true, archivedAt: new Date().toISOString() } : rest) as T;
}

function documentId(kind: Kind, doc: CreativeDocument): string {
  return kind === 'article' ? (doc as Article).slug : (doc as FreeResource).id;
}

function resultError(failure: Extract<PlatformResult<unknown>, { ok: false }>): Error {
  if (failure.status === 0) return new Error(failure.error);
  if (failure.status >= 500 && failure.status !== 501 && failure.status !== 503) {
    return new Error(`Server error (${failure.status}). Please try again.`);
  }
  return new Error(
    platformRefusalWords(failure) ?? `Workspace request failed (${failure.status}).`,
  );
}

/** The documents of a list, archive fields normalized. */
export function memberCreativeDocumentsOf<T extends CreativeDocument>(
  list: StudioDocumentList | undefined,
): T[] {
  return (list?.records ?? []).map((record) => normalizeArchive(record.document as T));
}

/** The member's documents as last read or written in this session; empty before the first list. */
export function cachedMemberCreativeDocuments<T extends CreativeDocument>(
  accountId: string,
  kind: Kind,
): T[] {
  return memberCreativeDocumentsOf<T>(
    readAccountQueryData(memberStudioDocumentsQuery(accountId, kind)),
  );
}

export async function loadMemberCreativeDocuments<T extends CreativeDocument>(
  accountId: string,
  kind: Kind,
): Promise<T[]> {
  return memberCreativeDocumentsOf<T>(
    await fetchAccountQuery(memberStudioDocumentsQuery(accountId, kind)),
  );
}

function revisionOf(accountId: string, kind: Kind, id: string): number | undefined {
  const list = readAccountQueryData(memberStudioDocumentsQuery(accountId, kind));
  return list?.records.find((record) => record.id === id)?.revision;
}

/**
 * Applies an acknowledged write to the member's list. The list read it
 * superseded was cancelled before the write went out (and again before this),
 * so an older answer cannot paint over it. When no list had landed yet, the
 * write alone is not the whole list: it is read again.
 */
async function settleWrite(
  identity: string,
  accountId: string,
  kind: Kind,
  change: (records: readonly StudioDocumentRecord[]) => StudioDocumentRecord[],
): Promise<void> {
  const query = memberStudioDocumentsQuery(accountId, kind);
  await cancelAccountQuery(identity, query);
  if (identity !== currentAccountSession().identity) return;
  const listed = readAccountQueryData(query) !== undefined;
  setAccountQueryData(identity, query, (current) => ({
    records: change(current?.records ?? []),
    listedAt: current?.listedAt ?? 0,
  }));
  if (!listed) void invalidateAccountQueries(query.key);
}

export async function saveMemberCreativeDocument<T extends CreativeDocument>(
  accountId: string,
  kind: Kind,
  document: T,
): Promise<T> {
  const identity = currentAccountSession().identity;
  const id = documentId(kind, document);
  await cancelAccountQuery(identity, memberStudioDocumentsQuery(accountId, kind));
  const revision = revisionOf(accountId, kind, id) ?? 0;
  const response = await platformFetchResult<unknown>(studioDocumentsPath(kind, id), {
    method: 'PUT',
    headers: headers(accountId),
    body: JSON.stringify({ id, document, revision }),
  });
  if (!response.ok) throw resultError(response);
  const result: unknown = response.data;
  if (!isStudioDocumentRecord(kind, result) || result.id !== id) {
    throw new Error('Workspace returned an invalid saved document.');
  }
  const saved: StudioDocumentRecord = {
    ...result,
    document: normalizeArchive(result.document as T),
  };
  await settleWrite(identity, accountId, kind, (records) =>
    records.some((record) => record.id === id)
      ? records.map((record) => (record.id === id ? saved : record))
      : [...records, saved],
  );
  return saved.document as T;
}

/** Archives (or restores) one document; nothing is deleted. */
export function setMemberCreativeDocumentArchived<T extends CreativeDocument>(
  accountId: string,
  kind: Kind,
  document: T,
  archived: boolean,
): Promise<T> {
  return saveMemberCreativeDocument(accountId, kind, withArchived(document, archived));
}

export async function deleteMemberCreativeDocument(
  accountId: string,
  kind: Kind,
  id: string,
): Promise<void> {
  const identity = currentAccountSession().identity;
  const revision = revisionOf(accountId, kind, id);
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error('Reload this workspace before deleting the document.');
  }
  await cancelAccountQuery(identity, memberStudioDocumentsQuery(accountId, kind));
  const response = await platformFetchResult<unknown>(studioDocumentsPath(kind, id), {
    method: 'DELETE',
    headers: headers(accountId),
    body: JSON.stringify({ id, revision }),
  });
  if (!response.ok) throw resultError(response);
  await settleWrite(identity, accountId, kind, (records) =>
    records.filter((record) => record.id !== id),
  );
}
