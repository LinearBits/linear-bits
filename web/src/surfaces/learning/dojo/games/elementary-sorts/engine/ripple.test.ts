import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalMove,
  createState,
  inversionCount,
  isComplete,
  isSealed,
  isSortedValues,
  simulateCanonical,
  type RippleLevel,
  type RippleMove,
  type RippleState,
} from './ripple';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

function level(mode: RippleLevel['mode'], values: number[]): RippleLevel {
  return { id: `t-${mode}`, title: 't', objective: 'o', lesson: 'l', mode, values, par: 1 };
}

function play(lvl: RippleLevel, state: RippleState, ...moves: RippleMove['kind'][]): RippleState {
  let current = state;
  for (const kind of moves) {
    const result = applyMove(lvl, current, { kind });
    if (!result.ok) throw new Error(`refused ${kind}: ${result.reason}`);
    current = result.state;
  }
  return current;
}

function refused(lvl: RippleLevel, state: RippleState, kind: RippleMove['kind']): string {
  const result = applyMove(lvl, state, { kind });
  return result.ok ? 'ok' : result.reason;
}

describe('ripple authored ladder', () => {
  it('completes every authored level under the canonical run at exactly par', () => {
    for (const lvl of LEVELS) {
      const run = simulateCanonical(lvl);
      expect(run.actions, lvl.id).toBe(lvl.par);
      expect(isComplete(run.state), lvl.id).toBe(true);
      expect(run.state.values, lvl.id).toEqual([...lvl.values].sort((a, b) => a - b));
    }
  });

  it('teaches all three sorts across the five rungs', () => {
    expect(new Set(LEVELS.map((lvl) => lvl.mode))).toEqual(
      new Set(['bubble', 'insertion', 'selection']),
    );
    expect(LEVEL_IDS).toEqual(['rp-01', 'rp-02', 'rp-03', 'rp-04', 'rp-05']);
    expect(getLevel('rp-03')?.mode).toBe('selection');
  });

  it('spends exactly one swap per inversion under the adjacent-swap sorts', () => {
    for (const lvl of LEVELS.filter((entry) => entry.mode !== 'selection')) {
      expect(simulateCanonical(lvl).state.swaps, lvl.id).toBe(inversionCount(lvl.values));
    }
  });

  it('makes at most one swap per round under selection sort', () => {
    for (const lvl of LEVELS.filter((entry) => entry.mode === 'selection')) {
      const run = simulateCanonical(lvl);
      expect(run.state.swaps, lvl.id).toBeLessThanOrEqual(lvl.values.length - 1);
      expect(run.state.comparisons, lvl.id).toBe((lvl.values.length * (lvl.values.length - 1)) / 2);
    }
  });
});

