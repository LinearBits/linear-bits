/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { PuzzleIcon } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { LibraryGameCell } from './LibraryGameCell';
import type { LibraryGame, LibraryGameProgress } from '@/store/study/libraryGames';

const launch = vi.hoisted(() => ({
  locked: false,
  openGame: vi.fn(() => true),
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojoContext', () => ({
  useProblemGameDojoLaunch: () => ({
    hasGame: true,
    canPlay: !launch.locked,
    kind: 'arcade',
    locked: launch.locked,
    lockedHint: 'Pro opens this game',
    gameId: 'letter-press',
    completedLevels: 1,
    totalLevels: 3,
    badge: '',
    aced: false,
    open: false,
    openGame: launch.openGame,
  }),
}));

const item = { id: 'two-sum', kind: 'problem', title: 'Two Sum' } as Item;
const game = {
  title: 'Letter Press',
  concept: 'Hashing',
  icon: PuzzleIcon,
  c1: '#0ea5e9',
  c2: '#7c3aed',
} as unknown as LibraryGame;
const progress: LibraryGameProgress = { completed: 1, total: 3, stars: 2, maxStars: 9 };

function renderCell() {
  return render(
    <LibraryGameCell item={item} game={game} progress={progress} compact={false} hoverOff />,
  );
}

describe('LibraryGameCell', () => {
  beforeEach(() => {
    launch.locked = false;
    launch.openGame.mockClear();
  });

  it('shows the game mark with no lock while the game is open', () => {
    renderCell();
    const button = screen.getByRole('button', { name: /^Play Letter Press/ });
    expect(button.querySelector('svg.lucide-puzzle')).toBeTruthy();
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('keeps the game mark, pins the corner lock and stays clickable when locked', () => {
    launch.locked = true;
    renderCell();
    const button = screen.getByRole('button', { name: /Pro opens this game/ });
    expect(button.querySelector('svg.lucide-puzzle')).toBeTruthy();
    expect(button.querySelector('svg.lucide-lock:not([data-pro-lock])')).toBeNull();
    expect(button.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(launch.openGame).toHaveBeenCalledTimes(1);
  });
});
