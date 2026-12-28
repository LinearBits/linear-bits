/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReclaimFocus } from '../games/shared/a11y';
import { GamesLocaleProvider } from '../locale';
import { ALL_GAMES } from '../registry';
import { HubView } from './HubView';

const hoisted = vi.hoisted(() => ({
  announce: vi.fn(),
  mapCrashes: false,
  probeGame: false,
  desktop: true,
  room: {
    sharedState: {} as Record<string, unknown>,
    publishState: () => true,
    role: 'host',
    isSpectator: false,
    playerCount: 1,
    capacity: 8,
    waiting: false,
    room: 'ABCD',
    self: { id: 'host-1', name: 'Host' },
    players: [{ id: 'host-1', name: 'Host', role: 'host' }],
    spectators: [],
    send: () => {},
    subscribe: () => () => {},
    requestSeat: () => {},
  },
  comms: {
    ready: false,
    setReady: () => {},
    readyIds: new Set<string>(),
    standings: {},
    reactions: [],
    sendReaction: () => {},
  },
}));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce: hoisted.announce,
}));
// The SDK's no-matches card announces through the design kit directly.
vi.mock('@linearbits/design/ui/announce', () => ({ announce: hoisted.announce }));
vi.mock('../net/useGameRoom', () => ({ useGameRoom: () => hoisted.room }));
vi.mock('@linearbits/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/realtime')>()),
  useRoomComms: () => hoisted.comms,
}));
vi.mock('../room/ChatDock', () => ({ ChatDock: () => <p>Room chat</p> }));
vi.mock('../../lib/utils/audio', () => ({ usePlayCue: () => () => {} }));
vi.mock('../../lib/utils/useMediaQuery', () => ({
  useMediaQuery: () => hoisted.desktop,
  useReducedMotion: () => true,
}));
vi.mock('./GamesHubCanvas', () => ({
  GamesHubCanvas: () => {
    if (hoisted.mapCrashes) throw new Error('map exploded');
    return <p>Games map</p>;
  },
}));
vi.mock('../registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../registry')>();
  return {
    ...actual,
    getGame: (id: string | null | undefined) => {
      const game = actual.getGame(id);
      return game && hoisted.probeGame ? { ...game, Component: ProbeGame } : game;
    },
  };
});

/** A game whose move buttons leave while a round is revealed, then reclaim focus. */
function ProbeGame() {
  const { phase, round } = hoisted.room.sharedState as { phase?: string; round?: number };
  const moves = useRef<HTMLDivElement>(null);
  useReclaimFocus(moves, phase === 'pick', round);
  return phase === 'pick' ? (
    <div ref={moves}>
      <button tabIndex={0} type="button">
        Move
      </button>
    </div>
  ) : (
    <p>Revealing</p>
  );
}

const renderHub = () =>
  render(
    <GamesLocaleProvider>
      <HubView />
    </GamesLocaleProvider>,
  );

