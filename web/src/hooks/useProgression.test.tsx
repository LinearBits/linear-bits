// @vitest-environment happy-dom

import { StrictMode, type PropsWithChildren, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  dailyChallengeDayKey,
  dailyChallengeSnapshot,
  markDailyChallengeComplete,
  refreshDailyChallenge,
  resetDailyChallengeForTests,
  setDailyChallengePick,
} from '@/store/persistence/dailyChallenge';
import { ensureActivityDay } from '@/store/persistence/activity';
import { upsertEnrollment } from '@/store/persistence/enrollments';
import { recordAttempt, recordRunPassed, resetProgress } from '@/store/persistence/progress';
import { scheduleReview } from '@/store/persistence/srs';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import { resetXpForTests, useXp, xpSnapshotForTests } from '@/store/persistence/xp';
import { writeSignedInHint } from '@/store/auth/signedInHint';
import { STORAGE_KEYS, STORAGE_NS } from '@/store/storageKeys';
import {
  resetProgressionAudienceBoundariesForTests,
  useDailyChallengeView,
  useProgression,
  useProgressionSignals,
} from './useProgression';

/** Only the auth audience fields the progression hooks read. */
type AuthState = {
  userId: string | null;
  isAnonymous: boolean;
  loading: boolean;
  identityEpoch: number;
};

const ACCOUNT: AuthState = {
  userId: 'learner-1',
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
};

const { fetchMock, completeMock, rewardsMock, recomputeMock, speculateMock, auth, canSave } =
  vi.hoisted(() => ({
    fetchMock: vi.fn(),
    completeMock: vi.fn(),
    rewardsMock: vi.fn(),
    recomputeMock: vi.fn(),
    speculateMock: vi.fn(),
    canSave: { current: true },
    auth: {
      current: {
        userId: 'learner-1',
        isAnonymous: false,
        loading: false,
        identityEpoch: 1,
      } as AuthState,
    },
  }));

vi.mock('@/platform/api/progression', () => ({
  fetchDailyChallenge: fetchMock,
  pushDailyChallengeCompletion: completeMock,
  fetchRewards: rewardsMock,
  recomputeRewards: recomputeMock,
  speculateProgressionReads: speculateMock,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth.current,
  useAuthOptional: () => auth.current,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ can: () => canSave.current }),
}));
vi.mock('./useEntitlements', () => ({
  useEntitlements: () => ({ can: () => canSave.current }),
}));

const SIGNED_OUT: AuthState = {
  userId: null,
  isAnonymous: false,
  loading: false,
  identityEpoch: 2,
};
const GUEST: AuthState = {
  userId: 'guest-1',
  isAnonymous: true,
  loading: false,
  identityEpoch: 1,
};
const RESOLVING: AuthState = {
  userId: null,
  isAnonymous: false,
  loading: true,
  identityEpoch: 0,
};

const itemId = 'daily-item';
const TODAY = dailyChallengeDayKey(new Date());
const SERVER_REWARDS = { xp: 20, level: 1, achievements: [] };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function StrictWrapper({ children }: PropsWithChildren) {
  return <StrictMode>{children}</StrictMode>;
}

function daily(overrides: Record<string, unknown> = {}) {
  return { date: TODAY, itemId, completedToday: false, streak: 0, history: [], ...overrides };
}

function clearPersistedStore(key: string): void {
  localStorage.removeItem(key);
  window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
}

function seedOverlappingProgressionEvidence(): void {
  recordRunPassed('shared-solve', 'v1');
  scheduleReview('shared-review', true);
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(cursor);
    date.setDate(cursor.getDate() - offset);
    ensureActivityDay(date);
  }
  setDailyChallengePick(TODAY, 'shared-daily');
  markDailyChallengeComplete(TODAY, 'shared-daily');
  upsertEnrollment('shared-course', { progress: 1, completedAt: Date.now() });
}

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(daily());
  completeMock.mockReset();
  completeMock.mockResolvedValue({ status: 'accepted', state: null });
  rewardsMock.mockReset();
  rewardsMock.mockResolvedValue(null);
  recomputeMock.mockReset();
  speculateMock.mockReset();
  recomputeMock.mockResolvedValue(null);
  auth.current = ACCOUNT;
  canSave.current = true;
  setSyncActive(true);
  resetDailyChallengeForTests();
  resetXpForTests();
  resetProgressionAudienceBoundariesForTests(runtime);
  resetProgress();
});

