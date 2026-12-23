/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { useAppNavigation } from './useAppNavigation';
import { LAST_ITEM_KEY } from './workspaceConstants';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { REOPEN_MEMORY_ROOM_EVENT } from '@/lib/navigation/memoryRoomRequest';
import { armKeepPlansHash, takeKeepPlansHash, writePlansHash } from '@/lib/navigation/plansRoute';
import {
  __resetPendingRecordingGuardForTests,
  setPendingRecordingRisk,
} from '@/lib/navigation/pendingRecordingGuard';
import { armStageCarry, getCarriedStage, setCarriedStage } from '@/store/study/studioStageCarry';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';

const billingHold = vi.hoisted(() => ({ unread: false, meError: false }));
const upgrade = vi.hoisted(() => ({ mounted: false, open: vi.fn() }));
const toastPush = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => {
    if (!billingHold.unread && !billingHold.meError) return null;
    return {
      me: billingHold.unread ? null : { plan_id: 'free', subscription_status: 'none' },
      meError: billingHold.meError,
      effectivePlanId: 'free' as const,
      loading: false,
    };
  },
}));

vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => (upgrade.mounted ? { open: upgrade.open } : null),
}));

vi.mock('@/lib/hooks/toastBridge', () => ({
  pushAppToast: (...args: unknown[]) => toastPush(...args),
}));

function hardWallCatalog(): Catalog {
  const walled: Item = {
    id: 'walled-problem',
    kind: 'problem',
    title: 'Walled',
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c1',
    topicId: 't1',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: 'v1',
    unlock: { min_plan: 'pro' },
  };
  const items = [walled];
  return {
    courses: [],
    topics: [{ id: 't1', title: 't1', courseId: 'c1', items }],
    items,
    requiredItems: items,
    firstItemId: walled.id,
    getItem: (id) => items.find((entry) => entry.id === id),
    getTopic: (id) => (id === 't1' ? { id: 't1', title: 't1', courseId: 'c1', items } : undefined),
    getCourse: () => undefined,
    breadcrumb: () => ({}),
    adjacent: () => ({ total: 0 }),
    curriculumAdjacent: () => ({ total: 0 }),
  };
}

const sourceGate = vi.hoisted(() => ({
  availability: new Map<string, 'unknown' | 'available' | 'unavailable'>(),
  resolved: new Map<string, boolean>(),
  resolve: vi.fn<(id: string) => Promise<boolean>>(),
}));

vi.mock('@/lib/run/problemSourceAvailability', () => ({
  getProblemSourceAvailability: (id: string) => sourceGate.availability.get(id) ?? 'available',
  resolveProblemSourceAvailability: (id: string) => sourceGate.resolve(id),
  prefetchProblemSourceAvailability: vi.fn(),
  problemSourceLookupId: (item: { id: string; pluginId?: string }) =>
    item.pluginId?.trim() || item.id.trim(),
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: () => Promise.resolve(null),
}));

