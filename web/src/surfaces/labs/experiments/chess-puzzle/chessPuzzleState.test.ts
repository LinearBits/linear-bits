/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  completeChessPuzzle,
  createEmptyChessPuzzleState,
  hydrateChessPuzzleState,
  readChessPuzzleState,
  recordChessPuzzleAttempt,
  setActiveChessPuzzle,
  setChessPuzzleOrientation,
  writeChessPuzzleState,
} from './chessPuzzleState';

describe('chess puzzle state', () => {
  beforeEach(() => {
    localStorage.clear();
    writeChessPuzzleState(createEmptyChessPuzzleState());
  });

  it('hydrates only known puzzle IDs and bounded numeric progress', () => {
    expect(
      hydrateChessPuzzleState({
        version: 1,
        activePuzzleId: 'unknown',
        completedPuzzleIds: ['back-rank-bolt', 'back-rank-bolt', 'unknown'],
        totalAttempts: 4.9,
        totalMistakes: 22,
        currentStreak: -1,
        bestStreak: 999,
        orientation: 'black',
      }),
    ).toMatchObject({
      activePuzzleId: 'back-rank-bolt',
      completedPuzzleIds: ['back-rank-bolt'],
      totalAttempts: 4,
      totalMistakes: 4,
      currentStreak: 0,
      bestStreak: 5,
      orientation: 'black',
    });
  });

  it('persists active study, attempts, completion, and orientation', () => {
    setActiveChessPuzzle('royal-fork');
    recordChessPuzzleAttempt(false);
    recordChessPuzzleAttempt(true);
    completeChessPuzzle('royal-fork');
    setChessPuzzleOrientation('black');

    expect(readChessPuzzleState()).toMatchObject({
      activePuzzleId: 'royal-fork',
      completedPuzzleIds: ['royal-fork'],
      totalAttempts: 2,
      totalMistakes: 1,
      currentStreak: 1,
      bestStreak: 1,
      orientation: 'black',
    });
    expect(localStorage.getItem(STORAGE_KEYS.CHESS_PUZZLE_STATE)).toContain('royal-fork');
  });
});
