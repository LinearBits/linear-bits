// @vitest-environment happy-dom

import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

const srsCards = {
  'binary-search': {
    problemId: 'binary-search',
    due: Date.now() - 1000,
    intervalDays: 1,
    reps: 2,
  },
};
vi.mock('@/store/persistence/srs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/persistence/srs')>();
  return { ...actual, useSrsData: () => ({ cards: srsCards }) };
});

import { useDueCount, useReviewQueue } from './index';
import {
  isMemorizationAllowed,
  resetMemorizationGateForTests,
  setMemorizationAllowed,
  useMemorizationAllowed,
} from './memorizationGate';
import { clearReviewSession, startReviewSession, useActiveReview } from './reviewSession';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createAppRuntime();
  installAppRuntime(runtime);
  setLiveCatalog(staticCatalog, 'static');
  clearReviewSession();
  resetMemorizationGateForTests(runtime);
});

describe('useReviewQueue / useDueCount memorization gate', () => {
  it('surfaces the due queue when the mirror reports entitled', () => {
    setMemorizationAllowed(true, runtime);
    const queue = renderHook(() => useReviewQueue(), { wrapper });
    const count = renderHook(() => useDueCount(), { wrapper });
    expect(queue.result.current).toEqual(['binary-search']);
    expect(count.result.current).toBe(1);
  });

  it('reads empty when locked, without touching the underlying cards', () => {
    const queue = renderHook(() => useReviewQueue(), { wrapper });
    const count = renderHook(() => useDueCount(), { wrapper });
    expect(queue.result.current).toEqual([]);
    expect(count.result.current).toBe(0);
    // The write-side store still holds the card — only the READ gate closed.
    expect(srsCards['binary-search'].due).toBeLessThan(Date.now());
  });

  it('reacts to the mirror flipping (entitlement resolving after mount)', () => {
    const queue = renderHook(() => useReviewQueue(), { wrapper });
    expect(queue.result.current).toEqual([]);
    act(() => setMemorizationAllowed(true, runtime));
    expect(queue.result.current).toEqual(['binary-search']);
  });
});

describe('useActiveReview memorization gate', () => {
  it('reports the active run when entitled', () => {
    setMemorizationAllowed(true, runtime);
    startReviewSession(['binary-search'], 'owner-1');
    const { result } = renderHook(() => useActiveReview('owner-1'), { wrapper });
    expect(result.current).toEqual({ currentId: 'binary-search', done: 0, total: 1 });
  });

  it('reports no run when locked but preserves the persisted session for an upgrade', () => {
    startReviewSession(['binary-search'], 'owner-1');
    const { result } = renderHook(() => useActiveReview('owner-1'), { wrapper });
    expect(result.current).toBeNull();

    act(() => setMemorizationAllowed(true, runtime));
    expect(result.current).toEqual({ currentId: 'binary-search', done: 0, total: 1 });
  });
});

describe('memorization gate mirror', () => {
  it('exposes an imperative read for non-React callers', () => {
    expect(isMemorizationAllowed(runtime)).toBe(false);
    setMemorizationAllowed(true, runtime);
    expect(isMemorizationAllowed(runtime)).toBe(true);
  });

  it('notifies reactive subscribers', () => {
    const { result } = renderHook(() => useMemorizationAllowed(), { wrapper });
    expect(result.current).toBe(false);
    act(() => setMemorizationAllowed(true, runtime));
    expect(result.current).toBe(true);
  });
});
