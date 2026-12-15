/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { memberStudioDocumentsQuery } from '@/platform/api/queries/articleStudioQueries';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import type { FreeResource } from './freeResources';
import {
  cachedMemberCreativeDocuments,
  deleteMemberCreativeDocument,
  loadMemberCreativeDocuments,
  saveMemberCreativeDocument,
} from './memberCreativeDocuments';

function resource(id: string): FreeResource {
  return {
    id,
    name: id,
    url: `https://example.com/${id}`,
    lane: 'images',
    summary: '',
    license: '',
  };
}

function row(id: string, revision: number) {
  return { id, document: resource(id), revision };
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function deferred(): { promise: Promise<Response>; resolve: (res: Response) => void } {
  let resolve!: (res: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const ids = (accountId: string) =>
  cachedMemberCreativeDocuments<FreeResource>(accountId, 'resource')
    .map((doc) => doc.id)
    .sort();

const lastPutRevision = (fetchSpy: { mock: { calls: unknown[][] } }) => {
  const puts = fetchSpy.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === 'PUT',
  );
  const init = puts.at(-1)?.[1] as RequestInit | undefined;
  return (JSON.parse(String(init?.body)) as { revision: number }).revision;
};

beforeEach(() => {
  publishAccountSession({ id: 'member', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
  vi.restoreAllMocks();
});

describe('member creative documents', () => {
  it('drops a first list a save overtook, then reads the whole list again', async () => {
    const first = deferred();
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(() => first.promise);
    const { result } = renderHook(() =>
      useAccountQuery(memberStudioDocumentsQuery('acct-create', 'resource')),
    );
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

    fetchSpy.mockImplementation(async (_input, init) =>
      init?.method === 'PUT' ? json(row('c', 1)) : json([row('a', 2), row('c', 1)]),
    );
    await act(() => saveMemberCreativeDocument('acct-create', 'resource', resource('c')));
    first.resolve(json([]));

    await waitFor(() => expect(result.current.data?.listedAt).toBeGreaterThan(0));
    expect(ids('acct-create')).toEqual(['a', 'c']);
    await saveMemberCreativeDocument('acct-create', 'resource', resource('c'));
    expect(lastPutRevision(fetchSpy)).toBe(1);
  });

  it('does not resurrect a deletion acknowledged while a list was in flight', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(json([row('a', 3)]));
    await loadMemberCreativeDocuments('acct-delete', 'resource');
    const list = deferred();
    fetchSpy.mockImplementation((_input, init) =>
      init?.method === 'DELETE'
        ? Promise.resolve(new Response(null, { status: 204 }))
        : list.promise,
    );
    const loading = loadMemberCreativeDocuments('acct-delete', 'resource');
    await deleteMemberCreativeDocument('acct-delete', 'resource', 'a');
    list.resolve(json([row('a', 3)]));
    await loading.catch(() => undefined);
    expect(ids('acct-delete')).toEqual([]);
    const sent = fetchSpy.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ id: 'a', revision: 3 });
  });

  it('removes cached documents a fresh server list no longer holds', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(json([row('a', 3)]));
    await loadMemberCreativeDocuments('acct-server-delete', 'resource');
    fetchSpy.mockResolvedValueOnce(json([]));
    expect(await loadMemberCreativeDocuments('acct-server-delete', 'resource')).toEqual([]);
    expect(ids('acct-server-delete')).toEqual([]);
  });

  it('keeps the loaded documents when a save resolves after the list', async () => {
    const put = deferred();
    vi.spyOn(window, 'fetch').mockImplementation(async (_input, init) =>
      init?.method === 'PUT' ? put.promise : json([row('a', 2), row('b', 5)]),
    );
    const saving = saveMemberCreativeDocument('acct-race-a', 'resource', resource('c'));
    await loadMemberCreativeDocuments('acct-race-a', 'resource');
    put.resolve(json(row('c', 1)));
    await saving;
    expect(ids('acct-race-a')).toEqual(['a', 'b', 'c']);
  });

  it('keeps the revision a save landed over an older list in flight', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(json([row('a', 3)]));
    await loadMemberCreativeDocuments('acct-race-b', 'resource');
    const list = deferred();
    fetchSpy.mockImplementation((_input, init) =>
      init?.method === 'PUT' ? Promise.resolve(json(row('a', 4))) : list.promise,
    );
    const loading = loadMemberCreativeDocuments('acct-race-b', 'resource');
    await saveMemberCreativeDocument('acct-race-b', 'resource', resource('a'));
    list.resolve(json([row('a', 3)]));
    await loading.catch(() => undefined);

    await saveMemberCreativeDocument('acct-race-b', 'resource', resource('a'));
    expect(lastPutRevision(fetchSpy)).toBe(4);
  });

  it("never shows one account's documents to the next, even from a late answer", async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(json([row('a', 1)]));
    await loadMemberCreativeDocuments('acct-shared-tab', 'resource');
    expect(ids('acct-shared-tab')).toEqual(['a']);

    publishAccountSession({ id: 'next-member', anonymous: false });
    expect(ids('acct-shared-tab')).toEqual([]);

    const put = deferred();
    fetchSpy.mockImplementation(() => put.promise);
    const saving = saveMemberCreativeDocument('acct-shared-tab', 'resource', resource('late'));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    publishAccountSession({ id: 'third-member', anonymous: false });
    put.resolve(json(row('late', 1)));
    await saving;
    expect(ids('acct-shared-tab')).toEqual([]);
  });
});
