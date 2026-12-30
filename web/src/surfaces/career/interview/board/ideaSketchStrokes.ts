/**
 * Sketch-card strokes. `note.strokes` holds one compact string per stroke,
 * `color|size|x,y x,y …` or `color|size|mode|x,y …`, with integer points in a
 * virtual canvas 1000 units wide (its height follows the card's aspect), so a
 * sketch scales with its card. These helpers encode/decode those strings,
 * simplify freehand input so strokes stay small, hit-test for the eraser and
 * render standalone SVG for exports. Pure: no DOM, no document access.
 */
import { escapeAttr } from './ideaHtmlEscape';
import {
  createStrokeSpatialIndex,
  freehandStrokeOutlinePath,
  roughEllipsePaths,
  roughLinePaths,
  roughPolygonPaths,
  roughRectPaths,
} from './ideaSketchEngines';
import { SKETCH_WIDTH, type SketchBox } from '@/lib/canvas/ideaSketchBasics';
import { type SystemDesignElement, renderSystemElementSvg } from './ideaSystemPrimitives';
import {
  COLOR,
  HIGHLIGHT_OPACITY,
  distance,
  segmentDistance,
  straightLine,
  type SketchPoint,
  type SketchStroke,
} from './ideaSketchCodec';

export {
  SKETCH_WIDTH,
  computeStrokeSignature,
  sketchViewHeight,
  type SketchBox,
} from '@/lib/canvas/ideaSketchBasics';
export {
  HIGHLIGHT_OPACITY,
  SKETCH_INK,
  SKETCH_STROKE_CHARS,
  decodeStroke,
  decodeStrokesReusing,
  encodeStroke,
  sameStrokeList,
  simplifyPoints,
  straightLine,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from './ideaSketchCodec';
export { migrateLegacyWhiteboardPayload } from './ideaSketchLegacyMigration';

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function dedupePoints(points: readonly SketchPoint[]): SketchPoint[] {
  const first = points[0];
  if (!first) return [];
  const deduped: SketchPoint[] = [first];
  for (let i = 1; i < points.length; i++) {
    const pt = points[i]!;
    const prev = deduped[deduped.length - 1]!;
    if (pt[0] !== prev[0] || pt[1] !== prev[1]) deduped.push(pt);
  }
  return deduped;
}

/**
 * Detect whether a point list represents a sharp geometric polygon (rectangle,
 * square, diamond) or directional arrow (`[start, tip, wing1, tip, wing2]`).
 * Sharp shapes render crisp `L` line segments instead of midpoint `Q` curves
 * that would round off corners into blobs.
 */
function isSharpGeometricPoints(points: readonly SketchPoint[]): boolean {
  if (points.length === 5) {
    const [p0, p1, , p3, p4] = points as [
      SketchPoint,
      SketchPoint,
      SketchPoint,
      SketchPoint,
      SketchPoint,
    ];
    // Closed 4-corner polygon (rectangle, square, diamond)
    if (p0[0] === p4[0] && p0[1] === p4[1]) return true;
    // 5-point arrow where tip is visited at index 1 and 3
    if (p1[0] === p3[0] && p1[1] === p3[1]) return true;
  }
  return false;
}

function isClosedEllipsePoints(points: readonly SketchPoint[]): boolean {
  if (points.length < 16) return false;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return first[0] === last[0] && first[1] === last[1];
}

function isAxisAlignedRectangle(points: readonly SketchPoint[]): boolean {
  if (points.length !== 5) return false;
  const [p0, p1, p2, p3, p4] = points as [
    SketchPoint,
    SketchPoint,
    SketchPoint,
    SketchPoint,
    SketchPoint,
  ];
  if (p0[0] !== p4[0] || p0[1] !== p4[1]) return false;
  return p0[1] === p1[1] && p1[0] === p2[0] && p2[1] === p3[1] && p3[0] === p4[0];
}

function strokeRoughSeed(points: readonly SketchPoint[]): number {
  let hash = 2166136261;
  for (const [x, y] of points) {
    hash ^= Math.round(x) & 0xffff;
    hash = Math.imul(hash, 16777619);
    hash ^= Math.round(y) & 0xffff;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647 || 1;
}

/** Build a crisp 5-point closed rectangle (or square when `constrainSquare` is true). */
export function buildRectanglePoints(
  start: SketchPoint,
  end: SketchPoint,
  constrainSquare = false,
): SketchPoint[] {
  const [sx, sy] = start;
  let [ex, ey] = end;
  if (constrainSquare) {
    const dx = ex - sx;
    const dy = ey - sy;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    ex = sx + (dx < 0 ? -side : side);
    ey = sy + (dy < 0 ? -side : side);
  }
  const x0 = Math.round(Math.min(sx, ex));
  const y0 = Math.round(Math.min(sy, ey));
  const x1 = Math.round(Math.max(sx, ex));
  const y1 = Math.round(Math.max(sy, ey));
  if (x0 === x1 && y0 === y1) return [[x0, y0]];
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ];
}

/** Build a crisp 5-point closed diamond (or equilateral diamond when `constrainSquare` is true). */
export function buildDiamondPoints(
  start: SketchPoint,
  end: SketchPoint,
  constrainSquare = false,
): SketchPoint[] {
  const [sx, sy] = start;
  let [ex, ey] = end;
  if (constrainSquare) {
    const dx = ex - sx;
    const dy = ey - sy;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    ex = sx + (dx < 0 ? -side : side);
    ey = sy + (dy < 0 ? -side : side);
  }
  const x0 = Math.round(Math.min(sx, ex));
  const y0 = Math.round(Math.min(sy, ey));
  const x1 = Math.round(Math.max(sx, ex));
  const y1 = Math.round(Math.max(sy, ey));
  if (x0 === x1 && y0 === y1) return [[x0, y0]];
  const cx = Math.round((x0 + x1) / 2);
  const cy = Math.round((y0 + y1) / 2);
  return [
    [cx, y0],
    [x1, cy],
    [cx, y1],
    [x0, cy],
    [cx, y0],
  ];
}

/** Build a closed 33-point ellipse (or circle when `constrainCircle` is true). */
export function buildEllipsePoints(
  start: SketchPoint,
  end: SketchPoint,
  constrainCircle = false,
): SketchPoint[] {
  const [sx, sy] = start;
  let [ex, ey] = end;
  if (constrainCircle) {
    const dx = ex - sx;
    const dy = ey - sy;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    ex = sx + (dx < 0 ? -side : side);
    ey = sy + (dy < 0 ? -side : side);
  }
  const cx = (sx + ex) / 2;
  const cy = (sy + ey) / 2;
  const rx = Math.abs(ex - sx) / 2;
  const ry = Math.abs(ey - sy) / 2;
  if (rx < 2 && ry < 2) return [[Math.round(sx), Math.round(sy)]];
  const steps = 32;
  const pts: SketchPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    pts.push([Math.round(cx + rx * Math.cos(theta)), Math.round(cy + ry * Math.sin(theta))]);
  }
  return pts;
}

