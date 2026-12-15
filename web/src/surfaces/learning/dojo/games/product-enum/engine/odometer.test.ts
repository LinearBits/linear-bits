import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  MAX_MENU,
  allReadings,
  applyMove,
  canonicalMove,
  createState,
  isComplete,
  isExhausted,
  ledgerTotal,
  openWheel,
  prefixOf,
  readingCount,
  replayTo,
  simulateCanonical,
  untriedIndices,
  type OdometerLevel,
  type OdometerMove,
  type OdometerState,
} from './odometer';

const TWO_BY_TWO: OdometerLevel = {
  id: 'test-2x2',
  title: 't',
  objective: 'o',
  lesson: 'l',
  slots: [
    { label: 'w1', menu: ['a', 'b'] },
    { label: 'w2', menu: ['x', 'y'] },
  ],
  start: 0,
  par: 7,
};

const LISTS: OdometerLevel = {
  id: 'test-lists',
  title: 't',
  objective: 'o',
  lesson: 'l',
  slots: [
    { label: 'colour', menu: ['red', 'red'] },
    { label: 'size', menu: ['S', 'M'] },
  ],
  start: 0,
  joiner: '·',
  par: 7,
};

function play(level: OdometerLevel, state: OdometerState, ...moves: OdometerMove[]): OdometerState {
  let current = state;
  for (const move of moves) {
    const result = applyMove(level, current, move);
    if (!result.ok) throw new Error(`refused ${JSON.stringify(move)}: ${result.reason}`);
    current = result.state;
  }
  return current;
}

const commit = (index: number): OdometerMove => ({ kind: 'commit', index });
const carry: OdometerMove = { kind: 'carry' };

describe('authored ladder', () => {
  it('completes every level under the canonical run in exactly par actions', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.visited, level.id).toBe(readingCount(level));
      expect(run.state.emitted, level.id).toEqual(allReadings(level));
    }
  });

  it('keeps par inside the arcade window and the ladder rising', () => {
    LEVELS.forEach((level, index) => {
      expect(level.par).toBeGreaterThanOrEqual(3);
      expect(level.par).toBeLessThanOrEqual(30);
      if (index > 0) expect(level.par).toBeGreaterThan(LEVELS[index - 1]!.par);
    });
  });

  it('drops mid-roll levels on the wheel that emitted the last reading', () => {
    for (const level of LEVELS.filter((entry) => entry.start > 0)) {
      const state = createState(level);
      expect(state.visited).toBe(level.start);
      expect(openWheel(state)).toBe(level.slots.length - 1);
      expect(state.emitted).toEqual(allReadings(level).slice(0, level.start));
    }
  });

  it('keeps every wheel inside the key set that names its candidates', () => {
    for (const level of LEVELS) {
      for (const slot of level.slots) {
        expect(slot.menu.length, `${level.id} ${slot.label}`).toBeGreaterThanOrEqual(2);
        expect(slot.menu.length, `${level.id} ${slot.label}`).toBeLessThanOrEqual(MAX_MENU);
      }
    }
  });
});

describe('the product', () => {
  it('multiplies the menus out and emits readings in loop order', () => {
    expect(readingCount(TWO_BY_TWO)).toBe(4);
    expect(allReadings(TWO_BY_TWO)).toEqual(['ax', 'ay', 'bx', 'by']);
    expect(allReadings(LISTS)).toEqual(['red·S', 'red·M', 'red·S', 'red·M']);
    expect(ledgerTotal(LISTS)).toBe(2);
  });

  it('spells the prefix the closed wheels hold', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(1));
    expect(prefixOf(TWO_BY_TWO, state)).toBe('b');
    expect(openWheel(state)).toBe(1);
  });
});

describe('commit', () => {
  it('sets a wheel and opens the next one fresh', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(0));
    expect(state.path).toEqual([0]);
    expect(state.tried).toEqual([[0], []]);
    expect(untriedIndices(TWO_BY_TWO, state)).toEqual([0, 1]);
  });

  it('emits a reading from the last wheel and stays on it', () => {
    const before = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(0));
    const result = applyMove(TWO_BY_TWO, before, commit(1));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.reading).toBe('ay');
    expect(result.duplicate).toBe(false);
    expect(openWheel(result.state)).toBe(1);
    expect(result.state.emitted).toEqual(['ay']);
    expect(result.state.visited).toBe(1);
  });

  it('accepts candidates in any order, as long as each runs once', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(1), commit(1), commit(0));
    expect(state.emitted).toEqual(['by', 'bx']);
    expect(isExhausted(TWO_BY_TWO, state)).toBe(true);
  });

  it('refuses a candidate already tried under this prefix', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(0), commit(0));
    const result = applyMove(TWO_BY_TWO, state, commit(0));
    expect(result).toMatchObject({
      ok: false,
      reason: 'alreadyTried',
      wheel: 1,
      candidate: 'x',
      candidateIndex: 0,
    });
    // Positions, not names: a wheel may list the same name on two keys.
    if (!result.ok) expect(result.untried).toEqual([1]);
  });

  it('refuses a candidate the open wheel does not have', () => {
    const result = applyMove(TWO_BY_TWO, createState(TWO_BY_TWO), commit(5));
    expect(result).toMatchObject({ ok: false, reason: 'noSuchCandidate', wheel: 0 });
  });

  it('drops a duplicate reading with the key set but still counts the visit', () => {
    const state = play(
      LISTS,
      createState(LISTS),
      commit(0),
      commit(0),
      commit(1),
      carry,
      commit(1),
    );
    const result = applyMove(LISTS, state, commit(0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.reading).toBe('red·S');
    expect(result.duplicate).toBe(true);
    expect(result.state.emitted).toEqual(['red·S', 'red·M']);
    expect(result.state.dupes).toBe(1);
    expect(result.state.visited).toBe(3);
    expect(isComplete(result.state)).toBe(false);
  });

  it('is done only once every reading of the product is visited, dupes included', () => {
    const run = simulateCanonical(LISTS);
    expect(run.actions).toBe(7);
    expect(run.state.visited).toBe(4);
    expect(run.state.dupes).toBe(2);
    expect(run.state.emitted).toEqual(['red·S', 'red·M']);
    expect(isComplete(run.state)).toBe(true);
  });
});

