/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { getItemsForCategory } from '@/content/browse';
import { getLiveCatalog, setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog as catalog } from '@/content/staticCatalog';
import {
  recordBookTurn,
  __resetBookOverviewStateForTests,
  __setCachedSpreadForTests,
} from '@/surfaces/learning/book';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { ProblemOverviewBody } from './ProblemOverviewBody';

const mocks = vi.hoisted(() => ({
  useCanvasStatic: vi.fn(),
  captureBookSpread: vi.fn(),
  prefersReducedMotion: vi.fn(() => false),
  waitForPaint: vi.fn(async (): Promise<void> => undefined),
  isTextOnlyCourse: vi.fn(() => false),
}));

// The masthead's memory-room button now follows the problem's own access, so an
// open item would fetch its room on render. These tests are not about rooms —
// hold the payload idle, which is the state they were written against.
// The book masthead carries the orbit trigger, whose first read is a network
// call this harness forbids. These tests are about the overview, not reactions.
vi.mock('@/shell/config/loadProblemVerifications', () => ({
  ensureProblemVerificationsLoaded: () => undefined,
}));
vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasStatic: mocks.useCanvasStatic,
    useCanvasActions: () => ({
      openPatternLesson: vi.fn(),
    }),
    Chip: ({ children }: { children: ReactNode }) => <span>{children}</span>,
    difficultyTone: () => 'default',
  };
});

vi.mock('./NodeTagChip', () => ({
  NodeTagChip: ({ id }: { id: string }) => <span>{id}</span>,
}));

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({ brief: null }),
}));

vi.mock('@/store/user-prefs/bookAppearancePrefs', async () => {
  const actual = await vi.importActual<typeof import('@/store/user-prefs/bookAppearancePrefs')>(
    '@/store/user-prefs/bookAppearancePrefs',
  );
  return {
    ...actual,
    useBookAppearancePrefs: () => [{ theme: 'white', typeSize: 2 }, vi.fn()],
  };
});

vi.mock('@/lib/canvas/conceptCourse', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/canvas/conceptCourse')>();
  return {
    ...actual,
    isTextOnlyCourse: () => mocks.isTextOnlyCourse(),
  };
});

vi.mock('@/surfaces/learning/learn/premium/lockedAffordances', () => ({
  LockedSection: ({ title, description }: { title: string; description?: string }) => (
    <div data-testid="locked-section" data-title={title}>
      {description}
    </div>
  ),
}));

vi.mock('./ProblemPanelBody', () => ({
  ProblemPanelBody: () => <div data-testid="problem-panel-body">panel</div>,
}));

vi.mock('./ProblemBookFooter', () => ({
  ProblemBookFooter: () => <footer data-testid="problem-book-footer">footer</footer>,
}));

vi.mock('@/surfaces/learning/learn/studio/chrome/ProblemPager', () => ({
  ProblemPager: () => <nav aria-label="Problem pagination">1 / 1</nav>,
  ProblemPagerKeys: () => null,
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));
vi.mock('@/hooks/useProblemPager', () => ({
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({ code: null }),
  useCodeStudioContentOptional: () => null,
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojo', () => ({
  ProblemGameDojoChip: () => null,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterBrowse: vi.fn() }),
  useOptionalWorkspaceNavigation: () => ({ enterBrowse: vi.fn() }),
}));

vi.mock('@/surfaces/learning/book/flip/bookSpreadSnapshot', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/book/flip/bookSpreadSnapshot')
  >('@/surfaces/learning/book/flip/bookSpreadSnapshot');
  return {
    ...actual,
    captureBookSpread: (...args: unknown[]) => mocks.captureBookSpread(...args),
    prefersReducedMotion: () => mocks.prefersReducedMotion(),
    waitForPaint: () => mocks.waitForPaint(),
  };
});

function pluginStub() {
  return {
    meta: {
      id: 'stub',
      title: 'Stub',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
    },
    inputs: [],
    tabs: [],
    wires: {},
    record: () => [],
    View: () => null,
  };
}

