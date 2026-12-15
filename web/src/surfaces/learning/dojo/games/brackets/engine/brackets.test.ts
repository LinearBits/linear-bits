import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  incoming,
  isBroken,
  isComplete,
  isOpener,
  partnerOf,
  simulateCanonical,
  topToken,
  type BracketLevel,
  type BracketToken,
} from './brackets';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level = (text: string, par = 99): BracketLevel => ({
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  tokens: [...text] as BracketToken[],
  par,
});

describe('brackets engine', () => {
  it('knows openers, partners and the live top', () => {
    expect(isOpener('(')).toBe(true);
    expect(isOpener(')')).toBe(false);
    expect(partnerOf('}')).toBe('{');
    const lv = level('({)');
    let state = createState(lv);
    expect(topToken(lv, state)).toBeNull();
    const pushed = applyMove(lv, state, 'push');
    expect(pushed.ok).toBe(true);
    if (!pushed.ok) return;
    state = pushed.state;
    expect(topToken(lv, state)).toBe('(');
    expect(incoming(lv, state)).toBe('{');
  });

  it('refuses a push on a closer and a pop on an opener', () => {
    const lv = level('()');
    const state = createState(lv);
    expect(applyMove(lv, state, 'pop')).toEqual({ ok: false, reason: 'notCloser' });
    const closerFirst = level(')');
    expect(applyMove(closerFirst, createState(closerFirst), 'push')).toEqual({
      ok: false,
      reason: 'notOpener',
    });
  });

  it('refuses a mismatched pop and a pop into an empty stack', () => {
    const lv = level('(]');
    let state = createState(lv);
    const pushed = applyMove(lv, state, 'push');
    if (!pushed.ok) throw new Error('push failed');
    state = pushed.state;
    expect(applyMove(lv, state, 'pop')).toEqual({ ok: false, reason: 'mismatch', top: '(' });
    const empty = level(')');
    expect(applyMove(empty, createState(empty), 'pop')).toEqual({
      ok: false,
      reason: 'emptyStack',
    });
  });

  it('accepts the invalid verdict only once the string is provably broken', () => {
    const good = level('()');
    expect(applyMove(good, createState(good), 'declareInvalid')).toEqual({
      ok: false,
      reason: 'stillLegal',
    });
    const bad = level(')');
    expect(isBroken(bad, createState(bad))).toBe(true);
    const declared = applyMove(bad, createState(bad), 'declareInvalid');
    expect(declared.ok && declared.state.verdict).toBe('invalid');
  });

  it('counts a leftover opener at the end of input as broken', () => {
    const lv = level('([]');
    const run = simulateCanonical(lv);
    expect(run.outcome).toBe('invalid');
    expect(isComplete(run.state)).toBe(true);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical scan settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('bk-01')?.tokens.join('')).toBe('([]{})');
  });
});
