// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { useAccountQuery } from '../query/accountQuery';
import { runtimePercentileQuery } from './runtimePercentileQueries';

const client = vi.hoisted(() => ({ platformFetchResult: vi.fn() }));
vi.mock('../platformClient', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...client,
}));

beforeEach(() => {
  client.platformFetchResult.mockReset();
  publishAccountSession({ id: 'a', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
});

describe('runtime percentile query', () => {
  it('asks the problem-stats route and parses the ranking', async () => {
    client.platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { beatsPct: 71, sampleSize: 240 },
    });
    const { result } = renderHook(() =>
      useAccountQuery(runtimePercentileQuery('two-sum', 'go', 120.4)),
    );

    await waitFor(() =>
      expect(result.current.data).toEqual({ status: 'ranked', percentile: 71, sampleSize: 240 }),
    );
    const [path, init] = client.platformFetchResult.mock.calls[0]!;
    expect(path).toBe(
      '/api/learning/problem-stats/percentile?problemId=two-sum&language=go&runtimeMs=120',
    );
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('reads a refused (signed-out) answer as no server tier, not as an error', async () => {
    client.platformFetchResult.mockResolvedValueOnce({ ok: false, status: 401, error: 'auth' });
    const { result } = renderHook(() =>
      useAccountQuery(runtimePercentileQuery('two-sum', 'go', 9)),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("never shows one account's ranking to the next", async () => {
    client.platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { beatsPct: 71, sampleSize: 240 },
    });
    const { result } = renderHook(() =>
      useAccountQuery(runtimePercentileQuery('two-sum', 'go', 9)),
    );
    await waitFor(() => expect(result.current.data).not.toBeUndefined());

    client.platformFetchResult.mockResolvedValueOnce({ ok: false, status: 401, error: 'auth' });
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});
