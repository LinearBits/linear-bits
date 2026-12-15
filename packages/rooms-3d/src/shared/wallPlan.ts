/**
 * Where furniture can go.
 *
 * Every kit faces the same problem: a room is a rectangle with doorways, window
 * slots and open cutaway sides punched into its walls, and the furniture has to
 * land on the parts that are left. This module is the single answer to that
 * question — it was previously copy-pasted, in two rival forms, across all
 * twelve kits.
 *
 * It offers two views of the same facts, because kits genuinely want both:
 *
 *   - a PER-WALL summary (`readWalls`, `orderedWalls`, `fitOn`, `runsOn`) for
 *     "give me the best wall for a bookcase, and where on it does it fit";
 *   - a FLAT LIST OF FREE RUNS across every wall (`wallRuns`) for "scatter these
 *     eight things wherever there is room".
 *
 * Both derive from the same `RoomPlacement`, so they never disagree.
 *
 * FRAME CONVENTION — `wallFrame(room, side)` returns a transform where local +x
 * runs along the wall and local +z points INTO the room. Build a piece of
 * furniture facing +z at the origin and it will sit correctly against any wall.
 */

import type { RoomPlacement } from './types';
import type { Side } from '../types';
import type { Vec3 } from './primitives';

export type { Side };

/**
 * How far off the finished wall face furniture sits, to avoid z-fighting.
 *
 * This used to be 0.1 and was measured from the BAY BOUNDARY — which is not the
 * wall face. `RoomShell` builds its plaster up to 0.2 thick inside that
 * boundary, so the plane everything was placed against sat 0.1 deep in the
 * wall. Carcasses are deep enough to survive it; anything flat did not. A
 * gallery of fifteen hung pictures rendered as fifteen pictures inside the
 * plaster, and the room read as bare — which is exactly what it looked like.
 * The face is now derived per room from `room.wallThickness`, and this is what
 * it says it is: a hair of clearance so nothing is coplanar.
 */
export const WALL_INSET = 0.012;

/**
 * Corner margin — how close to the end of a wall a piece may sit.
 *
 * Its own constant because it used to share `WALL_INSET`, and the two only
 * looked like the same number.
 */
export const CORNER_MARGIN = 0.1;

/** Ordered so ties break predictably: back wall first, then sides, then front. */
const SIDES: readonly Side[] = ['north', 'west', 'east', 'south'];

/** Y rotation that turns local +z to face into the room from each wall. */
const SIDE_YAW: Record<Side, number> = {
  north: 0,
  east: -Math.PI / 2,
  south: Math.PI,
  west: Math.PI / 2,
};

/**
 * Re-exported from the layout, not redeclared.
 *
 * There were two of these — one here and one in `layout.ts` — and nothing made
 * them agree. A table this small is exactly the kind that gets edited in one
 * place.
 */
export const OPPOSITE: Record<Side, Side> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

/** True when the wall runs along the x axis (north and south walls). */
function runsAlongX(side: Side): boolean {
  return side === 'north' || side === 'south';
}

/**
 * Distance from the room centre to a wall's finished face — the plaster you
 * would put your hand on, not the bay boundary behind it.
 */
function wallFace(room: RoomPlacement, side: Side): number {
  const across = runsAlongX(side) ? room.size.depth : room.size.width;
  return across / 2 - room.wallThickness;
}

/**
 * The plane furniture backs onto: the wall face, a hair into the room.
 *
 * Five kits each had their own copy of this, all of them measuring from the bay
 * boundary and all of them therefore wrong by a wall's thickness.
 */
export function wallDistance(room: RoomPlacement, side: Side): number {
  return wallFace(room, side) - WALL_INSET;
}

/**
 * Transform for a wall: local +x along it, local +z into the room, origin on
 * the floor at the wall's midpoint, `inset` clear of the finished face.
 */
export function wallFrame(
  room: RoomPlacement,
  side: Side,
  inset = WALL_INSET,
): { position: Vec3; rotationY: number } {
  const halfWidth = wallFace(room, 'west') - inset;
  const halfDepth = wallFace(room, 'north') - inset;
  if (side === 'north') return { position: [0, 0, -halfDepth], rotationY: 0 };
  if (side === 'south') return { position: [0, 0, halfDepth], rotationY: Math.PI };
  if (side === 'west') return { position: [-halfWidth, 0, 0], rotationY: Math.PI / 2 };
  return { position: [halfWidth, 0, 0], rotationY: -Math.PI / 2 };
}

