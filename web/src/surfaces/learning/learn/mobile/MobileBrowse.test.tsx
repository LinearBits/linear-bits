/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const progressState = {
  stats: {} as Record<
    string,
    { attempts: number; correct: number; streak: number; bestStreak: number; mastered: boolean }
  >,
};

const sessionState = {
  current: null as null | {
    topicId: string;
    itemId?: string;
    pIdx: number;
    cIdx: number;
    updatedAt: number;
  },
};

const searchState = {
  categories: [] as Array<{ id: string; title: string }>,
  items: [] as Array<{ id: string; title: string; pluginId?: string }>,
};

const contentState = {
  itemCategories: {} as Record<string, string>,
  topics: {} as Record<string, { id: string; title: string; courseId: string; items: unknown[] }>,
};
const learningState = vi.hoisted(() => ({ masteredIds: new Set<string>() }));

const navState = vi.hoisted(() => ({ openProblem: vi.fn() }));
const billingHold = vi.hoisted(() => ({ signedIn: false, unread: false, unconfirmed: false }));
const walletSheet = vi.hoisted(() => ({
  unlimited: false,
  live: false,
  problemCost: null as number | null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    billingHold.signedIn ? { profile: { id: 'learner-1' }, isAnonymous: false } : null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () => {
      if (billingHold.unread) return { me: null, meError: false };
      if (billingHold.unconfirmed) return { me: null, meError: true };
      return actual.useOptionalEntitlements();
    },
  };
});
/** What a topic tile expands to when the viewer taps it. */
const browseState = vi.hoisted(() => ({ items: [] as Array<Record<string, unknown>> }));
const deckTopic = vi.hoisted(() => ({
  id: 'cat-a',
  title: 'Cat A',
  courseId: 'c1',
  items: [] as unknown[],
}));

vi.mock('@/hooks/tokenPriceSheet', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/tokenPriceSheet')>();
  return {
    ...actual,
    useTokenPriceSheet: () => {
      const sheet = actual.useTokenPriceSheet();
      if (!walletSheet.live && !walletSheet.unlimited) return sheet;
      return {
        ...sheet,
        unlimited: walletSheet.unlimited,
        live: true,
        rows: sheet.rows.map((row) =>
          row.actionKey === 'problem_unlock' && walletSheet.problemCost != null
            ? { ...row, cost: walletSheet.problemCost }
            : row,
        ),
      };
    },
  };
});

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceNavigation: () => ({
    activeTrackId: null,
    activeCategoryId: null,
    openProblem: navState.openProblem,
  }),
}));

vi.mock('@/store/persistence', () => ({
  useProgressStats: () => progressState.stats,
  statFor: (
    progress: Pick<typeof progressState, 'stats'>,
    id: string,
  ): {
    attempts: number;
    correct: number;
    streak: number;
    bestStreak: number;
    mastered: boolean;
  } =>
    progress.stats[id] ?? {
      attempts: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      mastered: false,
    },
  readStorageJson: <T,>(_key: string, fallback: T) => fallback,
  writeStorageJson: vi.fn(),
}));

vi.mock('@/store/study', () => ({
  useLearningStateResolver: () => (item: { id: string }) => ({
    mastered: learningState.masteredIds.has(item.id),
  }),
}));

const practiceGate = vi.hoisted(() => ({ blocked: null as Set<string> | null }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useIsPracticeBlocked: () => {
      const real = actual.useIsPracticeBlocked();
      const blocked = practiceGate.blocked;
      return blocked ? (id: string) => blocked.has(id) : real;
    },
  };
});

vi.mock('@/surfaces/learning/browse/CourseTree', () => ({
  CourseTree: () => <div data-testid="course-tree">tree</div>,
}));

vi.mock('./mobileSession', () => ({
  useMobileSession: () => sessionState.current,
}));