describe('bubble mode', () => {
  const lvl = level('bubble', [3, 1, 2]);

  it('refuses to walk past an inverted pair, and to swap an ordered one', () => {
    const start = createState(lvl);
    expect(refused(lvl, start, 'advance')).toBe('inverted');
    const after = play(lvl, start, 'swap');
    expect(after.values).toEqual([1, 3, 2]);
    expect(after.cursor).toBe(1);
    expect(refused(lvl, after, 'advance')).toBe('inverted');
    const inOrder = level('bubble', [1, 2, 3]);
    expect(refused(inOrder, createState(inOrder), 'swap')).toBe('inOrder');
  });

  it('seals only at the end of a pass, and refuses verdicts once the pass is over', () => {
    const start = createState(lvl);
    expect(refused(lvl, start, 'place')).toBe('passNotOver');
    const passEnd = play(lvl, start, 'swap', 'swap');
    expect(passEnd.values).toEqual([1, 2, 3]);
    expect(refused(lvl, passEnd, 'advance')).toBe('passOver');
    expect(refused(lvl, passEnd, 'swap')).toBe('passOver');
    const sealed = play(lvl, passEnd, 'place');
    expect(sealed.boundary).toBe(2);
    expect(sealed.cursor).toBe(0);
    expect(sealed.passSwaps).toBe(0);
    expect(isSealed(lvl, sealed, 2)).toBe(true);
    expect(isSealed(lvl, sealed, 1)).toBe(false);
  });

  it('seals the whole strip after a zero-swap pass', () => {
    const clean = level('bubble', [1, 2, 3, 4]);
    const walked = play(clean, createState(clean), 'advance', 'advance', 'advance');
    const result = applyMove(clean, walked, { kind: 'place' });
    expect(result.ok && result.earlyExit).toBe(true);
    expect(result.ok && isComplete(result.state)).toBe(true);
    expect(result.ok && result.state.boundary).toBe(0);
  });

  it('never reaches for the keys of the other sorts', () => {
    const start = createState(lvl);
    expect(refused(lvl, start, 'take')).toBe('wrongMode');
    expect(refused(lvl, start, 'mark')).toBe('wrongMode');
  });

  it('is stable: an equal pair is in order, never swapped', () => {
    const ties = level('bubble', [2, 2, 1]);
    const start = createState(ties);
    expect(refused(ties, start, 'swap')).toBe('inOrder');
    const run = simulateCanonical(ties);
    expect(run.state.values).toEqual([1, 2, 2]);
    expect(run.state.swaps).toBe(inversionCount(ties.values));
  });
});

describe('insertion mode', () => {
  const lvl = level('insertion', [4, 2, 3]);

  it('needs a key in hand before it shifts or places', () => {
    const start = createState(lvl);
    expect(start.boundary).toBe(1);
    expect(refused(lvl, start, 'swap')).toBe('noKey');
    expect(refused(lvl, start, 'place')).toBe('noKey');
    const lifted = play(lvl, start, 'take');
    expect(lifted.key).toBe(1);
    expect(refused(lvl, lifted, 'take')).toBe('keyLifted');
  });

  it('shifts only past a strictly larger neighbour and places at the first that is not', () => {
    const lifted = play(lvl, createState(lvl), 'take');
    expect(refused(lvl, lifted, 'place')).toBe('neighbourLarger');
    const shifted = play(lvl, lifted, 'swap');
    expect(shifted.values).toEqual([2, 4, 3]);
    expect(shifted.key).toBe(0);
    expect(refused(lvl, shifted, 'swap')).toBe('atEdge');
    const placed = play(lvl, shifted, 'place');
    expect(placed.key).toBeNull();
    expect(placed.boundary).toBe(2);
    const second = play(lvl, placed, 'take', 'swap');
    expect(second.values).toEqual([2, 3, 4]);
    expect(refused(lvl, second, 'swap')).toBe('neighbourNotLarger');
    const done = play(lvl, second, 'place');
    expect(isComplete(done)).toBe(true);
  });

  it('keeps equal keys in their original order', () => {
    const ties = level('insertion', [2, 2, 1]);
    const lifted = play(ties, createState(ties), 'take');
    expect(refused(ties, lifted, 'swap')).toBe('neighbourNotLarger');
    expect(simulateCanonical(ties).state.values).toEqual([1, 2, 2]);
  });

  it('never reaches for the keys of the other sorts', () => {
    const start = createState(lvl);
    expect(refused(lvl, start, 'advance')).toBe('wrongMode');
    expect(refused(lvl, start, 'mark')).toBe('wrongMode');
  });

  it('never counts the lifted key as part of the sorted prefix', () => {
    const shifted = play(lvl, createState(lvl), 'take', 'swap');
    expect(shifted.key).toBe(0);
    expect(shifted.boundary).toBe(1);
    expect(isSealed(lvl, shifted, 0)).toBe(false);
  });
});

