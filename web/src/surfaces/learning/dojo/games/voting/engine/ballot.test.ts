import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentBallot,
  expectedMove,
  isComplete,
  simulateCanonical,
  strictMajority,
  type BallotLevel,
} from './ballot';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: BallotLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  // B holds 3 of 5 — a strict majority — and the dial crosses zero at ballot two.
  stream: ['A', 'B', 'B', 'B', 'A'],
  par: 99,
};

describe('ballot engine', () => {
  it('starts with an empty card and the first ballot up', () => {
    const state = createState(level);
    expect(state).toEqual({ index: 0, candidate: null, counter: 0, done: false });
    expect(currentBallot(level, state)).toBe('A');
    expect(expectedMove(level, state)).toBe('adopt');
  });

  it('refuses support or cancel while the dial is empty', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'support' })).toEqual({
      ok: false,
      reason: 'counterEmpty',
    });
    expect(applyMove(level, state, { kind: 'against' })).toEqual({
      ok: false,
      reason: 'counterEmpty',
    });
  });

  it('refuses an adopt while the dial still holds, and mismatched verdicts', () => {
    const adopted = applyMove(level, createState(level), { kind: 'adopt' });
    expect(adopted.ok).toBe(true);
    if (!adopted.ok) return;
    // Ballot two is "B" against candidate "A": adopting and supporting are both wrong.
    expect(applyMove(level, adopted.state, { kind: 'adopt' })).toEqual({
      ok: false,
      reason: 'counterHolds',
    });
    expect(applyMove(level, adopted.state, { kind: 'support' })).toEqual({
      ok: false,
      reason: 'notMatching',
    });
  });

  it('never lets a matching ballot cancel its own candidate', () => {
    let state = createState(level);
    for (const kind of ['adopt', 'against', 'adopt'] as const) {
      const moved = applyMove(level, state, { kind });
      expect(moved.ok).toBe(true);
      if (moved.ok) state = moved.state;
    }
    // Ballot four is "B" and the card holds "B" with the dial at one.
    expect(state).toMatchObject({ candidate: 'B', counter: 1 });
    expect(applyMove(level, state, { kind: 'against' })).toEqual({ ok: false, reason: 'matching' });
  });

  it('walks the whole count and settles on the majority', () => {
    let state = createState(level);
    let actions = 0;
    while (!isComplete(state)) {
      const moved = applyMove(level, state, { kind: expectedMove(level, state)! });
      expect(moved.ok).toBe(true);
      if (!moved.ok) return;
      state = moved.state;
      actions += 1;
    }
    expect(actions).toBe(level.stream.length);
    expect(state.candidate).toBe('B');
    expect(applyMove(level, state, { kind: 'adopt' })).toEqual({ ok: false, reason: 'done' });
  });

  it('finds the strict majority only when one truly exists', () => {
    expect(strictMajority(['A', 'B', 'A'])).toBe('A');
    expect(strictMajority(['A', 'B'])).toBeNull();
    // Half is not a majority: two of four is a tie, not a winner.
    expect(strictMajority(['A', 'B', 'C', 'A'])).toBeNull();
  });

  it('refuses to canonicalise a stream without a strict majority', () => {
    const rigged: BallotLevel = { ...level, stream: ['A', 'B', 'B', 'A'] };
    expect(() => simulateCanonical(rigged)).toThrow(/strict majority/);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical count settles at par on the majority',
    (_id, lv) => {
      const majority = strictMajority(lv.stream);
      expect(majority).not.toBeNull();
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(lv.par).toBe(lv.stream.length);
      expect(isComplete(run.state)).toBe(true);
      expect(run.state.candidate).toBe(majority);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('vt-01')?.stream).toHaveLength(6);
  });
});
