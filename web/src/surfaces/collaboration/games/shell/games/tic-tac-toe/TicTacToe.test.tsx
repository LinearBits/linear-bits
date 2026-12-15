/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TicTacToe } from './TicTacToe';

type Msg = { kind: 'move'; index: number; gen: number } | { kind: 'rematch'; gen: number };

const { announce, send, room } = vi.hoisted(() => ({
  announce: vi.fn(),
  send: vi.fn(),
  room: { receive: null as ((msg: Msg, fromId: string) => void) | null },
}));

vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce,
}));

vi.mock('../../net/useGameRoom', () => {
  const host = { id: 'host', name: 'Hana', role: 'host' };
  const guest = { id: 'guest', name: 'Omar', role: 'guest' };
  const api = {
    self: host,
    peer: guest,
    players: [host, guest],
    connected: true,
    isSpectator: false,
    role: 'host',
    sharedState: null,
    publishState: vi.fn(),
    send,
    subscribe: (handler: (msg: Msg, fromId: string) => void) => {
      room.receive = handler;
      return () => undefined;
    },
  };
  return { useGameRoom: () => api };
});

vi.mock('../../net/useMatchReporter', () => ({
  useMatchReporter: () => ({ report: vi.fn() }),
}));

vi.mock('../../locale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../locale')>()),
  useGamesLocale: () => ({ locale: 'en' }),
}));

const cell = (row: number, column: number) =>
  screen.getByRole('button', { name: new RegExp(`^Row ${row}, column ${column},`) });

const play = (row: number, column: number) => {
  const target = cell(row, column);
  target.focus();
  fireEvent.click(target);
};

const peerPlays = (index: number) =>
  act(() => room.receive?.({ kind: 'move', index, gen: 0 }, 'guest'));

beforeEach(() => {
  announce.mockClear();
  send.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Tic-Tac-Toe', () => {
  it('opens on an empty board with the host to move and focus on the first cell', () => {
    render(<TicTacToe />);

    expect(screen.getByRole('group', { name: 'tic-tac-toe board' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /, empty$/ })).toHaveLength(9);
    expect(screen.getByText('Your move · X')).toBeTruthy();
    expect(document.activeElement).toBe(cell(1, 1));
  });

  it("reads the opponent's move aloud and hands focus back to the board", () => {
    render(<TicTacToe />);

    play(1, 1);
    expect(send).toHaveBeenCalledWith({ kind: 'move', index: 0, gen: 0 });

    peerPlays(4);
    expect(announce).toHaveBeenCalledWith('Row 2, column 2, O');
    expect(document.activeElement).toBe(cell(1, 2));
  });

  it('reads the result and moves focus to the rematch button', () => {
    render(<TicTacToe />);

    play(1, 1);
    peerPlays(3);
    play(1, 2);
    peerPlays(4);
    play(1, 3);

    expect(announce).toHaveBeenLastCalledWith('🎉 You win!');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Run it back' }));
  });

  it("reads the opponent's winning move and the result in one announcement", () => {
    render(<TicTacToe />);

    play(1, 1);
    peerPlays(3);
    play(1, 2);
    peerPlays(4);
    play(3, 3);
    peerPlays(5);

    expect(announce).toHaveBeenLastCalledWith('Row 2, column 3, O. Omar wins');
    expect(announce).not.toHaveBeenCalledWith('Row 2, column 3, O');
    expect(announce).toHaveBeenCalledWith('Row 2, column 2, O');
  });

  it('says when the clock ran out and a cell was played for you', () => {
    vi.useFakeTimers();
    render(<TicTacToe />);

    act(() => vi.advanceTimersByTime(15_500));

    expect(send).toHaveBeenCalledWith({ kind: 'move', index: 0, gen: 0 });
    expect(announce).toHaveBeenCalledWith('Time up — auto-played');
  });
});
