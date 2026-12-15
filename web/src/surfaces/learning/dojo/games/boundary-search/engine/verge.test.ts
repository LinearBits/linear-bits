import { describe, expect, it } from 'vitest';
import {
  LAW_INFO,
  LEVELS,
  applyMove,
  boundaryIndex,
  createState,
  faceOf,
  isComplete,
  keyFace,
  lampAt,
  lampsMonotone,
  payloadOf,
  rangeEmpty,
  simulateCanonical,
  type VergeLevel,
  type VergeMove,
  type VergeState,
} from './verge';

function play(level: VergeLevel, moves: VergeMove[]): VergeState {
  let state = createState(level);
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`refused ${move.kind}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refuse(level: VergeLevel, state: VergeState, move: VergeMove): string {
  const result = applyMove(level, state, move);
  if (result.ok) throw new Error(`expected ${move.kind} to be refused`);
  return result.reason;
}

const first = LEVELS[0]!; // greater, first-TRUE
const last = LEVELS[3]!; // smaller, last-TRUE

describe('authored ladder', () => {
  it('completes every level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      const boundary = boundaryIndex(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.verdict, level.id).toBe(boundary === null ? 'none' : 'emit');
      expect(run.state.candidate, level.id).toBe(boundary);
    }
  });

  it('keeps every row sorted with monotone lamps and a real boundary', () => {
    for (const level of LEVELS) {
      for (let i = 1; i < level.cards.length; i += 1) {
        expect(level.cards[i]!, level.id).toBeGreaterThan(level.cards[i - 1]!);
      }
      expect(lampsMonotone(level), level.id).toBe(true);
      // A row with no lit card is only allowed where the law itself has an
      // empty-slot answer to hand back.
      if (boundaryIndex(level) === null) {
        expect(LAW_INFO[level.law].noneMeaning, level.id).not.toBeNull();
      }
      if (level.law === 'atMost') expect(level.values).toHaveLength(level.cards.length);
    }
  });

  it('reads the answers the problems would return', () => {
    expect(payloadOf(LEVELS[0]!, boundaryIndex(LEVELS[0]!)!)).toBe('m');
    expect(payloadOf(LEVELS[1]!, boundaryIndex(LEVELS[1]!)!)).toBe('3');
    expect(payloadOf(LEVELS[2]!, boundaryIndex(LEVELS[2]!)!)).toBe('16');
    expect(payloadOf(LEVELS[3]!, boundaryIndex(LEVELS[3]!)!)).toBe('11');
    expect(payloadOf(LEVELS[4]!, boundaryIndex(LEVELS[4]!)!)).toBe('6');
    expect(faceOf(first, 0)).toBe('c');
  });

  it('ends on a rung whose slot stays bare, so the x verdict is taught', () => {
    const bare = LEVELS[LEVELS.length - 1]!;
    expect(boundaryIndex(bare)).toBeNull();
    expect(simulateCanonical(bare).state.verdict).toBe('none');
    // The letters wrap around: with nothing above the target the solution
    // returns the first letter, never -1.
    expect(LAW_INFO[bare.law].noneMeaning).toBe(
      'no letter beats the target: wrap around and return the first letter',
    );
    expect(bare.lesson).toContain(`returns the first one, ${faceOf(bare, 0)}.`);
    expect(bare.lesson).not.toContain('-1');
  });
});

describe('lamps', () => {
  it('lights strictly for greater, inclusively for reach and atMost', () => {
    const greater: VergeLevel = { ...first, cards: [1, 5, 9], key: 5 };
    expect([0, 1, 2].map((i) => lampAt(greater, i))).toEqual([false, false, true]);
    const reach: VergeLevel = { ...LEVELS[1]!, cards: [1, 5, 9], key: 5 };
    expect([0, 1, 2].map((i) => lampAt(reach, i))).toEqual([false, true, true]);
    const atMost: VergeLevel = { ...LEVELS[4]!, cards: [1, 5, 9], values: [1, 1, 1], key: 5 };
    expect([0, 1, 2].map((i) => lampAt(atMost, i))).toEqual([true, true, false]);
    const smaller: VergeLevel = { ...last, cards: [1, 5, 9], key: 5 };
    expect([0, 1, 2].map((i) => lampAt(smaller, i))).toEqual([true, false, false]);
  });

  it('compares an AP card with its expected term', () => {
    const level = LEVELS[2]!;
    expect(level.cards.map((_, i) => lampAt(level, i))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
  });
});

describe('first-TRUE moves', () => {
  it('refuses filing a dark card and cutting before a flip', () => {
    const state = createState(first);
    expect(refuse(first, state, { kind: 'file' })).toBe('noFlip');
    expect(refuse(first, state, { kind: 'cutRight' })).toBe('noFlip');
    // mid of 0..6 is 3: card 10 (j) is not > k, so the lamp is dark.
    const flipped = play(first, [{ kind: 'flip' }]);
    expect(flipped.flipped).toBe(3);
    expect(refuse(first, flipped, { kind: 'file' })).toBe('lampFalse');
    expect(refuse(first, flipped, { kind: 'flip' })).toBe('alreadyFlipped');
  });

  it('sends a dark card left and refuses the right cut', () => {
    const flipped = play(first, [{ kind: 'flip' }]);
    expect(refuse(first, flipped, { kind: 'cutRight' })).toBe('wrongHalf');
    const cut = play(first, [{ kind: 'flip' }, { kind: 'cutLeft' }]);
    expect(cut.lo).toBe(4);
    expect(cut.flipped).toBeNull();
  });

  it('demands a lit card be filed before the right half is dropped', () => {
    const lit = play(first, [{ kind: 'flip' }, { kind: 'cutLeft' }, { kind: 'flip' }]);
    expect(lit.flipped).toBe(5);
    expect(lampAt(first, 5)).toBe(true);
    expect(refuse(first, lit, { kind: 'cutRight' })).toBe('unfiled');
    expect(refuse(first, lit, { kind: 'cutLeft' })).toBe('wrongHalf');
    const filed = play(first, [
      { kind: 'flip' },
      { kind: 'cutLeft' },
      { kind: 'flip' },
      { kind: 'file' },
    ]);
    expect(filed.candidate).toBe(5);
    expect(refuse(first, filed, { kind: 'file' })).toBe('alreadyFiled');
    const cut = applyMove(first, filed, { kind: 'cutRight' });
    expect(cut.ok && cut.state.hi).toBe(4);
  });

  it('replaces the slot with the earlier lit card', () => {
    const run = simulateCanonical(first);
    expect(run.state.candidate).toBe(4);
    expect(run.state.revealed).toContain(5);
  });
});

describe('last-TRUE moves', () => {
  it('mirrors the halves: lit goes right, dark goes left', () => {
    // mid of 0..10 is 5: 17 is not < 13, so dark → cut right.
    const flipped = play(last, [{ kind: 'flip' }]);
    expect(refuse(last, flipped, { kind: 'cutLeft' })).toBe('wrongHalf');
    const cut = play(last, [{ kind: 'flip' }, { kind: 'cutRight' }]);
    expect(cut.hi).toBe(4);
    // mid of 0..4 is 2: 8 < 13 lights → file, then cut LEFT.
    const lit = play(last, [{ kind: 'flip' }, { kind: 'cutRight' }, { kind: 'flip' }]);
    expect(refuse(last, lit, { kind: 'cutLeft' })).toBe('unfiled');
    expect(refuse(last, lit, { kind: 'cutRight' })).toBe('wrongHalf');
    const after = play(last, [
      { kind: 'flip' },
      { kind: 'cutRight' },
      { kind: 'flip' },
      { kind: 'file' },
      { kind: 'cutLeft' },
    ]);
    expect(after.lo).toBe(3);
    expect(after.candidate).toBe(2);
  });

  it('treats a card equal to the key as dark', () => {
    expect(lampAt(last, 4)).toBe(false);
    expect(boundaryIndex(last)).toBe(3);
  });
});

describe('first start at or after the end', () => {
  // Interval starts, sorted; owners[i] is the input index of the interval
  // that starts at cards[i]. The key is one interval's end.
  const starts: VergeLevel = {
    id: 'right-interval',
    title: 'The right interval',
    objective: 'Find the right interval for end 9.',
    lesson: '',
    law: 'atLeast',
    cards: [1, 3, 4, 7, 9, 12, 15],
    owners: [3, 6, 0, 5, 1, 4, 2],
    key: 9,
    par: 0,
  };

  it('lights inclusively, so a start right on the end counts, and prints numbers', () => {
    expect(starts.cards.map((_, i) => lampAt(starts, i))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(lampsMonotone(starts)).toBe(true);
    expect(faceOf(starts, 4)).toBe('9');
    expect(keyFace(starts)).toBe('9');
  });

  it('files the first lit start and answers with its input index', () => {
    // mid of 0..6 is 3: start 7 is before the end, so it is dark and the
    // search moves right.
    const flipped = play(starts, [{ kind: 'flip' }]);
    expect(flipped.flipped).toBe(3);
    expect(refuse(starts, flipped, { kind: 'file' })).toBe('lampFalse');
    expect(refuse(starts, flipped, { kind: 'cutRight' })).toBe('wrongHalf');
    // mid of 4..6 is 5: start 12 lights, so it is filed before the hunt goes left.
    const lit = play(starts, [{ kind: 'flip' }, { kind: 'cutLeft' }, { kind: 'flip' }]);
    expect(lit.flipped).toBe(5);
    expect(refuse(starts, lit, { kind: 'cutRight' })).toBe('unfiled');
    expect(refuse(starts, lit, { kind: 'cutLeft' })).toBe('wrongHalf');

    const run = simulateCanonical(starts);
    expect(boundaryIndex(starts)).toBe(4);
    expect(run.state.verdict).toBe('emit');
    expect(run.state.candidate).toBe(4);
    expect(run.state.revealed).toContain(5);
    expect(run.actions).toBe(9);
    expect(payloadOf(starts, 4)).toBe('1');
  });

  it('declares none when every interval starts before the end: return -1', () => {
    const late: VergeLevel = { ...starts, key: 16 };
    expect(boundaryIndex(late)).toBeNull();
    const run = simulateCanonical(late);
    expect(run.state.verdict).toBe('none');
    expect(run.state.candidate).toBeNull();
    expect(run.actions).toBe(7);
    expect(LAW_INFO.atLeast.noneMeaning).toBe('no interval starts at or after this end: return -1');
    // The same row with the end on its last start still has an answer.
    expect(boundaryIndex({ ...starts, key: 15 })).toBe(6);
  });
});

describe('verdicts', () => {
  it('refuses emit and none while cards remain', () => {
    const state = createState(first);
    expect(refuse(first, state, { kind: 'emit' })).toBe('rangeOpen');
    expect(refuse(first, state, { kind: 'none' })).toBe('rangeOpen');
  });

  it('refuses none with a filled slot and emit with an empty one', () => {
    const run = simulateCanonical(first);
    let state = createState(first);
    // Replay the canonical run minus its final verdict.
    for (let i = 0; i < run.actions - 1; i += 1) {
      const lamp = state.flipped !== null ? lampAt(first, state.flipped) : false;
      const move: VergeMove = rangeEmpty(state)
        ? { kind: 'emit' }
        : state.flipped === null
          ? { kind: 'flip' }
          : lamp && !state.filed
            ? { kind: 'file' }
            : { kind: lamp ? 'cutRight' : 'cutLeft' };
      const result = applyMove(first, state, move);
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
    }
    expect(rangeEmpty(state)).toBe(true);
    expect(refuse(first, state, { kind: 'none' })).toBe('slotFilled');
    expect(refuse(first, state, { kind: 'flip' })).toBe('rangeEmpty');
    const done = applyMove(first, state, { kind: 'emit' });
    expect(done.ok && isComplete(done.state)).toBe(true);
    if (done.ok) expect(refuse(first, done.state, { kind: 'flip' })).toBe('done');
  });

  it('declares none only when no card ever lit', () => {
    const level: VergeLevel = { ...first, cards: [3, 5, 6], key: 20, par: 0 };
    const run = simulateCanonical(level);
    expect(run.state.verdict).toBe('none');
    expect(run.state.candidate).toBeNull();
    expect(run.actions).toBe(5);
    let state = createState(level);
    for (let i = 0; i < 4; i += 1) {
      const result = applyMove(level, state, { kind: state.flipped === null ? 'flip' : 'cutLeft' });
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
    }
    expect(refuse(level, state, { kind: 'emit' })).toBe('slotEmpty');
  });

  it('refuses a level whose law promises an answer that no card gives', () => {
    const level: VergeLevel = { ...LEVELS[1]!, cards: [2, 5, 6], key: 9, par: 0 };
    expect(LAW_INFO.reach.noneMeaning).toBeNull();
    // A snapshot history always opens with the constructor's (0, 0) write, so
    // an atMost read can never fall before every card either.
    expect(LAW_INFO.atMost.noneMeaning).toBeNull();
    expect(() => simulateCanonical(level)).toThrow(/promises an answer/);
  });

  it('refuses a row whose lamps are not monotone', () => {
    const level: VergeLevel = { ...LEVELS[2]!, cards: [4, 7, 11, 13, 16], key: 3, par: 0 };
    expect(lampsMonotone(level)).toBe(false);
    expect(() => simulateCanonical(level)).toThrow(/not monotone/);
  });
});

describe('cost', () => {
  it('costs one more flip when the row doubles', () => {
    const small: VergeLevel = {
      ...first,
      cards: Array.from({ length: 7 }, (_, i) => i + 1),
      key: 30,
      par: 0,
    };
    const big: VergeLevel = { ...small, cards: Array.from({ length: 15 }, (_, i) => i + 1) };
    const flips = (level: VergeLevel) => simulateCanonical(level).state.revealed.length;
    expect(flips(big)).toBe(flips(small) + 1);
  });
});
