/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';

const openProblem = vi.fn();
const toggleComplete = vi.hoisted(() => vi.fn());
const planState = vi.hoisted(() => ({ isRunning: false }));
const carryCurrentStage = vi.hoisted(() => vi.fn());
const getBrowseItemsForCategory = vi.hoisted(() => vi.fn());
const getCategoriesForTrack = vi.hoisted(() => vi.fn());
const pagerState = vi.hoisted(() => ({
  prev: { id: 'prev-item', title: 'Prev' } as { id: string; title: string } | undefined,
  next: { id: 'next-item', title: 'Next' } as { id: string; title: string } | undefined,
  index: 3 as number | undefined,
  total: 5,
}));

const catalog = {
  items: [
    { id: 'first-item', title: 'First', pluginId: 'first-item' },
    { id: 'prev-item', title: 'Prev', pluginId: 'prev-item' },
    { id: 'two-sum', title: 'Current', pluginId: 'two-sum' },
    { id: 'next-item', title: 'Next', pluginId: 'next-item' },
    { id: 'last-item', title: 'Last', pluginId: 'last-item' },
    { id: 'lesson-a', title: 'Lesson A', kind: 'reading' },
    { id: 'lesson-b', title: 'Lesson B', kind: 'reading' },
    { id: 'lesson-c', title: 'Lesson C', kind: 'reading' },
  ],
  requiredItems: [
    { id: 'lesson-a', title: 'Lesson A', kind: 'reading' },
    { id: 'lesson-b', title: 'Lesson B', kind: 'reading' },
    { id: 'lesson-c', title: 'Lesson C', kind: 'reading' },
  ],
  getItem: (id: string) => catalog.items.find((item) => item.id === id),
  breadcrumb: (itemId: string) => {
    if (!itemId.startsWith('lesson-')) return {};
    return {
      course: {
        id: 'golang-tiny',
        topics: [{ id: 't1', items: [{ id: 'lesson-a' }, { id: 'lesson-b' }, { id: 'lesson-c' }] }],
      },
      item: { id: itemId, title: 'Lesson', kind: 'reading' },
    };
  },
  adjacent: (itemId?: string) => {
    if (itemId?.startsWith('lesson-')) return { total: 5 };
    return { ...pagerState };
  },
  curriculumAdjacent: () => ({ total: 3 }),
};

const workspaceState = vi.hoisted(() => ({
  activeItemId: 'two-sum',
  activeTrackId: null as string | null,
  activeCategoryId: null as string | null,
}));

vi.mock('@/store/workspace', () => {
  // Built per call: the mock factory is hoisted above the mocks it closes over.
  const workspace = () => ({ ...workspaceState, openProblem });
  return {
    useWorkspace: workspace,
    useWorkspaceNavigation: workspace,
    useWorkspaceChrome: workspace,
    useWorkspaceAppearance: workspace,
  };
});

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  // Only the run slice may be read here — a whole-plan read would re-render
  // this chrome on every completion toggle and save.
  usePlan: () => {
    throw new Error('read usePlanRunState(), not the whole plan context');
  },
  usePlanRunState: () => ({ isRunning: planState.isRunning }),
  usePlanActions: () => ({ toggleComplete }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () => ({ locked: false }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog }),
}));

const categoryIdForItem = vi.hoisted(() => vi.fn());
vi.mock('@/content/browse', () => ({
  getBrowseItemsForCategory,
  categoryIdForItem,
}));

vi.mock('@/content/taxonomy', () => ({
  getCategoriesForTrack,
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage,
}));

