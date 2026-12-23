// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { ENTITLEMENT_GRACE_MS, ENTITLEMENT_MAX_AGE_MS } from '@/platform/api/entitlementFreshness';
import {
  publishSessionUnauthorized,
  resetSessionSignalForTests,
} from '@/lib/session/sessionSignal';
import {
  markEntitlementsChecked,
  resetSessionIntegrityForTests,
  useSessionIntegrity,
} from './sessionIntegrity';

const shared = {
  ctx: null as { me: unknown; refresh: () => Promise<void>; accountMismatch?: boolean } | null,
};
const auth = {
  ctx: null as {
    userId: string;
    identityEpoch: number;
    refreshProfile: () => Promise<void>;
  } | null,
};

const platformFetchResult = vi.fn();
const publishAuthChanged = vi.fn();

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => shared.ctx,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth.ctx,
}));

vi.mock('@/platform/api/platformClient', () => ({
  platformFetchResult: (path: string) => platformFetchResult(path),
}));

vi.mock('@/shell/auth/authBroadcast', () => ({
  publishAuthChanged: () => publishAuthChanged(),
}));

const reloadTokens = vi.fn(async () => {});
vi.mock('@/store/billing/tokensStore', () => ({
  refreshTokens: () => reloadTokens(),
}));

const refresh = vi.fn(async () => {});
const refreshProfile = vi.fn(async () => {});

/** A live session with entitlements that were just fetched. */
function signedIn() {
  shared.ctx = { me: { plan_id: 'pro', flags: { premium_content: true } }, refresh };
  auth.ctx = { userId: 'u1', identityEpoch: 1, refreshProfile };
}

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-01-01T09:00:00Z'));
  shared.ctx = null;
  auth.ctx = null;
  refresh.mockClear();
  refreshProfile.mockClear();
  reloadTokens.mockClear();
  publishAuthChanged.mockClear();
  platformFetchResult.mockReset();
  platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { id: 'u1' } });
});

afterEach(() => {
  resetSessionIntegrityForTests(runtime);
  runtime.dispose();
  resetSessionSignalForTests();
  vi.useRealTimers();
});

