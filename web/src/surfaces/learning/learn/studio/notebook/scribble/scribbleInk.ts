/*
 * Seeded "rough" path builders for the scribble explainer. Every shape is
 * deterministic for its geometry, so a scene paints the same wobble on every
 * render, in tests, and after a refresh — the hand-drawn look without a
 * random redraw each time React re-renders.
 */

type Rng = () => number;

/** mulberry32: tiny, fast, good enough for pencil jitter. */
function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable seed from the numbers that describe a shape. */
function seedOf(...parts: number[]): number {
  let h = 2166136261;
  for (const part of parts) {
    h ^= Math.round(part * 10);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const jitter = (r: Rng, amount: number) => (r() - 0.5) * 2 * amount;
const n = (value: number) => Math.round(value * 10) / 10;

type Point = readonly [number, number];

/** Smooth path through points: quadratic segments that meet at midpoints. */
function smoothThrough(points: readonly Point[], closed = false): string {
  if (points.length < 2) return '';
  const first = points[0]!;
  if (points.length === 2) {
    const last = points[1]!;
    return `M${n(first[0])} ${n(first[1])}L${n(last[0])} ${n(last[1])}`;
  }
  let d = `M${n(first[0])} ${n(first[1])}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i]!;
    const next = points[i + 1]!;
    d += `Q${n(p[0])} ${n(p[1])} ${n((p[0] + next[0]) / 2)} ${n((p[1] + next[1]) / 2)}`;
  }
  const last = points[points.length - 1]!;
  d += `L${n(last[0])} ${n(last[1])}`;
  return closed ? `${d}Z` : d;
}

/** A pencil line: slightly bowed, with a little overshoot at both ends. */
export function roughLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed = seedOf(x1, y1, x2, y2),
): string {
  const r = rng(seed);
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const bow = Math.min(3, length / 40);
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const over = Math.min(2.5, length / 30);
  const sx = x1 - ux * over * r() + jitter(r, 0.8);
  const sy = y1 - uy * over * r() + jitter(r, 0.8);
  const ex = x2 + ux * over * r() + jitter(r, 0.8);
  const ey = y2 + uy * over * r() + jitter(r, 0.8);
  const mx = (sx + ex) / 2 - uy * jitter(r, bow);
  const my = (sy + ey) / 2 + ux * jitter(r, bow);
  return `M${n(sx)} ${n(sy)}Q${n(mx)} ${n(my)} ${n(ex)} ${n(ey)}`;
}

/** Four bowed strokes with crossing corners, like a quick box on paper. */
export function roughRect(
  x: number,
  y: number,
  w: number,
  h: number,
  seed = seedOf(x, y, w, h),
): string {
  const r = rng(seed);
  const k = () => jitter(r, 1.4);
  const corners: Point[] = [
    [x + k(), y + k()],
    [x + w + k(), y + k()],
    [x + w + k(), y + h + k()],
    [x + k(), y + h + k()],
  ];
  return corners
    .map((corner, index) => {
      const next = corners[(index + 1) % 4]!;
      return roughLine(corner[0], corner[1], next[0], next[1], seed + index * 97);
    })
    .join('');
}

/** A rounded box drawn in one loop that overlaps itself where it closes. */
export function roughRoundRect(
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 8,
  seed = seedOf(x, y, w, h, radius),
): string {
  const r = rng(seed);
  const k = () => jitter(r, 1.1);
  const rr = Math.min(radius, w / 2, h / 2);
  const points: Point[] = [
    [x + rr + k(), y + k()],
    [x + w - rr + k(), y + k()],
    [x + w + k(), y + k()],
    [x + w + k(), y + rr + k()],
    [x + w + k(), y + h - rr + k()],
    [x + w + k(), y + h + k()],
    [x + w - rr + k(), y + h + k()],
    [x + rr + k(), y + h + k()],
    [x + k(), y + h + k()],
    [x + k(), y + h - rr + k()],
    [x + k(), y + rr + k()],
    [x + k(), y + k()],
    [x + rr + 6 + k(), y + k() - 0.6],
  ];
  return smoothThrough(points);
}

/** Wobbly ellipse that goes round a bit more than once, like a pencil ring. */
export function roughEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed = seedOf(cx, cy, rx, ry),
): string {
  const r = rng(seed);
  const start = r() * Math.PI * 2;
  const steps = 16;
  const sweep = Math.PI * 2 * 1.12;
  const drift = jitter(r, Math.min(rx, ry) * 0.08);
  const points: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const angle = start + sweep * t;
    const wobble = 1 + jitter(r, 0.045);
    points.push([
      cx + drift * t + Math.cos(angle) * rx * wobble,
      cy - drift * t * 0.6 + Math.sin(angle) * ry * wobble,
    ]);
  }
  return smoothThrough(points);
}

/**
 * Coloured-pencil fill: 45° strokes clipped to the box, joined end to end so
 * the pencil never lifts — the way you'd colour a shape in by hand.
 */
export function hatch(
  x: number,
  y: number,
  w: number,
  h: number,
  gap = 6,
  seed = seedOf(x, y, w, h, gap),
): string {
  const r = rng(seed);
  const points: Point[] = [];
  let flip = false;
  for (let t = gap * 0.5; t < w + h; t += gap) {
    const s0 = Math.max(0, t - w);
    const s1 = Math.min(h, t);
    const a: Point = [x + t - s0 + jitter(r, 0.9), y + s0 + jitter(r, 0.9)];
    const b: Point = [x + t - s1 + jitter(r, 0.9), y + s1 + jitter(r, 0.9)];
    if (flip) points.push(b, a);
    else points.push(a, b);
    flip = !flip;
  }
  if (points.length === 0) return '';
  return `M${points.map(([px, py]) => `${n(px)} ${n(py)}`).join('L')}`;
}

/** Tight back-and-forth scribble used to cross out an old number. */
export function scribbleOut(
  x: number,
  y: number,
  w: number,
  h: number,
  seed = seedOf(x, y, w, h, 7),
): string {
  const r = rng(seed);
  const turns = 5;
  let d = `M${n(x + jitter(r, 1))} ${n(y + h * 0.7)}`;
  for (let i = 1; i <= turns; i += 1) {
    const t = i / turns;
    const px = x + w * t;
    const py = i % 2 ? y + h * 0.15 + jitter(r, 1.5) : y + h * 0.85 + jitter(r, 1.5);
    d += `L${n(px + jitter(r, 1))} ${n(py)}`;
  }
  return d;
}

/** Curved arrow shaft from one point to another, bulging by `lift`. */
export function arcPath(x1: number, y1: number, x2: number, y2: number, lift: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - lift;
  return `M${n(x1)} ${n(y1)}Q${n(mx)} ${n(my)} ${n(x2)} ${n(y2)}`;
}

/** Two-stroke arrowhead at (tx, ty), pointing away from (fx, fy). */
export function arrowHead(tx: number, ty: number, fx: number, fy: number, size = 10): string {
  const angle = Math.atan2(ty - fy, tx - fx);
  const spread = 0.5;
  const ax = tx - size * Math.cos(angle - spread);
  const ay = ty - size * Math.sin(angle - spread);
  const bx = tx - size * Math.cos(angle + spread);
  const by = ty - size * Math.sin(angle + spread);
  return `M${n(ax)} ${n(ay)}L${n(tx)} ${n(ty)}L${n(bx)} ${n(by)}`;
}

/** Five-point doodle star, slightly uneven. */
export function roughStar(cx: number, cy: number, radius: number, seed = seedOf(cx, cy, radius)) {
  const r = rng(seed);
  const points: Point[] = [];
  for (let i = 0; i <= 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = (i % 2 === 0 ? radius : radius * 0.45) * (1 + jitter(r, 0.06));
    points.push([cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach]);
  }
  return `M${points.map(([px, py]) => `${n(px)} ${n(py)}`).join('L')}Z`;
}
