/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { useAuth, type AuthApi } from '../auth';
import { leaderboardGlobal } from '../data/db';
import { GamesLocaleProvider } from '../locale';
import { GAME_LOCALE_KEY } from '../locale/types';
import { LeaderboardTab } from './LeaderboardTab';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

vi.mock('../auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth')>();
  return { ...actual, useAuth: vi.fn() };
});

vi.mock('../data/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/db')>();
  return { ...actual, leaderboardGlobal: vi.fn() };
});

describe('LeaderboardTab', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue({ configured: true, loading: false } as unknown as AuthApi);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.clearAllMocks();
  });

  const render = async () => {
    await act(async () => {
      root.render(
        <GamesLocaleProvider>
          <LeaderboardTab />
        </GamesLocaleProvider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it('names the loading state for assistive tech', async () => {
    vi.mocked(leaderboardGlobal).mockReturnValue(new Promise(() => {}));
    await render();

    const status = container.querySelector('[role="status"][aria-busy="true"]');
    expect(status?.textContent).toBe('Loading…');
  });

  it('reports a failed load and retries it', async () => {
    vi.mocked(leaderboardGlobal).mockRejectedValue(new Error('Server unavailable'));
    await render();

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not load the leaderboard');
    expect(alert?.textContent).toContain('Server unavailable');

    const retry = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Try again',
    );
    expect(retry).toBeDefined();
    await act(async () => retry?.click());
    expect(leaderboardGlobal).toHaveBeenCalledTimes(2);
  });

  it('localizes the failure in Arabic', async () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    vi.mocked(leaderboardGlobal).mockRejectedValue(new Error('down'));
    await render();

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('تعذّر تحميل المتصدرين');
    expect(alert?.textContent).toContain('حاول مرة أخرى');
    expect(alert?.textContent).not.toContain('Try again');
  });

  it('shows when the board was last read and reads it again on Refresh', async () => {
    vi.mocked(leaderboardGlobal).mockResolvedValue([]);
    await render();

    expect(container.querySelector('time')?.parentElement?.textContent).toBe('Updated just now');
    const refresh = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Refresh',
    );
    expect(refresh).toBeDefined();
    await act(async () => refresh?.click());
    expect(leaderboardGlobal).toHaveBeenCalledTimes(2);
  });

  it('words the refresh and how long ago it ran in Arabic', async () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    vi.mocked(leaderboardGlobal).mockResolvedValue([]);
    await render();

    expect(container.querySelector('time')?.parentElement?.textContent).toBe('آخر تحديث الآن');
    const labels = [...container.querySelectorAll('button')].map((button) => button.textContent);
    expect(labels).toContain('تحديث');
    expect(labels).not.toContain('Refresh');
  });
});
