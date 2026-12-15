import { describe, expect, it } from 'vitest';
import { isDojoArenaGame } from './dojoArenaScope';

describe('isDojoArenaGame', () => {
  it('puts every problem arcade in the arena', () => {
    expect(isDojoArenaGame('problem-arcade:prep-arrays-two-sum')).toBe(true);
    expect(isDojoArenaGame('problem-arcade:longest-substring')).toBe(true);
    expect(isDojoArenaGame('problem-arcade:prep-design-design-parking-system')).toBe(true);
  });

  it('puts every catalog game, Vim included, in the arena', () => {
    expect(isDojoArenaGame('reversal')).toBe(true);
    expect(isDojoArenaGame('two-pointers')).toBe(true);
    expect(isDojoArenaGame('vim')).toBe(true);
  });

  it('leaves unknown ids, Recall and Flow Forge sessions out', () => {
    expect(isDojoArenaGame('prep-arrays-two-sum')).toBe(false);
    expect(isDojoArenaGame('problem:prep-arrays-two-sum')).toBe(false);
    expect(isDojoArenaGame('problem-game:prep-database-department-top-three-salaries')).toBe(false);
    expect(isDojoArenaGame(undefined)).toBe(false);
    expect(isDojoArenaGame(null)).toBe(false);
    expect(isDojoArenaGame('')).toBe(false);
  });
});
