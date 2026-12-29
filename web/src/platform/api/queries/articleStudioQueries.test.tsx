// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { fetchAccountQuery, useAccountQuery } from '../query/accountQuery';
import { memberStudioDocumentsQuery, publishedArticlesQuery } from './articleStudioQueries';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  publishAccountSession({ id: 'a', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
  vi.restoreAllMocks();
});

describe('article studio queries', () => {
  it('reads the published list with the moment it was asked for', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(
      json({
        statusBySlug: { 'two-sum': 'published' },
        articles: [{ slug: 'two-sum', status: 'published' }],
      }),
    );
    const answer = await fetchAccountQuery(publishedArticlesQuery());
    expect(answer).toEqual({
      requestedAt: 1_000,
      statusBySlug: { 'two-sum': 'published' },
      articles: [{ slug: 'two-sum', status: 'published' }],
    });
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/api/articles/published');
    expect(fetchSpy.mock.calls[0]?.[1]?.credentials).toBe('include');
  });

  it('keeps only member documents whose id names them, read for that member', async () => {
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockResolvedValue(
        json([
          { id: 'x', document: { id: 'x', name: 'X' }, revision: 2 },
          { id: 'y', document: { id: 'other' }, revision: 1 },
          { id: 'z', document: { id: 'z' }, revision: 1.5 },
          null,
        ]),
      );
    const list = await fetchAccountQuery(memberStudioDocumentsQuery('member-1', 'resource'));
    expect(list.records).toEqual([{ id: 'x', document: { id: 'x', name: 'X' }, revision: 2 }]);
    expect(list.listedAt).toBeGreaterThan(0);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(url)).toContain('/api/studio/youtube/documents/resource');
    expect(new Headers(init?.headers).get('X-LinearBits-Studio-Account')).toBe('member-1');
  });

  it('fails a refused list with the reason the server gave', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(json({ error: 'Studio is closed.' }, 403));
    await expect(
      fetchAccountQuery(memberStudioDocumentsQuery('member-1', 'article')),
    ).rejects.toThrow('Studio is closed.');
  });

  it("never shows one account's published answer to the next", async () => {
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockResolvedValueOnce(json({ statusBySlug: { mine: 'review' } }));
    const { result } = renderHook(() => useAccountQuery(publishedArticlesQuery()));
    await waitFor(() => expect(result.current.data?.statusBySlug).toEqual({ mine: 'review' }));

    // The next account's read fails: it is left with nothing, not A's answer.
    // A 5xx also arms a /healthz probe through platformClient; answer it cleanly.
    fetchSpy.mockImplementation(async (input) =>
      String(input).includes('/healthz') ? json({ ok: true }, 200) : json({ error: 'down' }, 503),
    );
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
