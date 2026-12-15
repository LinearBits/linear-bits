/**
 * Where furniture can go when it is NOT against a wall.
 *
 * `wallPlan.ts` answers one question — which stretches of plaster are free —
 * and every helper it exports is wall-relative. That is why a census of the
 * twelve kits found 233 of the hall's 244 props within touching distance of a
 * wall, 269 of 361 in the conservatory, 301 of 411 in the kitchen. Rooms came
 * out furnished and hollow: a ring of joinery around a void, with nothing
 * between the camera and the far wall for the eye to measure depth against.
 *
 * With a 5 x 5.5 m bay, a 1.84 m anchor square in the middle and furniture
 * standing ~0.3 m off the plaster, there is a band of clear floor roughly 0.6 m
 * wide running right around every room that nothing has ever occupied — and it
 * is exactly the band a viewer standing in the doorway looks across. This
 * module is the API for that band, plus the volume over the occupant's head,
 * which the height census found just as empty.
 *
 * Everything here is pure and deterministic. Callers seed from `room.locusId`
 * the same way they do for `wallPlan`, so two mounts of one room agree.
 */

import type { RoomPlacement } from './types';
import { seededUnit } from './materials';
import type { Run, Side } from './wallPlan';
import { audienceSide, endCorner, wallDistance, wallHalf } from './wallPlan';

/**
 * Half-width of the square at the room centre that belongs to the anchor.
 *
 * The plinth is 1.22 m across its base and the exhibit standing on it may reach
 * 1.9 m now that it shows above full scale; 0.92 keeps the band of clear floor
 * around it in the same proportion the 3.7 m rooms had.
 */
export const ANCHOR_HALF = 0.92;

/** How far a doorway keeps its walking line clear of furniture. */
const WALKWAY_DEPTH = 0.92;

type FloorSpot = {
  x: number;
  z: number;
  /**
   * Half-side of the largest SQUARE that fits here without touching a wall, the
   * anchor square or a doorway's walking line.
   *
   * A square rather than the true per-axis fit, because every caller wants to
   * ask "does my thing go here" about a thing that may be rotated, and a number
   * that is honest whichever way the prop faces is worth more than a tighter
   * one that stops being true the moment somebody turns it.
   */
  clearance: number;
};

type FreeFloorOptions = {
  /** Half-width of the centre square to keep clear. Defaults to `ANCHOR_HALF`. */
  anchorHalf?: number;
  /** How far off the finished wall face the band starts. */
  standoff?: number;
  /** How far into the room a doorway's walking line stays clear. */
  walkway?: number;
  /** Ignore spots tighter than this; there is no point returning a place nothing fits. */
  minClearance?: number;
};

/** Obstacle rectangles a free-floor spot has to stay outside of. */
type Blocker = { x: number; z: number; halfX: number; halfZ: number };

/**
 * Largest half-side of a square centred at (x, z) that stays clear of a
 * blocker. Negative when the point is inside the blocker itself.
 */
function marginTo(x: number, z: number, blocker: Blocker): number {
  return Math.max(Math.abs(x - blocker.x) - blocker.halfX, Math.abs(z - blocker.z) - blocker.halfZ);
}

/**
 * The strip of floor a doorway needs left empty.
 *
 * Wider than the opening by a shoulder either side, because the thing being
 * protected is not the door swing but the sightline: a chair placed on the
 * centreline of a doorway is the first thing a viewer meets, and it reads as a
 * mistake even when it technically clears the frame.
 */
function walkways(room: RoomPlacement, depth: number): Blocker[] {
  return room.doorways.map((door) => {
    const alongX = door.side === 'north' || door.side === 'south';
    const face = wallDistance(room, door.side);
    const sign = door.side === 'south' || door.side === 'east' ? 1 : -1;
    // Centre of a rectangle that starts at the wall face and runs `depth` in.
    const inward = sign * (face - depth / 2);
    const half = door.width / 2 + 0.16;
    return alongX
      ? { x: door.offset, z: inward, halfX: half, halfZ: depth / 2 }
      : { x: inward, z: door.offset, halfX: depth / 2, halfZ: half };
  });
}

/** How finely the band is sampled. Odd so the room's own centreline is hit. */
const SAMPLES = 11;

/**
 * Sample coordinates along one axis.
 *
 * A uniform grid alone is not good enough here, and the reason is specific: the
 * clear floor in these rooms is an ANNULUS about 0.6 m wide between the anchor
 * square and the furniture standing off the plaster, and the widest point of an
 * annulus is a line, not an area. An 11-step grid across a 2.7 m room steps by
 * 0.27 m, so it can miss that line by half a step and report the band as too
 * tight for a piece that fits it comfortably — which is exactly what it did:
 * the first gallery centrepiece silently never rendered.
 *
 * So the midline is sampled explicitly, on both sides, alongside the grid.
 */
