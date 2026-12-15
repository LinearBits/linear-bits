/**
 * Sketch-card strokes. `note.strokes` holds one compact string per stroke,
 * `color|size|x,y x,y …` or `color|size|mode|x,y …`, with integer points in a
 * virtual canvas 1000 units wide (its height follows the card's aspect), so a
 * sketch scales with its card. These helpers encode/decode those strings,
 * simplify freehand input so strokes stay small, hit-test for the eraser and
 * render standalone SVG for exports. Pure: no DOM, no document access.
 */
import { escapeAttr } from './ideaHtmlEscape';
import { SKETCH_WIDTH, type SketchBox } from '@/lib/canvas/ideaSketchBasics';
import {
  type SystemDesignElement,
  renderSystemElementSvg,
  sanitizeSystemElement,
} from './ideaSystemPrimitives';

export {
  SKETCH_WIDTH,
  computeStrokeSignature,
  sketchViewHeight,
  type SketchBox,
} from '@/lib/canvas/ideaSketchBasics';
/** Mirrors the per-stroke cap `isIdeaStroke` enforces in ideaBoardDocument. */
export const SKETCH_STROKE_CHARS = 12_000;
/** The theme-adaptive ink: drawn in the board's text colour, exported as this hex. */
export const SKETCH_INK = '#1e293b';
export const HIGHLIGHT_OPACITY = 0.38;

export type SketchPoint = [number, number];
export type SketchMode = 'pen' | 'highlight';

export interface SketchStroke {
  color: string;
  size: number;
  mode: SketchMode;
  points: SketchPoint[];
}

const COLOR = /^#[0-9a-fA-F]{3,8}$/;
const POINT = /^(-?\d+),(-?\d+)$/;

/** Parse one stored stroke; `null` for anything malformed. */
export function decodeStroke(value: string): SketchStroke | null {
  const parts = value.split('|');
  if (parts.length < 3 || parts.length > 4) return null;
  const color = parts[0] ?? '';
  const size = Number(parts[1]);
  const mode = parts.length === 4 ? parts[2] : '';
  const pointText = parts[parts.length - 1] ?? '';
  if (!COLOR.test(color) || !Number.isFinite(size) || size <= 0) return null;
  const points: SketchPoint[] = [];
  for (const pair of pointText.split(' ')) {
    const match = POINT.exec(pair);
    if (!match) return null;
    points.push([Number(match[1]), Number(match[2])]);
  }
  if (!points.length) return null;
  return { color, size, mode: mode === 'highlight' ? 'highlight' : 'pen', points };
}

function roundPoints(points: readonly SketchPoint[]): SketchPoint[] {
  const out: SketchPoint[] = [];
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const next: SketchPoint = [Math.round(x), Math.round(y)];
    const last = out[out.length - 1];
    if (last && last[0] === next[0] && last[1] === next[1]) continue;
    out.push(next);
  }
  return out;
}

function serialise(stroke: SketchStroke, points: readonly SketchPoint[]): string {
  const size = Math.min(99, Math.max(1, Math.round(stroke.size * 10) / 10));
  const color = COLOR.test(stroke.color) ? stroke.color.toLowerCase() : SKETCH_INK;
  const mode = stroke.mode === 'highlight' ? '|highlight' : '';
  return `${color}|${size}${mode}|${points.map(([x, y]) => `${x},${y}`).join(' ')}`;
}

/**
 * Decode a card's strokes, reusing the previous decode of every stroke whose
 * text is unchanged: adding or erasing one stroke keeps every other stroke
 * (and its cached path) the same object, so memoised shapes skip them.
 */
export function decodeStrokesReusing(
  values: readonly string[],
  previous: ReadonlyMap<string, SketchStroke | null>,
): { strokes: (SketchStroke | null)[]; byValue: Map<string, SketchStroke | null> } {
  const byValue = new Map<string, SketchStroke | null>();
  const strokes = values.map((value) => {
    if (byValue.has(value)) return byValue.get(value)!;
    const decoded = previous.has(value) ? previous.get(value)! : decodeStroke(value);
    byValue.set(value, decoded);
    return decoded;
  });
  return { strokes, byValue };
}

