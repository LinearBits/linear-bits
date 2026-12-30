import { describe, expect, it } from 'vitest';
import {
  createStrokeSpatialIndex,
  freehandStrokeOutlinePath,
  roughEllipsePaths,
  roughLinePaths,
  roughPolygonPaths,
  roughRectPaths,
} from './ideaSketchEngines';
import { strokesInBox } from './ideaSketchStrokes';
import type { SketchStroke } from './ideaSketchCodec';

function makeStroke(points: SketchStroke['points'], size = 4): SketchStroke {
  return { color: '#111111', size, mode: 'pen', points };
}

describe('ideaSketchEngines (MIT: perfect-freehand, rbush, roughjs)', () => {
  it('builds smooth closed freehand outline paths', () => {
    expect(freehandStrokeOutlinePath([])).toBe('');
    const dot = freehandStrokeOutlinePath([[10, 20]]);
    expect(dot.startsWith('M')).toBe(true);
    expect(dot.endsWith('Z')).toBe(true);
    const d = freehandStrokeOutlinePath(
      [
        [0, 0],
        [20, 10],
        [45, 5],
        [80, 25],
      ],
      { size: 8 },
    );
    expect(d.startsWith('M')).toBe(true);
    expect(d).toContain('Q');
    expect(d.endsWith('Z')).toBe(true);
  });

  it('indexes strokes in rbush and matches linear strokesInBox exactly', () => {
    const strokes: (SketchStroke | null)[] = Array.from({ length: 120 }, (_, i) =>
      i % 15 === 0
        ? null
        : makeStroke([
            [i * 10, i * 5],
            [i * 10 + 12, i * 5 + 8],
          ]),
    );
    const index = createStrokeSpatialIndex(strokes);
    expect(index.size).toBe(112);

    const queryBox = { x: 100, y: 50, width: 150, height: 80 };
    expect(index.queryBox(queryBox)).toEqual(strokesInBox(strokes, queryBox));
    // Stroke 9 ends at [102, 53], 10 covers [100..112, 50..58], 11 starts at [110, 55] —
    // all three intersect the [100..110, 50..60] bounding box around [105, 55] (r=5).
    expect(index.queryPoint([105, 55], 5)).toEqual([9, 10, 11]);
    // Segment [100..125, 50..65] padded by r=4 spans [96..129, 46..69] → strokes 9..12.
    expect(index.querySegment([100, 50], [125, 65], 4)).toEqual([9, 10, 11, 12]);
  });

  it('generates deterministic roughjs SVG paths without a DOM', () => {
    const a = roughRectPaths({ x: 10, y: 20, width: 100, height: 60 }, { seed: 42 });
    const b = roughRectPaths({ x: 10, y: 20, width: 100, height: 60 }, { seed: 42 });
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
    expect(a[0]?.d.startsWith('M')).toBe(true);

    expect(
      roughEllipsePaths({ x: 0, y: 0, width: 80, height: 40 }, { seed: 7 }).length,
    ).toBeGreaterThan(0);
    expect(roughLinePaths([0, 0], [100, 50], { seed: 7 }).length).toBeGreaterThan(0);
    expect(
      roughPolygonPaths(
        [
          [50, 0],
          [100, 50],
          [50, 100],
          [0, 50],
        ],
        { seed: 7 },
      ).length,
    ).toBeGreaterThan(0);
    expect(roughPolygonPaths([[0, 0]])).toEqual([]);
  });
});
