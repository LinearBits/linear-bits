import { describe, expect, it } from 'vitest';
import {
  anchorsToPoint,
  distanceToPolyline,
  floatingAnchors,
  helperLines,
  linkGeometry,
  nearestRect,
  rectInPolygon,
  resolveCollisions,
  rectsOverlap,
} from './ideaBoardGeometry';

const card = (x: number, y: number, width = 200, height = 100) => ({ x, y, width, height });

describe('ideas board geometry', () => {
  it('anchors floating edges on the facing sides of real card sizes', () => {
    const wide = card(0, 0, 460, 320);
    const right = card(700, 100);
    const below = card(100, 600);
    expect(floatingAnchors(wide, right)).toMatchObject({
      sourceSide: 'right',
      targetSide: 'left',
      source: { x: 460, y: 160 },
      target: { x: 700, y: 150 },
    });
    expect(floatingAnchors(wide, below)).toMatchObject({
      sourceSide: 'bottom',
      targetSide: 'top',
      source: { x: 230, y: 320 },
    });
    expect(anchorsToPoint(wide, { x: -300, y: 160 }).sourceSide).toBe('left');
  });

  it('draws all four route styles between the same anchors', () => {
    const anchors = floatingAnchors(card(0, 0), card(400, 200));
    const bezier = linkGeometry('bezier', anchors);
    const straight = linkGeometry('straight', anchors);
    const step = linkGeometry('step', anchors);
    const smooth = linkGeometry('smoothstep', anchors);
    expect(bezier.d).toMatch(/^M .* C /);
    expect(straight.d).toBe('M 200 50 L 400 250');
    expect(step.d).not.toContain('Q');
    expect(smooth.d).toContain('Q');
    // Orthogonal routes only ever move along one axis per segment.
    for (let i = 1; i < step.points.length; i++) {
      const a = step.points[i - 1]!;
      const b = step.points[i]!;
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
    expect(straight.mid).toEqual({ x: 300, y: 150 });
    expect(distanceToPolyline(bezier.mid, bezier.points)).toBeLessThan(2);
  });

  it('snaps a dragged card to a neighbour edge and reports one guide per axis', () => {
    const result = helperLines(card(303, 400), [card(300, 0), card(900, 404)], 6);
    expect(result.x).toBe(300);
    expect(result.y).toBe(404);
    expect(result.guides.vertical).toHaveLength(1);
    expect(result.guides.horizontal).toHaveLength(1);
    expect(helperLines(card(330, 400), [card(300, 0)], 6).guides.vertical).toHaveLength(0);
  });

  it('finds the connection target under or near the pointer', () => {
    const items = [
      { id: 'a', rect: card(0, 0) },
      { id: 'b', rect: card(400, 0) },
    ];
    expect(nearestRect({ x: 50, y: 50 }, items, 30)?.id).toBe('a');
    expect(nearestRect({ x: 380, y: 50 }, items, 30)?.id).toBe('b');
    expect(nearestRect({ x: 300, y: 50 }, items, 30)).toBeNull();
    expect(nearestRect({ x: 50, y: 50 }, items, 30, 'a')).toBeNull();
  });

  it('selects cards inside a lasso loop', () => {
    const loop = [
      { x: -20, y: -20 },
      { x: 260, y: -20 },
      { x: 260, y: 140 },
      { x: -20, y: 140 },
    ];
    expect(rectInPolygon(card(0, 0), loop)).toBe(true);
    expect(rectInPolygon(card(500, 0), loop)).toBe(false);
  });

  it('pushes overlapping cards apart and leaves pinned ones still', () => {
    const items = [
      { id: 'a', rect: card(0, 0) },
      { id: 'b', rect: card(40, 20) },
      { id: 'c', rect: card(60, 30) },
    ];
    const moved = resolveCollisions(items, { pinned: new Set(['a']) });
    expect(moved.has('a')).toBe(false);
    const placed = items.map((item) => ({ ...item.rect, ...(moved.get(item.id) ?? {}) }));
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++)
        expect(rectsOverlap(placed[i]!, placed[j]!)).toBe(false);
  });
});
