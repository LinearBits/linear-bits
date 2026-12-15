import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMG_H, IMG_W } from '../catArt';
import { isSolved, shuffledSlots, SLIDE_MARGIN, slideNodes } from './slidingLib';

/** A sliding board is solvable when its inversion parity matches the gap row rule. */
function solvable(slots: (number | null)[], cols: number): boolean {
  const tiles = slots.filter((t): t is number => t !== null);
  let inversions = 0;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) if (tiles[i]! > tiles[j]!) inversions++;
  }
  if (cols % 2 === 1) return inversions % 2 === 0;
  const rows = slots.length / cols;
  const gapRowFromBottom = rows - Math.floor(slots.indexOf(null) / cols);
  return (inversions + gapRowFromBottom) % 2 === 1;
}

describe('shuffledSlots', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [3, 3],
    [4, 4],
  ])('deals every tile once, one gap, never solved, always solvable (%ix%i)', (rows, cols) => {
    for (let run = 0; run < 20; run++) {
      const slots = shuffledSlots(rows, cols);
      expect(slots).toHaveLength(rows * cols);
      expect(slots.filter((t) => t === null)).toHaveLength(1);
      expect(slots.filter((t): t is number => t !== null).sort((a, b) => a - b)).toEqual([
        ...Array(rows * cols - 1).keys(),
      ]);
      expect(isSolved(slots)).toBe(false);
      expect(solvable(slots, cols)).toBe(true);
    }
  });
});

describe('isSolved', () => {
  it('ignores where the gap sits once every tile is home', () => {
    expect(isSolved([0, 1, 2, null])).toBe(true);
    expect(isSolved([0, 1, null, 3])).toBe(true);
    expect(isSolved([1, 0, 2, null])).toBe(false);
  });
});

describe('slideNodes', () => {
  const base = {
    rows: 2,
    cols: 2,
    art: 'cat' as const,
    showNumbers: true,
    shake: null,
    done: false,
  };

  it('frames the board and places each tile at its slot', () => {
    const nodes = slideNodes({ ...base, slots: [2, null, 0, 1] });
    expect(nodes.map((n) => n.id)).toEqual(['frame', 'tile-2', 'tile-0', 'tile-1']);
    const tileW = IMG_W / 2;
    const tileH = IMG_H / 2;
    expect(nodes[1]).toMatchObject({
      position: { x: SLIDE_MARGIN, y: SLIDE_MARGIN },
      width: tileW,
      height: tileH,
      draggable: false,
      data: { tile: 2, showNumber: true, fx: undefined },
    });
    expect(nodes[3]?.position).toEqual({ x: SLIDE_MARGIN + tileW, y: SLIDE_MARGIN + tileH });
  });

  it('shakes only the missed tile and reveals the last tile once solved', () => {
    const shaken = slideNodes({ ...base, slots: [0, 1, 2, null], shake: { id: 'tile-1', key: 7 } });
    expect(shaken.find((n) => n.id === 'tile-1')?.data).toMatchObject({ fx: 'miss', fxKey: 7 });
    expect(shaken.find((n) => n.id === 'tile-0')?.data.fx).toBeUndefined();

    const solved = slideNodes({ ...base, slots: [0, 1, 2, null], done: true });
    expect(solved.at(-1)).toMatchObject({
      id: 'tile-3-reveal',
      position: { x: SLIDE_MARGIN + IMG_W / 2, y: SLIDE_MARGIN + IMG_H / 2 },
      data: { tile: 3, reveal: true, showNumber: false },
    });
  });
});