describe('useSessionIntegrity', () => {
  it('reports unknown-but-trusted with no entitlements provider (no-backend build)', () => {
    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });

    expect(result.current.freshness).toBe('unknown');
    expect(result.current.trusted).toBe(true);
    expect(result.current.sessionExpired).toBe(false);
  });

  it('marks the snapshot fresh once /api/billing/me lands', () => {
    signedIn();

    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });

    expect(result.current.freshness).toBe('fresh');
    expect(result.current.trusted).toBe(true);
  });

  it('ages the snapshot to stale but keeps serving it', () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
    });
    rerender();

    expect(result.current.freshness).toBe('stale');
    expect(result.current.trusted).toBe(true);
  });

  it('fails closed once the snapshot outlives the grace window', () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_GRACE_MS + 1);
    });
    rerender();

    expect(result.current.freshness).toBe('expired');
    expect(result.current.trusted).toBe(false);
  });

  it('revalidates when the tab is brought back after a long idle', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledWith('/api/auth/me'));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(reloadTokens).toHaveBeenCalledTimes(1));
  });

  it('does not revalidate a fresh snapshot on every tab flip', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await Promise.resolve();
    expect(platformFetchResult).not.toHaveBeenCalled();
    expect(reloadTokens).not.toHaveBeenCalled();
  });

  it('does not restart the snapshot clock every time another gate mounts', () => {
    signedIn();
    const first = renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
    });
    // Navigating to another page mounts more gates against the SAME /api/billing/me
    // payload. If each one re-stamped `checkedAt`, nothing would ever age out.
    renderHook(() => useSessionIntegrity(), { wrapper });
    first.rerender();

    expect(first.result.current.freshness).toBe('stale');
  });

  it('forgets the account on a deliberate sign-out instead of crying expiry', async () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      // Signing out swaps the account key, so the provider drops `me` entirely.
      shared.ctx = { me: null, refresh };
    });
    rerender();

    act(() => {
      publishSessionUnauthorized('/api/learn/progress');
    });

    await Promise.resolve();
    expect(platformFetchResult).not.toHaveBeenCalled();
    expect(result.current.sessionExpired).toBe(false);
    expect(result.current.freshness).toBe('unknown');
  });

  it('makes exactly one request when many mounted gates share a trigger', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });
    renderHook(() => useSessionIntegrity(), { wrapper });
    renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('keeps refreshing entitlements after one of several gates unmounts', async () => {
    signedIn();
    const first = renderHook(() => useSessionIntegrity(), { wrapper });
    renderHook(() => useSessionIntegrity(), { wrapper });
    first.unmount();

    act(() => {
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledTimes(1));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh the old account after the session moves to another account', async () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { id: 'u2' } });

    act(() => publishSessionUnauthorized('/api/learning/progress'));

    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(refresh).not.toHaveBeenCalled();
    expect(refreshProfile).toHaveBeenCalledTimes(1);
    expect(result.current.trusted).toBe(false);
    expect(result.current.accountChanged).toBe(true);

    shared.ctx = { me: { plan_id: 'pro' }, refresh };
    rerender();
    expect(result.current.trusted).toBe(false);

    auth.ctx = { userId: 'u2', identityEpoch: 2, refreshProfile };
    shared.ctx = { me: null, refresh };
    rerender();
    await waitFor(() => expect(result.current.accountChanged).toBe(false));
    expect(result.current.trusted).toBe(false);

    shared.ctx = { me: { plan_id: 'free' }, refresh };
    rerender();
    expect(result.current.trusted).toBe(true);
  });

  it('locks a mismatched billing response even before auth profile refresh completes', () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });

    shared.ctx = { me: null, refresh, accountMismatch: true };
    rerender();

    expect(result.current.accountChanged).toBe(true);
    expect(result.current.trusted).toBe(false);
  });

  it('retries a cold billing failure only after validating the signed-in account', async () => {
    auth.ctx = { userId: 'u1', identityEpoch: 1, refreshProfile };
    shared.ctx = { me: null, refresh };
    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { id: 'u1' } });

    act(() => result.current.revalidate());
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('can recover if the original account becomes current again', async () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { id: 'u2' } });
    act(() => publishSessionUnauthorized('/api/learning/progress'));
    await waitFor(() => expect(result.current.accountChanged).toBe(true));

    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { id: 'u1' } });
    act(() => result.current.revalidate());
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    shared.ctx = { me: { plan_id: 'pro' }, refresh };
    rerender();
    expect(result.current.accountChanged).toBe(false);
    expect(result.current.trusted).toBe(true);
  });

  it('ignores a late recheck from the account that just signed out', async () => {
    signedIn();
    let finishMe!: (value: object) => void;
    platformFetchResult.mockReturnValueOnce(
      new Promise((resolve) => {
        finishMe = resolve;
      }),
    );
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });
    act(() => publishSessionUnauthorized('/api/learning/progress'));
    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledTimes(1));

    const refreshNext = vi.fn(async () => {});
    auth.ctx = { userId: 'u2', identityEpoch: 2, refreshProfile };
    shared.ctx = { me: { plan_id: 'free' }, refresh: refreshNext };
    rerender();
    await act(async () => finishMe({ ok: true, status: 200, data: { id: 'u1' } }));

    expect(result.current.sessionExpired).toBe(false);
    expect(result.current.accountChanged).toBe(false);
    expect(result.current.trusted).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
    expect(refreshNext).not.toHaveBeenCalled();
  });

  it('locks down and tells other tabs when a 401 turns out to be a real expiry', async () => {
    signedIn();
    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'guest', is_anonymous: true },
    });

    act(() => {
      publishSessionUnauthorized('/api/learn/progress');
    });

    await waitFor(() => expect(result.current.sessionExpired).toBe(true));
    expect(result.current.trusted).toBe(false);
    expect(publishAuthChanged).toHaveBeenCalledTimes(1);
    // The entitlement fetch is pointless once the session is gone.
    expect(refresh).not.toHaveBeenCalled();
  });

  it('locks entitlements when /me reports account suspension', async () => {
    signedIn();
    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({ ok: false, status: 403, error: 'account suspended' });

    act(() => {
      publishSessionUnauthorized('/api/learning/progress');
    });

    await waitFor(() => expect(result.current.sessionExpired).toBe(true));
    expect(result.current.trusted).toBe(false);
    expect(publishAuthChanged).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    [0, 'Network error'],
    [500, 'Internal server error'],
  ])(
    'keeps the snapshot without refreshing billing when auth recheck returns %i',
    async (status, error) => {
      signedIn();
      const { result } = renderHook(() => useSessionIntegrity(), { wrapper });
      platformFetchResult.mockResolvedValue({ ok: false, status, error });

      act(() => {
        publishSessionUnauthorized('/api/learn/progress');
      });

      await waitFor(() => expect(platformFetchResult).toHaveBeenCalledTimes(1));
      await act(async () => {});
      expect(refresh).not.toHaveBeenCalled();
      expect(reloadTokens).not.toHaveBeenCalled();
      expect(result.current.sessionExpired).toBe(false);
      expect(result.current.trusted).toBe(true);
      expect(publishAuthChanged).not.toHaveBeenCalled();
    },
  );

  it('ignores 401s in a browser that never signed in', async () => {
    renderHook(() => useSessionIntegrity(), { wrapper });

    act(() => {
      publishSessionUnauthorized('/api/learn/progress');
    });

    await Promise.resolve();
    expect(platformFetchResult).not.toHaveBeenCalled();
  });

  it('revalidates on its own past ENTITLEMENT_MAX_AGE_MS on a focused idle tab, with no rerender or event', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockClear();

    // No visibilitychange, no online event, no rerender — just wall-clock time
    // passing while the tab stays focused and otherwise idle.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ENTITLEMENT_MAX_AGE_MS + 1);
    });

    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledWith('/api/auth/me'));
  });

  it('revalidates soon when a backwards clock jump leaves the snapshot stamped in the future', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockClear();

    // The snapshot was stamped six hours "ahead" of the clock it is now read
    // against. Scheduling from that stamp waited out the jump.
    act(() => markEntitlementsChecked(runtime, Date.now() + 6 * 60 * 60_000));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    await waitFor(() => expect(platformFetchResult).toHaveBeenCalledWith('/api/auth/me'));
  });

  it('does not schedule a stale-timer revalidation while the snapshot is still fresh', async () => {
    signedIn();
    renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(ENTITLEMENT_MAX_AGE_MS - 1);
    });

    expect(platformFetchResult).not.toHaveBeenCalled();
  });

  it('runs a queued 401 once the in-flight check resolves, instead of dropping it', async () => {
    signedIn();
    const { result } = renderHook(() => useSessionIntegrity(), { wrapper });

    let resolveFirst: (value: { ok: true; status: number; data: { id: string } }) => void;
    platformFetchResult.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );

    act(() => {
      // Kicks off the in-flight check (age is past MAX_AGE, so it is not fresh).
      vi.setSystemTime(Date.now() + ENTITLEMENT_MAX_AGE_MS + 1);
      publishSessionUnauthorized('/api/learn/progress');
    });
    expect(result.current.revalidating).toBe(true);

    // A second 401 arrives while the first check is still in flight.
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'guest', is_anonymous: true },
    });
    act(() => {
      publishSessionUnauthorized('/api/learn/notes');
    });

    act(() => {
      resolveFirst({ ok: true, status: 200, data: { id: 'u1' } });
    });

    // The queued 401 runs right after, and its verdict (session gone) wins.
    await waitFor(() => expect(result.current.sessionExpired).toBe(true));
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('clears the expired verdict when entitlements are fetched again', async () => {
    signedIn();
    const { result, rerender } = renderHook(() => useSessionIntegrity(), { wrapper });
    platformFetchResult.mockResolvedValue({ ok: false, status: 401, error: 'unauthorized' });

    act(() => {
      publishSessionUnauthorized('/api/learn/progress');
    });
    await waitFor(() => expect(result.current.sessionExpired).toBe(true));

    act(() => {
      // Signing back in produces a new /api/billing/me payload.
      shared.ctx = { me: { plan_id: 'pro' }, refresh };
      markEntitlementsChecked(runtime);
    });
    rerender();

    expect(result.current.sessionExpired).toBe(false);
    expect(result.current.trusted).toBe(true);
  });
});
