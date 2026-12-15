/**
 * Pure snapping and arranging geometry for the Ideas board, in world units.
 *
 * - `snapMove`: a dragged rect snaps per axis to the nearest of: another rect's
 *   edge or centre (alignment guide), an equal gap to its neighbours (spacing
 *   hint), else the grid when grid snap is on.
 * - `snapResize`: a bottom-right resize snaps its right / bottom edge the same
 *   way, and to a neighbour's width or height.
 * - `clampInto`: a card dropped in a section lands fully inside its content box.
 * - `alignRects` / `distributeRects` / `tidyRects`: the arrange tools.
 */
import type { Guides, Point, Rect } from './ideaBoardGeometry';

export type SpacingHint = {
  axis: 'x' | 'y';
  /** The equal gaps, each from `from` to `to` along the axis, drawn at `at` across it. */
  gaps: { from: number; to: number; at: number }[];
};

export interface SnapResult {
  x: number;
  y: number;
  guides: Guides;
  spacing: SpacingHint[];
}

export interface SnapOptions {
  /** World units within which a snap engages (screen px / zoom). */
  threshold: number;
  /** Grid size when grid snap is on. */
  grid?: number | null | undefined;
}

const GUIDE_OVERHANG = 16;
const EMPTY_GUIDES = (): Guides => ({ vertical: [], horizontal: [] });

type Axis = 'x' | 'y';
const pos = (r: Rect, axis: Axis) => (axis === 'x' ? r.x : r.y);
const len = (r: Rect, axis: Axis) => (axis === 'x' ? r.width : r.height);
const across: Record<Axis, Axis> = { x: 'y', y: 'x' };
/** left / centre / right (or top / middle / bottom). */
const lines = (r: Rect, axis: Axis) => [
  pos(r, axis),
  pos(r, axis) + len(r, axis) / 2,
  pos(r, axis) + len(r, axis),
];

type Candidate = {
  value: number;
  diff: number;
  kind: 'align' | 'space' | 'grid';
  line?: number;
  hint?: SpacingHint;
};

/** Best alignment of `dragged` against `others` on one axis: where its start would go. */
function alignCandidate(
  dragged: Rect,
  others: readonly Rect[],
  axis: Axis,
  threshold: number,
): Candidate | null {
  const anchors = lines(dragged, axis);
  const size = len(dragged, axis);
  let best: Candidate | null = null;
  for (const other of others) {
    for (const line of lines(other, axis)) {
      for (let index = 0; index < anchors.length; index++) {
        const diff = Math.abs(anchors[index]! - line);
        if (diff <= threshold && (!best || diff < best.diff - 1e-9))
          best = { value: line - (index * size) / 2, diff, kind: 'align', line };
      }
    }
  }
  return best;
}

/** Rects sharing a band with `dragged` across `axis` (a row for x, a column for y). */
function bandOf(dragged: Rect, others: readonly Rect[], axis: Axis): Rect[] {
  const other = across[axis];
  const start = pos(dragged, other);
  const end = start + len(dragged, other);
  return others.filter((r) => pos(r, other) < end && pos(r, other) + len(r, other) > start);
}

/** Middle of the overlap of two rects across `axis`, where a gap marker is drawn. */
function bandMid(a: Rect, b: Rect, axis: Axis): number {
  const other = across[axis];
  const start = Math.max(pos(a, other), pos(b, other));
  const end = Math.min(pos(a, other) + len(a, other), pos(b, other) + len(b, other));
  return end > start
    ? (start + end) / 2
    : (pos(a, other) + len(a, other) / 2 + pos(b, other) + len(b, other) / 2) / 2;
}

/**
 * Equal spacing on one axis: centred between its two neighbours, or one more
 * step of a gap the row already uses (A ·g· B ·g· dragged).
 */