/* ------------------------------------------------------------------ *
 * Per-wall summary
 * ------------------------------------------------------------------ */

export type Wall = {
  side: Side;
  yaw: number;
  /** Distance from room centre to the wall face furniture sits against. */
  back: number;
  /** Half the wall's length. */
  half: number;
  /** Half-width of the doorway blocking the middle, or 0 when there is none. */
  door: number;
  /** Half-width of the window blocking the middle, or 0 when there is none. */
  glass: number;
  /** Sill height; anything shorter than this can pass under the window. */
  sill: number;
  /** True when this side is cut away for the dollhouse view. */
  open: boolean;
};

function readWalls(room: RoomPlacement): Wall[] {
  return (['north', 'east', 'south', 'west'] as Side[]).map((side) => {
    const alongX = runsAlongX(side);
    const door = room.doorways.find((entry) => entry.side === side);
    const glazing = room.windows.find((entry) => entry.side === side);
    return {
      side,
      yaw: SIDE_YAW[side],
      back: wallDistance(room, side),
      half: (alongX ? room.size.width : room.size.depth) / 2,
      door: door ? door.width / 2 + 0.18 : 0,
      glass: glazing ? glazing.width / 2 + 0.12 : 0,
      sill: glazing ? glazing.sill : Number.POSITIVE_INFINITY,
      open: room.openSides.includes(side),
    };
  });
}

/**
 * Walls best-first: unpierced and solid before doored, glazed or cut away.
 *
 * The wall the doorway camera looks through is not offered at all (see
 * `viewingSide`), so a room with a cut-away side hands its kit three walls.
 * Scoring it low was not enough: a cut-away wall with no doorway in it scores
 * BELOW three walls that have one, so it came out first, and the hall's
 * console, the lounge's sofa and the kitchen's counter stood with their backs
 * to the lens.
 */
export function orderedWalls(room: RoomPlacement): [Wall, Wall, Wall, ...Wall[]] {
  const viewed = viewingSide(room);
  const cost = (wall: Wall) =>
    (wall.door > 0 ? 4 : 0) + (wall.glass > 0 ? 2 : 0) + (wall.open ? 1 : 0);
  const walls = readWalls(room)
    .filter((wall) => wall.side !== viewed)
    .sort((left, right) => cost(left) - cost(right) || right.half - left.half);
  if (walls.length < 3) throw new Error(`Room ${room.locusId} has fewer than three usable walls`);
  return walls as [Wall, Wall, Wall, ...Wall[]];
}

/** Half-width of the obstruction in the middle of a wall, at a given height. */
export function blockedHalf(wall: Wall, height: number): number {
  return Math.max(wall.door, height > wall.sill ? wall.glass : 0);
}

/** Keeps a wide piece from pushing through the wall at the end of its run. */
export function clampX(wall: Wall, x: number, halfExtent: number): number {
  const limit = Math.max(0, wall.half - CORNER_MARGIN - halfExtent);
  return Math.max(-limit, Math.min(limit, x));
}

/**
 * The clear run on one side of a wall's obstruction, in direction `dir`.
 *
 * The span used to be floored at 0.34 so that a caller always got something
 * placeable back. On a wall shorter than its blocker plus that floor the
 * "something" ran straight through the corner and out of the room, which is a
 * worse answer than none: a run is only ever as long as the wall it names, and
 * a wall with no room left answers with a zero-width run the caller can skip.
 */
export function fitOn(
  wall: Wall,
  height: number,
  dir: 1 | -1,
  ideal: number,
): { x: number; width: number } {
  const blocked = blockedHalf(wall, height);
  if (blocked < 0.02) return { x: 0, width: Math.max(0, Math.min(ideal, wall.half * 2 - 0.16)) };
  const width = Math.max(0, Math.min(ideal, wall.half - blocked - 0.04));
  // Past the blocker with a 0.02 gap, but never past the corner — on a wall
  // with nothing left the run collapses onto the wall end rather than beyond it.
  const near = Math.min(blocked + 0.02, wall.half - width);
  return { x: dir * (near + width / 2), width };
}

