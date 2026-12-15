import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bestAreaOf,
  canonicalMove,
  chunkCount,
  columnCount,
  createState,
  isComplete,
  largestRectangle,
  phaseOf,
  rowCount,
  rowHeights,
  simulateCanonical,
  topValue,
  type ValleyLevel,
  type ValleyMove,
  type ValleyState,
} from './valley';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const classic: ValleyLevel = {
  id: 'test-area',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'area',
  values: [2, 1, 5, 6, 2, 3],
  par: 12,
};

const chunks: ValleyLevel = {
  id: 'test-chunks',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'chunks',
  values: [2, 1, 3, 4, 4, 3, 5],
  par: 10,
};

const matrix: ValleyLevel = {
  id: 'test-grid',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'area',
  values: [],
  grid: [
    [1, 0, 1, 1],
    [1, 1, 1, 1],
    [0, 1, 1, 1],
  ],
  par: 24,
};

function walk(level: ValleyLevel, start: ValleyState, moves: ValleyMove[]): ValleyState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const push: ValleyMove = { kind: 'push' };
const pop: ValleyMove = { kind: 'pop' };
const flush: ValleyMove = { kind: 'flush' };

describe('valley engine — area mode', () => {
  it('pushes while the top is no taller and refuses a push over a taller top', () => {
    const state = walk(classic, createState(classic), [push]);
    expect(state.stack).toEqual([0]);
    const refused = applyMove(classic, state, push);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.reason).toBe('mustPop');
      expect(refused.top).toBe(2);
      expect(refused.incoming).toBe(1);
    }
  });

  it('refuses a pop on an empty stack or under a top that is not taller', () => {
    const empty = applyMove(classic, createState(classic), pop);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.reason).toBe('stackEmpty');

    // [2] on the stack, 1 incoming: pop is legal. Then [1], 5 incoming: not taller.
    const state = walk(classic, createState(classic), [push, pop, push]);
    const refused = applyMove(classic, state, pop);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.reason).toBe('topNotTaller');
      expect(refused.top).toBe(1);
      expect(refused.incoming).toBe(5);
    }
  });

  it('settles height × (newcomer − new top − 1) on every pop and keeps the best', () => {
    // push 2, pop 2 (width 1 → 2), push 1, push 5, push 6, then 2 arrives.
    const state = walk(classic, createState(classic), [push, pop, push, push, push]);
    expect(state.best).toBe(2);
    const first = applyMove(classic, state, pop);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.rect).toEqual({ row: 0, left: 3, right: 3, height: 6, area: 6 });
      const second = applyMove(classic, first.state, pop);
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.rect).toEqual({ row: 0, left: 2, right: 3, height: 5, area: 10 });
        expect(second.state.best).toBe(10);
        expect(second.state.settled).toBe(3);
      }
    }
  });

  it('refuses the flush while a bar is still incoming and refuses push/pop once all are in', () => {
    const early = applyMove(classic, createState(classic), flush);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe('notFlushing');

    let state = createState(classic);
    while (state.next < classic.values.length) {
      state = walk(classic, state, [canonicalMove(classic, state)]);
    }
    expect(phaseOf(state)).toBe('flush');
    const pushLate = applyMove(classic, state, push);
    expect(pushLate.ok).toBe(false);
    if (!pushLate.ok) expect(pushLate.reason).toBe('allPushed');
    const popLate = applyMove(classic, state, pop);
    expect(popLate.ok).toBe(false);
    if (!popLate.ok) expect(popLate.reason).toBe('allPushed');
  });

  it('flushes leftovers against the end of the row, one key per bar, then completes', () => {
    let state = createState(classic);
    while (state.next < classic.values.length) {
      state = walk(classic, state, [canonicalMove(classic, state)]);
    }
    // Stack reads [1, 2, 3] (heights 1, 2, 3): three flushes to go.
    expect(state.stack.map((i) => classic.values[i])).toEqual([1, 2, 3]);
    state = walk(classic, state, [flush, flush]);
    expect(state.done).toBe(false);
    const last = applyMove(classic, state, flush);
    expect(last.ok).toBe(true);
    if (last.ok) {
      expect(last.rect).toEqual({ row: 0, left: 0, right: 5, height: 1, area: 6 });
      expect(isComplete(last.state)).toBe(true);
      expect(last.state.best).toBe(10);
      const drained = applyMove(classic, last.state, flush);
      expect(drained.ok).toBe(false);
      if (!drained.ok) expect(drained.reason).toBe('done');
    }
    const emptyFlush = walk(classic, state, [flush]);
    const again = applyMove(classic, { ...emptyFlush, done: false }, flush);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.reason).toBe('stackEmpty');
  });

  it('keeps the stack non-decreasing and lets ties stack on', () => {
    const ties: ValleyLevel = { ...classic, values: [3, 3, 2, 4, 4, 1] };
    let state = createState(ties);
    const heights = () => state.stack.map((i) => ties.values[i]!);
    state = walk(ties, state, [push, push]);
    expect(heights()).toEqual([3, 3]);
    // A tie stacks on; the pop refuses because 3 is not taller than 3.
    const refused = applyMove(ties, walk(ties, createState(ties), [push]), pop);
    expect(refused.ok).toBe(false);
    for (let guard = 0; guard < 20 && !state.done; guard += 1) {
      state = walk(ties, state, [canonicalMove(ties, state)]);
      const h = heights();
      for (let i = 1; i < h.length; i += 1) expect(h[i]!).toBeGreaterThanOrEqual(h[i - 1]!);
    }
    expect(state.best).toBe(largestRectangle(ties.values));
    expect(state.best).toBe(10);
  });
});