function spacingCandidate(
  dragged: Rect,
  others: readonly Rect[],
  axis: Axis,
  threshold: number,
): Candidate | null {
  const band = bandOf(dragged, others, axis).sort((a, b) => pos(a, axis) - pos(b, axis));
  if (!band.length) return null;
  const size = len(dragged, axis);
  const start = pos(dragged, axis);
  const centre = start + size / 2;
  const end = (r: Rect) => pos(r, axis) + len(r, axis);
  // Nearest neighbour wholly before / after the dragged rect's centre.
  const before = band.filter((r) => end(r) <= centre).sort((a, b) => end(b) - end(a))[0];
  const after = band
    .filter((r) => pos(r, axis) >= centre)
    .sort((a, b) => pos(a, axis) - pos(b, axis))[0];
  let best: Candidate | null = null;
  const consider = (value: number, hint: SpacingHint) => {
    const diff = Math.abs(value - start);
    if (diff <= threshold && (!best || diff < best.diff - 1e-9))
      best = { value, diff, kind: 'space', hint };
  };
  if (before && after) {
    const value = (end(before) + pos(after, axis) - size) / 2;
    const gap = value - end(before);
    if (gap > 0) {
      const placed = { ...dragged, [axis]: value } as Rect;
      consider(value, {
        axis,
        gaps: [
          { from: end(before), to: value, at: bandMid(before, placed, axis) },
          { from: value + size, to: pos(after, axis), at: bandMid(placed, after, axis) },
        ],
      });
    }
  }
  // Gaps between neighbouring pairs in the band.
  const pairs: { a: Rect; b: Rect; gap: number }[] = [];
  for (let i = 0; i + 1 < band.length; i++) {
    const a = band[i]!;
    const b = band[i + 1]!;
    const gap = pos(b, axis) - end(a);
    if (gap > 0) pairs.push({ a, b, gap });
  }
  for (const pair of pairs) {
    const pairGap = { from: end(pair.a), to: pos(pair.b, axis), at: bandMid(pair.a, pair.b, axis) };
    if (before) {
      const value = end(before) + pair.gap;
      const placed = { ...dragged, [axis]: value } as Rect;
      consider(value, {
        axis,
        gaps: [pairGap, { from: end(before), to: value, at: bandMid(before, placed, axis) }],
      });
    }
    if (after) {
      const value = pos(after, axis) - pair.gap - size;
      const placed = { ...dragged, [axis]: value } as Rect;
      consider(value, {
        axis,
        gaps: [
          pairGap,
          { from: value + size, to: pos(after, axis), at: bandMid(placed, after, axis) },
        ],
      });
    }
  }
  return best;
}

function gridCandidate(value: number, grid: number | null | undefined): Candidate | null {
  if (!grid || grid <= 0) return null;
  const snapped = Math.round(value / grid) * grid;
  return { value: snapped, diff: Math.abs(snapped - value), kind: 'grid' };
}

/** One guide line through every rect touching `line`, padded past both ends. */
function guideFor(axis: Axis, line: number, rects: readonly Rect[]): Guides {
  const guides = EMPTY_GUIDES();
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  const on = rects.filter((r) => lines(r, axis).some((v) => near(v, line)));
  if (!on.length) return guides;
  const other = across[axis];
  const lo = Math.min(...on.map((r) => pos(r, other))) - GUIDE_OVERHANG;
  const hi = Math.max(...on.map((r) => pos(r, other) + len(r, other))) + GUIDE_OVERHANG;
  if (axis === 'x') guides.vertical.push({ x: line, y1: lo, y2: hi });
  else guides.horizontal.push({ y: line, x1: lo, x2: hi });
  return guides;
}

function pickAxis(
  dragged: Rect,
  others: readonly Rect[],
  axis: Axis,
  options: SnapOptions,
): Candidate | null {
  const align = alignCandidate(dragged, others, axis, options.threshold);
  const space = spacingCandidate(dragged, others, axis, options.threshold);
  // Alignment wins ties: it is the stronger visual relation.
  const best = align && (!space || align.diff <= space.diff + 0.5) ? align : (space ?? align);
  return best ?? gridCandidate(pos(dragged, axis), options.grid);
}

