import { describe, expect, it } from 'vitest';
import {
  alignRects,
  clampInto,
  distributeRects,
  nearbyRects,
  snapMove,
  snapResize,
  tidyRects,
} from './ideaBoardSnap';

const r = (x: number, y: number, width = 100, height = 60) => ({ x, y, width, height });

describe('snapMove · alignment', () => {
  it('snaps a left edge to a neighbour and draws one guide through both', () => {
    const others = [r(200, 0)];
    const hit = snapMove(r(204, 160), others, { threshold: 6 });
    expect(hit.x).toBe(200);
    expect(hit.guides.vertical).toEqual([{ x: 200, y1: -16, y2: 236 }]);
    expect(hit.spacing).toEqual([]);
  });

  it('snaps centre to centre for different sizes', () => {
    const hit = snapMove(r(53, 200, 200, 60), [r(100, 0, 100, 60)], { threshold: 6 });
    // Centre line 150 → x = 150 − 100.
    expect(hit.x).toBe(50);
  });

  it('snaps both axes independently and leaves far rects alone', () => {
    const hit = snapMove(r(503, 97), [r(500, 400), r(0, 100)], { threshold: 6 });
    expect(hit).toMatchObject({ x: 500, y: 100 });
    expect(hit.guides.vertical).toHaveLength(1);
    expect(hit.guides.horizontal).toHaveLength(1);
    expect(snapMove(r(530, 130), [r(500, 400)], { threshold: 6 })).toMatchObject({
      x: 530,
      y: 130,
    });
  });
});

describe('snapMove · equal spacing', () => {
  it('centres between two neighbours in a row', () => {
    // A [0,100] … B [400,500]: a 100-wide card centred has 100 either side.
    const hit = snapMove(r(196, 300 - 300), [r(0, 0), r(400, 0)], { threshold: 6 });
    expect(hit.x).toBe(200);
    expect(hit.spacing).toEqual([
      {
        axis: 'x',
        gaps: [
          { from: 100, to: 200, at: 30 },
          { from: 300, to: 400, at: 30 },
        ],
      },
    ]);
  });

  it('continues a gap the row already uses', () => {
    // A [0,100], B [140,240] (gap 40) → next at 280.
    const hit = snapMove(r(284, 10), [r(0, 0), r(140, 0)], { threshold: 6 });
    expect(hit.x).toBe(280);
    expect(hit.spacing[0]?.gaps.map((gap) => gap.to - gap.from)).toEqual([40, 40]);
  });

  it('works in columns too', () => {
    const hit = snapMove(r(0, 197), [r(0, 0), r(0, 100)], { threshold: 6 });
    // A [0,60], B [100,160] (gap 40) → 200.
    expect(hit.y).toBe(200);
    expect(hit.spacing[0]?.axis).toBe('y');
  });

  it('prefers an alignment over an equally close spacing', () => {
    const hit = snapMove(r(203, 0), [r(0, 0), r(400, 0), r(200, 200)], { threshold: 6 });
    expect(hit.x).toBe(200);
  });
});

describe('snapMove · grid', () => {
  it('falls back to the grid only on axes with no other snap', () => {
    const hit = snapMove(r(37, 203), [r(500, 200)], { threshold: 6, grid: 24 });
    expect(hit.x).toBe(48);
    expect(hit.y).toBe(200);
    expect(snapMove(r(37, 50), [], { threshold: 6, grid: 24 })).toMatchObject({ x: 48, y: 48 });
  });
});

describe('snapResize', () => {
  it('snaps the moving edges to neighbour lines and sizes', () => {
    const others = [r(0, 200, 300, 100)];
    // Right edge 296 → 300 (neighbour's right edge).
    const hit = snapResize(r(0, 0, 296, 80), others, { threshold: 6 });
    expect(hit.width).toBe(300);
    expect(hit.guides.vertical[0]?.x).toBe(300);
    // Height 97 → 100 (same height as the neighbour).
    expect(snapResize(r(500, 0, 120, 97), others, { threshold: 6 }).height).toBe(100);
  });

  it('respects the minimum size and the grid', () => {
    expect(
      snapResize(r(0, 0, 50, 50), [], { threshold: 6, min: { width: 160, height: 96 } }),
    ).toMatchObject({
      width: 160,
      height: 96,
    });
    expect(snapResize(r(0, 0, 250, 130), [], { threshold: 6, grid: 24 })).toMatchObject({
      width: 240,
      height: 120,
    });
  });
});