describe('valley engine — matrix rows', () => {
  it('derives each row’s heights: a one stacks on the height above, a zero resets', () => {
    expect(rowCount(matrix)).toBe(3);
    expect(columnCount(matrix)).toBe(4);
    expect(rowHeights(matrix, 0)).toEqual([1, 0, 1, 1]);
    expect(rowHeights(matrix, 1)).toEqual([2, 1, 2, 2]);
    expect(rowHeights(matrix, 2)).toEqual([0, 2, 3, 3]);
    expect(rowHeights(classic, 0)).toEqual(classic.values);
  });

  it('moves on to the next row when the flush empties the stack and carries the best', () => {
    let state = createState(matrix);
    let advanced = 0;
    for (let guard = 0; guard < 40 && !state.done; guard += 1) {
      const result = applyMove(matrix, state, canonicalMove(matrix, state));
      expect(result.ok).toBe(true);
      if (!result.ok) break;
      if (result.rowAdvanced) {
        advanced += 1;
        expect(result.state.next).toBe(0);
        expect(result.state.stack).toEqual([]);
        expect(result.state.heights).toEqual(rowHeights(matrix, result.state.row));
      }
      state = result.state;
    }
    expect(advanced).toBe(2);
    expect(state.row).toBe(2);
    expect(state.best).toBe(6);
    expect(state.best).toBe(bestAreaOf(matrix));
  });
});

