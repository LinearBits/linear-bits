import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  awaitingDigit,
  awaitingVerdict,
  canonicalToolKey,
  createState,
  currentOp,
  isComplete,
  lampBits,
  popcount,
  simulateCanonical,
  type BitsLevel,
  type BitsMove,
  type BitsState,
} from './bits';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

function level(ops: BitsLevel['ops'], width = 4): BitsLevel {
  return { id: 'test', title: 't', objective: 'o', lesson: 'l', width, ops, par: 99 };
}

/** Play a sequence of moves that must all succeed, returning the final state. */
function run(lv: BitsLevel, moves: BitsMove[]): BitsState {
  let state = createState(lv);
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`move ${move.kind} failed: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const countLevel = level([{ kind: 'count', n: 6 }]); // 110 — two strikes.
const powerYes = level([{ kind: 'power', n: 8 }]);
const powerNo = level([{ kind: 'power', n: 6 }]);
const singleLevel = level([{ kind: 'single', values: [3, 5, 3] }]); // survivor 5.
const extractLit = level([{ kind: 'extract', n: 6, bit: 1 }]); // 6 >> 1 = 3, & 1 = 1.
const extractDark = level([{ kind: 'extract', n: 5, bit: 1 }]); // 5 >> 1 = 2, & 1 = 0.

describe('bits engine', () => {
  it('starts each op on the right register', () => {
    expect(createState(countLevel).register).toBe(6);
    expect(createState(singleLevel).register).toBe(0);
    expect(currentOp(countLevel, createState(countLevel))?.kind).toBe('count');
    expect(lampBits(13, 4)).toEqual([true, true, false, true]);
    expect(popcount(45)).toBe(4);
  });

  it('snuffs exactly the lowest lit lamp per strike', () => {
    let state = createState(countLevel);
    const first = applyMove(countLevel, state, { kind: 'and' });
    expect(first.ok && first.state.register).toBe(4); // 110 -> 100.
    if (!first.ok) return;
    state = first.state;
    const second = applyMove(countLevel, state, { kind: 'and' });
    expect(second.ok && second.state.register).toBe(0);
    if (!second.ok) return;
    expect(second.state.cleared).toBe(2);
    expect(awaitingDigit(countLevel, second.state)).toBe(true);
    const named = applyMove(countLevel, second.state, { kind: 'digit', digit: 2 });
    expect(named.ok && named.settled).toBe(true);
    if (named.ok) expect(isComplete(named.state)).toBe(true);
  });

  it('folds the stream and leaves the survivor on the lamps', () => {
    const state = run(singleLevel, [{ kind: 'xor' }, { kind: 'xor' }, { kind: 'xor' }]);
    expect(state.register).toBe(5);
    expect(awaitingDigit(singleLevel, state)).toBe(true);
    const named = applyMove(singleLevel, state, { kind: 'digit', digit: 5 });
    expect(named.ok && isComplete(named.state)).toBe(true);
  });

  it('settles a probe with the verdict the lamps proved', () => {
    const probedYes = run(powerYes, [{ kind: 'and' }]);
    expect(probedYes.register).toBe(0);
    expect(awaitingVerdict(powerYes, probedYes)).toBe(true);
    const claimed = applyMove(powerYes, probedYes, { kind: 'claim' });
    expect(claimed.ok && isComplete(claimed.state)).toBe(true);

    const probedNo = run(powerNo, [{ kind: 'and' }]);
    expect(probedNo.register).toBe(4);
    const rejected = applyMove(powerNo, probedNo, { kind: 'reject' });
    expect(rejected.ok && isComplete(rejected.state)).toBe(true);
  });

  it('reads a bit by shifting it down to lamp 0 and masking', () => {
    const masked = run(extractLit, [{ kind: 'shift' }, { kind: 'and' }]);
    expect(masked.register).toBe(1);
    const claimed = applyMove(extractLit, masked, { kind: 'claim' });
    expect(claimed.ok && isComplete(claimed.state)).toBe(true);

    const dark = run(extractDark, [{ kind: 'shift' }, { kind: 'and' }]);
    expect(dark.register).toBe(0);
    const rejected = applyMove(extractDark, dark, { kind: 'reject' });
    expect(rejected.ok && isComplete(rejected.state)).toBe(true);
  });

  it('points the canonical tool key at the identity the op runs on', () => {
    expect(canonicalToolKey(countLevel, createState(countLevel))).toBe('&');
    expect(canonicalToolKey(singleLevel, createState(singleLevel))).toBe('^');
    expect(canonicalToolKey(extractLit, createState(extractLit))).toBe('>');
    expect(canonicalToolKey(extractLit, run(extractLit, [{ kind: 'shift' }]))).toBe('&');
    expect(canonicalToolKey(countLevel, run(countLevel, [{ kind: 'and' }, { kind: 'and' }]))).toBe(
      null,
    );
  });

  it('reaches every rejection reason', () => {
    const fail = (lv: BitsLevel, state: BitsState, move: BitsMove, reason: string) => {
      expect(applyMove(lv, state, move)).toMatchObject({ ok: false, reason });
    };

    // Wrong tool for each identity.
    fail(countLevel, createState(countLevel), { kind: 'xor' }, 'wrongTool');
    fail(powerYes, createState(powerYes), { kind: 'digit', digit: 1 }, 'wrongTool');
    fail(singleLevel, createState(singleLevel), { kind: 'shift' }, 'wrongTool');
    fail(singleLevel, createState(singleLevel), { kind: 'and' }, 'wrongTool');

    // count.
    const dark = run(countLevel, [{ kind: 'and' }, { kind: 'and' }]);
    fail(countLevel, dark, { kind: 'and' }, 'countSpent');
    fail(countLevel, createState(countLevel), { kind: 'digit', digit: 2 }, 'stillGlowing');
    fail(countLevel, dark, { kind: 'digit', digit: 3 }, 'wrongCount');
    fail(countLevel, createState(countLevel), { kind: 'claim' }, 'needDigit');
    fail(countLevel, createState(countLevel), { kind: 'reject' }, 'needDigit');

    // power.
    const probed = run(powerYes, [{ kind: 'and' }]);
    fail(powerYes, probed, { kind: 'and' }, 'alreadyProbed');
    fail(powerYes, createState(powerYes), { kind: 'claim' }, 'notProbed');
    fail(powerNo, run(powerNo, [{ kind: 'and' }]), { kind: 'claim' }, 'notPower');
    fail(powerYes, probed, { kind: 'reject' }, 'isPower');

    // single.
    const folded = run(singleLevel, [{ kind: 'xor' }, { kind: 'xor' }, { kind: 'xor' }]);
    fail(singleLevel, folded, { kind: 'xor' }, 'streamSpent');
    fail(singleLevel, createState(singleLevel), { kind: 'digit', digit: 5 }, 'stillFolding');
    fail(singleLevel, folded, { kind: 'digit', digit: 4 }, 'wrongSurvivor');

    // extract.
    fail(extractLit, createState(extractLit), { kind: 'and' }, 'shiftFirst');
    const shifted = run(extractLit, [{ kind: 'shift' }]);
    fail(extractLit, shifted, { kind: 'shift' }, 'noMoreShifts');
    const masked = run(extractLit, [{ kind: 'shift' }, { kind: 'and' }]);
    fail(extractLit, masked, { kind: 'and' }, 'alreadyMasked');
    fail(extractLit, shifted, { kind: 'claim' }, 'maskFirst');
    fail(
      extractDark,
      run(extractDark, [{ kind: 'shift' }, { kind: 'and' }]),
      { kind: 'claim' },
      'bitDark',
    );
    fail(extractLit, masked, { kind: 'reject' }, 'bitLit');

    // done.
    const finished = run(powerYes, [{ kind: 'and' }, { kind: 'claim' }]);
    expect(isComplete(finished)).toBe(true);
    fail(powerYes, finished, { kind: 'and' }, 'done');
  });

  it('failed moves never mutate the state they were tried on', () => {
    const state = createState(countLevel);
    const before = JSON.stringify(state);
    applyMove(countLevel, state, { kind: 'xor' });
    applyMove(countLevel, state, { kind: 'digit', digit: 9 });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('walks the full toolbox happy path at canonical cost', () => {
    const toolbox = level(
      [
        { kind: 'count', n: 6 },
        { kind: 'power', n: 8 },
        { kind: 'single', values: [3, 5, 3] },
        { kind: 'extract', n: 6, bit: 1 },
      ],
      4,
    );
    const moves: BitsMove[] = [
      { kind: 'and' },
      { kind: 'and' },
      { kind: 'digit', digit: 2 },
      { kind: 'and' },
      { kind: 'claim' },
      { kind: 'xor' },
      { kind: 'xor' },
      { kind: 'xor' },
      { kind: 'digit', digit: 5 },
      { kind: 'shift' },
      { kind: 'and' },
      { kind: 'claim' },
    ];
    const state = run(toolbox, moves);
    expect(isComplete(state)).toBe(true);
    expect(simulateCanonical(toolbox).actions).toBe(moves.length);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const runOut = simulateCanonical(lv);
      expect(runOut.actions).toBe(lv.par);
      expect(isComplete(runOut.state)).toBe(true);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('bw-01')?.ops).toHaveLength(1);
  });
});