describe('useAppNavigation canvas variant', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/home');
    window.localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    sourceGate.availability.clear();
    sourceGate.resolved.clear();
    sourceGate.resolve.mockReset();
    sourceGate.resolve.mockImplementation(async (id) => {
      const available = sourceGate.resolved.get(id) ?? true;
      sourceGate.availability.set(id, available ? 'available' : 'unavailable');
      return available;
    });
    setCarriedStage(null);
    __resetPendingRecordingGuardForTests();
    takeKeepPlansHash();
    billingHold.unread = false;
    billingHold.meError = false;
    upgrade.mounted = false;
    upgrade.open.mockReset();
    toastPush.mockReset();
  });

  it('does not sell Pro for a hard wall while the plan has not loaded', () => {
    billingHold.unread = true;
    upgrade.mounted = true;
    setLiveCatalog(hardWallCatalog(), 'api');
    const { result } = renderHook(() =>
      useAppNavigation(null, {
        id: 'learner',
        plan_id: 'free',
        subscription_status: 'none',
        is_anonymous: false,
      } as never),
    );
    act(() => {
      result.current.openProblem('walled-problem');
    });
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(toastPush).toHaveBeenCalledWith('Checking your plan. Nothing was spent.', 'bad');
    expect(result.current.route).not.toBe('store');
  });

  it('finishes a history landing on a hard wall once the plan loads', () => {
    billingHold.unread = true;
    upgrade.mounted = true;
    setLiveCatalog(hardWallCatalog(), 'api');
    window.history.replaceState(null, '', '/learn');
    const { result, rerender } = renderHook(() =>
      useAppNavigation(null, {
        id: 'learner',
        plan_id: 'free',
        subscription_status: 'none',
        is_anonymous: false,
      } as never),
    );
    expect(result.current.route).toBe('learn');

    act(() => {
      window.history.pushState(null, '', '/learn/studio?item=walled-problem');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(result.current.problemFocused).toBe(false);
    expect(result.current.route).toBe('learn');

    billingHold.unread = false;
    act(() => {
      rerender();
    });

    expect(upgrade.open).toHaveBeenCalled();
    expect(result.current.route).toBe('workspace');
    expect(result.current.hubPage).toBe('gallery');
    expect(result.current.problemFocused).toBe(false);
  });

  it('finishes a history landing on a hard wall when billing fails', () => {
    billingHold.unread = true;
    upgrade.mounted = true;
    setLiveCatalog(hardWallCatalog(), 'api');
    window.history.replaceState(null, '', '/learn');
    const { result, rerender } = renderHook(() =>
      useAppNavigation(null, {
        id: 'learner',
        plan_id: 'free',
        subscription_status: 'none',
        is_anonymous: false,
      } as never),
    );

    act(() => {
      window.history.pushState(null, '', '/learn/studio?item=walled-problem');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.route).toBe('learn');
    expect(upgrade.open).not.toHaveBeenCalled();

    billingHold.unread = false;
    billingHold.meError = true;
    act(() => {
      rerender();
    });

    expect(upgrade.open).not.toHaveBeenCalled();
    expect(toastPush).toHaveBeenCalledWith(
      'We could not confirm your plan just now. Nothing was spent.',
      'bad',
    );
    expect(result.current.route).toBe('workspace');
    expect(result.current.hubPage).toBe('gallery');
    expect(result.current.problemFocused).toBe(false);
  });

  it('rewrites a studio dashboard query when history changes without a route change', () => {
    window.history.replaceState(null, '', '/learn/studio?page=gallery');
    const { result } = renderHook(() => useAppNavigation({ page: 'gallery' }));
    expect(result.current.route).toBe('workspace');

    act(() => {
      window.history.pushState(null, '', '/learn/studio?page=dashboard');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.route).toBe('learn');
    expect(result.current.hubPage).toBe('dashboard');
    expect(window.location.pathname).toBe('/learn');
  });

  it('sells Pro for a confirmed hard wall once billing has answered', () => {
    upgrade.mounted = true;
    setLiveCatalog(hardWallCatalog(), 'api');
    const { result } = renderHook(() =>
      useAppNavigation(null, {
        id: 'learner',
        plan_id: 'free',
        subscription_status: 'none',
        is_anonymous: false,
      } as never),
    );
    act(() => {
      result.current.openProblem('walled-problem');
    });
    expect(upgrade.open).toHaveBeenCalled();
    expect(toastPush).not.toHaveBeenCalled();
    expect(result.current.route).not.toBe('store');
  });

  it('resets the interview variant when leaving for My Learning or Library', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterCanvas());
    expect(result.current.canvasVariant).toBe('interview');

    act(() => result.current.enterLearn());
    expect(result.current.canvasVariant).toBe('plain');
    expect(result.current.route).toBe('learn');
    expect(result.current.problemFocused).toBe(false);

    act(() => result.current.enterCanvas());
    act(() => result.current.enterBrowse());
    expect(result.current.canvasVariant).toBe('plain');
    expect(result.current.route).toBe('workspace');
  });

  it('resets the interview variant when opening Profile or Scheduling', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterCanvas());

    act(() => result.current.enterProfile());
    expect(result.current.canvasVariant).toBe('plain');
    expect(result.current.route).toBe('profile');

    act(() => result.current.enterCanvas());
    act(() => result.current.enterCalendly());
    expect(result.current.canvasVariant).toBe('plain');
    expect(result.current.route).toBe('interviews');
    expect(window.location.pathname).toBe('/interviews/scheduling');
    expect(window.location.hash).toBe('');
  });

  it('enters the My Learning tabs in one history entry, without the redirect pages', () => {
    window.history.replaceState(null, '', '/home');
    const { result } = renderHook(() => useAppNavigation(null));
    const before = window.history.length;
    act(() => result.current.enterInterviews());
    expect(window.location.pathname).toBe('/interviews');
    expect(window.location.hash).toBe('');
    act(() => result.current.enterCertifications());
    expect(window.location.pathname).toBe('/learn/certifications');
    expect(window.location.hash).toBe('');
    expect(window.history.length).toBe(before + 2);
  });

  it('enterLearn replaces the entry when asked (redirect shims)', () => {
    window.history.replaceState(null, '', '/interviews/scheduling#availability');
    const { result } = renderHook(() => useAppNavigation(null));
    const before = window.history.length;
    act(() => result.current.enterLearn('scheduling/availability', { replace: true }));
    expect(window.location.pathname).toBe('/interviews/scheduling');
    expect(window.location.hash).toBe('#availability');
    expect(window.history.length).toBe(before);
  });

  it('strips checkout markers and snapshots when leaving Profile for My Learning', () => {
    window.history.replaceState(null, '', '/profile?billing=success&credits=success&state=abc');
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterLearn());
    expect(window.location.pathname).toBe('/learn');
    expect(window.location.search).toBe('');
  });

  it('does not carry a collab room into Library', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum-sorted&room=ROOM1234&sessionKind=collab&theme=dark',
    );
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterBrowse());
    const params = new URLSearchParams(window.location.search);
    expect(params.get('page')).toBe('gallery');
    expect(params.get('theme')).toBeNull();
    expect(params.get('room')).toBeNull();
    expect(params.get('sessionKind')).toBeNull();
  });

  it('defaults to the plain canvas variant outside canvas focus', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    expect(result.current.canvasVariant).toBe('plain');
  });

  it('enterCanvas opens the standalone interview canvas at /interview', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterCanvas());
    expect(result.current.canvasVariant).toBe('interview');
    expect(result.current.route).toBe('interview');
    expect(result.current.mode).toBe('visualize');
    expect(result.current.problemFocused).toBe(false);
    // The console owns a clean path; live-session params are written later by
    // the collab layer in place.
    expect(window.location.pathname).toBe('/interview');
    expect(new URLSearchParams(window.location.search).get('focus')).toBeNull();
  });

  it('keeps the interview route in place when pending recording navigation is declined', () => {
    window.history.replaceState(null, '', '/interview');
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    const { result } = renderHook(() => useAppNavigation(null));
    setPendingRecordingRisk('test-recorder', true);

    let entered: unknown;
    act(() => {
      entered = result.current.enterLearn();
    });

    expect(confirm).toHaveBeenCalledOnce();
    // Reported, so an optimistic nav key can drop the selection it painted.
    expect(entered).toBe(false);
    expect(result.current.route).toBe('interview');
    expect(window.location.pathname).toBe('/interview');
    setPendingRecordingRisk('test-recorder', false);
    vi.unstubAllGlobals();
  });

  it('boots the interview canvas from a bare /interview URL', () => {
    window.history.replaceState(null, '', '/interview');
    const { result } = renderHook(() => useAppNavigation(null));
    expect(result.current.canvasVariant).toBe('interview');
    expect(result.current.route).toBe('interview');
    expect(result.current.mode).toBe('visualize');
    expect(result.current.problemFocused).toBe(false);
  });

  it('keeps live-session share params on the /interview path across a reload', () => {
    window.history.replaceState(null, '', '/interview?room=ROOM1234&sessionKind=interview');
    const { result } = renderHook(() =>
      useAppNavigation({ room: 'ROOM1234', sessionKind: 'interview' }),
    );
    expect(result.current.canvasVariant).toBe('interview');
    expect(result.current.route).toBe('interview');
  });

  it('boots into the interview variant from a canvas share with variant=interview', () => {
    // Invite/share links land on the studio path — share keys only apply there.
    window.history.replaceState(null, '', '/learn/studio');
    const { result } = renderHook(() =>
      useAppNavigation({ mode: 'visualize', focus: 'canvas', variant: 'interview' }),
    );
    expect(result.current.canvasVariant).toBe('interview');
    expect(result.current.route).toBe('workspace');
    expect(result.current.mode).toBe('visualize');
    expect(result.current.problemFocused).toBe(false);
  });

  it('boots into the interview variant from an interview invite (sessionKind hint)', () => {
    window.history.replaceState(null, '', '/learn/studio');
    const { result } = renderHook(() =>
      useAppNavigation({
        mode: 'visualize',
        focus: 'canvas',
        room: 'ROOM1234',
        sessionKind: 'interview',
        guestToken: 'tok_abc',
      }),
    );
    expect(result.current.canvasVariant).toBe('interview');
  });

  it('boots into the interview variant for a canvas share without explicit hints', () => {
    window.history.replaceState(null, '', '/learn/studio');
    const { result } = renderHook(() => useAppNavigation({ mode: 'visualize', focus: 'canvas' }));
    expect(result.current.canvasVariant).toBe('interview');
  });

  it('reopens a refreshed problem canvas on the canvas instead of the book', () => {
    window.history.replaceState(null, '', '/learn/studio');
    const item = staticCatalog.items.find((entry) => entry.kind === 'problem' && !entry.unlock)!;
    const { result } = renderHook(() =>
      useAppNavigation({ item: item.id, mode: 'visualize', focus: 'problem' }),
    );
    expect(result.current.mode).toBe('visualize');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe(item.id);
  });

  it('ignores interview hints when focus is not canvas', () => {
    const { result } = renderHook(() =>
      useAppNavigation({ focus: 'problem', variant: 'interview', sessionKind: 'interview' }),
    );
    expect(result.current.canvasVariant).toBe('plain');
  });

  it('keeps the active item and browser URL synchronized when paging problems', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=old-item&input=old&tab=quiz&theme=light&embed=1',
    );
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));

    const params = new URLSearchParams(window.location.search);
    expect(result.current.activeItemId).toBe('two-sum-sorted');
    expect(params.get('item')).toBe('two-sum-sorted');
    expect(params.has('focus')).toBe(false);
    expect(params.has('mode')).toBe(false);
    expect(params.get('theme')).toBe('light');
    expect(params.get('embed')).toBe('1');
    expect(params.has('input')).toBe(false);
    expect(params.has('tab')).toBe(false);
  });

  it('requests the memory-room intro when the focused problem is picked again', () => {
    const listener = vi.fn();
    window.addEventListener(REOPEN_MEMORY_ROOM_EVENT, listener);
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(listener).not.toHaveBeenCalled();

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(listener).toHaveBeenCalledOnce();
    expect((listener.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      itemId: 'two-sum-sorted',
    });

    listener.mockClear();
    act(() => result.current.enterStore());
    act(() => result.current.openProblem('two-sum-sorted'));
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(REOPEN_MEMORY_ROOM_EVENT, listener);
  });

  it('keeps the Run guided-typing feature when paging to the next problem', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=old-item&tab=run&drill=type&theme=dark',
    );
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted'));

    const params = new URLSearchParams(window.location.search);
    expect(params.get('item')).toBe('two-sum-sorted');
    expect(params.get('drill')).toBe('type');
    // Stage carry owns the spine tab; openProblem still drops tab from the URL.
    expect(params.has('tab')).toBe(false);
  });

  it('clears focused-item state when entering the browse workspace', () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum-sorted&focus=problem');
    const { result } = renderHook(() =>
      useAppNavigation({ item: 'two-sum-sorted', focus: 'problem' }),
    );

    act(() => result.current.enterWorkspace());

    const params = new URLSearchParams(window.location.search);
    expect(result.current.problemFocused).toBe(false);
    expect(result.current.hubPage).toBe('gallery');
    expect(params.get('page')).toBe('gallery');
    expect(params.has('item')).toBe(false);
    expect(params.has('focus')).toBe(false);
  });

  it('clears track browse when re-entering the library workspace', () => {
    window.history.replaceState(null, '', '/learn/studio?page=gallery&track=golang-tiny');
    const { result } = renderHook(() =>
      useAppNavigation({ page: 'gallery', trackId: 'golang-tiny' }),
    );

    expect(result.current.activeTrackId).toBe('golang-tiny');

    act(() => result.current.enterWorkspace());

    const params = new URLSearchParams(window.location.search);
    expect(result.current.activeTrackId).toBeNull();
    expect(result.current.activeCategoryId).toBeNull();
    expect(result.current.problemFocused).toBe(false);
    expect(result.current.hubPage).toBe('gallery');
    expect(params.get('page')).toBe('gallery');
    expect(params.has('track')).toBe(false);
  });

  it('returns to the library overview instead of the last in-gallery peek', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?page=gallery&track=data-structures&category=arrays#p/two-sum-sorted',
    );
    const { result } = renderHook(() =>
      useAppNavigation({
        page: 'gallery',
        trackId: 'data-structures',
        categoryId: 'arrays',
      }),
    );

    expect(result.current.activeTrackId).toBe('data-structures');
    expect(result.current.activeCategoryId).toBe('arrays');

    act(() => result.current.enterBrowse());

    const params = new URLSearchParams(window.location.search);
    expect(result.current.activeTrackId).toBeNull();
    expect(result.current.activeCategoryId).toBeNull();
    expect(result.current.hubPage).toBe('gallery');
    expect(window.location.pathname).toBe('/learn/studio');
    expect(params.get('page')).toBe('gallery');
    expect(params.has('track')).toBe(false);
    expect(params.has('category')).toBe(false);
    expect(window.location.hash).toBe('');
  });

  it('rejects unknown problem ids without changing navigation or Continue', () => {
    window.history.replaceState(null, '', '/learn');
    window.localStorage.setItem(LAST_ITEM_KEY, 'two-sum-sorted');
    const { result } = renderHook(() => useAppNavigation(null));
    const initialItemId = result.current.activeItemId;
    const initialUrl = window.location.href;

    act(() => result.current.openProblem('missing-problem'));
    act(() => result.current.enterProblemInMode('missing-problem', 'visualize'));

    expect(result.current.route).toBe('learn');
    expect(result.current.problemFocused).toBe(false);
    expect(result.current.activeItemId).toBe(initialItemId);
    expect(window.location.href).toBe(initialUrl);
    expect(window.localStorage.getItem(LAST_ITEM_KEY)).toBe('two-sum-sorted');
  });

  it('keeps source-less problems closed and exposes a dismissible notice', async () => {
    const id = 'two-sum-sorted';
    sourceGate.availability.set(id, 'unknown');
    sourceGate.resolved.set(id, false);
    armStageCarry('recall');
    const { result } = renderHook(() => useAppNavigation(null));
    const initialUrl = window.location.href;

    await act(async () => {
      result.current.openProblem(id);
      await Promise.resolve();
    });

    expect(result.current.route).toBe('home');
    expect(result.current.problemFocused).toBe(false);
    expect(getCarriedStage()).toBeNull();
    expect(window.location.href).toBe(initialUrl);
    expect(result.current.problemSourceNotice).toEqual({
      itemId: id,
      itemTitle: staticCatalog.getItem(id)!.title,
    });

    act(() => result.current.dismissProblemSourceNotice());
    expect(result.current.problemSourceNotice).toBeNull();
  });

  it('replaces a source-less deep link with its Library category and notice', async () => {
    const id = 'two-sum-sorted';
    sourceGate.availability.set(id, 'unknown');
    sourceGate.resolved.set(id, false);
    window.history.replaceState(null, '', `/learn/studio?item=${id}`);

    const { result } = renderHook(() => useAppNavigation({ item: id }));

    await waitFor(() => expect(result.current.problemFocused).toBe(false));
    const params = new URLSearchParams(window.location.search);
    expect(result.current.problemSourceNotice?.itemId).toBe(id);
    expect(result.current.hubPage).toBe('gallery');
    expect(params.get('item')).toBeNull();
    expect(params.get('track')).toBe('data-structures');
    expect(params.get('category')).toBe('arrays');
  });

  it('does not restore a source-less problem through browser history', async () => {
    const id = 'two-sum-sorted';
    sourceGate.availability.set(id, 'unknown');
    sourceGate.resolved.set(id, false);
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => {
      window.history.replaceState(null, '', `/learn/studio?item=${id}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() => expect(result.current.problemSourceNotice?.itemId).toBe(id));
    expect(result.current.problemFocused).toBe(false);
    expect(new URLSearchParams(window.location.search).get('item')).toBeNull();
  });

  it('sanitizes mismatched and category-only browse links', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?page=gallery&track=data-structures&category=sorting',
    );
    const first = renderHook(() =>
      useAppNavigation({
        page: 'gallery',
        trackId: 'data-structures',
        categoryId: 'sorting',
      }),
    );
    expect(first.result.current.activeTrackId).toBe('data-structures');
    expect(first.result.current.activeCategoryId).toBeNull();
    first.unmount();

    window.history.replaceState(null, '', '/learn/studio?page=gallery&category=arrays');
    const second = renderHook(() => useAppNavigation({ page: 'gallery', categoryId: 'arrays' }));
    expect(second.result.current.activeTrackId).toBeNull();
    expect(second.result.current.activeCategoryId).toBeNull();
  });

  it('clears Library filters when entering Plans', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterBrowse('algorithms', 'sorting'));
    expect(result.current.activeCategoryId).toBe('sorting');

    act(() => result.current.enterPlans());

    expect(result.current.route).toBe('plans');
    expect(result.current.hubPage).toBe('plans');
    expect(result.current.activeTrackId).toBeNull();
    expect(result.current.activeCategoryId).toBeNull();
  });

  it('keeps a plan-detail hash when enterPlans follows a cross-surface open', () => {
    window.history.replaceState(null, '', '/learn/studio');
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => {
      writePlansHash('plan-99');
      armKeepPlansHash();
      result.current.enterPlans();
    });
    expect(result.current.route).toBe('plans');
    expect(window.location.pathname).toBe('/learn/plans');
    expect(window.location.hash).toBe('#plan/plan-99');
  });

  it('returns from a plan run to that plan instead of the Library', () => {
    window.history.replaceState(null, '', '/learn/plans#plan/local-session');
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('two-sum-sorted', { stage: 'run' }));
    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.hash).toBe('#plan/local-session');

    act(() => result.current.backToBrowse());
    expect(result.current.route).toBe('plans');
    expect(result.current.problemFocused).toBe(false);
    expect(window.location.pathname).toBe('/learn/plans');
    expect(window.location.hash).toBe('#plan/local-session');
  });

  it('opens the Practice hub when enterPlans is a deliberate Practice navigation', () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-99');
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.enterPlans());
    expect(result.current.route).toBe('plans');
    expect(window.location.hash).toBe('');
  });

  it('lets canonical route paths override unrelated page query state', () => {
    window.history.replaceState(null, '', '/learn?page=plans');
    const learn = renderHook(() => useAppNavigation({ page: 'plans' }));
    expect(learn.result.current.route).toBe('learn');
    expect(learn.result.current.hubPage).toBe('dashboard');
    learn.unmount();

    window.history.replaceState(null, '', '/learn/plans?page=dashboard');
    const plans = renderHook(() => useAppNavigation({ page: 'dashboard' }));
    expect(plans.result.current.route).toBe('plans');
    expect(plans.result.current.hubPage).toBe('plans');
  });

  it('keeps a new Studio route when the previous page share state is stale', () => {
    window.history.replaceState(null, '', '/learn');
    const { result, rerender } = renderHook(
      ({ page }: { page: 'dashboard' | null }) => useAppNavigation(page ? { page } : null),
      { initialProps: { page: null as 'dashboard' | null } },
    );

    act(() => {
      window.history.pushState(null, '', '/learn/studio?page=gallery');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    rerender({ page: 'dashboard' });

    expect(window.location.pathname).toBe('/learn/studio');
    expect(result.current.route).toBe('workspace');
  });

  it('drops studio share state when entering a course map', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum-sorted&focus=problem&embed=1',
    );
    const { result } = renderHook(() =>
      useAppNavigation({ item: 'two-sum-sorted', focus: 'problem' }),
    );

    act(() => result.current.enterCourseMap('graphs'));

    expect(result.current.route).toBe('course');
    expect(window.location.pathname).toBe('/learn/map/graphs');
    expect(window.location.search).toBe('?embed=1');
  });

  it('opens Memory House rooms in the Memory hub as a reloadable learning route', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum-sorted&focus=problem&embed=1',
    );
    const { result } = renderHook(() =>
      useAppNavigation({ item: 'two-sum-sorted', focus: 'problem' }),
    );

    act(() => result.current.enterScenes());

    expect(result.current.route).toBe('learn-memory');
    expect(result.current.mode).toBe('learn');
    expect(result.current.problemFocused).toBe(false);
    expect(window.location.pathname).toBe('/learn/memory/rooms');
    expect(window.location.search).toBe('?embed=1');
  });

  it('writes tech selections as reloadable path segments', () => {
    window.history.replaceState(null, '', '/learn/tech?item=two-sum-sorted&embed=1');
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.enterTech('kubernetes basics'));

    expect(result.current.route).toBe('tech');
    expect(window.location.pathname).toBe('/learn/tech/kubernetes%20basics');
    expect(window.location.search).toBe('?embed=1');
    expect(window.location.hash).toBe('');
  });

  it('restores learn mode on popstate for mode-less problem share URLs', () => {
    window.history.replaceState(null, '', '/learn');
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.openProblem('binary-search'));
    act(() => result.current.openProblem('two-sum-sorted'));
    expect(result.current.activeItemId).toBe('two-sum-sorted');
    // Canonical studio URLs omit mode=learn.
    expect(new URLSearchParams(window.location.search).has('mode')).toBe(false);

    act(() => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.activeItemId).toBe('binary-search');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.mode).toBe('learn');
  });

  it('restores an atomic browse selection across Back and Forward', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?page=gallery&track=data-structures&category=arrays',
    );
    const { result } = renderHook(() =>
      useAppNavigation({
        page: 'gallery',
        trackId: 'data-structures',
        categoryId: 'arrays',
      }),
    );

    act(() => result.current.openProblem('two-sum-sorted'));
    act(() => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.activeTrackId).toBe('data-structures');
    expect(result.current.activeCategoryId).toBe('arrays');

    act(() => {
      window.history.forward();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeTrackId).toBeNull();
    expect(result.current.activeCategoryId).toBeNull();

    act(() => result.current.backToBrowse());
    const params = new URLSearchParams(window.location.search);
    expect(params.get('track')).toBe('data-structures');
    expect(params.get('category')).toBe('arrays');
  });

  it('keeps restored app URLs on the current origin', () => {
    const { result } = renderHook(() => useAppNavigation(null));
    const push = vi.spyOn(window.history, 'pushState');

    act(() => result.current.navigateToAppUrl('/\\evil.example/learn'));
    expect(push).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/home');

    act(() => result.current.navigateToAppUrl('/learn'));
    expect(window.location.pathname).toBe('/learn');
    expect(result.current.route).toBe('learn');
    push.mockRestore();
  });

  it('stacks browser history across navigations and restores on popstate', () => {
    window.history.replaceState(null, '', '/home');
    const { result } = renderHook(() => useAppNavigation(null));

    act(() => result.current.enterLearn());
    expect(result.current.route).toBe('learn');
    expect(window.location.pathname).toBe('/learn');

    act(() => result.current.openProblem('two-sum-sorted'));
    expect(result.current.route).toBe('workspace');
    expect(result.current.problemFocused).toBe(true);
    expect(result.current.activeItemId).toBe('two-sum-sorted');
    expect(window.location.pathname).toBe('/learn/studio');

    act(() => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.route).toBe('learn');
    expect(result.current.problemFocused).toBe(false);
    expect(window.location.pathname).toBe('/learn');

    act(() => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.route).toBe('home');
    expect(window.location.pathname).toBe('/home');

    act(() => {
      window.history.forward();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.route).toBe('learn');
    expect(window.location.pathname).toBe('/learn');
  });

  it('opens an explicitly staged review card directly in a clean Run workspace', () => {
    const runtime = createAppRuntime();
    setLiveCatalog(staticCatalog, 'static', runtime);
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(RuntimeProvider, { runtime, children });
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=old-item&tab=run&drill=puzzle&theme=dark',
    );
    const { result } = renderHook(() => useAppNavigation(null), { wrapper });

    act(() => result.current.openProblem('two-sum-sorted', { stage: 'run' }));

    const params = new URLSearchParams(window.location.search);
    expect(params.get('item')).toBe('two-sum-sorted');
    expect(params.get('tab')).toBe('run');
    expect(params.has('drill')).toBe(false);
    expect(getCarriedStage(runtime)).toBe('run');
  });
});
