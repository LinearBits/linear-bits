// @vitest-environment happy-dom

import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { LearnArcade, resolvePuzzleItems } from './LearnArcade';

const nav = vi.hoisted(() => ({
  enterBrowse: vi.fn(),
  enterCourseMap: vi.fn(),
  enterDojo: vi.fn(),
  enterPlans: vi.fn(),
  enterMemoryRooms: vi.fn(),
  navigateToAppUrl: vi.fn(),
  openProblem: vi.fn(),
}));
vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => nav }));

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => !flags.off.has(key),
  useFeatureGate: () => (keys: readonly string[]) => keys.every((key) => !flags.off.has(key)),
}));

vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanAccess: () => ({ open: false, locked: true, minPlan: 'pro' }),
}));

const twoSum = {
  id: 'two-sum-item',
  kind: 'problem',
  pluginId: 'prep-arrays-two-sum',
  title: 'Two Sum',
  tags: [],
} as unknown as Item;
vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({
    items: [twoSum],
    courses: [
      { id: 'arrays', title: 'Arrays', topics: [{ items: [{ kind: 'reading' }, twoSum] }] },
      { id: 'trees', title: 'Trees', topics: [] },
    ],
  }),
}));

const game = vi.hoisted(() => ({ openGame: vi.fn() }));
vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojoContext', () => ({
  useProblemGameDojoLaunch: () => ({
    hasGame: true,
    locked: false,
    canPlay: true,
    lockedHint: '',
    openGame: game.openGame,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => ({ state: 'open' }),
}));

const openDojo = vi.hoisted(() => vi.fn());
vi.mock('@/store/dojo/dojoDialogStore', () => ({ openDojo }));
vi.mock('@/store/dojo/dojoProgress', () => ({
  getDojoProgressStore: () => ({ use: () => ({ levels: {} }) }),
  dojoCompletedCount: () => 0,
  dojoScopedStarTotal: () => 0,
}));

describe('LearnArcade', () => {
  beforeEach(() => {
    flags.off.clear();
    Object.values(nav).forEach((fn) => fn.mockClear());
    game.openGame.mockClear();
    openDojo.mockClear();
  });

  it('leads with one h1 and real catalog telemetry', () => {
    render(<LearnArcade guest />);
    expect(screen.getByRole('heading', { level: 1 }).id).toBe('learning-dashboard-title');
    expect(screen.getByRole('heading', { name: 'Learn algorithms' })).toBeTruthy();
    const telemetry = screen.getByRole('list', { name: 'Studio at a glance' });
    expect(within(telemetry).getByText('1')).toBeTruthy();
    expect(within(telemetry).getByText('2')).toBeTruthy();
  });

  it('keeps the studio shortcuts accessible from the introduction', () => {
    render(<LearnArcade guest />);
    const studio = within(screen.getByRole('navigation', { name: 'Studio' }));
    fireEvent.click(studio.getByRole('button', { name: 'Problem library' }));
    expect(nav.enterBrowse).toHaveBeenCalledWith(null, null);
    fireEvent.click(studio.getByRole('button', { name: 'Lessons' }));
    expect(nav.enterCourseMap).toHaveBeenCalledOnce();
    fireEvent.click(studio.getByRole('button', { name: 'Memory House' }));
    expect(nav.enterMemoryRooms).toHaveBeenCalledOnce();
  });

  it('opens a real syllabus using the topic id and counts its materials', () => {
    render(<LearnArcade guest />);
    fireEvent.click(screen.getByRole('button', { name: /Arrays 1 lesson · 1 problem/ }));
    expect(nav.enterCourseMap).toHaveBeenCalledWith('arrays');
  });

  it('opens a featured arcade game in the dojo dialog', () => {
    render(<LearnArcade guest={false} />);
    fireEvent.click(screen.getByRole('button', { name: /^Play Pincer/ }));
    expect(openDojo).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'two-pointers' }),
      expect.anything(),
    );
  });

  it('steps through a worked example and restores its explanation on reset', () => {
    render(<LearnArcade guest={false} />);
    const card = screen.getByRole('article', { name: 'Two Sum' });
    const status = within(card).getByRole('status');
    expect(status.textContent).toContain('9 − 7 = 2');

    fireEvent.click(within(card).getByRole('button', { name: 'Run' }));
    const input = within(card).getByRole('button', { name: /^Input/ });
    expect(input.getAttribute('aria-pressed')).toBe('true');
    expect(status.textContent).toContain('a target of 9 and an empty map');

    fireEvent.click(within(card).getByRole('button', { name: 'Step' }));
    expect(
      within(card)
        .getByRole('button', { name: /^Approach/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.click(within(card).getByRole('button', { name: 'Reset blocks' }));
    expect(status.textContent).toContain('9 − 7 = 2');
    expect(within(card).getByRole('button', { name: 'Run' })).toBeTruthy();
  });

  it('resolves curated puzzles through course-prefixed plugin ids', () => {
    const problem = (pluginId: string, title: string) =>
      ({ id: pluginId, kind: 'problem', pluginId, title, tags: [] }) as unknown as Item;
    const resolved = resolvePuzzleItems([
      problem('prep-arrays-two-sum-sorted', 'Two Sum II'),
      problem('prep-arrays-two-sum', 'Two Sum (Hash Map)'),
      problem('imp-69-longest-valid-parentheses', 'Longest Valid Parentheses'),
      problem('lc-valid-parens', 'Valid Parentheses'),
      problem('binary-search', 'Binary Search'),
    ]);
    expect(resolved.get('two-sum')?.pluginId).toBe('prep-arrays-two-sum');
    expect(resolved.get('valid-parentheses')?.pluginId).toBe('lc-valid-parens');
    expect(resolved.get('binary-search')?.pluginId).toBe('binary-search');
    expect(resolved.has('coin-change')).toBe(false);
  });

  it('opens the resolved problem and its own game from a puzzle card', () => {
    render(<LearnArcade guest={false} />);
    const card = screen.getByRole('article', { name: 'Two Sum' });
    fireEvent.click(within(card).getByRole('button', { name: 'Open Two Sum in the studio' }));
    expect(nav.openProblem).toHaveBeenCalledWith('two-sum-item');
    fireEvent.click(within(card).getByRole('button', { name: 'Play the Two Sum game' }));
    expect(game.openGame).toHaveBeenCalledOnce();
  });

  it('keeps unresolved puzzles visible without dead actions', () => {
    render(<LearnArcade guest={false} />);
    fireEvent.click(screen.getByRole('button', { name: /^Coin Change/ }));
    const card = screen.getByRole('article', { name: 'Coin Change' });
    expect(within(card).getByText('coins = [1, 3, 4], amount = 6')).toBeTruthy();
    expect(within(card).queryByRole('button', { name: /Open .* in the studio/ })).toBeNull();
  });

  it('hides the arcade and flagged launch tiles when their flags are off', () => {
    flags.off.add('dojo');
    flags.off.add('scratch');
    render(<LearnArcade guest={false} />);
    expect(screen.queryByRole('heading', { name: 'Algorithm games' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'My Scratch' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Practice plans (locked)' })).toBeTruthy();
  });
});
