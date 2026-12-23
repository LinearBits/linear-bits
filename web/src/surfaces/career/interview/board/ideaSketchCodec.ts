/**
 * Stroke encoding, decoding, simplification, and geometric helpers.
 */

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

export const COLOR = /^#[0-9a-fA-F]{3,8}$/;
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

export function distance(a: SketchPoint, b: SketchPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Distance from `p` to the segment `a`–`b`. */
export function segmentDistance(p: SketchPoint, a: SketchPoint, b: SketchPoint): number {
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
