/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { GamesRoot } from '../GamesRoot';
import { GAME_LOCALE_KEY } from '../locale/types';

const { useSiteConfig, reportCrash } = vi.hoisted(() => ({
  useSiteConfig: vi.fn(),
  reportCrash: vi.fn(),
}));

vi.mock('@/platform/config/siteConfigContext', () => ({ useSiteConfig }));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));
vi.mock('../landing/GamesGallery', () => ({
  GamesGallery: () => {
    throw new Error('gallery exploded');
  },
}));
vi.mock('../post-match/ProgressOverlay', () => ({
  ProgressOverlay: () => {
    throw new Error('progress exploded');
  },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  reportCrash.mockClear();
  vi.restoreAllMocks();
});

function renderArcade() {
  useSiteConfig.mockReturnValue({ config: { featureFlags: { games: true } } });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(
    <MemoryRouter initialEntries={['/games']}>
      <GamesRoot entry={{ screen: 'games' }} />
    </MemoryRouter>,
  );
}

it('keeps the arcade header working when the catalog surface crashes', async () => {
  renderArcade();

  expect(await screen.findByText('Could not show the arcade.')).toBeTruthy();
  expect(screen.getByText('The rest of the page still works.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
  expect(reportCrash).toHaveBeenCalledTimes(1);
});

it('shows the crash card in the arcade language', async () => {
  writeStorageText(GAME_LOCALE_KEY, 'ar');
  renderArcade();

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('تعذّر عرض صالة الألعاب.');
  expect(alert.textContent).toContain('بقية الصفحة ما زالت تعمل.');
  expect(alert.textContent).not.toContain('Try again');
});

it('floats the progress crash card over the page, with a way to close it', async () => {
  renderArcade();
  await screen.findByText('Could not show the arcade.');

  const profile = screen.getByRole('button', { name: 'Profile' });
  profile.focus();
  fireEvent.click(profile);

  const card = await screen.findByText('Could not load your stats');
  expect(card.closest('.fixed')?.className).toContain('end-4');
  expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
  expect(document.activeElement).toBe(profile);
  const close = screen.getByRole('button', { name: 'Close' });
  close.focus();
  fireEvent.click(close);
  expect(screen.queryByText('Could not load your stats')).toBeNull();
  expect(document.activeElement).toBe(profile);
});