const mockCatalog = vi.hoisted(() => ({
  items: [
    { id: 'a', title: 'A', pluginId: 'viz' },
    { id: 'b', title: 'B', pluginId: 'viz' },
    { id: 'c', title: 'C' },
  ],
  // The positional free-tier mirror walks topics for guests; an absent list
  // would throw before any verdict came back.
  topics: [] as unknown[],
  courses: [] as unknown[],
  getItem: (() => undefined) as (id: string) => unknown,
  getTopic: (id: string) => contentState.topics[id],
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: mockCatalog,
  useLiveCatalog: () => mockCatalog,
}));

vi.mock('@/content/browse', () => ({
  getItemsForCategory: () => [],
  getBrowseItemsForCategory: () => browseState.items,
  searchBrowse: () => searchState,
  topicForCategory: () => deckTopic,
  categoryIdForItem: (id: string) => contentState.itemCategories[id],
}));

vi.mock('@/content/taxonomy', () => ({
  categoryIdFromBrowseTopic: (topicId: string) =>
    topicId.startsWith('browse-') ? topicId.slice('browse-'.length) : undefined,
}));

vi.mock('@linearbits/design/components', () => ({
  Chip: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
  difficultyTone: () => 'neutral',
  DifficultyChip: () => null,
  Meter: () => null,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/surfaces/learning/learn/marks/ProblemGlyph', () => ({
  ProblemGlyph: () => null,
}));

import { MobileBrowse } from './MobileBrowse';

/** Painted as the API paints a guest's free-tier row: readable, no practice. */
const guestPracticeLimitedItem = (id: string): unknown =>
  id === 'a'
    ? {
        id: 'a',
        kind: 'problem',
        title: 'A',
        pluginId: 'viz',
        courseId: 'c1',
        locked: true,
        unlock: {
          min_plan: 'free',
          required_entitlement: 'premium_content',
          requires_auth: true,
        },
      }
    : undefined;

