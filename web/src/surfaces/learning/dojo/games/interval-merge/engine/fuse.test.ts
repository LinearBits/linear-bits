import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalMove,
  coverageTotal,
  createState,
  earliestUnplaced,
  fuses,
  isComplete,
  isStartSorted,
  nextInterval,
  referenceInsert,
  referenceMerge,
  referenceTray,
  simulateCanonical,
  sweepOrder,
  type FuseInterval,
  type FuseLevel,
  type FuseMove,
  type FuseState,
} from './fuse';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const iv = (start: number, end: number): FuseInterval => ({ start, end });

const base = { title: 't', objective: 'o', lesson: 'l', par: 99 };

const mergeSorted: FuseLevel = {
  ...base,
  id: 'merge-sorted',
  mode: 'merge',
  intervals: [iv(1, 3), iv(2, 6), iv(8, 10), iv(15, 18)],
  sorted: true,
};

const mergeJumbled: FuseLevel = {
  ...base,
  id: 'merge-jumbled',
  mode: 'merge',
  intervals: [iv(8, 10), iv(1, 3), iv(15, 18), iv(2, 6)],
  sorted: false,
};

const coverage: FuseLevel = {
  ...base,
  id: 'coverage',
  mode: 'coverage',
  intervals: [iv(1, 2), iv(3, 5), iv(7, 9)],
  sorted: true,
};

const insert: FuseLevel = {
  ...base,
  id: 'insert',
  mode: 'insert',
  intervals: [iv(1, 2), iv(3, 5), iv(6, 7), iv(8, 10), iv(12, 16)],
  sorted: true,
  fresh: iv(4, 8),
};

function walk(level: FuseLevel, moves: FuseMove[], start = createState(level)): FuseState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refusal(level: FuseLevel, state: FuseState, move: FuseMove) {
  const result = applyMove(level, state, move);
  expect(result.ok).toBe(false);
  return result.ok ? null : result;
}

