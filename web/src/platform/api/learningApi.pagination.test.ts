import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());
const platformSyncRequest = vi.hoisted(() => vi.fn());
let platformFetchAudience = 'anon';

vi.mock('./platformClient', () => ({
  getPlatformFetchAudienceKey: () => platformFetchAudience,
  platformFetchResult,
  platformSyncRequest,
}));

import {
  pullDrafts,
  pullMistakes,
  pullNotes,
  pullProgress,
  pullReviews,
  pushAttempts,
  resetMistakePullsForTests,
} from './learningApi';

describe('large learner-state pagination', () => {
  beforeEach(() => {
    platformFetchAudience = 'anon';
    platformFetchResult.mockReset();
    platformSyncRequest.mockReset();
    resetMistakePullsForTests();
  });

  it('collects note pages through the opaque server cursor', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          notes: [{ itemId: 'new', kind: 'note', body: 'one', updatedAt: '2026-08-20T00:00:00Z' }],
          nextCursor: 'next-page',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          notes: [{ itemId: 'old', kind: 'note', body: 'two', updatedAt: '2026-08-19T00:00:00Z' }],
          nextCursor: '',
        },
      });

    const result = await pullNotes();

    expect(result).toMatchObject({ ok: true, data: [{ itemId: 'new' }, { itemId: 'old' }] });
    expect(platformFetchResult).toHaveBeenNthCalledWith(1, '/api/notes?limit=200&paged=1');
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      '/api/notes?limit=200&paged=1&cursor=next-page',
    );
  });

  it('carries the server delete records as rows with deletedAt', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        notes: [{ itemId: 'live', kind: 'note', body: 'one', updatedAt: '2026-08-20T00:00:00Z' }],
        tombstones: [{ itemId: 'gone', kind: 'note', deletedAt: '2026-08-21T00:00:00Z' }],
        nextCursor: '',
      },
    });

    await expect(pullNotes()).resolves.toMatchObject({
      ok: true,
      data: [
        { itemId: 'live', body: 'one' },
        { itemId: 'gone', body: '', deletedAt: '2026-08-21T00:00:00Z' },
      ],
    });
  });

  it('does not treat a note page missing its list as an empty account', async () => {
    platformFetchResult.mockResolvedValueOnce({ ok: true, status: 200, data: {} });

    await expect(pullNotes()).resolves.toMatchObject({
      ok: false,
      error: 'Response was empty — please try again',
    });
  });

  it('does not flatten a failed draft page into partial account state', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          drafts: [{ itemId: 'one', language: 'go', code: 'x', updatedAt: '2026-08-20T00:00:00Z' }],
          nextCursor: 'next-page',
        },
      })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });

    await expect(pullDrafts()).resolves.toEqual({
      ok: false,
      status: 503,
      error: 'unavailable',
    });
  });

  it('deduplicates rows that overlap adjacent cursor pages', async () => {
    const duplicated = {
      itemId: 'same',
      language: 'go',
      code: 'first',
      updatedAt: '2026-08-20T00:00:00Z',
    };
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { drafts: [duplicated], nextCursor: 'next' },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          drafts: [duplicated, { ...duplicated, itemId: 'other' }],
          nextCursor: '',
        },
      });

    await expect(pullDrafts()).resolves.toMatchObject({
      ok: true,
      data: [{ itemId: 'same' }, { itemId: 'other' }],
    });
  });

  it('rejects a repeated opaque cursor and deduplicates overlapping rows', async () => {
    const duplicated = {
      itemId: 'same',
      kind: 'note',
      body: 'one',
      updatedAt: '2026-08-20T00:00:00Z',
    };
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { notes: [duplicated], nextCursor: 'stuck' },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { notes: [duplicated], nextCursor: 'stuck' },
      });

    await expect(pullNotes()).resolves.toEqual({
      ok: false,
      status: 502,
      error: 'notes pagination cursor did not advance',
    });
  });

  it('pulls more than 800 drafts — the old 100-row × 8-page cap failed every hydrate', async () => {
    const total = 900;
    let start = 0;
    platformFetchResult.mockImplementation(async (url: string) => {
      const limit = Number(new URL(url, 'http://x').searchParams.get('limit'));
      const drafts = Array.from({ length: Math.min(limit, total - start) }, (_, index) => ({
        itemId: `p-${start + index}`,
        language: 'go',
        code: 'x',
        updatedAt: '2026-08-20T00:00:00Z',
      }));
      start += drafts.length;
      return {
        ok: true,
        status: 200,
        data: { drafts, nextCursor: start < total ? `after-${start}` : '' },
      };
    });

    const result = await pullDrafts();

    expect(result.ok).toBe(true);
    expect(result.ok && result.data).toHaveLength(total);
    expect(platformFetchResult).toHaveBeenCalledTimes(5);
  });

  it('stops at the 2000 rows a notes store can hold instead of failing the hydrate', async () => {
    let page = 0;
    platformFetchResult.mockImplementation(async (url: string) => {
      const limit = Number(new URL(url, 'http://x').searchParams.get('limit'));
      page += 1;
      return {
        ok: true,
        status: 200,
        data: {
          notes: Array.from({ length: limit }, (_, index) => ({
            itemId: `p-${page}-${index}`,
            kind: 'note',
            body: 'x',
            updatedAt: '2026-08-20T00:00:00Z',
          })),
          nextCursor: `page-${page}`,
        },
      };
    });

    const result = await pullNotes();

    expect(result.ok).toBe(true);
    expect(result.ok && result.data).toHaveLength(2000);
    expect(platformFetchResult).toHaveBeenCalledTimes(10);
  });

  it('fails progress hydration instead of returning a truncated safety-cap prefix', async () => {
    let page = 0;
    platformFetchResult.mockImplementation(async () => {
      page += 1;
      return {
        ok: true,
        status: 200,
        data: {
          problems: Array.from({ length: 500 }, (_, index) => ({
            problemId: `p-${page}-${index}`,
            updatedAt: `cursor-${page}`,
          })),
          nextBefore: `cursor-${page}`,
        },
      };
    });

    await expect(pullProgress()).resolves.toEqual({
      ok: false,
      status: 500,
      error: '/api/progress pagination exceeded its safety cap',
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(8);
  });

  it('returns the mistakes it found when the page cap ends a filtered window', async () => {
    let page = 0;
    platformFetchResult.mockImplementation(async () => {
      page += 1;
      // The server pages raw rows, then drops locked ones: full raw pages that
      // yield one visible mistake each.
      return {
        ok: true,
        status: 200,
        data: {
          mistakes: [
            {
              id: `visible-${page}`,
              problemId: 'two-sum',
              correct: false,
              createdAt: `2026-10-0${page}T00:00:00Z`,
            },
          ],
          nextBefore: `2026-10-0${page}T00:00:00Z`,
          nextBeforeId: `raw-${page}`,
        },
      };
    });

    const result = await pullMistakes(50);
    expect(result.ok).toBe(true);
    // A bounded window: two pages, not a crawl of the whole attempt log.
    expect(result.ok && result.data?.map((row) => row.id)).toHaveLength(2);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('reuses a settled mistake window across overlapping hydrates in one page load', async () => {
    const { createTestRuntime } = await import('@/lib/runtime/createAppRuntime');
    const runtime = createTestRuntime();
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { mistakes: [{ id: 'm1', problemId: 'two-sum', correct: false, createdAt: 'x' }] },
    });
    const first = await pullMistakes(50, runtime);
    const second = await pullMistakes(50, runtime);
    expect(second).toEqual(first);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);

    // Another account never reads this one's window.
    platformFetchAudience = 'user:b';
    await pullMistakes(50, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('re-reads the mistake window after a failure or once attempts land', async () => {
    const { createTestRuntime } = await import('@/lib/runtime/createAppRuntime');
    const runtime = createTestRuntime();
    platformFetchResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(pullMistakes(50, runtime)).resolves.toMatchObject({ ok: false });
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { mistakes: [] } });
    await expect(pullMistakes(50, runtime)).resolves.toMatchObject({ ok: true, data: [] });
    expect(platformFetchResult).toHaveBeenCalledTimes(2);

    platformSyncRequest.mockResolvedValue({ ok: true, retryable: false, status: 200 });
    await pushAttempts([], runtime);
    await pullMistakes(50, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(3);
  });

  it('shares one in-flight review pull between overlapping hydrates', async () => {
    const { createTestRuntime } = await import('@/lib/runtime/createAppRuntime');
    const runtime = createTestRuntime();
    let release!: (value: unknown) => void;
    platformFetchResult.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const first = pullReviews(runtime);
    const second = pullReviews(runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    release({ ok: true, status: 200, data: { cards: [] } });
    await expect(first).resolves.toEqual({ ok: true, status: 200, data: [] });
    await expect(second).resolves.toEqual({ ok: true, status: 200, data: [] });
  });

  it('does not share an in-flight progress pull across auth audiences', async () => {
    type ProgressResponse = {
      ok: true;
      status: number;
      data: { problems: Array<{ problemId: string; updatedAt: string }> };
    };
    let releaseAccountA!: (value: ProgressResponse) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise<ProgressResponse>((resolve) => {
            releaseAccountA = resolve;
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { problems: [{ problemId: 'account-b', updatedAt: '2026-08-21T00:00:00Z' }] },
      });

    platformFetchAudience = 'user:a';
    const accountA = pullProgress();
    platformFetchAudience = 'user:b';
    const accountB = pullProgress();

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
    await expect(accountB).resolves.toMatchObject({
      ok: true,
      data: [{ problemId: 'account-b' }],
    });
    releaseAccountA({
      ok: true,
      status: 200,
      data: { problems: [{ problemId: 'account-a', updatedAt: '2026-08-20T00:00:00Z' }] },
    });
    await expect(accountA).resolves.toEqual({
      ok: false,
      status: 0,
      error: '/api/progress pagination audience changed',
    });
  });

  it('fails closed when the auth audience changes during timestamp pagination', async () => {
    const updatedAt = '2026-08-20T00:00:00.000Z';
    platformFetchAudience = 'user:a';
    platformFetchResult.mockImplementationOnce(async () => {
      platformFetchAudience = 'user:b';
      return {
        ok: true,
        status: 200,
        data: {
          problems: [{ problemId: 'account-a', updatedAt }],
          nextBefore: updatedAt,
          nextBeforeId: 'account-a',
        },
      };
    });

    await expect(pullProgress()).resolves.toEqual({
      ok: false,
      status: 0,
      error: '/api/progress pagination audience changed',
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the auth audience changes during opaque-cursor pagination', async () => {
    platformFetchAudience = 'user:a';
    platformFetchResult.mockImplementationOnce(async () => {
      platformFetchAudience = 'user:b';
      return {
        ok: true,
        status: 200,
        data: {
          notes: [
            {
              itemId: 'account-a',
              kind: 'note',
              body: 'private',
              updatedAt: '2026-08-20T00:00:00.000Z',
            },
          ],
          nextCursor: 'account-a-page-2',
        },
      };
    });

    await expect(pullNotes()).resolves.toEqual({
      ok: false,
      status: 0,
      error: '/api/notes pagination audience changed',
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: 'progress', path: '/api/progress', field: 'problems', pull: pullProgress },
    { label: 'reviews', path: '/api/reviews', field: 'cards', pull: pullReviews },
  ])('carries the $label id tie-breaker into the next timestamp page', async (testCase) => {
    const updatedAt = '2026-08-20T00:00:00.000Z';
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          [testCase.field]: [{ problemId: 'visible-b', updatedAt }],
          nextBefore: updatedAt,
          nextBeforeId: 'raw-b',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          [testCase.field]: [{ problemId: 'visible-a', updatedAt }],
          nextBefore: updatedAt,
          nextBeforeId: 'raw-a',
        },
      })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { [testCase.field]: [] } });

    await expect(testCase.pull()).resolves.toMatchObject({
      ok: true,
      data: [{ problemId: 'visible-b' }, { problemId: 'visible-a' }],
    });
    const cursor = new URLSearchParams({
      limit: '1500',
      before: updatedAt,
      beforeId: 'raw-b',
    });
    const nextCursor = new URLSearchParams({
      limit: '1500',
      before: updatedAt,
      beforeId: 'raw-a',
    });
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      1,
      `${testCase.path}?limit=1500`,
      expect.any(Object),
    );
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      `${testCase.path}?${cursor.toString()}`,
      expect.any(Object),
    );
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      3,
      `${testCase.path}?${nextCursor.toString()}`,
      expect.any(Object),
    );
  });

  it('keeps legacy timestamp-only progress responses on timestamp-only requests', async () => {
    const updatedAt = '2026-08-20T00:00:00.000Z';
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          problems: [{ problemId: 'legacy-row', updatedAt }],
          nextBefore: updatedAt,
        },
      })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { problems: [] } });

    await expect(pullProgress()).resolves.toMatchObject({
      ok: true,
      data: [{ problemId: 'legacy-row' }],
    });
    const cursor = new URLSearchParams({ limit: '1500', before: updatedAt });
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      `/api/progress?${cursor.toString()}`,
      expect.any(Object),
    );
  });

  it('continues through a filtered mistake page within the two-page window budget', async () => {
    const createdAt = '2026-08-20T00:00:00.000Z';
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          mistakes: [],
          nextBefore: createdAt,
          nextBeforeId: 'raw-c',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          mistakes: [{ id: 'visible-b', problemId: 'two-sum', correct: false, createdAt }],
          nextBefore: createdAt,
          nextBeforeId: 'raw-b',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          mistakes: [{ id: 'visible-a', problemId: 'binary-search', correct: false, createdAt }],
          nextBefore: createdAt,
          nextBeforeId: 'raw-a',
        },
      });

    await expect(pullMistakes(2)).resolves.toMatchObject({
      ok: true,
      data: [{ id: 'visible-b' }],
    });
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      1,
      '/api/progress/mistakes?limit=2',
      expect.any(Object),
    );
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      `/api/progress/mistakes?${new URLSearchParams({ limit: '2', before: createdAt, beforeId: 'raw-c' }).toString()}`,
      expect.any(Object),
    );
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('keeps timestamp-only mistake cursors compatible with legacy responses', async () => {
    const createdAt = '2026-08-20T00:00:00.000Z';
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          mistakes: [{ id: 'visible-b', problemId: 'two-sum', correct: false, createdAt }],
          nextBefore: createdAt,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          mistakes: [{ id: 'visible-a', problemId: 'binary-search', correct: false, createdAt }],
        },
      });

    await expect(pullMistakes(2)).resolves.toMatchObject({
      ok: true,
      data: [{ id: 'visible-b' }, { id: 'visible-a' }],
    });
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      `/api/progress/mistakes?${new URLSearchParams({ limit: '2', before: createdAt }).toString()}`,
      expect.any(Object),
    );
  });

  it('keeps a no-cursor legacy mistake response to one request', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        mistakes: [
          {
            id: 'legacy-row',
            problemId: 'two-sum',
            correct: false,
            createdAt: '2026-08-20T00:00:00.000Z',
          },
        ],
      },
    });

    await expect(pullMistakes(2)).resolves.toMatchObject({
      ok: true,
      data: [{ id: 'legacy-row' }],
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('rejects a repeated composite mistake cursor', async () => {
    const page = {
      mistakes: [],
      nextBefore: '2026-08-20T00:00:00.000Z',
      nextBeforeId: 'raw-row',
    };
    platformFetchResult
      .mockResolvedValueOnce({ ok: true, status: 200, data: page })
      .mockResolvedValueOnce({ ok: true, status: 200, data: page });

    await expect(pullMistakes(2)).resolves.toEqual({
      ok: false,
      status: 502,
      error: '/api/progress/mistakes pagination cursor did not advance',
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });
});
