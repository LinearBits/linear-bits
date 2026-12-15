import { describe, expect, it } from 'vitest';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { buildPivotArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/pivotLevels';
import {
  LEVELS,
  LEVEL_IDS,
  answerValue,
  applyMove,
  canonicalMove,
  createState,
  isComplete,
  ordinal,
  pivotValue,
  rankFromLongEnd,
  rankPhrase,
  scannedValue,
  simulateCanonical,
  type PivotLevel,
  type PivotMove,
  type PivotState,
} from './pivot';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** Yard [4, 1, 6, 3, 5]: the marker 5 parks at index 3, i.e. rank 4. */
const level: PivotLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  values: [4, 1, 6, 3, 5],
  k: 2,
  par: 99,
};

/**
 * A problem whose brief names Hoare's scheme — the one this Lomuto yard cannot
 * run — in both shapes a brief writes it: a parenthetical aside and a bare
 * adjective. Its statement asks for a k-th LARGEST, which is how every problem
 * routed to this game phrases the rank the board counts from the other end.
 */
const KTH_LARGEST_SPEC: ProblemArcadeSpec = {
  pluginId: 'pivot-copy-fixture',
  title: 'Kth Largest Element in an Array',
  difficulty: 'Medium',
  pattern: 'Quickselect (Hoare partition)',
  statement: 'Find the kth largest value in the array.',
  invariant: 'The finished region is fully ordered and holds only its assigned values.',
  nextMove:
    'For Kth Largest Element in an Array, Quickselect (Hoare partition); partition around the pivot; recurse only on the side that holds k.',
  guardrail: 'Preserve every value when moving it, and use Hoare partitioning on live slots only.',
  proof: 'Each pass grows the finished region, so it terminates. Complexity: O(n) average time.',
};

function play(start: PivotState, moves: PivotMove[], lv: PivotLevel = level): PivotState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`move ${move.kind} rejected: ${result.reason}`);
    state = result.state;
  }
  return state;
}

/** Play the hinted move until the marker is parked and only the side is left. */
function runUntilChoose(lv: PivotLevel): PivotState {
  let state = createState(lv);
  while (state.phase === 'scan') {
    const move = canonicalMove(lv, state);
    if (!move) throw new Error(`${lv.id} finished before the marker parked`);
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`canonical ${move.kind} rejected: ${result.reason}`);
    state = result.state;
  }
  return state;
}

/** Every move the hint makes, plus the size of each window it opened. */
function traceCanonical(lv: PivotLevel): { kinds: PivotMove['kind'][]; windows: number[] } {
  let state = createState(lv);
  const kinds: PivotMove['kind'][] = [];
  const windows = [state.hi - state.lo + 1];
  for (let move = canonicalMove(lv, state); move; move = canonicalMove(lv, state)) {
    const result = applyMove(lv, state, move);
    // The key the touch pad accents is the key this hint names, so a hint the
    // engine would reject is a hint that costs the player an action.
    expect(result.ok, `${lv.id}: hinted ${move.kind} was rejected`).toBe(true);
    if (!result.ok) throw new Error('unreachable');
    kinds.push(move.kind);
    state = result.state;
    if (move.kind === 'left' || move.kind === 'right') windows.push(state.hi - state.lo + 1);
  }
  return { kinds, windows };
}