import {
  pagerFillPercent,
  ProblemPager,
  ProblemPagerKeys,
  useProblemPagerKeys,
} from './ProblemPager';
import { openAdjacent } from '@/hooks/useProblemPager';
import {
  clearGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import {
  publishPlanScope,
  registerPlanRunStepper,
  resetPlanRunningForTests,
} from '@/store/study/planRunSignal';

describe('ProblemPager plan-run gating', () => {
  beforeEach(() => {
    openProblem.mockReset();
    carryCurrentStage.mockReset();
    planState.isRunning = false;
    workspaceState.activeItemId = 'two-sum';
    workspaceState.activeTrackId = null;
    workspaceState.activeCategoryId = null;
    getBrowseItemsForCategory.mockReset();
    getCategoriesForTrack.mockReset();
    categoryIdForItem.mockReset();
    pagerState.prev = { id: 'prev-item', title: 'Prev' };
    pagerState.next = { id: 'next-item', title: 'Next' };
    pagerState.index = 3;
    pagerState.total = 5;
  });

  it('renders course lesson pagination when the focused item is a reading', () => {
    workspaceState.activeItemId = 'lesson-b';
    render(<ProblemPager />);
    const pager = screen.getByLabelText('Lesson pagination');
    expect(pager.textContent).toContain('2');
    expect(pager.textContent).toContain('3');
    fireEvent.click(screen.getByRole('button', { name: 'Next: Lesson C (→)' }));
    expect(openProblem).toHaveBeenCalledWith('lesson-c');
  });

  it('renders catalog pagination when not running a plan', () => {
    render(<ProblemPager />);
    const pager = screen.getByLabelText('Problem pagination');
    expect(pager.textContent?.replace(/\s+/g, '')).toContain('3of5');
    expect(pager.querySelector('.studio-command__pager-folio')).toBeTruthy();
    expect(
      pager.querySelector('.studio-command__pager-rail-fill')?.getAttribute('style'),
    ).toContain('width: 60%');
  });

  it('maps catalog place to a ribbon fill', () => {
    expect(pagerFillPercent(1, 11)).toBeCloseTo(100 / 11);
    expect(pagerFillPercent(11, 11)).toBe(100);
    expect(pagerFillPercent(0, 5)).toBe(0);
    expect(pagerFillPercent(3, 0)).toBe(0);
  });

  it('portals pager tooltips onto document.body so masthead chrome cannot bury them', () => {
    vi.useFakeTimers();
    render(<ProblemPager />);
    const next = screen.getByRole('button', { name: 'Next: Next (→)' });
    const wrap = next.closest('.design-tooltip');
    expect(wrap).toBeTruthy();
    fireEvent.mouseEnter(wrap!);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const bubble = document.body.querySelector('.design-tooltip__bubble--portal');
    expect(bubble?.textContent).toBe('Next: Next (→)');
    expect(bubble?.parentElement).toBe(document.body);
    expect(wrap?.contains(bubble)).toBe(false);
    vi.useRealTimers();
  });

  it('limits problem pagination to the active gallery category', () => {
    workspaceState.activeTrackId = 'data-structures';
    workspaceState.activeCategoryId = 'arrays';
    getBrowseItemsForCategory.mockReturnValue([
      catalog.items[1],
      catalog.items[2],
      catalog.items[3],
    ]);

    render(<ProblemPager />);

    expect(screen.getByLabelText('Problem pagination').textContent?.replace(/\s+/g, '')).toContain(
      '2of3',
    );
    expect(screen.getByRole('button', { name: 'First problem: Prev' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Last problem: Next' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next: Next (→)' }));
    expect(openProblem).toHaveBeenCalledWith('next-item');
  });

  it('falls back to the item’s own category when the browse scope does not hold it', () => {
    // Browsed Arrays, then opened a Backtracking problem from search: ←/→ walk
    // Backtracking, not the whole catalog.
    workspaceState.activeTrackId = 'algorithms';
    workspaceState.activeCategoryId = 'arrays';
    getBrowseItemsForCategory.mockImplementation((categoryId: string) =>
      categoryId === 'arrays'
        ? [catalog.items[0]]
        : categoryId === 'backtracking'
          ? [catalog.items[1], catalog.items[2], catalog.items[3]]
          : [],
    );
    categoryIdForItem.mockReturnValue('backtracking');
    (catalog as { courses?: unknown[] }).courses = [{ id: 'backtracking' }];
    try {
      render(<ProblemPager />);
      expect(
        screen.getByLabelText('Problem pagination').textContent?.replace(/\s+/g, ''),
      ).toContain('2of3');
      expect(screen.getByRole('button', { name: 'First problem: Prev' })).toBeTruthy();
    } finally {
      delete (catalog as { courses?: unknown[] }).courses;
    }
  });

  it('limits pagination to the active gallery track and removes category duplicates', () => {
    workspaceState.activeTrackId = 'algorithm-patterns';
    getCategoriesForTrack.mockReturnValue([{ id: 'left' }, { id: 'right' }]);
    getBrowseItemsForCategory.mockImplementation((categoryId: string) =>
      categoryId === 'left'
        ? [catalog.items[0], catalog.items[1], catalog.items[2]]
        : [catalog.items[2], catalog.items[3]],
    );

    render(<ProblemPager />);

    expect(screen.getByLabelText('Problem pagination').textContent?.replace(/\s+/g, '')).toContain(
      '3of4',
    );
    expect(screen.getByRole('button', { name: 'First problem: First' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Last problem: Next' })).toBeTruthy();
  });

  it('opens the neighbor on the click turn so a hydrate burst cannot starve it', () => {
    const navigate = vi.fn();
    openAdjacent({ id: 'next-item' }, navigate, 'next');
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('next-item');
    expect(carryCurrentStage).toHaveBeenCalledOnce();
  });

  it('opens first, previous, next, and last items from the pager', () => {
    render(<ProblemPager />);

    fireEvent.click(screen.getByRole('button', { name: 'First problem: First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous: Prev (←)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: Next (→)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Last problem: Last' }));

    expect(openProblem.mock.calls).toEqual([
      ['first-item'],
      ['prev-item'],
      ['next-item'],
      ['last-item'],
    ]);
    expect(carryCurrentStage).toHaveBeenCalledTimes(4);
  });

  const ariaDisabled = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

  it('disables first and previous controls at the beginning', () => {
    pagerState.prev = undefined;
    pagerState.index = 1;
    render(<ProblemPager />);

    expect(ariaDisabled('Already at first problem')).toBe(true);
    expect(ariaDisabled('No previous problem')).toBe(true);
    expect(ariaDisabled('Next: Next (→)')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'No previous problem' }));
    expect(openProblem).not.toHaveBeenCalled();
  });

  it('disables next and last controls at the end', () => {
    pagerState.next = undefined;
    pagerState.index = 5;
    render(<ProblemPager />);

    expect(ariaDisabled('No next problem')).toBe(true);
    expect(ariaDisabled('Already at last problem')).toBe(true);
    expect(ariaDisabled('Previous: Prev (←)')).toBe(false);
  });

  it('keeps keyboard focus on Next when it steps onto the last problem', () => {
    const view = render(<ProblemPager />);
    const next = screen.getByRole('button', { name: 'Next: Next (→)' });
    next.focus();
    fireEvent.click(next);
    expect(openProblem).toHaveBeenCalledWith('next-item');

    // The opened problem is the last one: Next turns off under the focus.
    workspaceState.activeItemId = 'next-item';
    pagerState.prev = { id: 'two-sum', title: 'Current' };
    pagerState.next = undefined;
    pagerState.index = 5;
    view.rerender(<ProblemPager />);
    const atEnd = screen.getByRole('button', { name: 'No next problem' });
    expect(atEnd).toBe(next);
    expect(atEnd.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(next);
  });

  it('hides catalog pagination while a plan is running', () => {
    planState.isRunning = true;
    render(<ProblemPager />);
    expect(screen.queryByLabelText('Problem pagination')).toBeNull();
  });

  it('steps a running plan with ← / → instead of opening beside the run', () => {
    const step = vi.fn();
    act(() => {
      publishPlanScope({
        planId: 'plan-1',
        title: 'Graphs week',
        itemIds: ['prev-item', 'two-sum', 'next-item'],
        completed: new Set(),
        running: true,
        runnerIndex: 1,
      });
      registerPlanRunStepper(step);
    });
    renderHook(() => useProblemPagerKeys());

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    });
    expect(step).toHaveBeenLastCalledWith(2);
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
    });
    expect(step).toHaveBeenLastCalledWith(0);
    expect(openProblem).not.toHaveBeenCalled();
    act(() => resetPlanRunningForTests());
  });

  it('binds ← / → and [ ] keys when not running a plan', () => {
    renderHook(() => useProblemPagerKeys());

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    });
    expect(openProblem).toHaveBeenCalledWith('next-item');

    openProblem.mockReset();
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
    });
    expect(openProblem).toHaveBeenCalledWith('prev-item');

    openProblem.mockReset();
    act(() => {
      fireEvent.keyDown(window, { key: ']' });
    });
    expect(openProblem).toHaveBeenCalledWith('next-item');

    openProblem.mockReset();
    act(() => {
      fireEvent.keyDown(window, { key: '[' });
    });
    expect(openProblem).toHaveBeenCalledWith('prev-item');
  });

  it('leaves ← / → to an open modal and to roving widgets', () => {
    renderHook(() => useProblemPagerKeys());
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    const choice = document.createElement('button');
    modal.append(choice);
    document.body.append(modal);
    act(() => {
      fireEvent.keyDown(choice, { key: 'ArrowRight' });
      fireEvent.keyDown(choice, { key: ']' });
    });
    expect(openProblem).not.toHaveBeenCalled();
    modal.remove();

    const tabs = document.createElement('div');
    tabs.setAttribute('role', 'tablist');
    const tab = document.createElement('button');
    tabs.append(tab);
    document.body.append(tabs);
    act(() => {
      fireEvent.keyDown(tab, { key: 'ArrowLeft' });
    });
    expect(openProblem).not.toHaveBeenCalled();
    tabs.remove();
  });

  it('leaves ← / → to a focused wide code block and ignores a held key', () => {
    renderHook(() => useProblemPagerKeys());
    const pre = document.createElement('pre');
    pre.tabIndex = 0;
    pre.style.overflowX = 'auto';
    Object.defineProperty(pre, 'scrollWidth', { configurable: true, value: 1200 });
    Object.defineProperty(pre, 'clientWidth', { configurable: true, value: 400 });
    document.body.append(pre);
    act(() => {
      fireEvent.keyDown(pre, { key: 'ArrowRight' });
    });
    expect(openProblem).not.toHaveBeenCalled();
    pre.remove();

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true });
    });
    expect(openProblem).not.toHaveBeenCalled();
  });

  it('mounts pager keybinds without rendering on-screen controls', () => {
    const { container } = render(<ProblemPagerKeys />);
    expect(container.firstChild).toBeNull();
  });

  it('synchronizes problem pagination with active gallery session sequence', () => {
    recordGalleryPagerSession({
      itemIds: ['first-item', 'two-sum', 'last-item'],
      filterDescription: 'Easy',
    });
    workspaceState.activeItemId = 'two-sum';
    render(<ProblemPager />);
    const pager = screen.getByLabelText('Problem pagination');
    expect(pager.textContent?.replace(/\s+/g, '')).toContain('2of3');
    expect(pager.textContent).toContain('Library');

    fireEvent.click(screen.getByRole('button', { name: 'Next: Last (→)' }));
    expect(openProblem).toHaveBeenCalledWith('last-item');
    clearGalleryPagerSession();
  });

  describe('practice set scope', () => {
    beforeEach(() => {
      toggleComplete.mockReset();
      act(() => resetPlanRunningForTests());
      recordGalleryPagerSession({
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['first-item', 'two-sum', 'last-item'],
        filterDescription: 'Graphs week',
      });
    });

    it('pages only the practice set and says so', () => {
      render(<ProblemPager />);
      const pager = screen.getByLabelText('Problem pagination');
      expect(pager.textContent?.replace(/\s+/g, '')).toContain('2of3');
      expect(pager.textContent).toContain('Practice');
      expect(pager.textContent).not.toContain('Library');

      fireEvent.click(screen.getByRole('button', { name: 'Next: Last (→)' }));
      expect(openProblem).toHaveBeenLastCalledWith('last-item');
      fireEvent.click(screen.getByRole('button', { name: 'Previous: First (←)' }));
      expect(openProblem).toHaveBeenLastCalledWith('first-item');
      clearGalleryPagerSession();
    });

    it('keeps ← / → inside the set even where the catalog would continue', () => {
      workspaceState.activeItemId = 'last-item';
      renderHook(() => useProblemPagerKeys());
      act(() => {
        fireEvent.keyDown(window, { key: 'ArrowRight' });
      });
      expect(openProblem).not.toHaveBeenCalled();
      act(() => {
        fireEvent.keyDown(window, { key: 'ArrowLeft' });
      });
      expect(openProblem).toHaveBeenLastCalledWith('two-sum');
      clearGalleryPagerSession();
    });

    it('opens the set navigator from the folio', () => {
      render(<ProblemPager />);
      const folio = screen.getByRole('button', { name: /Practice set Graphs week, 2 of 3/ });
      expect(folio.getAttribute('aria-expanded')).toBe('false');
      expect(folio.getAttribute('aria-haspopup')).toBe('dialog');
      clearGalleryPagerSession();
    });

    it('ticks the problem done in its loaded plan', () => {
      act(() =>
        publishPlanScope({
          planId: 'plan-1',
          title: 'Graphs week',
          itemIds: ['first-item', 'two-sum', 'last-item'],
          completed: new Set(),
          running: false,
          runnerIndex: 0,
        }),
      );
      render(<ProblemPager />);
      const toggle = screen.getByRole('button', { name: 'Mark Current done in Graphs week' });
      expect(toggle.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(toggle);
      expect(toggleComplete).toHaveBeenCalledWith('two-sum');
      act(() =>
        publishPlanScope({
          planId: 'plan-1',
          title: 'Graphs week',
          itemIds: ['first-item', 'two-sum', 'last-item'],
          completed: new Set(['two-sum']),
          running: false,
          runnerIndex: 0,
        }),
      );
      expect(
        screen
          .getByRole('button', { name: 'Mark Current not done in Graphs week' })
          .getAttribute('aria-pressed'),
      ).toBe('true');
      act(() => resetPlanRunningForTests());
      clearGalleryPagerSession();
    });

    it('hides the done toggle when the set’s plan is not loaded', () => {
      render(<ProblemPager />);
      expect(screen.queryByRole('button', { name: /Mark Current done/ })).toBeNull();
      clearGalleryPagerSession();
    });

    it('skips problems already done when "Skip done" is on', () => {
      act(() =>
        publishPlanScope({
          planId: 'plan-1',
          title: 'Graphs week',
          itemIds: ['first-item', 'two-sum', 'last-item'],
          completed: new Set(['first-item']),
          running: false,
          runnerIndex: 0,
        }),
      );
      recordGalleryPagerSession({
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['first-item', 'two-sum', 'last-item'],
        filterDescription: 'Graphs week',
        todoOnly: true,
      });
      render(<ProblemPager />);
      const pager = screen.getByLabelText('Problem pagination');
      expect(pager.textContent?.replace(/\s+/g, '')).toContain('1of2');
      expect(
        screen.getByRole('button', { name: 'No previous problem' }).getAttribute('aria-disabled'),
      ).toBe('true');
      act(() => resetPlanRunningForTests());
      clearGalleryPagerSession();
    });

    it('ticks the plan’s own id when the plan stores an alias of the open problem', () => {
      act(() =>
        publishPlanScope({
          planId: 'plan-1',
          title: 'Graphs week',
          itemIds: ['first-item', 'two-sum', 'last-item'],
          planItemIds: ['first-item', 'legacy-two-sum', 'last-item'],
          completed: new Set(),
          running: false,
          runnerIndex: 0,
        }),
      );
      render(<ProblemPager />);
      fireEvent.click(screen.getByRole('button', { name: 'Mark Current done in Graphs week' }));
      expect(toggleComplete).toHaveBeenCalledWith('legacy-two-sum');
      act(() => resetPlanRunningForTests());
      clearGalleryPagerSession();
    });

    it('re-resolves "Skip done" paging when a tick lands', () => {
      const scope = (completed: string[]) => ({
        planId: 'plan-1',
        title: 'Graphs week',
        itemIds: ['first-item', 'two-sum', 'last-item'],
        completed: new Set(completed),
        running: false,
        runnerIndex: 0,
      });
      act(() => publishPlanScope(scope([])));
      recordGalleryPagerSession({
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['first-item', 'two-sum', 'last-item'],
        filterDescription: 'Graphs week',
        todoOnly: true,
      });
      render(<ProblemPager />);
      expect(
        screen.getByLabelText('Problem pagination').textContent?.replace(/\s+/g, ''),
      ).toContain('2of3');
      act(() => publishPlanScope(scope(['last-item'])));
      expect(
        screen.getByLabelText('Problem pagination').textContent?.replace(/\s+/g, ''),
      ).toContain('2of2');
      act(() => resetPlanRunningForTests());
      clearGalleryPagerSession();
    });

    it('says "to do" only while the skip can really apply', () => {
      recordGalleryPagerSession({
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['first-item', 'two-sum', 'last-item'],
        filterDescription: 'Graphs week',
        todoOnly: true,
      });
      render(<ProblemPager />);
      expect(
        screen.getByRole('button', { name: /Practice set Graphs week, 2 of 3\./ }),
      ).toBeTruthy();
      clearGalleryPagerSession();
    });

    it('leaves ← / → to a panel that opts out of pager keys', () => {
      renderHook(() => useProblemPagerKeys());
      const panel = document.createElement('div');
      panel.setAttribute('data-pager-keys-off', '');
      const control = document.createElement('button');
      panel.append(control);
      document.body.append(panel);
      act(() => {
        fireEvent.keyDown(control, { key: 'ArrowRight' });
      });
      expect(openProblem).not.toHaveBeenCalled();
      panel.remove();
      clearGalleryPagerSession();
    });
  });
});
