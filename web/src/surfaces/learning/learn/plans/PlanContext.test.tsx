/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useContext, type ReactNode } from 'react';
import { PlanProvider, usePlan, usePlanActions, usePlanRunState } from './PlanContext';
import { PlanContext } from './planState/planContextStore';
import { readPlanScope } from '@/store/study/planRunSignal';
import type { PrepPlan } from './data/prepPlansApi';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict, CatalogFreeSet } from '@/content/catalogLock';

const mockAuth = vi.hoisted(() => ({
  configured: true,
  loading: false,
  isAnonymous: false,
  userId: 'user-1' as string | null,
  identityEpoch: 0,
}));

const projectionState = vi.hoisted(() => {
  const items = [
    {
      id: 'two-sum',
      kind: 'problem',
      difficulty: 'Easy',
      estimatedMinutes: 10,
      courseId: 'course',
      topicId: 'topic',
    },
    {
      id: 'lru-cache',
      kind: 'problem',
      difficulty: 'Hard',
      estimatedMinutes: 20,
      courseId: 'course',
      topicId: 'topic',
    },
    {
      id: 'paid-only',
      kind: 'problem',
      difficulty: 'Medium',
      estimatedMinutes: 15,
      courseId: 'course',
      topicId: 'topic',
    },
  ];
  const catalog = {
    items,
    topics: [{ id: 'topic', title: 'Topic', courseId: 'course', items }],
    getItem: (id: string) => items.find((item) => item.id === id),
  } as unknown as Catalog;
  const open: CatalogAccessVerdict = { locked: false, read: true, practice: true };
  const signInLocked: CatalogAccessVerdict = {
    locked: true,
    read: false,
    practice: false,
    reason: 'sign-in',
  };
  const currentVerdict: (itemId: string) => CatalogAccessVerdict = () => open;
  return {
    catalog,
    open,
    signInLocked,
    freeSet: {
      enabled: true,
      itemIds: ['two-sum', 'lru-cache'],
      guestTasteCount: 1,
      keepStarterProblems: false,
    } as CatalogFreeSet,
    currentVerdict,
  };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => mockAuth,
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: projectionState.catalog }),
  getLiveCatalog: () => projectionState.catalog,
}));

vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => projectionState.freeSet,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => projectionState.currentVerdict,
}));

const toastPush = vi.hoisted(() => vi.fn());

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: toastPush }),
}));

const mockCan = vi.fn(() => true);

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    can: mockCan,
    minPlan: () => 'starter',
    catalog: [],
    planId: 'starter',
    effectivePlanId: 'starter',
    subscriptionStatus: 'active',
    isAdmin: false,
    billingEnabled: false,
    entitlements: {},
    ensureCatalog: vi.fn(),
  }),
}));

const billing = vi.hoisted(() => ({
  value: null as { me: object | null; meError: boolean; refresh: () => Promise<boolean> } | null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => billing.value,
}));

vi.mock('./data/prepPlansApi', () => ({
  listPrepPlans: vi.fn(async () => ({ ok: true, status: 200, data: [] })),
  createPrepPlan: vi.fn(),
  getPrepPlan: vi.fn(),
  updatePrepPlan: vi.fn(),
  deletePrepPlan: vi.fn(),
}));

import { getPrepPlan, updatePrepPlan } from './data/prepPlansApi';
import {
  clearGuestPrepPlans,
  createGuestPrepPlan,
  getGuestPrepPlanAsApi,
  updateGuestPrepPlan,
} from '@/store/guestPersistence';
import { GUEST_DATA_MIGRATED_EVENT } from '@/store/guestPersistence/events';
import { createAccountPlanActivePointer, planActivePointer } from '@/store/study/planActivePointer';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readPlanSaveRetry } from './planState/planSaveRetryStorage';

const mockGet = vi.mocked(getPrepPlan);
const mockUpdate = vi.mocked(updatePrepPlan);

const samplePlan: PrepPlan = {
  id: 'plan-1',
  ownerProfileId: 'user-1',
  title: 'Comcast prep',
  notes: '',
  origin: 'template',
  sourceTemplateId: 'graphs-deep-dive',
  items: [
    { itemId: 'two-sum', position: 0, completed: false },
    { itemId: 'lru-cache', position: 1, completed: true },
  ],
  createdAt: '2026-07-06T00:00:00Z',
  updatedAt: '2026-07-06T00:00:00Z',
};

