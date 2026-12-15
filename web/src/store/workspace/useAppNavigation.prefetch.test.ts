/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const prefetchStudioItemById = vi.fn();
const billing = vi.hoisted(() => ({
  mounted: false,
  isAdmin: false,
  meError: false,
  effectivePlanId: undefined as string | undefined,
  includeMe: false,
  me: null as { is_admin: boolean } | null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.mounted
      ? {
          isAdmin: billing.isAdmin,
          meError: billing.meError,
          effectivePlanId: billing.effectivePlanId,
          me: billing.includeMe ? billing.me : { is_admin: billing.isAdmin },
        }
      : undefined,
}));

vi.mock('@/lib/run/problemSourceAvailability', () => ({
  getProblemSourceAvailability: () => 'available',
  resolveProblemSourceAvailability: async () => true,
  prefetchProblemSourceAvailability: vi.fn(),
  problemSourceLookupId: (item: { id: string; pluginId?: string }) =>
    item.pluginId?.trim() || item.id.trim(),
}));

vi.mock('@/store/learn/prefetchStudioBodies', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/learn/prefetchStudioBodies')>();
  return {
    ...actual,
    prefetchStudioItemById: (...args: unknown[]) => prefetchStudioItemById(...args),
  };
});

import { useAppNavigation } from './useAppNavigation';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { FREE_PROBLEMS_PER_TOPIC } from '@/content/catalogLock';
import { setLiveCatalog } from '@/content/catalogStore';
import { subscribeStopPlanRun } from '@/store/learn/planRunStop';
import type { Profile } from '@linearbits/shared';
import {
  PremiumUpgradeContext,
  type PremiumUpgradeApi,
} from '@/store/billing/premiumUpgradeContext';

function premiumWrapper(open: PremiumUpgradeApi['open']) {
  const value = { open, close: vi.fn() };
  return function PremiumWrapper({ children }: { children: ReactNode }) {
    return createElement(PremiumUpgradeContext.Provider, { value }, children);
  };
}

const baseProblem = staticCatalog.items.find((item) => item.kind === 'problem')!;
const positionalItems = Array.from({ length: FREE_PROBLEMS_PER_TOPIC + 1 }, (_, index) => ({
  ...baseProblem,
  id: `prefetch-positional-problem-${index}`,
  pluginId: `prefetch-positional-plugin-${index}`,
  topicId: 'prefetch-positional-topic',
}));
const positionalTopic = {
  ...staticCatalog.topics[0]!,
  id: 'prefetch-positional-topic',
  courseId: baseProblem.courseId,
  items: positionalItems,
};
const positionalItemsById = new Map(positionalItems.map((item) => [item.id, item]));
const positionalCatalog = {
  ...staticCatalog,
  topics: [positionalTopic],
  items: positionalItems,
  requiredItems: positionalItems,
  firstItemId: positionalItems[0]!.id,
  getItem: (id: string) => positionalItemsById.get(id),
  getTopic: (id: string) => (id === positionalTopic.id ? positionalTopic : undefined),
};

