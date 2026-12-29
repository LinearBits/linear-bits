/**
 * Open-source drawing and spatial-indexing engines backing the custom IdeaBoard
 * model (`perfect-freehand`, `rbush`, `roughjs` — all MIT). Pure and DOM-free:
 * safe in unit tests, SVG exports, and worker threads.
 */
import { getStroke, type StrokeOptions } from 'perfect-freehand';
import RBush from 'rbush';
import rough from 'roughjs';
import type { Options as RoughOptions } from 'roughjs/bin/core';
import type { SketchBox } from '@/lib/canvas/ideaSketchBasics';
import type { SketchPoint, SketchStroke } from './ideaSketchCodec';

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/**
 * Convert raw freehand input points into a smooth, closed SVG outline path
 * suitable for `<path d="..." fill="..." />` using `perfect-freehand`.
 */
export function freehandStrokeOutlinePath(
  points: readonly SketchPoint[],
  options: StrokeOptions = {},
): string {
  if (points.length === 0) return '';
  const outline = getStroke(
    points.map(([x, y]) => [x, y]),
    {
      size: 6,
      thinning: 0.45,
      smoothing: 0.5,
      streamline: 0.45,
      simulatePressure: true,
      ...options,
    },
  );
  const first = outline[0];
  if (!first || outline.length < 3) {
    const [px, py] = points[0]!;
    return `M${fmt(px)} ${fmt(py)}h0.01`;
  }
  const parts: string[] = [`M${fmt(first[0])} ${fmt(first[1])}Q`];
  for (let i = 0; i < outline.length; i++) {
    const curr = outline[i]!;
    const next = outline[(i + 1) % outline.length]!;
    parts.push(
      `${fmt(curr[0])} ${fmt(curr[1])} ${fmt((curr[0] + next[0]) / 2)} ${fmt((curr[1] + next[1]) / 2)}`,
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

interface StrokeIndexEntry {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  index: number;
}

export interface StrokeSpatialIndex {
  readonly size: number;
  /** Sorted indexes of strokes whose bounding box intersects `box`. */
  queryBox(box: SketchBox): number[];
  /** Sorted indexes of strokes within `radius` of `point` (bounding-box broad phase). */
  queryPoint(point: SketchPoint, radius: number): number[];
  /** Sorted indexes of strokes whose bounding box touches a swept eraser segment. */
  querySegment(from: SketchPoint, to: SketchPoint, radius: number): number[];
}

function strokeEntry(stroke: SketchStroke, index: number, pad = 0): StrokeIndexEntry | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of stroke.points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad, index };
}

/**
 * Build an `rbush` R-tree over a stroke list for O(log N + k) marquee selection,
 * eraser broad-phase lookup, and viewport culling.
 */
export function createStrokeSpatialIndex(
  strokes: readonly (SketchStroke | null)[],
  includeStrokeRadius = false,
): StrokeSpatialIndex {
  const tree = new RBush<StrokeIndexEntry>();
  const entries: StrokeIndexEntry[] = [];
  for (let index = 0; index < strokes.length; index++) {
    const stroke = strokes[index];
    if (!stroke) continue;
    const entry = strokeEntry(stroke, index, includeStrokeRadius ? stroke.size / 2 : 0);
    if (entry) entries.push(entry);
  }
  tree.load(entries);

  const searchBounds = (minX: number, minY: number, maxX: number, maxY: number): number[] =>
    tree
      .search({ minX, minY, maxX, maxY })
      .map((item) => item.index)
      .sort((a, b) => a - b);

  return {
    size: entries.length,
    queryBox(box) {
      return searchBounds(
        Math.min(box.x, box.x + box.width),
        Math.min(box.y, box.y + box.height),
        Math.max(box.x, box.x + box.width),
        Math.max(box.y, box.y + box.height),
      );
    },
    queryPoint(point, radius) {
      const r = Math.max(0, radius);
      return searchBounds(point[0] - r, point[1] - r, point[0] + r, point[1] + r);
    },
    querySegment(from, to, radius) {
      const r = Math.max(0, radius);
      return searchBounds(
        Math.min(from[0], to[0]) - r,
        Math.min(from[1], to[1]) - r,
        Math.max(from[0], to[0]) + r,
        Math.max(from[1], to[1]) + r,
      );
    },
  };
}

export interface RoughPathSpec {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill: string;
}

const roughGen = rough.generator();

function drawableToPaths(drawable: ReturnType<typeof roughGen.rectangle>): RoughPathSpec[] {
  return roughGen.toPaths(drawable).map((info) => ({
    d: info.d,
    stroke: info.stroke,
    strokeWidth: info.strokeWidth,
    fill: info.fill ?? 'none',
  }));
}

/**
 * Generate deterministic hand-drawn SVG path specs via `roughjs` without needing
 * a DOM element. Pass a stable integer `seed` so collaborators render identical
 * sketch geometry.
 */
export function roughRectPaths(box: SketchBox, options: RoughOptions = {}): RoughPathSpec[] {
  return drawableToPaths(
    roughGen.rectangle(box.x, box.y, box.width, box.height, {
      roughness: 1.2,
      bowing: 1,
      seed: 1,
      ...options,
    }),
  );
}

export function roughEllipsePaths(box: SketchBox, options: RoughOptions = {}): RoughPathSpec[] {
  return drawableToPaths(
    roughGen.ellipse(box.x + box.width / 2, box.y + box.height / 2, box.width, box.height, {
      roughness: 1.2,
      bowing: 1,
      seed: 1,
      ...options,
    }),
  );
}

export function roughLinePaths(
  from: SketchPoint,
  to: SketchPoint,
  options: RoughOptions = {},
): RoughPathSpec[] {
  return drawableToPaths(
    roughGen.line(from[0], from[1], to[0], to[1], {
      roughness: 1.2,
      bowing: 1,
      seed: 1,
      ...options,
    }),
  );
}

export function roughPolygonPaths(
  points: readonly SketchPoint[],
  options: RoughOptions = {},
): RoughPathSpec[] {
  if (points.length < 2) return [];
  return drawableToPaths(
    roughGen.polygon(
      points.map(([x, y]) => [x, y] as [number, number]),
      { roughness: 1.2, bowing: 1, seed: 1, ...options },
    ),
  );
}