describe('clampInto', () => {
  const box = { x: 100, y: 100, width: 400, height: 300 };
  it('pulls an overhanging card back inside', () => {
    expect(clampInto(r(450, 380), box)).toEqual({ x: 400, y: 340 });
    expect(clampInto(r(80, 90), box)).toEqual({ x: 100, y: 100 });
    expect(clampInto(r(200, 200), box)).toEqual({ x: 200, y: 200 });
  });

  it('keeps an oversized card at the top-left of the box', () => {
    expect(clampInto(r(50, 50, 600, 500), box)).toEqual({ x: 100, y: 100 });
  });
});

describe('nearbyRects', () => {
  it('keeps rects within the margin', () => {
    const near = nearbyRects(r(0, 0), [r(150, 0), r(2000, 0)], 100);
    expect(near).toEqual([r(150, 0)]);
  });
});

describe('arrange', () => {
  const items = [
    { id: 'a', rect: r(0, 0, 100, 60) },
    { id: 'b', rect: r(150, 40, 200, 80) },
    { id: 'c', rect: r(420, 10, 60, 40) },
  ];

  it('aligns edges and centres to the selection bounds', () => {
    expect(alignRects(items, 'left')).toEqual(
      new Map([
        ['b', { x: 0, y: 40 }],
        ['c', { x: 0, y: 10 }],
      ]),
    );
    expect(alignRects(items, 'bottom').get('a')).toEqual({ x: 0, y: 60 });
    expect(alignRects(items, 'center').get('b')).toEqual({ x: 140, y: 40 });
    expect(alignRects(items, 'middle').get('c')).toEqual({ x: 420, y: 40 });
    expect(alignRects(items.slice(0, 1), 'left').size).toBe(0);
  });

  it('distributes even gaps with the ends fixed', () => {
    // Span 0..480, widths 360 → two gaps of 60.
    const moves = distributeRects(items, 'x');
    expect(moves.get('b')).toEqual({ x: 160, y: 40 });
    expect(moves.has('a')).toBe(false);
    expect(moves.has('c')).toBe(false);
    expect(distributeRects(items.slice(0, 2), 'x').size).toBe(0);
  });

  it('spaces crowded cards by the minimum gap', () => {
    const crowded = [
      { id: 'a', rect: r(0, 0) },
      { id: 'b', rect: r(10, 0) },
      { id: 'c', rect: r(20, 0) },
    ];
    const moves = distributeRects(crowded, 'x', 24);
    expect(moves.get('b')).toEqual({ x: 124, y: 0 });
    expect(moves.get('c')).toEqual({ x: 248, y: 0 });
  });

  it('tidies a scatter into a grid in reading order', () => {
    const scatter = [
      { id: 'a', rect: r(0, 0) },
      { id: 'b', rect: r(330, 20) },
      { id: 'c', rect: r(30, 260) },
      { id: 'd', rect: r(290, 300) },
    ];
    const moves = tidyRects(scatter, 32);
    const at = (id: string) => moves.get(id) ?? scatter.find((item) => item.id === id)!.rect;
    expect(at('a')).toMatchObject({ x: 0, y: 0 });
    expect(at('b')).toMatchObject({ x: 132, y: 0 });
    expect(at('c')).toMatchObject({ x: 0, y: 92 });
    expect(at('d')).toMatchObject({ x: 132, y: 92 });
  });

  it('tidies a rough row into a single row', () => {
    const row = [
      { id: 'a', rect: r(0, 0) },
      { id: 'b', rect: r(300, 12) },
      { id: 'c', rect: r(130, 5) },
    ];
    const moves = tidyRects(row, 20);
    expect(moves.get('c')).toEqual({ x: 120, y: 0 });
    expect(moves.get('b')).toEqual({ x: 240, y: 0 });
  });
});
