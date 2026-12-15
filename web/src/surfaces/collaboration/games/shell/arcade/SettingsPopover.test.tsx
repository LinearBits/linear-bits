/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStorageText } from '../../store/persistence';
import { STORAGE_KEYS } from '../../store/storageKeys';
import { ArcadeShellProvider } from '../../store/workspace';
import { GamesLocaleProvider } from '../locale';
import { SettingsPopover } from './SettingsPopover';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

const nextFrame = () =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

function renderSettings(canChangeLocale: boolean, onToggleMuted = vi.fn()) {
  render(
    <ArcadeShellProvider>
      <GamesLocaleProvider>
        <SettingsPopover
          muted={false}
          onToggleMuted={onToggleMuted}
          canChangeLocale={canChangeLocale}
        />
      </GamesLocaleProvider>
    </ArcadeShellProvider>,
  );
  return screen.getByRole('button', { name: 'Settings' });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('SettingsPopover', () => {
  it('changes sound and density, then hands focus back to the gear on Escape', async () => {
    const onToggleMuted = vi.fn();
    const gear = renderSettings(true, onToggleMuted);

    fireEvent.click(gear);
    const dialog = screen.getByRole('dialog', { name: 'Quick settings' });
    expect(gear.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('switch', { name: 'Sound' }));
    expect(onToggleMuted).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
    expect(screen.getByRole('button', { name: 'Compact' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(readStorageText(STORAGE_KEYS.GAMES_DENSITY)).toBe('compact');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await nextFrame();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(gear);
  });

  it('offers a visible dismiss action and explains a host-only language preference', async () => {
    const gear = renderSettings(false);
    fireEvent.click(gear);
    const language = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' });
    const hint = language.getAttribute('aria-describedby');
    expect(hint).toBeTruthy();
    expect(document.getElementById(hint ?? '')?.textContent).toBe(language.title);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    await nextFrame();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(gear);
  });

  it('keeps the language locked for players who cannot change it', () => {
    fireEvent.click(renderSettings(false));

    const language = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' });
    expect(language.disabled).toBe(true);
  });
});
