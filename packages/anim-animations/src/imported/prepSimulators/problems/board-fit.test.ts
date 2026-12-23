import { describe, expect, it } from 'vitest';
import { MIN_BOARD_FIT, nextBoardFit } from './board-fit';

describe('nextBoardFit', () => {
  it('leaves a board that fits alone, whatever its current zoom', () => {
    expect(nextBoardFit(1, 370, 370)).toBe(1);
    expect(nextBoardFit(0.8, 200, 370)).toBe(0.8);
  });

  it('shrinks a board that overflows until its last row is inside the box', () => {
    const fit = nextBoardFit(1, 389, 370);
    expect(fit).toBe(0.95);
    expect(389 * fit).toBeLessThanOrEqual(370);
  });

  it('stops at the readable floor and ignores a box that is not laid out', () => {
    expect(nextBoardFit(1, 2000, 300)).toBe(MIN_BOARD_FIT);
    expect(nextBoardFit(1, 389, 0)).toBe(1);
  });
});
