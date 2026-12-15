import { describe, expect, it } from 'vitest';
import { buildPrefixSuffixArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/sidesLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bruteForceProducts,
  cellStage,
  createState,
  expectedOut,
  isComplete,
  ladderPar,
  leftProduct,
  phaseOf,
  rightProduct,
  simulateCanonical,
  type SidesLevel,
  type SidesMove,
  type SidesState,
} from './sides';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: SidesLevel = {
  id: 'test-sides',
  title: 't',
  objective: 'o',
  lesson: 'l',
  nums: [2, 3, 5],
  par: 99,
};

function walk(at: SidesLevel, start: SidesState, moves: SidesMove['kind'][]): SidesState {
  let state = start;
  for (const kind of moves) {
    const result = applyMove(at, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const PASS = (n: number): SidesMove['kind'][] =>
  Array.from({ length: n }, () => ['write', 'fold'] as const).flat();

describe('sides engine', () => {
  it('computes every product of the others the slow way, zeros and signs included', () => {
    expect(bruteForceProducts([2, 3, 5])).toEqual([15, 10, 6]);
    expect(bruteForceProducts([2, 0, 3, 4])).toEqual([0, 24, 0, 0]);
    expect(bruteForceProducts([0, 3, 0])).toEqual([0, 0, 0]);
    expect(bruteForceProducts([-2, 3, -1, 4])).toEqual([-12, 8, -24, 6]);
    // -0 reads as 0, the number every board prints.
    expect(Object.is(bruteForceProducts([0, -1, 2])[2], 0)).toBe(true);
    expect([leftProduct([2, 3, 5], 0), leftProduct([2, 3, 5], 2)]).toEqual([1, 6]);
    expect([rightProduct([2, 3, 5], 2), rightProduct([2, 3, 5], 0)]).toEqual([1, 15]);
  });

  it('prices every board at 4n + 1 whatever its values hold', () => {
    expect(ladderPar(level)).toBe(13);
    expect(ladderPar({ ...level, nums: [0, 0, -1, 4, 2, 1] })).toBe(25);
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      expect(run.actions, authored.id).toBe(authored.par);
      expect(run.actions, authored.id).toBe(ladderPar(authored));
      expect(isComplete(run.state), authored.id).toBe(true);
      expect(run.state.out, authored.id).toEqual(expectedOut(authored));
      expect(authored.par, authored.id).toBeGreaterThanOrEqual(3);
      expect(authored.par, authored.id).toBeLessThanOrEqual(30);
    }
  });

  it('pass 1 writes pre into out[i], then folds nums[i] into pre and steps right', () => {
    let state = createState(level);
    expect([state.pass, state.i, state.pre, phaseOf(state)]).toEqual([1, 0, 1, 'write']);
    expect(state.out).toEqual([null, null, null]);
    state = walk(level, state, ['write']);
    expect(state.out).toEqual([1, null, null]);
    expect(phaseOf(state)).toBe('fold');
    expect(cellStage(state, 0)).toBe('left');
    expect(cellStage(state, 1)).toBe('blank');
    state = walk(level, state, ['fold']);
    expect([state.i, state.pre, state.wrote]).toEqual([1, 2, false]);
    state = walk(level, state, ['write', 'fold', 'write', 'fold']);
    expect(state.out).toEqual([1, 2, 6]);
    expect([state.i, state.pre, phaseOf(state)]).toEqual([3, 30, 'turn']);
  });

  it('refuses a fold before the write — nums[i] would land in its own product', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'fold' })).toMatchObject({
      ok: false,
      reason: 'foldFirst',
      value: 2,
      register: 1,
      slot: null,
    });
  });

  it('refuses a second write on the same visit', () => {
    const state = walk(level, createState(level), ['write', 'fold', 'write']);
    expect(applyMove(level, state, { kind: 'write' })).toMatchObject({
      ok: false,
      reason: 'written',
      value: 3,
      register: 2,
      slot: 2,
    });
  });

  it('turns only off the right end of pass 1, and refuses write and fold there', () => {
    const fresh = createState(level);
    expect(applyMove(level, fresh, { kind: 'turn' })).toMatchObject({
      ok: false,
      reason: 'turnEarly',
    });
    const end = walk(level, fresh, PASS(3));
    expect(applyMove(level, end, { kind: 'write' })).toMatchObject({ reason: 'passOver' });
    expect(applyMove(level, end, { kind: 'fold' })).toMatchObject({ reason: 'passOver' });
    const turned = walk(level, end, ['turn']);
    expect([turned.pass, turned.i, turned.suf, turned.wrote]).toEqual([2, 2, 1, false]);
    expect(applyMove(level, turned, { kind: 'turn' })).toMatchObject({ reason: 'turnEarly' });
  });

  it('pass 2 multiplies suf into out[i], folds nums[i] into suf and steps left to done', () => {
    let state = walk(level, createState(level), [...PASS(3), 'turn']);
    expect(applyMove(level, state, { kind: 'fold' })).toMatchObject({
      reason: 'foldFirst',
      register: 1,
      slot: 6,
    });
    state = walk(level, state, ['write']);
    expect(state.out).toEqual([1, 2, 6]);
    expect(cellStage(state, 2)).toBe('final');
    expect(cellStage(state, 1)).toBe('left');
    state = walk(level, state, ['fold']);
    expect([state.i, state.suf]).toEqual([1, 5]);
    state = walk(level, state, ['write']);
    expect(state.out).toEqual([1, 10, 6]);
    expect(applyMove(level, state, { kind: 'write' })).toMatchObject({
      reason: 'written',
      slot: 10,
    });
    state = walk(level, state, ['fold', 'write']);
    expect(state.done).toBe(false);
    state = walk(level, state, ['fold']);
    expect(state.done).toBe(true);
    expect(state.out).toEqual([15, 10, 6]);
    expect([0, 1, 2].map((index) => cellStage(state, index))).toEqual(['final', 'final', 'final']);
  });

  it('zeros every slot when the row holds two zeros, and never prints -0', () => {
    const twoZeros: SidesLevel = { ...level, nums: [0, -3, 0, 2] };
    const run = simulateCanonical(twoZeros);
    expect(run.actions).toBe(17);
    expect(run.state.out).toEqual([0, 0, 0, 0]);
    expect(run.state.out.every((slot) => Object.is(slot, 0))).toBe(true);
    expect(run.state.out).toEqual(expectedOut(twoZeros));
  });

  it('refuses every move after done', () => {
    const run = simulateCanonical(level);
    for (const kind of ['write', 'fold', 'turn'] as const) {
      expect(applyMove(level, run.state, { kind })).toEqual({ ok: false, reason: 'done' });
    }
  });

  it('never mutates the state it was handed', () => {
    const state = walk(level, createState(level), ['write']);
    const before = JSON.stringify(state);
    applyMove(level, state, { kind: 'write' });
    applyMove(level, state, { kind: 'fold' });
    applyMove(level, state, { kind: 'turn' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['xs-01', 'xs-02', 'xs-03', 'xs-04', 'xs-05']);
    expect(getLevel('xs-03')?.nums).toContain(0);
  });

  it('builds a per-problem ladder whose rungs hold the boards their copy describes', () => {
    const spec = {
      pluginId: 'prep-arrays-self-exclude-product',
      title: 'Self exclude product',
      difficulty: 'Easy',
      pattern: 'p',
      statement: 'The statement of this problem is long enough to carry a lesson line.',
      invariant: 'The invariant of this problem is long enough to carry a lesson line.',
      nextMove: 'The next move of this problem is long enough to carry a lesson line.',
      guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
      proof: 'The proof of this problem is long enough to carry a lesson line.',
    } satisfies ProblemArcadeSpec;
    const levels = buildPrefixSuffixArcadeLevels(spec);
    expect(levels.map((built) => built.id)).toEqual([
      'arcade-1',
      'arcade-2',
      'arcade-3',
      'arcade-4',
      'arcade-5',
    ]);
    expect(JSON.stringify(buildPrefixSuffixArcadeLevels(spec))).toBe(JSON.stringify(levels));
    const [three, withOne, withZero, signed, whole] = levels.map((built) => built.nums);
    expect(three).toHaveLength(3);
    expect(three!.every((value) => value > 0)).toBe(true);
    expect(withOne).toHaveLength(4);
    expect(withOne!.filter((value) => value === 1)).toHaveLength(1);
    expect(withZero!.filter((value) => value === 0)).toHaveLength(1);
    expect(withZero![0]).not.toBe(0);
    expect(withZero![withZero!.length - 1]).not.toBe(0);
    expect(signed!.some((value) => value < 0)).toBe(true);
    expect(signed).not.toContain(0);
    expect(whole!.length).toBeGreaterThanOrEqual(5);
    expect(whole!.length).toBeLessThanOrEqual(6);
    expect(whole!.some((value) => value < 0)).toBe(true);
    expect(whole!.some((value) => value > 0)).toBe(true);
    for (const built of levels) {
      const run = simulateCanonical(built);
      expect(run.actions, built.id).toBe(built.par);
      expect(built.par, built.id).toBe(4 * built.nums.length + 1);
      expect(run.state.out, built.id).toEqual(bruteForceProducts(built.nums));
      for (const value of built.nums) expect(Math.abs(value), built.id).toBeLessThanOrEqual(5);
    }
  });
});