/** Every clear run on a wall at a given height — one when clear, two when pierced. */
export function runsOn(wall: Wall, height: number, ideal: number): { x: number; width: number }[] {
  const blocked = blockedHalf(wall, height);
  if (blocked < 0.02) return [{ x: 0, width: Math.max(0, Math.min(ideal, wall.half * 2 - 0.14)) }];
  const span = wall.half - blocked - 0.04;
  if (span < 0.36) return [];
  const width = Math.min(ideal, span);
  return [
    { x: -(blocked + width / 2 + 0.02), width },
    { x: blocked + width / 2 + 0.02, width },
  ];
}

/** Two units sharing one wall: either end of a clear wall, or either side of its opening. */
export function splitOn(
  wall: Wall,
  height: number,
  idealLeft: number,
  idealRight: number,
): [{ x: number; width: number }, { x: number; width: number }] {
  const blocked = blockedHalf(wall, height);
  if (blocked < 0.02) {
    const run = wall.half - 0.06;
    const left = Math.min(idealLeft, run);
    const right = Math.min(idealRight, run);
    return [
      { x: -(wall.half - 0.06) + left / 2, width: left },
      { x: wall.half - 0.06 - right / 2, width: right },
    ];
  }
  const span = Math.max(0.34, wall.half - blocked - 0.04);
  const left = Math.min(idealLeft, span);
  const right = Math.min(idealRight, span);
  return [
    { x: -(blocked + left / 2 + 0.02), width: left },
    { x: blocked + right / 2 + 0.02, width: right },
  ];
}

/* ------------------------------------------------------------------ *
 * Free runs across every wall
 * ------------------------------------------------------------------ */

/** Which wall we prefer to enter a room through, best first. */
const ENTRY_PREFERENCE: readonly Side[] = ['south', 'east', 'west', 'north'];

/**
 * The wall a viewer walking in through a door has at their back.
 *
 * A real doorway wins; failing that a cutaway side, which the dollhouse camera
 * already looks through; failing that any exterior wall. The cameras, the
 * anchor and the method board follow `audienceSide` instead, which puts a
 * cut-away wall first; this is for what belongs by a door.
 */
function interiorEntrySide(room: RoomPlacement): Side {
  const doorway = ENTRY_PREFERENCE.find((side) =>
    room.doorways.some((candidate) => candidate.side === side),
  );
  if (doorway) return doorway;
  const open = ENTRY_PREFERENCE.find((side) => room.openSides.includes(side));
  if (open) return open;
  return ENTRY_PREFERENCE.find((side) => room.exteriorSides.includes(side)) ?? 'south';
}

/**
 * The side the interior cameras look in from, and so the side a room is set
 * out to face: its cut-away wall when it has one, its entry doorway otherwise.
 *
 * The anchor turns to face it, the method board hangs opposite it and the 360°
 * view stands just inside it. Those used to key on `interiorEntrySide` while
 * the doorway camera keyed on the cut-away wall, and in every room that has
 * one the two are at right angles — so the doorway view met each anchor
 * edge-on: the precinct showed the back of its door, the hash-map room a brown
 * slab with Harry hidden behind it.
 */
export function audienceSide(room: RoomPlacement): Side {
  return viewingSide(room) ?? interiorEntrySide(room);
}