/** Snap a moved rect. Others should be the rects nearby, not the dragged one itself. */
export function snapMove(dragged: Rect, others: readonly Rect[], options: SnapOptions): SnapResult {
  const bx = pickAxis(dragged, others, 'x', options);
  const by = pickAxis(dragged, others, 'y', options);
  const x = bx ? bx.value : dragged.x;
  const y = by ? by.value : dragged.y;
  const placed = { ...dragged, x, y };
  const guides = EMPTY_GUIDES();
  const spacing: SpacingHint[] = [];
  for (const [axis, hit] of [
    ['x', bx],
    ['y', by],
  ] as const) {
    if (!hit) continue;
    if (hit.kind === 'align' && hit.line != null) {
      const g = guideFor(axis, hit.line, [placed, ...others]);
      guides.vertical.push(...g.vertical);
      guides.horizontal.push(...g.horizontal);
    } else if (hit.kind === 'space' && hit.hint) spacing.push(hit.hint);
  }
  return { x, y, guides, spacing };
}

export interface ResizeSnapResult {
  width: number;
  height: number;
  guides: Guides;
}

/**
 * Snap a bottom-right resize: the moving right / bottom edge goes to the
 * nearest other edge or centre line, or to a neighbour's width / height, else
 * to the grid. Never below `min`.
 */
export function snapResize(
  rect: Rect,
  others: readonly Rect[],
  options: SnapOptions & { min?: { width: number; height: number } },
): ResizeSnapResult {
  const min = options.min ?? { width: 1, height: 1 };
  const guides = EMPTY_GUIDES();
  const solve = (axis: Axis) => {
    const start = pos(rect, axis);
    const edge = start + len(rect, axis);
    let best: { edge: number; diff: number; line?: number } | null = null;
    for (const other of others) {
      for (const line of lines(other, axis)) {
        const diff = Math.abs(edge - line);
        if (
          line - start >= (axis === 'x' ? min.width : min.height) &&
          diff <= options.threshold &&
          (!best || diff < best.diff)
        )
          best = { edge: line, diff, line };
      }
      // Same size as a neighbour.
      const sameSize = start + len(other, axis);
      const diff = Math.abs(edge - sameSize);
      if (diff <= options.threshold && (!best || diff < best.diff)) best = { edge: sameSize, diff };
    }
    if (!best && options.grid)
      best = { edge: Math.round(edge / options.grid) * options.grid, diff: 0 };
    const size = Math.max(axis === 'x' ? min.width : min.height, (best?.edge ?? edge) - start);
    if (best?.line != null) {
      const g = guideFor(axis, best.line, [
        { ...rect, [axis === 'x' ? 'width' : 'height']: size } as Rect,
        ...others,
      ]);
      guides.vertical.push(...g.vertical);
      guides.horizontal.push(...g.horizontal);
    }
    return size;
  };
  return { width: solve('x'), height: solve('y'), guides };
}

/**
 * Keep `rect` inside `box` (a section's content area). A rect larger than the
 * box keeps its top-left corner in it instead.
 */
export function clampInto(rect: Rect, box: Rect): Point {
  const fit = (start: number, size: number, lo: number, room: number) =>
    size > room
      ? Math.max(lo, Math.min(start, lo + room - Math.min(size, room)))
      : Math.max(lo, Math.min(start, lo + room - size));
  return {
    x: fit(rect.x, rect.width, box.x, box.width),
    y: fit(rect.y, rect.height, box.y, box.height),
  };
}

/** Rects within `margin` of `around`: the neighbours worth snapping to. */
export function nearbyRects<T extends Rect>(
  around: Rect,
  rects: readonly T[],
  margin: number,
): T[] {
  return rects.filter(
    (r) =>
      r.x < around.x + around.width + margin &&
      r.x + r.width > around.x - margin &&
      r.y < around.y + around.height + margin &&
      r.y + r.height > around.y - margin,
  );
}

// ---- arrange ----

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
type Item = { id: string; rect: Rect };

