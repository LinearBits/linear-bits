/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Choice } from './logic';
import { RockPaperScissors } from './RockPaperScissors';

type Msg = { kind: 'pick'; round: number; choice: Choice };
type Seat = { id: string; name: string; role: string };

const { announce, send, room } = vi.hoisted(() => {
  const host: Seat = { id: 'host', name: 'Hana', role: 'host' };
  const guest: Seat = { id: 'guest', name: 'Omar', role: 'guest' };
  const playing = { self: host, peer: guest as Seat | null, players: [host, guest] };
  return {
    announce: vi.fn(),
    send: vi.fn(),
    room: {
      receive: null as ((msg: Msg, fromId: string) => void) | null,
      host,
      guest,
      playing,
      seats: { ...playing, isSpectator: false },
    },
  };
});

vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce,
}));

vi.mock('../../net/useGameRoom', () => {
  const api = {
    connected: true,
    role: 'host',
    sharedState: null,
    publishState: vi.fn(),
    send,
    subscribe: (handler: (msg: Msg, fromId: string) => void) => {
      room.receive = handler;
      return () => undefined;
    },
  };
  return { useGameRoom: () => ({ ...api, ...room.seats }) };
});

vi.mock('../../net/useMatchReporter', () => ({
  useMatchReporter: () => ({ report: vi.fn() }),
}));

vi.mock('../../locale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../locale')>()),
  useGamesLocale: () => ({ locale: 'en' }),
}));

const choice = (label: string) => screen.getByRole('button', { name: new RegExp(label) });

function playRound(round: number, mine: string, theirs: Choice) {
  fireEvent.click(choice(mine));
  act(() => room.receive?.({ kind: 'pick', round, choice: theirs }, 'guest'));
  act(() => vi.advanceTimersByTime(2_100));
}

beforeEach(() => {
  vi.useFakeTimers();
  announce.mockClear();
  send.mockClear();
  room.seats = { ...room.playing, isSpectator: false };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Rock Paper Scissors', () => {
  it('opens a best-of-five round with the three throws and focus on the first', () => {
    render(<RockPaperScissors />);

    expect(screen.getByText(/First to 3 wins/)).toBeTruthy();
    expect(screen.getByText('Make your move')).toBeTruthy();
    expect(screen.getByText('vs')).toBeTruthy();
    expect(document.activeElement).toBe(choice('Rock'));
    expect(choice('Paper')).toBeTruthy();
    expect(choice('Scissors')).toBeTruthy();
  });

  it('reads each round and the match result, then focuses the rematch', () => {
    render(<RockPaperScissors />);

    playRound(0, 'Rock', 'scissors');
    expect(send).toHaveBeenCalledWith({ kind: 'pick', round: 0, choice: 'rock' });
    expect(announce).toHaveBeenLastCalledWith('You take it! 🙌');

    act(() => vi.advanceTimersByTime(2_000));
    expect(document.activeElement).toBe(choice('Rock'));

    playRound(1, 'Rock', 'scissors');
    act(() => vi.advanceTimersByTime(2_000));
    playRound(2, 'Rock', 'scissors');
    act(() => vi.advanceTimersByTime(2_000));

    expect(announce).toHaveBeenLastCalledWith('🎉 You win!');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rematch' }));
  });

  it('shows a spectator the result when the second seat wins', () => {
    const watcher: Seat = { id: 'watcher', name: 'Wael', role: 'spectator' };
    room.seats = {
      self: watcher,
      peer: room.host,
      players: room.playing.players,
      isSpectator: true,
    };
    render(<RockPaperScissors />);

    for (const round of [0, 1, 2]) {
      act(() => {
        room.receive?.({ kind: 'pick', round, choice: 'scissors' }, 'host');
        room.receive?.({ kind: 'pick', round, choice: 'rock' }, 'guest');
      });
      act(() => vi.advanceTimersByTime(2_100));
      act(() => vi.advanceTimersByTime(2_000));
    }

    expect(announce).toHaveBeenLastCalledWith('🏆 Winner: Omar');
    expect(screen.getByText('Hana 0', { exact: false }).textContent).toBe('Omar 3 · Hana 0');
  });

  it('keeps the result when the winner leaves after the match', () => {
    const view = render(<RockPaperScissors />);
    for (const round of [0, 1, 2]) {
      playRound(round, 'Scissors', 'rock');
      act(() => vi.advanceTimersByTime(2_000));
    }
    expect(announce).toHaveBeenLastCalledWith('Omar wins');

    room.seats = { self: room.host, peer: null, players: [room.host], isSpectator: false };
    view.rerender(<RockPaperScissors />);

    expect(announce).toHaveBeenLastCalledWith('Omar wins');
    expect(screen.getByText('Hana 0', { exact: false }).textContent).toBe('Omar 3 · Hana 0');
    expect(screen.queryByText('🎉 You win!')).toBeNull();
  });
});
