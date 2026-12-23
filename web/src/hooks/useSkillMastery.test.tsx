// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type AuthState = {
  userId: string | null;
  isAnonymous: boolean;
  identityEpoch: number;
  loading: boolean;
  authUnavailable: boolean;
};

const { auth, peekSkillMasteryCache, pullSkillMastery, signedInHint } = vi.hoisted(() => ({
  auth: {
    current: {
      userId: 'learner-1',
      isAnonymous: false,
      identityEpoch: 1,
      loading: false,
      authUnavailable: false,
    } as AuthState,
  },
  peekSkillMasteryCache: vi.fn(),
  pullSkillMastery: vi.fn(),
  signedInHint: { current: false },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth.current }));
vi.mock('@/store/auth/signedInHint', () => ({
  SIGNED_IN_HINT_AUDIENCE: 'signed-in-hint',
  canSpeculateSignedInSession: (state: { loading: boolean; authUnavailable?: boolean }) =>
    state.loading === true && state.authUnavailable !== true && signedInHint.current,
}));
vi.mock('@/platform/api/learningApi', () => ({ peekSkillMasteryCache, pullSkillMastery }));

import { useSkillMastery } from './useSkillMastery';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('useSkillMastery auth audience', () => {
  beforeEach(() => {
    auth.current = {
      userId: 'learner-1',
      isAnonymous: false,
      identityEpoch: 1,
      loading: false,
      authUnavailable: false,
    };
    peekSkillMasteryCache.mockReset().mockReturnValue(undefined);
    pullSkillMastery.mockReset();
    signedInHint.current = false;
  });

  it('ignores the prior response and refetches when the same user gets a new session', async () => {
    const prior = deferred<{
      ok: true;
      status: number;
      data: Array<{ skillId: string; masteryPct: number }>;
    }>();
    const replacement = deferred<{
      ok: true;
      status: number;
      data: Array<{ skillId: string; masteryPct: number }>;
    }>();
    pullSkillMastery.mockReturnValueOnce(prior.promise).mockReturnValueOnce(replacement.promise);
    const { result, rerender } = renderHook(() => useSkillMastery());

    expect(pullSkillMastery).toHaveBeenCalledTimes(1);
    auth.current = { ...auth.current, identityEpoch: 2 };
    rerender();
    expect(pullSkillMastery).toHaveBeenCalledTimes(2);

    await act(async () => {
      prior.resolve({
        ok: true,
        status: 200,
        data: [{ skillId: 'arrays', masteryPct: 90 }],
      });
      await prior.promise;
    });
    expect(result.current.mastery).toEqual({});

    await act(async () => {
      replacement.resolve({
        ok: true,
        status: 200,
        data: [{ skillId: 'arrays', masteryPct: 10 }],
      });
      await replacement.promise;
    });
    await waitFor(() =>
      expect(result.current).toEqual({ mastery: { arrays: 10 }, loading: false, failed: false }),
    );
  });

  it('never renders settled mastery for a replacement account or session', async () => {
    const first = deferred<{
      ok: true;
      status: number;
      data: Array<{ skillId: string; masteryPct: number }>;
    }>();
    const second = deferred<{
      ok: true;
      status: number;
      data: Array<{ skillId: string; masteryPct: number }>;
    }>();
    const third = deferred<{
      ok: true;
      status: number;
      data: Array<{ skillId: string; masteryPct: number }>;
    }>();
    pullSkillMastery
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise);
    const renders: Array<{ audience: string; mastery: Record<string, number> }> = [];
    const { rerender } = renderHook(() => {
      const state = useSkillMastery();
      renders.push({
        audience: `${auth.current.userId}:${auth.current.identityEpoch}`,
        mastery: state.mastery,
      });
      return state;
    });

    await act(async () => {
      first.resolve({
        ok: true,
        status: 200,
        data: [{ skillId: 'arrays', masteryPct: 90 }],
      });
      await first.promise;
    });

    const accountSwitchRender = renders.length;
    auth.current = {
      userId: 'learner-2',
      isAnonymous: false,
      identityEpoch: 1,
      loading: false,
      authUnavailable: false,
    };
    rerender();
    expect(renders.slice(accountSwitchRender)).not.toContainEqual({
      audience: 'learner-2:1',
      mastery: { arrays: 90 },
    });

    await act(async () => {
      second.resolve({
        ok: true,
        status: 200,
        data: [{ skillId: 'arrays', masteryPct: 10 }],
      });
      await second.promise;
    });

    const sessionSwitchRender = renders.length;
    auth.current = { ...auth.current, identityEpoch: 2 };
    rerender();
    expect(renders.slice(sessionSwitchRender)).not.toContainEqual({
      audience: 'learner-2:2',
      mastery: { arrays: 10 },
    });

    await act(async () => {
      third.resolve({ ok: true, status: 200, data: [] });
      await third.promise;
    });
  });

  it('does not reuse a warm cache entry after the same user adopts a new session', () => {
    const firstOwner = JSON.stringify(['learner-1', 1]);
    const secondOwner = JSON.stringify(['learner-1', 2]);
    peekSkillMasteryCache.mockImplementation((owner: string) =>
      owner === firstOwner ? [{ skillId: 'arrays', masteryPct: 90 }] : undefined,
    );
    pullSkillMastery.mockReturnValue(new Promise(() => undefined));
    const { result, rerender } = renderHook(() => useSkillMastery());

    expect(result.current).toEqual({ mastery: { arrays: 90 }, loading: false, failed: false });
    auth.current = { ...auth.current, identityEpoch: 2 };
    rerender();

    expect(result.current).toEqual({ mastery: {}, loading: true, failed: false });
    expect(peekSkillMasteryCache).toHaveBeenLastCalledWith(
      secondOwner,
      expect.objectContaining({ queryClient: expect.anything() }),
    );
    expect(pullSkillMastery).toHaveBeenLastCalledWith(
      secondOwner,
      expect.objectContaining({ queryClient: expect.anything() }),
    );
  });

  it('does not expose or fetch retained-user mastery while auth is unresolved', () => {
    auth.current = { ...auth.current, loading: true };
    peekSkillMasteryCache.mockReturnValue([{ skillId: 'arrays', masteryPct: 90 }]);

    const { result } = renderHook(() => useSkillMastery());

    expect(result.current).toEqual({ mastery: {}, loading: true, failed: false });
    expect(peekSkillMasteryCache).not.toHaveBeenCalled();
    expect(pullSkillMastery).not.toHaveBeenCalled();
  });

  it('starts a cookie-backed mastery fetch while a signed-in hint is settling', () => {
    signedInHint.current = true;
    auth.current = { ...auth.current, userId: null, isAnonymous: true, loading: true };
    pullSkillMastery.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useSkillMastery());

    expect(result.current).toEqual({ mastery: {}, loading: true, failed: false });
    expect(pullSkillMastery).toHaveBeenCalledWith(
      'signed-in-hint',
      expect.objectContaining({ queryClient: expect.anything() }),
    );
  });

  it('uses same-session warm mastery without fetching when auth is unavailable', () => {
    const owner = JSON.stringify(['learner-1', 1]);
    auth.current = { ...auth.current, authUnavailable: true };
    peekSkillMasteryCache.mockImplementation((candidate: string) =>
      candidate === owner ? [{ skillId: 'arrays', masteryPct: 73 }] : undefined,
    );

    const { result } = renderHook(() => useSkillMastery());

    expect(result.current).toEqual({ mastery: { arrays: 73 }, loading: false, failed: true });
    expect(pullSkillMastery).not.toHaveBeenCalled();
  });

  it('recovers warm mastery when unresolved auth becomes unavailable', () => {
    const owner = JSON.stringify(['learner-1', 1]);
    auth.current = { ...auth.current, loading: true };
    peekSkillMasteryCache.mockImplementation((candidate: string) =>
      candidate === owner ? [{ skillId: 'arrays', masteryPct: 41 }] : undefined,
    );
    const { result, rerender } = renderHook(() => useSkillMastery());

    auth.current = { ...auth.current, loading: false, authUnavailable: true };
    rerender();

    expect(result.current).toEqual({ mastery: { arrays: 41 }, loading: false, failed: true });
    expect(pullSkillMastery).not.toHaveBeenCalled();
  });

  it('preserves warm mastery when its refresh fails', async () => {
    peekSkillMasteryCache.mockReturnValue([{ skillId: 'arrays', masteryPct: 64 }]);
    pullSkillMastery.mockResolvedValue({ ok: false, status: 503, data: null });

    const { result } = renderHook(() => useSkillMastery());

    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(result.current).toEqual({ mastery: { arrays: 64 }, loading: false, failed: true }),
    );
  });
});