describe('HubView', () => {
  beforeEach(() => {
    hoisted.mapCrashes = false;
    hoisted.probeGame = false;
    hoisted.desktop = true;
    hoisted.room.sharedState = {};
    hoisted.announce.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('lists every game in the sidebar and the grid, with the count', () => {
    renderHub();

    const sidebar = screen.getByRole('complementary', { name: 'Games' });
    expect(within(sidebar).getByText(`${ALL_GAMES.length} games`)).toBeTruthy();
    expect(within(sidebar).getAllByRole('button', { name: /^Stage: / })).toHaveLength(
      ALL_GAMES.length,
    );
    expect(document.querySelectorAll('.game-grid__card')).toHaveLength(ALL_GAMES.length);
    expect(screen.getByText('Room chat')).toBeTruthy();
  });

  it('lets the sidebar count speak a search with no matches, without the grid saying it again', () => {
    renderHub();
    const sidebar = screen.getByRole('complementary', { name: 'Games' });

    fireEvent.change(within(sidebar).getByLabelText('Search games'), {
      target: { value: 'no such game here' },
    });

    expect(within(sidebar).getByText('0 games')).toBeTruthy();
    expect(screen.getAllByText('No games match')).toHaveLength(2);
    expect(screen.getAllByText('Try fewer filters or a different search.')).toHaveLength(2);
    expect(hoisted.announce).not.toHaveBeenCalledWith('No games match');
  });

  it('announces a search with no matches once the sidebar and its count fold away', () => {
    renderHub();
    fireEvent.change(screen.getByLabelText('Search games'), {
      target: { value: 'no such game here' },
    });

    act(() => screen.getByRole('button', { name: 'Collapse sidebar' }).click());

    expect(screen.getByText('No games match')).toBeTruthy();
    expect(hoisted.announce).toHaveBeenCalledWith('No games match');
  });

  it('falls back to the grid when the map cannot render, keeping the room usable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    hoisted.mapCrashes = true;
    renderHub();

    fireEvent.click(screen.getByRole('button', { name: 'Map' }));

    expect(screen.queryByText('Games map')).toBeNull();
    expect(document.querySelectorAll('.game-grid__card')).toHaveLength(ALL_GAMES.length);
    expect(screen.getByText('Room chat')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Invite' })).toBeTruthy();
    expect(
      screen
        .getByText('The map could not load, so the games are shown as a grid.')
        .getAttribute('role'),
    ).toBe('status');
  });

  it('keeps focus on the sidebar toggle when it collapses and expands', () => {
    renderHub();

    act(() => screen.getByRole('button', { name: 'Collapse sidebar' }).click());
    const expand = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(document.activeElement).toBe(expand);

    act(() => expand.click());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Collapse sidebar' }));
  });

  const rerenderHub = (rerender: (ui: ReactElement) => void) =>
    rerender(
      <GamesLocaleProvider>
        <HubView />
      </GamesLocaleProvider>,
    );

  it('lands on the game the match was about when the match closes under focus', () => {
    hoisted.room.sharedState = {
      game: 'tic-tac-toe',
      started: true,
      matchStartAt: Date.now() + 60_000,
    };
    const { rerender, unmount } = renderHub();
    const changeGame = screen.getByRole('button', { name: /Change game/ });
    act(() => changeGame.focus());

    hoisted.room.sharedState = {};
    rerenderHub(rerender);

    expect(document.activeElement?.getAttribute('data-game-action')).toBe('tic-tac-toe');
    unmount();
  });

  it('lands on the match when it starts under focus', () => {
    hoisted.room.sharedState = { game: 'tic-tac-toe' };
    const { rerender, unmount } = renderHub();
    act(() => screen.getByRole('button', { name: /Change game/ }).focus());

    hoisted.room.sharedState = {
      game: 'tic-tac-toe',
      started: true,
      matchStartAt: Date.now() + 60_000,
    };
    rerenderHub(rerender);

    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Tic Tac Toe' }));
    unmount();
  });

  it('leaves focus to the game while a match runs, so its next move can reclaim it', () => {
    hoisted.probeGame = true;
    const match = { game: 'tic-tac-toe', started: true, matchStartAt: Date.now() - 1000 };
    hoisted.room.sharedState = { ...match, phase: 'reveal', round: 0 };
    const { rerender, unmount } = renderHub();
    hoisted.room.sharedState = { ...match, phase: 'pick', round: 1 };
    rerenderHub(rerender);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move' }));

    hoisted.room.sharedState = { ...match, phase: 'reveal', round: 1 };
    rerenderHub(rerender);
    expect(document.activeElement).toBe(document.body);

    hoisted.room.sharedState = { ...match, phase: 'pick', round: 2 };
    rerenderHub(rerender);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move' }));
    unmount();
  });

  it('parks focus on the roulette when the spin hides the focused control, then on the pick', () => {
    vi.useFakeTimers();
    hoisted.room.sharedState = { game: 'tic-tac-toe' };
    const { rerender, unmount } = renderHub();
    const dock = screen.getByRole('button', { name: /Change game/ });
    act(() => dock.focus());

    hoisted.room.sharedState = { game: 'memory', spinRevealAt: Date.now() + 1600 };
    rerenderHub(rerender);

    const landing = document.activeElement;
    expect(landing?.hasAttribute('data-hub-landing')).toBe(true);
    expect(landing?.textContent).toContain('Rolling the dice');

    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(document.activeElement?.getAttribute('data-game-action')).toBe('memory');
    unmount();
  });

  it('keeps the roulette pick out of focus until it is revealed', () => {
    vi.useFakeTimers();
    const { rerender, unmount } = renderHub();
    expect(document.activeElement).toBe(document.body);

    hoisted.room.sharedState = { game: 'tic-tac-toe', spinRevealAt: Date.now() + 1600 };
    rerender(
      <GamesLocaleProvider>
        <HubView />
      </GamesLocaleProvider>,
    );
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(document.activeElement).toBe(document.body);

    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(document.activeElement?.getAttribute('data-game-action')).toBe('tic-tac-toe');
    unmount();
  });
});