describe('pivot engine', () => {
  it('opens with the whole yard as the window and the last wagon as the marker', () => {
    const state = createState(level);
    expect([state.lo, state.hi]).toEqual([0, 4]);
    expect([state.boundary, state.scan]).toEqual([0, 0]);
    expect(pivotValue(state)).toBe(5);
    expect(scannedValue(state)).toBe(4);
    expect(isComplete(state)).toBe(false);
    expect(answerValue(level)).toBe(3);
  });

  it('shunts a shorter wagon to the boundary and advances both cursors', () => {
    const state = play(createState(level), [{ kind: 'small' }]);
    expect(state.values).toEqual([4, 1, 6, 3, 5]);
    expect([state.boundary, state.scan]).toEqual([1, 1]);
  });

  it('leaves a longer wagon alone and advances only the scan', () => {
    const state = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
    ]);
    expect(state.values).toEqual([4, 1, 6, 3, 5]);
    expect([state.boundary, state.scan]).toEqual([2, 3]);
  });

  it('parks the marker in the slot the short end stops at', () => {
    const state = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
    ]);
    // 4, 1 and 3 are shorter than 5, so 5 belongs in slot index 3 — rank 4.
    expect(state.values).toEqual([4, 1, 3, 5, 6]);
    expect(state.pivotIndex).toBe(3);
    expect(state.settled).toEqual([3]);
    expect(state.partitions).toBe(1);
    expect(state.phase).toBe('choose');
    expect(pivotValue(state)).toBeNull();
    expect(scannedValue(state)).toBeNull();
  });

  it('refuses the comparison the wagon does not support, without moving anything', () => {
    const state = createState(level);
    // 4 is shorter than the marker 5, so it cannot be kept on the long end.
    expect(applyMove(level, state, { kind: 'keep' })).toEqual({
      ok: false,
      reason: 'notLonger',
      value: 4,
      pivot: 5,
    });
    const onSix = play(state, [{ kind: 'small' }, { kind: 'small' }]);
    expect(applyMove(level, onSix, { kind: 'small' })).toEqual({
      ok: false,
      reason: 'notShorter',
      value: 6,
      pivot: 5,
    });
    // Neither rejection touched the yard or the cursors.
    expect(createState(level)).toEqual(state);
    expect(onSix.values).toEqual([4, 1, 6, 3, 5]);
    expect([onSix.boundary, onSix.scan]).toEqual([2, 2]);
  });

  it('will not park the marker while wagons are still unmeasured', () => {
    expect(applyMove(level, createState(level), { kind: 'place' })).toEqual({
      ok: false,
      reason: 'notAtMarker',
      value: 4,
      pivot: 5,
    });
  });

  it('will not compare the marker against itself', () => {
    const atMarker = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
      { kind: 'small' },
    ]);
    expect(atMarker.scan).toBe(atMarker.hi);
    expect(applyMove(level, atMarker, { kind: 'small' })).toEqual({
      ok: false,
      reason: 'atMarker',
      pivot: 5,
    });
    expect(applyMove(level, atMarker, { kind: 'keep' })).toEqual({
      ok: false,
      reason: 'atMarker',
      pivot: 5,
    });
  });

  it('refuses a side while the window is still being measured', () => {
    expect(applyMove(level, createState(level), { kind: 'left' })).toEqual({
      ok: false,
      reason: 'notChoosing',
      pivot: 5,
    });
    expect(applyMove(level, createState(level), { kind: 'settle' })).toEqual({
      ok: false,
      reason: 'notChoosing',
      pivot: 5,
    });
  });

  it('refuses a comparison once the marker is parked and only the side is left', () => {
    const parked = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
    ]);
    expect(applyMove(level, parked, { kind: 'keep' })).toEqual({
      ok: false,
      reason: 'notScanning',
      rank: 4,
    });
  });

  it('refuses the end that cannot hold the rank, and the rank the marker is not on', () => {
    const parked = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
    ]);
    // Marker at rank 4, wanted rank 2: the long end is already too long.
    expect(applyMove(level, parked, { kind: 'right' })).toEqual({
      ok: false,
      reason: 'deadSide',
      rank: 4,
    });
    expect(applyMove(level, parked, { kind: 'settle' })).toEqual({
      ok: false,
      reason: 'notTheRank',
      rank: 4,
    });
    // The dead press left the yard exactly as it was.
    expect(applyMove(level, parked, { kind: 'right' }).ok).toBe(false);
    expect(parked.values).toEqual([4, 1, 3, 5, 6]);
    expect(parked.phase).toBe('choose');
  });

  it('walks a level end to end and refuses every move once it is settled', () => {
    const done = play(createState(level), [
      { kind: 'small' },
      { kind: 'small' },
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
      // Rank 2 is below rank 4, so the short end [0, 2] survives.
      { kind: 'left' },
      // Window [4, 1, 3] with marker 3: 4 is longer, 1 is shorter.
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
      { kind: 'settle' },
    ]);
    expect(isComplete(done)).toBe(true);
    expect(done.partitions).toBe(2);
    expect(done.values[level.k - 1]).toBe(answerValue(level));
    expect(applyMove(level, done, { kind: 'small' })).toEqual({ ok: false, reason: 'done' });
  });

  it('refuses the short end when the rank sits above the parked marker', () => {
    const wantsHigh: PivotLevel = { ...level, k: 5 };
    const parked = play(
      createState(wantsHigh),
      [
        { kind: 'small' },
        { kind: 'small' },
        { kind: 'keep' },
        { kind: 'small' },
        { kind: 'place' },
      ],
      wantsHigh,
    );
    expect(applyMove(wantsHigh, parked, { kind: 'left' })).toEqual({
      ok: false,
      reason: 'deadSide',
      rank: 4,
    });
    const right = applyMove(wantsHigh, parked, { kind: 'right' });
    expect(right.ok).toBe(true);
    if (right.ok) expect([right.state.lo, right.state.hi]).toEqual([4, 4]);
  });

  it('rejects a rank that is not a slot in the yard', () => {
    expect(() => simulateCanonical({ ...level, k: 9 })).toThrow(/rank 9/);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.sides[run.sides.length - 1]).toBe('settle');
      expect(run.state.partitions).toBe(run.sides.length);
      // Whatever else moved, the wanted slot holds the wanted wagon.
      expect(run.state.values[lv.k - 1]).toBe(answerValue(lv));
      expect(new Set(lv.values).size).toBe(lv.values.length);
      expect([...run.state.values].sort((a, b) => a - b)).toEqual(
        [...lv.values].sort((a, b) => a - b),
      );
    },
  );

  it('walks the authored ladder from lucky hit to repeated descent', () => {
    expect(simulateCanonical(LEVELS[0]!).sides).toEqual(['settle']);
    expect(simulateCanonical(LEVELS[1]!).sides).toEqual(['left', 'settle']);
    expect(simulateCanonical(LEVELS[2]!).sides).toEqual(['right', 'settle']);
    expect(simulateCanonical(LEVELS[3]!).state.partitions).toBe(3);
    expect(simulateCanonical(LEVELS[4]!).state.partitions).toBe(4);
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('qs-01')?.k).toBe(4);
  });

  it('names a rank from both ends of the yard', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
    expect([11, 12, 13].map(ordinal)).toEqual(['11th', '12th', '13th']);
    expect([21, 22, 23].map(ordinal)).toEqual(['21st', '22nd', '23rd']);
    // qs-01 wants rank 4 of 7: the 4th shortest wagon and the 4th longest are
    // the same wagon, which is the arithmetic every rank-naming surface uses.
    expect(rankFromLongEnd(LEVELS[0]!)).toBe(4);
    expect(rankPhrase(LEVELS[0]!)).toBe('the 4th shortest wagon, which is the 4th longest');
    // A rank against either edge is named, not numbered.
    expect(rankPhrase({ values: [1, 2, 3], k: 1 })).toBe(
      'the shortest wagon, which is the 3rd longest',
    );
    expect(rankPhrase({ values: [1, 2, 3], k: 3 })).toBe(
      'the 3rd shortest wagon, which is the longest',
    );
    for (const lv of LEVELS) {
      const ascending = [...lv.values].sort((a, b) => a - b);
      const descending = [...lv.values].sort((a, b) => b - a);
      expect(ascending[lv.k - 1], lv.id).toBe(descending[rankFromLongEnd(lv) - 1]);
    }
  });

  it('hints the one legal key in every phase, and nothing once the level is done', () => {
    const start = createState(level);
    expect(canonicalMove(level, start)).toEqual({ kind: 'small' });
    const onSix = play(start, [{ kind: 'small' }, { kind: 'small' }]);
    // 6 is longer than the marker 5, so `s` there would be rejected.
    expect(canonicalMove(level, onSix)).toEqual({ kind: 'keep' });
    expect(applyMove(level, onSix, { kind: 'small' }).ok).toBe(false);
    const atMarker = play(onSix, [{ kind: 'keep' }, { kind: 'small' }]);
    expect(canonicalMove(level, atMarker)).toEqual({ kind: 'place' });
    const parked = play(atMarker, [{ kind: 'place' }]);
    // Rank 2 sits below the parked rank 4, so ↵ there is the rejected key.
    expect(canonicalMove(level, parked)).toEqual({ kind: 'left' });
    expect(applyMove(level, parked, { kind: 'settle' }).ok).toBe(false);
    const done = play(parked, [
      { kind: 'left' },
      { kind: 'keep' },
      { kind: 'small' },
      { kind: 'place' },
      { kind: 'settle' },
    ]);
    expect(canonicalMove(level, done)).toBeNull();
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the hint is legal at every step, and each window costs one comparison per other wagon',
    (_id, lv) => {
      const { kinds, windows } = traceCanonical(lv);
      const comparisons = kinds.filter((kind) => kind === 'small' || kind === 'keep').length;
      const parks = kinds.filter((kind) => kind === 'place').length;
      const walks = kinds.filter((kind) => kind === 'left' || kind === 'right').length;
      // The marker is never measured against itself, so a window of m wagons
      // costs m - 1 comparisons — the recipe on the complete card says so.
      expect(comparisons).toBe(windows.reduce((sum, size) => sum + size - 1, 0));
      expect(parks).toBe(windows.length);
      // Every park but the last is followed by a walk; the run always ends in ↵.
      expect(walks).toBe(parks - 1);
      expect(kinds[kinds.length - 1]).toBe('settle');
      expect(kinds).toHaveLength(lv.par);
    },
  );

  it('ends the long yard on a single-wagon window, which costs no comparison at all', () => {
    const { windows } = traceCanonical(LEVELS[4]!);
    expect(windows[windows.length - 1]).toBe(1);
  });

  it('leaves no end to walk into when the first marker parks on the wanted rank', () => {
    // qs-01 is built to land there, and so is rung 1 of every generated ladder,
    // so the copy after `place` must not ask which end to take.
    const lucky = LEVELS[0]!;
    const parked = runUntilChoose(lucky);
    expect((parked.pivotIndex ?? 0) + 1).toBe(lucky.k);
    expect(canonicalMove(lucky, parked)).toEqual({ kind: 'settle' });
    expect(applyMove(lucky, parked, { kind: 'left' })).toEqual({
      ok: false,
      reason: 'deadSide',
      rank: lucky.k,
    });
    expect(applyMove(lucky, parked, { kind: 'right' })).toEqual({
      ok: false,
      reason: 'deadSide',
      rank: lucky.k,
    });
    // The comparison rejection carries the same rank, so its copy can branch too.
    expect(applyMove(lucky, parked, { kind: 'keep' })).toEqual({
      ok: false,
      reason: 'notScanning',
      rank: lucky.k,
    });
    expect(simulateCanonical(lucky).sides).toEqual(['settle']);
  });

  it('qualifies every complexity claim the authored lessons make', () => {
    // The marker is always the last wagon in the window — the textbook
    // adversarial pivot — so no lesson may sell the halving as a guarantee.
    for (const lv of LEVELS) {
      if (/\blinear\b/i.test(lv.lesson)) expect(lv.lesson, lv.id).toMatch(/on average/);
    }
    expect(LEVELS[4]!.lesson).toMatch(/linear on average/);
    expect(LEVELS[4]!.lesson).not.toMatch(/runs in linear time/);
  });

  describe('generated ladders', () => {
    const levels = buildPivotArcadeLevels(KTH_LARGEST_SPEC);

    it('never names a partition scheme this yard cannot run', () => {
      expect(levels).toHaveLength(5);
      for (const lv of levels) {
        expect(lv.lesson, lv.id).not.toMatch(/hoare/i);
        expect(lv.lesson.length, lv.id).toBeGreaterThan(40);
      }
      // Only the scheme goes: the problem's own pattern still reaches the rung.
      // The fixed nextMove names Hoare and a recalled pivot, so it stays off
      // the generated board; rung 3 teaches the long-end walk instead.
      expect(levels.some((lv) => /quickselect/i.test(lv.lesson))).toBe(true);
      expect(levels[2]!.lesson).toContain(
        'every wagon on the short end is already too short to matter',
      );
      expect(levels[2]!.lesson).not.toContain('recurse only on the side that holds k');
    });

    it('names every generated rank from both ends, so a k-th-largest brief lines up', () => {
      for (const lv of levels) {
        const fromLong = rankFromLongEnd(lv);
        expect(lv.objective, lv.id).toContain(`rank ${lv.k} among`);
        expect(lv.objective, lv.id).toContain(rankPhrase(lv));
        expect(lv.objective, lv.id).toMatch(/longest/);
        const ascending = [...lv.values].sort((a, b) => a - b);
        const descending = [...lv.values].sort((a, b) => b - a);
        expect(ascending[lv.k - 1], lv.id).toBe(descending[fromLong - 1]);
      }
    });

    it('settles rung 1 on its first marker and pars every rung at the canonical count', () => {
      expect(simulateCanonical(levels[0]!).sides).toEqual(['settle']);
      for (const lv of levels) {
        const run = simulateCanonical(lv);
        expect(run.actions, lv.id).toBe(lv.par);
        expect(lv.par, lv.id).toBeGreaterThanOrEqual(3);
        expect(lv.par, lv.id).toBeLessThanOrEqual(30);
        expect(isComplete(run.state), lv.id).toBe(true);
      }
      // Same problem, same ladder — the boards are seeded, never random.
      expect(buildPivotArcadeLevels(KTH_LARGEST_SPEC)).toEqual(levels);
    });
  });
});