function mockItem(id: string, title: string) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      id,
      kind: 'problem',
      title,
      courseId: 'algorithms',
      tags: [],
      difficulty: 'Easy',
      status: 'todo',
      prereqs: [],
    },
    plugin: pluginStub(),
    selectedPatternLessonId: null,
  });
}

const flipItems = [
  { id: 'flip-problem-one', title: 'Flip problem one' },
  { id: 'flip-problem-two', title: 'Flip problem two' },
] as const;

describe('ProblemOverviewBody', () => {
  const previousCatalog = getLiveCatalog();

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    setLiveCatalog(previousCatalog);
    __resetBookOverviewStateForTests();
    mocks.prefersReducedMotion.mockReturnValue(false);
    mocks.waitForPaint.mockResolvedValue(undefined);
    mocks.captureBookSpread.mockReset();
    mocks.isTextOnlyCourse.mockReturnValue(false);
  });

  it('renders the overview book spread for algorithm problems', () => {
    const arraysItem = getItemsForCategory('arrays', catalog)[0];
    expect(arraysItem).toBeDefined();

    mockItem(arraysItem!.id, arraysItem!.title);
    setLiveCatalog(catalog);

    const { container } = render(<ProblemOverviewBody />);

    expect(screen.queryByLabelText(/^Category:/)).toBeNull();
    expect(container.querySelector('.problem-category-spine')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: arraysItem!.title })).toBeTruthy();
    const guide = screen.getByRole('button', { name: 'Clear' });
    const appearance = screen.getByRole('button', { name: /^Book appearance/ });
    expect(guide).toBeTruthy();
    expect(appearance).toBeTruthy();
    expect(container.querySelector('.problem-book-masthead')).toBeTruthy();
    expect(screen.getByTestId('problem-panel-body')).toBeTruthy();
    expect(container.querySelector('.overview-book-shell')).toBeTruthy();
    expect(container.querySelector('.overview-book-shell')?.getAttribute('data-book-surface')).toBe(
      'problem',
    );
    expect(screen.getByRole('navigation', { name: 'Problem pages' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Brief & test cases/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Illustrate & remember/ })).toBeTruthy();
    const spread = container.querySelector('.overview-book-spread') as HTMLElement | null;
    expect(spread).toBeTruthy();
    expect(spread?.getAttribute('data-book-theme')).toBe('white');
    expect(
      (
        container.querySelector('.overview-book-shell') as HTMLElement | null
      )?.style.getPropertyValue('--book-type-scale'),
    ).toBe('0.96');
    expect(spread?.style.getPropertyValue('--book-type-scale')).toBe('0.96');
    const pages = container.querySelector('.overview-book-spread__pages');
    const masthead = container.querySelector('.problem-book-masthead');
    const shelf = container.querySelector('.book-section-shelf');
    const panel = screen.getByTestId('problem-panel-body');
    const footer = screen.getByTestId('problem-book-footer');
    expect(pages).toBeTruthy();
    const crumbBar = container.querySelector('.overview-book-crumb-bar');
    const crumb = container.querySelector('.overview-book-crumb');
    const crumbTools = container.querySelector('.overview-book-crumb-bar__tools');
    expect(crumbBar).toBeTruthy();
    expect(crumb).toBeTruthy();
    expect(crumb?.classList.contains('studio-item-crumb')).toBe(true);
    expect(crumbBar?.closest('.overview-book-spread')).toBeNull();
    expect(crumbBar?.closest('.overview-book-shell__before')).toBeTruthy();
    // The catalog pager sits at the foot of the book, outside the pages a flip captures.
    const pager = screen.getByRole('navigation', { name: 'Problem pagination' });
    expect(pager.parentElement?.className).toBe('overview-book-spread__after');
    expect(pages?.contains(pager)).toBe(false);
    expect(crumbTools?.contains(guide)).toBe(true);
    expect(crumbTools?.contains(appearance)).toBe(true);
    expect(masthead?.contains(guide)).toBe(false);
    expect(masthead?.contains(appearance)).toBe(false);
    expect(crumb?.closest('.overview-book-shell')).toBe(
      container.querySelector('.overview-book-shell'),
    );
    expect(masthead?.parentElement).toBe(pages);
    expect(shelf?.parentElement).toBe(pages);
    expect(panel.parentElement).toBe(pages);
    expect(footer.parentElement).toBe(pages);
    expect(masthead?.nextElementSibling).toBe(shelf);
    expect(shelf?.nextElementSibling).toBe(panel);
    expect(panel.nextElementSibling).toBe(footer);
    expect(container.querySelector('.overview-book-spread__gutter')).toBeTruthy();
    expect(container.querySelector('.overview-book-spread__fiber')).toBeTruthy();
  });

  it('plays a content-aware flip with snapshot faces on problem switch', async () => {
    const [first, second] = flipItems;
    mockItem(first.id, first.title);

    const outgoing = {
      dataUrl: 'data:image/png;base64,outgoing',
      width: 800,
      height: 600,
    };
    const incoming = {
      dataUrl: 'data:image/png;base64,incoming',
      width: 800,
      height: 600,
    };
    mocks.captureBookSpread.mockResolvedValue(incoming);

    const runtime = createTestRuntime();
    const { container, rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <ProblemOverviewBody />
      </RuntimeProvider>,
    );
    __setCachedSpreadForTests(outgoing, runtime);

    recordBookTurn('next');
    mockItem(second.id, second.title);

    await act(async () => {
      rerender(
        <RuntimeProvider runtime={runtime}>
          <ProblemOverviewBody />
        </RuntimeProvider>,
      );
    });

    await waitFor(() => {
      const flip = container.querySelector('.overview-book-flip');
      expect(flip).toBeTruthy();
      expect(flip?.getAttribute('data-content-aware')).toBe('true');
    });

    const front = container.querySelector('.overview-book-flip__face--front') as HTMLElement;
    const back = container.querySelector('.overview-book-flip__face--back') as HTMLElement;
    expect(front?.getAttribute('data-face-half')).toBe('right');
    expect(back?.getAttribute('data-face-half')).toBe('left');
    expect(front?.style.backgroundImage).toContain('outgoing');
    expect(back?.style.backgroundImage).toContain('incoming');
    expect(front?.classList.contains('overview-book-flip__face--snap')).toBe(true);
  });

  it('turns the page only for the pager step that asked, not for later opens', async () => {
    mocks.captureBookSpread.mockResolvedValue({
      dataUrl: 'data:image/png;base64,incoming',
      width: 800,
      height: 600,
    });
    mockItem(flipItems[0].id, flipItems[0].title);
    const { container, rerender } = render(<ProblemOverviewBody />);

    recordBookTurn('next');
    mockItem(flipItems[1].id, flipItems[1].title);
    await act(async () => {
      rerender(<ProblemOverviewBody />);
    });
    await waitFor(() => expect(container.querySelector('.overview-book-flip')).toBeTruthy());
    expect(mocks.captureBookSpread).toHaveBeenCalledTimes(1);

    // Back to the first problem from somewhere other than the pager.
    mockItem(flipItems[0].id, flipItems[0].title);
    await act(async () => {
      rerender(<ProblemOverviewBody />);
    });
    expect(mocks.captureBookSpread).toHaveBeenCalledTimes(1);
  });

  it('ignores a pager step aimed at another problem when the book opens elsewhere', async () => {
    mocks.captureBookSpread.mockResolvedValue({
      dataUrl: 'data:image/png;base64,incoming',
      width: 800,
      height: 600,
    });
    mockItem(flipItems[0].id, flipItems[0].title);
    const { container, rerender } = render(<ProblemOverviewBody />);

    // Paged on another stage, then opened this problem from the Library.
    recordBookTurn('next', 'paged-on-run-stage');
    mockItem(flipItems[1].id, flipItems[1].title);
    await act(async () => {
      rerender(<ProblemOverviewBody />);
    });
    expect(container.querySelector('.overview-book-flip')).toBeNull();
    expect(mocks.captureBookSpread).not.toHaveBeenCalled();
  });

  it('skips the flip when prefers-reduced-motion is set', async () => {
    mocks.prefersReducedMotion.mockReturnValue(true);
    mockItem(flipItems[0].id, flipItems[0].title);
    const { container, rerender } = render(<ProblemOverviewBody />);

    recordBookTurn('next');
    mockItem(flipItems[1].id, flipItems[1].title);
    await act(async () => {
      rerender(<ProblemOverviewBody />);
    });

    expect(container.querySelector('.overview-book-flip')).toBeNull();
    expect(container.querySelector('.overview-book-freeze')).toBeNull();
  });

  it('freezes the outgoing spread until the incoming capture finishes', async () => {
    const runtime = createTestRuntime();
    mockItem(flipItems[0].id, flipItems[0].title);
    __setCachedSpreadForTests(
      {
        dataUrl: 'data:image/png;base64,frozen',
        width: 800,
        height: 600,
      },
      runtime,
    );

    let releasePaint: (() => void) | undefined;
    mocks.waitForPaint.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releasePaint = resolve;
        }),
    );
    mocks.captureBookSpread.mockResolvedValue({
      dataUrl: 'data:image/png;base64,incoming',
      width: 800,
      height: 600,
    });

    const { container, rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <ProblemOverviewBody />
      </RuntimeProvider>,
    );
    recordBookTurn('next');
    mockItem(flipItems[1].id, flipItems[1].title);

    await act(async () => {
      rerender(
        <RuntimeProvider runtime={runtime}>
          <ProblemOverviewBody />
        </RuntimeProvider>,
      );
    });

    const freeze = container.querySelector('.overview-book-freeze') as HTMLElement | null;
    expect(freeze).toBeTruthy();
    expect(freeze?.style.backgroundImage).toContain('frozen');
    expect(container.querySelector('.overview-book-flip')).toBeNull();

    await act(async () => {
      releasePaint?.();
    });

    await waitFor(() => {
      expect(container.querySelector('.overview-book-flip')).toBeTruthy();
    });
    expect(container.querySelector('.overview-book-freeze')).toBeNull();
  });

  it('falls back to gradient faces when no snapshot cache exists', async () => {
    mockItem(flipItems[0].id, flipItems[0].title);
    const { container, rerender } = render(<ProblemOverviewBody />);

    // Do not wait for idle cache; switch immediately with null captures.
    mocks.captureBookSpread.mockResolvedValue(null);
    recordBookTurn('prev');
    mockItem(flipItems[1].id, flipItems[1].title);

    await act(async () => {
      rerender(<ProblemOverviewBody />);
    });

    await waitFor(() => {
      expect(container.querySelector('.overview-book-flip')).toBeTruthy();
    });

    const flip = container.querySelector('.overview-book-flip');
    expect(flip?.getAttribute('data-content-aware')).toBe('false');
    const front = container.querySelector('.overview-book-flip__face--front');
    expect(front?.classList.contains('overview-book-flip__face--snap')).toBe(false);
    expect(front?.getAttribute('data-face-half')).toBe('left');
  });

  it('keeps a named Solution code lock on a concept overview when practice is withheld', () => {
    mocks.isTextOnlyCourse.mockReturnValue(true);
    mockItem('go-pointers', 'Pointers');

    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemOverviewBody />
      </PracticeAccessContext.Provider>,
    );

    const lock = screen.getByTestId('locked-section');
    expect(lock.getAttribute('data-title')).toBe('Solution code');
    expect(lock.textContent).toContain('The reference solution and type-along.');
    expect(
      screen.getByTestId('locked-code-preview').querySelector('[aria-hidden="true"]'),
    ).toBeTruthy();
    expect(screen.queryByText('No sample code for this concept.')).toBeNull();
  });
});
