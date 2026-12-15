/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth, type AuthApi } from '../auth';
import { getGameStats, getMatchHistory } from '../data/db';
import type { GameStats, MatchHistoryEntry } from '../data/types';
import { GamesLocaleProvider } from '../locale';
import { ProgressOverlay } from './ProgressOverlay';

const leaderboard = vi.hoisted(() => ({ crash: false }));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

vi.mock('../auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth')>();
  return { ...actual, useAuth: vi.fn() };
});

vi.mock('../data/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/db')>();
  return {
    ...actual,
    getGameStats: vi.fn(),
    getMatchHistory: vi.fn(async () => []),
    listAchievements: vi.fn(async () => []),
    listUnlockedAchievementIds: vi.fn(async () => []),
  };
});

vi.mock('./LeaderboardTab', () => ({
  LeaderboardTab: () => {
    if (leaderboard.crash) throw new Error('leaderboard exploded');
    return <p>Leaderboard rows</p>;
  },
}));

const STATS: GameStats = {
  profile_id: 'p1',
  game_id: 'tic-tac-toe',
  mmr: 1012,
  wins: 7,
  losses: 2,
  draws: 0,
  streak: 1,
  best_streak: 4,
  matches_played: 9,
  updated_at: '2026-11-30T10:00:00Z',
};

describe('ProgressOverlay', () => {
  let root: Root;
  let container: HTMLDivElement;
  let onClose: ReturnType<typeof vi.fn<() => void>>;
  let updateMyProfile: ReturnType<typeof vi.fn<AuthApi['updateMyProfile']>>;

  beforeEach(() => {
    onClose = vi.fn<() => void>();
    updateMyProfile = vi.fn<AuthApi['updateMyProfile']>(async () => {});
    vi.mocked(useAuth).mockReturnValue({
      configured: true,
      loading: false,
      userId: 'p1',
      isAnonymous: false,
      profile: { id: 'p1', display_name: 'Ada', avatar_seed: 'ada', xp: 120, level: 3 },
      ensureSignedIn: async () => 'p1',
      updateMyProfile,
    } as unknown as AuthApi);
    vi.mocked(getGameStats).mockResolvedValue([STATS]);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    leaderboard.crash = false;
    localStorage.clear();
    vi.clearAllMocks();
  });

  const render = () =>
    act(async () => {
      root.render(
        <GamesLocaleProvider>
          <ProgressOverlay onClose={onClose} />
        </GamesLocaleProvider>,
      );
    });

  const button = (text: string) =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === text,
    );

  it('shows the signed-in profile with its stats', async () => {
    await render();

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-label')).toBe('Profile');
    expect(dialog?.textContent).toContain('Ada');
    expect(dialog?.textContent).toContain('Level 3');
    expect(dialog?.textContent).toContain('Wins');
    expect(dialog?.textContent).toContain('7');
  });

  it('marks an admin, counts XP, and labels each past match won or lost', async () => {
    vi.mocked(useAuth).mockReturnValue({
      configured: true,
      loading: false,
      userId: 'p1',
      isAnonymous: false,
      profile: {
        id: 'p1',
        display_name: 'Ada',
        avatar_seed: 'ada',
        xp: 120,
        level: 3,
        is_admin: true,
      },
      ensureSignedIn: async () => 'p1',
      updateMyProfile,
    } as unknown as AuthApi);
    const entry = (id: string, placement: number) =>
      ({ id, placement, match: { game_id: 'tic-tac-toe' } }) as unknown as MatchHistoryEntry;
    vi.mocked(getMatchHistory).mockResolvedValue([entry('m1', 1), entry('m2', 2)]);
    await render();

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Admin');
    expect(dialog?.textContent).toContain('120 XP');
    const rows = [...container.querySelectorAll('.game-history-row')].map((row) =>
      row.lastElementChild?.textContent?.trim(),
    );
    expect(rows).toEqual(['Won', 'Lost']);
  });

  it('renames on submit and puts focus back on the name', async () => {
    await render();
    await act(async () => button('Ada')?.click());

    const input = container.querySelector<HTMLInputElement>('input[aria-label="Edit name"]');
    expect(input?.getAttribute('autocomplete')).toBe('nickname');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'Bea');
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      input?.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(updateMyProfile).toHaveBeenCalledWith({ display_name: 'Bea' });
    expect(container.querySelector('input[aria-label="Edit name"]')).toBeNull();
    expect(document.activeElement).toBe(button('Ada'));
  });

  it('cancels a rename with Escape without closing the panel', async () => {
    await render();
    await act(async () => button('Ada')?.click());

    const input = container.querySelector<HTMLInputElement>('input[aria-label="Edit name"]');
    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(updateMyProfile).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Ada'));
  });

  it('keeps the tabs and Close working when one tab fails to render', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    leaderboard.crash = true;
    await render();

    await act(async () => button('Leaderboards')?.click());

    expect(container.textContent).toContain('Could not load the leaderboard');
    expect(button('Try again')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Close"]')).toBeTruthy();

    await act(async () => button('Profile')?.click());
    expect(container.textContent).toContain('Ada');
  });
});
