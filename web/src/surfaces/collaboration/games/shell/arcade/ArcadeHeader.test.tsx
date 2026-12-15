/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArcadeHeader } from './ArcadeHeader';

vi.mock('./SettingsPopover', () => ({ SettingsPopover: () => null }));

const labels = {
  leaveRoom: 'Leave room',
  profile: 'Your progress',
  playersHere: (players: number, capacity: number) => `${players}/${capacity} players`,
  watching: (spectators: number) => `${spectators} watching`,
};

function header(live: boolean) {
  return (
    <ArcadeHeader
      muted={false}
      room={live ? 'ABCD' : null}
      open={live}
      reconnecting={false}
      live={live}
      playerCount={2}
      capacity={8}
      spectatorCount={0}
      canChangeLocale
      labels={labels}
      onToggleMuted={vi.fn()}
      onDisconnect={vi.fn()}
      onOpenProfile={vi.fn()}
    />
  );
}

describe('ArcadeHeader', () => {
  it('shows the live room and moves focus to progress after leaving it', () => {
    const { rerender } = render(header(true));

    expect(screen.getByText('ABCD')).toBeTruthy();
    expect(screen.getByText('2/8 players')).toBeTruthy();
    screen.getByRole('button', { name: 'Leave room' }).focus();

    rerender(header(false));

    expect(screen.queryByRole('button', { name: 'Leave room' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Your progress' }));
  });

  it('leaves focus alone on a page that was never in a room', () => {
    render(header(false));
    expect(document.activeElement).toBe(document.body);
  });
});