/** Build a 5-point directional arrow (`[start, tip, wing1, tip, wing2]`). */
export function buildArrowPoints(
  start: SketchPoint,
  end: SketchPoint,
  snapAngle = false,
): SketchPoint[] {
  const [p0, p1] = snapAngle ? straightLine(start, end, 15) : [start, end];
  const x0 = Math.round(p0[0]);
  const y0 = Math.round(p0[1]);
  const x1 = Math.round(p1[0]);
  const y1 = Math.round(p1[1]);
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 6) {
    return x0 === x1 && y0 === y1
      ? [[x0, y0]]
      : [
          [x0, y0],
          [x1, y1],
        ];
  }
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const head = Math.max(14, Math.min(32, len * 0.25));
  const a1 = angle - Math.PI / 6;
  const a2 = angle + Math.PI / 6;
  const w1: SketchPoint = [
    Math.round(x1 - head * Math.cos(a1)),
    Math.round(y1 - head * Math.sin(a1)),
  ];
  const w2: SketchPoint = [
    Math.round(x1 - head * Math.cos(a2)),
    Math.round(y1 - head * Math.sin(a2)),
  ];
  return [[x0, y0], [x1, y1], w1, [x1, y1], w2];
}

/**
 * SVG path through the points:
 * - Sharp `L` segments for geometric shapes (rectangles, squares, diamonds, arrows)
 * - Smooth quadratic Bezier curves via midpoints for freehand pen/highlighter strokes
 */