/** Same encoded strokes in the same order (cheap: compares references first). */
export function sameStrokeList(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return false;
  return true;
}

/**
 * Encode a stroke for `board.addStroke`: integer points, consecutive
 * duplicates dropped, and — if the text would pass the per-stroke cap —
 * simplified harder until it fits. `null` when there is nothing to draw.
 */
export function encodeStroke(stroke: SketchStroke): string | null {
  let points = roundPoints(stroke.points);
  if (!points.length) return null;
  let text = serialise(stroke, points);
  let tolerance = 2;
  while (text.length > SKETCH_STROKE_CHARS && tolerance <= 64) {
    points = simplifyPoints(points, tolerance);
    text = serialise(stroke, points);
    tolerance *= 2;
  }
  while (text.length > SKETCH_STROKE_CHARS && points.length > 2) {
    points = points.filter((_, index) => index % 2 === 0 || index === points.length - 1);
    text = serialise(stroke, points);
  }
  return text;
}

function distance(a: SketchPoint, b: SketchPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Distance from `p` to the segment `a`–`b`. */
function segmentDistance(p: SketchPoint, a: SketchPoint, b: SketchPoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  if (!length) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Shrink a freehand point list: drop points closer than `tolerance` to the
 * last kept one, then Ramer–Douglas–Peucker with the same tolerance. The
 * endpoints always survive.
 */
export function simplifyPoints(points: readonly SketchPoint[], tolerance = 1.5): SketchPoint[] {
  if (points.length <= 2) return points.map(([x, y]) => [x, y]);
  const thinned: SketchPoint[] = [points[0]!];
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index]!;
    if (distance(point, thinned[thinned.length - 1]!) >= tolerance) thinned.push(point);
  }
  thinned.push(points[points.length - 1]!);
  if (thinned.length <= 2) return thinned.map(([x, y]) => [x, y]);

  const keep = new Uint8Array(thinned.length);
  keep[0] = 1;
  keep[thinned.length - 1] = 1;
  const stack: [number, number][] = [[0, thinned.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let worst = 0;
    let worstIndex = -1;
    for (let index = start + 1; index < end; index++) {
      const d = segmentDistance(thinned[index]!, thinned[start]!, thinned[end]!);
      if (d > worst) {
        worst = d;
        worstIndex = index;
      }
    }
    if (worstIndex >= 0 && worst > tolerance) {
      keep[worstIndex] = 1;
      stack.push([start, worstIndex], [worstIndex, end]);
    }
  }
  return thinned.filter((_, index) => keep[index]).map(([x, y]) => [x, y]);
}

/** Shift-drag: a straight line from `start`, its angle snapped to `snapDegrees`. */
export function straightLine(
  start: SketchPoint,
  end: SketchPoint,
  snapDegrees = 15,
): [SketchPoint, SketchPoint] {
  const length = distance(start, end);
  if (!length || snapDegrees <= 0) return [start, end];
  const step = (snapDegrees * Math.PI) / 180;
  const angle = Math.round(Math.atan2(end[1] - start[1], end[0] - start[0]) / step) * step;
  return [
    start,
    [
      Math.round(start[0] + Math.cos(angle) * length),
      Math.round(start[1] + Math.sin(angle) * length),
    ],
  ];
}

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const strokePathCache = new WeakMap<readonly SketchPoint[], string>();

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
  const cached = strokePathCache.get(points);
  if (cached !== undefined) return cached;

  const first = points[0];
  if (!first) return '';

  // Deduplicate consecutive identical points (e.g., from legacy 9-point live rects)
  const deduped: SketchPoint[] = [first];
  for (let i = 1; i < points.length; i++) {
    const pt = points[i]!;
    const prev = deduped[deduped.length - 1]!;
    if (pt[0] !== prev[0] || pt[1] !== prev[1]) deduped.push(pt);
  }

  let result: string;
  if (deduped.length === 1) {
    result = `M${first[0]} ${first[1]}h0.01`;
  } else if (deduped.length === 2) {
    const last = deduped[1]!;
    result = `M${first[0]} ${first[1]}L${last[0]} ${last[1]}`;
  } else if (isSharpGeometricPoints(deduped)) {
    let d = `M${deduped[0]![0]} ${deduped[0]![1]}`;
    for (let index = 1; index < deduped.length; index++) {
      const [x, y] = deduped[index]!;
      d += `L${x} ${y}`;
    }
    result = d;
  } else {
    let d = `M${first[0]} ${first[1]}`;
    for (let index = 1; index < points.length - 1; index++) {
      const [x, y] = points[index]!;
      const [nx, ny] = points[index + 1]!;
      d += `Q${x} ${y} ${fmt((x + nx) / 2)} ${fmt((y + ny) / 2)}`;
    }
    const last = points[points.length - 1]!;
    result = `${d}L${last[0]} ${last[1]}`;
  }

  strokePathCache.set(points, result);
  return result;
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
    const opacity = stroke.mode === 'highlight' ? ` stroke-opacity="${HIGHLIGHT_OPACITY}"` : '';
    strokeParts.push(
      `<path d="${strokePath(stroke.points)}" fill="none" stroke="${stroke.color}" stroke-width="${fmt(stroke.size)}" stroke-linecap="round" stroke-linejoin="round"${opacity}/>`,
    );
  }
  if (strokeParts.length > 0) {
    parts.push(`<g class="sketch-strokes">${strokeParts.join('')}</g>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

export interface MigratedWhiteboardData {
  strokes: string[];
  sysElements: SystemDesignElement[];
}

/**
 * Migration adapter for legacy Excalidraw payloads.
 * Converts Excalidraw shapes/strokes (freedraw, line, arrow, rectangle, ellipse, diamond, text)
 * into native vector strokes (`SketchStroke`) and system design primitives (`SystemDesignElement`).
 *
 * Handles:
 * - null, undefined, primitives, corrupted strings (returns empty)
 * - JSON strings (e.g., from scratchpad content or note.body)
 * - Already-native payloads ({ strokes: [...], sysElements: [...] })
 * - Excalidraw element scenes ({ elements: [...] })
 * - Mixed payloads containing both native and legacy items
 */
export function migrateLegacyWhiteboardPayload(data: unknown): MigratedWhiteboardData {
  const strokes: string[] = [];
  const sysElements: SystemDesignElement[] = [];

  if (!data) {
    return { strokes, sysElements };
  }

  // Handle JSON string input (e.g. serialized storage in scratchpads or note.body)
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        return migrateLegacyWhiteboardPayload(parsed);
      }
    } catch {
      return { strokes, sysElements };
    }
    return { strokes, sysElements };
  }

  if (typeof data !== 'object') {
    return { strokes, sysElements };
  }

  const payload = data as Record<string, unknown>;

  const appStateObj =
    payload.appState && typeof payload.appState === 'object'
      ? (payload.appState as Record<string, unknown>)
      : null;

  // 1. Preserve and sanitize already-native strokes
  const rawStrokes =
    Array.isArray(payload.strokes) && payload.strokes.length > 0
      ? payload.strokes
      : appStateObj && Array.isArray(appStateObj.strokes) && appStateObj.strokes.length > 0
        ? appStateObj.strokes
        : Array.isArray(payload.strokes)
          ? payload.strokes
          : [];

  for (const s of rawStrokes) {
    if (typeof s === 'string' && s.trim()) {
      strokes.push(s);
    }
  }

  // 2. Preserve and sanitize already-native system design elements
  const rawSysElements =
    Array.isArray(payload.sysElements) && payload.sysElements.length > 0
      ? payload.sysElements
      : appStateObj && Array.isArray(appStateObj.sysElements) && appStateObj.sysElements.length > 0
        ? appStateObj.sysElements
        : Array.isArray(payload.sysElements)
          ? payload.sysElements
          : [];

  for (const el of rawSysElements) {
    const sanitized = sanitizeSystemElement(el);
    if (sanitized) {
      sysElements.push(sanitized);
    }
  }

  // 3. Process legacy Excalidraw elements array
  const rawElements = Array.isArray(payload.elements) ? payload.elements : [];

  for (const [position, raw] of rawElements.entries()) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as Record<string, unknown>;
    // Migration reruns on every remote revision until someone saves, so a
    // migrated element's id must be the same every time: random ids gave each
    // peer its own copy of every legacy component.
    const migratedId = `migrated-${typeof el.id === 'string' && el.id ? el.id : position}`;

    // Skip deleted Excalidraw elements
    if (el.isDeleted === true) continue;

    const type = String(el.type ?? '').toLowerCase();
    const x = Number.isFinite(el.x) ? Number(el.x) : 0;
    const y = Number.isFinite(el.y) ? Number(el.y) : 0;
    const width = Number.isFinite(el.width) ? Number(el.width) : 100;
    const height = Number.isFinite(el.height) ? Number(el.height) : 60;
    const strokeColor =
      typeof el.strokeColor === 'string' && el.strokeColor.startsWith('#')
        ? el.strokeColor
        : '#1e293b';
    const strokeWidth =
      Number.isFinite(el.strokeWidth) && Number(el.strokeWidth) > 0 ? Number(el.strokeWidth) : 2;

    if (type === 'freedraw') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      for (const p of points) {
        if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
          validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
        }
      }
      if (validPoints.length > 0) {
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: validPoints,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'line') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      if (points.length >= 2) {
        for (const p of points) {
          if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
            validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
          }
        }
      } else {
        validPoints.push(
          [Math.round(x), Math.round(y)],
          [Math.round(x + width), Math.round(y + height)],
        );
      }
      if (validPoints.length >= 2) {
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: validPoints,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'arrow') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      if (points.length >= 2) {
        for (const p of points) {
          if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
            validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
          }
        }
      } else {
        validPoints.push(
          [Math.round(x), Math.round(y)],
          [Math.round(x + width), Math.round(y + height)],
        );
      }
      if (validPoints.length >= 2) {
        const [x0, y0] = validPoints[0]!;
        const [x1, y1] = validPoints[validPoints.length - 1]!;
        const len = Math.hypot(x1 - x0, y1 - y0);
        let arrowPts: SketchPoint[];
        if (len < 6) {
          arrowPts = [
            [x0, y0],
            [x1, y1],
          ];
        } else {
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
          arrowPts = [[x0, y0], [x1, y1], w1, [x1, y1], w2];
        }
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: arrowPts,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'rectangle') {
      // Map legacy rectangle to server primitive (matches T1.11.2, T4.3)
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Legacy Component';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'server',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'ellipse') {
      // Map legacy ellipse to database primitive (matches T1.11.3, T3.8, T4.3)
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Legacy Storage';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'database',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'diamond') {
      // Map legacy diamond to load-balancer primitive
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Decision / Router';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'load-balancer',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'text') {
      // Map legacy text to client primitive (matches T1.11.4)
      const text = typeof el.text === 'string' ? el.text.trim() : '';
      if (text.length > 0) {
        const elem = sanitizeSystemElement({
          id: migratedId,
          type: 'client',
          x: Math.max(0, Math.min(1000, Math.round(x))),
          y: Math.max(0, Math.round(y)),
          width: Math.max(60, text.length * 9),
          height: 40,
          label: text,
        });
        if (elem) sysElements.push(elem);
      }
    }
  }

  return { strokes, sysElements };
}
