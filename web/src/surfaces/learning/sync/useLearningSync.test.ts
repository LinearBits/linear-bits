/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const mocks = vi.hoisted(() => {
  const engine = {
    flush: vi.fn(),
    reset: vi.fn(),
    hydrate: vi.fn(async () => true),
    hydrateReplace: vi.fn(async () => true),
    flushAndWait: vi.fn(async () => true),
    hydratePriority: undefined as number | undefined,
    lane: undefined as 'marks' | undefined,
  };
  return {
    auth: vi.fn(),
    engine,
    engines: [engine] as Array<typeof engine>,
    setSyncActive: vi.fn(),
    setMarksSyncActive: vi.fn(),
    premiumAllowed: true,
    arcadeConfigured: vi.fn(async () => false),
    replayOversizedUnloadFlushes: vi.fn(async () => {}),
    clearTypeAlongRecords: vi.fn(),
    clearLearningEventQueue: vi.fn(),
    drainLearningEventQueue: vi.fn(async () => true),
    learningEventQueueSize: vi.fn(() => 0),
    learningEventQueueScope: vi.fn(() => 'guest'),
    resumeLearningEventFlush: vi.fn(),
    setLearningEventQueueScope: vi.fn(),
    transferLearningEventQueue: vi.fn(),
    // Mirrors the real signature — a null return means "nothing to import".
    importGuestLearningState: vi.fn(
      async (): Promise<{
        ok: boolean;
        status: number;
        code?: string;
        retryable?: boolean;
      } | null> => null,
    ),
    retainReviewSessionForOwner: vi.fn(),
    transferSuppressedMistakes: vi.fn(),
    toastPush: vi.fn(),
  };
});

vi.mock('@/platform/session/authContext', () => ({ useAuth: () => mocks.auth() }));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PERSONALIZATION: 'personalization',
  usePremiumFeature: () => ({ allowed: mocks.premiumAllowed, resolved: true }),
}));
vi.mock('@/platform/api/platformClient', () => ({
  isArcadeConfigured: () => mocks.arcadeConfigured(),
  replayOversizedUnloadFlushes: mocks.replayOversizedUnloadFlushes,
}));
vi.mock('@/store/persistence/sync', () => ({
  allSyncs: () => mocks.engines,
  marksSyncs: () => mocks.engines.filter((engine) => engine.lane === 'marks'),
  setSyncActive: mocks.setSyncActive,
  setMarksSyncActive: mocks.setMarksSyncActive,
}));
vi.mock('@/store/persistence/learningEventQueue', () => ({
  clearLearningEventQueue: mocks.clearLearningEventQueue,
  drainLearningEventQueue: mocks.drainLearningEventQueue,
  learningEventQueueSize: mocks.learningEventQueueSize,
  learningEventQueueScope: mocks.learningEventQueueScope,
  resumeLearningEventFlush: mocks.resumeLearningEventFlush,
  setLearningEventQueueScope: mocks.setLearningEventQueueScope,
  transferLearningEventQueue: mocks.transferLearningEventQueue,
}));
vi.mock('@/store/persistence/guestImportLearning', () => ({
  importGuestLearningState: mocks.importGuestLearningState,
  takeGuestImportTrimmedSections: () => [],
}));
vi.mock('@linearbits/shared/ui/toast', () => ({
  useToast: () => ({ push: mocks.toastPush }),
}));
vi.mock('@/store/study/reviewSession', () => ({
  retainReviewSessionForOwner: mocks.retainReviewSessionForOwner,
}));
vi.mock('@/store/typealong/typeAlongStats', () => ({
  clearTypeAlongRecords: mocks.clearTypeAlongRecords,
}));
// The hook eagerly imports every sync-engine module for its registration side
// effect; the registry itself is mocked above, so they have nothing to do here.
vi.mock('@/store/persistence/progress', () => ({
  transferSuppressedMistakes: mocks.transferSuppressedMistakes,
}));
vi.mock('@/store/persistence/srs', () => ({}));
vi.mock('@/store/persistence/reading', () => ({}));
vi.mock('@/store/persistence/assessments', () => ({}));
vi.mock('@/store/persistence/activity', () => ({}));
vi.mock('@/store/persistence/problemMemoryCards', () => ({}));
vi.mock('@/store/persistence/notes', () => ({
  SCRATCH_PAD_ITEM_ID: 'my-scratch-pad',
  subscribeItemNote: () => () => undefined,
  setItemNote: vi.fn(),
  clearItemNote: vi.fn(),
}));
vi.mock('@/store/persistence/bookmarks', () => ({}));
vi.mock('@/store/persistence/enrollments', () => ({}));
vi.mock('@/store/persistence/codeDrafts', () => ({}));
vi.mock('@/store/persistence/typeAlongPrefs', () => ({}));

import { requestAccountCleanup } from '@/hooks/accountCleanupGate';
import {
  flushAccountLocalState,
  hydrateSyncEngines,
  resetLearningSyncSessionForTests,
  useLearningSync,
} from './useLearningSync';
import {
  isGuestMigrationRetryPending,
  markGuestMigrationDone,
  resetGuestMigrationGate,
} from '@/hooks/guestMigrationGate';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { noteLocalLearningWrite } from '@/store/persistence/localLearningOwner';
import {
  resetLearningStoragePrefsForTests,
  setLearningStorageMode,
} from '@/store/user-prefs/learningStoragePrefs';

