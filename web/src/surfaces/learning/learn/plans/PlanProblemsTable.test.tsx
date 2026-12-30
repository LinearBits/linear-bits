// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { CatalogLockVerdict } from '@/content/catalogLock';
import type { ProblemRecallDojoApi } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';

const verdicts = new Map<string, CatalogLockVerdict>();
const serverLocked = new Set<string>();
const openProblem = vi.hoisted(() => vi.fn());
const toggleComplete = vi.hoisted(() => vi.fn());
const requestPlanProblemAccess = vi.hoisted(() => vi.fn());
const openGame = vi.hoisted(() => vi.fn(() => true));
const loadPluginMock = vi.hoisted(() => vi.fn<(id: string) => Promise<unknown>>());
const getLoadedPluginMock = vi.hoisted(() => vi.fn<(id: string) => unknown>());
const dojoState = vi.hoisted(() => ({
  hasGame: false,
}));

/** Mutable so an ordering test can swap in a real catalog and plan. */
const planItemIds = vi.hoisted(() => ({ current: ['two-sum', 'group-anagrams'] }));
const planId = vi.hoisted(() => ({ current: 'plan-1' }));
const planCompleted = vi.hoisted(() => ({ current: new Set<string>() }));
const mockCatalog = vi.hoisted(() => ({ current: null as unknown }));
const mockFreeSet = vi.hoisted(() => ({ current: null as unknown }));

vi.mock('@/core/registry', () => ({
  loadPlugin: (id: string) => loadPluginMock(id),
  getLoadedPlugin: (id: string) => getLoadedPluginMock(id),
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojoContext', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/surfaces/learning/learn/problems/ProblemRecallDojoContext')
    >();
  const mockLaunch = (): ProblemRecallDojoApi => ({
    game: {
      hasGame: dojoState.hasGame,
      canPlay: dojoState.hasGame,
      kind: dojoState.hasGame ? 'arcade' : null,
      locked: false,
      lockedHint: '',
      gameId: dojoState.hasGame ? 'problem-arcade:two-sum' : null,
      completedLevels: 0,
      totalLevels: 3,
      badge: '3 levels',
      aced: false,
      open: false,
      openGame,
    },
  });
  return {
    ...actual,
    useListRowGameDojoApi: mockLaunch,
  };
});

vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    itemIds: planItemIds.current,
    activePlan: {
      id: planId.current,
      title: 'Weekend drill',
      items: planItemIds.current.map((itemId, position) => ({
        itemId,
        position,
        completed: false,
        locked: serverLocked.has(itemId),
      })),
    },
    completed: planCompleted.current,
    toggleComplete,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem,
  }),
}));

vi.mock('./planProblemAccessRequest', () => ({ requestPlanProblemAccess }));

const isMobile = vi.hoisted(() => ({ current: false }));
vi.mock('@/lib/utils/useMediaQuery', () => ({ useIsMobile: () => isMobile.current }));

/** Titles only — enough for the chip tests, and ranks every row free. */
const THIN_CATALOG = {
  getItem: (id: string) =>
    id === 'two-sum'
      ? { id, title: 'Two sum', difficulty: 'easy' }
      : { id, title: 'Group anagrams', difficulty: 'medium' },
};

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: mockCatalog.current }),
}));

vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => mockFreeSet.current,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) => verdicts.get(id) ?? { locked: false },
}));

