/**
 * The "Space" board background: a seeded sky of stars in three depth layers.
 * Far stars drift less than near ones as the camera pans, the field leans away
 * from the pointer, and stars near the pointer brighten and step aside.
 * Pure geometry here; `IdeaBoardStarfield.tsx` draws it.
 */

export interface Star {
  /** Position on a tile the size of the stage, 0–1. */
  x: number;
  y: number;
  /** 0.12 (far) … 0.6 (near): how much the camera and the pointer move it. */
  depth: number;
  radius: number;
  alpha: number;
  /** Twinkle: phase (radians) and speed (radians per second). */
  phase: number;
  speed: number;
  /** Index into the sky's palette. */
  tint: number;
  /** A bright star drawn with a soft halo. */
  glow: boolean;
}

export const STAR_LAYERS = [0.12, 0.3, 0.6] as const;
/** Fraction of the camera's pan a depth-1 star would follow. */
export const STAR_PAN = 0.5;
export const MAX_STARS = 1400;
/** Stage area (px²) per star. */
export const STAR_DENSITY = 1100;
/** Pointer reach (px) for the glow and the nudge. */
export const POINTER_REACH = 160;

/** mulberry32: the same seed gives the same sky, so a resize does not reshuffle it. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Palette weights: mostly white, some warm, some cool, a few gold. */
const TINT_WEIGHTS = [0.62, 0.15, 0.17, 0.06];

export function makeStars(width: number, height: number, seed = 7): Star[] {
  if (!(width > 0) || !(height > 0)) return [];
  const count = Math.min(MAX_STARS, Math.max(40, Math.round((width * height) / STAR_DENSITY)));
  const next = random(seed);
  const stars: Star[] = [];
  for (let i = 0; i < count; i += 1) {
    const layer = next() < 0.55 ? 0 : next() < 0.7 ? 1 : 2;
    const depth = STAR_LAYERS[layer]!;
    let pick = next();
    let tint = 0;
    while (tint < TINT_WEIGHTS.length - 1 && pick > TINT_WEIGHTS[tint]!) {
      pick -= TINT_WEIGHTS[tint]!;
      tint += 1;
    }
    const glow = layer > 0 && next() < 0.1;
    stars.push({
      x: next(),
      y: next(),
      depth,
      radius: (0.55 + layer * 0.4 + next() * 0.55) * (glow ? 1.35 : 1),
      alpha: Math.min(1, 0.5 + next() * 0.45 + layer * 0.1),
      phase: next() * Math.PI * 2,
      speed: 0.6 + next() * 1.8,
      tint,
      glow,
    });
  }
  return stars;
}

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/**
 * Where a star sits on a `width`×`height` stage: its tile spot, carried by the
 * camera (`camX`, `camY`: the board's screen offset) in proportion to its
 * depth, leaned by the pointer, wrapped so the sky never runs out.
 */
export function starPoint(
  star: Star,
  width: number,
  height: number,
  camX: number,
  camY: number,
  leanX = 0,
  leanY = 0,
): { x: number; y: number } {
  return {
    x: wrap(star.x * width + (camX * STAR_PAN + leanX) * star.depth, width),
    y: wrap(star.y * height + (camY * STAR_PAN + leanY) * star.depth, height),
  };
}

/**
 * The pointer's pull on a star `dx`, `dy` away: 0 outside the reach, 1 on top
 * of it, easing out in between.
 */
export function pointerPull(dx: number, dy: number): number {
  const distance = Math.hypot(dx, dy);
  if (distance >= POINTER_REACH) return 0;
  const near = 1 - distance / POINTER_REACH;
  return near * near;
}
