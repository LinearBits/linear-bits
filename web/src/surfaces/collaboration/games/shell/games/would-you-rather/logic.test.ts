import { describe, expect, it } from 'vitest';
import {
  applyDeltas,
  compatLabel,
  computeRoundDeltas,
  freshState,
  isMatch,
  isWyrState,
  matchedSoFar,
  ROUNDS,
  startGame,
  type WyrChoice,
} from './logic';

describe('would-you-rather state machine', () => {
  it('starts in category-pick with empty prompts', () => {
    const state = freshState();
    expect(state.phase).toBe('category-pick');
    expect(state.round).toBe(0);
    expect(state.prompts).toEqual([]);
    expect(state.deadline).toBeNull();
  });

  it('transitions to picking with seeded prompts on startGame', () => {
    const next = startGame(['fun'], 42);
    expect(next.phase).toBe('picking');
    expect(next.round).toBe(0);
    expect(next.prompts).toHaveLength(ROUNDS);
    expect(next.categories).toEqual(['fun']);
    expect(next.answers).toEqual({});
    expect(next.scores).toEqual({});
  });

  it('detects matching picks between two players', () => {
    const answers: Record<string, WyrChoice> = { host: 'a', guest: 'a' };
    expect(isMatch(answers, ['host', 'guest'])).toBe(true);
    expect(isMatch({ host: 'a', guest: 'b' }, ['host', 'guest'])).toBe(false);
    expect(isMatch({ host: 'a' }, ['host', 'guest'])).toBe(false);
  });

  it('awards +2 each on a match, +1 each on a split', () => {
    expect(computeRoundDeltas({ a: 'a', b: 'a' }, ['a', 'b'])).toEqual({ a: 2, b: 2 });
    expect(computeRoundDeltas({ a: 'a', b: 'b' }, ['a', 'b'])).toEqual({ a: 1, b: 1 });
  });

  it('folds round deltas into cumulative scores', () => {
    const scores = applyDeltas({ a: 2 }, { a: 1, b: 2 });
    expect(scores).toEqual({ a: 3, b: 2 });
  });

  it('labels compatibility from match ratio', () => {
    expect(compatLabel(6, 8)).toBe('soulmates');
    expect(compatLabel(4, 8)).toBe('wellMatched');
    expect(compatLabel(2, 8)).toBe('beautyInDifference');
    expect(compatLabel(0, 0)).toBe('beautyInDifference');
  });
});

describe('would-you-rather progress', () => {
  const ids = ['a', 'b'];
  const answers: Record<number, Record<string, WyrChoice>> = {
    0: { a: 'a', b: 'a' },
    1: { a: 'a', b: 'b' },
    2: { a: 'b', b: 'b' },
  };

  it('counts matched rounds, including the one being revealed', () => {
    const base = { ...freshState(), answers };
    expect(matchedSoFar({ ...base, phase: 'picking', round: 2 }, ids)).toBe(1);
    expect(matchedSoFar({ ...base, phase: 'reveal', round: 2 }, ids)).toBe(2);
    expect(matchedSoFar({ ...base, phase: 'over', round: 2 }, ids)).toBe(2);
  });

  it('accepts only well-formed snapshots', () => {
    expect(isWyrState(freshState())).toBe(true);
    expect(isWyrState({ ...freshState(), phase: 'lobby' })).toBe(false);
    expect(isWyrState({ ...freshState(), prompts: null })).toBe(false);
  });
});
