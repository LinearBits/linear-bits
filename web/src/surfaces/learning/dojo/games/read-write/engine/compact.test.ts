import { describe, expect, it } from 'vitest';
import { buildCompactArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/compactLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  answerOf,
  applyMove,
  createState,
  expectedRow,
  isComplete,
  keeperCount,
  ladderPar,
  phaseOf,
  simulateCanonical,
  startPointer,
  type CompactLevel,
  type CompactMove,
  type CompactState,
} from './compact';

const zeros: CompactLevel = {
  id: 'test-zeros',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'zeros',
  values: [0, 3, 0, -2, 5],
  par: 99,
};

const dedupe: CompactLevel = {
  id: 'test-dedupe',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'dedupe',
  values: [1, 1, 2, 2, 2, 4],
  par: 99,
};

function walk(
  level: CompactLevel,
  start: CompactState,
  moves: CompactMove['kind'][],
): CompactState {
  let state = start;
  for (const kind of moves) {
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('compact engine', () => {
  it('starts move zeroes at slot 0 and remove duplicates past its free first slot', () => {
    expect(startPointer(zeros)).toBe(0);
    expect(startPointer(dedupe)).toBe(1);
    const fresh = createState(dedupe);
    expect([fresh.r, fresh.w, fresh.k, phaseOf(dedupe, fresh)]).toEqual([1, 1, null, 'scan']);
  });

  it('reaches the answer the problem asks for on both modes', () => {
    expect(expectedRow(zeros)).toEqual([3, -2, 5, 0, 0]);
    expect(expectedRow(dedupe)).toEqual([1, 2, 4]);
    expect(keeperCount(zeros)).toBe(3);
    expect(keeperCount(dedupe)).toBe(3);
    for (const level of [zeros, dedupe, ...LEVELS]) {
      const run = simulateCanonical(level);
      expect(answerOf(level, run.state), level.id).toEqual(expectedRow(level));
    }
    expect(simulateCanonical(dedupe).state.k).toBe(3);
  });

  it('prices a board at n + zeros for move zeroes and (n − 1) + 1 for remove duplicates', () => {
    expect(ladderPar(zeros)).toBe(5 + 2);
    expect(ladderPar(dedupe)).toBe(5 + 1);
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(run.actions, level.id).toBe(ladderPar(level));
      expect(isComplete(run.state), level.id).toBe(true);
      expect(answerOf(level, run.state), level.id).toEqual(expectedRow(level));
      expect(level.par, level.id).toBeGreaterThanOrEqual(3);
      expect(level.par, level.id).toBeLessThanOrEqual(30);
    }
  });

  it('keep copies nums[r] down to w and moves both; skip moves r alone', () => {
    let state = walk(zeros, createState(zeros), ['skip']);
    expect([state.r, state.w]).toEqual([1, 0]);
    const kept = applyMove(zeros, state, { kind: 'keep' });
    expect(kept).toMatchObject({ ok: true, kind: 'keep', read: 3, wrote: 0 });
    state = kept.ok ? kept.state : state;
    expect(state.row).toEqual([3, 3, 0, -2, 5]);
    expect([state.r, state.w]).toEqual([2, 1]);
  });

  it('refuses to keep a zero and to skip a non-zero — negatives are keepers too', () => {
    const fresh = createState(zeros);
    expect(applyMove(zeros, fresh, { kind: 'keep' })).toMatchObject({
      ok: false,
      reason: 'notKeeper',
      value: 0,
    });
    const onNegative = walk(zeros, fresh, ['skip', 'keep', 'skip']);
    expect(onNegative.row[onNegative.r]).toBe(-2);
    expect(applyMove(zeros, onNegative, { kind: 'skip' })).toMatchObject({
      ok: false,
      reason: 'keeper',
      value: -2,
    });
  });

  it('refuses to zero-fill while r is still on the row, then fills from w to the end', () => {
    const fresh = createState(zeros);
    expect(applyMove(zeros, fresh, { kind: 'fill' })).toMatchObject({
      ok: false,
      reason: 'scanOpen',
    });
    let state = walk(zeros, fresh, ['skip', 'keep', 'skip', 'keep', 'keep']);
    expect(phaseOf(zeros, state)).toBe('fill');
    expect(state.row).toEqual([3, -2, 5, -2, 5]);
    expect(applyMove(zeros, state, { kind: 'keep' })).toMatchObject({ reason: 'scanOver' });
    expect(applyMove(zeros, state, { kind: 'return' })).toMatchObject({ reason: 'noReturn' });
    state = walk(zeros, state, ['fill', 'fill']);
    expect(state.done).toBe(true);
    expect(state.row).toEqual([3, -2, 5, 0, 0]);
  });

  it('rewrites zeros that already sit at the end: the scan reads them and the fill writes them', () => {
    const tail: CompactLevel = { ...zeros, values: [4, 7, 0, 0] };
    const run = simulateCanonical(tail);
    expect(run.actions).toBe(4 + 2);
    expect(run.state.row).toEqual([4, 7, 0, 0]);
  });

  it('compares with nums[r − 1] in the row being written and skips repeats', () => {
    let state = createState(dedupe);
    expect(applyMove(dedupe, state, { kind: 'keep' })).toMatchObject({
      ok: false,
      reason: 'notKeeper',
      value: 1,
      prev: 1,
    });
    state = walk(dedupe, state, ['skip']);
    expect(applyMove(dedupe, state, { kind: 'skip' })).toMatchObject({
      ok: false,
      reason: 'keeper',
      value: 2,
      prev: 1,
    });
    state = walk(dedupe, state, ['keep']);
    expect(state.row).toEqual([1, 2, 2, 2, 2, 4]);
    expect([state.r, state.w]).toEqual([3, 2]);
  });

  it('nums[r − 1] still holds its original value whenever r reads the slot after it', () => {
    const rows = [
      [1, 1, 2, 2, 2, 4],
      [-3, -3, 1, 2, 2, 2, 6, 8, 8],
      [1, 2, 3, 4, 5],
      [7, 7, 7, 7],
    ];
    for (const values of rows) {
      const level: CompactLevel = { ...dedupe, values };
      let state = createState(level);
      while (phaseOf(level, state) === 'scan') {
        expect(state.row[state.r - 1]).toBe(values[state.r - 1]);
        const keep = values[state.r] !== values[state.r - 1];
        state = walk(level, state, [keep ? 'keep' : 'skip']);
      }
    }
  });

  it('returns k = w only once the scan is over, and never fills', () => {
    const fresh = createState(dedupe);
    expect(applyMove(dedupe, fresh, { kind: 'return' })).toMatchObject({ reason: 'scanOpen' });
    expect(applyMove(dedupe, fresh, { kind: 'fill' })).toMatchObject({ reason: 'noFill' });
    const scanned = walk(dedupe, fresh, ['skip', 'keep', 'skip', 'skip', 'keep']);
    expect(phaseOf(dedupe, scanned)).toBe('answer');
    expect(applyMove(dedupe, scanned, { kind: 'skip' })).toMatchObject({ reason: 'scanOver' });
    const returned = applyMove(dedupe, scanned, { kind: 'return' });
    expect(returned).toMatchObject({ ok: true, kind: 'return' });
    expect(returned.ok && returned.state.k).toBe(3);
    expect(returned.ok && returned.state.row.slice(0, 3)).toEqual([1, 2, 4]);
  });

  it('plays an all-distinct row as self-copies and an all-equal row down to k = 1', () => {
    const distinct: CompactLevel = { ...dedupe, values: [2, 4, 5, 9] };
    let state = createState(distinct);
    while (phaseOf(distinct, state) === 'scan') {
      expect(state.w).toBe(state.r);
      state = walk(distinct, state, ['keep']);
    }
    expect(state.row).toEqual([2, 4, 5, 9]);
    const same: CompactLevel = { ...dedupe, values: [6, 6, 6, 6, 6] };
    const run = simulateCanonical(same);
    expect(run.state.k).toBe(1);
    expect(run.actions).toBe(5);
  });

  it('refuses every move after done and never mutates the state it was handed', () => {
    const run = simulateCanonical(zeros);
    for (const kind of ['keep', 'skip', 'fill', 'return'] as const) {
      expect(applyMove(zeros, run.state, { kind })).toEqual({ ok: false, reason: 'done' });
    }
    const state = createState(zeros);
    const before = JSON.stringify(state);
    applyMove(zeros, state, { kind: 'skip' });
    applyMove(zeros, walk(zeros, state, ['skip']), { kind: 'keep' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['wh-01', 'wh-02', 'wh-03', 'wh-04', 'wh-05']);
    expect(LEVELS.map((level) => level.mode)).toEqual([
      'zeros',
      'zeros',
      'dedupe',
      'dedupe',
      'zeros',
    ]);
  });

  it('builds a per-problem ladder that lands on the mode that is that problem', () => {
    const spec = (pluginId: string): ProblemArcadeSpec => ({
      pluginId,
      title: pluginId,
      difficulty: 'Easy',
      pattern: 'p',
      statement: 'The statement of this problem is long enough to carry a lesson line.',
      invariant: 'The invariant of this problem is long enough to carry a lesson line.',
      nextMove: 'The next move of this problem is long enough to carry a lesson line.',
      guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
      proof: 'The proof of this problem is long enough to carry a lesson line.',
    });
    const moved = buildCompactArcadeLevels(spec('prep-arrays-move-all-zeros-to-end'));
    const deduped = buildCompactArcadeLevels(spec('prep-arrays-remove-duplicates-in-place'));
    expect(moved.map((level) => level.mode)).toEqual(Array(5).fill('zeros'));
    expect(deduped.map((level) => level.mode)).toEqual(Array(5).fill('dedupe'));
    for (const levels of [moved, deduped]) {
      for (const level of levels) {
        const run = simulateCanonical(level);
        expect(run.actions, level.id).toBe(level.par);
        expect(answerOf(level, run.state), level.id).toEqual(expectedRow(level));
      }
    }

    // Each rung's board is the one its mechanic describes.
    const [single, front, run, tail, mixed] = moved.map((level) => level.values);
    expect(single!.filter((value) => value === 0)).toHaveLength(1);
    expect(single![0]).not.toBe(0);
    expect(single![single!.length - 1]).not.toBe(0);
    expect(front![0]).toBe(0);
    expect(front![1]).toBe(0);
    expect(run!.join(',')).toMatch(/(^|,)0,0,0,/);
    expect(run!.filter((value) => value === 0)).toHaveLength(3);
    expect(run![0]).not.toBe(0);
    const firstTailZero = tail!.indexOf(0);
    expect(tail!.slice(firstTailZero).every((value) => value === 0)).toBe(true);
    expect(firstTailZero).toBeGreaterThan(0);
    expect(mixed!.filter((value) => value < 0).length).toBeGreaterThanOrEqual(2);
    expect(mixed!.length).toBeGreaterThan(single!.length);

    const [pair, repeats, distinct, same, runs] = deduped.map((level) => level.values);
    const sorted = (values: number[]) => values.every((v, i) => i === 0 || values[i - 1]! <= v);
    for (const values of [pair, repeats, distinct, same, runs]) expect(sorted(values!)).toBe(true);
    expect(new Set(pair).size).toBe(pair!.length - 1);
    expect(
      Math.max(...[...new Set(repeats)].map((v) => repeats!.filter((x) => x === v).length)),
    ).toBeGreaterThanOrEqual(3);
    expect(new Set(distinct).size).toBe(distinct!.length);
    expect(new Set(same).size).toBe(1);
    expect(runs![0]).toBeLessThan(0);
    expect(runs!.length - new Set(runs).size).toBeGreaterThanOrEqual(3);
  });
});
