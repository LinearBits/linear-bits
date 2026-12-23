/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamesLocaleProvider } from '../locale';
import type { GameDef } from '../types';
import { PlayStage } from './PlayStage';

const room = vi.hoisted(() => ({
  sharedState: {} as Record<string, unknown>,
  publishState: vi.fn(() => true),
  role: 'host',
  isSpectator: false,
  players: [],
  spectators: [],
  self: { id: 'host-1', name: 'Host' },
  send: () => {},
  subscribe: () => () => {},
  subscribeState: () => () => {},
  serverClockOffset: () => null,
  peer: null,
}));

vi.mock('../net/useGameRoom', () => ({ useGameRoom: () => room }));
vi.mock('../room/Roster', () => ({ Roster: () => null }));
vi.mock('../room/ChatDock', () => ({ ChatDock: () => null }));
vi.mock('../../lib/utils/audio', () => ({ usePlayCue: () => () => {} }));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

describe('PlayStage countdown timer cleanup', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clears the countdown interval once expired and cancels pending GO timeout on unmount', () => {
    vi.useFakeTimers();
    const mountSpy = vi.fn();
    const game = {
      id: 'tic-tac-toe',
      name: 'Tic-Tac-Toe',
      tagline: 'Grid duel',
      emoji: '⭕',
      accent: '#6366f1',
      category: 'arcade',
      players: '2 players',
      Component: () => {
        mountSpy();
        return null;
      },
    } as unknown as GameDef;

    room.sharedState = { matchStartAt: Date.now() + 200 };
    const { unmount } = render(
      <GamesLocaleProvider>
        <PlayStage game={game} />
      </GamesLocaleProvider>,
    );

    // Advance past matchStartAt so StartCountdown triggers the 300ms 'GO' timeout.
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(mountSpy).not.toHaveBeenCalled();

    // Unmount before the 300ms 'GO' timeout fires: both interval and timeout must be cleared.
    unmount();
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(mountSpy).not.toHaveBeenCalled();
  });

  it('hands focus from the stage to the game when the countdown ends', () => {
    vi.useFakeTimers();
    function Board() {
      const cell = useRef<HTMLButtonElement>(null);
      useEffect(() => {
        if (document.activeElement === document.body) cell.current?.focus();
      }, []);
      return (
        <button tabIndex={0} ref={cell} type="button">
          Cell
        </button>
      );
    }
    const game = { id: 'tic-tac-toe', category: 'couple', Component: Board } as unknown as GameDef;
    room.sharedState = { matchStartAt: Date.now() + 200 };
    const { unmount } = render(
      <GamesLocaleProvider>
        <PlayStage game={game} />
      </GamesLocaleProvider>,
    );
    act(() => screen.getByRole('region').focus());

    act(() => {
      vi.advanceTimersByTime(800);
    });

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cell' }));
    unmount();
  });
});

describe('PlayStage crash isolation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the match chrome when the game itself fails to render', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const game = {
      id: 'tic-tac-toe',
      category: 'board',
      Component: () => {
        throw new Error('board exploded');
      },
    } as unknown as GameDef;
    room.sharedState = { matchStartAt: Date.now() - 1000 };

    const { unmount } = render(
      <GamesLocaleProvider>
        <PlayStage game={game} />
      </GamesLocaleProvider>,
    );

    expect(screen.getByText('Could not show the game.')).toBeTruthy();
    expect(screen.getByText('The chat and the rest of the room still work.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Change game/ })).toBeTruthy();
    expect(screen.getByRole('region').getAttribute('tabindex')).toBe('-1');
    unmount();
  });

  it('moves focus to Try again when the game crashes as it mounts, and back into the game after', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    const game = {
      id: 'tic-tac-toe',
      category: 'couple',
      Component: () => {
        if (fail) throw new Error('board exploded');
        return (
          <button tabIndex={0} type="button">
            Board ready
          </button>
        );
      },
    } as unknown as GameDef;
    room.sharedState = { matchStartAt: Date.now() - 1000 };

    const { unmount } = render(
      <GamesLocaleProvider>
        <PlayStage game={game} />
      </GamesLocaleProvider>,
    );

    const retry = screen.getByRole('button', { name: 'Try again' });
    expect(document.activeElement).toBe(retry);

    fail = false;
    fireEvent.click(retry);
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Board ready' }));
    unmount();
  });
});

describe('PlayStage change game', () => {
  afterEach(() => {
    room.publishState.mockClear();
  });

  const renderStage = () => {
    const game = {
      id: 'tic-tac-toe',
      category: 'couple',
      Component: () => null,
    } as unknown as GameDef;
    room.sharedState = { game: 'tic-tac-toe', started: true, matchStartAt: Date.now() - 1000 };
    return render(
      <GamesLocaleProvider>
        <PlayStage game={game} />
      </GamesLocaleProvider>,
    );
  };

  it('asks before ending the match for everyone, and keeps playing on cancel', () => {
    const { unmount } = renderStage();

    act(() => screen.getByRole('button', { name: /Change game/ }).click());
    const dialog = screen.getByRole('alertdialog', { name: 'End this match for everyone?' });
    act(() => within(dialog).getByRole('button', { name: 'Keep playing' }).click());

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(room.publishState).not.toHaveBeenCalled();
    unmount();
  });

  it('ends the match once the host confirms', () => {
    const { unmount } = renderStage();

    act(() => screen.getByRole('button', { name: /Change game/ }).click());
    const dialog = screen.getByRole('alertdialog', { name: 'End this match for everyone?' });
    act(() => within(dialog).getByRole('button', { name: 'Change game' }).click());

    expect(room.publishState).toHaveBeenCalledWith(
      expect.objectContaining({ game: null, started: false }),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    unmount();
  });
});
