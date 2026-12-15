/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { GamesEntry } from './lib/navigation';
import { GamesApp } from './GamesApp';

vi.mock('./shell/GamesRoot', () => ({
  GamesRoot: ({ entry }: { entry: GamesEntry }) => <output>{JSON.stringify(entry)}</output>,
}));

function entryAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <GamesApp />
    </MemoryRouter>,
  );
  return JSON.parse(screen.getByRole('status').textContent ?? 'null') as GamesEntry;
}

describe('GamesApp', () => {
  it.each([
    ['/games', { screen: 'games' }],
    ['/games/tools', { screen: 'tools' }],
    ['/games/timer', { screen: 'tool', tool: 'shared-timer' }],
    ['/games/nope', { screen: 'games' }],
  ] as const)('opens %s', (path, entry) => {
    expect(entryAt(path)).toEqual(entry);
  });

  it('opens an invite link on its room code', () => {
    expect(entryAt('/games/room/abcd')).toEqual({ screen: 'room', room: 'ABCD' });
  });

  it('ignores an unfilled room pattern from a recent-screens link', () => {
    expect(entryAt('/games/room/:roomId')).toEqual({ screen: 'room' });
  });

  it('opens a game page on its game id', () => {
    expect(entryAt('/games/play/chess')).toEqual({ screen: 'play', gameId: 'chess' });
  });

  it('forwards Planning Poker to the interview board', () => {
    const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/games/poker']}>
        <GamesApp />
      </MemoryRouter>,
    );
    expect(replace).toHaveBeenCalledWith('/interview?tool=poker');
    replace.mockRestore();
  });
});
