import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalPath,
  createState,
  isComplete,
  nextHint,
  simulateCanonical,
  type PatrolDir,
  type PatrolLaw,
  type PatrolLevel,
  type PatrolState,
} from './patrol';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

function floor(rows: number, cols: number, law: PatrolLaw): PatrolLevel {
  return {
    id: 'test',
    title: 't',
    objective: 'o',
    lesson: 'l',
    rows,
    cols,
    law,
    cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => '·')),
    par: rows * cols - 1,
  };
}

function walk(level: PatrolLevel, state: PatrolState, dirs: readonly PatrolDir[]): PatrolState {
  for (const dir of dirs) {
    const result = applyMove(level, state, { kind: 'step', dir });
    if (!result.ok) throw new Error(`walk blocked: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('patrol engine', () => {
  it('snake order runs each row and reverses at the wall', () => {
    expect(canonicalPath({ rows: 2, cols: 3, law: 'snake' })).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 1, col: 1 },
      { row: 1, col: 0 },
    ]);
  });

  it('spiral order matches the clockwise spiral-matrix reference', () => {
    expect(canonicalPath({ rows: 3, cols: 3, law: 'spiral' })).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 2, col: 2 },
      { row: 2, col: 1 },
      { row: 2, col: 0 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ]);
  });

  it('diagonal order matches the diagonal-traverse reference', () => {
    expect(canonicalPath({ rows: 3, cols: 3, law: 'diagonal' })).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      { row: 1, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
    ]);
  });

  it('refuses a step off the floor and names the arrow the law wants', () => {
    const level = floor(2, 3, 'snake');
    expect(applyMove(level, createState(level), { kind: 'step', dir: 'up' })).toEqual({
      ok: false,
      reason: 'offBoard',
      expected: 'right',
      why: 'run',
    });
  });

  it('refuses to re-stamp the trail', () => {
    const level = floor(2, 3, 'snake');
    const state = walk(level, createState(level), ['right']);
    expect(applyMove(level, state, { kind: 'step', dir: 'left' })).toEqual({
      ok: false,
      reason: 'stamped',
      expected: 'right',
      why: 'run',
    });
  });

  it('refuses an unstamped tile the law does not name next', () => {
    const level = floor(2, 3, 'snake');
    expect(applyMove(level, createState(level), { kind: 'step', dir: 'down' })).toEqual({
      ok: false,
      reason: 'notNext',
      expected: 'right',
      why: 'run',
    });
    const atRowEnd = walk(level, createState(level), ['right', 'right']);
    const drop = nextHint(level, atRowEnd);
    expect(drop).toMatchObject({ dir: 'down', why: 'drop' });
  });

  it('explains a spiral turn by what blocked the straight line', () => {
    const level = floor(3, 3, 'spiral');
    // Top-right corner: the wall ends the run.
    const atWall = walk(level, createState(level), ['right', 'right']);
    expect(nextHint(level, atWall)).toMatchObject({ dir: 'down', why: 'turnWall' });
    // Second ring: the stamped trail, not a wall, forces the turn.
    const atTrail = walk(level, atWall, ['down', 'down', 'left', 'left', 'up']);
    expect(nextHint(level, atTrail)).toMatchObject({ dir: 'right', why: 'turnStamped' });
    const inward = applyMove(level, atTrail, { kind: 'step', dir: 'up' });
    expect(inward).toMatchObject({ ok: false, reason: 'stamped', expected: 'right' });
  });

  it('names diagonal runs and bounces move by move', () => {
    const level = floor(3, 3, 'diagonal');
    const start = createState(level);
    expect(nextHint(level, start)).toMatchObject({ dir: 'right', why: 'bounce' });
    const bounced = walk(level, start, ['right']);
    expect(nextHint(level, bounced)).toMatchObject({ dir: 'left', why: 'slide' });
    const slid = walk(level, bounced, ['left']);
    expect(nextHint(level, slid)).toMatchObject({ dir: 'down', why: 'bounce' });
    const dropped = walk(level, slid, ['down']);
    expect(nextHint(level, dropped)).toMatchObject({ dir: 'up', why: 'climb' });
  });

  it('walks a full level by hand and stamps every tile in order', () => {
    const level = floor(2, 3, 'snake');
    let state = createState(level);
    state = walk(level, state, ['right', 'right', 'down', 'left', 'left']);
    expect(isComplete(state)).toBe(true);
    expect(state.stamps).toEqual([1, 2, 3, 6, 5, 4]);
    expect(applyMove(level, state, { kind: 'step', dir: 'left' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical walk settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(lv.par).toBe(lv.rows * lv.cols - 1);
      expect(isComplete(run.state)).toBe(true);
      const stamps = [...run.state.stamps].sort((a, b) => (a ?? 0) - (b ?? 0));
      expect(stamps).toEqual(Array.from({ length: lv.rows * lv.cols }, (_, i) => i + 1));
      expect(lv.cells).toHaveLength(lv.rows);
      for (const row of lv.cells) expect(row).toHaveLength(lv.cols);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('mx-01')?.law).toBe('snake');
  });
});
