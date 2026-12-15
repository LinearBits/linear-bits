import { describe, expect, it } from 'vitest';
import { wheelPoints } from './dojoWheelLayout';

describe('wheelPoints', () => {
  it('returns empty for zero count', () => {
    expect(wheelPoints(0)).toEqual([]);
  });

  it('places a single node at the start angle', () => {
    const [p] = wheelPoints(1, { startDeg: -90, radiusPct: 50 });
    expect(p?.x).toBeCloseTo(50, 5);
    expect(p?.y).toBeCloseTo(0, 5);
  });

  it('spreads four nodes evenly', () => {
    const pts = wheelPoints(4, { startDeg: -90, radiusPct: 50 });
    expect(pts).toHaveLength(4);
    expect(pts[0]?.x).toBeCloseTo(50, 5);
    expect(pts[0]?.y).toBeCloseTo(0, 5);
    expect(pts[1]?.x).toBeCloseTo(100, 5);
    expect(pts[1]?.y).toBeCloseTo(50, 5);
    expect(pts[2]?.x).toBeCloseTo(50, 5);
    expect(pts[2]?.y).toBeCloseTo(100, 5);
    expect(pts[3]?.x).toBeCloseTo(0, 5);
    expect(pts[3]?.y).toBeCloseTo(50, 5);
  });
});