const boundsOf = (items: readonly Item[]): Rect => {
  const minX = Math.min(...items.map((i) => i.rect.x));
  const minY = Math.min(...items.map((i) => i.rect.y));
  const maxX = Math.max(...items.map((i) => i.rect.x + i.rect.width));
  const maxY = Math.max(...items.map((i) => i.rect.y + i.rect.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

/** Moves that change something (rounded), keyed by id. */
function changed(items: readonly Item[], next: (item: Item) => Point): Map<string, Point> {
  const moves = new Map<string, Point>();
  for (const item of items) {
    const to = next(item);
    const x = Math.round(to.x);
    const y = Math.round(to.y);
    if (x !== Math.round(item.rect.x) || y !== Math.round(item.rect.y))
      moves.set(item.id, { x, y });
  }
  return moves;
}

/** Align the selection's edges or centres to the selection bounds. */
export function alignRects(items: readonly Item[], mode: AlignMode): Map<string, Point> {
  if (items.length < 2) return new Map();
  const b = boundsOf(items);
  return changed(items, ({ rect }) => {
    switch (mode) {
      case 'left':
        return { x: b.x, y: rect.y };
      case 'center':
        return { x: b.x + b.width / 2 - rect.width / 2, y: rect.y };
      case 'right':
        return { x: b.x + b.width - rect.width, y: rect.y };
      case 'top':
        return { x: rect.x, y: b.y };
      case 'middle':
        return { x: rect.x, y: b.y + b.height / 2 - rect.height / 2 };
      default:
        return { x: rect.x, y: b.y + b.height - rect.height };
    }
  });
}

/**
 * Even gaps between three or more cards along an axis, the outermost two
 * staying put. Cards too crowded for that are spaced by `minGap` instead.
 */
export function distributeRects(
  items: readonly Item[],
  axis: Axis,
  minGap = 24,
): Map<string, Point> {
  if (items.length < 3) return new Map();
  const sorted = [...items].sort(
    (a, b) =>
      pos(a.rect, axis) + len(a.rect, axis) / 2 - (pos(b.rect, axis) + len(b.rect, axis) / 2),
  );
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const total = sorted.reduce((sum, item) => sum + len(item.rect, axis), 0);
  const span = pos(last.rect, axis) + len(last.rect, axis) - pos(first.rect, axis);
  const gap = (span - total) / (sorted.length - 1);
  const step = gap >= 0 ? gap : minGap;
  const at = new Map<string, number>();
  let cursor = pos(first.rect, axis);
  for (const item of sorted) {
    at.set(item.id, cursor);
    cursor += len(item.rect, axis) + step;
  }
  return changed(items, ({ id, rect }) =>
    axis === 'x' ? { x: at.get(id)!, y: rect.y } : { x: rect.x, y: at.get(id)! },
  );
}

/**
 * Tidy up: a neat grid in reading order (rows by position, then columns),
 * starting at the selection's top-left. Columns ≈ √n unless the selection is
 * clearly one row or one column already.
 */
export function tidyRects(items: readonly Item[], gap = 32): Map<string, Point> {
  if (items.length < 2) return new Map();
  const b = boundsOf(items);
  const n = items.length;
  const avgW = items.reduce((s, i) => s + i.rect.width, 0) / n;
  const avgH = items.reduce((s, i) => s + i.rect.height, 0) / n;
  let columns: number;
  if (b.height <= avgH * 1.5) columns = n;
  else if (b.width <= avgW * 1.5) columns = 1;
  else columns = Math.max(1, Math.round(Math.sqrt(n * (b.width / avgW / (b.height / avgH)))));
  columns = Math.max(1, Math.min(n, columns));
  // Reading order: bucket into rows by centre y, then sort each row by x.
  const byY = [...items].sort(
    (a, c) => a.rect.y + a.rect.height / 2 - (c.rect.y + c.rect.height / 2),
  );
  const rows: Item[][] = [];
  for (let i = 0; i < byY.length; i += columns)
    rows.push(byY.slice(i, i + columns).sort((a, c) => a.rect.x - c.rect.x));
  const colWidths = Array.from({ length: columns }, (_, c) =>
    Math.max(...rows.map((row) => row[c]?.rect.width ?? 0)),
  );
  const target = new Map<string, Point>();
  let y = b.y;
  for (const row of rows) {
    let x = b.x;
    row.forEach((item, c) => {
      target.set(item.id, { x, y });
      x += colWidths[c]! + gap;
    });
    y += Math.max(...row.map((item) => item.rect.height)) + gap;
  }
  return changed(items, ({ id }) => target.get(id)!);
}
