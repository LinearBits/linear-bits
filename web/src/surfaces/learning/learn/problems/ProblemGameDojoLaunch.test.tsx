/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

/**
 * The hands-on games rebuild their seed at runtime and wall access on the live
 * catalog item. The bundled offline catalog only carries the free set, so a
 * problem it lacks must still offer its game.
 */
const access = vi.hoisted(() => ({ state: 'open' as 'open' | 'locked', reason: 'plan' as const }));
const launches = vi.hoisted(() => ({
  arcade: vi.fn((_launch: unknown) => true),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => true }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () =>
    access.state === 'locked' ? { state: 'locked', reason: access.reason } : { state: 'open' },
}));

vi.mock('@/surfaces/learning/learn/premium/unlockPrompt', () => ({
  useUnlockPrompt: () => ({ planLabel: 'Pro' }),
}));

vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess: vi.fn() }),
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    signedIn: true,
    available: true,
    unlimited: false,
    errored: false,
    balance: 0,
    periodEnd: null,
    costOf: () => null,
    canAfford: () => false,
    isUnlocked: () => false,
    spend: async () => ({ ok: true }),
  }),
}));

// Not in the offline snapshot.
vi.mock('@/content/staticCatalog', () => ({
  staticCatalog: { getItem: () => undefined },
}));

vi.mock('@/store/dojo/openProblemArcadeDojo', () => ({
  openProblemArcadeDojo: (launch: unknown) => launches.arcade(launch),
  problemArcadeGameIdForLaunch: (launch: { pluginId: string }) =>
    launch.pluginId === 'longest-substring' ? 'problem-arcade:longest-substring' : null,
}));

vi.mock('@/store/dojo/dojoProgress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/dojo/dojoProgress')>();
  return { ...actual, getDojoProgressStore: vi.fn(actual.getDojoProgressStore) };
});

vi.mock('@/store/dojo/dojoDialogStore', () => {
  const dialog = { open: false, mode: null, gameId: null };
  return {
    useDojoDialog: () => dialog,
    useDojoDialogSelector: <T,>(select: (state: typeof dialog) => T) => select(dialog),
  };
});

const { useProblemGameDojoLaunch, useProblemGameOnlyDojoLaunch } =
  await import('./ProblemRecallDojoContext');
const { getDojoProgressStore } = await import('@/store/dojo/dojoProgress');

const ITEM = {
  id: 'longest-substring',
  pluginId: 'longest-substring',
  title: 'Longest substring',
  difficulty: 'Medium' as const,
};

const FORGE_ITEM = {
  id: 'department-salaries-core',
  pluginId: 'prep-database-department-top-three-salaries',
  title: 'Department top three salaries',
  difficulty: 'Hard' as const,
};

beforeEach(() => {
  access.state = 'open';
  launches.arcade.mockClear();
});

describe('hands-on game launch', () => {
  it('offers the game on a problem the offline catalog does not carry', () => {
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));
    expect(result.current).toMatchObject({
      hasGame: true,
      canPlay: true,
      kind: 'arcade',
      gameId: 'problem-arcade:longest-substring',
      totalLevels: 5,
      badge: '5 levels',
    });
    expect(result.current.openGame()).toBe(true);
    expect(launches.arcade).toHaveBeenCalledWith(
      expect.objectContaining({ pluginId: 'longest-substring', title: 'Longest substring' }),
    );
  });

  it('builds the context api from the game alone, opening only its progress store', () => {
    const progress = vi.mocked(getDojoProgressStore);
    progress.mockClear();
    const { result } = renderHook(() => useProblemGameOnlyDojoLaunch(ITEM));
    expect(Object.keys(result.current)).toEqual(['game']);
    expect(result.current.game).toMatchObject({ hasGame: true, canPlay: true });
    expect(progress.mock.calls.map(([gameId]) => gameId)).toEqual([
      'problem-arcade:longest-substring',
    ]);
  });

  it('shows a locked game instead of hiding it', () => {
    access.state = 'locked';
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));
    expect(result.current).toMatchObject({ hasGame: true, canPlay: false, locked: true });
    expect(result.current.lockedHint).toBe('Pro opens this Game Dojo');
    expect(result.current.openGame()).toBe(false);
    expect(launches.arcade).not.toHaveBeenCalled();
  });

  it('hides the game launcher for a problem without a keyboard game while Flow Forge is retired', () => {
    access.state = 'locked';
    const { result } = renderHook(() => useProblemGameDojoLaunch(FORGE_ITEM));
    expect(result.current).toMatchObject({
      hasGame: false,
      canPlay: false,
      locked: false,
      kind: null,
      gameId: null,
    });
    expect(result.current.openGame()).toBe(false);
  });
});
