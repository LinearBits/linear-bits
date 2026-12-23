/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';

const planState = vi.hoisted(() => ({ isRunning: false }));

const browseState = vi.hoisted(() => ({
  crumb: { track: null, category: null } as {
    track: { title: string } | null;
    category: { title: string } | null;
  },
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  // Only the run slice may be read here — a whole-plan read would re-render
  // this chrome on every completion toggle and save.
  usePlan: () => {
    throw new Error('read usePlanRunState(), not the whole plan context');
  },
  usePlanRunState: () => ({ isRunning: planState.isRunning }),
}));

const { enterMobile, isMobileMock } = vi.hoisted(() => ({
  enterMobile: vi.fn(),
  isMobileMock: { value: false },
}));

vi.mock('@/store/workspace', () => {
  const workspace = {
    activeItemId: 'two-sum',
    activeCategoryId: 'arrays',
    openProblem: vi.fn(),
    backToBrowse: vi.fn(),
    enterMobile,
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

vi.mock('@/lib/utils/useMediaQuery', () => ({
  useIsMobile: () => isMobileMock.value,
}));

const canvasStaticState = vi.hoisted(() => ({
  item: {
    id: 'two-sum',
    title: 'Two sum',
    difficulty: 'medium',
    pluginId: undefined as string | undefined,
  },
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({
    item: canvasStaticState.item,
  }),
  Chip: ({ children }: { children: string }) => <span>{children}</span>,
  difficultyTone: () => 'default',
}));

vi.mock('@/shell/VariantSwitcher', () => ({
  VariantSwitcher: (props: {
    surface?: string;
    activeId: string;
    onSelect: (id: string) => void;
  }) => (
    <div data-testid="variant-switcher" data-surface={props.surface} data-active={props.activeId}>
      <button tabIndex={0} onClick={() => props.onSelect('variant-2')}>
        Switch Variant
      </button>
    </div>
  ),
}));

vi.mock('@/content/browse', () => ({
  browseBreadcrumbForItem: () => browseState.crumb,
  getSiblingItems: () => [
    { id: 'two-sum', title: 'Two sum' },
    { id: 'three-sum', title: 'Three sum' },
  ],
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
}));

const pagerScope = vi.hoisted(() => ({
  items: undefined as Array<{ id: string; title: string }> | undefined,
}));
vi.mock('@/store/study/pagerItems', () => ({
  pagerItemsForItem: () => pagerScope.items,
  usePagerScopeDeps: () => [],
}));
const { openAdjacent } = vi.hoisted(() => ({ openAdjacent: vi.fn() }));
vi.mock('@/hooks/useProblemPager', () => ({ openAdjacent }));

import { ProblemSurfaceBar } from './ProblemSurfaceBar';
import { AnimationVariantContext } from '@/shell/animationVariantContext';

function revealTooltip(control: Element): HTMLElement {
  const wrapper = control.closest('.design-tooltip');
  expect(wrapper).toBeTruthy();
  fireEvent.mouseEnter(wrapper!);
  act(() => vi.advanceTimersByTime(300));
  return screen.getByRole('tooltip', { hidden: true });
}

describe('ProblemSurfaceBar plan-run gating', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    setLiveCatalog(staticCatalog, 'static');
    planState.isRunning = false;
    browseState.crumb = { track: null, category: null };
    pagerScope.items = undefined;
    canvasStaticState.item.pluginId = undefined;
    openAdjacent.mockClear();
    enterMobile.mockClear();
    isMobileMock.value = false;
  });

  it('pages through the Practice set the arrow keys step, not the category', () => {
    pagerScope.items = [
      { id: 'three-sum', title: 'Three sum' },
      { id: 'two-sum', title: 'Two sum' },
      { id: 'four-sum', title: 'Four sum' },
    ];
    render(<ProblemSurfaceBar />);
    expect(screen.getByText('2/3')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next problem (→)'));
    expect(openAdjacent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'four-sum' }),
      expect.any(Function),
      'next',
    );
  });

  it('keeps a focused Next focusable but inert on the last problem', () => {
    pagerScope.items = [
      { id: 'three-sum', title: 'Three sum' },
      { id: 'two-sum', title: 'Two sum' },
    ];
    render(<ProblemSurfaceBar />);
    const next = screen.getByLabelText('Next problem (→)');
    // `disabled` would drop the keyboard focus to <body> as Next turns off.
    expect(next.hasAttribute('disabled')).toBe(false);
    expect(next.getAttribute('aria-disabled')).toBe('true');
    next.focus();
    fireEvent.click(next);
    expect(openAdjacent).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(next);
    expect(screen.getByLabelText('Previous problem (←)').hasAttribute('aria-disabled')).toBe(false);
  });

  it('shows sibling pagination when not running a plan', () => {
    render(<ProblemSurfaceBar />);
    const prev = screen.getByLabelText('Previous problem (←)');
    expect(prev).toBeTruthy();
    expect(screen.getByLabelText('Next problem (→)')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
  });

  it('hints the pager shortcuts via design tooltips, not native title=', () => {
    vi.useFakeTimers();
    render(<ProblemSurfaceBar />);
    const previous = screen.getByLabelText('Previous problem (←)');
    const next = screen.getByLabelText('Next problem (→)');
    expect(previous.getAttribute('title')).toBeNull();
    expect(revealTooltip(previous).textContent).toBe('Previous problem (←)');
    fireEvent.mouseLeave(previous.closest('.design-tooltip')!);
    expect(revealTooltip(next).textContent).toBe('Next problem (→)');
  });

  it('keeps tooltip bubbles out of the accessibility tree', () => {
    vi.useFakeTimers();
    render(<ProblemSurfaceBar />);
    expect(screen.queryAllByRole('tooltip')).toHaveLength(0);
    const bubble = revealTooltip(screen.getByLabelText('Previous problem (←)'));
    expect(screen.queryAllByRole('tooltip')).toHaveLength(0);
    expect(bubble.getAttribute('aria-hidden')).toBe('true');
  });

  it('hints the breadcrumb action via a design tooltip, not native title=', () => {
    vi.useFakeTimers();
    browseState.crumb = { track: { title: 'Arrays' }, category: { title: 'Two pointers' } };
    render(<ProblemSurfaceBar />);
    const crumb = screen.getByText('Arrays › Two pointers');
    expect(crumb.getAttribute('title')).toBeNull();
    expect(crumb.getAttribute('aria-label')).toBe('Back to browse: Arrays › Two pointers');
    expect(revealTooltip(crumb).textContent).toBe('Back to browse');
  });

  it('hides pagination while a plan is running', () => {
    planState.isRunning = true;
    render(<ProblemSurfaceBar />);
    expect(screen.queryByLabelText('Previous problem (←)')).toBeNull();
    expect(screen.queryByLabelText('Next problem (→)')).toBeNull();
    expect(screen.queryByLabelText('Previous in plan (p)')).toBeNull();
    expect(screen.queryByText(/plan/)).toBeNull();
  });

  it('renders animation variant switcher in header bar when variants exist', async () => {
    canvasStaticState.item = {
      id: 'two-sum',
      title: 'Two sum',
      difficulty: 'medium',
      pluginId: 'prep-arrays-two-sum',
    };
    const onSelect = vi.fn();
    render(
      <AnimationVariantContext.Provider
        value={{ activeAnimationId: 'prep-arrays-two-sum', onSelectAnimation: onSelect }}
      >
        <ProblemSurfaceBar />
      </AnimationVariantContext.Provider>,
    );

    const switcher = await screen.findByTestId('variant-switcher');
    expect(switcher).toBeTruthy();
    expect(switcher.getAttribute('data-surface')).toBe('bar');
    expect(switcher.getAttribute('data-active')).toBe('prep-arrays-two-sum');

    fireEvent.click(screen.getByText('Switch Variant'));
    expect(onSelect).toHaveBeenCalledWith('variant-2');
  });

  it('collapses secondary controls into an action overflow menu on mobile screens', () => {
    isMobileMock.value = true;
    render(<ProblemSurfaceBar />);

    const moreBtn = screen.getByRole('button', { name: 'More actions' });
    expect(moreBtn).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Problem actions' })).toBeNull();

    fireEvent.click(moreBtn);
    const menu = screen.getByRole('group', { name: 'Problem actions' });
    expect(menu).toBeTruthy();

    const swipeDeckBtn = screen.getByRole('button', { name: 'Practice in Swipe Deck' });
    expect(swipeDeckBtn).toBeTruthy();

    fireEvent.click(swipeDeckBtn);
    expect(enterMobile).toHaveBeenCalledWith('arrays', 'two-sum');
    expect(screen.queryByRole('group', { name: 'Problem actions' })).toBeNull();
  });

  it('closes the mobile actions and restores focus on Escape', () => {
    isMobileMock.value = true;
    render(<ProblemSurfaceBar />);

    const moreBtn = screen.getByRole('button', { name: 'More actions' });
    fireEvent.click(moreBtn);
    const actions = screen.getByRole('group', { name: 'Problem actions' });
    expect(actions).toBeTruthy();
    screen.getByRole('button', { name: 'Practice in Swipe Deck' }).focus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Problem actions' })).toBeNull();
    expect(document.activeElement).toBe(moreBtn);
  });
});
