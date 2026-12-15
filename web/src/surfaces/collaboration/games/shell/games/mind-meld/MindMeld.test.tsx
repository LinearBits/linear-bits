/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MELD_PROMPTS_EN } from './prompts/en';
import { MindMeld } from './MindMeld';

type Msg = { kind: 'answer'; round: number; choice: 0 | 1 };

const { announce, room } = vi.hoisted(() => ({
  announce: vi.fn(),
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
    send: vi.fn(),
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
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Mind Meld', () => {
  it('asks the first this-or-that with both answers and focus on the first', () => {
    render(<MindMeld />);

    const first = MELD_PROMPTS_EN[0]!;
    expect(screen.getByText(first.q)).toBeTruthy();
    expect(screen.getByText('Pick together')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: first.a }));
    expect(screen.getByRole('button', { name: first.b })).toBeTruthy();
  });

  it('reads the summary when the last prompt is revealed and focuses the rematch', () => {
    render(<MindMeld />);

    MELD_PROMPTS_EN.forEach((prompt, round) => {
      fireEvent.click(screen.getByRole('button', { name: prompt.a }));
      act(() => room.receive?.({ kind: 'answer', round, choice: 0 }, 'guest'));
      act(() => vi.advanceTimersByTime(300));
      act(() => vi.advanceTimersByTime(2_200));
    });

    const total = MELD_PROMPTS_EN.length;
    expect(screen.getByText(`In sync ${total} / ${total}`)).toBeTruthy();
    expect(announce).toHaveBeenLastCalledWith(`In sync ${total} / ${total}`);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Run it back' }));
  });
});
