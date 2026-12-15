import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  isComplete,
  mostWater,
  pairArea,
  shorterSide,
  simulateCanonical,
  trappedWater,
  type WallsLevel,
  type WallsMove,
  type WallsState,
} from './walls';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const area: WallsLevel = {
  id: 'test-area',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'area',
  heights: [1, 8, 6, 2, 5, 4, 8, 3, 7],
  par: 99,
};

const rain: WallsLevel = {
  id: 'test-rain',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'rain',
  heights: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1],
  par: 99,
};

function walk(level: WallsLevel, moves: WallsMove[], start = createState(level)): WallsState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

/** A small deterministic stream so the fuzz below never depends on Math.random. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('walls engine — the law every level shares', () => {
  it('reads the shorter wall, and calls equal walls a tie', () => {
    expect(shorterSide(area, { l: 0, r: 8 })).toBe('left');
    expect(shorterSide(area, { l: 1, r: 8 })).toBe('right');
    expect(shorterSide(area, { l: 1, r: 6 })).toBe('tie');
  });

  it('refuses to move the taller wall and says which wall was shorter', () => {
    const state = createState(area);
    expect(applyMove(area, state, { kind: 'right' })).toEqual({
      ok: false,
      reason: 'tallerWall',
      side: 'right',
      value: 7,
      other: 1,
    });
  });

  it('lets either wall go on a tie', () => {
    const tied: WallsLevel = { ...rain, heights: [3, 0, 3] };
    const left = applyMove(tied, createState(tied), { kind: 'left' });
    const right = applyMove(tied, createState(tied), { kind: 'right' });
    expect(left.ok && left.state.open).toBe('left');
    expect(right.ok && right.state.open).toBe('right');
  });

  it('is finished the moment the pointers meet, and refuses every key after', () => {
    const level: WallsLevel = { ...rain, heights: [2, 1] };
    const state = walk(level, [{ kind: 'right' }, { kind: 'raise' }]);
    expect(isComplete(state)).toBe(true);
    expect(state.l).toBe(state.r);
    expect(applyMove(level, state, { kind: 'left' })).toEqual({ ok: false, reason: 'done' });
  });

  it('keeps each mode to its own verdict keys', () => {
    expect(applyMove(area, createState(area), { kind: 'fill' })).toEqual({
      ok: false,
      reason: 'wrongMode',
    });
    expect(applyMove(rain, createState(rain), { kind: 'stamp' })).toEqual({
      ok: false,
      reason: 'wrongMode',
    });
  });
});

describe('walls engine — area mode', () => {
  it('measures a pair as width times the shorter wall', () => {
    expect(pairArea(area, { l: 0, r: 8 })).toBe(8);
    expect(pairArea(area, { l: 1, r: 8 })).toBe(49);
  });

  it('will not let a pair that beats the best go unstamped', () => {
    const state = createState(area);
    expect(applyMove(area, state, { kind: 'left' })).toEqual({
      ok: false,
      reason: 'missedBest',
      value: 8,
      other: 0,
    });
  });

  it('refuses a stamp that does not beat the best, and a second stamp on the same pair', () => {
    const stamped = walk(area, [{ kind: 'stamp' }]);
    expect(stamped.best).toBe(8);
    expect(applyMove(area, stamped, { kind: 'stamp' })).toEqual({
      ok: false,
      reason: 'alreadyStamped',
      value: 8,
      other: 8,
    });
    // (1, 8) holds 49; the pair after moving the shorter right wall, (1, 7), holds 18.
    const later = walk(area, [{ kind: 'left' }, { kind: 'stamp' }, { kind: 'right' }], stamped);
    expect(later.best).toBe(49);
    expect(applyMove(area, later, { kind: 'stamp' })).toEqual({
      ok: false,
      reason: 'notBetter',
      value: 18,
      other: 49,
    });
  });

  it('retires the moved wall and records the pair that set the best', () => {
    const state = walk(area, [{ kind: 'stamp' }, { kind: 'left' }, { kind: 'stamp' }]);
    expect(state.retired[0]).toBe('left');
    expect(state.bestPair).toEqual({ l: 1, r: 8 });
  });

  it('counts the stamps taken, not the keys pressed', () => {
    const state = walk(area, [{ kind: 'stamp' }, { kind: 'left' }, { kind: 'stamp' }]);
    expect(state.stamps).toBe(2);
    // A refused key changes nothing: the count is the record, not the clock.
    expect(applyMove(area, state, { kind: 'stamp' }).ok).toBe(false);
    expect(applyMove(area, state, { kind: 'fill' }).ok).toBe(false);
    expect(state.stamps).toBe(2);
    const run = simulateCanonical(area);
    expect(run.state.stamps).toBe(run.actions - (area.heights.length - 1));
  });

  it('reaches the brute-force answer on the classic board in one pass', () => {
    const run = simulateCanonical(area);
    expect(run.state.best).toBe(49);
    expect(run.state.best).toBe(mostWater(area.heights));
    expect(isComplete(run.state)).toBe(true);
    // Eight moves bring the pointers together; the stamps are the rest.
    expect(run.actions).toBe(area.heights.length - 1 + 2);
  });
});

describe('walls engine — rain mode', () => {
  it('opens the shorter wall for a verdict before the pointer moves', () => {
    const level: WallsLevel = { ...rain, heights: [1, 0, 2] };
    const opened = walk(level, [{ kind: 'left' }]);
    expect(opened.open).toBe('left');
    expect(opened.l).toBe(0);
    expect(applyMove(level, opened, { kind: 'right' })).toEqual({
      ok: false,
      reason: 'wallOpen',
      side: 'left',
    });
  });

  it('needs an open wall before a verdict', () => {
    expect(applyMove(rain, createState(rain), { kind: 'fill' })).toEqual({
      ok: false,
      reason: 'noWallOpen',
    });
  });

  it('raises the side max on a wall at or above it, and fills a wall below it', () => {
    const level: WallsLevel = { ...rain, heights: [2, 0, 2, 3] };
    const first = walk(level, [{ kind: 'left' }]);
    expect(applyMove(level, first, { kind: 'fill' })).toEqual({
      ok: false,
      reason: 'notBelowMax',
      side: 'left',
      value: 2,
      other: 0,
    });
    const raised = walk(level, [{ kind: 'raise' }], first);
    expect(raised.maxL).toBe(2);
    expect(raised.l).toBe(1);
    const second = walk(level, [{ kind: 'left' }], raised);
    expect(applyMove(level, second, { kind: 'raise' })).toEqual({
      ok: false,
      reason: 'notAboveMax',
      side: 'left',
      value: 0,
      other: 2,
    });
    const filled = applyMove(level, second, { kind: 'fill' });
    expect(filled.ok && filled.added).toBe(2);
    expect(filled.ok && filled.state.water).toBe(2);
    expect(filled.ok && filled.state.fills[1]).toBe(2);
  });

  it('treats a wall exactly at the side max as a raise, not a fill of zero', () => {
    const level: WallsLevel = { ...rain, heights: [2, 2, 5] };
    const state = walk(level, [{ kind: 'left' }, { kind: 'raise' }, { kind: 'left' }]);
    expect(applyMove(level, state, { kind: 'fill' })).toMatchObject({
      ok: false,
      reason: 'notBelowMax',
    });
  });

  it('reaches the brute-force answer on the classic board', () => {
    const run = simulateCanonical(rain);
    expect(run.state.water).toBe(6);
    expect(run.state.water).toBe(trappedWater(rain.heights));
    // One choice and one verdict per retired wall; the last wall never retires.
    expect(run.actions).toBe(2 * (rain.heights.length - 1));
    expect(run.state.retired.filter((side) => side === null)).toHaveLength(1);
  });

  it('agrees with prefix/suffix maxima on random shorelines, on either tie rule', () => {
    const next = lcg(20260904);
    for (let trial = 0; trial < 300; trial += 1) {
      const n = 2 + Math.floor(next() * 12);
      const heights = Array.from({ length: n }, () => Math.floor(next() * 6));
      const level: WallsLevel = { ...rain, heights };
      expect(simulateCanonical(level).state.water, heights.join(',')).toBe(trappedWater(heights));

      // The same walk moving the LEFT wall on ties must land on the same total.
      let state = createState(level);
      while (!isComplete(state)) {
        const side = shorterSide(level, state) === 'right' ? 'right' : 'left';
        state = walk(level, [{ kind: side }], state);
        const column = side === 'left' ? state.l : state.r;
        const max = side === 'left' ? state.maxL : state.maxR;
        state = walk(level, [{ kind: heights[column]! < max ? 'fill' : 'raise' }], state);
      }
      expect(state.water, `${heights.join(',')} left-on-tie`).toBe(trappedWater(heights));
    }
  });

  it('agrees with the brute-force container on random boards, on either tie rule', () => {
    const next = lcg(7);
    for (let trial = 0; trial < 300; trial += 1) {
      const n = 2 + Math.floor(next() * 12);
      const heights = Array.from({ length: n }, () => 1 + Math.floor(next() * 8));
      const level: WallsLevel = { ...area, heights };
      expect(simulateCanonical(level).state.best, heights.join(',')).toBe(mostWater(heights));

      let state = createState(level);
      while (!isComplete(state)) {
        if (pairArea(level, state) > state.best) state = walk(level, [{ kind: 'stamp' }], state);
        const side = shorterSide(level, state) === 'right' ? 'right' : 'left';
        state = walk(level, [{ kind: side }], state);
      }
      expect(state.best, `${heights.join(',')} left-on-tie`).toBe(mostWater(heights));
    }
  });
});

describe('walls catalog levels', () => {
  it('lists five levels with wl ids in order', () => {
    expect(LEVEL_IDS).toEqual(['wl-01', 'wl-02', 'wl-03', 'wl-04', 'wl-05']);
    expect(getLevel('wl-03')?.mode).toBe('rain');
  });

  it.each(LEVELS)('$id completes under the canonical run at par', (level) => {
    const run = simulateCanonical(level);
    expect(run.actions).toBe(level.par);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.l).toBe(run.state.r);
    if (level.mode === 'area') {
      expect(run.state.best).toBe(mostWater(level.heights));
      expect(run.state.best).toBeGreaterThan(0);
    } else {
      expect(run.state.water).toBe(trappedWater(level.heights));
      expect(run.state.water).toBeGreaterThan(0);
    }
  });

  it('a board of one wall is complete before any key', () => {
    const level: WallsLevel = { ...rain, heights: [4] };
    expect(isComplete(createState(level))).toBe(true);
    expect(simulateCanonical(level).actions).toBe(0);
  });
});