function axisSamples(half: number, anchorHalf: number): number[] {
  const values: number[] = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    values.push(-half + (2 * half * index) / (SAMPLES - 1));
  }
  if (half > anchorHalf) {
    const mid = (anchorHalf + half) / 2;
    values.push(-mid, mid);
  }
  return values;
}

/**
 * Every place on the open floor something could stand, best first.
 *
 * Sampled rather than solved analytically: the usable region is a rectangle
 * with a square and up to four strips punched out of it, and the callers all
 * want "somewhere roomy, deterministically chosen" rather than the optimum.
 * Sampling gives that in ten lines and never returns a spot that is not really
 * clear. See `axisSamples` for why the grid alone is not enough.
 */
function freeFloor(room: RoomPlacement, options: FreeFloorOptions = {}): FloorSpot[] {
  const anchorHalf = options.anchorHalf ?? ANCHOR_HALF;
  const standoff = options.standoff ?? 0.3;
  const minClearance = options.minClearance ?? 0.16;

  const halfX = Math.max(0, wallDistance(room, 'west') - standoff);
  const halfZ = Math.max(0, wallDistance(room, 'north') - standoff);
  if (halfX <= minClearance || halfZ <= minClearance) return [];

  const blockers: Blocker[] = [
    { x: 0, z: 0, halfX: anchorHalf, halfZ: anchorHalf },
    ...walkways(room, options.walkway ?? WALKWAY_DEPTH),
  ];

  const spots: FloorSpot[] = [];
  const xs = axisSamples(halfX, anchorHalf);
  const zs = axisSamples(halfZ, anchorHalf);
  for (const x of xs) {
    for (const z of zs) {
      let clearance = Math.min(halfX - Math.abs(x), halfZ - Math.abs(z));
      for (const blocker of blockers) clearance = Math.min(clearance, marginTo(x, z, blocker));
      if (clearance >= minClearance) spots.push({ x, z, clearance });
    }
  }

  // Roomiest first, then a stable geometric tiebreak so the order never depends
  // on the sampling loop's incidental ordering.
  return spots.sort(
    (left, right) => right.clearance - left.clearance || left.x - right.x || left.z - right.z,
  );
}

/**
 * The floor between the interior cameras and the anchor.
 *
 * Both cameras stand at `audienceSide` and look straight at the plinth, so a
 * piece stood on this strip is the first thing in the lens and squarely in
 * front of the exhibit — the gallery's centrepiece landed on it in three
 * rooms, its bronze in front of the anchor. `island` keeps off it; `overhead`
 * need not, since a fixture hung over head height is above that sightline.
 */
function sightline(room: RoomPlacement, anchorHalf: number): Blocker {
  const side = audienceSide(room);
  const depth = Math.max(0, wallDistance(room, side) - anchorHalf);
  const inward = (side === 'south' || side === 'east' ? 1 : -1) * (anchorHalf + depth / 2);
  return side === 'north' || side === 'south'
    ? { x: 0, z: inward, halfX: anchorHalf, halfZ: depth / 2 }
    : { x: inward, z: 0, halfX: depth / 2, halfZ: anchorHalf };
}

export type Footprint = { width: number; depth: number };

export type IslandOptions = FreeFloorOptions & {
  /** How many of the roomiest spots the seed chooses between. */
  choices?: number;
};

/**
 * One deterministic place for a free-standing piece, or null when the room has
 * no floor left for it.
 *
 * Returning null rather than a clamped fallback is the point: a kit that gets
 * null skips the prop, and a room that is genuinely too tight stays legible
 * instead of growing a table jammed into a doorway.
 */
export function island(
  room: RoomPlacement,
  footprint: Footprint,
  seed: string,
  salt = 0,
  options: IslandOptions = {},
): { x: number; z: number } | null {
  const need = Math.max(footprint.width, footprint.depth) / 2;
  const clear = sightline(room, options.anchorHalf ?? ANCHOR_HALF);
  const roomy = freeFloor(room, options).filter(
    (spot) => spot.clearance >= need && marginTo(spot.x, spot.z, clear) >= need,
  );
  if (roomy.length === 0) return null;
  const pool = roomy.slice(0, Math.max(1, Math.min(options.choices ?? 6, roomy.length)));
  const pick = pool[Math.floor(seededUnit(seed, salt) * pool.length) % pool.length]!;
  return { x: pick.x, z: pick.z };
}

export type OverheadMount = {
  x: number;
  z: number;
  /** The ceiling plane, so a rose can be drawn flush against it. */
  ceiling: number;
  /** Cord length below the ceiling. */
  drop: number;
  /** Where the fixture head hangs — `ceiling - drop`. */
  y: number;
};

export type OverheadOptions = FreeFloorOptions & {
  /** Clear height to leave under the fixture. */
  headroom?: number;
  /** Longest cord, whatever the ceiling allows. */
  maxDrop?: number;
  choices?: number;
};