describe('valley engine — chunk mode', () => {
  it('pushes a value no smaller than the top as its own chunk', () => {
    const state = walk(chunks, createState(chunks), [push]);
    expect(state.stack).toEqual([2]);
    expect(topValue(state, 'chunks')).toBe(2);
    const refused = applyMove(chunks, state, push);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe('mustPop');
  });

  it('pops a taller chunk max into the carry and pushes the carry, not the value', () => {
    const state = walk(chunks, createState(chunks), [push]);
    const popped = applyMove(chunks, state, pop);
    expect(popped.ok).toBe(true);
    if (!popped.ok) return;
    expect(popped.carried).toBe(2);
    expect(popped.state.carry).toBe(2);
    expect(popped.state.stack).toEqual([]);
    const pushed = applyMove(chunks, popped.state, push);
    expect(pushed.ok).toBe(true);
    if (!pushed.ok) return;
    expect(pushed.pushedCarry).toBe(true);
    expect(pushed.state.stack).toEqual([2]);
    expect(pushed.state.carry).toBeNull();
    expect(pushed.state.next).toBe(2);
  });

  it('keeps comparing against the original value while a merge is carrying a larger max', () => {
    // [2,1,3,4,4,3,5]: after 2,1→[2], 3, 4, 4 → [2,3,4,4]; 3 arrives.
    let state = walk(chunks, createState(chunks), [push, pop, push, push, push, push]);
    expect(state.stack).toEqual([2, 3, 4, 4]);
    state = walk(chunks, state, [pop]);
    expect(state.carry).toBe(4);
    // The next top is 4 > 3 (the value, not the carry): still must pop.
    const refused = applyMove(chunks, state, push);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe('mustPop');
    state = walk(chunks, state, [pop]);
    // Now top 3 is not taller than 3: pop refuses, push seats the carried 4.
    const notTaller = applyMove(chunks, state, pop);
    expect(notTaller.ok).toBe(false);
    if (!notTaller.ok) expect(notTaller.reason).toBe('topNotTaller');
    state = walk(chunks, state, [push]);
    expect(state.stack).toEqual([2, 3, 4]);
    expect(state.carry).toBeNull();
  });

  it('has no flush: the last push completes the level and the stack height is the answer', () => {
    const early = applyMove(chunks, createState(chunks), flush);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe('notFlushing');
    const run = simulateCanonical(chunks);
    expect(run.state.done).toBe(true);
    expect(run.state.stack).toEqual([2, 3, 4, 5]);
    // Chunks [2,1] | [3] | [4,4,3] | [5] start at 0, 2, 3, 6.
    expect(run.state.chunkStarts).toEqual([0, 2, 3, 6]);
    expect(run.state.carryStart).toBeNull();
    expect(run.state.stack.length).toBe(chunkCount(chunks.values));
    expect(chunkCount(chunks.values)).toBe(4);
  });

  it('matches the brute-force chunk count on the refuters’ counterexamples', () => {
    for (const values of [
      [4, 6, 3],
      [1, 1, 0, 0, 1],
      [5, 4, 3, 2, 1],
      [1, 2, 3, 4],
      [2, 1, 3, 4, 4],
      [1, 0, 2, 3, 3, 2, 5, 4],
    ]) {
      const level: ValleyLevel = { ...chunks, values };
      const run = simulateCanonical(level);
      expect(run.state.stack.length, values.join(',')).toBe(chunkCount(values));
    }
    expect(chunkCount([4, 6, 3])).toBe(1);
    expect(chunkCount([1, 1, 0, 0, 1])).toBe(2);
  });
});

describe('valley catalog levels', () => {
  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.stack, level.id).toEqual(level.mode === 'area' ? [] : run.state.stack);
      if (level.mode === 'area') {
        expect(run.state.best, level.id).toBe(bestAreaOf(level));
        expect(run.actions, level.id).toBe(rowCount(level) * columnCount(level) * 2);
      } else {
        expect(run.state.stack.length, level.id).toBe(chunkCount(level.values));
      }
    }
  });

  it('answers the way the textbook does on the authored boards', () => {
    expect(simulateCanonical(getLevel('vy-01')!).state.best).toBe(12);
    expect(simulateCanonical(getLevel('vy-02')!).state.best).toBe(10);
    expect(simulateCanonical(getLevel('vy-03')!).state.stack.length).toBe(4);
    expect(simulateCanonical(getLevel('vy-04')!).state.best).toBe(6);
    expect(simulateCanonical(getLevel('vy-05')!).state.best).toBe(12);
  });

  it('exposes the level list helpers', () => {
    expect(LEVEL_IDS).toEqual(['vy-01', 'vy-02', 'vy-03', 'vy-04', 'vy-05']);
    expect(getLevel('vy-03')?.mode).toBe('chunks');
    for (const level of LEVELS) expect(level.lesson.length).toBeGreaterThan(40);
  });

  it('refuses every move once a level is done', () => {
    const run = simulateCanonical(LEVELS[0]!);
    for (const move of [push, pop, flush]) {
      const result = applyMove(LEVELS[0]!, run.state, move);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe('done');
    }
    expect(phaseOf(run.state)).toBe('done');
  });
});
