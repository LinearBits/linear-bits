import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, createState, stepLsb, isDone, lsb } from './fenwick';

describe('fenwick engine', () => {
  it('has 5 distinct level IDs matching LEVEL_IDS', () => {
    expect(LEVELS.length).toBe(5);
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
  });

  it('correctly calculates LSB', () => {
    expect(lsb(1)).toBe(1); // 0001 -> 1
    expect(lsb(2)).toBe(2); // 0010 -> 2
    expect(lsb(3)).toBe(1); // 0011 -> 1
    expect(lsb(4)).toBe(4); // 0100 -> 4
    expect(lsb(6)).toBe(2); // 0110 -> 2
    expect(lsb(7)).toBe(1); // 0111 -> 1
    expect(lsb(8)).toBe(8); // 1000 -> 8
  });

  it('solves Level 1 query 6 in 2 hops matching par', () => {
    const level = LEVELS[0]!;
    let state = createState(level);

    // Initial cursor is at 6. Tree[6] + Tree[4] = prefix sum of first 6 values.
    // Hop 1: 6 - lsb(6) = 6 - 2 = 4
    let res = stepLsb(state, level);
    expect(res.ok).toBe(true);
    expect(res.nextState.cursor).toBe(4);
    state = res.nextState;

    // Hop 2: 4 - lsb(4) = 4 - 4 = 0 -> Query complete!
    res = stepLsb(state, level);
    expect(res.ok).toBe(true);
    expect(res.opCompleted).toBe(true);
    expect(isDone(res.nextState)).toBe(true);
    expect(res.nextState.currentAcc).toBe(1 + 2 + 3 + 4 + 5 + 6); // 21
    expect(res.nextState.hopCount).toBe(level.par);
  });

  it('solves all 5 levels to exact par', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!state.done) {
        const res = stepLsb(state, level);
        expect(res.ok).toBe(true);
        state = res.nextState;
      }
      expect(state.hopCount, level.id).toBe(level.par);
    }
  });
});
