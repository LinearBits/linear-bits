import { describe, expect, it } from 'vitest';
import { ALL_GAMES, GAMES, getGame } from './registry';
import { GAME_IDS } from './_generated/gameIds';

describe('games registry', () => {
  it('registers every catalog id from the db migration', () => {
    const registered = GAMES.map((g) => g.id).sort();
    expect(registered).toEqual([...GAME_IDS].sort());
  });

  it('has no duplicate game ids across arcade and board games', () => {
    const ids = ALL_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('resolves board games through getGame for room state', () => {
    expect(getGame('four')?.category).toBe('board');
    expect(getGame('jigsaw')?.category).toBe('board');
    expect(getGame('tic-tac-toe')?.category).toBe('couple');
    expect(getGame('nope')).toBeUndefined();
  });

  it('keeps board games playable from one player up', () => {
    for (const game of ALL_GAMES.filter((g) => g.category === 'board')) {
      expect(game.minPlayers).toBe(1);
      expect(game.maxPlayers).toBeGreaterThanOrEqual(2);
    }
  });
});
