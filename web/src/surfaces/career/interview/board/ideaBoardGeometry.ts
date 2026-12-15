/**
 * Pure geometry for the Ideas board: floating link anchors, the four link path
 * styles, hit tests (marquee, lasso, eraser, connection magnet), alignment
 * guides and overlap resolution. Everything is in world (board) coordinates.
 */

export type Rect = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };
type Side = 'top' | 'right' | 'bottom' | 'left';
export type IdeaLinkPath = 'bezier' | 'smoothstep' | 'step' | 'straight';

export const LINK_PATHS: readonly IdeaLinkPath[] = ['bezier', 'smoothstep', 'step', 'straight'];

const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function sidePoint(rect: Rect, side: Side): Point {
  switch (side) {
    case 'top':
      return { x: rect.x + rect.width / 2, y: rect.y };
    case 'bottom':
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
    case 'left':
      return { x: rect.x, y: rect.y + rect.height / 2 };
    default:
      return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
  }
}

/** The side of `rect` that faces `toward` — normalised by the rect's aspect so wide cards still exit sideways. */
function facingSide(rect: Rect, toward: Point): Side {
  const c = center(rect);
  const dx = (toward.x - c.x) / Math.max(1, rect.width);
  const dy = (toward.y - c.y) / Math.max(1, rect.height);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

export interface Anchors {
  source: Point;
  target: Point;
  sourceSide: Side;
  targetSide: Side;
}

/** Floating edge: each end leaves from whichever side faces the other card. */
export function floatingAnchors(source: Rect, target: Rect): Anchors {
  const sourceSide = facingSide(source, center(target));
  const targetSide = facingSide(target, center(source));
  return {
    source: sidePoint(source, sourceSide),
    target: sidePoint(target, targetSide),
    sourceSide,
    targetSide,
  };
}

/**
 * Where a similarity tree card's branch point sits on its foot when the tree
 * stands vertical: near its left edge, so each level indents only a little.
 */
export const TREE_SPINE = 44;

/**
 * Tree edge, from the parent's one branch point while the child sits where the
 * layout put it; floating otherwise. Vertical trees run down the spine and
 * into the child's head from the left; horizontal ones drop to the child's top.
 */
export function branchAnchors(
  source: Rect,
  target: Rect,
  layout: 'vertical' | 'horizontal' = 'horizontal',
): Anchors {
  if (target.y < source.y + source.height) return floatingAnchors(source, target);
  if (layout === 'vertical') {
    const x = source.x + Math.min(TREE_SPINE, source.width / 2);
    if (target.x <= x) return floatingAnchors(source, target);
    return {
      source: { x, y: source.y + source.height },
      target: { x: target.x, y: target.y + Math.min(18, target.height / 2) },
      sourceSide: 'bottom',
      targetSide: 'left',
    };
  }
  return {
    source: sidePoint(source, 'bottom'),
    target: sidePoint(target, 'top'),
    sourceSide: 'bottom',
    targetSide: 'top',
  };
}

/** Anchor for a free end (a connection being dragged): the target side faces back at the source. */
export function anchorsToPoint(source: Rect, point: Point): Anchors {
  const sourceSide = facingSide(source, point);
  const opposite: Record<Side, Side> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
  };
  return {
    source: sidePoint(source, sourceSide),
    target: point,
    sourceSide,
    targetSide: opposite[sourceSide],
  };
}

