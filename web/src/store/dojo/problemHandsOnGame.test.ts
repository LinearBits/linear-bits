import { describe, expect, it } from 'vitest';
import { problemArcadeCatalogGame, problemHandsOnGame } from './problemHandsOnGame';

describe('problemHandsOnGame', () => {
  it("resolves a problem's own arcade instance with its level ladder", () => {
    expect(problemHandsOnGame({ pluginId: 'two-sum-sorted', title: 'Two sum II' })).toEqual({
      gameId: 'problem-arcade:two-sum-sorted',
      kind: 'arcade',
      levelIds: ['arcade-1', 'arcade-2', 'arcade-3', 'arcade-4', 'arcade-5'],
    });
    expect(problemArcadeCatalogGame('two-sum-sorted')?.title).toBe('Pincer');
  });

  it('offers no hands-on game for a problem without an arcade', () => {
    const game = problemHandsOnGame({
      pluginId: 'prep-database-department-top-three-salaries',
      title: 'Department top three salaries',
    });
    expect(game).toBeNull();
    expect(problemArcadeCatalogGame('prep-database-department-top-three-salaries')).toBeUndefined();
  });

  it('offers nothing without an authored plugin', () => {
    expect(problemHandsOnGame({ title: 'No plugin' })).toBeNull();
    expect(problemHandsOnGame({ pluginId: 'not-a-real-plugin', title: 'Ghost' })).toBeNull();
  });
});
