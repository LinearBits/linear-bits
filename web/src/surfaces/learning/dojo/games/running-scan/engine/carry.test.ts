import { describe, expect, it } from 'vitest';
import { buildCarryArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/carryLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  answerOf,
  applyMove,
  bruteCanReach,
  bruteMaxProduct,
  bruteMaxProfit,
  canonicalMove,
  createState,
  isComplete,
  referenceAnswer,
  simulateCanonical,
  times,
  type CarryLevel,
  type CarryMoveKind,
  type CarryState,
} from './carry';

const level = (mode: CarryLevel['mode'], nums: number[]): CarryLevel => ({
  id: `test-${mode}`,
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode,
  nums,
  par: 99,
});

const stock = level('stock', [7, 1, 5, 3, 6, 4]);
const product = level('product', [2, 3, -2, 4]);
const reach = level('reach', [2, 3, 1, 1, 4]);

function walk(at: CarryLevel, start: CarryState, kinds: CarryMoveKind[]): CarryState {
  let state = start;
  for (const kind of kinds) {
    const result = applyMove(at, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('carry engine — stock', () => {
  it('lets exactly one of b / s / h through on every day', () => {
    let state = createState(stock);
    for (let day = 0; day < stock.nums.length; day += 1) {
      const legal = (['low', 'sell', 'hold'] as const).filter(
        (kind) => applyMove(stock, state, { kind }).ok,
      );
      expect(legal, `day ${day}`).toHaveLength(1);
      state = walk(stock, state, [legal[0]!]);
    }
    expect(isComplete(state)).toBe(true);
    expect(answerOf(stock, state)).toBe(5);
  });

  it('opens with minP at +∞, so day 0 is always a new low', () => {
    const state = createState(stock);
    expect(state.minP).toBeNull();
    expect(applyMove(stock, state, { kind: 'hold' })).toEqual({ ok: false, reason: 'newLow' });
    expect(applyMove(stock, state, { kind: 'sell' })).toEqual({ ok: false, reason: 'newLow' });
    const next = walk(stock, state, ['low']);
    expect([next.minP, next.minDay, next.i]).toEqual([7, 0, 1]);
  });

  it('refuses a sell that does not beat best and a hold that would skip a better trade', () => {
    // minP = 1 after day 1; day 2 sells 5 − 1 = 4.
    const state = walk(stock, createState(stock), ['low', 'low', 'sell']);
    expect([state.best, state.trade]).toEqual([4, { buy: 1, sell: 2 }]);
    // Day 3: 3 − 1 = 2 does not beat 4.
    expect(applyMove(stock, state, { kind: 'sell' })).toEqual({ ok: false, reason: 'noGain' });
    expect(applyMove(stock, state, { kind: 'low' })).toEqual({ ok: false, reason: 'notLower' });
    const held = walk(stock, state, ['hold']);
    // Day 4: 6 − 1 = 5 beats 4 — holding would lose it.
    expect(applyMove(stock, held, { kind: 'hold' })).toEqual({
      ok: false,
      reason: 'betterSell',
    });
  });

  it('holds on an equal price and on a gain that only ties best', () => {
    const flat = level('stock', [3, 3, 5, 6, 4, 6]);
    const state = walk(flat, createState(flat), ['low', 'hold', 'sell', 'sell']);
    expect(state.best).toBe(3);
    // 4 − 3 = 1, then 6 − 3 = 3 ties best: both holds.
    const end = walk(flat, state, ['hold', 'hold']);
    expect(answerOf(flat, end)).toBe(3);
  });

  it('keeps best at 0 when prices only fall', () => {
    const falling = level('stock', [9, 7, 7, 4, 2]);
    const run = simulateCanonical(falling);
    expect(run.state.best).toBe(0);
    expect(run.state.trade).toBeNull();
    expect(run.state.minP).toBe(2);
  });
});

describe('carry engine — product', () => {
  it('seeds hi, lo and best from index 0 and starts the cursor on index 1', () => {
    const state = createState(product);
    expect([state.i, state.hi, state.lo, state.best]).toEqual([1, 2, 2, 2]);
  });

  it('demands the swap before choosing hi on a negative', () => {
    const state = walk(product, createState(product), ['extend']);
    expect([state.hi, state.lo, state.best]).toEqual([6, 3, 6]);
    expect(applyMove(product, state, { kind: 'extend' })).toEqual({
      ok: false,
      reason: 'swapFirst',
    });
    expect(applyMove(product, state, { kind: 'restart' })).toEqual({
      ok: false,
      reason: 'swapFirst',
    });
    const swapped = walk(product, state, ['swap']);
    expect([swapped.hi, swapped.lo, swapped.swapped]).toEqual([3, 6, true]);
    expect(applyMove(product, swapped, { kind: 'swap' })).toEqual({
      ok: false,
      reason: 'alreadySwapped',
    });
    // hi × v = −6 is below −2: extending loses.
    expect(applyMove(product, swapped, { kind: 'extend' })).toEqual({
      ok: false,
      reason: 'extendLoses',
    });
    const restarted = walk(product, swapped, ['restart']);
    expect([restarted.hi, restarted.lo, restarted.best]).toEqual([-2, -12, 6]);
  });

  it('refuses a swap on a value that is not negative', () => {
    expect(applyMove(product, createState(product), { kind: 'swap' })).toEqual({
      ok: false,
      reason: 'notNegative',
    });
  });

  it('refuses to restart when the run behind v makes it bigger', () => {
    expect(applyMove(product, createState(product), { kind: 'restart' })).toEqual({
      ok: false,
      reason: 'restartLoses',
    });
  });

  it('accepts either key on a tie, and a zero is always a tie', () => {
    const zero = level('product', [3, 0, 2]);
    const state = createState(zero);
    expect(applyMove(zero, state, { kind: 'extend' }).ok).toBe(true);
    expect(applyMove(zero, state, { kind: 'restart' }).ok).toBe(true);
    const ones = level('product', [1, 4]);
    expect(applyMove(ones, createState(ones), { kind: 'restart' }).ok).toBe(true);
    expect(applyMove(ones, createState(ones), { kind: 'extend' }).ok).toBe(true);
  });

  it('turns a deep lo into the best on the second negative and tracks the run', () => {
    const two = level('product', [2, -3, 1, -2, 2]);
    const run = simulateCanonical(two);
    expect(run.state.best).toBe(24);
    expect(run.state.bestSpan).toEqual({ lo: 0, hi: 4 });
    expect(run.actions).toBe(4 + 2);
  });

  it('matches the brute-force product on every authored and odd board', () => {
    for (const nums of [
      [2, 3, -2, 4],
      [-2, 0, -1],
      [-2, 3, -4],
      [0, 2],
      [-1, -1],
      [3, -1, 0, 2, 4],
    ]) {
      const board = level('product', nums);
      const run = simulateCanonical(board);
      expect(run.state.best, nums.join(',')).toBe(bruteMaxProduct(nums));
      const span = run.state.bestSpan;
      const spanProduct = nums.slice(span.lo, span.hi + 1).reduce(times, 1);
      expect(spanProduct, nums.join(',')).toBe(run.state.best);
    }
  });
});

describe('carry engine — reach', () => {
  it('stretches, walks and answers y the moment reach covers the end', () => {
    const state = walk(reach, createState(reach), ['stretch', 'stretch']);
    expect([state.i, state.reach]).toEqual([2, 4]);
    const done = walk(reach, state, ['yes']);
    expect(answerOf(reach, done)).toBe(true);
    expect(simulateCanonical(reach).actions).toBe(3);
  });

  it('refuses a walk that would lose reach and a stretch that gains nothing', () => {
    const state = createState(reach);
    expect(applyMove(reach, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'lostReach' });
    const one = walk(reach, state, ['stretch', 'stretch']);
    // i = 2: 2 + 1 = 3 does not pass reach = 4.
    expect(applyMove(reach, one, { kind: 'stretch' })).toEqual({
      ok: false,
      reason: 'noStretch',
    });
    expect(applyMove(reach, one, { kind: 'no' })).toEqual({ ok: false, reason: 'endReachable' });
  });

  it('answers n only once i is past reach, and refuses y before reach covers the end', () => {
    const trap = level('reach', [3, 2, 1, 0, 4]);
    let state = createState(trap);
    expect(applyMove(trap, state, { kind: 'yes' })).toEqual({ ok: false, reason: 'notYet' });
    expect(applyMove(trap, state, { kind: 'no' })).toEqual({ ok: false, reason: 'notStuck' });
    state = walk(trap, state, ['stretch', 'walk', 'walk', 'walk']);
    expect([state.i, state.reach]).toEqual([4, 3]);
    expect(applyMove(trap, state, { kind: 'stretch' })).toEqual({
      ok: false,
      reason: 'pastReach',
    });
    expect(applyMove(trap, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'pastReach' });
    const done = walk(trap, state, ['no']);
    expect(answerOf(trap, done)).toBe(false);
  });

  it('lets the scan run on past a covered end, then refuses to read off the row', () => {
    const short = level('reach', [4, 1, 1]);
    const state = walk(short, createState(short), ['stretch', 'walk', 'walk']);
    expect(state.i).toBe(3);
    expect(applyMove(short, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'scanOver' });
    // i > reach holds here too — but reach covered the end, so the answer is true.
    expect(applyMove(short, state, { kind: 'no' })).toEqual({
      ok: false,
      reason: 'endReachable',
    });
    expect(walk(short, state, ['yes']).verdict).toBe(true);
  });

  it('agrees with a breadth-first reachability check', () => {
    for (const nums of [
      [2, 3, 1, 1, 4],
      [3, 2, 1, 0, 4],
      [0],
      [0, 1],
      [1, 0, 1],
      [2, 0, 0],
      [1, 1, 0, 1],
    ]) {
      const board = level('reach', nums);
      expect(answerOf(board, simulateCanonical(board).state), nums.join(',')).toBe(
        bruteCanReach(nums),
      );
    }
  });
});

describe('carry engine — common', () => {
  it('completes every authored level at exactly par with the reference answer', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      expect(run.actions, authored.id).toBe(authored.par);
      expect(isComplete(run.state), authored.id).toBe(true);
      expect(answerOf(authored, run.state), authored.id).toBe(referenceAnswer(authored));
      expect(authored.par).toBeGreaterThanOrEqual(3);
      expect(authored.par).toBeLessThanOrEqual(30);
    }
    expect(bruteMaxProfit([7, 6, 4, 3, 1])).toBe(0);
  });

  it('refuses keys from another mode and every key after done', () => {
    expect(applyMove(stock, createState(stock), { kind: 'swap' })).toEqual({
      ok: false,
      reason: 'otherMode',
    });
    const run = simulateCanonical(stock);
    for (const kind of ['low', 'sell', 'hold'] as const) {
      expect(applyMove(stock, run.state, { kind })).toEqual({ ok: false, reason: 'done' });
    }
    expect(canonicalMove(stock, run.state)).toBeNull();
  });

  it('never mutates the state it was handed', () => {
    for (const board of [stock, product, reach]) {
      const state = createState(board);
      const before = JSON.stringify(state);
      for (const kind of [
        'low',
        'sell',
        'hold',
        'swap',
        'extend',
        'restart',
        'stretch',
        'walk',
        'yes',
        'no',
      ] as const) {
        applyMove(board, state, { kind });
      }
      expect(JSON.stringify(state)).toBe(before);
    }
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['cl-01', 'cl-02', 'cl-03', 'cl-04', 'cl-05']);
    expect(LEVELS.map((entry) => entry.mode)).toEqual([
      'stock',
      'stock',
      'product',
      'reach',
      'reach',
    ]);
  });

  it('builds a per-problem ladder on the mode that is that problem', () => {
    const spec = (pluginId: string) =>
      ({
        pluginId,
        title: pluginId,
        difficulty: 'Easy',
        pattern: 'p',
        statement: 'The statement of this problem is long enough to carry a lesson line.',
        invariant: 'The invariant of this problem is long enough to carry a lesson line.',
        nextMove: 'The next move of this problem is long enough to carry a lesson line.',
        guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
        proof: 'The proof of this problem is long enough to carry a lesson line.',
      }) satisfies ProblemArcadeSpec;
    const stocks = buildCarryArcadeLevels(spec('prep-arrays-max-profit-selling-stocks'));
    const products = buildCarryArcadeLevels(spec('prep-arrays-max-product-of-subarray'));
    const jumps = buildCarryArcadeLevels(spec('prep-arrays-jump-game'));
    expect(stocks.map((entry) => entry.mode)).toEqual(Array(5).fill('stock'));
    expect(products.map((entry) => entry.mode)).toEqual(Array(5).fill('product'));
    expect(jumps.map((entry) => entry.mode)).toEqual(Array(5).fill('reach'));
    for (const ladder of [stocks, products, jumps]) {
      for (const entry of ladder) {
        const run = simulateCanonical(entry);
        expect(run.actions, entry.id).toBe(entry.par);
        expect(answerOf(entry, run.state), entry.id).toBe(referenceAnswer(entry));
      }
    }
    // The jump ladder plays both answers.
    const verdicts = jumps.map((entry) => referenceAnswer(entry));
    expect(verdicts).toContain(true);
    expect(verdicts).toContain(false);
  });
});
