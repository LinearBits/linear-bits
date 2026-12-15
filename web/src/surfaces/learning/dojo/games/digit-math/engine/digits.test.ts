import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  decimalReverse,
  digitSum,
  expectedDigit,
  isComplete,
  simulateCanonical,
  type DigitsLevel,
  type DigitsState,
} from './digits';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: DigitsLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  ops: [
    { kind: 'reverse', n: 507 },
    { kind: 'add', a: 58, b: 67 },
  ],
  par: 99,
};

function walk(lv: DigitsLevel, state: DigitsState, digits: number[]): DigitsState {
  let current = state;
  for (const digit of digits) {
    const moved = applyMove(lv, current, { kind: 'digit', digit });
    if (!moved.ok) throw new Error(`walk blocked on ${digit}: ${moved.reason}`);
    current = moved.state;
  }
  return current;
}

describe('digits engine', () => {
  it('loads the first op into the mill', () => {
    const state = createState(level);
    expect(currentOp(level, state)?.kind).toBe('reverse');
    expect(state.remaining).toBe(507);
    expect(state.results).toEqual([]);
    expect(expectedDigit(level, state)).toBe(7);
  });

  it('refuses a peel that is not n mod 10', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'digit', digit: 3 })).toEqual({
      ok: false,
      reason: 'wrongPeel',
      remaining: 507,
    });
  });

  it('folds a digit-sum with the same peel, different accumulator', () => {
    const summing: DigitsLevel = { ...level, ops: [{ kind: 'sum', n: 42 }] };
    let state = createState(summing);
    expect(applyMove(summing, state, { kind: 'digit', digit: 9 })).toEqual({
      ok: false,
      reason: 'wrongSum',
      remaining: 42,
    });
    state = walk(summing, state, [2, 4]);
    expect(state.results).toEqual([{ kind: 'sum', value: 6 }]);
    expect(isComplete(state)).toBe(true);
  });

  it('grinds add columns, lights the carry lamp, and demands the final carry', () => {
    // Clear the reverse op the honest way: peel 7, 0, 5.
    let state = walk(level, createState(level), [7, 0, 5]);
    expect(state.results).toEqual([{ kind: 'reverse', value: 705 }]);
    expect(currentOp(level, state)?.kind).toBe('add');
    // 8 + 7 = 15: keep the 5, spill the ten.
    expect(applyMove(level, state, { kind: 'digit', digit: 4 })).toEqual({
      ok: false,
      reason: 'wrongColumn',
      colA: 8,
      colB: 7,
      hadCarry: false,
    });
    const ones = applyMove(level, state, { kind: 'digit', digit: 5 });
    expect(ones.ok && ones.carryOut).toBe(true);
    if (!ones.ok) return;
    state = ones.state;
    expect(state.carry).toBe(1);
    // 5 + 6 + carry = 12: the carry rides into the column sum.
    expect(applyMove(level, state, { kind: 'digit', digit: 9 })).toEqual({
      ok: false,
      reason: 'wrongColumn',
      colA: 5,
      colB: 6,
      hadCarry: true,
    });
    state = walk(level, state, [2]);
    expect(state.carry).toBe(1);
    // Both columns ground; only the surviving carry is left to write.
    expect(applyMove(level, state, { kind: 'digit', digit: 7 })).toEqual({
      ok: false,
      reason: 'wrongCarry',
    });
    state = walk(level, state, [1]);
    expect(state.results).toEqual([
      { kind: 'reverse', value: 705 },
      { kind: 'add', value: 125 },
    ]);
    expect(isComplete(state)).toBe(true);
    expect(applyMove(level, state, { kind: 'digit', digit: 1 })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.state.results).toHaveLength(lv.ops.length);
      lv.ops.forEach((op, index) => {
        const value = run.state.results[index]!.value;
        if (op.kind === 'reverse') expect(value).toBe(decimalReverse(op.n));
        else if (op.kind === 'sum') expect(value).toBe(digitSum(op.n));
        else expect(value).toBe(op.a + op.b);
      });
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('dm-01')?.ops).toHaveLength(1);
  });
});
