/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../../store/persistence';
import { GamesLocaleProvider } from '../../locale';
import { GAME_LOCALE_KEY } from '../../locale/types';
import { ConnectFourGame } from './ConnectFourGame';
import { JigsawGame } from './JigsawGame';
import { MemoryGame } from './MemoryGame';
import { SlidingGame } from './SlidingGame';

vi.mock('../../realtime', () => ({
  useGameRoom: () => ({
    connected: false,
    waiting: false,
    self: null,
    players: [],
    send: () => undefined,
    subscribe: () => () => undefined,
  }),
}));
vi.mock('../../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));
vi.mock('../../auth', () => ({
  useAuth: () => ({ userId: null, profile: null, isAnonymous: true }),
}));
vi.mock('../../../store/workspace', () => ({ useWorkspace: () => ({ theme: 'light' }) }));

function play(Game: ComponentType) {
  return render(
    <GamesLocaleProvider>
      <Game />
    </GamesLocaleProvider>,
  );
}

describe('puzzle games', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it.each([
    ['Photo Slide', SlidingGame, 'Pick a picture to slide'],
    ['Cat Jigsaw', JigsawGame, 'Pick a picture to jigsaw'],
  ])('%s opens on the picture picker', (_name, Game, prompt) => {
    play(Game);

    expect(screen.getByText(new RegExp(prompt))).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add a photo/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cat in the Garden/ })).toBeTruthy();
  });

  it('starts Photo Slide on the built-in picture', () => {
    play(SlidingGame);
    fireEvent.click(screen.getByRole('button', { name: /Cat in the Garden/ }));

    expect(screen.getByRole('combobox', { name: 'Board size' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute sounds' })).toBeTruthy();
    expect(screen.getByText(/0 moves/)).toBeTruthy();
  });

  it('starts Cat Jigsaw on the built-in picture, every piece still loose', () => {
    play(JigsawGame);
    fireEvent.click(screen.getByRole('button', { name: /Cat in the Garden/ }));

    expect((screen.getByRole('combobox', { name: 'Difficulty' }) as HTMLSelectElement).value).toBe(
      '3x4',
    );
    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.getByText(/12 pieces · 0:00 · 0 moves/)).toBeTruthy();

    const peek = screen.getByRole('button', { name: 'Peek' });
    fireEvent.click(peek);
    expect(peek.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens Memory Match on a fresh two-player board', () => {
    play(MemoryGame);

    expect(screen.getByRole('combobox', { name: 'Board size' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /2 players/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Restart/ })).toBeTruthy();
  });

  it('opens Connect Four with the shared sound toggle', () => {
    play(ConnectFourGame);

    expect(screen.getByText(/Round 1/)).toBeTruthy();
    const mute = screen.getByRole('button', { name: 'Mute sounds' });
    fireEvent.click(mute);
    expect(screen.getByRole('button', { name: 'Unmute sounds' })).toBe(mute);
  });

  it('names the board sizes and progress in the arcade language', () => {
    play(SlidingGame);
    fireEvent.click(screen.getByRole('button', { name: /Cat in the Garden/ }));

    const size = screen.getByRole('combobox', { name: 'Board size' }) as HTMLSelectElement;
    expect([...size.options].map((option) => option.text)).toEqual(['Easy · 3×3', 'Classic · 4×4']);
    expect(screen.getByRole('group', { name: 'Game controls' })).toBeTruthy();
  });

  it('plays Photo Slide in Arabic', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    play(SlidingGame);

    expect(screen.getByText(/اختر صورة لتحريكها/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /قطة في الحديقة/ }));

    expect(screen.getByRole('group', { name: 'أدوات اللعبة' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'حجم اللوحة' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'كتم الأصوات' })).toBeTruthy();
    expect(screen.queryByText(/moves/)).toBeNull();
  });

  it('plays Memory Match and Connect Four in Arabic', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    play(MemoryGame);
    expect(screen.getByRole('button', { name: /إعادة البدء/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /players/ })).toBeNull();
    cleanup();

    play(ConnectFourGame);
    expect(screen.getByText(/الجولة 1/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /مباراة جديدة/ })).toBeTruthy();
  });
});