/**
 * A ceiling mount for a pendant, lantern or hanging rack.
 *
 * The drop is derived from the room's own height rather than authored, so the
 * same fixture hangs correctly under the cabin's 2.42 m ceiling and the city's
 * 2.7 m one — the trick `store.tsx` worked out by hand for its two bulbs, made
 * available to the other eleven kits.
 *
 * The mount is deliberately NOT the room centre. That square belongs to the
 * anchor, whose exhibit may stand 1.4 m off the plinth, so a pendant over the
 * middle either intersects the thing the room exists to show or has to hang so
 * short it stops reading as hung.
 */
export function overhead(
  room: RoomPlacement,
  seed: string,
  salt = 0,
  options: OverheadOptions = {},
): OverheadMount {
  const ceiling = room.size.height;
  const headroom = options.headroom ?? 1.98;
  const drop = Math.min(options.maxDrop ?? 0.6, Math.max(0.14, ceiling - headroom));

  // A pendant needs less floor under it than a table does, so the search runs
  // with a tighter standoff than `freeFloor`'s default and settles for a
  // narrower spot; only if even that fails does it fall back to a corner-ward
  // offset, which is always inside the bay.
  const spots = freeFloor(room, {
    standoff: 0.42,
    minClearance: 0.2,
    ...options,
  });
  if (spots.length === 0) {
    const fallbackX = Math.max(0, wallDistance(room, 'west') - 0.9);
    return { x: fallbackX * 0.6, z: 0, ceiling, drop, y: ceiling - drop };
  }
  const pool = spots.slice(0, Math.max(1, Math.min(options.choices ?? 5, spots.length)));
  const pick = pool[Math.floor(seededUnit(seed, salt) * pool.length) % pool.length]!;
  return { x: pick.x, z: pick.z, ceiling, drop, y: ceiling - drop };
}

/* ------------------------------------------------------------------ *
 * Wall-run allocation
 * ------------------------------------------------------------------ */

export type RunAllocator = {
  /**
   * Reserve the corners a piece of the given half-length would reach from a
   * run, or refuse when another piece already owns one of them. Returns true
   * when the run is usable.
   */
  claim(run: Run, halfLength: number): boolean;
  /** The best unused run at least `minLength` long whose corners are still free. */
  take(minLength: number, halfLength: number): Run | undefined;
  /**
   * The reservation state itself, deliberately mutable.
   *
   * Two kits layer a second allocation policy on top of `take` — the
   * conservatory hangs a board over a pocket only if nothing is standing in it,
   * the sleeping room hangs from the far side of an opening — and both of those
   * are decisions about runs and corners already spent. Handing them a private
   * copy would let the two policies disagree, which is the whole failure this
   * module exists to end, so they share the sets.
   */
  used: Set<Run>;
  corners: Set<string>;
};

export type RunAllocatorOptions = {
  /**
   * Spread pieces around the room before doubling up on one wall.
   *
   * Off by default because most kits want the longest run they can get and do
   * not care which wall it is on; the utility room turns it on because a
   * washer, a sink, a table and a rack all on the north wall is not a room.
   */
  preferFreshSides?: boolean;
};

/**
 * The shared allocator five kits had each pasted a private copy of.
 *
 * The policy it encodes is not obvious and is worth stating once: furniture
 * that reaches within 0.44 m of a wall's end effectively OWNS that corner, and
 * two pieces meeting round a corner read as a collision even when their runs
 * never overlapped — so corners are reserved, not just spans. Solid walls are
 * spent before cut-away ones, because a piece on a cutaway side is the piece
 * the dollhouse camera looks straight through.
 */
export function runAllocator(
  room: RoomPlacement,
  runs: readonly Run[],
  options: RunAllocatorOptions = {},
): RunAllocator {
  const used = new Set<Run>();
  const usedSides = new Set<Side>();
  const corners = new Set<string>();

  const claim = (run: Run, halfLength: number): boolean => {
    const half = wallHalf(room, run.side);
    const touched: string[] = [];
    if (run.center - halfLength < -half + 0.44) touched.push(endCorner(run.side, -1));
    if (run.center + halfLength > half - 0.44) touched.push(endCorner(run.side, 1));
    if (touched.some((key) => corners.has(key))) return false;
    for (const key of touched) corners.add(key);
    return true;
  };

  const take = (minLength: number, halfLength: number): Run | undefined => {
    const candidates = runs.filter((run) => !used.has(run) && run.length >= minLength);
    const ordered = options.preferFreshSides
      ? [
          ...candidates.filter((run) => !run.open && !usedSides.has(run.side)),
          ...candidates.filter((run) => !run.open && usedSides.has(run.side)),
          ...candidates.filter((run) => run.open),
        ]
      : [...candidates.filter((run) => !run.open), ...candidates.filter((run) => run.open)];
    for (const run of ordered) {
      if (claim(run, Math.min(halfLength, run.length / 2))) {
        used.add(run);
        usedSides.add(run.side);
        return run;
      }
    }
    return undefined;
  };

  return { claim, take, used, corners };
}
