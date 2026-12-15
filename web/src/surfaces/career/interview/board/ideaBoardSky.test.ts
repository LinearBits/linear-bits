import { describe, expect, it } from 'vitest';
import {
  MAX_STARS,
  POINTER_REACH,
  STAR_DENSITY,
  STAR_LAYERS,
  STAR_PAN,
  makeStars,
  pointerPull,
  starPoint,
} from './ideaBoardSky';

describe('board starfield', () => {
  it('makes the same sky for the same size, scaled to the stage and capped', () => {
    const sky = makeStars(1200, 800);
    expect(makeStars(1200, 800)).toEqual(sky);
    expect(sky.length).toBe(Math.round((1200 * 800) / STAR_DENSITY));
    expect(makeStars(8000, 6000)).toHaveLength(MAX_STARS);
    expect(makeStars(0, 800)).toEqual([]);
    expect(new Set(sky.map((star) => star.depth))).toEqual(new Set(STAR_LAYERS));
    expect(sky.every((star) => star.x >= 0 && star.x < 1 && star.alpha <= 1)).toBe(true);
    // Halos are for the brighter layers only.
    expect(sky.some((star) => star.glow)).toBe(true);
    expect(sky.filter((star) => star.glow).every((star) => star.depth > STAR_LAYERS[0])).toBe(true);
  });

  it('moves far stars less than near ones as the camera pans, and wraps', () => {
    const far = { ...makeStars(100, 100)[0]!, x: 0.5, y: 0.5, depth: STAR_LAYERS[0] };
    const near = { ...far, depth: STAR_LAYERS[2] };
    const still = starPoint(far, 100, 100, 0, 0);
    expect(still).toEqual({ x: 50, y: 50 });
    expect(starPoint(far, 100, 100, 40, 0).x - 50).toBeCloseTo(40 * STAR_PAN * STAR_LAYERS[0]);
    expect(starPoint(near, 100, 100, 40, 0).x - 50).toBeCloseTo(40 * STAR_PAN * STAR_LAYERS[2]);
    const wrapped = starPoint(near, 100, 100, -1000, 1000);
    expect(wrapped.x).toBeGreaterThanOrEqual(0);
    expect(wrapped.x).toBeLessThan(100);
    expect(wrapped.y).toBeGreaterThanOrEqual(0);
    expect(wrapped.y).toBeLessThan(100);
  });

  it('pulls hardest under the pointer and not at all past its reach', () => {
    expect(pointerPull(0, 0)).toBe(1);
    expect(pointerPull(POINTER_REACH, 0)).toBe(0);
    expect(pointerPull(POINTER_REACH / 2, 0)).toBeCloseTo(0.25);
  });
});
