import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, createState, expandNextNode, isDone, manhattan } from './scout';

describe('scout engine', () => {
  it('has 5 distinct level IDs matching LEVEL_IDS', () => {
    expect(LEVELS.length).toBe(5);
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
  });

  it('calculates Manhattan distance correctly', () => {
    expect(manhattan(0, 0, 3, 3)).toBe(6);
    expect(manhattan(1, 2, 4, 6)).toBe(7);
  });

  it('runs A* expansions on level 1 and reaches goal', () => {
    const level = LEVELS[0]!;
    let state = createState(level);

    while (!state.done) {
      const res = expandNextNode(state, level);
      expect(res.ok).toBe(true);
      state = res.nextState;
    }

    expect(isDone(state)).toBe(true);
    expect(state.expansions).toBe(level.par);
  });

  it('traces the whole route from start to goal, one step at a time', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!state.done) state = expandNextNode(state, level).nextState;
      expect(state.path[0], level.id).toEqual(level.start);
      expect(state.path.at(-1), level.id).toEqual(level.goal);
      for (let i = 1; i < state.path.length; i++) {
        const [r0, c0] = state.path[i - 1]!;
        const [r1, c1] = state.path[i]!;
        expect(manhattan(r0, c0, r1, c1), level.id).toBe(1);
        expect(level.grid[r1]![c1], level.id).not.toBe('#');
      }
    }
    const open = LEVELS[0]!;
    let state = createState(open);
    while (!state.done) state = expandNextNode(state, open).nextState;
    expect(state.path).toHaveLength(manhattan(...open.start, ...open.goal) + 1);
  });

  it('runs all 5 levels to exact par', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!state.done) {
        const res = expandNextNode(state, level);
        expect(res.ok).toBe(true);
        state = res.nextState;
      }
      expect(state.expansions, level.id).toBe(level.par);
    }
  });
});