const GUEST = { userId: 'guest-1', isAnonymous: true, loading: false, configured: true };
const SIGNED_IN = { userId: 'user-1', isAnonymous: false, loading: false, configured: true };
const SIGNED_IN_TWO = { userId: 'user-2', isAnonymous: false, loading: false, configured: true };
const SIGNED_OUT = { userId: null, isAnonymous: true, loading: false, configured: true };
const vaulted = (accountId: string, key: string) => `linear-pad:account-vault:${accountId}:${key}`;

it('hydrates stores through a bounded queue', async () => {
  let active = 0;
  let peak = 0;
  const engines = Array.from({ length: 8 }, () => ({
    hydrate: async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return true;
    },
    hydrateReplace: async () => true,
    reset: () => undefined,
    flush: () => undefined,
  }));

  await expect(hydrateSyncEngines(engines, 'merge', 3)).resolves.toEqual(Array(8).fill(true));
  expect(peak).toBe(3);
});

it('continues hydrating other stores when one engine throws', async () => {
  const failed = {
    hydrate: vi.fn(async () => {
      throw new Error('Unexpected learner payload');
    }),
    hydrateReplace: vi.fn(async () => {
      throw new Error('Unexpected learner payload');
    }),
    reset: vi.fn(),
    flush: vi.fn(),
  };
  const healthy = {
    hydrate: vi.fn(async () => true),
    hydrateReplace: vi.fn(async () => true),
    reset: vi.fn(),
    flush: vi.fn(),
  };

  await expect(hydrateSyncEngines([failed, healthy], 'replace', 1)).resolves.toEqual([false, true]);
  expect(healthy.hydrateReplace).toHaveBeenCalledOnce();
});

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

