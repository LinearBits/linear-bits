// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { readAccountQueryData, useAccountQuery } from '../query/accountQuery';
import { contentReactionQuery, publishContentReaction } from './contentReactionQueries';

const api = vi.hoisted(() => ({ fetchContentReaction: vi.fn(), setContentReaction: vi.fn() }));
vi.mock('../learningApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...api,
}));

const snapshot = (mine: string | null, locksIn: number) => ({
  mine,
  score: locksIn,
  counts: { 'locks-in': locksIn, 'over-the-top': 0, 'hard-to-picture': 0 },
});

beforeEach(() => {
  publishAccountSession({ id: 'a', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
});

describe('content reaction queries', () => {
  it("never shows the previous account's own vote to the next one", async () => {
    api.fetchContentReaction.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: snapshot('locks-in', 1),
    });
    const { result } = renderHook(() => useAccountQuery(contentReactionQuery('scene', 'two-sum')));
    await waitFor(() => expect(result.current.data?.mine).toBe('locks-in'));

    // The next account's read fails: it is left with nothing, not A's vote.
    api.fetchContentReaction.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('does not let a read sent before a vote paint over its answer', async () => {
    let resolveRead!: (value: unknown) => void;
    api.fetchContentReaction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    );
    const { result } = renderHook(() => useAccountQuery(contentReactionQuery('scene', 'two-sum')));
    await waitFor(() => expect(api.fetchContentReaction).toHaveBeenCalledTimes(1));

    api.setContentReaction.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: snapshot('locks-in', 2),
    });
    await act(() => publishContentReaction('user:a', 'scene', 'two-sum', 'locks-in'));
    resolveRead({ ok: true, status: 200, data: snapshot(null, 1) });

    await waitFor(() => expect(result.current.data).toEqual(snapshot('locks-in', 2)));
  });

  it('drops a vote answer that lands after the account changed', async () => {
    let resolveWrite!: (value: unknown) => void;
    api.setContentReaction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveWrite = resolve;
        }),
    );
    const vote = publishContentReaction('user:a', 'game', 'duel', 'locks-in');
    await waitFor(() => expect(api.setContentReaction).toHaveBeenCalledTimes(1));
    publishAccountSession({ id: 'b', anonymous: false });
    resolveWrite({ ok: true, status: 200, data: snapshot('locks-in', 1) });
    await vote;

    expect(readAccountQueryData(contentReactionQuery('game', 'duel'))).toBeUndefined();
  });
});
