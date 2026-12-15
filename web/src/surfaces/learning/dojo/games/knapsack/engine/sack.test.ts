import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bestValueBruteForce,
  createState,
  isComplete,
  offerAt,
  packedItems,
  requiredDirection,
  simulateCanonical,
  solveReference,
  sweepCells,
  waysBruteForce,
  type SackLevel,
  type SackMove,
  type SackState,
} from './sack';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const once: SackLevel = {
  id: 'test-once',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'once',
  capacity: 5,
  items: [
    { weight: 3, value: 4 },
    { weight: 2, value: 3 },
  ],
  par: 99,
};

const count: SackLevel = {
  id: 'test-count',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'count',
  capacity: 6,
  items: [
    { weight: 2, value: 0 },
    { weight: 3, value: 0 },
  ],
  par: 99,
};

function walk(level: SackLevel, start: SackState, moves: SackMove[]): SackState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('sack engine', () => {
  it('visits exactly the cells the item fits, in the chosen direction', () => {
    expect(sweepCells(once, 0, 'left')).toEqual([5, 4, 3]);
    expect(sweepCells(once, 1, 'right')).toEqual([2, 3, 4, 5]);
    expect(sweepCells({ ...once, items: [{ weight: 9, value: 1 }] }, 0, 'left')).toEqual([]);
  });

  it('starts a once-only row at zeros and a counting row at one way to make nothing', () => {
    expect(createState(once).dp).toEqual([0, 0, 0, 0, 0, 0]);
    expect(createState(count).dp).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it('demands the direction each mode needs and names it', () => {
    expect(requiredDirection('once')).toBe('left');
    expect(requiredDirection('count')).toBe('right');
    expect(applyMove(once, createState(once), { kind: 'sweepRight' })).toEqual({
      ok: false,
      reason: 'wrongDirection',
    });
    expect(applyMove(count, createState(count), { kind: 'sweepLeft' })).toEqual({
      ok: false,
      reason: 'wrongDirection',
    });
  });

  it('refuses a write or skip before the sweep is pointed, and a second direction mid-sweep', () => {
    const fresh = createState(once);
    expect(applyMove(once, fresh, { kind: 'write' })).toEqual({
      ok: false,
      reason: 'needDirection',
    });
    expect(applyMove(once, fresh, { kind: 'skip' })).toEqual({
      ok: false,
      reason: 'needDirection',
    });
    const started = walk(once, fresh, [{ kind: 'sweepLeft' }]);
    expect(started.cursor).toBe(5);
    expect(applyMove(once, started, { kind: 'sweepLeft' })).toEqual({
      ok: false,
      reason: 'sweepRunning',
    });
  });

  it('writes only where the max improves the cell and skips only where it does not', () => {
    const started = walk(once, createState(once), [{ kind: 'sweepLeft' }]);
    // dp[5] reads dp[2] + 4 = 4 over 0: a write is the only legal key.
    expect(offerAt(once, started)).toEqual({ read: 2, have: 0, offer: 4, improves: true });
    expect(applyMove(once, started, { kind: 'skip' })).toEqual({
      ok: false,
      reason: 'gain',
      have: 0,
      offer: 4,
      read: 2,
    });
    const swept = walk(once, started, [{ kind: 'write' }, { kind: 'write' }, { kind: 'write' }]);
    expect(swept.dp).toEqual([0, 0, 0, 4, 4, 4]);
    expect(swept.item).toBe(1);
    expect(swept.direction).toBeNull();
    expect(swept.rows).toEqual([[0, 0, 0, 4, 4, 4]]);

    // Item two (2, 3) from the right: dp[5] = dp[3] + 3 = 7, dp[4] = dp[2] + 3 = 3 < 4 — skip.
    const second = walk(once, swept, [{ kind: 'sweepLeft' }, { kind: 'write' }]);
    expect(second.cursor).toBe(4);
    expect(applyMove(once, second, { kind: 'write' })).toEqual({
      ok: false,
      reason: 'noGain',
      have: 4,
      offer: 3,
      read: 2,
    });
  });

  it('adds ways only where the earlier cell has some, and refuses the empty add', () => {
    const started = walk(count, createState(count), [{ kind: 'sweepRight' }]);
    expect(started.cursor).toBe(2);
    const atThree = walk(count, started, [{ kind: 'write' }]);
    expect(atThree.dp[2]).toBe(1);
    // dp[3] reads dp[1] = 0 ways: nothing to add.
    expect(applyMove(count, atThree, { kind: 'write' })).toEqual({
      ok: false,
      reason: 'noWays',
      have: 0,
      offer: 0,
      read: 1,
    });
    const atFour = walk(count, atThree, [{ kind: 'skip' }]);
    expect(applyMove(count, atFour, { kind: 'skip' })).toEqual({
      ok: false,
      reason: 'hasWays',
      have: 0,
      offer: 1,
      read: 2,
    });
  });

  it('accumulates counts rather than overwriting them', () => {
    const run = simulateCanonical(count);
    // 6 = 2+2+2 = 3+3: two ways, and dp[6] must hold the sum of both coins' adds.
    expect(run.state.dp[6]).toBe(2);
    expect(run.state.dp).toEqual(solveReference(count));
  });

  it('skips an item heavier than the whole sack with a single direction key', () => {
    const level: SackLevel = { ...once, items: [{ weight: 9, value: 50 }, ...once.items] };
    const result = applyMove(level, createState(level), { kind: 'sweepLeft' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.itemDone).toBe(true);
    expect(result.state.item).toBe(1);
    expect(result.state.dp).toEqual([0, 0, 0, 0, 0, 0]);
    expect(simulateCanonical(level).state.dp[5]).toBe(7);
  });

  it('ends after the last item and refuses further keys', () => {
    const run = simulateCanonical(once);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.dp).toEqual([0, 0, 3, 4, 4, 7]);
    expect(applyMove(once, run.state, { kind: 'sweepLeft' })).toEqual({
      ok: false,
      reason: 'done',
    });
    expect(applyMove(once, run.state, { kind: 'write' })).toEqual({ ok: false, reason: 'done' });
  });

  it('costs one direction key per item plus one key per cell the item fits', () => {
    const run = simulateCanonical(once);
    expect(run.actions).toBe(2 + 3 + 4);
    expect(run.writes + run.skips).toBe(3 + 4);
  });

  it('reads the packed set back off the per-item rows', () => {
    const run = simulateCanonical(once);
    expect(packedItems(once, run.state)).toEqual([0, 1]);
    const heavy: SackLevel = {
      ...once,
      capacity: 4,
      items: [
        { weight: 3, value: 4 },
        { weight: 2, value: 3 },
        { weight: 2, value: 3 },
      ],
    };
    const packed = packedItems(heavy, simulateCanonical(heavy).state);
    expect(packed).toEqual([1, 2]);
    expect(packedItems(count, simulateCanonical(count).state)).toEqual([]);
    expect(packedItems(once, createState(once))).toEqual([]);
  });

  it('agrees with brute force on every authored level', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      const final = run.state.dp[level.capacity];
      if (level.mode === 'once') {
        expect(final, level.id).toBe(bestValueBruteForce(level));
        const packed = packedItems(level, run.state);
        const weight = packed.reduce((sum, i) => sum + level.items[i]!.weight, 0);
        const value = packed.reduce((sum, i) => sum + level.items[i]!.value, 0);
        expect(weight, level.id).toBeLessThanOrEqual(level.capacity);
        expect(value, level.id).toBe(final);
      } else {
        expect(final, level.id).toBe(waysBruteForce(level));
      }
      expect(run.state.dp, level.id).toEqual(solveReference(level));
    }
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.actions, level.id).toBe(level.par);
      expect(run.skips, level.id).toBeGreaterThan(0);
      expect(run.writes, level.id).toBeGreaterThan(0);
    }
  });

  it('never packs a once-only item twice, whichever cell it is read at', () => {
    // One item worth 5 at weight 2 in a sack of 4: the wrong sweep would say 10.
    const level: SackLevel = { ...once, capacity: 4, items: [{ weight: 2, value: 5 }] };
    expect(simulateCanonical(level).state.dp).toEqual([0, 0, 5, 5, 5]);
  });

  it('keeps its catalog ids and level order', () => {
    expect(LEVEL_IDS).toEqual(['ks-01', 'ks-02', 'ks-03', 'ks-04', 'ks-05']);
    expect(getLevel('ks-03')?.mode).toBe('count');
  });
});