function wrapper({ children }: { children: ReactNode }) {
  return <PlanProvider>{children}</PlanProvider>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('PlanContext', () => {
  beforeEach(() => {
    mockAuth.identityEpoch += 1;
    mockAuth.configured = true;
    mockAuth.loading = false;
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'user-1';
    mockCan.mockReturnValue(true);
    billing.value = null;
    projectionState.freeSet = {
      enabled: true,
      itemIds: ['two-sum', 'lru-cache'],
      guestTasteCount: 1,
      keepStarterProblems: false,
    };
    projectionState.currentVerdict = () => projectionState.open;
    mockGet.mockReset();
    mockUpdate.mockReset();
    mockGet.mockResolvedValue({ ok: true, status: 200, data: samplePlan });
    mockUpdate.mockImplementation(async (_id, patch) => ({
      ok: true,
      status: 200,
      data: {
        ...samplePlan,
        title: patch.title ?? samplePlan.title,
        items: (patch.itemIds ?? samplePlan.items.map((i) => i.itemId)).map((itemId, position) => ({
          itemId,
          position,
          completed: patch.completedAdd?.includes(itemId)
            ? true
            : patch.completedRemove?.includes(itemId)
              ? false
              : samplePlan.items.some((i) => i.itemId === itemId && i.completed),
        })),
      },
    }));
    toastPush.mockClear();
    localStorage.clear();
    clearGuestPrepPlans();
    planActivePointer.clear();
  });

  it('keeps a guest local pointer while cloud restore waits for migration', async () => {
    const local = createGuestPrepPlan('Guest sprint', ['two-sum', 'lru-cache']);
    planActivePointer.write({ planId: local.id, running: false, index: 0 });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});

    expect(mockGet).not.toHaveBeenCalled();
    expect(planActivePointer.read()?.planId).toBe(local.id);
    expect(result.current.activePlan?.id).toBe(local.id);

    mockGet.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...samplePlan, id: 'server-1' },
    });
    planActivePointer.write({ planId: 'server-1', running: false, index: 0 });
    await act(async () => {
      window.dispatchEvent(new CustomEvent(GUEST_DATA_MIGRATED_EVENT));
    });
    await act(async () => {});

    expect(mockGet).toHaveBeenCalledWith('server-1');
    expect(result.current.activePlan?.id).toBe('server-1');
  });

  it('PlanProvider and usePlan share the stable store context', () => {
    // Guards the HMR footgun: createContext must live outside PlanContext.tsx so a
    // Fast Refresh of the provider module cannot mint a second context identity
    // while an older PlanProvider fiber is still mounted.
    const { result } = renderHook(
      () => ({
        fromHook: usePlan(),
        fromStore: useContext(PlanContext),
      }),
      { wrapper },
    );
    expect(result.current.fromStore).not.toBeNull();
    expect(result.current.fromStore).toBe(result.current.fromHook);
    expect(result.current.fromHook.repo.kind).toBe('cloud');
  });

  it('loads a plan and exposes ordered item ids', async () => {
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    let loaded: PrepPlan | null = null;
    await act(async () => {
      loaded = await result.current.loadPlan('plan-1');
    });
    expect(loaded).toBe(samplePlan);
    expect(result.current.activePlan).toBe(samplePlan);
    expect(result.current.isBuilding).toBe(true);
    expect(result.current.itemIds).toEqual(['two-sum', 'lru-cache']);
    expect(result.current.completed.has('lru-cache')).toBe(true);

    projectionState.currentVerdict = () => projectionState.signInLocked;
    await act(async () => rerender());
    expect(result.current.activePlan).toBe(samplePlan);
    expect(result.current.itemIds).toEqual(['two-sum', 'lru-cache']);
  });

  it('keeps Free Practice steps in a guest plan saved on this device', async () => {
    mockAuth.userId = 'guest-1';
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(false);
    projectionState.currentVerdict = (itemId) =>
      itemId === 'two-sum' ? projectionState.open : projectionState.signInLocked;
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      const local = await result.current.repo.create('Free Practice', ['two-sum', 'lru-cache'], {
        origin: 'template',
        sourceTemplateId: 'free-practice',
      });
      await result.current.repo.update(local.id, { completedItems: ['lru-cache'] });
      let loaded: PrepPlan | null = null;
      await act(async () => {
        loaded = await result.current.loadPlan(local.id);
      });

      // Guest practice keeps the whole item list, saved on this device.
      expect((loaded as PrepPlan | null)?.items.map((item) => item.itemId)).toEqual([
        'two-sum',
        'lru-cache',
      ]);
      expect(result.current.activePlan?.items.map((item) => item.itemId)).toEqual([
        'two-sum',
        'lru-cache',
      ]);
      expect(await result.current.repo.get(local.id)).toMatchObject({
        origin: 'template',
        sourceTemplateId: 'free-practice',
        items: expect.arrayContaining([
          expect.objectContaining({ itemId: 'lru-cache', completed: true }),
        ]),
      });

      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      expect(result.current.activePlan?.items.map((item) => item.itemId)).toEqual([
        'two-sum',
        'lru-cache',
      ]);
      expect((await result.current.repo.get(local.id))?.items).toEqual([
        expect.objectContaining({ itemId: 'two-sum', completed: true }),
        expect.objectContaining({ itemId: 'lru-cache', completed: true }),
      ]);
      // Survives a reload: the guest repository is localStorage, not memory.
      expect(getGuestPrepPlanAsApi(local.id)?.items).toEqual([
        expect.objectContaining({ itemId: 'two-sum', completed: true }),
        expect.objectContaining({ itemId: 'lru-cache', completed: true }),
      ]);
      expect(planActivePointer.read()?.planId).toBe(local.id);
      expect(
        result.current.activePlan?.items.find((item) => item.itemId === 'two-sum')?.completed,
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a Free account's run on this device across remounts and sessions", async () => {
    mockAuth.userId = 'free-1';
    mockAuth.isAnonymous = false;
    mockCan.mockReturnValue(false);

    const first = renderHook(() => usePlan(), { wrapper });
    const repo = first.result.current.repo;
    const local = await repo.create('Free Practice', ['two-sum', 'lru-cache'], {
      origin: 'template',
      sourceTemplateId: 'free-practice',
    });
    await act(async () => {
      await first.result.current.loadPlan(local.id);
      first.result.current.resumeRun(local);
    });
    expect(first.result.current.isRunning).toBe(true);
    first.unmount();

    const second = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});
    expect(second.result.current.repo).toBe(repo);
    expect(second.result.current.activePlan?.id).toBe(local.id);
    expect(second.result.current.isRunning).toBe(true);
    expect(await second.result.current.repo.summaries()).toHaveLength(1);
    second.unmount();

    // A new auth session (reload, sign back in) finds the plan still here.
    mockAuth.identityEpoch += 1;
    const nextSession = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});
    expect(await nextSession.result.current.repo.summaries()).toHaveLength(1);
    expect(nextSession.result.current.activePlan?.id).toBe(local.id);
    nextSession.unmount();

    // Claimed by the account: the next guest on this browser never browses it.
    mockAuth.userId = null;
    mockAuth.isAnonymous = true;
    const guest = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});
    expect(await guest.result.current.repo.summaries()).toEqual([]);
  });

  it('hides an active account plan while identity is being verified', async () => {
    const { result, rerender } = renderHook(() => ({ plan: usePlan(), run: usePlanRunState() }), {
      wrapper,
    });
    await act(async () => {
      await result.current.plan.loadPlan('plan-1');
      result.current.plan.resumeRun(samplePlan);
    });
    expect(result.current.plan.activePlan?.id).toBe('plan-1');
    expect(result.current.run.isRunning).toBe(true);

    mockAuth.loading = true;
    act(() => rerender());
    expect(result.current.plan.activePlan).toBeNull();
    expect(result.current.plan.itemIds).toEqual([]);
    expect(result.current.run.isBuilding).toBe(false);
    expect(result.current.run.isRunning).toBe(false);
    // Pager, sidebar and dialogs read the scope store; ←/→ must not step a
    // run the provider is hiding.
    expect(readPlanScope().planId).toBeNull();
    expect(readPlanScope().running).toBe(false);

    mockAuth.loading = false;
    act(() => rerender());
    expect(result.current.plan.activePlan?.id).toBe('plan-1');
    expect(result.current.run.isRunning).toBe(true);
    expect(readPlanScope()).toMatchObject({ planId: 'plan-1', running: true });
  });

  it('restores each account’s own plan and run position after switching accounts', async () => {
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => result.current.startRun(1));

    mockAuth.userId = 'user-2';
    mockAuth.identityEpoch += 1;
    await act(async () => rerender());
    expect(result.current.activePlan).toBeNull();

    const secondPlan = { ...samplePlan, id: 'plan-2', ownerProfileId: 'user-2' };
    mockGet.mockImplementation(async (planId) => ({
      ok: true,
      status: 200,
      data: planId === secondPlan.id ? secondPlan : samplePlan,
    }));
    await act(async () => {
      await result.current.loadPlan('plan-2');
    });
    act(() => result.current.startRun(0));

    mockAuth.userId = 'user-1';
    mockAuth.identityEpoch += 1;
    await act(async () => rerender());
    await act(async () => {});
    expect(result.current.activePlan?.id).toBe('plan-1');
    expect(result.current.runnerIndex).toBe(1);
    expect(result.current.isRunning).toBe(true);

    mockAuth.userId = 'user-2';
    mockAuth.identityEpoch += 1;
    await act(async () => rerender());
    await act(async () => {});
    expect(result.current.activePlan?.id).toBe('plan-2');
    expect(result.current.runnerIndex).toBe(0);
  });

  it('does not apply a plan load that finishes under another account session', async () => {
    const pending = deferred<Awaited<ReturnType<typeof getPrepPlan>>>();
    mockGet.mockReturnValue(pending.promise);
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    let loaded!: PrepPlan | null;
    let loading!: Promise<void>;
    act(() => {
      loading = result.current.loadPlan('plan-1').then((plan) => {
        loaded = plan;
      });
    });

    mockAuth.userId = 'user-2';
    mockAuth.identityEpoch += 1;
    act(() => rerender());
    await act(async () => {
      pending.resolve({ ok: true, status: 200, data: samplePlan });
      await loading;
    });

    expect(loaded).toBeNull();
    expect(result.current.activePlan).toBeNull();
  });

  it('reprojects the raw Free Practice plan when the free-set policy changes', async () => {
    mockAuth.userId = 'guest-1';
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(false);
    projectionState.freeSet = {
      ...projectionState.freeSet,
      itemIds: ['two-sum'],
    };
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    const local = await result.current.repo.create('Free Practice', ['two-sum', 'lru-cache'], {
      origin: 'template',
      sourceTemplateId: 'free-practice',
    });
    await act(async () => {
      await result.current.loadPlan(local.id);
    });
    expect(result.current.itemIds).toEqual(['two-sum']);

    projectionState.freeSet = {
      ...projectionState.freeSet,
      itemIds: ['two-sum', 'lru-cache'],
    };
    await act(async () => rerender());
    expect(result.current.itemIds).toEqual(['two-sum', 'lru-cache']);

    // Viewer-level locks no longer narrow the list: only the free-account
    // ceiling does, so a sign-in lock leaves the step in place.
    projectionState.currentVerdict = (itemId) =>
      itemId === 'two-sum' ? projectionState.open : projectionState.signInLocked;
    await act(async () => rerender());
    expect(result.current.itemIds).toEqual(['two-sum', 'lru-cache']);

    projectionState.freeSet = {
      ...projectionState.freeSet,
      itemIds: ['two-sum'],
    };
    await act(async () => rerender());
    expect(result.current.itemIds).toEqual(['two-sum']);
    expect((await result.current.repo.get(local.id))?.items).toHaveLength(2);
    expect(getGuestPrepPlanAsApi(local.id)?.items).toHaveLength(2);
  });

  it('restores a guest plan kept on this device after a reload', async () => {
    mockAuth.userId = 'guest-1';
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(false);
    projectionState.currentVerdict = (itemId) =>
      itemId === 'two-sum' ? projectionState.open : projectionState.signInLocked;
    const local = createGuestPrepPlan('Free Practice', ['two-sum', 'lru-cache'], {
      origin: 'template',
      sourceTemplateId: 'free-practice',
    });
    planActivePointer.write({ planId: local.id, running: true, index: 1 });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});

    expect(result.current.repo.kind).toBe('guest');
    expect(result.current.activePlan?.id).toBe(local.id);
    expect(result.current.itemIds).toEqual(['two-sum', 'lru-cache']);
    expect(result.current.isRunning).toBe(true);
    expect(result.current.runnerIndex).toBe(1);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('carries a guest run into a signed-in Free session and keeps it on the device', async () => {
    // Free saves plans in this browser: the guest's plan becomes the account's
    // (claimed, so the next guest never sees it) and its open run carries over.
    mockCan.mockReturnValue(false);
    vi.useFakeTimers();
    try {
      const local = createGuestPrepPlan('Guest sprint', ['two-sum', 'lru-cache']);
      updateGuestPrepPlan(local.id, { completedItems: ['two-sum'] });
      planActivePointer.write({ planId: local.id, running: true, index: 1 });

      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {});

      expect(result.current.repo.kind).toBe('guest');
      expect(result.current.activePlan?.id).toBe(local.id);
      expect(result.current.isRunning).toBe(true);
      expect(result.current.runnerIndex).toBe(1);
      expect(result.current.completed.has('two-sum')).toBe(true);

      act(() => {
        result.current.toggleComplete('lru-cache');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      expect(result.current.completed.has('lru-cache')).toBe(true);
      expect(
        getGuestPrepPlanAsApi(local.id)
          ?.items.filter((item) => item.completed)
          .map((item) => item.itemId)
          .sort(),
      ).toEqual(['lru-cache', 'two-sum']);
      expect(planActivePointer.read()).toBeNull();
      expect(createAccountPlanActivePointer('user-1').read()?.planId).toBe(local.id);
      expect(mockUpdate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the queued completion of a plan deleted mid-debounce', async () => {
    mockAuth.userId = null;
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(false);
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      const local = await result.current.repo.create('Local sprint', ['two-sum'], {
        origin: 'template',
        sourceTemplateId: 'local-sprint',
      });
      await act(async () => {
        await result.current.loadPlan(local.id);
      });
      act(() => {
        result.current.toggleComplete('two-sum');
      });

      await act(async () => {
        await result.current.repo.delete(local.id);
        result.current.closePlan({ deleted: true });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
        window.dispatchEvent(new Event('online'));
      });

      expect(toastPush).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('toasts once and resolves null when the plan no longer exists', async () => {
    mockGet.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    const { result } = renderHook(() => usePlan(), { wrapper });

    let loaded: PrepPlan | null = samplePlan;
    await act(async () => {
      loaded = await result.current.loadPlan('gone');
    });

    expect(loaded).toBeNull();
    expect(result.current.isBuilding).toBe(false);
    expect(toastPush).toHaveBeenCalledTimes(1);
    expect(toastPush).toHaveBeenCalledWith(
      expect.stringContaining("Couldn't open that plan"),
      'bad',
    );
  });

  it('keeps a plan closed when an earlier open request finishes', async () => {
    const response = deferred<Awaited<ReturnType<typeof getPrepPlan>>>();
    mockGet.mockReturnValueOnce(response.promise);
    const { result } = renderHook(() => usePlan(), { wrapper });
    let opening!: Promise<PrepPlan | null>;
    act(() => {
      opening = result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.closePlan();
    });
    await act(async () => {
      response.resolve({ ok: true, status: 200, data: samplePlan });
      expect(await opening).toBeNull();
    });
    expect(result.current.activePlan).toBeNull();
    expect(createAccountPlanActivePointer('user-1').read()).toBeNull();
  });

  it('keeps the most recently selected plan when opens finish out of order', async () => {
    const response = deferred<Awaited<ReturnType<typeof getPrepPlan>>>();
    mockGet.mockReturnValueOnce(response.promise);
    const { result } = renderHook(() => usePlan(), { wrapper });
    let opening!: Promise<PrepPlan | null>;
    act(() => {
      opening = result.current.loadPlan('plan-1');
    });
    const latest = { ...samplePlan, id: 'plan-2' };
    mockGet.mockResolvedValueOnce({ ok: true, status: 200, data: latest });
    await act(async () => {
      await result.current.loadPlan('plan-2');
    });
    await act(async () => {
      response.resolve({ ok: true, status: 200, data: samplePlan });
      expect(await opening).toBeNull();
    });
    expect(result.current.activePlan?.id).toBe('plan-2');
    expect(createAccountPlanActivePointer('user-1').read()?.planId).toBe('plan-2');
  });

  it('does not reopen a closed plan when its pending save finishes', async () => {
    const response = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
    mockUpdate.mockReturnValueOnce(response.promise);
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.toggleComplete('two-sum');
    });
    act(() => {
      result.current.closePlan();
    });
    expect(mockUpdate).toHaveBeenCalledOnce();
    await act(async () => {
      response.resolve({ ok: true, status: 200, data: samplePlan });
    });
    expect(result.current.activePlan).toBeNull();
    expect(result.current.itemIds).toEqual([]);
    expect(createAccountPlanActivePointer('user-1').read()).toBeNull();
  });

  it('retries a failed completion save after the plan has closed', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.toggleComplete('two-sum');
      result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(result.current.activePlan).toBeNull();

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    expect(result.current.activePlan).toBeNull();
  });

  it('replays a failed completion after the provider remounts', async () => {
    mockUpdate
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' })
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed again' });
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    act(() => {
      first.result.current.toggleComplete('two-sum');
    });
    expect(readPlanSaveRetry('user-1', 'plan-1')?.delta).toEqual({
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    act(() => {
      first.result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => first.unmount());
    expect(mockUpdate).toHaveBeenCalledTimes(2);

    renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    expect(readPlanSaveRetry('user-1', 'plan-1')).toBeNull();
  });

  it('replays a stored completion only after its account returns', async () => {
    mockUpdate
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' })
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed again' });
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    act(() => {
      first.result.current.toggleComplete('two-sum');
      first.result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => first.unmount());
    expect(readPlanSaveRetry('user-1', 'plan-1')).not.toBeNull();

    mockAuth.userId = 'user-2';
    const second = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    await act(async () => second.unmount());

    mockAuth.userId = 'user-1';
    renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
  });

  it('drops a pending completion when its plan was deleted', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, status: 404, error: 'not found' });
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    act(() => {
      first.result.current.toggleComplete('two-sum');
      first.result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(readPlanSaveRetry('user-1', 'plan-1')).toBeNull();
    await act(async () => first.unmount());
    renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('keeps replayed completion when a concurrent plan fetch returns older progress', async () => {
    mockUpdate
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' })
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed again' });
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    act(() => {
      first.result.current.toggleComplete('two-sum');
      first.result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => first.unmount());

    const replay = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
    const oldFetch = deferred<Awaited<ReturnType<typeof getPrepPlan>>>();
    mockUpdate.mockReturnValueOnce(replay.promise);
    mockGet.mockReturnValueOnce(oldFetch.promise);
    const second = renderHook(() => usePlan(), { wrapper });
    let loading!: Promise<PrepPlan | null>;
    act(() => {
      loading = second.result.current.loadPlan('plan-1');
    });
    await act(async () => {
      replay.resolve({
        ok: true,
        status: 200,
        data: {
          ...samplePlan,
          items: samplePlan.items.map((item) =>
            item.itemId === 'two-sum' ? { ...item, completed: true } : item,
          ),
        },
      });
    });
    await act(async () => {
      oldFetch.resolve({ ok: true, status: 200, data: samplePlan });
      await loading;
    });
    expect(second.result.current.completed.has('two-sum')).toBe(true);
    await act(async () => {
      await second.result.current.loadPlan('plan-1');
    });
    expect(second.result.current.completed.has('two-sum')).toBe(false);
  });

  it('does not retry a closed plan after the account changes', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' });
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.toggleComplete('two-sum');
      result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);

    mockAuth.userId = 'user-2';
    await act(async () => rerender());
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('retries a closed plan without replacing the next plan’s completion', async () => {
    const secondPlan = { ...samplePlan, id: 'plan-2' };
    mockUpdate
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: samplePlan })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          ...secondPlan,
          items: secondPlan.items.map((item) =>
            item.itemId === 'two-sum' ? { ...item, completed: true } : item,
          ),
        },
      });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.toggleComplete('two-sum');
      result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });

    mockGet.mockResolvedValueOnce({ ok: true, status: 200, data: secondPlan });
    await act(async () => {
      await result.current.loadPlan('plan-2');
    });
    act(() => result.current.toggleComplete('two-sum'));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect(mockUpdate).toHaveBeenNthCalledWith(2, 'plan-1', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    expect(mockUpdate).toHaveBeenNthCalledWith(3, 'plan-2', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    expect(result.current.activePlan?.id).toBe('plan-2');
    expect(result.current.completed.has('two-sum')).toBe(true);
  });

  it('keeps a failed completion visible when its plan is reopened before retry', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.toggleComplete('two-sum');
      result.current.closePlan();
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    expect(result.current.completed.has('two-sum')).toBe(true);

    act(() => result.current.toggleComplete('lru-cache'));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
      completedAdd: ['two-sum'],
      completedRemove: ['lru-cache'],
    });
  });

  it('debounces save after completion toggles', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });

      act(() => {
        result.current.toggleComplete('two-sum');
      });

      expect(mockUpdate).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      // Only the toggled item travels; lru-cache was already done and is not
      // restated, so the server keeps whatever it has stored for it.
      expect(mockUpdate).toHaveBeenCalledWith('plan-1', {
        completedAdd: ['two-sum'],
        completedRemove: [],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps another device's progress when a stale tab saves", async () => {
    vi.useFakeTimers();
    try {
      // The phone finished paid-only after this tab loaded the plan.
      const loaded: PrepPlan = {
        ...samplePlan,
        items: [...samplePlan.items, { itemId: 'paid-only', position: 2, completed: false }],
      };
      const stored = new Set(['lru-cache', 'paid-only']);
      mockGet.mockResolvedValue({ ok: true, status: 200, data: loaded });
      mockUpdate.mockImplementation(async (_id, patch) => {
        for (const id of patch.completedAdd ?? []) stored.add(id);
        for (const id of patch.completedRemove ?? []) stored.delete(id);
        return {
          ok: true,
          status: 200,
          data: {
            ...loaded,
            items: loaded.items.map((item) => ({ ...item, completed: stored.has(item.itemId) })),
          },
        };
      });
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });
      expect([...result.current.completed]).toEqual(['lru-cache']);

      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      expect(mockUpdate).toHaveBeenCalledOnce();
      expect(mockUpdate).toHaveBeenCalledWith('plan-1', {
        completedAdd: ['two-sum'],
        completedRemove: [],
      });
      expect([...stored].sort()).toEqual(['lru-cache', 'paid-only', 'two-sum']);
      // The response becomes this tab's plan, phone progress included.
      expect([...result.current.completed].sort()).toEqual(['lru-cache', 'paid-only', 'two-sum']);

      // And the baseline: unchecking the phone's item is now a real change.
      act(() => result.current.toggleComplete('paid-only'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
        completedAdd: [],
        completedRemove: ['paid-only'],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends overlapping completion changes in click order', async () => {
    vi.useFakeTimers();
    try {
      const first = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
      mockUpdate.mockReturnValueOnce(first.promise);
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });
      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
        completedAdd: ['two-sum'],
        completedRemove: [],
      });

      // Unchecked again before the first response: against the loaded plan
      // that is "no change", but the server is about to hold it as done.
      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      await act(async () => {
        first.resolve({
          ok: true,
          status: 200,
          data: {
            ...samplePlan,
            items: samplePlan.items.map((item) =>
              item.itemId === 'two-sum' ? { ...item, completed: true } : item,
            ),
          },
        });
      });
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
        completedAdd: [],
        completedRemove: ['two-sum'],
      });
      expect([...result.current.completed]).toEqual(['lru-cache']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a newer completion choice while the earlier response arrives before debounce', async () => {
    vi.useFakeTimers();
    try {
      const first = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
      mockUpdate.mockReturnValueOnce(first.promise);
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });
      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      act(() => result.current.toggleComplete('two-sum'));
      expect(result.current.completed.has('two-sum')).toBe(false);

      await act(async () => {
        first.resolve({
          ok: true,
          status: 200,
          data: {
            ...samplePlan,
            items: samplePlan.items.map((item) =>
              item.itemId === 'two-sum' ? { ...item, completed: true } : item,
            ),
          },
        });
      });
      expect(result.current.completed.has('two-sum')).toBe(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
        completedAdd: [],
        completedRemove: ['two-sum'],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps another device's progress when a save returns under a newer queued tick", async () => {
    vi.useFakeTimers();
    try {
      // The phone finished paid-only after this tab loaded the plan.
      const loaded: PrepPlan = {
        ...samplePlan,
        items: [
          ...samplePlan.items,
          { itemId: 'paid-only', position: 2, completed: false },
          { itemId: 'graph-bfs', position: 3, completed: false },
        ],
      };
      const stored = new Set(['lru-cache', 'paid-only']);
      const serverCopy = (): PrepPlan => ({
        ...loaded,
        items: loaded.items.map((item) => ({ ...item, completed: stored.has(item.itemId) })),
      });
      const first = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
      mockGet.mockResolvedValue({ ok: true, status: 200, data: loaded });
      mockUpdate.mockImplementation(async (_id, patch) => {
        for (const id of patch.completedAdd ?? []) stored.add(id);
        for (const id of patch.completedRemove ?? []) stored.delete(id);
        return { ok: true, status: 200, data: serverCopy() };
      });
      mockUpdate.mockImplementationOnce(async (_id, patch) => {
        for (const id of patch.completedAdd ?? []) stored.add(id);
        return first.promise;
      });
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });

      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenCalledOnce();

      // Ticked while the first save is in flight; its debounce has not run
      // when the first response lands.
      act(() => result.current.toggleComplete('graph-bfs'));
      await act(async () => {
        first.resolve({ ok: true, status: 200, data: serverCopy() });
      });
      expect([...result.current.completed].sort()).toEqual([
        'graph-bfs',
        'lru-cache',
        'paid-only',
        'two-sum',
      ]);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      const second = mockUpdate.mock.calls[1]![1] as {
        completedAdd: string[];
        completedRemove: string[];
      };
      expect(second.completedRemove).toEqual([]);
      expect(second.completedAdd).toContain('graph-bfs');
      expect([...stored].sort()).toEqual(['graph-bfs', 'lru-cache', 'paid-only', 'two-sum']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not send a queued completion to the next account', async () => {
    vi.useFakeTimers();
    try {
      const first = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
      mockUpdate.mockReturnValueOnce(first.promise);
      const { result, rerender } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });
      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      act(() => result.current.toggleComplete('two-sum'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      expect(mockUpdate).toHaveBeenCalledTimes(1);

      mockAuth.userId = 'user-2';
      await act(async () => rerender());
      await act(async () => {
        first.resolve({ ok: true, status: 200, data: samplePlan });
      });
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(result.current.activePlan).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  describe('toggling in a plan opened while the previous plan still has a queued save', () => {
    const planA: PrepPlan = {
      ...samplePlan,
      id: 'plan-A',
      items: [
        { itemId: 'paid-only', position: 0, completed: false },
        { itemId: 'two-sum', position: 1, completed: false },
      ],
    };
    const planB: PrepPlan = {
      ...samplePlan,
      id: 'plan-B',
      items: [
        { itemId: 'two-sum', position: 0, completed: false },
        { itemId: 'lru-cache', position: 1, completed: true },
      ],
    };
    const byId = (id: string) => (id === 'plan-A' ? planA : planB);

    beforeEach(() => {
      mockGet.mockImplementation(async (id) => ({ ok: true, status: 200, data: byId(id) }));
      mockUpdate.mockImplementation(async (id, patch) => ({
        ok: true,
        status: 200,
        data: {
          ...byId(id),
          items: byId(id).items.map((item) => ({
            ...item,
            completed: patch.completedAdd?.includes(item.itemId)
              ? true
              : patch.completedRemove?.includes(item.itemId)
                ? false
                : item.completed,
          })),
        },
      }));
    });

    async function toggleAThenB(result: { current: ReturnType<typeof usePlan> }) {
      await act(async () => {
        await result.current.loadPlan('plan-A');
      });
      act(() => result.current.toggleComplete('paid-only'));
      await act(async () => {
        await result.current.loadPlan('plan-B');
      });
      expect([...result.current.completed]).toEqual(['lru-cache']);
      act(() => result.current.toggleComplete('two-sum'));
      // B keeps its own saved progress; A's checkmark never lands on B.
      expect([...result.current.completed].sort()).toEqual(['lru-cache', 'two-sum']);
    }

    it("keeps the new plan's saved completions while the old save is debounced", async () => {
      vi.useFakeTimers();
      try {
        const { result } = renderHook(() => usePlan(), { wrapper });
        await toggleAThenB(result);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1600);
        });
        // A's queued tick is sent on its own rather than dropped or merged into B.
        expect(mockUpdate).toHaveBeenCalledTimes(2);
        expect(mockUpdate.mock.calls[0]).toEqual([
          'plan-A',
          { completedAdd: ['paid-only'], completedRemove: [] },
        ]);
        expect(mockUpdate.mock.calls[1]).toEqual([
          'plan-B',
          { completedAdd: ['two-sum'], completedRemove: [] },
        ]);
        expect([...result.current.completed].sort()).toEqual(['lru-cache', 'two-sum']);
        expect(result.current.activePlan?.id).toBe('plan-B');
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps the new plan's saved completions while the old save is in flight", async () => {
      vi.useFakeTimers();
      try {
        const inFlight = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
        mockUpdate.mockReturnValueOnce(inFlight.promise);
        const { result } = renderHook(() => usePlan(), { wrapper });
        await act(async () => {
          await result.current.loadPlan('plan-A');
        });
        act(() => result.current.toggleComplete('paid-only'));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1600);
        });
        expect(mockUpdate).toHaveBeenCalledWith('plan-A', {
          completedAdd: ['paid-only'],
          completedRemove: [],
        });
        await act(async () => {
          await result.current.loadPlan('plan-B');
        });
        act(() => result.current.toggleComplete('two-sum'));
        expect([...result.current.completed].sort()).toEqual(['lru-cache', 'two-sum']);
        await act(async () => {
          inFlight.resolve({ ok: true, status: 200, data: planA });
          await vi.advanceTimersByTimeAsync(1600);
        });
        expect(mockUpdate).toHaveBeenCalledTimes(2);
        const [id, patch] = mockUpdate.mock.calls[1]!;
        expect(id).toBe('plan-B');
        expect(patch).toEqual({ completedAdd: ['two-sum'], completedRemove: [] });
        expect(result.current.activePlan?.id).toBe('plan-B');
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows the first plan’s pending choice after saving another plan', async () => {
      vi.useFakeTimers();
      try {
        const first = deferred<Awaited<ReturnType<typeof updatePrepPlan>>>();
        mockUpdate.mockReturnValueOnce(first.promise);
        const { result } = renderHook(() => usePlan(), { wrapper });
        await act(async () => {
          await result.current.loadPlan('plan-A');
        });
        act(() => result.current.toggleComplete('paid-only'));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1600);
        });

        await act(async () => {
          await result.current.loadPlan('plan-B');
        });
        act(() => result.current.toggleComplete('two-sum'));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1600);
        });

        await act(async () => {
          await result.current.loadPlan('plan-A');
        });
        expect(result.current.completed.has('paid-only')).toBe(true);
        act(() => {
          result.current.toggleComplete('paid-only');
          result.current.toggleComplete('paid-only');
        });
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1600);
        });
        await act(async () => {
          first.resolve({ ok: true, status: 200, data: planA });
        });

        expect(mockUpdate).toHaveBeenLastCalledWith('plan-A', {
          completedAdd: ['paid-only'],
          completedRemove: [],
        });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('keeps run-state and action readers out of completion and save re-renders', async () => {
    vi.useFakeTimers();
    try {
      const renders = { full: 0, narrow: 0 };
      function FullReader() {
        renders.full += 1;
        usePlan();
        return null;
      }
      function NarrowReader() {
        renders.narrow += 1;
        usePlanRunState();
        usePlanActions();
        return null;
      }
      const { result } = renderHook(() => usePlan(), {
        wrapper: ({ children }) => (
          <PlanProvider>
            {children}
            <FullReader />
            <NarrowReader />
          </PlanProvider>
        ),
      });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });
      const before = { ...renders };
      const actionsBefore = {
        loadPlan: result.current.loadPlan,
        closePlan: result.current.closePlan,
        stopRun: result.current.stopRun,
      };

      act(() => {
        result.current.toggleComplete('two-sum');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      expect(mockUpdate).toHaveBeenCalledOnce();
      // `completed`, then `saving`, then the re-exposed plan republish the full
      // api — and none of them touch the run slice or the ref-backed actions.
      expect(renders.full).toBeGreaterThan(before.full);
      expect(renders.narrow).toBe(before.narrow);
      expect(result.current.loadPlan).toBe(actionsBefore.loadPlan);
      expect(result.current.closePlan).toBe(actionsBefore.closePlan);
      expect(result.current.stopRun).toBe(actionsBefore.stopRun);
      expect(result.current.completed.has('two-sum')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('persists a run step once, from the clamp effect', async () => {
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(0);
    });
    const key = STORAGE_KEYS.PREP_PLAN_ACTIVE_FOR_ACCOUNT('user-1');
    const setItem = vi.spyOn(localStorage, 'setItem');
    const pointerWrites = () =>
      setItem.mock.calls
        .filter(([written]) => written === key)
        .map(([, value]) => JSON.parse(value));
    try {
      act(() => {
        result.current.nextItem();
      });
      const step = { planId: 'plan-1', running: true, index: 1 };
      expect(pointerWrites()).toEqual([step]);
      // Already on the last item: nothing moved, nothing written.
      act(() => {
        result.current.nextItem();
      });
      expect(pointerWrites()).toEqual([step]);
    } finally {
      setItem.mockRestore();
    }
  });

  it('re-persists a re-opened plan after another writer changed the stored pointer', async () => {
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    const accountPointer = createAccountPlanActivePointer('user-1');
    expect(accountPointer.read()).toEqual({ planId: 'plan-1', running: false, index: 0 });

    // Another tab opens a different plan on the shared key.
    accountPointer.write({ planId: 'plan-other', running: false, index: 0 });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    expect(accountPointer.read()).toEqual({ planId: 'plan-1', running: false, index: 0 });
    first.unmount();

    const second = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});
    expect(mockGet).toHaveBeenLastCalledWith('plan-1');
    expect(second.result.current.activePlan?.id).toBe('plan-1');
  });

  it('restores the persisted run position after a reload', async () => {
    const first = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await first.result.current.loadPlan('plan-1');
    });
    act(() => {
      first.result.current.startRun(0);
    });
    act(() => {
      first.result.current.nextItem();
    });
    expect(first.result.current.runnerIndex).toBe(1);
    first.unmount();

    const second = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});
    expect(second.result.current.activePlan?.id).toBe('plan-1');
    expect(second.result.current.isRunning).toBe(true);
    expect(second.result.current.runnerIndex).toBe(1);
  });

  it('resumes a saved guest run from this device', async () => {
    mockAuth.userId = 'guest-1';
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(false);
    const local = createGuestPrepPlan('Guest sprint', ['two-sum', 'lru-cache']);
    planActivePointer.write({ planId: local.id, running: true, index: 1 });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {});

    expect(result.current.activePlan?.id).toBe(local.id);
    expect(result.current.isRunning).toBe(true);
    expect(result.current.runnerIndex).toBe(1);
  });

  it('resumes a stopped run from the persisted position', async () => {
    mockGet.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...samplePlan,
        items: [...samplePlan.items, { itemId: 'merge-intervals', position: 2, completed: false }],
      },
    });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(0);
    });
    act(() => {
      result.current.nextItem();
    });
    act(() => {
      result.current.stopRun();
    });
    expect(result.current.isRunning).toBe(false);

    let resumed = -1;
    act(() => {
      resumed = result.current.resumeRun();
    });
    expect(resumed).toBe(1);
    expect(result.current.isRunning).toBe(true);
    expect(result.current.runnerIndex).toBe(1);
  });

  it('resumes at the first step still to do once the hub closed the plan', async () => {
    const loaded: PrepPlan = {
      ...samplePlan,
      items: [
        { itemId: 'two-sum', position: 0, completed: true },
        { itemId: 'lru-cache', position: 1, completed: true },
        { itemId: 'merge-intervals', position: 2, completed: false },
      ],
    };
    mockGet.mockResolvedValue({ ok: true, status: 200, data: loaded });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(2);
    });
    // Visiting the Practice hub closes the plan and drops the run pointer.
    act(() => {
      result.current.closePlan();
    });

    let reopened: PrepPlan | null = null;
    await act(async () => {
      reopened = await result.current.loadPlan('plan-1');
    });
    let resumed = -1;
    act(() => {
      resumed = result.current.resumeRun(reopened ?? undefined);
    });
    expect(resumed).toBe(2);
    expect(result.current.runnerIndex).toBe(2);
  });

  it('reopens the last problem when the run stopped there', async () => {
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(0);
    });
    act(() => {
      result.current.nextItem();
    });
    expect(result.current.runnerIndex).toBe(1);
    act(() => {
      result.current.stopRun();
    });

    let resumed = -1;
    act(() => {
      resumed = result.current.resumeRun();
    });
    expect(resumed).toBe(1);
    expect(result.current.isRunning).toBe(true);
    expect(result.current.runnerIndex).toBe(1);
  });

  it('restarts from the beginning after the finish ritual stops the run', async () => {
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(0);
    });
    act(() => {
      result.current.nextItem();
    });
    act(() => {
      result.current.stopRun(true);
    });
    expect(createAccountPlanActivePointer('user-1').read()?.index).toBe(2);

    let resumed = -1;
    act(() => {
      resumed = result.current.resumeRun();
    });
    expect(resumed).toBe(0);
    expect(result.current.runnerIndex).toBe(0);
  });

  it('clamps direct runner navigation to the active plan bounds', async () => {
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    act(() => {
      result.current.startRun(99);
    });
    expect(result.current.runnerIndex).toBe(1);

    act(() => {
      result.current.goToItem(-10);
    });
    expect(result.current.runnerIndex).toBe(0);

    act(() => {
      result.current.goToItem(99);
    });
    expect(result.current.runnerIndex).toBe(1);
  });

  it('resumes on the next unfinished accessible problem when the saved position is locked', async () => {
    const loaded = {
      ...samplePlan,
      items: [...samplePlan.items, { itemId: 'paid-only', position: 2, completed: false }],
    };
    mockGet.mockResolvedValue({ ok: true, status: 200, data: loaded });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });

    let resumed = -1;
    act(() => {
      resumed = result.current.resumeRun(loaded, (id) => id !== 'two-sum');
    });
    expect(resumed).toBe(2);
    expect(result.current.runnerIndex).toBe(2);
    expect(createAccountPlanActivePointer('user-1').read()?.index).toBe(2);
  });

  it('does not enter run mode for an empty plan', async () => {
    mockGet.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...samplePlan, items: [] },
    });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });

    act(() => {
      result.current.startRun(0);
    });

    expect(result.current.isRunning).toBe(false);
    expect(result.current.runnerIndex).toBe(0);
  });

  it('derives completedCount from the completed set', async () => {
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    expect(result.current.completedCount).toBe(1);
    act(() => {
      result.current.toggleComplete('two-sum');
    });
    expect(result.current.completedCount).toBe(2);
  });

  it('retries local completion after a cloud save fails', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, status: 500, error: 'failed' });
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      await act(async () => {
        await result.current.loadPlan('plan-1');
      });

      act(() => {
        result.current.toggleComplete('two-sum');
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      expect(mockUpdate).toHaveBeenCalled();
      expect(result.current.completed.has('two-sum')).toBe(true);
      expect(result.current.activePlan?.id).toBe('plan-1');

      await act(async () => {
        window.dispatchEvent(new Event('pagehide'));
      });
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(mockUpdate).toHaveBeenLastCalledWith('plan-1', {
        completedAdd: ['two-sum'],
        completedRemove: [],
      });

      await act(async () => {
        window.dispatchEvent(new Event('pagehide'));
      });
      expect(mockUpdate).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves a Free account's completion in this browser, never to the account", async () => {
    mockCan.mockReturnValue(false);
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      const local = await result.current.repo.create('Local sprint', ['two-sum'], {
        origin: 'template',
        sourceTemplateId: 'local-sprint',
      });
      await act(async () => {
        await result.current.loadPlan(local.id);
      });

      act(() => {
        result.current.toggleComplete('two-sum');
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      const stored = getGuestPrepPlanAsApi(local.id);
      expect(stored?.items.find((i) => i.itemId === 'two-sum')?.completed).toBe(true);
      expect(result.current.activePlan?.items.find((i) => i.itemId === 'two-sum')?.completed).toBe(
        true,
      );
      expect(planActivePointer.read()).toBeNull();
      expect(mockUpdate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides a saved Pro plan when personalization access ends', async () => {
    mockGet.mockResolvedValue({ ok: true, status: 200, data: samplePlan });
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });
    expect(result.current.activePlan?.id).toBe('plan-1');

    mockCan.mockReturnValue(false);
    await act(async () => rerender());
    expect(result.current.repo.kind).toBe('guest');
    expect(result.current.activePlan).toBeNull();
    expect(result.current.itemIds).toEqual([]);
  });

  it('keeps the confirmed account plans when a later billing read fails', async () => {
    const refresh = vi.fn(async () => false);
    billing.value = { me: {}, meError: false, refresh };
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });
    const confirmed = result.current.repo;
    await act(async () => {
      await result.current.loadPlan('plan-1');
    });

    billing.value = { me: null, meError: true, refresh };
    mockCan.mockReturnValue(false);
    await act(async () => rerender());

    expect(result.current.repo).toBe(confirmed);
    expect(result.current.activePlan?.id).toBe('plan-1');
  });

  it('refuses to list device plans as the account’s until billing answers, then retries', async () => {
    createGuestPrepPlan('Device plan', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'device-plan',
    });
    const refresh = vi.fn(async () => true);
    billing.value = { me: null, meError: true, refresh };
    mockCan.mockReturnValue(false);
    const { result, rerender } = renderHook(() => usePlan(), { wrapper });

    await expect(result.current.repo.summaries()).rejects.toThrow("Couldn't confirm your plan");
    await expect(result.current.repo.summaries()).rejects.toThrow("Couldn't confirm your plan");
    expect(refresh).toHaveBeenCalled();

    billing.value = { me: {}, meError: false, refresh };
    mockCan.mockReturnValue(true);
    await act(async () => rerender());
    expect(result.current.repo.kind).toBe('cloud');
    await expect(result.current.repo.summaries()).resolves.toEqual([]);
  });

  it('keeps signed-out completion on this device even with dev unlock', async () => {
    mockAuth.userId = null;
    mockAuth.isAnonymous = true;
    mockCan.mockReturnValue(true);
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePlan(), { wrapper });
      expect(result.current.repo.kind).toBe('guest');
      const local = await result.current.repo.create('Dev unlock sprint', ['two-sum'], {
        origin: 'template',
        sourceTemplateId: 'dev-sprint',
      });
      await act(async () => {
        await result.current.loadPlan(local.id);
      });

      act(() => {
        result.current.toggleComplete('two-sum');
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });

      const stored = getGuestPrepPlanAsApi(local.id);
      expect(stored?.items.find((i) => i.itemId === 'two-sum')?.completed).toBe(true);
      expect(result.current.activePlan?.items.find((i) => i.itemId === 'two-sum')?.completed).toBe(
        true,
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
