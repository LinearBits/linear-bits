import { describe, expect, it } from 'vitest';
import { footprintFrameIndices, mergeFootprint, VIZ_FOOTPRINT_MAX_FRAMES } from './vizFitMeasure';

describe('mergeFootprint', () => {
  it('keeps the largest width, main height, and stage height independently', () => {
    expect(mergeFootprint({ w: 300, h: 90, boxH: 120 }, { w: 180, h: 140, boxH: 140 })).toEqual({
      w: 300,
      h: 140,
      boxH: 140,
    });
  });
});

describe('footprintFrameIndices', () => {
  it('measures every frame of a run within the cap', () => {
    expect(footprintFrameIndices(0)).toEqual([]);
    expect(footprintFrameIndices(4)).toEqual([0, 1, 2, 3]);
  });

  it('samples a long run evenly and always keeps its first and last frame', () => {
    const picked = footprintFrameIndices(1000, 10);
    expect(picked).toHaveLength(10);
    expect(picked[0]).toBe(0);
    expect(picked.at(-1)).toBe(999);
    expect([...picked].sort((a, b) => a - b)).toEqual(picked);
  });

  it('caps the default sample', () => {
    expect(footprintFrameIndices(VIZ_FOOTPRINT_MAX_FRAMES * 3)).toHaveLength(
      VIZ_FOOTPRINT_MAX_FRAMES,
    );
  });
});
