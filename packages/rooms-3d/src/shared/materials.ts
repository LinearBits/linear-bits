/**
 * The authored room palette.
 *
 * Every surface in the room picks from this palette. Albedo is written for
 * neutral tone mapping, so these hexes stay saturated under the room view.
 * Plaster, trim, and linen stay light; the chromatic swatches carry the colour.
 */

export const PALETTE = {
  // Masonry and plaster
  render: '#d9cbb0',
  renderShade: '#bcae93',
  plaster: '#efe6d4',
  plasterCool: '#e2ddd2',
  trim: '#f8f1dd',
  stone: '#6f6e66',
  stoneLight: '#9a9789',
  brick: '#985b3f',
  gravel: '#8b8271',
  slate: '#37433f',
  slateEdge: '#1e2b28',

  // Timber
  oak: '#a67149',
  oakLight: '#c28f5d',
  oakPale: '#d6af7d',
  walnut: '#75482b',
  walnutDark: '#422b1e',
  ebony: '#241b17',

  // Metal
  brass: '#dda856',
  brassDark: '#a4772a',
  iron: '#3f4643',
  steel: '#8f9691',

  // Soft goods
  linen: '#e7dcc6',
  wool: '#618b76',
  leather: '#945832',

  // Glass and light
  glass: '#81d2d8',
  glassCool: '#a3dbe8',
  lampWarm: '#ffe2ad',
  lampCore: '#fff3d2',
  ember: '#ff9d42',

  // Plants
  foliage: '#43844f',
  foliageDeep: '#2c5c3a',
} as const;

/** Surface finish presets — roughness/metalness pairs that look right together. */
export const FINISH = {
  plaster: { roughness: 0.92, metalness: 0 },
  paintedTrim: { roughness: 0.55, metalness: 0 },
  timber: { roughness: 0.68, metalness: 0.02 },
  polishedTimber: { roughness: 0.38, metalness: 0.04 },
  stone: { roughness: 0.88, metalness: 0 },
  brass: { roughness: 0.24, metalness: 0.86 },
  iron: { roughness: 0.46, metalness: 0.62 },
  fabric: { roughness: 0.96, metalness: 0 },
  ceramic: { roughness: 0.22, metalness: 0.05 },
  glass: { roughness: 0.08, metalness: 0.02 },
} as const;

export type FinishName = keyof typeof FINISH;

/**
 * Deterministic hash → [0, 1). Scene dressing uses this instead of Math.random
 * so a room looks identical on every render and across reloads.
 */
export function seededUnit(seed: string, salt = 0): number {
  let hash = 2166136261 ^ salt;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

/** Deterministic value in [min, max). */
export function seededRange(seed: string, salt: number, min: number, max: number): number {
  return min + seededUnit(seed, salt) * (max - min);
}

/**
 * Deterministic pick from a list.
 *
 * Throws on an empty list rather than widening the return to `T | undefined`:
 * every call site feeds a literal palette of tones or kinds, so an empty list
 * is an authoring mistake, and `undefined` would flow on into a colour or
 * geometry parameter and surface far from the cause.
 */
export function seededPick<T>(seed: string, salt: number, options: readonly T[]): T {
  if (options.length === 0) throw new Error('seededPick: options must not be empty');
  return options[Math.floor(seededUnit(seed, salt) * options.length) % options.length]!;
}

/**
 * Nudges a hex colour's lightness — used for plank and shingle variation.
 *
 * The amount is quantised to a 24-step ladder on purpose. Callers feed this
 * continuous seeded jitter, which would otherwise mint a unique hex — and so a
 * unique material — for every plank, shingle and book spine in the building.
 * Snapping to steps collapses thousands of near-identical tones onto a few
 * dozen shared materials, and no eye can tell a 4% lightness step apart.
 */
export function shade(hex: string, amount: number): string {
  const stepped = Math.round(amount * 24) / 24;
  return shadeExact(hex, stepped);
}

/** The two hex shapes we can expand into three channels: #rgb and #rrggbb. */
const PARSEABLE_HEX = /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Unquantised variant, for the rare case where an exact tone matters. */
function shadeExact(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  // Anything else — a CSS name, a 4- or 5-digit hex, a typo — used to slice out
  // NaN channels and return '#NaNNaNNaN', which three.js renders as fallback
  // white with no console signal. Handing the input back at least keeps the
  // authored colour on screen.
  if (!PARSEABLE_HEX.test(value)) return hex;
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const channels = [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16));
  const shifted = channels.map((channel) => {
    const next = amount >= 0 ? channel + (255 - channel) * amount : channel * (1 + amount);
    return Math.round(Math.max(0, Math.min(255, next)));
  });
  return `#${shifted.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
