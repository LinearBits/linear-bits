// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { PlatformQueryError, useAccountQuery } from '../query/accountQuery';
import { contentProblemQuery } from './contentQueries';

const api = vi.hoisted(() => ({ pullContentProblemResult: vi.fn() }));
vi.mock('../contentApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...api,
}));

const problem = (solution: string) => ({ id: 'two-sum', solutions: [{ code: solution }] });

beforeEach(() => {
  api.pullContentProblemResult.mockReset();
  publishAccountSession({ id: 'a', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
});

describe('content problem query', () => {
  it('reads the problem for its catalog item', async () => {
    api.pullContentProblemResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: problem('pro'),
    });
    const { result } = renderHook(() =>
      useAccountQuery(contentProblemQuery('two-sum', 'prep-two-sum', 'pro')),
    );

    await waitFor(() => expect(result.current.data).toEqual(problem('pro')));
    expect(api.pullContentProblemResult).toHaveBeenCalledWith('two-sum', 'prep-two-sum');
  });

  it('lands a failed read in the error state with its status', async () => {
    api.pullContentProblemResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    const { result } = renderHook(() =>
      useAccountQuery(contentProblemQuery('two-sum', '', 'free')),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(PlatformQueryError);
    expect((result.current.error as PlatformQueryError).status).toBe(503);
    expect(api.pullContentProblemResult).toHaveBeenCalledWith('two-sum', undefined);
  });

  it("never shows one account's solutions to the next", async () => {
    api.pullContentProblemResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: problem('pro'),
    });
    const { result } = renderHook(() =>
      useAccountQuery(contentProblemQuery('two-sum', 'prep-two-sum', 'same-access')),
    );
    await waitFor(() => expect(result.current.data).toEqual(problem('pro')));

    api.pullContentProblemResult.mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' });
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('starts a fresh read for a retry attempt', async () => {
    api.pullContentProblemResult
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: problem('free') });
    const { result, rerender } = renderHook(
      ({ attempt }) => useAccountQuery(contentProblemQuery('two-sum', '', 'free', attempt)),
      { initialProps: { attempt: 0 } },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));

    rerender({ attempt: 1 });
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual(problem('free')));
  });
});
