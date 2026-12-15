import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bruteAnswer,
  createState,
  isComplete,
  isStaircaseSorted,
  legalMove,
  liveCells,
  simulateCanonical,
  type StairLevel,
  type StairMove,
  type StairState,
} from './stair';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

function grid(cells: number[][], key: number, mode: StairLevel['mode'] = 'key'): StairLevel {
  return {
    id: 'test',
    title: 't',
    objective: 'o',
    lesson: 'l',
    mode,
    rows: cells.length,
    cols: cells[0]!.length,
    cells,
    key,
    par: 3,
  };
}

function play(
  level: StairLevel,
  state: StairState,
  moves: readonly StairMove['kind'][],
): StairState {
  for (const kind of moves) {
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`play blocked: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const SMALL = grid(
  [
    [1, 4, 7],
    [2, 5, 8],
    [3, 6, 9],
  ],
  5,
);

describe('stair engine', () => {
  it('starts on the top-right cell with the whole grid live', () => {
    const state = createState(SMALL);
    expect(state).toMatchObject({ row: 0, col: 2, best: null, done: false, phase: 'walk' });
    expect(liveCells(SMALL, state)).toBe(9);
  });

  it('steps left on a cell above the key and retires its column', () => {
    const result = applyMove(SMALL, createState(SMALL), { kind: 'left' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.retired).toBe(3);
    expect(result.state.col).toBe(1);
    expect(liveCells(SMALL, result.state)).toBe(6);
  });

  it('refuses a down step on a cell above the key and names the move it wanted', () => {
    const result = applyMove(SMALL, createState(SMALL), { kind: 'down' });
    expect(result).toMatchObject({ ok: false, reason: 'cellAboveKey', cell: 7, expected: 'left' });
  });

  it('refuses a left step on a cell below the key', () => {
    const state = play(SMALL, createState(SMALL), ['left']);
    expect(applyMove(SMALL, state, { kind: 'left' })).toMatchObject({
      ok: false,
      reason: 'cellBelowKey',
      cell: 4,
      expected: 'down',
    });
  });

  it('refuses to step off a hit and refuses a claim anywhere but on the key', () => {
    expect(applyMove(SMALL, createState(SMALL), { kind: 'claim' })).toMatchObject({
      ok: false,
      reason: 'notOnKey',
      cell: 7,
    });
    const onKey = play(SMALL, createState(SMALL), ['left', 'down']);
    expect(applyMove(SMALL, onKey, { kind: 'left' })).toMatchObject({
      ok: false,
      reason: 'cellIsKey',
      expected: 'claim',
    });
    expect(applyMove(SMALL, onKey, { kind: 'absent' })).toMatchObject({
      ok: false,
      reason: 'stillWalking',
    });
    const claimed = applyMove(SMALL, onKey, { kind: 'claim' });
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(isComplete(claimed.state)).toBe(true);
    expect(claimed.state.outcome).toEqual({ kind: 'found', row: 1, col: 1 });
    expect(applyMove(SMALL, claimed.state, { kind: 'left' })).toMatchObject({
      ok: false,
      reason: 'done',
    });
  });

  it('only accepts absence once the cursor has walked off the grid', () => {
    const missing = grid(SMALL.cells, 10);
    const run = simulateCanonical(missing);
    expect(run.state.outcome).toEqual({ kind: 'absent' });
    // 9 < 10 down, 9 < 10 down... every row's last cell is below the key, so
    // the walk drops straight off the bottom: 3 downs and one declaration.
    expect(run.actions).toBe(4);
    const off = play(missing, createState(missing), ['down', 'down', 'down']);
    expect(off.phase).toBe('settle');
    expect(liveCells(missing, off)).toBe(0);
    expect(applyMove(missing, off, { kind: 'left' })).toMatchObject({
      ok: false,
      reason: 'offGrid',
      expected: 'absent',
    });
    const offClaim = applyMove(missing, off, { kind: 'claim' });
    expect(offClaim).toMatchObject({ ok: false, reason: 'notOnKey' });
    // No cell is under the cursor out here, and the copy branches on that: an
    // off-grid claim must carry no `cell`, never a stray value to print.
    expect(offClaim.ok).toBe(false);
    if (offClaim.ok) return;
    expect(offClaim.cell).toBeUndefined();
  });

  it('walks off the left edge when the key is under everything', () => {
    const under = grid(SMALL.cells, 0);
    const run = simulateCanonical(under);
    expect(run.state.outcome).toEqual({ kind: 'absent' });
    expect(run.state.col).toBe(-1);
    expect(run.actions).toBe(4);
  });

  it('never has more than one legal key at any state', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const legal = (['left', 'down', 'claim', 'absent'] as const).filter(
          (kind) => applyMove(level, state, { kind }).ok,
        );
        expect(legal, `${level.id} at ${state.row},${state.col}`).toEqual([
          legalMove(level, state),
        ]);
        state = play(level, state, legal);
      }
    }
  });

  describe('ones mode', () => {
    const ONES = grid(
      [
        [0, 0, 1, 1],
        [0, 0, 0, 0],
        [0, 1, 1, 1],
      ],
      1,
      'ones',
    );

    it('steps left on a 1, records the column, and drops on a 0', () => {
      let state = createState(ONES);
      let result = applyMove(ONES, state, { kind: 'left' });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.state.best).toBe(3);
      state = result.state;
      expect(applyMove(ONES, state, { kind: 'down' })).toMatchObject({
        ok: false,
        reason: 'cellIsOne',
        expected: 'left',
      });
      state = play(ONES, state, ['left']);
      expect(state.best).toBe(2);
      expect(applyMove(ONES, state, { kind: 'left' })).toMatchObject({
        ok: false,
        reason: 'cellIsZero',
        expected: 'down',
      });
    });

    it('commits the leftmost column seen once the cursor walks off, and refuses absence', () => {
      const run = simulateCanonical(ONES);
      expect(run.state.outcome).toEqual({ kind: 'column', col: 1 });
      expect(run.state.outcome).toEqual(bruteAnswer(ONES));
      // left, left, down, down, left, down off the bottom, commit.
      expect(run.actions).toBe(7);
      const off = play(ONES, createState(ONES), ['left', 'left', 'down', 'down', 'left']);
      expect(off.phase).toBe('walk');
      const walkedOff = play(ONES, off, ['down']);
      expect(walkedOff.phase).toBe('settle');
      expect(applyMove(ONES, walkedOff, { kind: 'absent' })).toMatchObject({
        ok: false,
        reason: 'oneSeen',
        best: 1,
        expected: 'claim',
      });
      expect(applyMove(ONES, off, { kind: 'claim' })).toMatchObject({
        ok: false,
        reason: 'stillWalking',
      });
    });

    it('ends off the left edge with column 0 when a row is all ones', () => {
      const edge = grid(
        [
          [0, 0, 1],
          [1, 1, 1],
        ],
        1,
        'ones',
      );
      const run = simulateCanonical(edge);
      expect(run.state.outcome).toEqual({ kind: 'column', col: 0 });
      expect(run.state.col).toBe(-1);
      expect(run.actions).toBe(5);
    });

    it('declares absence only when no 1 was ever seen', () => {
      const none = grid(
        [
          [0, 0, 0],
          [0, 0, 0],
        ],
        1,
        'ones',
      );
      const off = play(none, createState(none), ['down', 'down']);
      expect(applyMove(none, off, { kind: 'claim' })).toMatchObject({
        ok: false,
        reason: 'noOneSeen',
        expected: 'absent',
      });
      const run = simulateCanonical(none);
      expect(run.state.outcome).toEqual({ kind: 'absent' });
      expect(run.actions).toBe(3);
    });
  });

  describe('authored levels', () => {
    it('complete under the canonical run in exactly par actions', () => {
      for (const level of LEVELS) {
        const run = simulateCanonical(level);
        expect(run.actions, level.id).toBe(level.par);
        expect(isComplete(run.state), level.id).toBe(true);
        expect(run.state.outcome, level.id).toEqual(bruteAnswer(level));
      }
    });

    it('keep the ordering the staircase depends on', () => {
      for (const level of LEVELS) expect(isStaircaseSorted(level), level.id).toBe(true);
      expect(
        isStaircaseSorted(
          grid(
            [
              [1, 5],
              [2, 4],
            ],
            4,
          ),
        ),
      ).toBe(false);
      expect(isStaircaseSorted(grid([[1, 0]], 1, 'ones'))).toBe(false);
      expect(isStaircaseSorted(grid([[0, 2]], 1, 'ones'))).toBe(false);
    });

    it('never cost more than rows + cols actions', () => {
      for (const level of LEVELS) {
        expect(level.par, level.id).toBeLessThanOrEqual(level.rows + level.cols);
      }
    });

    it('are ordered and reachable by id', () => {
      expect(LEVEL_IDS).toEqual(['st-01', 'st-02', 'st-03', 'st-04', 'st-05']);
      expect(getLevel('st-02')?.title).toBe('Down the stairs');
    });
  });
});
