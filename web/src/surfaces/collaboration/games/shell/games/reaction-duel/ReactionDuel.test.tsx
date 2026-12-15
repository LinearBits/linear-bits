/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReactionDuel } from './ReactionDuel';

type Msg = { kind: 'tap'; round: number; ms: number };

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

beforeEach(() => {
  vi.useFakeTimers();
  announce.mockClear();
  send.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Reaction Duel', () => {
  it('arms the first round with the tap zone focused', () => {
    render(<ReactionDuel />);

    expect(screen.getByText('Omar')).toBeTruthy();
    const zone = screen.getByRole('button', { name: 'Wait for green…' });
    expect(document.activeElement).toBe(zone);
  });

  it('reads who took the round', () => {
    render(<ReactionDuel />);

    act(() => vi.advanceTimersByTime(3_600));
    expect(send).toHaveBeenCalledWith({ kind: 'go', round: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'TAP!' }));
    act(() => room.receive?.({ kind: 'tap', round: 0, ms: 5_000 }, 'guest'));

    expect(announce).toHaveBeenLastCalledWith('You took it! 🙌');
  });

  it('gives the host no second tap after a false start', () => {
    render(<ReactionDuel />);
    fireEvent.click(screen.getByRole('button', { name: 'Wait for green…' }));
    act(() => vi.advanceTimersByTime(3_600));
    expect(screen.queryByRole('button', { name: 'TAP!' })).toBeNull();
  });
});
