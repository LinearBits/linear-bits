// @vitest-environment happy-dom

import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  beginMockAssessment,
  beginMockAssessmentVerification,
  clearMockAssessmentForAccountCleanup,
  clearMockAssessment,
  finishMockAssessment,
  mockAssessmentHasPendingVerification,
  mockAssessmentAudienceForAuth,
  mockAssessmentSnapshot,
  nextMockProblem,
  recordMockAssessmentOutcome,
  resetMockAssessmentForTests,
  resolveMockAssessmentVerification,
  useMockAssessmentHasSession,
  useMockAssessment,
} from './mockAssessmentStore';

const T0 = new Date('2026-03-02T09:00:00Z').getTime();
const auth = (userId: string, identityEpoch: number) => ({
  configured: true,
  loading: false,
  authUnavailable: false,
  userId,
  identityEpoch,
  isAnonymous: false,
});
const AUDIENCE_A = mockAssessmentAudienceForAuth(auth('learner-a', 1))!;
const AUDIENCE_A_NEXT = mockAssessmentAudienceForAuth(auth('learner-a', 2))!;
const AUDIENCE_B = mockAssessmentAudienceForAuth(auth('learner-b', 1))!;

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

function begin(audience = AUDIENCE_A): boolean {
  return beginMockAssessment(
    audience,
    {
      id: 'plan-1:w1',
      title: 'Week 1 assessment',
      candidates: [
        { itemId: 'two-sum', title: 'Two Sum', runnerCaseCount: 3 },
        { itemId: 'valid-parens', title: 'Valid Parentheses', runnerCaseCount: 3 },
      ],
      count: 2,
      now: T0,
    },
    runtime,
  );
}

function stored(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT) ?? 'null') as Record<
    string,
    unknown
  >;
}

beforeEach(() => {
  runtime = createAppRuntime();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  resetMockAssessmentForTests(runtime);
});

afterEach(() => {
  cleanup();
  resetMockAssessmentForTests(runtime);
  vi.useRealTimers();
});

