import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  createState,
  isComplete,
  leftHead,
  matchHeads,
  mergedValues,
  requiredMove,
  requiredSide,
  rightHead,
  sharedValues,
  simulateCanonical,
  take,
  type MergeLevel,
} from './merge';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: MergeLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  left: [1, 5, 5],
  right: [2, 5],
  par: 5,
};

describe('merge engine', () => {
  it('reads both heads and knows which side a stable merge must take', () => {
    const state = createState(level);
    expect(leftHead(level, state)).toBe(1);
    expect(rightHead(level, state)).toBe(2);
    expect(requiredSide(level, state)).toBe('left');
  });

  it('takes the smaller head and refuses the bigger one', () => {
    const state = createState(level);
    expect(take(level, state, 'right')).toEqual({ ok: false, reason: 'wrongSide', other: 1 });
    const first = take(level, state, 'left');
    expect(first.ok && first.value).toBe(1);
  });

  it('sends a tie left, and names it as a stability break', () => {
    let state = createState(level);
    for (const side of ['left', 'right'] as const) {
      const result = take(level, state, side);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    // Both heads are 5 now: taking the right one would reorder equal records.
    expect(requiredSide(level, state)).toBe('left');
    expect(take(level, state, 'right')).toEqual({ ok: false, reason: 'unstable', other: 5 });
  });

  it('drains the survivor once one run is exhausted', () => {
    const drained: MergeLevel = { ...level, left: [1], right: [2, 3] };
    let state = createState(drained);
    const first = take(drained, state, 'left');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.state;
    expect(requiredSide(drained, state)).toBe('right');
    expect(take(drained, state, 'left')).toEqual({ ok: false, reason: 'exhausted' });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical merge finishes at par and is sorted and stable',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(lv.par).toBe(lv.left.length + lv.right.length);
      expect(isComplete(lv, run.state)).toBe(true);
      const values = mergedValues(lv);
      expect(values).toEqual([...lv.left, ...lv.right].sort((a, b) => a - b));
      // Stability: among equal values, every left-run take precedes the right ones.
      for (let index = 1; index < run.state.output.length; index += 1) {
        const previous = run.state.output[index - 1]!;
        const current = run.state.output[index]!;
        if (previous.value === current.value && previous.side === 'right') {
          expect(current.side, `${lv.id} at ${index}`).toBe('right');
        }
      }
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('mg-01')?.left).toEqual([1, 4, 9]);
  });
});

describe('merge engine — intersection walk', () => {
  const walk: MergeLevel = {
    id: 'walk',
    title: 't',
    objective: 'o',
    lesson: 'l',
    mode: 'intersect',
    left: [1, 2, 2, 5, 9],
    right: [2, 2, 3, 5, 6],
    par: 0,
  };

  it('passes over the smaller head and refuses the bigger one', () => {
    const state = createState(walk);
    expect(requiredMove(walk, state)).toBe('left');
    expect(take(walk, state, 'right')).toEqual({ ok: false, reason: 'wrongSide', other: 1 });
    const passed = take(walk, state, 'left');
    expect(passed.ok).toBe(true);
    // A pass puts nothing on the belt.
    if (passed.ok) expect(passed.state.output).toEqual([]);
  });

  it('takes equal heads as one match, and refuses to pass over a match', () => {
    const first = take(walk, createState(walk), 'left');
    if (!first.ok) throw new Error('pass refused');
    expect(requiredMove(walk, first.state)).toBe('match');
    expect(take(walk, first.state, 'left')).toEqual({ ok: false, reason: 'tie', other: 2 });
    const matched = matchHeads(walk, first.state);
    expect(matched.ok).toBe(true);
    if (!matched.ok) return;
    expect(matched.state.output).toEqual([{ value: 2, side: 'both' }]);
    expect(matched.state.pairs).toEqual([[1, 0]]);
    expect(matched.state.leftAt).toBe(2);
    expect(matched.state.rightAt).toBe(1);
  });

  it('refuses a match on unequal heads', () => {
    expect(matchHeads(walk, createState(walk))).toEqual({ ok: false, reason: 'noMatch', other: 2 });
  });

  it('ends the moment either run is empty, with every shared copy collected', () => {
    const run = simulateCanonical(walk);
    expect(isComplete(walk, run.state)).toBe(true);
    expect(run.state.output.map((cell) => cell.value)).toEqual([2, 2, 5]);
    expect(sharedValues(walk)).toEqual([2, 2, 5]);
    // 1 pass, 2 matches, 3 passed, 5 matched, 6 passed — and 9 is never read.
    expect(run.actions).toBe(6);
    expect(run.state.leftAt).toBe(4);
    expect(take(walk, run.state, 'left')).toEqual({ ok: false, reason: 'complete' });
  });

  it('collects nothing from disjoint runs', () => {
    const disjoint: MergeLevel = { ...walk, left: [1, 3, 5], right: [2, 4, 6] };
    const run = simulateCanonical(disjoint);
    expect(run.state.output).toEqual([]);
    expect(sharedValues(disjoint)).toEqual([]);
    expect(mergedValues(disjoint)).toEqual([]);
  });
});
