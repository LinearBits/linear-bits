import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pullSimilarItems, resetSimilarItemsCacheForTests } from './learningApi';

const platformFetchResult = vi.hoisted(() => vi.fn());
let platformFetchAudience = 'user:default';

vi.mock('./platformClient', () => ({
  getPlatformFetchAudienceKey: () => platformFetchAudience,
  platformFetchResult: (...args: unknown[]) => platformFetchResult(...args),
}));

describe('pullSimilarItems cache', () => {
  beforeEach(() => {
    resetSimilarItemsCacheForTests();
    platformFetchAudience = 'user:default';
    platformFetchResult.mockReset();
  });

  it('reuses an in-flight / resolved result for the same item and limit', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [{ itemId: 'b', title: 'B', score: 0.9 }] },
    });

    const first = pullSimilarItems('a', 4);
    const second = pullSimilarItems('a', 4);
    const [a, b] = await Promise.all([first, second]);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a.ok && a.data?.[0]?.itemId).toBe('b');
  });

  it('does not pin soft failures', async () => {
    platformFetchResult
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'down' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { items: [] },
      });

    expect((await pullSimilarItems('x')).ok).toBe(false);
    expect((await pullSimilarItems('x')).ok).toBe(true);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('keeps only recent successful item results', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { items: [] } });

    for (let index = 0; index < 33; index += 1) await pullSimilarItems(`item-${index}`);
    await pullSimilarItems('item-32');
    expect(platformFetchResult).toHaveBeenCalledTimes(33);

    await pullSimilarItems('item-0');
    expect(platformFetchResult).toHaveBeenCalledTimes(34);
  });

  it('does not reuse visible neighbors across auth audiences', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { items: [{ itemId: 'paid', title: 'Paid', score: 0.9 }] },
      })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { items: [] } })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { items: [{ itemId: 'fresh', title: 'Fresh', score: 0.8 }] },
      });

    platformFetchAudience = 'user:paid:1';
    const paid = await pullSimilarItems('a', 4);
    platformFetchAudience = 'user:free:1';
    const free = await pullSimilarItems('a', 4);
    platformFetchAudience = 'user:paid:1';
    const replacementPaid = await pullSimilarItems('a', 4);

    expect(paid.ok && paid.data?.[0]?.itemId).toBe('paid');
    expect(free.ok && free.data).toEqual([]);
    expect(replacementPaid.ok && replacementPaid.data?.[0]?.itemId).toBe('fresh');
    expect(platformFetchResult).toHaveBeenCalledTimes(3);
  });
});
