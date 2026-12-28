/** @vitest-environment happy-dom */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Roster } from './Roster';

vi.mock('../locale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../locale')>()),
  useGamesLocale: () => ({ locale: 'en' }),
}));

vi.mock('../net/useGameRoom', () => {
  const host = { id: 'host', name: 'Hana', role: 'host' };
  const guest = { id: 'guest', name: 'Omar', role: 'guest' };
  return {
    useGameRoom: () => ({
      self: guest,
      players: [host, guest],
      spectators: [{ id: 'fan', name: 'Laila', role: 'spectator' }],
    }),
  };
});

vi.mock('@linearbits/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/realtime')>()),
  useRoomComms: () => ({ readyIds: new Set(['guest']), reactions: [] }),
}));

describe('Roster', () => {
  it('lists the seated players with host, you and ready badges, and counts the watchers', () => {
    render(<Roster />);

    const players = screen.getByRole('list', { name: 'Players' });
    const [hostChip, guestChip] = within(players).getAllByRole('listitem');
    expect(within(hostChip!).getByRole('img', { name: 'Host' })).toBeTruthy();
    expect(guestChip!.textContent).toContain('(You)');
    expect(within(guestChip!).getByRole('img', { name: 'Ready' })).toBeTruthy();
    expect(screen.getByText('1 watching')).toBeTruthy();
  });
});
