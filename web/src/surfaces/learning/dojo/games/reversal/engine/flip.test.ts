import { describe, expect, it } from 'vitest';
import { buildFlipArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/flipLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  effectiveRotation,
  expectedRow,
  goalRow,
  isComplete,
  ladderPar,
  phaseOf,
  segmentPar,
  segmentsFor,
  simulateCanonical,
  wordSpans,
  type FlipLevel,
  type FlipMove,
  type FlipState,
} from './flip';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const reverse: FlipLevel = {
  id: 'test-reverse',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'reverse',
  tiles: ['1', '2', '3', '4', '5'],
  par: 99,
};

const rotate: FlipLevel = {
  id: 'test-rotate',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'rotate',
  tiles: ['1', '2', '3', '4', '5', '6', '7'],
  rotateBy: 3,
  par: 99,
};

const words: FlipLevel = {
  id: 'test-words',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'words',
  tiles: 'a big cat'.split(''),
  par: 99,
};

function walk(level: FlipLevel, start: FlipState, moves: FlipMove['kind'][]): FlipState {
  let state = start;
  for (const kind of moves) {
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('flip engine', () => {
  it('lays out one segment for a reversal, three for a rotation, whole-then-words for words', () => {
    expect(segmentsFor(reverse).map((s) => [s.lo, s.hi])).toEqual([[0, 4]]);
    expect(segmentsFor(rotate).map((s) => [s.lo, s.hi])).toEqual([
      [0, 6],
      [0, 2],
      [3, 6],
    ]);
    // 'a big cat' mirrored is 'tac gib a': spans 0..2, 4..6, 8..8.
    expect(segmentsFor(words).map((s) => [s.lo, s.hi])).toEqual([
      [0, 8],
      [0, 2],
      [4, 6],
      [8, 8],
    ]);
    expect(wordSpans('  x  yy '.split(''))).toEqual([
      { lo: 2, hi: 2 },
      { lo: 5, hi: 6 },
    ]);
  });

  it('reduces k modulo n before cutting the segments', () => {
    expect(effectiveRotation({ ...rotate, rotateBy: 10 })).toBe(3);
    expect(effectiveRotation({ ...rotate, rotateBy: 7 })).toBe(0);
    expect(segmentsFor({ ...rotate, rotateBy: 10 })).toEqual(segmentsFor(rotate));
  });

  it('reaches the answer the problem asks for on every mode', () => {
    expect(goalRow(reverse)).toEqual(['5', '4', '3', '2', '1']);
    expect(goalRow(rotate)).toEqual(['5', '6', '7', '1', '2', '3', '4']);
    expect(goalRow(words).join('')).toBe('cat big a');
    for (const level of [reverse, rotate, words, ...LEVELS]) {
      expect(goalRow(level), level.id).toEqual(expectedRow(level));
    }
  });

  it('prices every segment at 2·floor(len/2) + 1 whatever its tiles hold', () => {
    expect(segmentPar({ lo: 0, hi: 3, label: '' })).toBe(5);
    expect(segmentPar({ lo: 0, hi: 4, label: '' })).toBe(5);
    expect(segmentPar({ lo: 2, hi: 2, label: '' })).toBe(1);
    expect(ladderPar(rotate)).toBe(7 + 3 + 5);
    expect(ladderPar(words)).toBe(9 + 3 + 3 + 1);
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(run.actions, level.id).toBe(ladderPar(level));
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.row, level.id).toEqual(expectedRow(level));
      expect(level.par, level.id).toBeGreaterThanOrEqual(3);
      expect(level.par, level.id).toBeLessThanOrEqual(30);
    }
  });

  it('swaps the tiles under the markers and closes both in by one', () => {
    let state = createState(reverse);
    expect([state.i, state.j, phaseOf(state)]).toEqual([0, 4, 'swap']);
    state = walk(reverse, state, ['swap']);
    expect(state.row).toEqual(['5', '2', '3', '4', '1']);
    expect(phaseOf(state)).toBe('close');
    state = walk(reverse, state, ['close']);
    expect([state.i, state.j, state.swapped]).toEqual([1, 3, false]);
  });

  it('refuses to swap the same pair twice — the next key is close', () => {
    const state = walk(reverse, createState(reverse), ['swap']);
    const refused = applyMove(reverse, state, { kind: 'swap' });
    expect(refused).toMatchObject({ ok: false, reason: 'alreadySwapped', left: '5', right: '1' });
    expect(state.row).toEqual(['5', '2', '3', '4', '1']);
  });

  it('refuses to close over a pair that was never swapped', () => {
    const state = createState(reverse);
    expect(applyMove(reverse, state, { kind: 'close' })).toMatchObject({
      ok: false,
      reason: 'skippedPair',
      left: '1',
      right: '5',
    });
  });

  it('refuses to seal while the markers are still apart', () => {
    const fresh = createState(reverse);
    expect(applyMove(reverse, fresh, { kind: 'seal' })).toMatchObject({
      ok: false,
      reason: 'segmentOpen',
    });
    const swapped = walk(reverse, fresh, ['swap']);
    expect(applyMove(reverse, swapped, { kind: 'seal' })).toMatchObject({
      ok: false,
      reason: 'segmentOpen',
    });
  });

  it('leaves the middle tile of an odd segment alone: the markers meet and only seal is legal', () => {
    const state = walk(reverse, createState(reverse), ['swap', 'close', 'swap', 'close']);
    expect([state.i, state.j]).toEqual([2, 2]);
    expect(phaseOf(state)).toBe('seal');
    expect(applyMove(reverse, state, { kind: 'swap' })).toMatchObject({
      ok: false,
      reason: 'markersMet',
    });
    expect(applyMove(reverse, state, { kind: 'close' })).toMatchObject({
      ok: false,
      reason: 'markersMet',
    });
    const sealed = applyMove(reverse, state, { kind: 'seal' });
    expect(sealed).toMatchObject({ ok: true, kind: 'seal', sealed: 0 });
    expect(sealed.ok && sealed.state.done).toBe(true);
    expect(sealed.ok && sealed.state.row).toEqual(['5', '4', '3', '2', '1']);
  });

  it('crosses the markers on an even segment and still seals', () => {
    const even: FlipLevel = { ...reverse, tiles: ['a', 'b', 'c', 'd'] };
    const state = walk(even, createState(even), ['swap', 'close', 'swap', 'close']);
    expect([state.i, state.j]).toEqual([2, 1]);
    expect(phaseOf(state)).toBe('seal');
    expect(applyMove(even, state, { kind: 'swap' })).toMatchObject({ reason: 'markersMet' });
  });

  it('sealing hands the markers to the next segment of the ladder', () => {
    let state = createState(rotate);
    state = walk(rotate, state, ['swap', 'close', 'swap', 'close', 'swap', 'close', 'seal']);
    expect(state.row).toEqual(['7', '6', '5', '4', '3', '2', '1']);
    expect([state.seg, state.i, state.j, state.swapped, state.done]).toEqual([
      1,
      0,
      2,
      false,
      false,
    ]);
    state = walk(rotate, state, ['swap', 'close', 'seal']);
    expect([state.seg, state.i, state.j]).toEqual([2, 3, 6]);
    state = walk(rotate, state, ['swap', 'close', 'swap', 'close', 'seal']);
    expect(state.done).toBe(true);
    expect(state.row).toEqual(expectedRow(rotate));
  });

  it('seals a one-tile word span with a single key and refuses every move after done', () => {
    const run = simulateCanonical(words);
    expect(run.actions).toBe(ladderPar(words));
    expect(run.state.row.join('')).toBe('cat big a');
    for (const kind of ['swap', 'close', 'seal'] as const) {
      expect(applyMove(words, run.state, { kind })).toEqual({ ok: false, reason: 'done' });
    }
  });

  it('never mutates the state it was handed', () => {
    const state = createState(reverse);
    const before = JSON.stringify(state);
    applyMove(reverse, state, { kind: 'swap' });
    applyMove(reverse, state, { kind: 'close' });
    applyMove(reverse, state, { kind: 'seal' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['fp-01', 'fp-02', 'fp-03', 'fp-04', 'fp-05']);
    expect(getLevel('fp-03')?.mode).toBe('rotate');
  });

  it('builds a per-problem ladder that lands on the mode that is that problem', () => {
    const spec = (pluginId: string, difficulty: ProblemArcadeSpec['difficulty']) =>
      ({
        pluginId,
        title: pluginId,
        difficulty,
        pattern: 'p',
        statement: 'The statement of this problem is long enough to carry a lesson line.',
        invariant: 'The invariant of this problem is long enough to carry a lesson line.',
        nextMove: 'The next move of this problem is long enough to carry a lesson line.',
        guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
        proof: 'The proof of this problem is long enough to carry a lesson line.',
      }) satisfies ProblemArcadeSpec;
    const array = buildFlipArcadeLevels(spec('prep-arrays-reverse-array', 'Easy'));
    const file = buildFlipArcadeLevels(
      spec('prep-streams-io-reverse-content-of-file-in-place', 'Easy'),
    );
    const rotated = buildFlipArcadeLevels(spec('prep-arrays-rotate-array', 'Easy'));
    const worded = buildFlipArcadeLevels(spec('prep-strings-reverse-words', 'Medium'));
    expect(array.map((level) => level.mode)).toEqual(Array(5).fill('reverse'));
    expect(file.map((level) => level.mode)).toEqual(Array(5).fill('reverse'));
    expect(rotated.map((level) => level.mode)).toEqual(Array(5).fill('rotate'));
    expect(worded.map((level) => level.mode)).toEqual(Array(5).fill('words'));
    // Bytes are not numbers: the two reversal problems play different boards.
    expect(JSON.stringify(array)).not.toBe(JSON.stringify(file));
    for (const levels of [array, file, rotated, worded]) {
      for (const level of levels) {
        const run = simulateCanonical(level);
        expect(run.actions, level.id).toBe(level.par);
        expect(run.state.row, level.id).toEqual(expectedRow(level));
      }
    }
    // The wrap rung really wraps.
    expect(rotated[4]!.rotateBy!).toBeGreaterThan(rotated[4]!.tiles.length);
    expect(effectiveRotation(rotated[4]!)).toBeGreaterThan(0);
  });
});
