import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  answerFor,
  applyMove,
  createState,
  currentQuery,
  isComplete,
  phaseOf,
  prefixOf,
  simulateCanonical,
  type LedgerLevel,
  type LedgerState,
} from './ledger';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: LedgerLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  values: [2, 3, 4, 5, 1],
  queries: [
    { l: 2, r: 4 },
    { l: 1, r: 1 },
  ],
  par: 99,
};

function build(lv: LedgerLevel): LedgerState {
  let state = createState(lv);
  for (let i = 0; i < lv.values.length; i += 1) {
    const extended = applyMove(lv, state, { kind: 'extend' });
    if (!extended.ok) throw new Error('extend failed');
    state = extended.state;
  }
  return state;
}

function moveTo(lv: LedgerLevel, state: LedgerState, target: number): LedgerState {
  while (state.cursor !== target) {
    const moved = applyMove(lv, state, {
      kind: 'move',
      dir: state.cursor < target ? 1 : -1,
    });
    if (!moved.ok) throw new Error('move failed');
    state = moved.state;
  }
  return state;
}

describe('ledger engine', () => {
  it('starts with only the sentinel on the page', () => {
    const state = createState(level);
    expect([...state.prefix]).toEqual([0]);
    expect(phaseOf(level, state)).toBe('build');
    // No query is live until the pass is finished.
    expect(currentQuery(level, state)).toBeNull();
  });

  it('accumulates the running total one cell per extend', () => {
    const state = build(level);
    expect([...state.prefix]).toEqual(prefixOf(level.values));
    expect([...state.prefix]).toEqual([0, 2, 5, 9, 14, 15]);
    expect(phaseOf(level, state)).toBe('query');
    expect(currentQuery(level, state)).toEqual({ l: 2, r: 4 });
  });

  it('guards the build phase: no picking, no walking backwards, no over-building', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'notBuiltYet',
    });
    expect(applyMove(level, state, { kind: 'move', dir: -1 })).toEqual({
      ok: false,
      reason: 'passForward',
    });
    const built = build(level);
    expect(applyMove(level, built, { kind: 'extend' })).toEqual({
      ok: false,
      reason: 'ledgerBuilt',
    });
  });

  it('bumps at both ends of the ledger', () => {
    let state = build(level);
    state = moveTo(level, state, 0);
    expect(applyMove(level, state, { kind: 'move', dir: -1 })).toEqual({
      ok: false,
      reason: 'edge',
    });
    state = moveTo(level, state, level.values.length);
    expect(applyMove(level, state, { kind: 'move', dir: 1 })).toEqual({
      ok: false,
      reason: 'edge',
    });
  });

  it('teaches each wrong pick by name: order, right entry, and the l−1 off-by-one', () => {
    let state = build(level);
    // First query is sum(2..4): the picks are P[4] then P[1].
    state = moveTo(level, state, 1);
    expect(applyMove(level, state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'wrongOrder',
      expected: 4,
      picked: 1,
    });
    state = moveTo(level, state, 3);
    expect(applyMove(level, state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'wrongRight',
      expected: 4,
      picked: 3,
    });
    state = moveTo(level, state, 4);
    const right = applyMove(level, state, { kind: 'pick' });
    expect(right.ok && !right.settled).toBe(true);
    if (!right.ok) return;
    state = right.state;
    expect(state.pickedRight).toBe(4);
    state = moveTo(level, state, 2);
    expect(applyMove(level, state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'offByOne',
      expected: 1,
      picked: 2,
    });
    state = moveTo(level, state, 4);
    expect(applyMove(level, state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'wrongLeft',
      expected: 1,
      picked: 4,
    });
  });

  it('settles a query as P[r] − P[l−1] and moves on to the next', () => {
    let state = build(level);
    state = moveTo(level, state, 4);
    const right = applyMove(level, state, { kind: 'pick' });
    if (!right.ok) throw new Error('right pick failed');
    state = moveTo(level, right.state, 1);
    const settled = applyMove(level, state, { kind: 'pick' });
    expect(settled.ok && settled.settled).toBe(true);
    if (!settled.ok) return;
    state = settled.state;
    expect(state.queryAt).toBe(1);
    expect(state.pickedRight).toBeNull();
    // sum(2..4) = 14 − 2 = 12, read straight off the ledger.
    expect(answerFor(level, state, 0)).toBe(12);
    expect(isComplete(state)).toBe(false);
  });

  it('holds for a single-cell range, where the left pick is the sentinel', () => {
    let state = build(level);
    // Clear sum(2..4) the honest way, then answer sum(1..1) = P[1] − P[0].
    for (const target of [4, 1]) {
      state = moveTo(level, state, target);
      const picked = applyMove(level, state, { kind: 'pick' });
      if (!picked.ok) throw new Error('pick failed');
      state = picked.state;
    }
    state = moveTo(level, state, 1);
    const right = applyMove(level, state, { kind: 'pick' });
    if (!right.ok) throw new Error('right pick failed');
    state = moveTo(level, right.state, 0);
    const settled = applyMove(level, state, { kind: 'pick' });
    expect(settled.ok && settled.settled).toBe(true);
    if (!settled.ok) return;
    expect(answerFor(level, settled.state, 1)).toBe(2);
    expect(isComplete(settled.state)).toBe(true);
    expect(applyMove(level, settled.state, { kind: 'pick' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(run.actions).toBe(lv.values.length + 2 * lv.queries.length);
      expect(isComplete(run.state)).toBe(true);
      expect([...run.state.prefix]).toEqual(prefixOf(lv.values));
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('ps-01')?.queries).toHaveLength(1);
  });
});