describe('MobileBrowse @ 390px', () => {
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    });
    progressState.stats = {};
    sessionState.current = null;
    searchState.categories = [];
    searchState.items = [];
    contentState.itemCategories = {};
    contentState.topics = {};
    learningState.masteredIds.clear();
    browseState.items = [];
    mockCatalog.getItem = () => undefined;
    navState.openProblem.mockReset();
    billingHold.signedIn = false;
    billingHold.unread = false;
    billingHold.unconfirmed = false;
    walletSheet.unlimited = false;
    walletSheet.live = false;
    walletSheet.problemCost = null;
    practiceGate.blocked = null;
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
  });

  it('renders without throwing at narrow width', () => {
    expect(() => {
      render(<MobileBrowse onPick={vi.fn()} />);
    }).not.toThrow();
    expect(screen.getByTestId('course-tree')).toBeTruthy();
    expect(window.innerWidth).toBe(390);
  });

  it('sets the document title', () => {
    render(<MobileBrowse onPick={vi.fn()} />);

    expect(document.title).toBe('Swipe mode · LinearBits');
  });

  it('pitches the same memory system as the rest of Learn', () => {
    render(<MobileBrowse onPick={vi.fn()} />);

    expect(screen.getByText('Swipe mode')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Remember the pattern on interview day.' }),
    ).toBeTruthy();
    expect(screen.getByText(/Walk a memory room, rebuild the code notes-away/)).toBeTruthy();
    expect(screen.getByText(/Every problem and its memory room is free/)).toBeTruthy();
    expect(screen.queryByText(/20 core problems|opens the full library/)).toBeNull();
    expect(screen.queryByText(/Interview practice, reimagined/)).toBeNull();
    expect(screen.queryByText(/fast predictions/)).toBeNull();
  });

  it('keeps the public access line when an old wallet price is present', () => {
    walletSheet.live = true;
    walletSheet.problemCost = 4;
    render(<MobileBrowse onPick={vi.fn()} />);
    expect(screen.getByText(/Every problem and its memory room is free/)).toBeTruthy();
    expect(screen.queryByText(/tokens open a problem/)).toBeNull();
  });

  it('keeps the public access line for an unlimited plan', () => {
    walletSheet.unlimited = true;
    walletSheet.live = true;
    render(<MobileBrowse onPick={vi.fn()} />);
    expect(screen.getByText(/Every problem and its memory room is free/)).toBeTruthy();
    expect(screen.queryByText(/already open on your plan/)).toBeNull();
  });

  it('keeps learning open while the plan has not loaded', () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    render(<MobileBrowse onPick={vi.fn()} />);
    expect(screen.getByText(/Every problem and its memory room is free/)).toBeTruthy();
    expect(screen.queryByText('Checking your plan…')).toBeNull();
  });

  it('shows canonical mastery and mistake totals for core plugin items', () => {
    progressState.stats = {
      a: { attempts: 4, correct: 2, streak: 0, bestStreak: 1, mastered: false },
      b: { attempts: 1, correct: 0, streak: 0, bestStreak: 0, mastered: false },
      // non-plugin item `c` is ignored even if present in stats
      c: { attempts: 9, correct: 0, streak: 0, bestStreak: 0, mastered: true },
    };
    learningState.masteredIds.add('a');

    render(<MobileBrowse onPick={vi.fn()} />);

    expect(screen.getByText('1/2 mastered')).toBeTruthy();
    expect(screen.getByText('3 mistakes')).toBeTruthy();
  });

  it('uses singular mistake label for one wrong attempt', () => {
    progressState.stats = {
      a: { attempts: 1, correct: 0, streak: 0, bestStreak: 0, mastered: false },
    };

    render(<MobileBrowse onPick={vi.fn()} />);

    expect(screen.getByText('0/2 mastered')).toBeTruthy();
    expect(screen.getByText('1 mistake')).toBeTruthy();
  });

  it('renders a title-matched problem even when its category is not in the results', () => {
    searchState.items = [{ id: 'a', title: 'A', pluginId: 'viz' }];
    contentState.itemCategories = { a: 'cat-a' };

    render(<MobileBrowse onPick={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'A' },
    });

    expect(screen.getByText('Lessons & problems')).toBeTruthy();
    expect(screen.getByText('A')).toBeTruthy();
  });

  it('does not mark an old requires_auth row locked for a guest', () => {
    searchState.items = [{ id: 'a', title: 'A', pluginId: 'viz' }];
    contentState.itemCategories = { a: 'cat-a' };
    mockCatalog.getItem = guestPracticeLimitedItem;

    render(<MobileBrowse onPick={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'A' },
    });

    expect(screen.queryByText('Sign in')).toBeNull();
    expect(screen.queryByText(/, locked/)).toBeNull();
    expect(screen.queryByText(/Pro plan/)).toBeNull();
  });

  it('deals a formerly locked row in the free deck', () => {
    searchState.items = [{ id: 'a', title: 'A', pluginId: 'viz' }];
    contentState.itemCategories = { a: 'cat-a' };
    mockCatalog.getItem = guestPracticeLimitedItem;

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'A' },
    });
    fireEvent.click(screen.getByText('A'));

    expect(onPick).toHaveBeenCalledWith(deckTopic, 'a');
    expect(navState.openProblem).not.toHaveBeenCalled();
  });

  it('still deals the deck for a row the viewer may practise', () => {
    searchState.items = [{ id: 'a', title: 'A', pluginId: 'viz' }];
    contentState.itemCategories = { a: 'cat-a' };
    mockCatalog.getItem = (id: string) =>
      id === 'a'
        ? {
            id: 'a',
            kind: 'problem',
            title: 'A',
            pluginId: 'viz',
            courseId: 'c1',
            unlock: { min_plan: 'free' },
          }
        : undefined;

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'A' },
    });
    fireEvent.click(screen.getByText('A'));

    expect(onPick).toHaveBeenCalledWith(deckTopic, 'a');
    expect(navState.openProblem).not.toHaveBeenCalled();
  });

  it('filters for swipe-ready items before paging and resets on a new search', () => {
    searchState.items = Array.from({ length: 22 }, (_, index) => ({
      id: String(index),
      title: `Item ${index}`,
      pluginId: 'viz',
    }));
    contentState.itemCategories = Object.fromEntries(
      searchState.items.map(({ id }) => [id, 'cat-a']),
    );
    practiceGate.blocked = new Set(searchState.items.slice(0, 20).map(({ id }) => id));
    render(<MobileBrowse onPick={vi.fn()} />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'Item' } });
    expect(screen.queryByText('Item 21')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show more results' }));
    expect(screen.getByText('Item 21')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Swipe ready' }));
    expect(screen.queryByText('Item 0')).toBeNull();
    expect(screen.getByText('Item 21')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'Item 0' } });
    expect(screen.getByText('Item 0')).toBeTruthy();
  });

  it('opens a fully blocked topic on its first problem page', () => {
    searchState.categories = [{ id: 'cat-a', title: 'Cat A' }];
    browseState.items = [{ id: 'a', kind: 'problem', title: 'A', pluginId: 'viz' }];
    practiceGate.blocked = new Set(['a']);
    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Cat' } });
    fireEvent.click(screen.getByRole('button', { name: /Cat A/ }));
    expect(navState.openProblem).toHaveBeenCalledWith('a');
    expect(onPick).not.toHaveBeenCalled();
  });

  it('opens a practice-locked row on its problem page instead of dealing another problem', () => {
    searchState.items = [{ id: 'a', title: 'A', pluginId: 'viz' }];
    contentState.itemCategories = { a: 'cat-a' };
    practiceGate.blocked = new Set(['a']);

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'A' },
    });
    fireEvent.click(screen.getByText('A'));

    expect(onPick).not.toHaveBeenCalled();
    expect(navState.openProblem).toHaveBeenCalledWith('a');
  });

  it('deals a topic even when all rows carry old lock metadata', () => {
    searchState.categories = [{ id: 'cat-a', title: 'Cat A' }];
    browseState.items = [{ id: 'a', kind: 'problem', title: 'A', pluginId: 'viz' }];
    mockCatalog.getItem = guestPracticeLimitedItem;

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'Cat' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cat A/ }));

    expect(onPick).toHaveBeenCalledWith(deckTopic, undefined);
    expect(navState.openProblem).not.toHaveBeenCalled();
  });

  it('still deals a topic that holds something practiceable', () => {
    searchState.categories = [{ id: 'cat-a', title: 'Cat A' }];
    browseState.items = [
      { id: 'a', kind: 'problem', title: 'A', pluginId: 'viz' },
      { id: 'b', kind: 'problem', title: 'B', pluginId: 'viz' },
    ];
    // 'a' is walled, 'b' is open — one dealable problem is enough.
    mockCatalog.getItem = (id: string) =>
      id === 'b'
        ? {
            id: 'b',
            kind: 'problem',
            title: 'B',
            pluginId: 'viz',
            courseId: 'c1',
            unlock: { min_plan: 'free' },
          }
        : guestPracticeLimitedItem(id);

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);
    fireEvent.change(screen.getByLabelText('Search Swipe lessons, problems, or topics'), {
      target: { value: 'Cat' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cat A/ }));

    // No start item: the deck keeps its own spaced-repetition order.
    expect(onPick).toHaveBeenCalledWith(deckTopic, undefined);
    expect(navState.openProblem).not.toHaveBeenCalled();
  });

  it('shows the resume card for a plain-topic session', () => {
    sessionState.current = {
      topicId: 'graphs',
      itemId: 'a',
      pIdx: 2,
      cIdx: 0,
      updatedAt: Date.now(),
    };
    contentState.topics = { graphs: { id: 'graphs', title: 'Graphs', courseId: '', items: [] } };

    const onPick = vi.fn();
    render(<MobileBrowse onPick={onPick} />);

    const btn = screen.getByRole('button', { name: /Continue Graphs/ });
    // `pIdx` is a STAGE index (learn blocks, then rebuilds), not a problem
    // number — calling it "problem 3" misreported the learner's position.
    expect(btn.textContent).toContain('step 3');
    expect(btn.textContent).not.toContain('problem 3');
    fireEvent.click(btn);
    expect(onPick).toHaveBeenCalledWith(contentState.topics.graphs, 'a');
  });
});