describe('useLearningSync sign-out isolation', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetLearningSyncSessionForTests(runtime);
    resetGuestMigrationGate(runtime);
    localStorage.clear();
    resetLearningStoragePrefsForTests();
    vi.clearAllMocks();
    mocks.arcadeConfigured.mockResolvedValue(false);
    mocks.engine.hydratePriority = undefined;
    mocks.engines = [mocks.engine];
    mocks.premiumAllowed = true;
    mocks.engine.lane = undefined;
    mocks.engine.hydrate.mockResolvedValue(true);
    mocks.engine.hydrateReplace.mockResolvedValue(true);
    mocks.engine.flushAndWait.mockResolvedValue(true);
    mocks.learningEventQueueScope.mockReturnValue('guest');
    mocks.auth.mockReturnValue(GUEST);
  });

  /** Guest → account, where hydrate bails (offline) before completing. */
  async function signInFromGuestWithoutHydrate(rerender: () => void): Promise<void> {
    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);
    await act(async () => {
      rerender();
    });
  }

  it('resets the learner stores on sign-out even when hydrate never completed', async () => {
    // Offline after signing in from a guest session: hydrate bails before the
    // "was signed in" bookkeeping runs. The reset must still happen, or the next
    // account on this shared browser inherits — and pushes up — this one's data.
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    await signInFromGuestWithoutHydrate(rerender);
    expect(mocks.engine.reset).not.toHaveBeenCalled();

    mocks.auth.mockReturnValue(SIGNED_OUT);
    rerender();

    await waitFor(() => expect(mocks.engine.reset).toHaveBeenCalled());
    expect(mocks.clearTypeAlongRecords).toHaveBeenCalled();
  });

  it('sweeps run-studio drafts, stdin and history on sign-out', async () => {
    const draftKey = STORAGE_KEYS.RUN_DRAFT('two-sum', 0);
    const independentKey = STORAGE_KEYS.RUN_DRAFT_INDEPENDENT('two-sum', 0);
    const stdinKey = STORAGE_KEYS.RUN_STDIN('two-sum', 0);
    const historyKey = STORAGE_KEYS.RUN_HISTORY('account-a', 'two-sum', 0);
    const keepKey = STORAGE_KEYS.RUN_AUTOCOMPLETE;

    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    await signInFromGuestWithoutHydrate(rerender);
    for (const key of [draftKey, independentKey, stdinKey, historyKey, keepKey]) {
      localStorage.setItem(key, '"x"');
    }

    mocks.auth.mockReturnValue(SIGNED_OUT);
    rerender();

    await waitFor(() => expect(localStorage.getItem(draftKey)).toBeNull());
    expect(localStorage.getItem(independentKey)).toBeNull();
    expect(localStorage.getItem(stdinKey)).toBeNull();
    expect(localStorage.getItem(historyKey)).toBeNull();
    // Device preferences are not account data and must survive.
    expect(localStorage.getItem(keepKey)).toBe('"x"');
  });

  it('clears the mock-assessment session and the active-plan pointer on sign-out', async () => {
    const mockKey = 'linear-pad:mock-assessment';
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    await signInFromGuestWithoutHydrate(rerender);
    localStorage.setItem(mockKey, '{"session":{}}');
    localStorage.setItem(STORAGE_KEYS.PREP_PLAN_ACTIVE, '{"planId":"p1","running":true}');
    const scopedPlanKey = STORAGE_KEYS.PREP_PLAN_ACTIVE_FOR_ACCOUNT('user-1');
    localStorage.setItem(scopedPlanKey, '{"planId":"p1","running":true}');

    mocks.auth.mockReturnValue(SIGNED_OUT);
    rerender();

    // A guest after this sign-out must not resume the account's timed run.
    await waitFor(() => expect(localStorage.getItem(mockKey)).toBeNull());
    expect(localStorage.getItem(STORAGE_KEYS.PREP_PLAN_ACTIVE)).toBeNull();
    expect(localStorage.getItem(scopedPlanKey)).toBeNull();
  });

  it('sweeps dojo level progress on sign-out but keeps the shell settings', async () => {
    const progressKey = STORAGE_KEYS.DOJO_PROGRESS('heaps');
    const themeKey = STORAGE_KEYS.DOJO_THEME;

    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    await signInFromGuestWithoutHydrate(rerender);
    localStorage.setItem(progressKey, '{"levels":{"hp-01":{"completed":true}}}');
    localStorage.setItem(themeKey, '"dark"');

    mocks.auth.mockReturnValue(SIGNED_OUT);
    rerender();

    // The next account on this browser must not inherit — or converge-push — the
    // previous one's cleared levels.
    await waitFor(() => expect(localStorage.getItem(progressKey)).toBeNull());
    expect(localStorage.getItem(themeKey)).toBe('"dark"');
  });

  it('clears every account-only session before hydrating a different account', async () => {
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce());

    const lessonKey = STORAGE_KEYS.LESSON_RUN_HISTORY('binary-search-reading', 'go');
    localStorage.setItem(STORAGE_KEYS.MOCK_ASSESSMENT, '{"session":{}}');
    localStorage.setItem(STORAGE_KEYS.PREP_PLAN_ACTIVE, '{"planId":"p1","running":true}');
    localStorage.setItem(
      STORAGE_KEYS.INTERVIEW_STUDIO_PREP,
      '{"candidateName":"Prior learner","company":"Private Co"}',
    );
    localStorage.setItem(lessonKey, '[{"code":"private solution"}]');
    const flushesBeforeSwitch = mocks.engine.flush.mock.calls.length;

    mocks.auth.mockReturnValue(SIGNED_IN_TWO);
    rerender();

    await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.MOCK_ASSESSMENT)).toBeNull());
    expect(localStorage.getItem(STORAGE_KEYS.PREP_PLAN_ACTIVE)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.INTERVIEW_STUDIO_PREP)).not.toContain('Prior learner');
    expect(localStorage.getItem(lessonKey)).toBeNull();
    expect(mocks.engine.flush).toHaveBeenCalledTimes(flushesBeforeSwitch);
  });

  it('clears account A before switching to B even when A never hydrated', async () => {
    mocks.arcadeConfigured.mockResolvedValue(false);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await waitFor(() => expect(mocks.arcadeConfigured).toHaveBeenCalled());
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"body":"account A"}');
    localStorage.setItem(STORAGE_KEYS.INTERVIEW_STUDIO_PREP, '{"candidate":"Account A candidate"}');

    mocks.auth.mockReturnValue(SIGNED_IN_TWO);
    rerender();

    await waitFor(() => expect(mocks.engine.reset).toHaveBeenCalled());
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.INTERVIEW_STUDIO_PREP)).not.toContain(
      'Account A candidate',
    );
    expect(mocks.engine.flush).not.toHaveBeenCalled();
  });

  it('consumes a deferred sign-out marker without flushing under the new identity', async () => {
    localStorage.setItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP, '1');
    mocks.auth.mockReturnValue(SIGNED_IN_TWO);

    renderHook(() => useLearningSync(), { wrapper });
    await waitFor(() => expect(mocks.engine.reset).toHaveBeenCalled());

    expect(mocks.engine.flush).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
  });

  it('fails a pre-logout flush when an engine does not acknowledge it', async () => {
    mocks.engine.flushAndWait.mockResolvedValue(false);

    await expect(flushAccountLocalState()).resolves.toBe(false);
  });

  it('sends queued learning events before logout even when no engine is dirty', async () => {
    mocks.engines = [];
    mocks.learningEventQueueSize.mockReturnValue(2);
    mocks.drainLearningEventQueue.mockResolvedValueOnce(false);
    await expect(flushAccountLocalState()).resolves.toBe(false);
    expect(mocks.drainLearningEventQueue).toHaveBeenCalledTimes(1);

    mocks.drainLearningEventQueue.mockResolvedValueOnce(true);
    await expect(flushAccountLocalState()).resolves.toBe(true);
    mocks.learningEventQueueSize.mockReturnValue(0);
  });

  it('bounds a pre-logout flush that never settles', async () => {
    vi.useFakeTimers();
    mocks.engine.flushAndWait.mockReturnValue(new Promise<boolean>(() => undefined));

    const flushing = flushAccountLocalState();
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(flushing).resolves.toBe(false);
    vi.useRealTimers();
  });

  it('transfers the boot-scope learning events when a guest with no session signs up', async () => {
    // A guest without an anonymous session has userId === null, so the hook never
    // recorded a previous id; their events live in the queue's default scope.
    mocks.auth.mockReturnValue(SIGNED_OUT);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    await signInFromGuestWithoutHydrate(rerender);

    expect(mocks.transferLearningEventQueue).toHaveBeenCalledWith('guest', 'user-1');
    expect(mocks.transferSuppressedMistakes).toHaveBeenCalledWith('guest', 'user-1');
    expect(mocks.clearLearningEventQueue).not.toHaveBeenCalled();
  });

  it('transfers the boot-scope queue when a pending-migration load starts signed in', async () => {
    // OAuth redirect (or a sign-in on a route without the sync hooks): the tab
    // comes back already signed in and the only record of the guest session is
    // the pending flag, so it has to be resolved before the queue is scoped.
    sessionStorage.setItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE, '1');
    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);

    renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    expect(mocks.transferLearningEventQueue).toHaveBeenCalledWith('guest', 'user-1');
    expect(mocks.transferSuppressedMistakes).toHaveBeenCalledWith('guest', 'user-1');
    expect(mocks.clearLearningEventQueue).not.toHaveBeenCalled();
  });

  it('consumes the pending-migration flag on a sign-in it witnessed', async () => {
    // Left behind, the flag makes the next reload in this tab re-run the guest
    // migration path and resurrect items deleted on another device.
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    sessionStorage.setItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE, '1');

    await signInFromGuestWithoutHydrate(rerender);

    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE)).toBeNull();
  });

  it('immediately reports a non-retryable guest import rejection', async () => {
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.importGuestLearningState.mockResolvedValue({ ok: false, status: 413, retryable: false });
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();

    await waitFor(() => {
      expect(mocks.toastPush).toHaveBeenCalledWith(
        'Some practice progress hasn’t synced to your account.',
        'bad',
      );
    });
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
  });

  it('warns only once if the guest import is still failing after retry', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.importGuestLearningState.mockResolvedValue({ ok: false, status: 500, retryable: true });
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();
    await vi.waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalledOnce());
    expect(isGuestMigrationRetryPending(runtime)).toBe(true);
    expect(mocks.toastPush).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mocks.toastPush).toHaveBeenCalledWith(
      'Some practice progress hasn’t synced to your account.',
      'warn',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(mocks.toastPush).toHaveBeenCalledOnce();
    expect(mocks.engine.hydrate).toHaveBeenCalledTimes(3);
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
  });

  it('says calmly when the guest import is spent, and finishes the merge instead of retrying', async () => {
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.importGuestLearningState.mockResolvedValue({
      ok: true,
      status: 409,
      code: 'guest_import_used',
    });
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();

    await waitFor(() => {
      expect(mocks.toastPush).toHaveBeenCalledWith(
        expect.stringContaining('already brought in guest progress once'),
        'info',
      );
    });
    expect(mocks.toastPush).not.toHaveBeenCalledWith(expect.anything(), 'bad');
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
  });

  it('retries a failed guest merge instead of waiting for a route change', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.importGuestLearningState.mockResolvedValue(null);
    mocks.engine.hydrate.mockResolvedValueOnce(false).mockResolvedValue(true);
    const flush = async (times = 10) => {
      for (let i = 0; i < times; i += 1) await vi.advanceTimersByTimeAsync(0);
    };
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await flush();

    markGuestMigrationDone('user-1', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();
    await vi.waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalledTimes(1));
    await flush();
    expect(isGuestMigrationRetryPending(runtime)).toBe(true);

    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalledTimes(2));
    await flush();
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
    expect(mocks.resumeLearningEventFlush).toHaveBeenCalledOnce();
    expect(isGuestMigrationRetryPending(runtime)).toBe(false);
    expect(mocks.toastPush).not.toHaveBeenCalled();
  });

  it("carries the guest's queue, not the departed account's, into the next account", async () => {
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    mocks.auth.mockReturnValue(SIGNED_OUT);
    await act(async () => {
      rerender();
    });
    mocks.transferLearningEventQueue.mockClear();
    mocks.transferSuppressedMistakes.mockClear();

    markGuestMigrationDone('user-2', runtime);
    mocks.auth.mockReturnValue(SIGNED_IN_TWO);
    await act(async () => {
      rerender();
    });

    expect(mocks.transferLearningEventQueue).toHaveBeenCalledWith('guest', 'user-2');
    expect(mocks.transferSuppressedMistakes).toHaveBeenCalledWith('guest', 'user-2');
  });

  it('leaves guest state alone when no account was signed in', async () => {
    const draftKey = STORAGE_KEYS.RUN_DRAFT('two-sum', 0);
    localStorage.setItem(draftKey, '"x"');

    renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    expect(mocks.engine.reset).not.toHaveBeenCalled();
    expect(localStorage.getItem(draftKey)).toBe('"x"');
  });

  it('hydrates progress-class engines first and defers background stores to idle', async () => {
    const idleTasks: Array<() => void> = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => {
      idleTasks.push(task);
      return 1;
    });
    const background = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: 100,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engine.hydratePriority = 0;
    mocks.engines = [mocks.engine, background];
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);

    renderHook(() => useLearningSync(), { wrapper });

    await waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce());
    expect(background.hydrateReplace).not.toHaveBeenCalled();

    await act(async () => {
      for (const task of idleTasks.splice(0)) task();
    });

    await waitFor(() => expect(background.hydrateReplace).toHaveBeenCalledOnce());
    vi.unstubAllGlobals();
  });

  it('recovers a transient background failure without showing a stale notification', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });
    const idleTasks: Array<() => void> = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => {
      idleTasks.push(task);
      return 1;
    });
    const background = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true).mockResolvedValueOnce(false),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: 100,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engine.hydratePriority = 0;
    mocks.engines = [mocks.engine, background];
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);

    const flush = async (times = 10) => {
      for (let i = 0; i < times; i += 1) {
        await vi.advanceTimersByTimeAsync(0);
      }
    };

    renderHook(() => useLearningSync(), { wrapper });
    await flush();
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce();

    for (const task of idleTasks.splice(0)) task();
    await flush();
    expect(background.hydrateReplace).toHaveBeenCalledTimes(1);
    expect(mocks.toastPush).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5_000);
    await flush();
    expect(background.hydrateReplace).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(120_000);
    await flush();
    expect(background.hydrateReplace).toHaveBeenCalledTimes(2);
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce();
    expect(mocks.toastPush).not.toHaveBeenCalled();
  });

  it('resumes background hydration after its retry limit when connectivity returns', async () => {
    await import('@/store/persistence/memoryLanguageQuizProgress');
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });
    const idleTasks: Array<() => void> = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => {
      idleTasks.push(task);
      return 1;
    });
    const background = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => false),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: 100,
      lane: undefined,
    };
    mocks.engine.hydratePriority = 0;
    mocks.engines = [mocks.engine, background];
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);

    const flush = async () => {
      for (let i = 0; i < 10; i += 1) await vi.advanceTimersByTimeAsync(0);
    };
    const { unmount } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {
      await flush();
    });
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce();
    expect(idleTasks.length).toBeGreaterThan(0);
    for (const task of idleTasks.splice(0)) task();
    await flush();
    expect(background.hydrateReplace).toHaveBeenCalledTimes(1);

    expect(mocks.toastPush).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(mocks.toastPush).toHaveBeenCalledWith('Some saved work didn’t load. Retrying…', 'warn');
    for (const delay of [10_000, 20_000, 40_000, 60_000, 60_000]) {
      await vi.advanceTimersByTimeAsync(delay);
    }
    expect(background.hydrateReplace).toHaveBeenCalledTimes(7);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(background.hydrateReplace).toHaveBeenCalledTimes(7);

    background.hydrateReplace.mockResolvedValue(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(background.hydrateReplace).toHaveBeenCalledTimes(8);
    expect(mocks.toastPush).toHaveBeenCalledOnce();
    unmount();
  });

  it('re-arms a capped hydrate retry when the tab comes back online', async () => {
    vi.useFakeTimers();
    mocks.arcadeConfigured.mockResolvedValue(false);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const flush = async (times = 10) => {
      for (let i = 0; i < times; i += 1) await vi.advanceTimersByTimeAsync(0);
    };
    const { unmount } = renderHook(() => useLearningSync(), { wrapper });
    await flush();
    // Spend the whole backoff budget: 5s, 10s, 20s, 40s, 60s, 60s.
    for (let i = 0; i < 6; i += 1) {
      await vi.advanceTimersByTimeAsync(60_000);
      await flush();
    }
    const attempts = mocks.arcadeConfigured.mock.calls.length;
    expect(attempts).toBeGreaterThanOrEqual(7);
    await vi.advanceTimersByTimeAsync(600_000);
    await flush();
    expect(mocks.arcadeConfigured).toHaveBeenCalledTimes(attempts);

    // Before: the cap was final, so a learner who regained connectivity stayed
    // un-hydrated (and sync inactive) until a reload.
    mocks.arcadeConfigured.mockResolvedValue(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await flush();
    expect(mocks.arcadeConfigured).toHaveBeenCalledTimes(attempts + 1);
    expect(mocks.setSyncActive).toHaveBeenLastCalledWith(true);
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce();
    unmount();
    vi.useRealTimers();
  });

  it.each(['progress', 'marks'])('recovers a transient %s failure silently', async (scope) => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.premiumAllowed = scope === 'progress';
    if (scope === 'marks') mocks.engine.lane = 'marks';
    mocks.engine.hydrateReplace.mockResolvedValueOnce(false);
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);
    renderHook(() => useLearningSync(), { wrapper });
    await vi.waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(2);
    expect(mocks.toastPush).not.toHaveBeenCalled();
  });

  it.each([
    ['progress', 'Learning progress didn’t load. Retrying…'],
    ['marks', 'Bookmarks and tags didn’t sync. Retrying…'],
  ])('warns once after a repeat %s failure', async (scope, message) => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.premiumAllowed = scope === 'progress';
    if (scope === 'marks') mocks.engine.lane = 'marks';
    mocks.engine.hydrateReplace
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const flush = async (times = 10) => {
      for (let i = 0; i < times; i += 1) await vi.advanceTimersByTimeAsync(0);
    };

    renderHook(() => useLearningSync(), { wrapper });
    await flush();
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(1);
    expect(mocks.toastPush).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    await flush();
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(2);
    expect(mocks.toastPush).toHaveBeenCalledWith(message, 'warn');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    await flush();
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(3);
    if (scope === 'progress') expect(mocks.resumeLearningEventFlush).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(120_000);
    await flush();
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(3);
    expect(mocks.toastPush).toHaveBeenCalledOnce();
  });

  it('preserves new account edits and backoff when retries follow an account switch', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await vi.waitFor(() => expect(mocks.resumeLearningEventFlush).toHaveBeenCalledOnce());
    mocks.auth.mockReturnValue(SIGNED_IN_TWO);
    mocks.engine.hydrateReplace.mockResolvedValue(false);
    rerender();
    await vi.waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(2));
    expect(mocks.engine.reset).toHaveBeenCalledOnce();
    expect(mocks.toastPush).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(3);
    expect(mocks.engine.reset).toHaveBeenCalledOnce();
    expect(mocks.toastPush).toHaveBeenCalledOnce();
  });

  it('resets pending progress retries before switching to bookmarks-only sync', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    mocks.engine.hydrateReplace.mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await vi.waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    mocks.premiumAllowed = false;
    await act(async () => rerender());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(3);
    expect(mocks.toastPush).not.toHaveBeenCalled();
  });

  it('turns sync back on when a hydrated session returns to a sync route', async () => {
    // /learn → a route without sync (Scene Book, Mind maps) → /learn. Leaving
    // switched sync off; nothing turned it back on, so every later edit was
    // saved locally with no push and no unpushed marker, and the next load's
    // replace-hydrate overwrote it with the server copy.
    mocks.auth.mockReturnValue(SIGNED_IN);
    mocks.arcadeConfigured.mockResolvedValue(true);
    const { rerender } = renderHook(({ enabled }) => useLearningSync({ enabled }), {
      wrapper,
      initialProps: { enabled: true },
    });
    await waitFor(() => expect(mocks.setSyncActive).toHaveBeenLastCalledWith(true));

    await act(async () => rerender({ enabled: false }));
    expect(mocks.setSyncActive).toHaveBeenLastCalledWith(false);

    await act(async () => rerender({ enabled: true }));
    expect(mocks.setSyncActive).toHaveBeenLastCalledWith(true);
    // Re-arming is not a second hydrate: the session's stores are already current.
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(1);
  });

  it('resumes unhydrated background engines when leaving a sync route before idle fires and returning', async () => {
    const idleTasks: Map<number, () => void> = new Map();
    let nextHandle = 1;
    vi.stubGlobal('requestIdleCallback', (task: () => void) => {
      const handle = nextHandle++;
      idleTasks.set(handle, task);
      return handle;
    });
    vi.stubGlobal('cancelIdleCallback', (handle: number) => {
      idleTasks.delete(handle);
    });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const background = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: 100,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engine.hydratePriority = 0;
    mocks.engines = [mocks.engine, background];
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue(SIGNED_IN);

    const { rerender } = renderHook(({ enabled }) => useLearningSync({ enabled }), {
      wrapper,
      initialProps: { enabled: true },
    });
    await waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(1));
    expect(background.hydrateReplace).not.toHaveBeenCalled();

    // Leave the sync route before requestIdleCallback gets a chance to run.
    await act(async () => rerender({ enabled: false }));
    expect(idleTasks.size).toBe(0);
    expect(background.hydrateReplace).not.toHaveBeenCalled();

    // Returning to a sync route must re-schedule and complete the unhydrated background stores.
    await act(async () => rerender({ enabled: true }));
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledTimes(1);
    await act(async () => {
      for (const task of [...idleTasks.values()]) task();
      idleTasks.clear();
    });
    await waitFor(() => expect(background.hydrateReplace).toHaveBeenCalledTimes(1));
  });

  it('syncs only bookmark and tag engines for a signed-in Free account', async () => {
    mocks.premiumAllowed = false;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    const progress = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: undefined as number | undefined,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engines = [mocks.engine, progress];
    mocks.auth.mockReturnValue(SIGNED_IN);

    renderHook(() => useLearningSync(), { wrapper });

    await waitFor(() => expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce());
    expect(progress.hydrateReplace).not.toHaveBeenCalled();
    expect(progress.hydrate).not.toHaveBeenCalled();
    expect(mocks.importGuestLearningState).not.toHaveBeenCalled();
    expect(mocks.setSyncActive).toHaveBeenLastCalledWith(false);
    expect(mocks.setMarksSyncActive).toHaveBeenCalledWith(true);
  });

  it('merges guest bookmarks into a Free account and sets its progress aside on sign-out', async () => {
    mocks.premiumAllowed = false;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    mocks.engines = [mocks.engine];
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();
    await waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalledOnce());
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
    expect(mocks.importGuestLearningState).not.toHaveBeenCalled();
    localStorage.setItem(STORAGE_KEYS.PROGRESS, '{"stats":{"two-sum":{}}}');

    mocks.auth.mockReturnValue(SIGNED_OUT);
    rerender();
    await waitFor(() => expect(mocks.engine.reset).toHaveBeenCalled());
    expect(mocks.engine.flush).toHaveBeenCalledWith(true);
    // The account's only copy moved under it; the guest that follows sees none of it.
    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
    expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(
      '{"stats":{"two-sum":{}}}',
    );
  });

  it('recovers queued marks before a Free account pulls its saved marks', async () => {
    mocks.premiumAllowed = false;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    mocks.auth.mockReturnValue(SIGNED_IN);
    let finishReplay!: () => void;
    mocks.replayOversizedUnloadFlushes.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishReplay = resolve;
        }),
    );

    renderHook(() => useLearningSync(), { wrapper });

    await waitFor(() => expect(mocks.replayOversizedUnloadFlushes).toHaveBeenCalledWith('marks'));
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
    await act(async () => finishReplay());
    expect(mocks.engine.hydrateReplace).toHaveBeenCalledOnce();
  });

  it('pushes only bookmarks and tags when a Free account signs out, and sets the rest aside', async () => {
    mocks.premiumAllowed = false;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    const progress = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: undefined as number | undefined,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engines = [mocks.engine, progress];
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();
    await waitFor(() => expect(mocks.setMarksSyncActive).toHaveBeenCalledWith(true));
    localStorage.setItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS, '["open:two-sum"]');
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"two-sum":"mine"}');

    requestAccountCleanup({ accountId: 'user-1' }, runtime);

    expect(mocks.engine.flush).toHaveBeenCalledWith(true);
    expect(mocks.engine.reset).toHaveBeenCalled();
    // The ⌘K recents name what this account opened, Free or not.
    expect(localStorage.getItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS)).toBeNull();
    // Local-only learning state is never pushed; it is cleared from the shared
    // keys only after moving under the account.
    expect(progress.flush).not.toHaveBeenCalled();
    expect(progress.reset).toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBeNull();
    expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.LEARNER_NOTES))).toBe(
      '{"two-sum":"mine"}',
    );
  });

  it('resets Free account marks without flushing them under the replacement account when deferred is true', async () => {
    mocks.premiumAllowed = false;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    mocks.engines = [mocks.engine];
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    mocks.auth.mockReturnValue(SIGNED_IN);
    rerender();
    await waitFor(() => expect(mocks.setMarksSyncActive).toHaveBeenCalledWith(true));

    requestAccountCleanup({ accountId: 'user-1', deferred: true }, runtime);

    expect(mocks.engine.flush).not.toHaveBeenCalled();
    expect(mocks.engine.reset).toHaveBeenCalled();
  });

  it('drops the signed-out account’s own event queue when the sync module ran the cleanup', async () => {
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    await signInFromGuestWithoutHydrate(rerender);
    localStorage.setItem(STORAGE_KEYS.LEARNING_EVENTS('user-1'), '{"events":[]}');
    localStorage.setItem(STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE('user-1'), '{"events":[]}');
    localStorage.setItem(STORAGE_KEYS.LEARNING_EVENTS('user-2'), '{"events":[]}');

    requestAccountCleanup({ accountId: 'user-1' }, runtime);

    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-1'))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE('user-1'))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-2'))).not.toBeNull();
  });

  it('still wipes the whole account when Pro lapses and then signs out', async () => {
    mocks.premiumAllowed = true;
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    mocks.premiumAllowed = false;
    rerender();
    await act(async () => {});

    requestAccountCleanup(undefined, runtime);

    expect(mocks.clearTypeAlongRecords).toHaveBeenCalled();
    expect(mocks.engine.reset).toHaveBeenCalled();
  });

  it('keeps a Pro account that chose this device on the marks lane only', async () => {
    mocks.premiumAllowed = true;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.engine.lane = 'marks';
    const progress = {
      flush: vi.fn(),
      reset: vi.fn(),
      hydrate: vi.fn(async () => true),
      hydrateReplace: vi.fn(async () => true),
      flushAndWait: vi.fn(async () => true),
      hydratePriority: undefined as number | undefined,
      lane: undefined as 'marks' | undefined,
    };
    mocks.engines = [mocks.engine, progress];
    setLearningStorageMode('user-1', 'device');
    mocks.auth.mockReturnValue(SIGNED_IN);

    renderHook(() => useLearningSync(), { wrapper });

    await waitFor(() => expect(mocks.setMarksSyncActive).toHaveBeenCalledWith(true));
    expect(progress.hydrateReplace).not.toHaveBeenCalled();
    expect(progress.hydrate).not.toHaveBeenCalled();
    expect(mocks.setSyncActive).not.toHaveBeenCalledWith(true);
    // Its learning is tagged as the account's own device copy.
    expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBe('user-1');

    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"two-sum":"mine"}');
    requestAccountCleanup({ accountId: 'user-1' }, runtime);

    // Its only copy is set aside under the account, never wiped.
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBeNull();
    expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.LEARNER_NOTES))).toBe(
      '{"two-sum":"mine"}',
    );
  });

  it('turns account sync back on when a Pro account switches from this device to the account', async () => {
    mocks.premiumAllowed = true;
    mocks.arcadeConfigured.mockResolvedValue(true);
    setLearningStorageMode('user-1', 'device');
    mocks.auth.mockReturnValue(SIGNED_IN);
    const { rerender } = renderHook(() => useLearningSync(), { wrapper });
    await waitFor(() => expect(mocks.setMarksSyncActive).toHaveBeenCalledWith(true));
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
    expect(mocks.engine.hydrate).not.toHaveBeenCalled();

    act(() => setLearningStorageMode('user-1', 'account'));
    rerender();

    await waitFor(() => expect(mocks.setSyncActive).toHaveBeenCalledWith(true));
    // What it kept on this device merges up rather than being replaced.
    await waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalled());
  });

  it("sets a synced Pro account's device-only work aside on sign-out instead of wiping it", async () => {
    mocks.premiumAllowed = true;
    mocks.auth.mockReturnValue(SIGNED_IN);
    renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});
    const historyKey = STORAGE_KEYS.RUN_HISTORY('user-1', 'two-sum', 0);
    localStorage.setItem(historyKey, '[{"ok":true}]');

    requestAccountCleanup({ accountId: 'user-1' }, runtime);

    expect(mocks.engine.reset).toHaveBeenCalled();
    expect(localStorage.getItem(historyKey)).toBeNull();
    expect(localStorage.getItem(vaulted('user-1', historyKey))).toBe('[{"ok":true}]');
  });

  it('keeps sync and marks sync inactive while an operator is impersonating an account', async () => {
    mocks.premiumAllowed = true;
    mocks.arcadeConfigured.mockResolvedValue(true);
    mocks.auth.mockReturnValue({ ...SIGNED_IN, impersonating: true });
    renderHook(() => useLearningSync(), { wrapper });
    await act(async () => {});

    expect(mocks.setSyncActive).toHaveBeenLastCalledWith(false);
    expect(mocks.setMarksSyncActive).toHaveBeenLastCalledWith(false);
    expect(mocks.engine.hydrate).not.toHaveBeenCalled();
    expect(mocks.engine.hydrateReplace).not.toHaveBeenCalled();
    expect(mocks.importGuestLearningState).not.toHaveBeenCalled();
  });

  describe('local learning data a Free session wrote', () => {
    const PROGRESS = '{"stats":{"two-sum":{}}}';

    /** Free `user-1` writes progress locally, then signs out; it moves under user-1. */
    async function freeAccountWritesThenSignsOut() {
      mocks.premiumAllowed = false;
      mocks.arcadeConfigured.mockResolvedValue(true);
      mocks.auth.mockReturnValue(SIGNED_IN);
      const view = renderHook(() => useLearningSync(), { wrapper });
      await act(async () => {});
      noteLocalLearningWrite();
      localStorage.setItem(STORAGE_KEYS.PROGRESS, PROGRESS);
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBe('user-1');

      mocks.auth.mockReturnValue(SIGNED_OUT);
      await act(async () => view.rerender());
      // The guest after this sign-out sees none of it, but it is not lost.
      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(PROGRESS);
      vi.clearAllMocks();
      return view;
    }

    it('is never imported into the next account that signs in with Pro', async () => {
      const { rerender } = await freeAccountWritesThenSignsOut();
      let progressAtImport: string | null = 'not imported';
      mocks.importGuestLearningState.mockImplementation(async () => {
        progressAtImport = localStorage.getItem(STORAGE_KEYS.PROGRESS);
        return null;
      });

      mocks.premiumAllowed = true;
      markGuestMigrationDone('user-2', runtime);
      mocks.auth.mockReturnValue(SIGNED_IN_TWO);
      rerender();

      await waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalled());
      expect(progressAtImport).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(PROGRESS);
    });

    it('merges up when the same account signs back in with Pro', async () => {
      const { rerender } = await freeAccountWritesThenSignsOut();
      let progressAtImport: string | null = null;
      mocks.importGuestLearningState.mockImplementation(async () => {
        progressAtImport = localStorage.getItem(STORAGE_KEYS.PROGRESS);
        return null;
      });

      mocks.premiumAllowed = true;
      markGuestMigrationDone('user-1', runtime);
      mocks.auth.mockReturnValue(SIGNED_IN);
      rerender();

      await waitFor(() => expect(mocks.importGuestLearningState).toHaveBeenCalled());
      await waitFor(() => expect(mocks.engine.hydrate).toHaveBeenCalled());
      expect(progressAtImport).toBe(PROGRESS);
      expect(mocks.engine.reset).not.toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBeNull();
    });

    it('comes back when the same account signs back in Free', async () => {
      const { rerender } = await freeAccountWritesThenSignsOut();

      mocks.auth.mockReturnValue(SIGNED_IN);
      await act(async () => rerender());

      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBe(PROGRESS);
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBe('user-1');
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBeNull();
    });

    it('stays set aside, not replaced, when another Free account signs in', async () => {
      const { rerender } = await freeAccountWritesThenSignsOut();

      mocks.auth.mockReturnValue(SIGNED_IN_TWO);
      await act(async () => rerender());

      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(PROGRESS);
    });

    it('is set aside, not wiped, when its sign-out cleanup was deferred', async () => {
      localStorage.setItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER, 'user-1');
      localStorage.setItem(STORAGE_KEYS.PROGRESS, PROGRESS);
      localStorage.setItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP, '1');
      mocks.auth.mockReturnValue(SIGNED_OUT);

      renderHook(() => useLearningSync(), { wrapper });
      await act(async () => {});

      expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
      expect(mocks.engine.reset).toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(PROGRESS);
    });

    it('is hidden from a guest who opens the app after an older Free sign-out kept it', async () => {
      // Left in the shared keys by a sign-out before set-aside existed.
      localStorage.setItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER, 'user-1');
      localStorage.setItem(STORAGE_KEYS.PROGRESS, PROGRESS);
      mocks.auth.mockReturnValue(GUEST);

      renderHook(() => useLearningSync(), { wrapper });
      await act(async () => {});

      expect(mocks.engine.reset).toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
      expect(localStorage.getItem(vaulted('user-1', STORAGE_KEYS.PROGRESS))).toBe(PROGRESS);
    });

    it('is not tagged by a guest, so a guest’s own work still imports', async () => {
      mocks.arcadeConfigured.mockResolvedValue(true);
      const { rerender } = renderHook(() => useLearningSync(), { wrapper });
      await act(async () => {});
      noteLocalLearningWrite();
      expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBeNull();

      markGuestMigrationDone('user-2', runtime);
      mocks.auth.mockReturnValue(SIGNED_IN_TWO);
      rerender();

      await waitFor(() => expect(mocks.importGuestLearningState).toHaveBeenCalled());
    });
  });
});