describe('useAppNavigation studio prefetch', () => {
  beforeEach(() => {
    prefetchStudioItemById.mockReset();
    window.history.replaceState(null, '', '/home');
    setLiveCatalog(staticCatalog, 'static');
  });

  it('prefetches on openProblem and enterProblemInMode', () => {
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(prefetchStudioItemById).toHaveBeenCalledWith('two-sum-sorted');

    prefetchStudioItemById.mockClear();
    act(() => result.current.enterProblemInMode('binary-search', 'visualize'));
    expect(prefetchStudioItemById).toHaveBeenCalledWith('binary-search');
  });

  it('opens a saved problem from Scratch at a bookmarkable Studio URL and restores Scratch', () => {
    window.history.replaceState(null, '', '/learn/scratch');
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(window.location.pathname).toBe('/learn/studio');
    expect(new URLSearchParams(window.location.search).get('item')).toBe('two-sum-sorted');
    expect(result.current.route).toBe('workspace');

    act(() => {
      window.history.replaceState(null, '', '/learn/scratch');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.route).toBe('scratch');
  });

  it('stops a plan run when browser Back leaves the studio', () => {
    window.history.replaceState(null, '', '/learn/plans');
    const stop = vi.fn();
    const unsubscribe = subscribeStopPlanRun(stop);
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(stop).not.toHaveBeenCalled();

    act(() => {
      window.history.replaceState(null, '', '/learn/studio?item=binary-search&focus=problem');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(stop).not.toHaveBeenCalled();

    act(() => {
      window.history.replaceState(null, '', '/learn/plans');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.problemFocused).toBe(false);
    expect(stop).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('keeps a plan run when the open problem has no runnable source, so Next moves on', () => {
    const stop = vi.fn();
    const unsubscribe = subscribeStopPlanRun(stop);
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    act(() => result.current.reportProblemSourceUnavailable('two-sum-sorted', 'Two Sum'));

    expect(result.current.problemFocused).toBe(false);
    expect(stop).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('drops a Memory House room hash when opening another problem', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/memory-rooms?theme=dark#p/two-sum-sorted/plate/problem-alternate-visual-cue-edit-1',
    );
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('binary-search'));

    expect(window.location.pathname).toBe('/learn/studio');
    expect(new URLSearchParams(window.location.search).get('item')).toBe('binary-search');
    expect(window.location.hash).toBe('');
  });

  it('prefetches when browser history restores a focused item', () => {
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    prefetchStudioItemById.mockClear();

    act(() => {
      window.history.replaceState(null, '', '/learn/studio?item=two-sum-sorted&focus=problem');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(prefetchStudioItemById).toHaveBeenCalledWith('two-sum-sorted');
    expect(result.current.activeItemId).toBe('two-sum-sorted');
    expect(result.current.problemFocused).toBe(true);
  });

  it('prefetches deep-linked focused items on boot', () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum-sorted&focus=problem');
    renderHook(() => useAppNavigation({ item: 'two-sum-sorted', focus: 'problem' }));
    expect(prefetchStudioItemById).toHaveBeenCalledWith('two-sum-sorted');
  });

  it('warms a held pager burst once, on the item it settles on', () => {
    vi.useFakeTimers();
    try {
      const [first, passed, landing, later] = staticCatalog.items
        .filter((item) => item.kind === 'problem')
        .map((item) => item.id);
      const { result } = renderHook(() => useAppNavigation(null));

      act(() => result.current.openProblem(first!));
      expect(prefetchStudioItemById).toHaveBeenCalledTimes(1);

      // Key-repeat cadence: each open lands well inside the burst window.
      for (const id of [passed!, landing!]) {
        act(() => {
          vi.advanceTimersByTime(40);
          result.current.openProblem(id);
        });
      }
      expect(result.current.activeItemId).toBe(landing);
      expect(prefetchStudioItemById).toHaveBeenCalledTimes(1);

      act(() => vi.advanceTimersByTime(300));
      expect(prefetchStudioItemById).toHaveBeenCalledTimes(2);
      expect(prefetchStudioItemById).toHaveBeenLastCalledWith(landing);

      // A deliberate open after the burst is warmed at once again.
      act(() => {
        vi.advanceTimersByTime(1_000);
        result.current.openProblem(later!);
      });
      expect(prefetchStudioItemById).toHaveBeenCalledTimes(3);
      expect(prefetchStudioItemById).toHaveBeenLastCalledWith(later);
      expect(prefetchStudioItemById).not.toHaveBeenCalledWith(passed);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('useAppNavigation lock reroute policy', () => {
  const deepId = positionalItems[FREE_PROBLEMS_PER_TOPIC]!.id;
  const freeAccount = { id: 'u1', is_anonymous: false, plan_id: 'free' } as unknown as Profile;

  beforeEach(() => {
    prefetchStudioItemById.mockReset();
    billing.mounted = false;
    billing.isAdmin = false;
    billing.meError = false;
    billing.effectivePlanId = undefined;
    billing.includeMe = false;
    billing.me = null;
    setLiveCatalog(positionalCatalog, 'static');
    window.history.replaceState(null, '', '/home');
  });

  it('guest opening a positional lock focuses the readable problem', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.openProblem(deepId));
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(deepId);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('signed-in free account also opens a positional lock at the read tier', () => {
    const { result } = renderHook(() => useAppNavigation(null, freeAccount));
    act(() => result.current.openProblem(deepId));
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(deepId);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('opens a formerly Pro row in the workspace for a free account', () => {
    setLiveCatalog(
      {
        ...positionalCatalog,
        getItem: (id: string) =>
          id === deepId
            ? { ...positionalCatalog.getItem(deepId)!, locked: true, unlock: { min_plan: 'pro' } }
            : positionalCatalog.getItem(id),
      },
      'static',
    );
    const { result } = renderHook(() => useAppNavigation(null, freeAccount));
    act(() => result.current.openProblem(deepId));
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('does not send a subscriber to the Store while the plan has not loaded', () => {
    withHardProLock();
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = null;
    billing.effectivePlanId = 'free';
    const open = vi.fn();
    const paid = {
      id: 'u1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    } as unknown as Profile;
    const { result } = renderHook(() => useAppNavigation(null, paid), {
      wrapper: premiumWrapper(open),
    });
    act(() => result.current.openProblem(deepId));
    expect(open).not.toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
  });

  it('does not send a subscriber to the Store while billing could not be read', () => {
    withHardProLock();
    billing.mounted = true;
    billing.meError = true;
    billing.effectivePlanId = 'free';
    const open = vi.fn();
    const paid = {
      id: 'u1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    } as unknown as Profile;
    const { result } = renderHook(() => useAppNavigation(null, paid), {
      wrapper: premiumWrapper(open),
    });
    act(() => result.current.openProblem(deepId));
    expect(open).not.toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
  });

  it('does not send a comp to the Store while billing could not be re-read', () => {
    withHardProLock();
    billing.mounted = true;
    billing.meError = true;
    billing.effectivePlanId = 'pro';
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });
    act(() => result.current.openProblem(deepId));
    expect(open).not.toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
  });

  it('opens an authored Pro row when billing already knows the account is staff', () => {
    withHardProLock();
    billing.mounted = true;
    billing.isAdmin = true;
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });
    act(() => result.current.openProblem(deepId));
    expect(open).not.toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  function withHardProLock() {
    setLiveCatalog(
      {
        ...positionalCatalog,
        getItem: (id: string) =>
          id === deepId
            ? { ...positionalCatalog.getItem(deepId)!, locked: true, unlock: { min_plan: 'pro' } }
            : positionalCatalog.getItem(id),
      },
      'static',
    );
  }

  it('does not pitch the plan for a formerly paid problem', () => {
    withHardProLock();
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });

    act(() => result.current.openProblem(deepId));

    expect(open).not.toHaveBeenCalled();
    expect(result.current.problemFocused).toBe(true);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('does not pitch Pro when Next lands on a readable free-set lock', () => {
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });

    act(() => result.current.openProblem(deepId));

    expect(open).not.toHaveBeenCalled();
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(deepId);
  });

  it('opens an API-painted read-tier problem without pitching Pro', () => {
    setLiveCatalog(
      {
        ...positionalCatalog,
        getItem: (id: string) =>
          id === deepId
            ? {
                ...positionalCatalog.getItem(deepId)!,
                locked: true,
                unlock: {
                  min_plan: 'pro',
                  required_entitlement: 'premium_content',
                  access: 'read' as const,
                },
              }
            : positionalCatalog.getItem(id),
      },
      'api',
    );
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });

    act(() => result.current.openProblem(deepId));

    expect(open).not.toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(deepId);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('focuses a read-tier deep link on boot instead of opening Pro', () => {
    window.history.replaceState(null, '', `/learn/studio?item=${deepId}&focus=problem`);
    const open = vi.fn();
    const { result } = renderHook(
      () => useAppNavigation({ item: deepId, focus: 'problem' }, freeAccount),
      { wrapper: premiumWrapper(open) },
    );

    expect(open).not.toHaveBeenCalled();
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(deepId);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('opens formerly paid rows through mode actions and browser history', () => {
    withHardProLock();
    const open = vi.fn();
    const { result } = renderHook(() => useAppNavigation(null, freeAccount), {
      wrapper: premiumWrapper(open),
    });

    act(() => result.current.enterProblemInMode(deepId, 'visualize'));
    expect(open).not.toHaveBeenCalled();
    expect(result.current.problemFocused).toBe(true);

    act(() => {
      window.history.replaceState(null, '', `/learn/studio?item=${deepId}&focus=problem`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.problemFocused).toBe(true);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });

  it('focuses a formerly Pro deep link on boot for a free account', () => {
    withHardProLock();
    window.history.replaceState(null, '', `/learn/studio?item=${deepId}&focus=problem`);
    const open = vi.fn();

    const { result } = renderHook(
      () => useAppNavigation({ item: deepId, focus: 'problem' }, freeAccount),
      { wrapper: premiumWrapper(open) },
    );

    expect(result.current.problemFocused).toBe(true);
    expect(prefetchStudioItemById).toHaveBeenCalledWith(deepId);
  });
});
