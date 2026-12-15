import type { BadgeItem, Point, Rect, ShapeItem, Stroke } from './recordingTypes';

/** Normalizes two drag endpoints into a positive-width/height rectangle. */
export function rectBetween(start: Point, end: Point): Rect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

/** Squared Euclidean distance from `point` to the finite segment `[start, end]`. */
function distanceToSegmentSq(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const factor = lengthSquared
    ? Math.max(
        0,
        Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
      )
    : 0;
  const rx = point.x - start.x - factor * dx;
  const ry = point.y - start.y - factor * dy;
  return rx * rx + ry * ry;
}

const STROKE_HIT_SQ = 18 * 18;
const BADGE_HIT_SQ = 28 * 28;

/** True when `point` falls within eraser hit distance of a freehand stroke. */
export function strokeContains(stroke: Stroke, point: Point): boolean {
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i += 1) {
    const part = pts[i]!;
    const next = pts[i + 1] ?? part;
    if (distanceToSegmentSq(point, part, next) <= STROKE_HIT_SQ) return true;
  }
  return false;
}

/** True when `point` falls within eraser hit distance of a vector shape. */
export function shapeContains(shape: ShapeItem, point: Point): boolean {
  if (shape.kind === 'line' || shape.kind === 'arrow' || shape.kind === 'measure') {
    return distanceToSegmentSq(point, shape.start, shape.end) <= STROKE_HIT_SQ;
  }
  const r = rectBetween(shape.start, shape.end);
  return (
    point.x >= r.x - 14 &&
    point.x <= r.x + r.width + 14 &&
    point.y >= r.y - 14 &&
    point.y <= r.y + r.height + 14
  );
}

/** True when `point` falls near a badge anchor point. */
export function badgeContains(badge: BadgeItem, point: Point): boolean {
  const dx = point.x - badge.x;
  const dy = point.y - badge.y;
  return dx * dx + dy * dy <= BADGE_HIT_SQ;
}

/** True when `point` lies inside `rect`. */
export function rectContains(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}
