/** @vitest-environment happy-dom */
import { createElement, type ReactNode } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { GamesLocaleProvider } from '../locale';
import { GAME_LOCALE_KEY } from '../locale/types';
import { useSeat } from './room';
import { useBoardLocalMatch } from './useBoardLocalMatch';

const room = vi.hoisted(() => {
  const self = { id: 'me', name: '' };
  return {
    connected: true,
    waiting: false,
    self,
    players: [self, { id: 'friend', name: '' }],
    send: () => undefined,
    subscribe: () => () => undefined,
  };
});
const history = vi.hoisted(() => ({ saveLocalMatch: vi.fn() }));

vi.mock('../realtime', () => ({ useGameRoom: () => room }));
vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));
vi.mock('../auth', () => ({
  useAuth: () => ({ userId: null, profile: null, isAnonymous: true }),
}));
vi.mock('../data/localHistory', () => ({ saveLocalMatch: history.saveLocalMatch }));
vi.mock('../data/db', () => ({ submitMatchResult: vi.fn() }));
vi.mock('../../platform', () => ({ isPlatformConfigured: async () => false }));
vi.mock('../../store/games/lobbyPrefs', () => ({ readLobbyPlayerName: () => '' }));

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(GamesLocaleProvider, null, children);

describe('useBoardLocalMatch', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    history.saveLocalMatch.mockReset();
  });

  it('records the same seat names in every arcade language', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    const seat = renderHook(() => useSeat(), { wrapper });
    expect(seat.result.current.seatName(1)).toBe('اللاعب 2');

    renderHook(() => useBoardLocalMatch('connect-four', { done: true, winner: 0, roundKey: 1 }), {
      wrapper,
    });

    expect(history.saveLocalMatch).toHaveBeenCalledTimes(1);
    expect(history.saveLocalMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        myName: 'You',
        placement: 1,
        opponents: [{ name: 'Player 2', score: 0, placement: 2 }],
      }),
    );
  });
});
