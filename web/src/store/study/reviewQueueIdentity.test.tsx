// @vitest-environment happy-dom

import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { scheduleReview } from '@/store/persistence/srs';
import { resetMemorizationGateForTests, setMemorizationAllowed } from './memorizationGate';
import { useReviewQueue } from './index';

describe('useReviewQueue', () => {
  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
  );

  beforeEach(() => {
    runtime = createAppRuntime();
    installAppRuntime(runtime);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-09T09:00:00.000Z'));
    setLiveCatalog(staticCatalog, 'static');
    setMemorizationAllowed(true, runtime);
  });

  afterEach(() => {
    resetMemorizationGateForTests(runtime);
    vi.useRealTimers();
  });

  it('hands back the same queue when a minute passes and no card came due', () => {
    scheduleReview('two-sum-sorted', true);
    // Long past due, so the next tick cannot change which cards are in the queue.
    vi.setSystemTime(new Date('2026-09-09T09:00:00.000Z'));

    let renders = 0;
    const { result } = renderHook(
      () => {
        renders += 1;
        return useReviewQueue();
      },
      { wrapper },
    );
    const first = result.current;
    expect(first).toEqual(['two-sum-sorted']);

    const before = renders;
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    // The minute tick did re-run the hook; only the array identity is held.
    expect(renders).toBeGreaterThan(before);
    expect(result.current).toBe(first);
  });
});