/** Outward normal of each wall on the XZ plane (+x east, +z south). */
const OUTWARD: Record<Side, readonly [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

/**
 * Which end of a wall — +1 or -1 along its own x, the axis `wallFrame` lays
 * out along — lies further from the cameras.
 *
 * A piece stood at the near end of a side wall is in the foreground of every
 * interior view. On the wall the cameras face, or the one at their back, both
 * ends are equally far and the answer is +1, where such pieces always stood.
 */
export function farEnd(room: RoomPlacement, wall: { yaw: number }): 1 | -1 {
  return nearEnd(room, wall) === 1 ? -1 : 1;
}

/**
 * The end of a wall — +1 or -1 along its own x — that runs toward the
 * cameras, or null when the wall runs across their view and both ends are
 * as near as each other.
 */
export function nearEnd(room: RoomPlacement, wall: { yaw: number }): 1 | -1 | null {
  const [ox, oz] = OUTWARD[audienceSide(room)];
  // Local +x of a wall turned by `yaw` runs along (cos yaw, -sin yaw).
  const toward = Math.cos(wall.yaw) * ox - Math.sin(wall.yaw) * oz;
  if (Math.abs(toward) < 1e-6) return null;
  return toward > 0 ? 1 : -1;
}

/**
 * The wall the doorway camera looks in THROUGH, or null when the room has no
 * cut-away side and that camera stands in a real doorway instead.
 *
 * This is the room's fourth wall. `RoomShell` leaves it unbuilt in the doorway
 * view and `PalaceCamera` stands outside it, so anything stood or hung against
 * it is the first thing in the lens — seen from behind, between the viewer and
 * the anchor. `orderedWalls` and `wallRuns` leave it out, which is what keeps
 * every kit off it, and the shell and the camera both read it here so the
 * three can never disagree about which wall that is.
 */
function viewingSide(room: RoomPlacement): Side | null {
  return ENTRY_PREFERENCE.find((side) => room.openSides.includes(side)) ?? null;
}

/** Half the usable length of a wall, inside the corner margin. */
export function wallHalf(room: RoomPlacement, side: Side): number {
  return (runsAlongX(side) ? room.size.width : room.size.depth) / 2 - 0.14;
}

/**
 * Stable key for the corner a wall run ends at, so two runs meeting at the same
 * corner can agree that it is taken and only one of them fills it.
 */
export function endCorner(side: Side, end: number): string {
  if (side === 'north') return `${end},-1`;
  if (side === 'south') return `${-end},1`;
  if (side === 'west') return `-1,${-end}`;
  return `1,${end}`;
}

export type Run = {
  side: Side;
  /** Centre of the run, measured along the wall from its midpoint. */
  center: number;
  length: number;
  open: boolean;
};

/**
 * Every stretch of wall not blocked by a doorway — or, above sill height, by a
 * window — sorted best-first: solid walls before cut-away ones, then longest.
 */
export function wallRuns(room: RoomPlacement, height: number, minLength = 0.44): Run[] {
  const runs: Run[] = [];
  // The doorway camera's wall has no runs to give — see `viewingSide`.
  const viewed = viewingSide(room);
  for (const side of SIDES) {
    if (side === viewed) continue;
    const span = runsAlongX(side) ? room.size.width : room.size.depth;
    const half = span / 2 - 0.14;
    const blockers = [
      ...room.doorways
        .filter((door) => door.side === side)
        .map((door) => ({
          from: door.offset - door.width / 2 - 0.08,
          to: door.offset + door.width / 2 + 0.08,
        })),
      ...(height > 0.9
        ? room.windows
            .filter((slot) => slot.side === side)
            .map((slot) => ({
              from: slot.offset - slot.width / 2 - 0.06,
              to: slot.offset + slot.width / 2 + 0.06,
            }))
        : []),
    ].sort((left, right) => left.from - right.from);

    const open = room.openSides.includes(side);
    let cursor = -half;
    for (const blocker of blockers) {
      const stop = Math.min(blocker.from, half);
      if (stop - cursor >= minLength) {
        runs.push({ side, center: (cursor + stop) / 2, length: stop - cursor, open });
      }
      cursor = Math.max(cursor, blocker.to);
    }
    if (half - cursor >= minLength) {
      runs.push({ side, center: (cursor + half) / 2, length: half - cursor, open });
    }
  }
  // Of two runs as long as each other, the one further from the cameras goes
  // first. The big pieces are taken first, and at the near end of a side wall
  // they stood in the foreground of every interior view — the bedroom's bed
  // lay right across the doorway shot.
  const outward = OUTWARD[audienceSide(room)];
  const nearness = (run: Run) => {
    const frame = wallFrame(room, run.side);
    const x = frame.position[0] + Math.cos(frame.rotationY) * run.center;
    const z = frame.position[2] - Math.sin(frame.rotationY) * run.center;
    return x * outward[0] + z * outward[1];
  };
  const nearer = (left: Run, right: Run) => {
    const gap = nearness(left) - nearness(right);
    return Math.abs(gap) > 1e-6 ? gap : 0;
  };
  return runs.sort(
    (left, right) =>
      Number(left.open) - Number(right.open) ||
      right.length - left.length ||
      nearer(left, right) ||
      left.center - right.center ||
      SIDES.indexOf(left.side) - SIDES.indexOf(right.side),
  );
}
