import { describe, expect, it } from 'vitest';
import { DOJO_GAME_DEFINITIONS } from '@/content/dojo/dojoRegistry';
import { dojoGamePageFor } from './dojoGamePages';

describe('dojo page catalog', () => {
  it('loads every shared game and the problem arcade renderer', () => {
    for (const game of DOJO_GAME_DEFINITIONS) {
      expect(dojoGamePageFor(game.id), game.id).toBeDefined();
    }
    expect(dojoGamePageFor('problem-arcade:two-sum-sorted')).toBeDefined();
    expect(dojoGamePageFor('problem:binary-search')).toBeUndefined();
    expect(dojoGamePageFor('problem-game:binary-search')).toBeUndefined();
    expect(dojoGamePageFor('problem:Binary-Search')).toBeUndefined();
    expect(dojoGamePageFor('problem-game:Binary-Search')).toBeUndefined();
    expect(dojoGamePageFor('missing')).toBeUndefined();
  });

  it('opens no page for a hash game id named after an Object.prototype member', () => {
    // `#g/constructor` used to resolve to the inherited `Object` function,
    // which the dialog host then rendered as the game page.
    for (const gameId of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(dojoGamePageFor(gameId), gameId).toBeUndefined();
    }
  });
});