describe('fuse engine', () => {
  it('finishes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.tray, level.id).toEqual(referenceTray(level));
      if (level.mode === 'coverage') {
        expect(run.state.total, level.id).toBe(coverageTotal(referenceTray(level)));
      }
    }
  });

  it('matches the textbook references on the classic inputs', () => {
    expect(referenceMerge(mergeJumbled.intervals, 'merge')).toEqual([
      iv(1, 6),
      iv(8, 10),
      iv(15, 18),
    ]);
    expect(referenceMerge(coverage.intervals, 'coverage')).toEqual([iv(1, 5), iv(7, 9)]);
    expect(referenceMerge(coverage.intervals, 'merge')).toEqual([iv(1, 2), iv(3, 5), iv(7, 9)]);
    expect(referenceInsert(insert.intervals, iv(4, 8))).toEqual([iv(1, 2), iv(3, 10), iv(12, 16)]);
    expect(referenceInsert([iv(1, 5)], iv(6, 8))).toEqual([iv(1, 5), iv(6, 8)]);
    expect(referenceInsert([iv(3, 5)], iv(1, 2))).toEqual([iv(1, 2), iv(3, 5)]);
    expect(sweepOrder(mergeJumbled.intervals)).toEqual([1, 3, 0, 2]);
    expect(isStartSorted(mergeSorted.intervals)).toBe(true);
    expect(isStartSorted(mergeJumbled.intervals)).toBe(false);
  });

  it('extends only onto a bar that begins at or inside the open end, and keeps the max end', () => {
    const state = createState(mergeSorted);
    expect(state.phase).toBe('sweep');
    expect(state.current).toEqual(iv(1, 3));
    expect(nextInterval(mergeSorted, state)).toEqual(iv(2, 6));
    const grown = walk(mergeSorted, [{ kind: 'extend' }]);
    expect(grown.current).toEqual(iv(1, 6));
    const gap = refusal(mergeSorted, grown, { kind: 'extend' });
    expect(gap?.reason).toBe('gap');
    expect(gap?.value).toBe(8);
    expect(gap?.other).toBe(6);
    // A contained bar leaves the open end where it was.
    const contained: FuseLevel = {
      ...mergeSorted,
      intervals: [iv(1, 9), iv(2, 4), iv(3, 5)],
    };
    const held = walk(contained, [{ kind: 'extend' }, { kind: 'extend' }]);
    expect(held.current).toEqual(iv(1, 9));
    expect(walk(contained, [{ kind: 'emit' }], held).done).toBe(true);
  });

  it('refuses to stamp an open interval while the next bar still fuses onto it', () => {
    const state = createState(mergeSorted);
    const overlap = refusal(mergeSorted, state, { kind: 'emit' });
    expect(overlap?.reason).toBe('overlap');
    expect(overlap?.value).toBe(2);
    expect(overlap?.other).toBe(3);
    // Touching at the open end fuses under the merge law.
    const touching: FuseLevel = { ...mergeSorted, intervals: [iv(1, 4), iv(4, 7)] };
    expect(fuses('merge', iv(1, 4), iv(4, 7))).toBe(true);
    expect(refusal(touching, createState(touching), { kind: 'emit' })?.reason).toBe('overlap');
  });

  it('stamps, hands the open slot to the next bar, and settles on the last stamp', () => {
    const state = walk(mergeSorted, [{ kind: 'extend' }, { kind: 'emit' }]);
    expect(state.tray).toEqual([iv(1, 6)]);
    expect(state.current).toEqual(iv(8, 10));
    const last = walk(mergeSorted, [{ kind: 'emit' }], state);
    expect(last.current).toEqual(iv(15, 18));
    expect(last.done).toBe(false);
    const finalRefused = refusal(mergeSorted, last, { kind: 'extend' });
    expect(finalRefused?.reason).toBe('rowEmpty');
    const settled = walk(mergeSorted, [{ kind: 'emit' }], last);
    expect(settled.done).toBe(true);
    expect(settled.current).toBeNull();
    expect(settled.tray).toEqual([iv(1, 6), iv(8, 10), iv(15, 18)]);
    expect(applyMove(mergeSorted, settled, { kind: 'emit' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it('sorts by placing the earliest unplaced start, ties in any order', () => {
    const state = createState(mergeJumbled);
    expect(state.phase).toBe('sort');
    expect(earliestUnplaced(mergeJumbled, state)).toBe(1);
    const wrong = refusal(mergeJumbled, state, { kind: 'place', index: 0 });
    expect(wrong?.reason).toBe('notEarliest');
    expect(wrong?.value).toBe(8);
    expect(wrong?.other).toBe(1);
    expect(refusal(mergeJumbled, state, { kind: 'extend' })?.reason).toBe('sorting');
    expect(refusal(mergeJumbled, state, { kind: 'emit' })?.reason).toBe('sorting');
    const placedOne = walk(mergeJumbled, [{ kind: 'place', index: 1 }]);
    expect(refusal(mergeJumbled, placedOne, { kind: 'place', index: 1 })?.reason).toBe(
      'alreadyPlaced',
    );
    // A digit past the end of the row is no bar at all, never an already-placed one.
    const missing = refusal(mergeJumbled, placedOne, { kind: 'place', index: 8 });
    expect(missing?.reason).toBe('noSuchBar');
    expect(missing?.value).toBe(9);
    expect(missing?.other).toBe(mergeJumbled.intervals.length);
    const sorted = walk(
      mergeJumbled,
      [
        { kind: 'place', index: 3 },
        { kind: 'place', index: 0 },
        { kind: 'place', index: 2 },
      ],
      placedOne,
    );
    expect(sorted.phase).toBe('sweep');
    expect(sorted.row).toEqual([1, 3, 0, 2]);
    expect(sorted.current).toEqual(iv(1, 3));
    expect(refusal(mergeJumbled, sorted, { kind: 'place', index: 0 })?.reason).toBe('notSorting');
    // Tied starts: either may go first.
    const tied: FuseLevel = { ...mergeJumbled, intervals: [iv(2, 5), iv(2, 3), iv(1, 1)] };
    const first = walk(tied, [{ kind: 'place', index: 2 }]);
    expect(applyMove(tied, first, { kind: 'place', index: 0 }).ok).toBe(true);
    expect(applyMove(tied, first, { kind: 'place', index: 1 }).ok).toBe(true);
  });

  it('fuses touching integer ranges under coverage and tallies each closed group', () => {
    expect(createState(coverage).phase).toBe('sweep');
    expect(fuses('coverage', iv(1, 2), iv(3, 5))).toBe(true);
    expect(fuses('merge', iv(1, 2), iv(3, 5))).toBe(false);
    const grown = walk(coverage, [{ kind: 'extend' }]);
    expect(grown.current).toEqual(iv(1, 5));
    expect(refusal(coverage, grown, { kind: 'sum' })?.reason).toBe('nothingOwed');
    const stamped = walk(coverage, [{ kind: 'emit' }], grown);
    expect(stamped.owed).toBe(true);
    expect(refusal(coverage, stamped, { kind: 'extend' })?.reason).toBe('owed');
    expect(refusal(coverage, stamped, { kind: 'emit' })?.reason).toBe('owed');
    const tallied = walk(coverage, [{ kind: 'sum' }], stamped);
    expect(tallied.total).toBe(5);
    expect(tallied.owed).toBe(false);
    const closed = walk(coverage, [{ kind: 'emit' }], tallied);
    expect(closed.done).toBe(false);
    expect(closed.current).toBeNull();
    const settled = walk(coverage, [{ kind: 'sum' }], closed);
    expect(settled.done).toBe(true);
    expect(settled.total).toBe(8);
    expect(refusal(mergeSorted, createState(mergeSorted), { kind: 'sum' })?.reason).toBe(
      'notCoverage',
    );
    expect(refusal(mergeSorted, createState(mergeSorted), { kind: 'copy' })?.reason).toBe(
      'notInsert',
    );
  });

  it('carries the new interval through three segments on insert', () => {
    const state = createState(insert);
    expect(state.current).toEqual(iv(4, 8));
    expect(state.cursor).toBe(0);
    expect(refusal(insert, state, { kind: 'extend' })?.reason).toBe('beforeFresh');
    expect(refusal(insert, state, { kind: 'emit' })?.reason).toBe('beforeFresh');
    expect(refusal(insert, state, { kind: 'sum' })?.reason).toBe('notCoverage');
    const before = walk(insert, [{ kind: 'copy' }]);
    expect(before.tray).toEqual([iv(1, 2)]);
    expect(refusal(insert, before, { kind: 'copy' })?.reason).toBe('overlapsFresh');
    expect(refusal(insert, before, { kind: 'emit' })?.reason).toBe('overlap');
    // Absorbing lowers the start as well as raising the end.
    const widened = walk(insert, [{ kind: 'extend' }], before);
    expect(widened.current).toEqual(iv(3, 8));
    const wide = walk(insert, [{ kind: 'extend' }, { kind: 'extend' }], widened);
    expect(wide.current).toEqual(iv(3, 10));
    expect(refusal(insert, wide, { kind: 'copy' })?.reason).toBe('afterFresh');
    expect(refusal(insert, wide, { kind: 'extend' })?.reason).toBe('gap');
    const stamped = walk(insert, [{ kind: 'emit' }], wide);
    expect(stamped.stamped).toBe(true);
    expect(stamped.current).toBeNull();
    expect(stamped.done).toBe(false);
    expect(refusal(insert, stamped, { kind: 'extend' })?.reason).toBe('freshStamped');
    expect(refusal(insert, stamped, { kind: 'emit' })?.reason).toBe('freshStamped');
    const settled = walk(insert, [{ kind: 'copy' }], stamped);
    expect(settled.done).toBe(true);
    expect(settled.tray).toEqual(referenceInsert(insert.intervals, iv(4, 8)));
    expect(refusal(insert, settled, { kind: 'copy' })?.reason).toBe('done');
  });

  it('settles an insert that overlaps nothing by stamping the new bar where the gap is', () => {
    const lone: FuseLevel = { ...insert, intervals: [iv(1, 2), iv(9, 10)], fresh: iv(4, 6) };
    const run = simulateCanonical(lone);
    expect(run.actions).toBe(3);
    expect(run.state.tray).toEqual([iv(1, 2), iv(4, 6), iv(9, 10)]);
    const tail: FuseLevel = { ...insert, intervals: [iv(1, 2)], fresh: iv(4, 6) };
    expect(simulateCanonical(tail).state.tray).toEqual([iv(1, 2), iv(4, 6)]);
    const head: FuseLevel = { ...insert, intervals: [iv(7, 9)], fresh: iv(4, 6) };
    const headRun = simulateCanonical(head);
    expect(headRun.state.tray).toEqual([iv(4, 6), iv(7, 9)]);
    expect(refusal(head, createState(head), { kind: 'copy' })?.reason).toBe('afterFresh');
  });

  it('never mutates the state it refuses on', () => {
    const state = createState(mergeSorted);
    const frozen = JSON.stringify(state);
    applyMove(mergeSorted, state, { kind: 'emit' });
    applyMove(mergeSorted, state, { kind: 'sum' });
    applyMove(mergeSorted, state, { kind: 'place', index: 0 });
    expect(JSON.stringify(state)).toBe(frozen);
  });

  it('spends one key per bar plus one stamp per group, and one sort key per bar when jumbled', () => {
    expect(simulateCanonical(mergeSorted).actions).toBe(4);
    expect(simulateCanonical(mergeJumbled).actions).toBe(8);
    expect(simulateCanonical(coverage).actions).toBe(5);
    expect(simulateCanonical(insert).actions).toBe(6);
    expect(canonicalMove(mergeSorted, simulateCanonical(mergeSorted).state)).toBeNull();
  });

  it('throws on a level the sweep cannot run', () => {
    expect(() => simulateCanonical({ ...insert, fresh: undefined })).toThrow();
    expect(() => simulateCanonical({ ...mergeSorted, intervals: [] })).toThrow();
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(['fu-01', 'fu-02', 'fu-03', 'fu-04', 'fu-05']);
    expect(getLevel('fu-03')?.mode).toBe('merge');
  });
});