const NORMAL: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export interface LinkGeometry {
  d: string;
  /** Label / toolbar anchor. */
  mid: Point;
  /** Polyline samples along the path, for eraser hits and the minimap. */
  points: Point[];
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function bezier(a: Anchors): LinkGeometry {
  const { source: s, target: t } = a;
  const dist = Math.hypot(t.x - s.x, t.y - s.y);
  const pull = Math.max(40, Math.min(220, dist * 0.42));
  const c1 = { x: s.x + NORMAL[a.sourceSide].x * pull, y: s.y + NORMAL[a.sourceSide].y * pull };
  const c2 = { x: t.x + NORMAL[a.targetSide].x * pull, y: t.y + NORMAL[a.targetSide].y * pull };
  const points: Point[] = new Array(17);
  for (let i = 0; i <= 16; i++) {
    points[i] = cubicAt(s, c1, c2, t, i / 16);
  }
  return {
    d: `M ${s.x} ${s.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${t.x} ${t.y}`,
    mid: points[8]!,
    points,
  };
}

/** Orthogonal route: run out of each port, then meet on a midline. */
function orthogonalPoints(a: Anchors, offset = 22): Point[] {
  const { source: s, target: t } = a;
  const n1 = NORMAL[a.sourceSide];
  const n2 = NORMAL[a.targetSide];
  const p1 = { x: s.x + n1.x * offset, y: s.y + n1.y * offset };
  const p2 = { x: t.x + n2.x * offset, y: t.y + n2.y * offset };
  const horizontalStart = n1.x !== 0;
  const pts: Point[] = [s, p1];
  if (horizontalStart) {
    const midX = (p1.x + p2.x) / 2;
    if (n2.x !== 0) pts.push({ x: midX, y: p1.y }, { x: midX, y: p2.y });
    else pts.push({ x: p2.x, y: p1.y });
  } else {
    const midY = (p1.y + p2.y) / 2;
    if (n2.y !== 0) pts.push({ x: p1.x, y: midY }, { x: p2.x, y: midY });
    else pts.push({ x: p1.x, y: p2.y });
  }
  pts.push(p2, t);
  // Drop zero-length and collinear joints so corners round cleanly.
  const clean: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const last = clean[clean.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    clean.push(p);
  }
  const result: Point[] = [];
  const cleanLen = clean.length;
  for (let i = 0; i < cleanLen; i++) {
    if (i === 0 || i === cleanLen - 1) {
      result.push(clean[i]!);
      continue;
    }
    const prev = clean[i - 1]!;
    const p = clean[i]!;
    const next = clean[i + 1]!;
    const collinear =
      (Math.abs(prev.x - p.x) < 0.01 && Math.abs(p.x - next.x) < 0.01) ||
      (Math.abs(prev.y - p.y) < 0.01 && Math.abs(p.y - next.y) < 0.01);
    if (!collinear) result.push(p);
  }
  return result;
}

function roundedPolyline(points: Point[], radius: number): string {
  if (points.length < 2) return '';
  let d = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const p = points[i]!;
    const next = points[i + 1]!;
    const r = Math.min(
      radius,
      Math.hypot(p.x - prev.x, p.y - prev.y) / 2,
      Math.hypot(next.x - p.x, next.y - p.y) / 2,
    );
    if (r <= 0.5) {
      d += ` L ${p.x} ${p.y}`;
      continue;
    }
    const inDir = { x: Math.sign(p.x - prev.x), y: Math.sign(p.y - prev.y) };
    const outDir = { x: Math.sign(next.x - p.x), y: Math.sign(next.y - p.y) };
    d += ` L ${p.x - inDir.x * r} ${p.y - inDir.y * r} Q ${p.x} ${p.y} ${p.x + outDir.x * r} ${p.y + outDir.y * r}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L ${last.x} ${last.y}`;
}

function polylineMid(points: Point[]): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y));
  const total = lengths.reduce((sum, len) => sum + len, 0);
  let walked = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (walked + len >= total / 2 && len > 0) {
      const t = (total / 2 - walked) / len;
      const a = points[i]!;
      const b = points[i + 1]!;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    walked += len;
  }
  return points[0] ?? { x: 0, y: 0 };
}

export function linkGeometry(path: IdeaLinkPath, anchors: Anchors): LinkGeometry {
  if (path === 'bezier') return bezier(anchors);
  if (path === 'straight') {
    const { source: s, target: t } = anchors;
    return {
      d: `M ${s.x} ${s.y} L ${t.x} ${t.y}`,
      mid: { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 },
      points: [s, t],
    };
  }
  const points = orthogonalPoints(anchors);
  return {
    d: roundedPolyline(points, path === 'smoothstep' ? 12 : 0),
    mid: polylineMid(points),
    points,
  };
}

