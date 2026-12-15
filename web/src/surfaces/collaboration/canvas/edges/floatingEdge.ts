/**
 * Floating-edge geometry: a wire that leaves each panel through the border
 * point facing the other panel instead of a fixed port, so it stays short and
 * readable wherever the two panels sit. Pure, so it is tested without a flow.
 */
export interface FloatRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type FloatSide = 'left' | 'right' | 'top' | 'bottom';

export interface FloatPoint {
  x: number;
  y: number;
  side: FloatSide;
}

export interface FloatingEdgeParams {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  sourceSide: FloatSide;
  targetSide: FloatSide;
}

const centerOf = (r: FloatRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** Where the ray from `rect`'s centre toward `toward` crosses its border. */
export function borderPoint(rect: FloatRect, toward: { x: number; y: number }): FloatPoint {
  const c = centerOf(rect);
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (hw <= 0 || hh <= 0 || (dx === 0 && dy === 0)) {
    return { x: c.x, y: rect.y + Math.max(rect.height, 0), side: 'bottom' };
  }
  const rx = Math.abs(dx) / hw;
  const ry = Math.abs(dy) / hh;
  const scale = 1 / Math.max(rx, ry);
  const side: FloatSide = rx >= ry ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
  return { x: c.x + dx * scale, y: c.y + dy * scale, side };
}

/** Endpoints and port sides for a wire floating between two panel rects. */
export function floatingEdgeParams(source: FloatRect, target: FloatRect): FloatingEdgeParams {
  const s = borderPoint(source, centerOf(target));
  const t = borderPoint(target, centerOf(source));
  return { sx: s.x, sy: s.y, tx: t.x, ty: t.y, sourceSide: s.side, targetSide: t.side };
}

export function sameFloatRect(a: FloatRect | null, b: FloatRect | null): boolean {
  return (
    a === b ||
    (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height)
  );
}