describe('mock assessment audience isolation', () => {
  it('tracks session presence for the current audience through submission and cleanup', () => {
    const { result, rerender } = renderHook(
      ({ audience }) => useMockAssessmentHasSession(audience),
      { initialProps: { audience: AUDIENCE_A }, wrapper },
    );
    expect(result.current).toBe(false);

    act(() => {
      expect(begin()).toBe(true);
    });
    expect(result.current).toBe(true);

    rerender({ audience: AUDIENCE_B });
    expect(result.current).toBe(false);
    rerender({ audience: AUDIENCE_A_NEXT });
    expect(result.current).toBe(true);

    act(() => {
      finishMockAssessment({ audience: AUDIENCE_A_NEXT, now: T0 + 1_000, runtime });
    });
    expect(result.current).toBe(true);
    act(() => {
      clearMockAssessment(AUDIENCE_A_NEXT, runtime);
    });
    expect(result.current).toBe(false);
  });

  it('runs guest and Free assessments in memory without replacing saved Pro state', () => {
    const guest = mockAssessmentAudienceForAuth({ ...auth('guest-a', 1), isAnonymous: true });
    const free = mockAssessmentAudienceForAuth(auth('learner-b', 1), false);
    expect(guest).not.toBeNull();
    expect(begin()).toBe(true);
    const proStored = localStorage.getItem('linear-pad:mock-assessment');

    expect(begin(guest!)).toBe(true);
    expect(mockAssessmentSnapshot(guest, runtime).session).not.toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBe(proStored);

    expect(begin(free!)).toBe(true);
    expect(mockAssessmentSnapshot(free, runtime).session).not.toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBe(proStored);
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).not.toBeNull();
  });

  it('persists a durable owner across same-user epochs and hides it from another account', () => {
    expect(begin()).toBe(true);

    expect(stored()).toMatchObject({
      version: 3,
      owner: { userId: 'learner-a' },
      sessionKey: expect.any(String),
    });
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).not.toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_A_NEXT, runtime).session).not.toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session).toBeNull();
  });

  it('lets a different account replace an inaccessible stale-owner session', () => {
    expect(begin()).toBe(true);
    expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session).toBeNull();

    expect(begin(AUDIENCE_B)).toBe(true);

    expect(stored()).toMatchObject({ owner: { userId: 'learner-b' } });
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session?.id).toBe('plan-1:w1');
  });

  it('re-reads a removal before mutation so stale state cannot recreate the key', () => {
    begin();
    localStorage.removeItem(STORAGE_KEYS.MOCK_ASSESSMENT);

    nextMockProblem(AUDIENCE_A, T0 + 1_000, runtime);

    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
  });

  it('does not let an old audience mutate or clear a replacement owned by another account', () => {
    begin();
    const replacement = {
      ...stored(),
      owner: { userId: 'learner-b' },
      revision: 'replacement-b',
    };
    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, JSON.stringify(replacement));

    nextMockProblem(AUDIENCE_A, T0 + 1_000, runtime);
    clearMockAssessment(AUDIENCE_A, runtime);

    expect(stored()).toEqual(replacement);
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session?.index).toBe(0);
  });

  it('does not resurrect a cleared assessment when trusted verification resolves late', () => {
    const attemptedAt = T0 + 1_000;
    begin();
    recordMockAssessmentOutcome(AUDIENCE_A, 'two-sum', 'attempted', attemptedAt, runtime);
    const token = beginMockAssessmentVerification(
      AUDIENCE_A,
      'two-sum',
      attemptedAt,
      undefined,
      runtime,
    )!;
    expect(token).toEqual(expect.any(String));
    localStorage.removeItem(STORAGE_KEYS.MOCK_ASSESSMENT);

    resolveMockAssessmentVerification(AUDIENCE_A, 'two-sum', token, true, undefined, runtime);

    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
  });

  it('reconciles removal and replacement storage events without writing them back', () => {
    begin();
    const { result } = renderHook(() => useMockAssessment(AUDIENCE_A), { wrapper });
    expect(result.current.session).not.toBeNull();

    act(() => {
      localStorage.removeItem(STORAGE_KEYS.MOCK_ASSESSMENT);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.MOCK_ASSESSMENT,
          oldValue: 'owned-a',
          newValue: null,
        }),
      );
    });
    expect(result.current.session).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull();

    begin(AUDIENCE_B);
    const replacement = localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.MOCK_ASSESSMENT,
          oldValue: null,
          newValue: replacement,
        }),
      );
    });
    expect(result.current.session).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBe(replacement);
  });

  it('parses storage again only once the stored record has changed', () => {
    begin();
    const external = stored() as { revision: string };
    external.revision = 'another-tab';
    const parse = vi.spyOn(JSON, 'parse');
    const recordParses = () =>
      parse.mock.calls.filter(([text]) => String(text).includes('"sessionKey"')).length;

    for (let i = 0; i < 5; i += 1) mockAssessmentSnapshot(AUDIENCE_A, runtime);
    expect(recordParses()).toBe(0);

    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, JSON.stringify(external));
    mockAssessmentSnapshot(AUDIENCE_A, runtime);
    expect(recordParses()).toBe(1);
    parse.mockRestore();
  });

  it('reconciles localStorage.clear events', () => {
    begin();
    const { result } = renderHook(() => useMockAssessment(AUDIENCE_A), { wrapper });

    act(() => {
      localStorage.clear();
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });

    expect(result.current.session).toBeNull();
  });

  it('lets an observed external removal win over an earlier failed local write', () => {
    const { result } = renderHook(() => useMockAssessment(AUDIENCE_A), { wrapper });
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    act(() => expect(begin()).toBe(true));
    expect(result.current.session).not.toBeNull();

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.MOCK_ASSESSMENT,
          oldValue: null,
          newValue: null,
        }),
      );
    });

    setItem.mockRestore();
    expect(result.current.session).toBeNull();
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull();
  });

  it('persists a new session when a previously failed account cleanup recovers during commit', () => {
    expect(begin()).toBe(true);
    const nativeRemoveItem = window.localStorage.removeItem.bind(window.localStorage);
    let failedRemovals = 0;
    const removeItem = vi
      .spyOn(window.localStorage, 'removeItem')
      .mockImplementation((key: string) => {
        if (key === STORAGE_KEYS.MOCK_ASSESSMENT && failedRemovals < 2) {
          failedRemovals += 1;
          throw new Error('blocked');
        }
        nativeRemoveItem(key);
      });

    try {
      clearMockAssessmentForAccountCleanup(runtime);
      expect(begin(AUDIENCE_B)).toBe(true);

      expect(stored()).toMatchObject({
        owner: { userId: 'learner-b' },
        session: { id: 'plan-1:w1' },
      });
      expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session?.id).toBe('plan-1:w1');
    } finally {
      removeItem.mockRestore();
    }
  });

  it('keeps retrying a failed account cleanup instead of adopting a stale tab replacement', () => {
    expect(begin()).toBe(true);
    const stale = localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)!;
    const nativeRemoveItem = window.localStorage.removeItem.bind(window.localStorage);
    const removeItem = vi.spyOn(window.localStorage, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    clearMockAssessmentForAccountCleanup(runtime);
    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, stale);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.MOCK_ASSESSMENT,
        oldValue: null,
        newValue: stale,
      }),
    );
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();

    removeItem.mockImplementation(nativeRemoveItem);
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull();
    removeItem.mockRestore();
  });

  it('keeps a dirty in-memory owner authoritative when inaccessible storage recovers stale data', () => {
    expect(begin()).toBe(true);
    const nativeGetItem = window.localStorage.getItem.bind(window.localStorage);
    const nativeSetItem = window.localStorage.setItem.bind(window.localStorage);
    const removeItem = vi.spyOn(window.localStorage, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    resetMockAssessmentForTests(runtime);
    removeItem.mockRestore();
    const getItem = vi
      .spyOn(window.localStorage, 'getItem')
      .mockImplementation((key: string) =>
        key === STORAGE_KEYS.MOCK_ASSESSMENT ? null : nativeGetItem(key),
      );
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.MOCK_ASSESSMENT) throw new Error('blocked');
      nativeSetItem(key, value);
    });

    expect(begin(AUDIENCE_B)).toBe(true);
    getItem.mockRestore();
    setItem.mockRestore();

    expect(mockAssessmentSnapshot(AUDIENCE_B, runtime).session?.id).toBe('plan-1:w1');
    expect(stored()).toMatchObject({ owner: { userId: 'learner-b' } });
  });

  it('drops a stale tab pending token for an attempt made after the winning submission', () => {
    expect(begin()).toBe(true);
    const stale = JSON.parse(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)!);
    const submittedAt = T0 + 5_000;
    const staleAttemptedAt = submittedAt + 1_000;
    finishMockAssessment({ audience: AUDIENCE_A, now: submittedAt, runtime });

    stale.revision = 'stale-post-submit-attempt';
    stale.session.evidenceByItem = {
      'two-sum': { lastAttemptAt: staleAttemptedAt },
    };
    stale.session.pendingVerificationByItem = {
      'two-sum': [
        {
          token: 'stale-post-submit-token',
          attemptedAt: staleAttemptedAt,
          expiresAt: staleAttemptedAt + 60_000,
          settled: false,
        },
      ],
    };
    vi.setSystemTime(staleAttemptedAt);
    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, JSON.stringify(stale));

    const merged = mockAssessmentSnapshot(AUDIENCE_A, runtime).session!;
    expect(merged.submittedAt).toBe(submittedAt);
    expect(merged.evidenceByItem['two-sum']).toBeUndefined();
    expect(merged.pendingVerificationByItem['two-sum']).toBeUndefined();
    expect(mockAssessmentHasPendingVerification(merged, staleAttemptedAt)).toBe(false);
  });

  it('retains an earlier valid pending attempt when a stale tab reports a later invalid one', () => {
    expect(begin()).toBe(true);
    const validAttemptedAt = T0 + 4_000;
    const submittedAt = T0 + 5_000;
    const staleAttemptedAt = submittedAt + 1_000;
    recordMockAssessmentOutcome(AUDIENCE_A, 'two-sum', 'attempted', validAttemptedAt, runtime);
    const validToken = beginMockAssessmentVerification(
      AUDIENCE_A,
      'two-sum',
      validAttemptedAt,
      validAttemptedAt,
      runtime,
    )!;
    const stale = JSON.parse(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)!);
    finishMockAssessment({ audience: AUDIENCE_A, now: submittedAt, runtime });

    stale.revision = 'stale-later-post-submit-attempt';
    stale.session.evidenceByItem = {
      'two-sum': { lastAttemptAt: staleAttemptedAt },
    };
    stale.session.pendingVerificationByItem = {
      'two-sum': [
        {
          token: 'invalid-later-token',
          attemptedAt: staleAttemptedAt,
          expiresAt: staleAttemptedAt + 60_000,
          settled: false,
        },
      ],
    };
    vi.setSystemTime(staleAttemptedAt);
    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, JSON.stringify(stale));

    const merged = mockAssessmentSnapshot(AUDIENCE_A, runtime).session!;
    expect(merged.evidenceByItem['two-sum']).toEqual({ lastAttemptAt: validAttemptedAt });
    expect(merged.pendingVerificationByItem['two-sum']).toEqual([
      expect.objectContaining({ token: validToken, attemptedAt: validAttemptedAt }),
    ]);

    resolveMockAssessmentVerification(
      AUDIENCE_A,
      'two-sum',
      validToken,
      true,
      staleAttemptedAt,
      runtime,
    );
    expect(mockAssessmentSnapshot(AUDIENCE_A, runtime).session?.evidenceByItem['two-sum']).toEqual({
      lastAttemptAt: validAttemptedAt,
      runPassedAt: validAttemptedAt,
    });
  });
});
