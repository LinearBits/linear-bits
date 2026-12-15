import { afterEach, describe, expect, it } from 'vitest';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  libraryGameFor,
  libraryGameLevelsLabel,
  libraryGameProgress,
  libraryGameShare,
  libraryGameStage,
  readLibraryGameProgress,
} from './libraryGames';

const TWO_SUM = { kind: 'problem', pluginId: 'two-sum-sorted', title: 'Two sum II' } as const;

afterEach(() => {
  getDojoProgressStore('problem-arcade:two-sum-sorted').write({ levels: {} });
});

describe('libraryGameFor', () => {
  it("names the catalog game a problem's arcade instance is built on", () => {
    const game = libraryGameFor(TWO_SUM);
    expect(game).toMatchObject({
      gameId: 'problem-arcade:two-sum-sorted',
      kind: 'arcade',
      title: 'Pincer',
    });
    expect(game?.icon).toBeTruthy();
    expect(game?.c1).toMatch(/^#/);
    expect(libraryGameFor(TWO_SUM)).toBe(game);
  });

  it('offers no library game for a problem that only had a Flow Forge drill', () => {
    const game = libraryGameFor({
      kind: 'problem',
      pluginId: 'prep-database-department-top-three-salaries',
      title: 'Department top three salaries',
    });
    expect(game).toBeNull();
  });

  it('offers no game for lessons, quizzes or plugin-less rows', () => {
    expect(libraryGameFor({ ...TWO_SUM, kind: 'reading' })).toBeNull();
    expect(libraryGameFor({ ...TWO_SUM, kind: 'quiz' })).toBeNull();
    expect(libraryGameFor({ kind: 'problem', title: 'Loose' })).toBeNull();
  });
});

describe('library game progress', () => {
  it('counts cleared levels and stars on the game ladder only', () => {
    const game = libraryGameFor(TWO_SUM)!;
    const progress = libraryGameProgress(game, {
      levels: {
        'arcade-1': { completed: true, bestMoves: 4, stars: 3 },
        'arcade-2': { completed: true, bestMoves: 9, stars: 1 },
        'arcade-3': { completed: false, bestMoves: null, stars: 0 },
        'retired-level': { completed: true, bestMoves: 1, stars: 3 },
      },
    });
    expect(progress).toEqual({ completed: 2, total: 5, stars: 4, maxStars: 15 });
    expect(libraryGameStage(progress)).toBe('playing');
    expect(libraryGameShare(progress)).toBeCloseTo(0.4);
    expect(libraryGameLevelsLabel(progress)).toBe('2 of 5 levels');
  });

  it('reads the live store and stages unplayed / cleared', () => {
    const game = libraryGameFor(TWO_SUM)!;
    expect(libraryGameStage(readLibraryGameProgress(game))).toBe('unplayed');
    const store = getDojoProgressStore(game.gameId);
    for (const levelId of game.levelIds) store.markLevelComplete(levelId, 3, 2);
    const cleared = readLibraryGameProgress(game);
    expect(cleared.completed).toBe(5);
    expect(libraryGameStage(cleared)).toBe('cleared');
    expect(libraryGameShare(cleared)).toBe(1);
  });
});
