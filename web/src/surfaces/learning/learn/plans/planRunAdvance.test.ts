import { afterEach, describe, expect, it } from 'vitest';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import {
  formatPlanRunElapsed,
  nextIncompleteIndex,
  nextReachableIndex,
  planReachableProgress,
  planUnreachableIds,
} from './planRunAdvance';

describe('nextIncompleteIndex', () => {
  it('returns the next incomplete item after the current index', () => {
    const ids = ['a', 'b', 'c'];
    const completed = new Set(['a']);
    expect(nextIncompleteIndex(ids, completed, 0)).toBe(1);
  });

  it('skips already-completed items and wraps around', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const completed = new Set(['b', 'c']);
    expect(nextIncompleteIndex(ids, completed, 1)).toBe(3);
    expect(nextIncompleteIndex(ids, completed, 3)).toBe(0);
  });

  it('returns null when every item is complete', () => {
    const ids = ['a', 'b'];
    expect(nextIncompleteIndex(ids, new Set(['a', 'b']), 0)).toBeNull();
  });

  it('returns null for an empty plan', () => {
    expect(nextIncompleteIndex([], new Set(), 0)).toBeNull();
  });

  it('skips items the learner cannot complete, so the plan can still finish', () => {
    // A paywalled or retired step never enters `completed`. Counting it as
    // outstanding parked the run on it forever and made the finish ritual
    // unreachable for any plan containing one.
    const ids = ['a', 'locked', 'c'];
    expect(nextIncompleteIndex(ids, new Set(['a']), 0, new Set(['locked']))).toBe(2);
    expect(nextIncompleteIndex(ids, new Set(['a', 'c']), 2, new Set(['locked']))).toBeNull();
  });

  it('still reports nothing left when every remaining item is unreachable', () => {
    expect(nextIncompleteIndex(['a', 'b'], new Set(), 0, new Set(['a', 'b']))).toBeNull();
  });
});

describe('formatPlanRunElapsed', () => {
  it('formats seconds, minutes, and hours', () => {
    expect(formatPlanRunElapsed(4_000)).toBe('4s');
    expect(formatPlanRunElapsed(65_000)).toBe('1m 05s');
    expect(formatPlanRunElapsed(3_661_000)).toBe('1h 01m');
  });
});

describe('planReachableProgress', () => {
  it('excludes unreachable locked steps from the percentage', () => {
    expect(
      planReachableProgress(['a', 'locked', 'c'], new Set(['a']), new Set(['locked'])),
    ).toEqual({
      completed: 1,
      total: 2,
      pct: 50,
    });
  });
});

describe('nextReachableIndex', () => {
  it('reopens a finished plan at the first openable item, skipping locked ones', () => {
    const ids = ['a', 'b', 'c'];
    const locked = new Set(['a']);
    expect(nextIncompleteIndex(ids, new Set(['b', 'c']), -1, locked)).toBeNull();
    expect(nextReachableIndex(ids, -1, locked)).toBe(1);
    expect(nextReachableIndex(ids, 2, locked)).toBe(1);
    expect(nextReachableIndex(ids, -1, new Set(ids))).toBeNull();
    expect(nextReachableIndex([], -1)).toBeNull();
  });
});

describe('planUnreachableIds', () => {
  const open = () => ({ locked: false });
  const retired = 'a-problem-that-was-retired';

  afterEach(() => {
    resetLiveCatalogForTests();
  });

  it('counts a step the server locked or the catalog gate blocks as unreachable', () => {
    const ids = ['prep-arrays-two-sum', 'server-locked', 'gate-locked'];
    const entries = [
      { itemId: 'prep-arrays-two-sum', locked: false },
      { itemId: 'server-locked', locked: true },
    ];
    const verdictFor = (id: string) =>
      id === 'gate-locked' ? { locked: true, reason: 'plan' as const } : { locked: false };
    expect([...planUnreachableIds(ids, entries, verdictFor)]).toEqual([
      'server-locked',
      'gate-locked',
    ]);
  });

  it('retires a step only once an authoritative catalog lacks it', () => {
    expect(staticCatalog.getItem(retired)).toBeUndefined();
    expect(planUnreachableIds([retired], undefined, open).size).toBe(0);
    setLiveCatalog(staticCatalog, 'api');
    expect([...planUnreachableIds([retired, 'prep-arrays-two-sum'], undefined, open)]).toEqual([
      retired,
    ]);
  });
});
