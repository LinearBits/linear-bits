import { describe, expect, it } from 'vitest';
import { createEuclideanPadGrid, EUCLIDEAN_PRESETS, padGridToArray } from './padGrid';

describe('createEuclideanPadGrid', () => {
  it('spreads the pulses across one column per step, keeping the row count', () => {
    const grid = createEuclideanPadGrid(4, 5, 3);
    expect(grid.rows).toBe(4);
    expect(grid.cols).toBe(5);
    expect(grid.cells[0]).toEqual([true, false, true, false, true]);
    expect(grid.cells.slice(1).flat().some(Boolean)).toBe(false);
    expect(padGridToArray(grid)).toEqual([1, 1, 1]);
  });

  it('puts exactly the preset pulse count on the grid', () => {
    for (const preset of EUCLIDEAN_PRESETS) {
      const grid = createEuclideanPadGrid(4, preset.steps, preset.pulses);
      expect(grid.cols).toBe(preset.steps);
      expect(grid.cells.flat().filter(Boolean)).toHaveLength(preset.pulses);
    }
  });
});