export function strokePath(points: readonly SketchPoint[]): string {
  const first = points[0];
  if (!first) return '';

  // Deduplicate consecutive identical points (e.g., from legacy 9-point live rects)
  const deduped = dedupePoints(points);

  if (deduped.length === 1) {
    return `M${first[0]} ${first[1]}h0.01`;
  }
  if (deduped.length === 2) {
    const last = deduped[1]!;
    return `M${first[0]} ${first[1]}L${last[0]} ${last[1]}`;
  }
  if (isSharpGeometricPoints(deduped)) {
    let d = `M${deduped[0]![0]} ${deduped[0]![1]}`;
    for (let index = 1; index < deduped.length; index++) {
      const [x, y] = deduped[index]!;
      d += `L${x} ${y}`;
    }
    return d;
  }
  let d = `M${first[0]} ${first[1]}`;
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = points[index]!;
    const [nx, ny] = points[index + 1]!;
    d += `Q${x} ${y} ${fmt((x + nx) / 2)} ${fmt((y + ny) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d}L${last[0]} ${last[1]}`;
}

/** True when the eraser at `point` (radius in canvas units) touches the stroke. */
export function strokeHit(stroke: SketchStroke, point: SketchPoint, radius: number): boolean {
  const reach = radius + stroke.size / 2;
  const points = stroke.points;
  if (points.length === 1) return distance(point, points[0]!) <= reach;
  for (let index = 1; index < points.length; index++) {
    if (segmentDistance(point, points[index - 1]!, points[index]!) <= reach) return true;
  }
  return false;
}

/**
 * Indexes of strokes touched by an eraser dragged from `from` to `to`; the
 * path is sampled so a fast swipe does not skip thin strokes.
 */
export function strokesHitAlong(
  strokes: readonly (SketchStroke | null)[],
  from: SketchPoint,
  to: SketchPoint,
  radius: number,
): number[] {
  const steps = Math.max(1, Math.ceil(distance(from, to) / Math.max(1, radius / 2)));
  const samples: SketchPoint[] = [];
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    samples.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
  }
  const hits: number[] = [];
  strokes.forEach((stroke, index) => {
    if (stroke && samples.some((sample) => strokeHit(stroke, sample, radius))) hits.push(index);
  });
  return hits;
}

/**
 * Map strokes chosen at gesture start back to their current indexes, in case
 * a collaborator changed the list mid-gesture. Strokes that vanished are skipped.
 */
export function resolveStrokeIndexes(
  current: readonly string[],
  targets: readonly { index: number; value: string }[],
): number[] {
  const used = new Set<number>();
  for (const { index, value } of targets) {
    if (current[index] === value && !used.has(index)) {
      used.add(index);
      continue;
    }
    const moved = current.findIndex((stroke, at) => stroke === value && !used.has(at));
    if (moved >= 0) used.add(moved);
  }
  return [...used].sort((a, b) => a - b);
}

