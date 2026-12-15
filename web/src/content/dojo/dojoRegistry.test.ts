import { describe, expect, it } from 'vitest';
import {
  DOJO_GAMES,
  DOJO_GAME_DEFINITIONS,
  dojoGamesForViewport,
  getDojoGameDefinition,
  isDojoGameAvailableOnMobile,
} from './dojoRegistry';
import {
  buildDesignLabArcadeLevels,
  DESIGN_LAB_DEFAULT_SPEC,
} from '@/surfaces/learning/dojo/problem-arcade/levels/designLabLevels';

describe('dojo game registry', () => {
  it('keeps ids, ordering, levels, and derived metadata unique and consistent', () => {
    expect(new Set(DOJO_GAME_DEFINITIONS.map((game) => game.id)).size).toBe(
      DOJO_GAME_DEFINITIONS.length,
    );
    expect(new Set(DOJO_GAME_DEFINITIONS.map((game) => game.order)).size).toBe(
      DOJO_GAME_DEFINITIONS.length,
    );

    for (const definition of DOJO_GAME_DEFINITIONS) {
      expect(definition.levelIds.length).toBeGreaterThan(0);
      expect(new Set(definition.levelIds).size).toBe(definition.levelIds.length);
      expect(getDojoGameDefinition(definition.id)).toBe(definition);
      expect(DOJO_GAMES.find((game) => game.id === definition.id)?.levelCount).toBe(
        definition.levelIds.length,
      );
    }
  });

  it('keeps desktop-only games out of the canonical mobile catalog', () => {
    expect(isDojoGameAvailableOnMobile('vim')).toBe(false);
    expect(isDojoGameAvailableOnMobile('two-pointers')).toBe(true);
    expect(isDojoGameAvailableOnMobile('problem:binary-search')).toBe(true);

    const mobileIds = dojoGamesForViewport(true).map((game) => game.id);
    expect(mobileIds).not.toContain('vim');
    expect(mobileIds).toContain('two-pointers');
    expect(dojoGamesForViewport(false)).toBe(DOJO_GAMES);
  });

  it('counts Design Lab levels using the IDs saved by its default game', () => {
    const savedLevelIds = buildDesignLabArcadeLevels(DESIGN_LAB_DEFAULT_SPEC).map(
      (level) => level.id,
    );
    expect(getDojoGameDefinition('design-lab')?.levelIds).toEqual(savedLevelIds);
  });
});
