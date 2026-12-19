// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type AuthState = {
  userId: string | null;
  isAnonymous: boolean;
  loading: boolean;
  authUnavailable: boolean;
};

const { auth, pullRecommendations, signedInHint } = vi.hoisted(() => ({
  auth: {
    current: {
      userId: 'learner-1',
      isAnonymous: false,
      loading: false,
      authUnavailable: false,
    } as AuthState | null,
  },
  pullRecommendations: vi.fn(),
  signedInHint: { current: false },
}));
const hintClearListeners = vi.hoisted(() => new Set<() => void>());

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth.current,
}));
vi.mock('@/store/auth/signedInHint', () => ({
  SIGNED_IN_HINT_AUDIENCE: 'signed-in-hint',
  subscribeSignedInHintCleared: (listener: () => void) => {
    hintClearListeners.add(listener);
    return () => hintClearListeners.delete(listener);
  },
  canSpeculateSignedInSession: (state: { loading: boolean; authUnavailable?: boolean }) =>
    state.loading === true && state.authUnavailable !== true && signedInHint.current,
}));
vi.mock('@/platform/api/learningApi', () => ({ pullRecommendations }));

import {
  resetServerRecommendationsCacheForTests,
  useServerRecommendations,
} from './useServerRecommendations';

describe('useServerRecommendations', () => {
  beforeEach(() => {
    resetServerRecommendationsCacheForTests();
    signedInHint.current = false;
    auth.current = {
      userId: 'learner-1',
      isAnonymous: false,
      loading: false,
      authUnavailable: false,
    };
    pullRecommendations.mockReset().mockReturnValue(new Promise(() => undefined));
  });

  it('does not treat an unresolved session as a guest', () => {
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    const { result } = renderHook(() => useServerRecommendations());
    expect(result.current).toEqual({ recommendations: undefined, status: 'loading' });
    expect(pullRecommendations).not.toHaveBeenCalled();
  });

  it('starts the cookie-backed GET while a signed-in hint is settling', () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    const { result } = renderHook(() => useServerRecommendations());
    expect(result.current.status).toBe('loading');
    expect(pullRecommendations).toHaveBeenCalledTimes(1);
  });

  it('keeps guests off the account endpoint once auth settles', () => {
    auth.current = { userId: 'guest-1', isAnonymous: true, loading: false, authUnavailable: false };
    const { result } = renderHook(() => useServerRecommendations());
    expect(result.current).toEqual({ recommendations: [], status: 'guest' });
    expect(pullRecommendations).not.toHaveBeenCalled();
  });

  it('adopts a hint fetch when the profile id lands', async () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    pullRecommendations.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ itemId: 'two-sum', reason: 'weak' }],
    });
    const { result, rerender } = renderHook(() => useServerRecommendations());

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.status).toBe('ready');

    auth.current = {
      userId: 'learner-1',
      isAnonymous: false,
      loading: false,
      authUnavailable: false,
    };
    rerender();

    expect(result.current.status).toBe('ready');
    expect(result.current.recommendations).toEqual([{ itemId: 'two-sum', reason: 'weak' }]);
    expect(pullRecommendations).toHaveBeenCalledTimes(1);
  });

  it('asks Pad ML once when auth resolves while the hint fetch is still in flight', async () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    let resolve!: (value: unknown) => void;
    pullRecommendations.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { result, rerender } = renderHook(() => useServerRecommendations());
    expect(pullRecommendations).toHaveBeenCalledTimes(1);

    auth.current = {
      userId: 'learner-1',
      isAnonymous: false,
      loading: false,
      authUnavailable: false,
    };
    rerender();
    await act(async () => {
      resolve({ ok: true, status: 200, data: [{ itemId: 'two-sum', reason: 'weak' }] });
      await Promise.resolve();
    });

    expect(pullRecommendations).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('ready');
    expect(result.current.recommendations).toEqual([{ itemId: 'two-sum', reason: 'weak' }]);
  });

  it('discards a pending hint answer after auth resolves to a guest', async () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    let resolveHint!: (value: unknown) => void;
    pullRecommendations
      .mockReturnValueOnce(new Promise((resolve) => (resolveHint = resolve)))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: [{ itemId: 'learner-b-item', reason: 'weak' }],
      });
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const { result, rerender } = renderHook(() => useServerRecommendations());
      expect(pullRecommendations).toHaveBeenCalledTimes(1);

      auth.current = { userId: null, isAnonymous: true, loading: false, authUnavailable: false };
      rerender();
      expect(result.current.status).toBe('guest');

      auth.current = {
        userId: 'learner-b',
        isAnonymous: false,
        loading: false,
        authUnavailable: false,
      };
      rerender();
      await act(async () => {
        resolveHint({
          ok: true,
          status: 200,
          data: [{ itemId: 'previous-account-item', reason: 'weak' }],
        });
        await Promise.resolve();
      });

      expect(pullRecommendations).toHaveBeenCalledTimes(2);
      expect(result.current.recommendations).toEqual([
        { itemId: 'learner-b-item', reason: 'weak' },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not reuse a failed guest hint as a new account result', async () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    pullRecommendations
      .mockResolvedValueOnce({ ok: false, status: 401, error: 'signed out' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: [{ itemId: 'learner-b-item', reason: 'weak' }],
      });
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const { result, rerender } = renderHook(() => useServerRecommendations());
      await act(async () => {
        await Promise.resolve();
      });
      expect(result.current.status).toBe('unavailable');

      auth.current = { userId: null, isAnonymous: true, loading: false, authUnavailable: false };
      rerender();
      auth.current = {
        userId: 'learner-b',
        isAnonymous: false,
        loading: false,
        authUnavailable: false,
      };
      rerender();
      await act(async () => {
        await Promise.resolve();
      });

      expect(pullRecommendations).toHaveBeenCalledTimes(2);
      expect(result.current.recommendations).toEqual([
        { itemId: 'learner-b-item', reason: 'weak' },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('drops an unmounted hint request when auth later clears the hint', async () => {
    signedInHint.current = true;
    auth.current = { userId: null, isAnonymous: true, loading: true, authUnavailable: false };
    let resolveHint!: (value: unknown) => void;
    pullRecommendations
      .mockReturnValueOnce(new Promise((resolve) => (resolveHint = resolve)))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: [{ itemId: 'learner-b-item', reason: 'weak' }],
      });
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const first = renderHook(() => useServerRecommendations());
      expect(pullRecommendations).toHaveBeenCalledTimes(1);
      first.unmount();
      signedInHint.current = false;
      for (const listener of hintClearListeners) listener();

      auth.current = {
        userId: 'learner-b',
        isAnonymous: false,
        loading: false,
        authUnavailable: false,
      };
      const next = renderHook(() => useServerRecommendations());
      await act(async () => {
        resolveHint({
          ok: true,
          status: 200,
          data: [{ itemId: 'previous-account-item', reason: 'weak' }],
        });
        await Promise.resolve();
      });

      expect(pullRecommendations).toHaveBeenCalledTimes(2);
      expect(next.result.current.recommendations).toEqual([
        { itemId: 'learner-b-item', reason: 'weak' },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('never serves one account the answer fetched for another', async () => {
    let resolveFirst!: (value: unknown) => void;
    pullRecommendations
      .mockReturnValueOnce(
        new Promise((done) => {
          resolveFirst = done;
        }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200, data: [{ itemId: 'b', reason: 'b' }] });
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const { result, rerender } = renderHook(() => useServerRecommendations());
      expect(pullRecommendations).toHaveBeenCalledTimes(1);

      auth.current = {
        userId: 'learner-2',
        isAnonymous: false,
        loading: false,
        authUnavailable: false,
      };
      rerender();
      await act(async () => {
        await Promise.resolve();
      });
      expect(pullRecommendations).toHaveBeenCalledTimes(2);
      await act(async () => {
        resolveFirst({ ok: true, status: 200, data: [{ itemId: 'a', reason: 'a' }] });
        await Promise.resolve();
      });

      expect(result.current.recommendations).toEqual([{ itemId: 'b', reason: 'b' }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('hides settled recommendations immediately when a different account takes over', async () => {
    pullRecommendations
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: [{ itemId: 'private-a', reason: 'weak' }],
      })
      .mockReturnValueOnce(new Promise(() => undefined));
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const { result, rerender } = renderHook(() => useServerRecommendations());
      await act(async () => {
        await Promise.resolve();
      });
      expect(result.current.recommendations).toEqual([{ itemId: 'private-a', reason: 'weak' }]);

      auth.current = {
        userId: 'learner-2',
        isAnonymous: false,
        loading: false,
        authUnavailable: false,
      };
      rerender();
      expect(result.current.recommendations).toBeUndefined();
      expect(result.current.status).toBe('loading');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
