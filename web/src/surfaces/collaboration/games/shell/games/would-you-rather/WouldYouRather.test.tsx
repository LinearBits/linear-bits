/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WouldYouRather } from './WouldYouRather';

const { room, send } = vi.hoisted(() => ({
  room: { role: 'host' as 'host' | 'guest' },
  send: vi.fn(),
}));

vi.mock('../../net/useGameRoom', () => {
  const host = { id: 'host', name: 'Hana', role: 'host' };
  const guest = { id: 'guest', name: 'Omar', role: 'guest' };
  const api = {
    peer: guest,
    players: [host, guest],
    connected: true,
    isSpectator: false,
    sharedState: null,
    publishState: vi.fn(),
    send,
    subscribe: () => () => undefined,
  };
  return {
    useGameRoom: () => ({
      ...api,
      role: room.role,
      self: room.role === 'host' ? host : guest,
      peer: room.role === 'host' ? guest : host,
    }),
  };
});

vi.mock('../../net/useMatchReporter', () => ({
  useMatchReporter: () => ({ report: vi.fn() }),
}));

vi.mock('../../locale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../locale')>()),
  useGamesLocale: () => ({ locale: 'en' }),
}));

afterEach(() => {
  room.role = 'host';
  send.mockClear();
});

describe('Would You Rather', () => {
  it('lets the host pick the vibe, then opens the first question with focus on option A', () => {
    render(<WouldYouRather />);

    expect(screen.getByRole('group', { name: 'Pick your vibe' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Fun/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Mix of everything' }));

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: 'start' }));
    expect(screen.getByText('Tap to pick your answer!')).toBeTruthy();
    expect(document.activeElement?.textContent).toMatch(/^A/);
  });

  it('keeps a guest waiting while the host chooses', () => {
    room.role = 'guest';
    render(<WouldYouRather />);

    expect(screen.getByRole('status').textContent).toContain('Host is choosing the vibe…');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
