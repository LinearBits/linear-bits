/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { GamesRoot } from './GamesRoot';

const { useSiteConfig, getGame } = vi.hoisted(() => ({
  useSiteConfig: vi.fn(),
  getGame: vi.fn(),
}));

vi.mock('@/platform/config/siteConfigContext', () => ({ useSiteConfig }));
vi.mock('./registry', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./registry')>()),
  getGame,
}));

it('explains a missing game and links back to the arcade', () => {
  useSiteConfig.mockReturnValue({ config: { featureFlags: { games: true } } });
  getGame.mockReturnValue(undefined);
  render(
    <MemoryRouter initialEntries={['/games/play/unknown']}>
      <GamesRoot entry={{ screen: 'play', gameId: 'unknown' }} />
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { name: 'Game not found' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Browse games' }).getAttribute('href')).toBe('/games');
});

it('preserves the games feature gate before looking up a game', () => {
  useSiteConfig.mockReturnValue({ config: { featureFlags: { games: false } } });
  render(
    <MemoryRouter>
      <GamesRoot entry={{ screen: 'play', gameId: 'unknown' }} />
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { name: 'Games are unavailable' })).toBeTruthy();
  expect(getGame).not.toHaveBeenCalled();
});

it('uses the workspace main landmark through the arcade gallery and join lobby', async () => {
  useSiteConfig.mockReturnValue({ config: { featureFlags: { games: true } } });
  render(
    <MemoryRouter initialEntries={['/games']}>
      <main aria-label="Workspace">
        <GamesRoot entry={{ screen: 'games' }} />
      </main>
    </MemoryRouter>,
  );

  const join = await screen.findByRole('button', { name: 'Have a code? Join a room' });
  expect(screen.getAllByRole('main')).toHaveLength(1);

  fireEvent.click(join);
  await screen.findByRole('button', { name: 'Join room' });
  expect(screen.getAllByRole('main')).toHaveLength(1);
});