// ---- hit tests ----

export function rectsOverlap(a: Rect, b: Rect, gap = 0): boolean {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

export function normalizeRect(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function pointInRect(p: Point, r: Rect, pad = 0): boolean {
  return (
    p.x >= r.x - pad &&
    p.x <= r.x + r.width + pad &&
    p.y >= r.y - pad &&
    p.y <= r.y + r.height + pad
  );
}

function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

/** Lasso keeps a card when its centre or most of its corners fall inside the loop. */
export function rectInPolygon(r: Rect, polygon: readonly Point[]): boolean {
  if (polygon.length < 3) return false;
  if (pointInPolygon(center(r), polygon)) return true;
  const corners = [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x, y: r.y + r.height },
    { x: r.x + r.width, y: r.y + r.height },
  ];
  return corners.filter((c) => pointInPolygon(c, polygon)).length >= 3;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceToPolyline(p: Point, points: readonly Point[]): number {
  if (points.length === 1) return Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y);
  let best = Infinity;
  for (let i = 1; i < points.length; i++)
    best = Math.min(best, distanceToSegment(p, points[i - 1]!, points[i]!));
  return best;
}

/** Connection magnet: the card under the pointer, else the closest one within `radius`. */
export function nearestRect<T extends { id: string; rect: Rect }>(
  point: Point,
  items: readonly T[],
  radius: number,
  exclude?: string,
): T | null {
  let best: T | null = null;
  let bestDistance = radius;
  for (const item of items) {
    if (item.id === exclude) continue;
    const r = item.rect;
    if (pointInRect(point, r)) return item;
    const dx = Math.max(r.x - point.x, 0, point.x - (r.x + r.width));
    const dy = Math.max(r.y - point.y, 0, point.y - (r.y + r.height));
    const distance = Math.hypot(dx, dy);
    if (distance <= bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
}

// ---- helper lines ----

export interface Guides {
  vertical: { x: number; y1: number; y2: number }[];
  horizontal: { y: number; x1: number; x2: number }[];
}

/**
 * Alignment guides for a dragged rect against others: compares left / centre /
 * right and top / middle / bottom, snaps the closest anchor within `threshold`
 * and returns one guide per axis spanning every rect on that line.
 */
export function helperLines(
  dragged: Rect,
  others: readonly Rect[],
  threshold: number,
): { x: number; y: number; guides: Guides } {
  type Hit = { diff: number; line: number; offset: number };
  const best = (
    anchors: readonly [number, number, number],
    getCoord: (r: Rect, index: number) => number,
    size: number,
  ): Hit | null => {
    let hit: Hit | null = null;
    for (let o = 0; o < others.length; o++) {
      const other = others[o]!;
      for (let j = 0; j < 3; j++) {
        const line = getCoord(other, j);
        for (let index = 0; index < 3; index++) {
          const diff = Math.abs(anchors[index]! - line);
          if (diff <= threshold && (!hit || diff < hit.diff))
            hit = { diff, line, offset: (index * size) / 2 };
        }
      }
    }
    return hit;
  };
  const getX = (r: Rect, j: number) =>
    j === 0 ? r.x : j === 1 ? r.x + r.width / 2 : r.x + r.width;
  const getY = (r: Rect, j: number) =>
    j === 0 ? r.y : j === 1 ? r.y + r.height / 2 : r.y + r.height;
  const bestX = best(
    [dragged.x, dragged.x + dragged.width / 2, dragged.x + dragged.width],
    getX,
    dragged.width,
  );
  const bestY = best(
    [dragged.y, dragged.y + dragged.height / 2, dragged.y + dragged.height],
    getY,
    dragged.height,
  );
  const x = bestX ? bestX.line - bestX.offset : dragged.x;
  const y = bestY ? bestY.line - bestY.offset : dragged.y;
  const snapped = { ...dragged, x, y };
  const guides: Guides = { vertical: [], horizontal: [] };
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  if (bestX) {
    const on = [
      snapped,
      ...others.filter(
        (r) =>
          near(r.x, bestX.line) ||
          near(r.x + r.width / 2, bestX.line) ||
          near(r.x + r.width, bestX.line),
      ),
    ];
    let minY = on[0]!.y;
    let maxY = on[0]!.y + on[0]!.height;
    for (let i = 1; i < on.length; i++) {
      if (on[i]!.y < minY) minY = on[i]!.y;
      const b = on[i]!.y + on[i]!.height;
      if (b > maxY) maxY = b;
    }
    guides.vertical.push({
      x: bestX.line,
      y1: minY - 16,
      y2: maxY + 16,
    });
  }
  if (bestY) {
    const on = [
      snapped,
      ...others.filter(
        (r) =>
          near(r.y, bestY.line) ||
          near(r.y + r.height / 2, bestY.line) ||
          near(r.y + r.height, bestY.line),
      ),
    ];
    let minX = on[0]!.x;
    let maxX = on[0]!.x + on[0]!.width;
    for (let i = 1; i < on.length; i++) {
      if (on[i]!.x < minX) minX = on[i]!.x;
      const r = on[i]!.x + on[i]!.width;
      if (r > maxX) maxX = r;
    }
    guides.horizontal.push({
      y: bestY.line,
      x1: minX - 16,
      x2: maxX + 16,
    });
  }
  return { x, y, guides };
}

// ---- collisions ----

/**
 * Push overlapping rects apart along the axis of least overlap until none
 * overlap (or the iteration budget runs out). Pinned ids never move.
 */
export function resolveCollisions<T extends { id: string; rect: Rect }>(
  items: readonly T[],
  { margin = 18, iterations = 60, pinned = new Set<string>() } = {},
): Map<string, Point> {
  const boxes = items.map((item) => ({ id: item.id, ...item.rect }));
  for (let pass = 0; pass < iterations; pass++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlapX =
          Math.min(a.x + a.width + margin, b.x + b.width + margin) - Math.max(a.x, b.x);
        const overlapY =
          Math.min(a.y + a.height + margin, b.y + b.height + margin) - Math.max(a.y, b.y);
        if (overlapX <= 0 || overlapY <= 0) continue;
        const aPinned = pinned.has(a.id);
        const bPinned = pinned.has(b.id);
        if (aPinned && bPinned) continue;
        moved = true;
        const share = aPinned || bPinned ? 1 : 0.5;
        if (overlapX < overlapY) {
          const dir = a.x + a.width / 2 <= b.x + b.width / 2 ? 1 : -1;
          if (!aPinned) a.x -= dir * overlapX * share;
          if (!bPinned) b.x += dir * overlapX * share;
        } else {
          const dir = a.y + a.height / 2 <= b.y + b.height / 2 ? 1 : -1;
          if (!aPinned) a.y -= dir * overlapY * share;
          if (!bPinned) b.y += dir * overlapY * share;
        }
      }
    }
    if (!moved) break;
  }
  const result = new Map<string, Point>();
  boxes.forEach((box, index) => {
    const original = items[index]!.rect;
    const x = Math.round(box.x);
    const y = Math.round(box.y);
    if (x !== Math.round(original.x) || y !== Math.round(original.y)) result.set(box.id, { x, y });
  });
  return result;
}

export function boundsOf(rects: readonly Rect[]): Rect | null {
  const len = rects.length;
  if (!len) return null;
  const first = rects[0]!;
  let minX = first.x;
  let minY = first.y;
  let maxX = first.x + first.width;
  let maxY = first.y + first.height;
  for (let i = 1; i < len; i++) {
    const r = rects[i]!;
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    const rMaxX = r.x + r.width;
    if (rMaxX > maxX) maxX = rMaxX;
    const rMaxY = r.y + r.height;
    if (rMaxY > maxY) maxY = rMaxY;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
