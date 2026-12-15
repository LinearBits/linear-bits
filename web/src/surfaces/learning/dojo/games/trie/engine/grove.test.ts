import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  expectedLetter,
  isComplete,
  simulateCanonical,
  wordsIn,
  type GroveLevel,
} from './grove';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: GroveLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  seed: ['car', 'cat'],
  ops: [
    { kind: 'search', word: 'ca' },
    { kind: 'insert', word: 'cab' },
  ],
  par: 99,
};

describe('grove engine', () => {
  it('seeds shared prefixes into one branch', () => {
    const state = createState(level);
    expect(wordsIn(state)).toEqual(['car', 'cat']);
    // root + c + a + r + t = 5 nodes, not 7.
    expect(state.nodes).toHaveLength(5);
    expect(currentOp(level, state)?.word).toBe('ca');
    expect(expectedLetter(level, state)).toBe('c');
  });

  it('refuses the wrong letter and names the one the word needs', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'letter', letter: 'z' })).toEqual({
      ok: false,
      reason: 'wrongLetter',
      expected: 'c',
    });
  });

  it('says no to a path that exists but is not a word', () => {
    let state = createState(level);
    for (const letter of ['c', 'a']) {
      const walked = applyMove(level, state, { kind: 'letter', letter });
      expect(walked.ok).toBe(true);
      if (walked.ok) state = walked.state;
    }
    expect(applyMove(level, state, { kind: 'claim' })).toEqual({ ok: false, reason: 'notWord' });
    const rejected = applyMove(level, state, { kind: 'reject' });
    expect(rejected.ok).toBe(true);
    if (rejected.ok) expect(rejected.state.opAt).toBe(1);
  });

  it('grows a branch only where the insert path is missing', () => {
    let state = createState(level);
    // Clear the first op (search 'ca') the honest way: walk it, then reject.
    for (const letter of ['c', 'a']) {
      const walked = applyMove(level, state, { kind: 'letter', letter });
      if (!walked.ok) throw new Error('walk failed');
      state = walked.state;
    }
    const rejected = applyMove(level, state, { kind: 'reject' });
    if (!rejected.ok) throw new Error('reject failed');
    state = rejected.state;
    const before = state.nodes.length;
    for (const letter of ['c', 'a']) {
      const walked = applyMove(level, state, { kind: 'letter', letter });
      if (!walked.ok) throw new Error('walk failed');
      expect(walked.grew).toBe(false);
      state = walked.state;
    }
    const grown = applyMove(level, state, { kind: 'letter', letter: 'b' });
    expect(grown.ok && grown.grew).toBe(true);
    if (!grown.ok) return;
    expect(grown.state.nodes).toHaveLength(before + 1);
    const claimed = applyMove(level, grown.state, { kind: 'claim' });
    expect(claimed.ok).toBe(true);
    if (claimed.ok) expect(wordsIn(claimed.state)).toEqual(['cab', 'car', 'cat']);
  });

  it('never lets an insert be rejected', () => {
    const inserting: GroveLevel = { ...level, ops: [{ kind: 'insert', word: 'zip' }] };
    expect(applyMove(inserting, createState(inserting), { kind: 'reject' })).toEqual({
      ok: false,
      reason: 'reallyThere',
    });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical walk settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      const inserted = lv.ops.filter((op) => op.kind === 'insert').map((op) => op.word);
      expect(wordsIn(run.state)).toEqual([...new Set([...lv.seed, ...inserted])].sort());
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('tr-01')?.ops).toHaveLength(2);
  });
});
