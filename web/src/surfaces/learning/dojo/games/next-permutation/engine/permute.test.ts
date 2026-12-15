import { describe, expect, it } from 'vitest';
import { buildNextPermutationArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/permuteLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bruteForceNext,
  createState,
  goalRow,
  isComplete,
  simulateCanonical,
  tailRange,
  type PermuteLevel,
  type PermuteMove,
  type PermuteState,
} from './permute';

const level = (nums: number[]): PermuteLevel => ({
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  nums,
  par: 99,
});

function walk(at: PermuteLevel, start: PermuteState, moves: PermuteMove['kind'][]): PermuteState {
  let state = start;
  for (const kind of moves) {
    const result = applyMove(at, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('permute engine', () => {
  it('finds the next arrangement by brute force, wrapping the last one to the first', () => {
    expect(bruteForceNext([1, 2, 3])).toEqual([1, 3, 2]);
    expect(bruteForceNext([3, 2, 1])).toEqual([1, 2, 3]);
    expect(bruteForceNext([1, 1, 5])).toEqual([1, 5, 1]);
    expect(bruteForceNext([1, 5, 1])).toEqual([5, 1, 1]);
    expect(bruteForceNext([2, 2, 2])).toEqual([2, 2, 2]);
  });

  it('agrees with the brute force on every arrangement of a small multiset', () => {
    const rows: number[][] = [];
    const build = (prefix: number[], pool: number[]) => {
      if (pool.length === 0) rows.push(prefix);
      pool.forEach((value, at) =>
        build([...prefix, value], [...pool.slice(0, at), ...pool.slice(at + 1)]),
      );
    };
    build([], [1, 2, 2, 3, 4]);
    for (const nums of rows) {
      const board = level(nums);
      const run = simulateCanonical(board);
      expect(run.state.row, nums.join(' ')).toEqual(bruteForceNext(nums));
      expect(goalRow(board), nums.join(' ')).toEqual(bruteForceNext(nums));
    }
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      expect(run.actions, authored.id).toBe(authored.par);
      expect(isComplete(run.state), authored.id).toBe(true);
      expect(run.state.row, authored.id).toEqual(bruteForceNext(authored.nums));
      expect(authored.par, authored.id).toBeGreaterThanOrEqual(3);
      expect(authored.par, authored.id).toBeLessThanOrEqual(30);
    }
  });

  it('starts i on the second-to-last tile with a one-value tail', () => {
    const state = createState(level([1, 2, 7, 5, 4]));
    expect([state.phase, state.i]).toEqual(['dip', 3]);
    expect(tailRange(state)).toEqual({ lo: 4, hi: 4 });
  });

  it('walks i left over a falling suffix and refuses to walk past the dip', () => {
    const board = level([1, 2, 7, 5, 4]);
    const state = walk(board, createState(board), ['step', 'step']);
    expect(state.i).toBe(1);
    expect(tailRange(state)).toEqual({ lo: 2, hi: 4 });
    expect(applyMove(board, state, { kind: 'step' })).toMatchObject({
      ok: false,
      reason: 'isDip',
      left: 2,
      right: 7,
    });
  });

  it('refuses to pin a pair that does not strictly rise — equal neighbours included', () => {
    const board = level([3, 4, 2, 9, 9, 2, 1]);
    let state = createState(board);
    expect(applyMove(board, state, { kind: 'pin' })).toMatchObject({
      ok: false,
      reason: 'notDip',
      left: 2,
      right: 1,
    });
    state = walk(board, state, ['step', 'step']);
    expect(applyMove(board, state, { kind: 'pin' })).toMatchObject({
      ok: false,
      reason: 'notDip',
      left: 9,
      right: 9,
    });
  });

  it('pins the dip and hands j the right end of the tail', () => {
    const board = level([2, 6, 3, 9, 7, 5, 1]);
    const state = walk(board, createState(board), ['step', 'step', 'step', 'pin']);
    expect([state.phase, state.i, state.j]).toEqual(['successor', 2, 6]);
  });

  it('walks j past values ≤ the dip and refuses to exchange with them', () => {
    const board = level([3, 4, 2, 9, 9, 2, 1]);
    let state = walk(board, createState(board), ['step', 'step', 'step', 'pin']);
    expect(state.i).toBe(2);
    expect(applyMove(board, state, { kind: 'exchange' })).toMatchObject({
      ok: false,
      reason: 'notBigger',
      left: 1,
      right: 2,
    });
    state = walk(board, state, ['step']);
    // Equal to the dip: exchanging would leave the row unchanged.
    expect(applyMove(board, state, { kind: 'exchange' })).toMatchObject({
      ok: false,
      reason: 'notBigger',
      left: 2,
      right: 2,
    });
    state = walk(board, state, ['step']);
    expect(applyMove(board, state, { kind: 'step' })).toMatchObject({
      ok: false,
      reason: 'isSuccessor',
      left: 9,
      right: 2,
    });
    state = walk(board, state, ['exchange']);
    expect(state.row).toEqual([3, 4, 9, 9, 2, 2, 1]);
    expect([state.phase, state.lo, state.hi]).toEqual(['flip', 3, 6]);
  });

  it('flips the tail one pair per key and seals only once lo and hi meet or cross', () => {
    const board = level([3, 4, 2, 9, 9, 2, 1]);
    let state = walk(board, createState(board), [
      'step',
      'step',
      'step',
      'pin',
      'step',
      'step',
      'exchange',
    ]);
    expect(applyMove(board, state, { kind: 'seal' })).toMatchObject({
      ok: false,
      reason: 'tailOpen',
      left: 9,
      right: 1,
    });
    state = walk(board, state, ['swap', 'swap']);
    expect([state.lo, state.hi]).toEqual([5, 4]);
    expect(applyMove(board, state, { kind: 'swap' })).toMatchObject({
      ok: false,
      reason: 'tailFlipped',
    });
    state = walk(board, state, ['seal']);
    expect(isComplete(state)).toBe(true);
    expect(state.row).toEqual([3, 4, 9, 1, 2, 2, 9]);
  });

  it('a dip at the very end is pin, exchange, seal', () => {
    const board = level([1, 2, 3]);
    const state = walk(board, createState(board), ['pin', 'exchange']);
    expect([state.lo, state.hi]).toEqual([2, 2]);
    expect(applyMove(board, state, { kind: 'swap' })).toMatchObject({ reason: 'tailFlipped' });
    expect(walk(board, state, ['seal']).row).toEqual([1, 3, 2]);
    expect(simulateCanonical(board).actions).toBe(3);
  });

  it('walking i off the left end means no dip: the whole row flips', () => {
    const board = level([9, 7, 6, 4, 3, 1]);
    let state = walk(board, createState(board), ['step', 'step', 'step', 'step']);
    expect(state.i).toBe(0);
    const off = applyMove(board, state, { kind: 'step' });
    expect(off).toMatchObject({ ok: true, kind: 'step', noDip: true });
    state = off.ok ? off.state : state;
    expect([state.phase, state.i, state.lo, state.hi]).toEqual(['flip', -1, 0, 5]);
    expect(tailRange(state)).toEqual({ lo: 0, hi: 5 });
    state = walk(board, state, ['swap', 'swap', 'swap', 'seal']);
    expect(state.row).toEqual([1, 3, 4, 6, 7, 9]);
  });

  it('refuses a key from another phase', () => {
    const board = level([1, 2, 7, 5, 4]);
    const dip = createState(board);
    for (const kind of ['exchange', 'swap', 'seal'] as const) {
      expect(applyMove(board, dip, { kind })).toMatchObject({
        ok: false,
        reason: 'wrongPhase',
        phase: 'dip',
      });
    }
    const successor = walk(board, dip, ['step', 'step', 'pin']);
    for (const kind of ['pin', 'swap', 'seal'] as const) {
      expect(applyMove(board, successor, { kind })).toMatchObject({
        ok: false,
        reason: 'wrongPhase',
        phase: 'successor',
      });
    }
    const flip = walk(board, successor, ['exchange']);
    for (const kind of ['step', 'pin', 'exchange'] as const) {
      expect(applyMove(board, flip, { kind })).toMatchObject({
        ok: false,
        reason: 'wrongPhase',
        phase: 'flip',
      });
    }
  });

  it('refuses every move after done and never mutates the state it was handed', () => {
    const board = level([1, 2, 7, 5, 4]);
    const run = simulateCanonical(board);
    for (const kind of ['step', 'pin', 'exchange', 'swap', 'seal'] as const) {
      expect(applyMove(board, run.state, { kind })).toMatchObject({ ok: false, reason: 'done' });
    }
    const state = walk(board, createState(board), ['step', 'step', 'pin']);
    const before = JSON.stringify(state);
    applyMove(board, state, { kind: 'exchange' });
    applyMove(board, state, { kind: 'step' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['np-01', 'np-02', 'np-03', 'np-04', 'np-05']);
  });

  it('builds a per-problem ladder whose rungs play the boards their mechanics describe', () => {
    const spec = {
      pluginId: 'prep-arrays-next-permutation',
      title: 'Next permutation',
      difficulty: 'Medium',
      pattern: 'Scan from right',
      statement: 'The statement of this problem is long enough to carry a lesson line.',
      invariant: 'The invariant of this problem is long enough to carry a lesson line.',
      nextMove: 'The next move of this problem is long enough to carry a lesson line.',
      guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
      proof: 'The proof of this problem is long enough to carry a lesson line.',
    } satisfies ProblemArcadeSpec;
    for (const difficulty of ['Easy', 'Medium', 'Hard'] as const) {
      const levels = buildNextPermutationArcadeLevels({ ...spec, difficulty });
      expect(levels.map((entry) => entry.id)).toEqual([
        'arcade-1',
        'arcade-2',
        'arcade-3',
        'arcade-4',
        'arcade-5',
      ]);
      for (const entry of levels) {
        const run = simulateCanonical(entry);
        expect(run.actions, entry.id).toBe(entry.par);
        expect(run.state.row, entry.id).toEqual(bruteForceNext(entry.nums));
        expect(entry.par, entry.id).toBeGreaterThanOrEqual(3);
        expect(entry.par, entry.id).toBeLessThanOrEqual(30);
        expect(entry.nums.length, entry.id).toBeGreaterThanOrEqual(4);
        expect(entry.nums.length, entry.id).toBeLessThanOrEqual(9);
      }
      const [end, falling, past, repeated, last] = levels as [
        PermuteLevel,
        PermuteLevel,
        PermuteLevel,
        PermuteLevel,
        PermuteLevel,
      ];
      // Rung 1: the last two values rise.
      expect(end.nums.at(-2)!).toBeLessThan(end.nums.at(-1)!);
      // Rung 2: a tail of two or more, and j exchanges where it starts.
      const fallingRun = walkToSuccessor(falling);
      expect(falling.nums.length - 1 - fallingRun.i).toBeGreaterThanOrEqual(2);
      expect(falling.nums.at(-1)!).toBeGreaterThan(falling.nums[fallingRun.i]!);
      // Rung 3: j has to step at least once.
      const pastRun = walkToSuccessor(past);
      expect(past.nums.at(-1)!).toBeLessThan(past.nums[pastRun.i]!);
      // Rung 4: an equal neighbour pair in the tail, and a copy of the dip in it.
      const repeatedRun = walkToSuccessor(repeated);
      const tail = repeated.nums.slice(repeatedRun.i + 1);
      expect(tail.some((value, at) => at > 0 && value === tail[at - 1])).toBe(true);
      expect(tail).toContain(repeated.nums[repeatedRun.i]);
      // Rung 5: no pair rises — the last arrangement.
      expect(last.nums.every((value, at) => at === 0 || value <= last.nums[at - 1]!)).toBe(true);
      expect(buildNextPermutationArcadeLevels({ ...spec, difficulty })).toEqual(levels);
    }
  });
});

/** The canonical run's state the moment the dip is pinned. */
function walkToSuccessor(at: PermuteLevel): PermuteState {
  let state = createState(at);
  while (state.phase === 'dip') {
    const kind = state.row[state.i]! < state.row[state.i + 1]! ? 'pin' : 'step';
    state = walk(at, state, [kind]);
  }
  return state;
}