/** Bounding box of the drawn ink (stroke width included), or `null` when empty. */
export function strokeBounds(strokes: readonly (SketchStroke | null)[]): SketchBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    if (!stroke) continue;
    const half = stroke.size / 2;
    for (const [x, y] of stroke.points) {
      minX = Math.min(minX, x - half);
      minY = Math.min(minY, y - half);
      maxX = Math.max(maxX, x + half);
      maxY = Math.max(maxY, y + half);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Point-coordinate bounding box for a single stroke (used for selection handles and resizing). */
export function singleStrokeBounds(stroke: SketchStroke): SketchBox {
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
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/** Point-in-polygon ray casting check for closed shapes (rectangle, diamond, circle). */
function pointInPolygon(point: SketchPoint, polygon: readonly SketchPoint[]): boolean {
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Hit test for the Select (`V`) tool: matches when `point` touches the stroke path
 * within `tolerance` OR falls inside a closed shape (rectangle, square, diamond, ellipse).
 */
export function strokeSelectHit(stroke: SketchStroke, point: SketchPoint, tolerance = 14): boolean {
  if (strokeHit(stroke, point, tolerance)) return true;
  const pts = stroke.points;
  if (pts.length >= 5) {
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    // Closed polygon if start and end points coincide (not an arrow where p[1] === p[3])
    const isArrow = pts.length === 5 && pts[1]![0] === pts[3]![0] && pts[1]![1] === pts[3]![1];
    if (!isArrow && distance(first, last) <= 4) {
      return pointInPolygon(point, pts);
    }
  }
  return false;
}

/** Indexes of strokes whose bounding box intersects the marquee selection `box`. */
export function strokesInBox(strokes: readonly (SketchStroke | null)[], box: SketchBox): number[] {
  if (strokes.length >= 64) {
    return createStrokeSpatialIndex(strokes).queryBox(box);
  }
  const bx0 = Math.min(box.x, box.x + box.width);
  const by0 = Math.min(box.y, box.y + box.height);
  const bx1 = Math.max(box.x, box.x + box.width);
  const by1 = Math.max(box.y, box.y + box.height);
  const hits: number[] = [];
  strokes.forEach((stroke, index) => {
    if (!stroke) return;
    const sb = singleStrokeBounds(stroke);
    const sx0 = sb.x;
    const sy0 = sb.y;
    const sx1 = sb.x + sb.width;
    const sy1 = sb.y + sb.height;
    if (sx1 >= bx0 && sx0 <= bx1 && sy1 >= by0 && sy0 <= by1) {
      hits.push(index);
    }
  });
  return hits;
}

/** Translate every point in `stroke` by `(dx, dy)`. */
export function translateStroke(stroke: SketchStroke, dx: number, dy: number): SketchStroke {
  return {
    ...stroke,
    points: stroke.points.map(([x, y]) => [Math.round(x + dx), Math.round(y + dy)]),
  };
}

/** Scale a stroke proportionally from `fromBox` into `toBox`. */
export function scaleStrokeToBox(
  stroke: SketchStroke,
  fromBox: SketchBox,
  toBox: SketchBox,
): SketchStroke {
  const pts = stroke.points;
  const mapPoint = ([x, y]: SketchPoint): SketchPoint => {
    const rx = fromBox.width > 0.5 ? (x - fromBox.x) / fromBox.width : 0.5;
    const ry = fromBox.height > 0.5 ? (y - fromBox.y) / fromBox.height : 0.5;
    return [Math.round(toBox.x + rx * toBox.width), Math.round(toBox.y + ry * toBox.height)];
  };
  // Preserve crisp arrowhead proportions when scaling a 5-point arrow
  if (pts.length === 5 && pts[1]![0] === pts[3]![0] && pts[1]![1] === pts[3]![1]) {
    const newStart = mapPoint(pts[0]!);
    const newEnd = mapPoint(pts[1]!);
    return {
      ...stroke,
      points: buildArrowPoints(newStart, newEnd, false),
    };
  }
  return {
    ...stroke,
    points: pts.map(mapPoint),
  };
}

export interface SketchStrokeRenderSpec {
  d: string;
  filled: boolean;
}

/**
 * Compute SVG path geometry for rendering a stroke on canvas or in standalone SVG exports:
 * - Freehand pen strokes (>=3 points) render via `perfect-freehand` calligraphic outlines (`filled: true`)
 * - Geometric shapes & lines optionally render via deterministic `roughjs` paths when `roughShapes` is enabled
 * - Highlighters, dots, arrows, and clean geometric shapes keep crisp stroked paths (`filled: false`)
 */
export function sketchStrokeRenderSpec(
  stroke: SketchStroke,
  options: { roughShapes?: boolean | undefined } = {},
): SketchStrokeRenderSpec {
  const deduped = dedupePoints(stroke.points);
  if (deduped.length === 0) return { d: '', filled: false };

  if (stroke.mode === 'pen') {
    const isSharp = isSharpGeometricPoints(deduped);
    const isEllipse = isClosedEllipsePoints(deduped);
    const isArrow =
      deduped.length === 5 &&
      deduped[1]![0] === deduped[3]![0] &&
      deduped[1]![1] === deduped[3]![1];

    if (options.roughShapes && !isArrow) {
      const seed = strokeRoughSeed(deduped);
      const roughOpts = { seed, strokeWidth: stroke.size, disableMultiStroke: true };
      let roughSpecs = null;
      if (deduped.length === 2) {
        roughSpecs = roughLinePaths(deduped[0]!, deduped[1]!, roughOpts);
      } else if (isSharp) {
        roughSpecs = isAxisAlignedRectangle(deduped)
          ? roughRectPaths(singleStrokeBounds({ ...stroke, points: deduped }), roughOpts)
          : roughPolygonPaths(deduped.slice(0, 4), roughOpts);
      } else if (isEllipse) {
        roughSpecs = roughEllipsePaths(
          singleStrokeBounds({ ...stroke, points: deduped }),
          roughOpts,
        );
      }
      if (roughSpecs && roughSpecs.length > 0) {
        return { d: roughSpecs.map((spec) => spec.d).join(' '), filled: false };
      }
    }

    if (deduped.length >= 3 && !isSharp && !isEllipse) {
      return {
        d: freehandStrokeOutlinePath(deduped, {
          size: Math.max(2, stroke.size * 1.45),
          thinning: 0.45,
          smoothing: 0.5,
          streamline: 0.45,
          simulatePressure: true,
        }),
        filled: true,
      };
    }
  }

  return { d: strokePath(deduped), filled: false };
}

export interface SketchSvgOptions {
  /** Area of the virtual canvas to export. */
  box: SketchBox;
  /** Output size in CSS pixels. */
  width: number;
  height: number;
  background?: string | undefined;
  /** An image drawn under the ink (annotated image card), width-anchored at 0,0. */
  underlay?: { href: string; height: number } | undefined;
  /** System architecture primitives placed on canvas. */
  elements?: readonly SystemDesignElement[] | undefined;
  /** Render geometric shapes with `roughjs` hand-drawn outlines. */
  roughShapes?: boolean | undefined;
}

/** Standalone SVG document for downloads and PNG rendering. */
export function sketchSvgMarkup(
  strokes: readonly (SketchStroke | null)[],
  options: SketchSvgOptions,
): string {
  const { box, width, height } = options;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.round(width)}" height="${Math.round(height)}" viewBox="${fmt(box.x)} ${fmt(box.y)} ${fmt(box.width)} ${fmt(box.height)}">`,
  ];
  if (options.background && COLOR.test(options.background)) {
    parts.push(
      `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" fill="${options.background}"/>`,
    );
  }
  if (options.underlay) {
    const href = escapeAttr(options.underlay.href);
    parts.push(
      `<image href="${href}" xlink:href="${href}" x="0" y="0" width="${SKETCH_WIDTH}" height="${fmt(options.underlay.height)}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }
  if (options.elements && options.elements.length > 0) {
    const renderedElements = options.elements.map((el) => renderSystemElementSvg(el)).join('');
    parts.push(`<g class="sketch-elements">${renderedElements}</g>`);
  }
  const strokeParts: string[] = [];
  for (const stroke of strokes) {
    if (!stroke) continue;
    const spec = sketchStrokeRenderSpec(stroke, { roughShapes: options.roughShapes });
    if (spec.filled) {
      strokeParts.push(`<path d="${spec.d}" fill="${stroke.color}" stroke="none"/>`);
    } else {
      const opacity = stroke.mode === 'highlight' ? ` stroke-opacity="${HIGHLIGHT_OPACITY}"` : '';
      strokeParts.push(
        `<path d="${spec.d}" fill="none" stroke="${stroke.color}" stroke-width="${fmt(stroke.size)}" stroke-linecap="round" stroke-linejoin="round"${opacity}/>`,
      );
    }
  }
  if (strokeParts.length > 0) {
    parts.push(`<g class="sketch-strokes">${strokeParts.join('')}</g>`);
  }
  parts.push('</svg>');
  return parts.join('');
}