import { buildCatalog } from '@/content/catalog';
import { NO_FREE_SET } from '@/content/catalogLock';
import { PlanProblemsTable } from './PlanProblemsTable';
import {
  clearGalleryPagerSession,
  readGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';

describe('PlanProblemsTable lock chip', () => {
  beforeEach(() => {
    verdicts.clear();
    serverLocked.clear();
    planItemIds.current = ['two-sum', 'group-anagrams'];
    mockCatalog.current = THIN_CATALOG;
    mockFreeSet.current = NO_FREE_SET;
    openProblem.mockReset();
    toggleComplete.mockReset();
    requestPlanProblemAccess.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows no lock chip when every problem is open', () => {
    render(<PlanProblemsTable />);
    expect(screen.getByRole('table', { name: 'Session problems' })).toBeTruthy();
    expect(screen.queryByTestId('plan-problems-lock')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Two sum' })).toBeTruthy();
  });

  it('shows a Sign in chip and lock suffix for an auth-gated row', () => {
    verdicts.set('group-anagrams', { locked: true, reason: 'sign-in' });
    render(<PlanProblemsTable />);
    expect(screen.getByTestId('plan-problems-lock').getAttribute('data-lock')).toBe('sign-in');
    expect(screen.getByText('Sign in')).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Open Group anagrams, locked — sign in to unlock',
      }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Two sum' })).toBeTruthy();
  });

  it('names the plan on a plan lock, never a retired token price', () => {
    verdicts.set('two-sum', { locked: true, reason: 'plan' });
    render(<PlanProblemsTable />);
    expect(screen.getByTestId('plan-problems-lock').getAttribute('data-lock')).toBe('plan');
    expect(screen.queryByText('1 token')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Two sum, locked — Pro plan' })).toBeTruthy();
  });

  it('opens and completes a problem despite a historical plan lock', () => {
    serverLocked.add('group-anagrams');
    render(<PlanProblemsTable />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Group anagrams' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark Group anagrams complete' }));

    expect(openProblem).toHaveBeenCalledWith('group-anagrams');
    expect(toggleComplete).toHaveBeenCalledWith('group-anagrams');
    expect(requestPlanProblemAccess).not.toHaveBeenCalled();
    expect(screen.queryByTestId('plan-problems-lock')).toBeNull();
  });

  it('keeps locked rows in place and opens the access dialog request', () => {
    verdicts.set('group-anagrams', { locked: true, reason: 'sign-in' });
    render(<PlanProblemsTable />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open Group anagrams, locked — sign in to unlock',
      }),
    );

    expect(requestPlanProblemAccess).toHaveBeenCalledWith(
      'group-anagrams',
      'sign-in',
      expect.anything(),
    );
    expect(openProblem).not.toHaveBeenCalled();
    expect(
      (
        screen.getByRole('button', {
          name: 'Unlock Group anagrams to mark it complete',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('still opens and completes an unlocked problem', () => {
    render(<PlanProblemsTable />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Two sum' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark Two sum complete' }));

    expect(openProblem).toHaveBeenCalledWith('two-sum');
    expect(toggleComplete).toHaveBeenCalledWith('two-sum');
    expect(requestPlanProblemAccess).not.toHaveBeenCalled();
  });
});

describe('PlanProblemsTable authored ordering', () => {
  /**
   * Every published problem is public, so plan order should stay authored.
   */
  function rankedCatalog() {
    return buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          {
            id: 'arrays-all',
            title: 'Arrays',
            items: [
              {
                id: 'group-anagrams',
                kind: 'problem',
                title: 'Group anagrams',
                pluginId: 'group-anagrams',
              },
              { id: 'two-sum', kind: 'problem', title: 'Two sum', pluginId: 'two-sum' },
            ],
          },
        ],
      },
    ]);
  }

  const rowOrder = () =>
    screen
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'));

  beforeEach(() => {
    verdicts.clear();
    serverLocked.clear();
    mockCatalog.current = rankedCatalog();
    mockFreeSet.current = NO_FREE_SET;
    openProblem.mockReset();
    toggleComplete.mockReset();
    requestPlanProblemAccess.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps authored plan order for free problems', () => {
    planItemIds.current = ['two-sum', 'group-anagrams'];
    render(<PlanProblemsTable />);
    expect(rowOrder()).toEqual(['Open Two sum', 'Open Group anagrams']);
  });

  it('numbers each row by its place in the run', () => {
    planItemIds.current = ['two-sum', 'group-anagrams'];
    render(<PlanProblemsTable />);
    const positions = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelector('td')?.textContent);
    // Both problems are public, so the table keeps authored order.
    expect(positions).toEqual(['1', '2']);
  });

  it('keeps unavailable rows in their authored positions', () => {
    planItemIds.current = ['two-sum', 'ghost-problem', 'group-anagrams'];
    render(<PlanProblemsTable />);
    expect(rowOrder()).toEqual([
      'Open Two sum',
      'Open Ghost problem, locked — Pro plan',
      'Open Group anagrams',
    ]);
    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('td')?.textContent),
    ).toEqual(['1', '2', '3']);
  });

  it('folds the difficulty column under the title on phones so Done stays on screen', () => {
    isMobile.current = true;
    mockCatalog.current = THIN_CATALOG;
    try {
      planItemIds.current = ['two-sum', 'group-anagrams'];
      render(<PlanProblemsTable />);
      expect(screen.queryByRole('columnheader', { name: 'Difficulty' })).toBeNull();
      expect(screen.getAllByRole('columnheader')).toHaveLength(3);
      const titleCell = screen.getAllByRole('row')[1]?.querySelectorAll('td')[1];
      expect(titleCell?.textContent).toContain('easy');
    } finally {
      isMobile.current = false;
    }
  });
});

