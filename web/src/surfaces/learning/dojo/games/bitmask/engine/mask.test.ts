import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  hasRepeatedOp,
  isComplete,
  itemsIn,
  maskBits,
  opKey,
  popcount,
  simulateCanonical,
  type MaskLevel,
  type MaskMove,
  type MaskState,
} from './mask';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: MaskLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  n: 4,
  items: ['ruby', 'coin', 'seal', 'gem'],
  ops: [
    { kind: 'build', want: 0b0101 },
    { kind: 'test', mask: 0b0101, bit: 1 },
    { kind: 'popcount', mask: 0b1110 },
    { kind: 'enumerate', mask: 0b0101 },
  ],
  par: 99,
};

/** Walk a list of moves, failing loudly the moment one is rejected. */
function walk(lv: MaskLevel, from: MaskState, moves: MaskMove[]): MaskState {
  let state = from;
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`move ${move.kind} rejected: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('mask engine', () => {
  it('starts a build from the empty vault and reads the op in order', () => {
    const state = createState(level);
    expect(state.mask).toBe(0);
    expect(state.trail).toEqual([]);
    expect(currentOp(level, state)?.kind).toBe('build');
    expect(maskBits(0b0101, 4)).toEqual([true, false, true, false]);
    expect(itemsIn(level, 0b0101)).toEqual(['ruby', 'seal']);
    expect(popcount(0b1110)).toBe(3);
  });

  it('runs the whole level the honest way, one identity at a time', () => {
    let state = createState(level);
    // build 0b0101: dial 1 then dial 3, and the op settles itself on the match.
    state = walk(level, state, [
      { kind: 'digit', digit: 1 },
      { kind: 'digit', digit: 3 },
    ]);
    expect(state.opAt).toBe(1);
    expect(state.mask).toBe(0b0101);
    // test bit 1 of 0b0101: the shift reads 0, so the answer is no.
    state = walk(level, state, [{ kind: 'no' }]);
    expect(state.opAt).toBe(2);
    // popcount of 0b1110 is 3.
    state = walk(level, state, [{ kind: 'digit', digit: 3 }]);
    expect(state.opAt).toBe(3);
    expect(state.trail).toEqual([0b0101]);
    // submasks of 0b0101, high to low: 5, 4, 1, 0.
    state = walk(level, state, [{ kind: 'next' }, { kind: 'next' }, { kind: 'next' }]);
    expect(state.trail).toEqual([5, 4, 1, 0]);
    expect(state.mask).toBe(0);
    state = walk(level, state, [{ kind: 'yes' }]);
    expect(isComplete(state)).toBe(true);
    expect(applyMove(level, state, { kind: 'next' })).toEqual({ ok: false, reason: 'done' });
  });

  it('refuses a dial the vault does not have', () => {
    expect(applyMove(level, createState(level), { kind: 'digit', digit: 7 })).toEqual({
      ok: false,
      reason: 'noDial',
      expected: 4,
    });
  });

  it('refuses an item the target subset does not want, and a dial already lit', () => {
    const start = createState(level);
    expect(applyMove(level, start, { kind: 'digit', digit: 2 })).toEqual({
      ok: false,
      reason: 'notWanted',
      expected: 2,
    });
    const lit = walk(level, start, [{ kind: 'digit', digit: 1 }]);
    expect(applyMove(level, lit, { kind: 'digit', digit: 1 })).toEqual({
      ok: false,
      reason: 'alreadySet',
      expected: 1,
    });
  });

  it('refuses a verdict on a build, and a submask step outside an enumerate', () => {
    const start = createState(level);
    expect(applyMove(level, start, { kind: 'yes' })).toEqual({ ok: false, reason: 'noVerdict' });
    expect(applyMove(level, start, { kind: 'no' })).toEqual({ ok: false, reason: 'noVerdict' });
    expect(applyMove(level, start, { kind: 'next' })).toEqual({ ok: false, reason: 'noStep' });
  });

  it('holds the shift-and-test answer both ways', () => {
    const atTest = walk(level, createState(level), [
      { kind: 'digit', digit: 1 },
      { kind: 'digit', digit: 3 },
    ]);
    // bit 1 of 0b0101 is clear: yes is a lie, and a digit is not an answer here.
    expect(applyMove(level, atTest, { kind: 'yes' })).toEqual({ ok: false, reason: 'bitClear' });
    expect(applyMove(level, atTest, { kind: 'digit', digit: 2 })).toEqual({
      ok: false,
      reason: 'notTyping',
    });
    const setBit: MaskLevel = { ...level, ops: [{ kind: 'test', mask: 0b0101, bit: 2 }] };
    expect(applyMove(setBit, createState(setBit), { kind: 'no' })).toEqual({
      ok: false,
      reason: 'bitSet',
    });
  });

  it('names the popcount it wanted when the typed count is wrong', () => {
    const counting: MaskLevel = { ...level, ops: [{ kind: 'popcount', mask: 0b1110 }] };
    expect(applyMove(counting, createState(counting), { kind: 'digit', digit: 2 })).toEqual({
      ok: false,
      reason: 'wrongCount',
      expected: 3,
    });
  });

  it('will not settle a submask walk early, reject it, or step past zero', () => {
    const walking: MaskLevel = { ...level, ops: [{ kind: 'enumerate', mask: 0b0101 }] };
    const start = createState(walking);
    expect(start.mask).toBe(0b0101);
    expect(applyMove(walking, start, { kind: 'yes' })).toEqual({
      ok: false,
      reason: 'stillWalking',
    });
    expect(applyMove(walking, start, { kind: 'no' })).toEqual({ ok: false, reason: 'noReject' });
    const zero = walk(walking, start, [{ kind: 'next' }, { kind: 'next' }, { kind: 'next' }]);
    expect(zero.mask).toBe(0);
    expect(applyMove(walking, zero, { kind: 'next' })).toEqual({ ok: false, reason: 'walkDone' });
  });

  it('never mutates the vault on a rejected move', () => {
    const start = createState(level);
    const before = JSON.stringify(start);
    for (const move of [
      { kind: 'digit', digit: 9 },
      { kind: 'digit', digit: 2 },
      { kind: 'next' },
      { kind: 'yes' },
      { kind: 'no' },
    ] as MaskMove[]) {
      expect(applyMove(level, start, move).ok).toBe(false);
    }
    expect(JSON.stringify(start)).toBe(before);
  });

  it('walks exactly the submasks of a mask and nothing else', () => {
    const walking: MaskLevel = { ...level, ops: [{ kind: 'enumerate', mask: 0b1011 }] };
    const run = simulateCanonical(walking);
    // 2^popcount submasks, ending at 0, and every stop is inside the mask.
    expect(run.state.trail).toEqual([11, 10, 9, 8, 3, 2, 1, 0]);
    expect(run.state.trail).toHaveLength(1 << popcount(0b1011));
    for (const sub of run.state.trail) expect(sub & ~0b1011).toBe(0);
    expect(new Set(run.state.trail).size).toBe(run.state.trail.length);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(lv.items).toHaveLength(lv.n);
      for (const op of lv.ops) {
        const mask = op.kind === 'build' ? op.want : op.mask;
        // Nothing may reference an item the vault does not have.
        expect(mask & ~((1 << lv.n) - 1)).toBe(0);
        expect(mask).toBeGreaterThan(0);
      }
    },
  );

  it('reports the register of the op just played, not the one that follows', () => {
    // The press that completes a build settles the op, so the state handed back
    // has already reset for the NEXT op. Anything narrating the move has to read
    // `register` or it credits the player's OR with the next op's number.
    const thenBuild: MaskLevel = {
      ...level,
      ops: [
        { kind: 'build', want: 0b0101 },
        { kind: 'build', want: 0b1010 },
      ],
    };
    const mid = walk(thenBuild, createState(thenBuild), [{ kind: 'digit', digit: 1 }]);
    const settles = applyMove(thenBuild, mid, { kind: 'digit', digit: 3 });
    if (!settles.ok) throw new Error(`settling press rejected: ${settles.reason}`);
    expect(settles.settled).toBe(true);
    expect(settles.register).toBe(0b0101);
    // The next build starts from the empty vault, which is what state.mask shows.
    expect(settles.state.mask).toBe(0);

    const thenCount: MaskLevel = {
      ...level,
      ops: [
        { kind: 'build', want: 0b0101 },
        { kind: 'popcount', mask: 0b1110 },
      ],
    };
    const before = walk(thenCount, createState(thenCount), [{ kind: 'digit', digit: 1 }]);
    const done = applyMove(thenCount, before, { kind: 'digit', digit: 3 });
    if (!done.ok) throw new Error(`settling press rejected: ${done.reason}`);
    expect(done.register).toBe(0b0101);
    expect(done.state.mask).toBe(0b1110);
  });

  it('reads register as the op register for every kind of move', () => {
    let state = createState(level);
    // Mid-build: nothing has advanced, so register and the board agree.
    const partial = applyMove(level, state, { kind: 'digit', digit: 1 });
    if (!partial.ok) throw new Error('dial 1 rejected');
    expect(partial.settled).toBe(false);
    expect(partial.register).toBe(0b0001);
    expect(partial.register).toBe(partial.state.mask);

    state = walk(level, state, [
      { kind: 'digit', digit: 1 },
      { kind: 'digit', digit: 3 },
    ]);
    // test bit 1 of 0b0101 — the op reads its own mask, and answering advances.
    const answered = applyMove(level, state, { kind: 'no' });
    if (!answered.ok) throw new Error('no rejected');
    expect(answered.register).toBe(0b0101);
    expect(answered.state.mask).toBe(0b1110);

    state = walk(level, state, [{ kind: 'no' }]);
    const counted = applyMove(level, state, { kind: 'digit', digit: 3 });
    if (!counted.ok) throw new Error('popcount rejected');
    expect(counted.register).toBe(0b1110);
    expect(counted.state.mask).toBe(0b0101);

    state = walk(level, state, [{ kind: 'digit', digit: 3 }]);
    const stepped = applyMove(level, state, { kind: 'next' });
    if (!stepped.ok) throw new Error('step rejected');
    expect(stepped.register).toBe(0b0100);
    expect(stepped.register).toBe(stepped.state.mask);

    const zero = walk(level, state, [{ kind: 'next' }, { kind: 'next' }, { kind: 'next' }]);
    const settled = applyMove(level, zero, { kind: 'yes' });
    if (!settled.ok) throw new Error('settle rejected');
    expect(settled.register).toBe(0);
    expect(isComplete(settled.state)).toBe(true);
  });

  it('maps dial i + 1 to bit i, the way the board labels it', () => {
    const all: MaskLevel = { ...level, ops: [{ kind: 'build', want: 0b1111 }] };
    let state = createState(all);
    for (const digit of [1, 2, 3, 4]) {
      const before = state.mask;
      const pressed = applyMove(all, state, { kind: 'digit', digit });
      if (!pressed.ok) throw new Error(`dial ${digit} rejected: ${pressed.reason}`);
      // Dial `digit` sets bit `digit - 1` and touches nothing else.
      expect(pressed.register).toBe(before | (1 << (digit - 1)));
      state = pressed.state;
    }
    // Dial 1 is bit 0, so the lowest dial alone reads 1, never 2.
    const low: MaskLevel = { ...level, ops: [{ kind: 'build', want: 0b0001 }] };
    const one = applyMove(low, createState(low), { kind: 'digit', digit: 1 });
    if (!one.ok) throw new Error('dial 1 rejected');
    expect(one.register).toBe(1);
  });

  it('names a repeated op, so a level never asks the same question twice', () => {
    expect(opKey({ kind: 'build', want: 6 })).toBe(opKey({ kind: 'build', want: 6 }));
    expect(opKey({ kind: 'build', want: 6 })).not.toBe(opKey({ kind: 'popcount', mask: 6 }));
    // A test is the same question only when mask AND bit match.
    expect(opKey({ kind: 'test', mask: 6, bit: 1 })).not.toBe(
      opKey({ kind: 'test', mask: 6, bit: 2 }),
    );
    expect(hasRepeatedOp(level.ops)).toBe(false);
    expect(
      hasRepeatedOp([
        { kind: 'build', want: 0b0011 },
        { kind: 'build', want: 0b0011 },
      ]),
    ).toBe(true);
    expect(
      hasRepeatedOp([
        { kind: 'test', mask: 0b1011, bit: 3 },
        { kind: 'popcount', mask: 0b1110 },
        { kind: 'test', mask: 0b1011, bit: 3 },
      ]),
    ).toBe(true);
    // Same mask, different question: not a repeat.
    expect(
      hasRepeatedOp([
        { kind: 'popcount', mask: 0b1110 },
        { kind: 'enumerate', mask: 0b1110 },
      ]),
    ).toBe(false);
    for (const lv of LEVELS) expect(hasRepeatedOp(lv.ops)).toBe(false);
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('bm-01')?.ops).toHaveLength(2);
  });
});