describe('carry', () => {
  it('refuses to return while the open wheel still has untried candidates', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(0), commit(0));
    const result = applyMove(TWO_BY_TWO, state, carry);
    expect(result).toMatchObject({ ok: false, reason: 'notExhausted', wheel: 1 });
    if (!result.ok) expect(result.untried).toEqual([1]);
  });

  it('returns one wheel when the wheel behind still has something untried', () => {
    const state = play(TWO_BY_TWO, createState(TWO_BY_TWO), commit(0), commit(0), commit(1));
    const result = applyMove(TWO_BY_TWO, state, carry);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rolled).toBe(1);
    expect(result.wheel).toBe(0);
    expect(result.state.path).toEqual([]);
    expect(result.state.tried).toEqual([[0]]);
    expect(untriedIndices(TWO_BY_TWO, result.state)).toEqual([1]);
    expect(result.state.carries).toBe(1);
  });

  it('rolls through every spent wheel in one move, like 0199 to 0200', () => {
    const level = LEVELS[2]!; // three bit wheels
    // 000, 001 spend wheel 3; carry; 010, 011 spend wheels 3 and 2 together.
    const state = play(
      level,
      createState(level),
      commit(0),
      commit(0),
      commit(0),
      commit(1),
      carry,
      commit(1),
      commit(0),
      commit(1),
    );
    expect(state.emitted).toEqual(['000', '001', '010', '011']);
    const result = applyMove(level, state, carry);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rolled).toBe(2);
    expect(result.wheel).toBe(0);
    expect(result.state.path).toEqual([]);
    expect(untriedIndices(level, result.state)).toEqual([1]);
  });

  it('never lands on a spent wheel', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const move = canonicalMove(level, state);
        const result = applyMove(level, state, move);
        expect(result.ok).toBe(true);
        if (!result.ok) break;
        if (result.kind === 'carry') expect(isExhausted(level, result.state)).toBe(false);
        state = result.state;
      }
    }
  });
});

describe('done', () => {
  it('refuses every move after the last reading', () => {
    const { state } = simulateCanonical(TWO_BY_TWO);
    expect(applyMove(TWO_BY_TWO, state, commit(0))).toMatchObject({ ok: false, reason: 'done' });
    expect(applyMove(TWO_BY_TWO, state, carry)).toMatchObject({ ok: false, reason: 'done' });
  });
});

describe('start', () => {
  it('replays the canonical walk up to the requested reading', () => {
    const state = replayTo(TWO_BY_TWO, 3);
    expect(state.emitted).toEqual(['ax', 'ay', 'bx']);
    expect(state.path).toEqual([1]);
    expect(untriedIndices(TWO_BY_TWO, state)).toEqual([1]);
    expect(simulateCanonical({ ...TWO_BY_TWO, start: 3 }).actions).toBe(1);
  });

  it('rejects a start the row cannot reach or that leaves nothing to roll', () => {
    expect(() => replayTo(TWO_BY_TWO, 4)).toThrow();
    expect(() => replayTo(TWO_BY_TWO, -1)).toThrow();
    expect(() => replayTo(TWO_BY_TWO, 1.5)).toThrow();
    expect(() => simulateCanonical({ ...TWO_BY_TWO, start: 4 })).toThrow();
  });

  it('rejects a wheel with more candidates than the key set can name', () => {
    const wide: OdometerLevel = {
      ...TWO_BY_TWO,
      slots: [
        { label: 'w1', menu: ['a', 'b'] },
        { label: 'w2', menu: ['v', 'w', 'x', 'y', 'z'] },
      ],
    };
    expect(() => createState(wide)).toThrow(/only 4 keys/);
    expect(() => simulateCanonical(wide)).toThrow();
  });

  it('rejects a row with an empty wheel', () => {
    const empty: OdometerLevel = { ...TWO_BY_TWO, slots: [{ label: 'w', menu: [] }] };
    expect(() => createState(empty)).toThrow();
    expect(() => simulateCanonical({ ...TWO_BY_TWO, slots: [] })).toThrow();
  });
});