describe('PlanProblemsTable practice column', () => {
  beforeEach(() => {
    verdicts.clear();
    serverLocked.clear();
    planItemIds.current = ['prep-arrays-two-sum'];
    mockCatalog.current = {
      getItem: (id: string) =>
        id === 'prep-arrays-two-sum'
          ? { id, pluginId: 'two-sum', title: 'Two sum', difficulty: 'easy' }
          : undefined,
    };
    mockFreeSet.current = NO_FREE_SET;
    dojoState.hasGame = true;
    openGame.mockClear();
    loadPluginMock.mockReset();
    getLoadedPluginMock.mockReset();
    getLoadedPluginMock.mockReturnValue(undefined);
  });

  afterEach(() => {
    dojoState.hasGame = false;
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('places company icons and Game Dojo in the Practice column without a plugin quiz', () => {
    render(<PlanProblemsTable />);

    expect(screen.queryByRole('button', { name: /Quiz for/ })).toBeNull();
    expect(loadPluginMock).not.toHaveBeenCalled();
  });
});

describe('PlanProblemsTable filters and practice scope', () => {
  const FILTER_CATALOG = {
    getItem: (id: string) =>
      ({
        'two-sum': { id, title: 'Two sum', difficulty: 'Easy' },
        'course-schedule': { id, title: 'Course schedule', difficulty: 'Medium' },
        'alien-dictionary': { id, title: 'Alien dictionary', difficulty: 'Hard' },
        'word-ladder': { id, title: 'Word ladder', difficulty: 'Hard' },
      })[id],
  };

  beforeEach(() => {
    verdicts.clear();
    serverLocked.clear();
    planItemIds.current = ['two-sum', 'course-schedule', 'alien-dictionary', 'word-ladder'];
    planCompleted.current = new Set(['word-ladder']);
    mockCatalog.current = FILTER_CATALOG;
    mockFreeSet.current = NO_FREE_SET;
    openProblem.mockReset();
    requestPlanProblemAccess.mockReset();
    clearGalleryPagerSession();
  });

  afterEach(() => {
    planCompleted.current = new Set();
    planId.current = 'plan-1';
    clearGalleryPagerSession();
    cleanup();
  });

  const rowTitles = () =>
    screen
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'));

  it('filters by status and difficulty, keeping plan positions', () => {
    render(<PlanProblemsTable />);
    const status = screen.getByRole('group', { name: 'Filter by status' });
    expect(status.textContent).toContain('To do3');
    fireEvent.click(screen.getByRole('button', { name: /^To do/ }));
    expect(rowTitles()).toEqual(['Open Two sum', 'Open Course schedule', 'Open Alien dictionary']);

    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    expect(rowTitles()).toEqual(['Open Alien dictionary']);
    const row = screen.getByRole('button', { name: 'Open Alien dictionary' }).closest('tr');
    expect(row?.textContent).toContain('3');
    expect(screen.getByText('1 of 4 problems')).toBeTruthy();
  });

  it('searches titles and shows an empty state when nothing matches', () => {
    render(<PlanProblemsTable />);
    const search = screen.getByRole('searchbox', { name: 'Search this plan' });
    fireEvent.change(search, { target: { value: 'ladder' } });
    expect(rowTitles()).toEqual(['Open Word ladder']);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No problems match these filters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(rowTitles()).toHaveLength(4);
  });

  it('starts another plan unfiltered when the table stays mounted', () => {
    const { rerender } = render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search this plan' }), {
      target: { value: 'ladder' },
    });
    expect(rowTitles()).toEqual(['Open Word ladder']);

    planId.current = 'plan-2';
    planItemIds.current = ['two-sum', 'course-schedule'];
    rerender(<PlanProblemsTable />);
    expect(rowTitles()).toEqual(['Open Two sum', 'Open Course schedule']);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('records the whole plan as the pager scope when a row opens', () => {
    render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Course schedule' }));
    expect(openProblem).toHaveBeenCalledWith('course-schedule');
    expect(readGalleryPagerSession()).toMatchObject({
      source: 'practice',
      planId: 'plan-1',
      filterDescription: 'Weekend drill',
      itemIds: planItemIds.current,
    });
  });

  it('practises exactly the filtered rows', () => {
    render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.click(screen.getByRole('button', { name: 'Practice these 2' }));
    expect(openProblem).toHaveBeenCalledWith('alien-dictionary');
    expect(readGalleryPagerSession()).toMatchObject({
      source: 'practice',
      itemIds: ['alien-dictionary', 'word-ladder'],
      filterDescription: 'Weekend drill · Hard',
    });
  });

  it('starts on the first incomplete match and keeps the full filtered scope', () => {
    planCompleted.current = new Set(['alien-dictionary']);
    render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.click(screen.getByRole('button', { name: 'Practice these 2' }));
    expect(openProblem).toHaveBeenCalledWith('word-ladder');
    expect(readGalleryPagerSession()?.itemIds).toEqual(['alien-dictionary', 'word-ladder']);
  });

  it('clears a position search with Escape', () => {
    render(<PlanProblemsTable />);
    const search = screen.getByRole('searchbox', { name: 'Search this plan' });
    fireEvent.change(search, { target: { value: '#2' } });
    expect(rowTitles()).toEqual(['Open Course schedule']);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(rowTitles()).toHaveLength(4);
  });

  it('records the scope before a locked row raises its wall', () => {
    verdicts.set('alien-dictionary', { locked: true, reason: 'sign-in' });
    render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: /^Open Alien dictionary, locked/ }));
    expect(requestPlanProblemAccess).toHaveBeenCalledWith(
      'alien-dictionary',
      'sign-in',
      expect.anything(),
    );
    expect(openProblem).not.toHaveBeenCalled();
    expect(readGalleryPagerSession()?.source).toBe('practice');
  });

  it('drops "Skip done" when practising a Done list', () => {
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: planItemIds.current,
      filterDescription: 'Weekend drill',
      todoOnly: true,
    });
    render(<PlanProblemsTable />);
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Practice this one' }));
    expect(readGalleryPagerSession()).toMatchObject({ itemIds: ['word-ladder'] });
    expect(readGalleryPagerSession()?.todoOnly).toBeUndefined();
  });
});