describe('selection mode', () => {
  const lvl = level('selection', [3, 1, 2]);

  it('marks a smaller tile and refuses to walk past it', () => {
    const start = createState(lvl);
    expect(start.min).toBe(0);
    expect(start.cursor).toBe(1);
    expect(refused(lvl, start, 'advance')).toBe('newMinimum');
    const marked = play(lvl, start, 'mark');
    expect(marked.min).toBe(1);
    expect(marked.cursor).toBe(2);
    expect(refused(lvl, marked, 'mark')).toBe('notSmaller');
    expect(refused(lvl, marked, 'place')).toBe('scanNotOver');
  });

  it('places the minimum with one swap once the scan is over, then rescans the suffix', () => {
    const scanned = play(lvl, createState(lvl), 'mark', 'advance');
    expect(refused(lvl, scanned, 'advance')).toBe('scanOver');
    expect(refused(lvl, scanned, 'mark')).toBe('scanOver');
    const placed = play(lvl, scanned, 'place');
    expect(placed.values).toEqual([1, 3, 2]);
    expect(placed.swaps).toBe(1);
    expect(placed.boundary).toBe(1);
    expect(placed.min).toBe(1);
    expect(placed.cursor).toBe(2);
    const done = play(lvl, placed, 'mark', 'place');
    expect(done.values).toEqual([1, 2, 3]);
    expect(isComplete(done)).toBe(true);
    expect(done.swaps).toBe(2);
  });

  it('places without a swap when the running minimum never moved', () => {
    const sorted = level('selection', [1, 2, 3]);
    const placed = play(sorted, createState(sorted), 'advance', 'advance', 'place');
    expect(placed.swaps).toBe(0);
    expect(placed.values).toEqual([1, 2, 3]);
  });

  it('keeps the first of equal minima', () => {
    const ties = level('selection', [2, 2, 1]);
    const start = createState(ties);
    expect(refused(ties, start, 'mark')).toBe('notSmaller');
    expect(simulateCanonical(ties).state.values).toEqual([1, 2, 2]);
  });

  it('never reaches for the keys of the other sorts', () => {
    const start = createState(lvl);
    expect(refused(lvl, start, 'take')).toBe('wrongMode');
    expect(refused(lvl, start, 'swap')).toBe('wrongMode');
  });
});

describe('ripple engine edge cases', () => {
  it('refuses every key once the strip is sealed', () => {
    for (const lvl of LEVELS) {
      const run = simulateCanonical(lvl);
      for (const kind of ['advance', 'swap', 'mark', 'take', 'place'] as const) {
        expect(refused(lvl, run.state, kind), `${lvl.id}/${kind}`).toBe('done');
      }
    }
  });

  it('treats a strip of one tile as already sorted in every mode', () => {
    for (const mode of ['bubble', 'insertion', 'selection'] as const) {
      const one = level(mode, [7]);
      expect(isComplete(createState(one))).toBe(true);
      expect(simulateCanonical(one).actions).toBe(0);
    }
  });

  it('sorts every random strip under every mode, and the canonical move is always legal', () => {
    let seed = 7;
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    for (let trial = 0; trial < 60; trial += 1) {
      const size = 2 + (next() % 7);
      const values = Array.from({ length: size }, () => 1 + (next() % 9));
      for (const mode of ['bubble', 'insertion', 'selection'] as const) {
        const lvl = level(mode, values);
        let state = createState(lvl);
        let steps = 0;
        while (!isComplete(state)) {
          const result = applyMove(lvl, state, canonicalMove(lvl, state));
          expect(result.ok, `${mode} ${values.join(',')}`).toBe(true);
          if (!result.ok) break;
          state = result.state;
          steps += 1;
        }
        expect(isSortedValues(state.values), `${mode} ${values.join(',')}`).toBe(true);
        expect(simulateCanonical(lvl).actions).toBe(steps);
        if (mode !== 'selection') expect(state.swaps).toBe(inversionCount(values));
        else expect(state.swaps).toBeLessThanOrEqual(size - 1);
      }
    }
  });
});