describe('useDailyChallengeView', () => {
  it('records the day’s pick without calling it done', async () => {
    const { result } = renderHook(() => useDailyChallengeView(itemId));
    expect(result.current.itemId).toBe(itemId);
    await waitFor(() =>
      expect(dailyChallengeSnapshot().days[TODAY]).toMatchObject({ itemId, completed: false }),
    );
    expect(result.current.completedToday).toBe(false);
  });

  it('does NOT count a failed attempt as completing the challenge', async () => {
    recordAttempt(itemId, false);
    const { result } = renderHook(() => useDailyChallengeView(itemId));
    await act(async () => Promise.resolve());
    expect(result.current.completedToday).toBe(false);
    expect(result.current.streak).toBe(0);
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('completes the challenge once the canonical run passes today', async () => {
    recordRunPassed(itemId, 'v1');
    const { result } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.completedToday).toBe(true));
    expect(result.current.streak).toBe(1);
    // The item only — the server stamps the completion with its own UTC day.
    expect(completeMock).toHaveBeenCalledWith(itemId);
  });

  it('does not call a completion refused ONCE a verdict — the evidence may be in flight', async () => {
    completeMock.mockResolvedValue({ status: 'rejected' });
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declineCount).toBe(1));
    rerender();
    expect(result.current.completedToday).toBe(true);
    expect(result.current.declinedByServer).toBe(false);
  });

  it('surfaces a refused completion once the retries are spent', async () => {
    completeMock.mockResolvedValue({ status: 'rejected' });
    fetchMock.mockResolvedValue(daily());
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(completeMock).toHaveBeenCalled());
    // Each visit offers the day once more, until the budget runs out.
    await act(async () => {
      await refreshDailyChallenge();
      await refreshDailyChallenge();
      await refreshDailyChallenge();
    });
    await waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declined).toBe(true));
    rerender();
    expect(result.current.completedToday).toBe(true);
    expect(result.current.declinedByServer).toBe(true);
  });

  it('leaves declinedByServer false while a completion is merely unacknowledged', async () => {
    completeMock.mockResolvedValue({ status: 'unavailable' });
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(completeMock).toHaveBeenCalled());
    rerender();
    expect(result.current.declinedByServer).toBe(false);
  });

  it('falls back to the local pick when the server names one this viewer cannot open', async () => {
    fetchMock.mockResolvedValue(daily({ itemId: 'premium-only' }));
    const { result, rerender } = renderHook(() =>
      useDailyChallengeView(itemId, (id) => id !== 'premium-only'),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    rerender();
    expect(result.current.itemId).toBe(itemId);
  });

  it.each([
    ['signed out', SIGNED_OUT],
    ['a guest', GUEST],
    ['an unresolved session', RESOLVING],
  ])('does not ask the server for %s — the endpoint only 401s', async (_name, state) => {
    auth.current = state;
    const { result } = renderHook(() => useDailyChallengeView(itemId));
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
    // The local pick still stands, which is what the 401 fallback produced.
    expect(result.current.itemId).toBe(itemId);
  });

  it('keeps a signed-in Free learner on the local daily view without saved history requests', async () => {
    canSave.current = false;
    setSyncActive(false);
    const { result } = renderHook(() => useDailyChallengeView(itemId));
    await Promise.resolve();
    expect(result.current.itemId).toBe(itemId);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(rewardsMock).not.toHaveBeenCalled();
  });

  it('asks once the session resolves to an account', async () => {
    auth.current = RESOLVING;
    const { rerender } = renderHook(() => useDailyChallengeView(itemId));
    expect(fetchMock).not.toHaveBeenCalled();

    auth.current = ACCOUNT;
    rerender();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('starts daily and rewards GETs while a signed-in hint is settling', async () => {
    writeSignedInHint(true);
    auth.current = RESOLVING;
    renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(speculateMock).toHaveBeenCalledTimes(1));
  });

  it('refreshes the daily challenge again when the account changes', async () => {
    const { rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('hides settled account data and blocks stale progress writes during an account change', async () => {
    const replacement = deferred<ReturnType<typeof daily> | null>();
    fetchMock.mockResolvedValueOnce(daily()).mockReturnValueOnce(replacement.promise);
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.completedToday).toBe(true));
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);
    completeMock.mockClear();

    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });

    expect(result.current).toMatchObject({
      itemId,
      streak: 0,
      completedToday: false,
      declinedByServer: false,
      history: [],
    });
    expect(dailyChallengeSnapshot().days[TODAY]).toBeUndefined();

    act(() => resetDailyChallengeForTests());
    expect(dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
    expect(completeMock).not.toHaveBeenCalled();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('blocks settled state and stale progress writes during a same-user session replacement', async () => {
    const replacement = deferred<ReturnType<typeof daily> | null>();
    fetchMock.mockResolvedValueOnce(daily()).mockReturnValueOnce(replacement.promise);
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.completedToday).toBe(true));
    completeMock.mockClear();

    act(() => {
      auth.current = { ...ACCOUNT, identityEpoch: 2 };
      rerender();
    });

    expect(result.current).toMatchObject({
      itemId,
      streak: 0,
      completedToday: false,
      declinedByServer: false,
      history: [],
    });
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);

    act(() => resetDailyChallengeForTests());
    expect(dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
    expect(completeMock).not.toHaveBeenCalled();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('keeps prior account data quarantined when the replacement account refresh fails', async () => {
    fetchMock
      .mockResolvedValueOnce(daily({ completedToday: true, streak: 7 }))
      .mockResolvedValueOnce(null)
      .mockResolvedValue(null);
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.completedToday).toBe(true));
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => Promise.resolve());

    expect(result.current).toMatchObject({
      itemId,
      streak: 0,
      completedToday: false,
      declinedByServer: false,
      history: [],
    });
    expect(dailyChallengeSnapshot().days[TODAY]).toBeUndefined();
  });

  it.each([
    ['signed out', SIGNED_OUT],
    ['a guest', GUEST],
  ])('clears account daily data before %s can use the local store', async (_name, nextAuth) => {
    fetchMock.mockResolvedValueOnce(
      daily({
        itemId: 'account-a-daily',
        completedToday: true,
        streak: 6,
        history: [{ date: '2026-01-01', itemId: 'account-a-history', completedAt: 1 }],
      }),
    );
    recordRunPassed('account-a-daily', 'v1');
    const { result, rerender, unmount } = renderHook(() => useDailyChallengeView('local-daily'));
    await waitFor(() => expect(result.current.itemId).toBe('account-a-daily'));

    act(() => {
      auth.current = nextAuth;
      rerender();
    });

    expect(result.current).toMatchObject({
      itemId: 'local-daily',
      streak: 0,
      completedToday: false,
    });
    expect(result.current.history.some((day) => day.itemId.startsWith('account-a-'))).toBe(false);
    await waitFor(() =>
      expect(dailyChallengeSnapshot().days[TODAY]).toMatchObject({
        itemId: 'local-daily',
        completed: false,
      }),
    );
    expect(
      Object.values(dailyChallengeSnapshot().days).some((day) =>
        day.itemId.startsWith('account-a-'),
      ),
    ).toBe(false);

    unmount();
    const remounted = renderHook(() => useDailyChallengeView('local-daily'));
    expect(remounted.result.current.completedToday).toBe(false);
    expect(
      remounted.result.current.history.some((day) => day.itemId.startsWith('account-a-')),
    ).toBe(false);
    remounted.unmount();
  });

  it('keeps account A progress quarantined when the daily store resets before sign-out', async () => {
    recordRunPassed(itemId, 'v1');
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.completedToday).toBe(true));

    act(() => resetDailyChallengeForTests());
    completeMock.mockClear();
    act(() => {
      auth.current = GUEST;
      rerender();
    });

    expect(result.current.completedToday).toBe(false);
    await waitFor(() =>
      expect(dailyChallengeSnapshot().days[TODAY]).toMatchObject({
        itemId,
        completed: false,
      }),
    );
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('replaces account A daily data before accepting account B response', async () => {
    fetchMock
      .mockResolvedValueOnce(
        daily({
          itemId: 'account-a-daily',
          completedToday: true,
          streak: 4,
          history: [{ date: '2026-01-01', itemId: 'account-a-history', completedAt: 1 }],
        }),
      )
      .mockResolvedValueOnce(
        daily({ itemId: 'account-b-daily', completedToday: false, streak: 0 }),
      );
    const { result, rerender } = renderHook(() => useDailyChallengeView('fallback'));
    await waitFor(() => expect(result.current.itemId).toBe('account-a-daily'));

    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(result.current.itemId).toBe('account-b-daily'));

    expect(dailyChallengeSnapshot().days[TODAY]).toMatchObject({
      itemId: 'account-b-daily',
      completed: false,
    });
    expect(dailyChallengeSnapshot().days['2026-01-01']).toBeUndefined();
  });

  it('ignores account A completion after auth changes without an external store reset', async () => {
    const staleCompletion = deferred<{
      status: 'accepted';
      state: ReturnType<typeof daily> | null;
    }>();
    fetchMock
      .mockResolvedValueOnce(daily({ itemId: 'account-a-daily' }))
      .mockResolvedValueOnce(daily({ itemId: 'account-b-daily' }));
    completeMock.mockReturnValue(staleCompletion.promise);
    const { result, rerender } = renderHook(() => useDailyChallengeView('fallback'));
    await waitFor(() => expect(result.current.itemId).toBe('account-a-daily'));

    act(() => recordRunPassed('account-a-daily', 'v1'));
    rerender();
    await waitFor(() => expect(completeMock).toHaveBeenCalledTimes(1));

    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(result.current.itemId).toBe('account-b-daily'));

    await act(async () => {
      staleCompletion.resolve({
        status: 'accepted',
        state: daily({ itemId: 'account-a-daily', completedToday: true, streak: 9 }),
      });
      await staleCompletion.promise;
    });
    expect(dailyChallengeSnapshot().serverStreak).toBe(0);
    expect(dailyChallengeSnapshot().days[TODAY]).toMatchObject({
      itemId: 'account-b-daily',
      completed: false,
    });
  });

  it('does not write account A completion into an unseen account B storage envelope', async () => {
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(result.current.itemId).toBe(itemId));
    completeMock.mockClear();
    localStorage.setItem(
      `${STORAGE_NS}:daily-challenge`,
      JSON.stringify({
        version: 2,
        audience: { kind: 'account', userId: 'learner-2' },
        data: {
          days: { [TODAY]: { date: TODAY, itemId, completed: false } },
          serverStreak: 0,
        },
      }),
    );

    act(() => recordRunPassed(itemId, 'v1'));
    rerender();
    await act(async () => Promise.resolve());

    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(false);
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('preserves cold guest work for the guest-to-account claim', async () => {
    auth.current = GUEST;
    const { result, rerender } = renderHook(() => useDailyChallengeView('guest-daily'));
    act(() => recordRunPassed('guest-daily', 'v1'));
    rerender();
    await waitFor(() => expect(result.current.completedToday).toBe(true));
    expect(completeMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(daily({ itemId: 'guest-daily' }));
    act(() => {
      auth.current = { ...ACCOUNT, identityEpoch: 3 };
      rerender();
    });
    await waitFor(() => expect(completeMock).toHaveBeenCalledWith('guest-daily'));
  });

  it('does not let an older account daily response overwrite the current account', async () => {
    const firstAccount = deferred<ReturnType<typeof daily> | null>();
    const secondAccount = deferred<ReturnType<typeof daily> | null>();
    fetchMock.mockReturnValueOnce(firstAccount.promise).mockReturnValueOnce(secondAccount.promise);
    const { result, rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    await act(async () => {
      secondAccount.resolve(daily({ itemId: 'account-two-daily' }));
      await secondAccount.promise;
    });
    await waitFor(() => expect(result.current.itemId).toBe('account-two-daily'));

    await act(async () => {
      firstAccount.resolve(daily({ itemId: 'account-one-daily' }));
      await firstAccount.promise;
    });
    expect(result.current.itemId).toBe('account-two-daily');
  });

  it('refreshes again when the same account signs in after signing out', async () => {
    const { rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    auth.current = SIGNED_OUT;
    rerender();
    auth.current = ACCOUNT;
    rerender();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('refreshes again when the auth session changes for the same account', async () => {
    const { rerender } = renderHook(() => useDailyChallengeView(itemId));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    auth.current = { ...ACCOUNT, identityEpoch: 2 };
    rerender();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('refreshes the mounted daily challenge when the UTC day rolls over', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T23:59:59.900Z'));
      renderHook(() => useDailyChallengeView(itemId));
      await act(async () => Promise.resolve());
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        vi.advanceTimersByTime(200);
        await Promise.resolve();
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses one UTC day snapshot when a throttled rollover timer has not fired', async () => {
    vi.useFakeTimers();
    try {
      auth.current = GUEST;
      vi.setSystemTime(new Date('2026-01-01T23:59:59.900Z'));
      const { result, rerender } = renderHook(() => useDailyChallengeView('daily'));
      expect(result.current.date).toBe('2026-01-01');

      vi.setSystemTime(new Date('2026-01-02T00:00:01.000Z'));
      rerender();
      expect(result.current.date).toBe('2026-01-01');
      expect(result.current.history[0]?.date).toBe(result.current.date);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries a null daily read and settles when the same audience recovers', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockResolvedValueOnce(null).mockResolvedValueOnce(daily({ streak: 4 }));
      const { result } = renderHook(() => useDailyChallengeView(itemId));
      await act(async () => Promise.resolve());
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.current.history).toEqual([]);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result.current.streak).toBe(0);
      expect(result.current.history).toHaveLength(14);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries a rejected daily read instead of retaining the failed promise', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(daily());
      const { result } = renderHook(() => useDailyChallengeView(itemId));
      await act(async () => Promise.resolve());
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.current.history).toEqual([]);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result.current.history).toHaveLength(14);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bounds retries when the daily endpoint stays unavailable', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
      fetchMock.mockResolvedValue(null);
      renderHook(() => useDailyChallengeView(itemId));
      await act(async () => Promise.resolve());
      expect(fetchMock).toHaveBeenCalledTimes(1);

      for (const delay of [250, 1_000, 4_000]) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(delay);
        });
      }
      expect(fetchMock).toHaveBeenCalledTimes(4);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a confirmed account visible through a failed UTC rollover refresh', async () => {
    vi.useFakeTimers();
    try {
      const firstDay = '2026-01-01';
      const nextDay = '2026-01-02';
      vi.setSystemTime(new Date('2026-01-01T23:59:59.900Z'));
      fetchMock
        .mockResolvedValueOnce(
          daily({ date: firstDay, completedToday: true, streak: 3, itemId: 'first-day' }),
        )
        .mockResolvedValue(null);
      const { result } = renderHook(() => useDailyChallengeView('next-day'));
      await act(async () => Promise.resolve());
      await act(async () => {
        await vi.waitFor(() => expect(result.current.date).toBe(firstDay));
      });
      expect(result.current.completedToday).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
      expect(result.current.date).toBe(nextDay);
      expect(result.current.itemId).toBe('next-day');
      expect(result.current.history[1]).toMatchObject({
        date: firstDay,
        itemId: 'first-day',
        completed: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('useProgressionSignals', () => {
  it('counts course completion only after the server completion is recorded', () => {
    const key = STORAGE_KEYS.LEARNER_ENROLLMENTS;
    const now = Date.now();
    const course = { courseId: 'course', enrolledAt: now, updatedAt: now, progress: 1 };
    const publish = (completedAt?: number) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          byCourse: { course: { ...course, ...(completedAt ? { completedAt } : {}) } },
        }),
      );
      window.dispatchEvent(new StorageEvent('storage', { key }));
    };

    try {
      act(() => clearPersistedStore(key));
      const { result } = renderHook(() => useProgressionSignals());
      act(() => publish());
      expect(result.current.completedCourseIds).not.toContain('course');

      act(() => publish(now));
      expect(result.current.completedCourseIds).toContain('course');
    } finally {
      act(() => clearPersistedStore(key));
    }
  });

  it('shares one evidence object across mounted readers until a source store moves', () => {
    const first = renderHook(() => useProgressionSignals(), { wrapper });
    const second = renderHook(() => useProgressionSignals(), { wrapper });
    const before = first.result.current;
    expect(second.result.current).toBe(before);

    act(() => {
      recordRunPassed('shared-signal', 'v1');
    });
    expect(first.result.current).not.toBe(before);
    expect(first.result.current.solvedIds).toContain('shared-signal');
    expect(second.result.current).toBe(first.result.current);
  });
});

describe('useProgression', () => {
  it('makes one initial rewards read through a StrictMode effect replay', async () => {
    rewardsMock.mockResolvedValue(SERVER_REWARDS);
    const { result } = renderHook(() => useProgression(), { wrapper: StrictWrapper });

    await waitFor(() => expect(result.current.source).toBe('server'));
    expect(rewardsMock).toHaveBeenCalledTimes(1);
    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('quarantines the local estimate until the signed-in audience is confirmed', async () => {
    recordRunPassed('a', 'v1');
    const { result } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalled());
    expect(result.current.source).toBe('local');
    expect(result.current.xp).toBe(0);
    expect(result.current.badges).toEqual([]);
  });

  it('shows a signed-in Free learner their local XP without a rewards request', async () => {
    // Rewards are a Pro route: a Free account used to fetch it, take a 403,
    // never gain standing, and stay pinned at Level 1 · 0 XP.
    canSave.current = false;
    setSyncActive(false);
    recordRunPassed('a', 'v1'); // worth 50 XP on the local ladder
    const { result } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBeGreaterThan(0));
    expect(result.current.source).toBe('local');
    expect(rewardsMock).not.toHaveBeenCalled();
  });

  it('replaces the local estimate with the server total — it never sums them', async () => {
    recordRunPassed('a', 'v1'); // worth 50 XP on the local ladder
    rewardsMock.mockResolvedValue({
      xp: 20,
      level: 1,
      achievements: [
        {
          id: 'learn-first-solve',
          title: 'First Blood',
          description: 'Solved your first problem.',
          icon: 'sparkles',
          sortOrder: 1,
          earnedAt: 1_760_000_000_000,
        },
      ],
    });
    const { result } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));
    expect(result.current.xp).toBe(20);
    expect(result.current.level).toBe(1);
    expect(result.current.levelSpan).toBe(100);
    expect(result.current.levelInto).toBe(20);
  });

  it('renders the server’s badge catalog, with its titles and unlock dates', async () => {
    rewardsMock.mockResolvedValue({
      xp: 0,
      level: 1,
      achievements: [
        {
          id: 'learn-night-owl',
          title: 'Night Owl',
          description: 'Studied between midnight and 4am UTC.',
          icon: 'moon',
          sortOrder: 12,
          earnedAt: 0,
        },
      ],
    });
    const { result } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));
    expect(result.current.badges).toEqual([
      {
        id: 'learn-night-owl',
        title: 'Night Owl',
        description: 'Studied between midnight and 4am UTC.',
        icon: 'moon',
        earned: false,
        earnedAt: 0,
      },
    ]);
    expect(result.current.earnedCount).toBe(0);
  });

  it('reads first and only recomputes once the learner’s evidence moves', async () => {
    rewardsMock.mockResolvedValue(SERVER_REWARDS);
    const { rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));
    expect(recomputeMock).not.toHaveBeenCalled();

    act(() => {
      recordRunPassed('a', 'v1');
      rerender();
    });
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));
    await act(async () => Promise.resolve());
    expect(rewardsMock).toHaveBeenCalledTimes(1);
  });

  it('coalesces the newest evidence and never overlaps reward recomputes', async () => {
    const initial = deferred<typeof SERVER_REWARDS | null>();
    const firstRecompute = deferred<typeof SERVER_REWARDS | null>();
    const trailingRecompute = deferred<typeof SERVER_REWARDS | null>();
    let activeRecomputes = 0;
    let maximumActiveRecomputes = 0;
    const track = (gate: ReturnType<typeof deferred<typeof SERVER_REWARDS | null>>) => {
      activeRecomputes += 1;
      maximumActiveRecomputes = Math.max(maximumActiveRecomputes, activeRecomputes);
      return gate.promise.finally(() => {
        activeRecomputes -= 1;
      });
    };
    rewardsMock.mockReturnValue(initial.promise);
    recomputeMock
      .mockImplementationOnce(() => track(firstRecompute))
      .mockImplementationOnce(() => track(trailingRecompute));
    const { rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));

    act(() => recordRunPassed('a', 'v1'));
    rerender();
    act(() => recordRunPassed('b', 'v1'));
    rerender();
    expect(recomputeMock).not.toHaveBeenCalled();

    await act(async () => {
      initial.resolve(SERVER_REWARDS);
      await initial.promise;
    });
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));

    act(() => recordRunPassed('c', 'v1'));
    rerender();
    act(() => recordRunPassed('d', 'v1'));
    rerender();
    expect(recomputeMock).toHaveBeenCalledTimes(1);
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      firstRecompute.resolve(SERVER_REWARDS);
      await firstRecompute.promise;
    });
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(2));
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      trailingRecompute.resolve(SERVER_REWARDS);
      await trailingRecompute.promise;
    });
    expect(maximumActiveRecomputes).toBe(1);
  });

  it('does not start queued reward work after unmount', async () => {
    const initial = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock.mockReturnValue(initial.promise);
    const { rerender, unmount } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));

    act(() => recordRunPassed('a', 'v1'));
    rerender();
    unmount();
    await act(async () => {
      initial.resolve(SERVER_REWARDS);
      await initial.promise;
    });

    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('starts a fresh read and ignores stale rewards when the account changes', async () => {
    const firstAccount = deferred<typeof SERVER_REWARDS | null>();
    const secondAccount = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock
      .mockReturnValueOnce(firstAccount.promise)
      .mockReturnValueOnce(secondAccount.promise);
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    expect(result.current.source).toBe('local');
    expect(result.current.xp).toBe(0);
    expect(result.current.badges).toEqual([]);

    await act(async () => {
      secondAccount.resolve({ ...SERVER_REWARDS, xp: 222 });
      await secondAccount.promise;
    });
    await waitFor(() => expect(result.current.xp).toBe(222));

    await act(async () => {
      firstAccount.resolve({ ...SERVER_REWARDS, xp: 111 });
      await firstAccount.promise;
    });
    expect(result.current.xp).toBe(222);
    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('does not launch queued account A work when auth changes before its effect commits', async () => {
    const firstARecompute = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock
      .mockResolvedValueOnce(SERVER_REWARDS)
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 222 });
    recomputeMock.mockReturnValueOnce(firstARecompute.promise);
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));

    act(() => recordRunPassed('a', 'v1'));
    rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));

    act(() => recordRunPassed('b', 'v1'));
    rerender();
    expect(recomputeMock).toHaveBeenCalledTimes(1);

    // The cookie can change before React flushes the corresponding auth effect.
    // Settling A must only wake React; it must not directly launch A's queued
    // request under B's already-installed cookie.
    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    await act(async () => {
      firstARecompute.resolve({ ...SERVER_REWARDS, xp: 111 });
      await firstARecompute.promise;
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.xp).toBe(222));
    expect(recomputeMock).toHaveBeenCalledTimes(1);
  });

  it('starts a fresh read for every account audience transition', async () => {
    rewardsMock
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 })
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 222 })
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 333 });
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBe(111));

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();
    await waitFor(() => expect(result.current.xp).toBe(222));

    auth.current = { ...ACCOUNT, identityEpoch: 3 };
    rerender();
    await waitFor(() => expect(result.current.xp).toBe(333));
    expect(rewardsMock).toHaveBeenCalledTimes(3);
    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('starts a fresh read when the same account receives a replacement session', async () => {
    rewardsMock
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 })
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 222 });
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBe(111));

    auth.current = { ...ACCOUNT, identityEpoch: 2 };
    rerender();
    expect(result.current.source).toBe('local');
    expect(result.current.xp).toBe(0);
    expect(result.current.badges).toEqual([]);
    await waitFor(() => expect(result.current.xp).toBe(222));
    expect(rewardsMock).toHaveBeenCalledTimes(2);
    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('does not let a hung old session block a same-user replacement session', async () => {
    const oldSession = deferred<typeof SERVER_REWARDS | null>();
    const replacementSession = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock
      .mockReturnValueOnce(oldSession.promise)
      .mockReturnValueOnce(replacementSession.promise);
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));

    act(() => {
      auth.current = { ...ACCOUNT, identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));

    await act(async () => {
      replacementSession.resolve({ ...SERVER_REWARDS, xp: 222 });
      await replacementSession.promise;
    });
    await waitFor(() => expect(result.current.xp).toBe(222));

    await act(async () => {
      oldSession.resolve({ ...SERVER_REWARDS, xp: 111 });
      await oldSession.promise;
    });
    expect(result.current.xp).toBe(222);
  });

  it('serializes reward writes across concurrent hook instances', async () => {
    const firstRecompute = deferred<typeof SERVER_REWARDS | null>();
    const secondRecompute = deferred<typeof SERVER_REWARDS | null>();
    let activeRecomputes = 0;
    let maximumActiveRecomputes = 0;
    const track = (gate: ReturnType<typeof deferred<typeof SERVER_REWARDS | null>>) => {
      activeRecomputes += 1;
      maximumActiveRecomputes = Math.max(maximumActiveRecomputes, activeRecomputes);
      return gate.promise.finally(() => {
        activeRecomputes -= 1;
      });
    };
    rewardsMock.mockResolvedValue(SERVER_REWARDS);
    recomputeMock
      .mockImplementationOnce(() => track(firstRecompute))
      .mockImplementationOnce(() => track(secondRecompute));
    const { rerender } = renderHook(() => [useProgression(), useProgression()], { wrapper });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));

    act(() => recordRunPassed('a', 'v1'));
    rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      firstRecompute.resolve({ ...SERVER_REWARDS, xp: 111 });
      await firstRecompute.promise;
    });
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(2));
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      secondRecompute.resolve({ ...SERVER_REWARDS, xp: 222 });
      await secondRecompute.promise;
    });
    expect(maximumActiveRecomputes).toBe(1);
  });

  it('serializes a new hook behind a write left by an unmounted hook', async () => {
    const oldRecompute = deferred<typeof SERVER_REWARDS | null>();
    const newRecompute = deferred<typeof SERVER_REWARDS | null>();
    const laterRecompute = deferred<typeof SERVER_REWARDS | null>();
    let activeRecomputes = 0;
    let maximumActiveRecomputes = 0;
    const track = (gate: ReturnType<typeof deferred<typeof SERVER_REWARDS | null>>) => {
      activeRecomputes += 1;
      maximumActiveRecomputes = Math.max(maximumActiveRecomputes, activeRecomputes);
      return gate.promise.finally(() => {
        activeRecomputes -= 1;
      });
    };
    rewardsMock.mockResolvedValue(SERVER_REWARDS);
    recomputeMock
      .mockImplementationOnce(() => track(oldRecompute))
      .mockImplementationOnce(() => track(newRecompute))
      .mockImplementationOnce(() => track(laterRecompute));
    const oldHook = renderHook(() => useProgression(), { wrapper });
    await waitFor(() => expect(oldHook.result.current.source).toBe('server'));

    act(() => recordRunPassed('a', 'v1'));
    oldHook.rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));
    oldHook.unmount();

    const newHook = renderHook(() => useProgression(), { wrapper });
    expect(newHook.result.current.source).toBe('local');
    expect(rewardsMock).toHaveBeenCalledTimes(1);
    expect(recomputeMock).toHaveBeenCalledTimes(1);
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      oldRecompute.resolve({ ...SERVER_REWARDS, xp: 111 });
      await oldRecompute.promise;
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(newHook.result.current.source).toBe('server'));

    act(() => recordRunPassed('b', 'v1'));
    newHook.rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(2));
    expect(maximumActiveRecomputes).toBe(1);

    await act(async () => {
      newRecompute.resolve({ ...SERVER_REWARDS, xp: 222 });
      await newRecompute.promise;
    });
    expect(maximumActiveRecomputes).toBe(1);

    // A settled entry must leave the module-level coordinator, or a later move
    // would attach to a dead waiter set and never start.
    act(() => recordRunPassed('c', 'v1'));
    newHook.rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(3));
    await act(async () => {
      laterRecompute.resolve({ ...SERVER_REWARDS, xp: 333 });
      await laterRecompute.promise;
    });
    expect(maximumActiveRecomputes).toBe(1);
  });

  it('discards a pre-logout flight and reads the replacement session immediately', async () => {
    const oldRecompute = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock
      .mockResolvedValueOnce(SERVER_REWARDS)
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 222 });
    recomputeMock.mockReturnValueOnce(oldRecompute.promise);
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));

    act(() => recordRunPassed('a', 'v1'));
    rerender();
    await waitFor(() => expect(recomputeMock).toHaveBeenCalledTimes(1));

    auth.current = SIGNED_OUT;
    rerender();
    expect(result.current.source).toBe('local');
    auth.current = { ...ACCOUNT, identityEpoch: 3 };
    rerender();
    expect(result.current.source).toBe('local');
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.xp).toBe(222));

    await act(async () => {
      oldRecompute.resolve({ ...SERVER_REWARDS, xp: 111 });
      await oldRecompute.promise;
    });
    expect(result.current.xp).toBe(222);
    expect(recomputeMock).toHaveBeenCalledTimes(1);
  });

  it('never escalates to a write for a learner the server has no standing for', async () => {
    // Offline, or an account the rewards routes do not answer for. Posting a
    // recompute would fail just as the read did, and local counters move on
    // hydration alone, so it would do so repeatedly.
    const { rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));

    act(() => {
      recordRunPassed('a', 'v1');
      rerender();
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    await act(async () => Promise.resolve());
    expect(recomputeMock).not.toHaveBeenCalled();
  });

  it('keeps the last confirmed standing when a later call comes back empty', async () => {
    rewardsMock.mockResolvedValue({ xp: 300, level: 2, achievements: [] });
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));

    recomputeMock.mockResolvedValue(null); // connection dropped mid-session
    act(() => {
      recordRunPassed('a', 'v1');
      rerender();
    });
    await waitFor(() => expect(recomputeMock).toHaveBeenCalled());
    await act(async () => Promise.resolve());
    rerender();
    expect(result.current.xp).toBe(300);
    expect(result.current.source).toBe('server');
  });

  it.each([
    ['signed out', SIGNED_OUT],
    ['a guest', GUEST],
  ])('reads no standing for %s, and shows the local estimate', async (_name, state) => {
    auth.current = state;
    recordRunPassed('a', 'v1');
    const { result } = renderHook(() => useProgression());
    await Promise.resolve();
    expect(rewardsMock).not.toHaveBeenCalled();
    expect(recomputeMock).not.toHaveBeenCalled();
    expect(result.current.source).toBe('local');
    expect(result.current.xp).toBeGreaterThan(0);
  });

  it('does not expose retained local XP while authentication is unresolved', async () => {
    auth.current = RESOLVING;
    recordRunPassed('a', 'v1');
    const { result } = renderHook(() => useProgression());
    await Promise.resolve();
    expect(rewardsMock).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ source: 'local', xp: 0, badges: [] });
  });

  it('hides account A local awards while account B is awaiting confirmation', async () => {
    rewardsMock.mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 });
    const secondAccount = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock.mockReturnValueOnce(secondAccount.promise);
    recordRunPassed('account-a-solve', 'v1');
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBe(111));

    auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
    rerender();
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    expect(result.current).toMatchObject({ source: 'local', xp: 0, badges: [] });

    await act(async () => {
      secondAccount.resolve({ ...SERVER_REWARDS, xp: 222 });
      await secondAccount.promise;
    });
    await waitFor(() => expect(result.current.xp).toBe(222));
  });

  it('keeps account A evidence quarantined when the XP store resets before account B', async () => {
    rewardsMock.mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 });
    const secondAccount = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock.mockReturnValueOnce(secondAccount.promise);
    recordRunPassed('account-a-solve', 'v1');
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBe(111));
    await waitFor(() => expect(Object.keys(xpSnapshotForTests().awards)).toHaveLength(1));

    act(() => resetXpForTests());
    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));

    await act(async () => {
      secondAccount.resolve({ ...SERVER_REWARDS, xp: 222 });
      await secondAccount.promise;
    });
    await waitFor(() => expect(result.current.xp).toBe(222));
    expect(xpSnapshotForTests().awards).toEqual({});
  });

  it('does not reconcile account A evidence into an unseen account B storage envelope', async () => {
    rewardsMock.mockResolvedValue(SERVER_REWARDS);
    const { rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));
    localStorage.setItem(
      `${STORAGE_NS}:learner-xp`,
      JSON.stringify({
        version: 2,
        audience: { kind: 'account', userId: 'learner-2' },
        data: { awards: {} },
      }),
    );

    act(() => recordRunPassed('account-a-late-solve', 'v1'));
    rerender();
    await act(async () => Promise.resolve());

    expect(xpSnapshotForTests().awards).toEqual({});
  });

  it.each([
    ['signed out', SIGNED_OUT],
    ['a guest', GUEST],
  ])('clears account XP before %s may earn a fresh local estimate', async (_name, nextAuth) => {
    rewardsMock.mockResolvedValue({ ...SERVER_REWARDS, xp: 111 });
    recordRunPassed('account-a-solve', 'v1');
    const first = renderHook(() => useProgression(), { wrapper });
    await waitFor(() => expect(first.result.current.xp).toBe(111));

    act(() => {
      auth.current = nextAuth;
      first.rerender();
    });
    expect(first.result.current).toMatchObject({ source: 'local', xp: 0, earnedCount: 0 });
    expect(first.result.current.badges.some((badge) => badge.earned)).toBe(false);
    await act(async () => Promise.resolve());
    expect(first.result.current.xp).toBe(0);

    first.unmount();
    const remounted = renderHook(() => useProgression(), { wrapper });
    expect(remounted.result.current.xp).toBe(0);

    act(() => recordRunPassed('local-after-account', 'v1'));
    remounted.rerender();
    await waitFor(() => expect(remounted.result.current.xp).toBe(50));
    remounted.unmount();
  });

  it('lets a guest re-earn overlapping evidence after every source category resets', async () => {
    clearPersistedStore(STORAGE_KEYS.SRS_DECK);
    clearPersistedStore(STORAGE_KEYS.ACTIVITY);
    clearPersistedStore(STORAGE_KEYS.LEARNER_ENROLLMENTS);
    seedOverlappingProgressionEvidence();
    rewardsMock.mockResolvedValue({ ...SERVER_REWARDS, xp: 111 });
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));
    await waitFor(() => expect(Object.keys(xpSnapshotForTests().awards)).toHaveLength(5));

    act(() => {
      auth.current = GUEST;
      rerender();
    });
    await waitFor(() => expect(xpSnapshotForTests().awards).toEqual({}));

    act(() => {
      resetProgress();
      clearPersistedStore(STORAGE_KEYS.SRS_DECK);
      clearPersistedStore(STORAGE_KEYS.ACTIVITY);
      resetDailyChallengeForTests();
      clearPersistedStore(STORAGE_KEYS.LEARNER_ENROLLMENTS);
      setSyncActive(false);
    });
    await act(async () => Promise.resolve());

    act(() => seedOverlappingProgressionEvidence());
    await waitFor(() =>
      expect(Object.keys(xpSnapshotForTests().awards).sort()).toEqual([
        `course:shared-course`,
        `daily:${TODAY}`,
        'review:shared-review',
        'solved:shared-solve',
        'streak:7',
      ]),
    );
  });

  it('lets account B retain identical evidence restored while its first read is pending', async () => {
    clearPersistedStore(STORAGE_KEYS.SRS_DECK);
    clearPersistedStore(STORAGE_KEYS.ACTIVITY);
    clearPersistedStore(STORAGE_KEYS.LEARNER_ENROLLMENTS);
    seedOverlappingProgressionEvidence();
    rewardsMock.mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 });
    const secondAccount = deferred<typeof SERVER_REWARDS | null>();
    rewardsMock.mockReturnValueOnce(secondAccount.promise);
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.source).toBe('server'));
    await waitFor(() => expect(Object.keys(xpSnapshotForTests().awards)).toHaveLength(5));

    act(() => resetXpForTests());
    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(2));
    expect(result.current).toMatchObject({ source: 'local', xp: 0 });

    act(() => {
      resetProgress();
      clearPersistedStore(STORAGE_KEYS.SRS_DECK);
      clearPersistedStore(STORAGE_KEYS.ACTIVITY);
      resetDailyChallengeForTests();
      clearPersistedStore(STORAGE_KEYS.LEARNER_ENROLLMENTS);
    });
    await act(async () => Promise.resolve());

    act(() => seedOverlappingProgressionEvidence());
    await act(async () => Promise.resolve());
    await act(async () => {
      secondAccount.resolve({ ...SERVER_REWARDS, xp: 222 });
      await secondAccount.promise;
    });
    await waitFor(() => expect(result.current.xp).toBe(222));
    await waitFor(() => expect(Object.keys(xpSnapshotForTests().awards)).toHaveLength(5));
  });

  it('does not persist account A awards into account B after B is confirmed', async () => {
    rewardsMock
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 111 })
      .mockResolvedValueOnce({ ...SERVER_REWARDS, xp: 222 });
    recordRunPassed('account-a-solve', 'v1');
    const { result, rerender } = renderHook(() => useProgression());
    await waitFor(() => expect(result.current.xp).toBe(111));

    act(() => {
      auth.current = { ...ACCOUNT, userId: 'learner-2', identityEpoch: 2 };
      rerender();
    });
    await waitFor(() => expect(result.current.xp).toBe(222));
    const local = renderHook(() => useXp());
    expect(local.result.current.awards).toEqual({});
    local.unmount();
  });

  it('reads — not recomputes — on the first look after signing in', async () => {
    auth.current = SIGNED_OUT;
    rewardsMock.mockResolvedValue({ xp: 20, level: 1, achievements: [] });
    const { rerender } = renderHook(() => useProgression());
    // Local counters move while signed out; none of it may escalate the first
    // request for the account to a write.
    act(() => {
      recordRunPassed('a', 'v1');
      rerender();
    });
    expect(rewardsMock).not.toHaveBeenCalled();

    act(() => {
      auth.current = { ...ACCOUNT, identityEpoch: 3 };
      rerender();
    });
    await waitFor(() => expect(rewardsMock).toHaveBeenCalledTimes(1));
    await act(async () => Promise.resolve());
    expect(recomputeMock).not.toHaveBeenCalled();
  });
});
