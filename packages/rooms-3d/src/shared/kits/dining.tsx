/**
 * Dining kit — the room that gets laid for supper.
 *
 * The anchor plinth stands in the middle of every room, so the table takes the
 * head of the room against its best wall with chairs tucked in around three
 * sides: the plinth reads as the seat at the head of the table. A pendant hangs
 * over it (geometry only — the scene owns the lighting), and the sideboard
 * carries the decanter.
 *
 * The two walls that are neither of those get the fittings a dining room hangs
 * rather than stands: an overmantel mirror in the bare band over the sideboard,
 * a longcase clock on the last wall, and the bell pull you tug for the next
 * course beside it.
 *
 * Furniture here is joined, not blocked out: the table has an apron and tapered
 * legs, chairs have stiles, a top rail and a shaped splat, the candelabra has
 * drip pans, and every place setting is a rimmed plate, a stemmed glass and
 * real cutlery.
 */

import type { RoomPlacement, KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { PALETTE, seededRange, shade } from '../materials';
import { Box, Picture, Rug, Sphere } from '../primitives';
import {
  OPPOSITE,
  CORNER_MARGIN,
  blockedHalf,
  clampX,
  fitOn,
  orderedWalls,
  runsOn,
  type Wall,
} from '../wallPlan';
import { TABLE_TOP, DiningTable, Chair } from './dining/tableAndSeating';
import { Candelabra, TablePlate, PlaceSetting, Sideboard } from './dining/tablewareAndSideboard';
import { Pendant, Overmantel, LongcaseClock, BellPull } from './dining/fixtures';

/* ------------------------------------------------------------------ *
 * Wall solver — see ./wallPlan. Only the wall ranking is kit-specific.
 * ------------------------------------------------------------------ */

/**
 * Where something hung high goes on a wall whose lower half is already
 * furnished: over the piece when the wall is clear at that height, shifted to
 * the near edge of the opening when a window is in the way, and nowhere at all
 * when neither leaves room. A mirror hung across the glazing is worse than no
 * mirror, and the runs the sideboard is fitted to are measured at waist height,
 * where a window above its sill does not block anything.
 */
function hangAbove(wall: Wall, height: number, x: number, half: number): number | null {
  const blocked = blockedHalf(wall, height);
  if (blocked < 0.02) return clampX(wall, x, half);
  const clear = Math.max(Math.abs(x), blocked + half + 0.03);
  return clear > wall.half - CORNER_MARGIN - half ? null : (x < 0 ? -1 : 1) * clear;
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: PALETTE.render,
  wainscot: PALETTE.walnut,
  ceiling: PALETTE.trim,
  grain: 'z',
};

/**
 * Where the table stands on its wall, and how deep it is.
 *
 * Factored out because two callers need it and they need it in different
 * spaces: the Kit draws the table inside a group rotated onto `main`, so these
 * numbers are wall-local there, while `lights` has to declare the pendant's
 * emitter in room-local space. One function computing it once is what stops the
 * light from drifting off the table the next time the table is resized.
 */
function tablePlan(room: RoomPlacement): {
  wall: Wall;
  x: number;
  width: number;
  depth: number;
  z: number;
} {
  const wall = orderedWalls(room)[0];
  const fitted = fitOn(wall, 0.8, -1, Math.min(2.24, wall.half * 1.12));
  const depth = Math.max(0.72, Math.min(1.08, wall.back - 0.72));
  return { wall, x: fitted.x, width: fitted.width, depth, z: -wall.back + 0.09 + depth / 2 };
}

/** The same point, turned out of its wall's frame into the room's. */
function tableCentre(room: RoomPlacement): { x: number; z: number } {
  const plan = tablePlan(room);
  const cos = Math.cos(plan.wall.yaw);
  const sin = Math.sin(plan.wall.yaw);
  return { x: plan.x * cos + plan.z * sin, z: -plan.x * sin + plan.z * cos };
}

/** Height the pendant's bulb hangs at — the shade line, less the lamp's drop. */
const PENDANT_BULB = 1.72 - 0.17;

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const high = detail === 'high';
  const ordered = orderedWalls(room);
  const main = ordered[0];
  // The sideboard takes the far wall so it never fouls the chairs at the ends.
  const boardWall = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  // No `other` in a room with a cut-away side — see `orderedWalls`.
  const [spare, other = null] = ordered.filter((wall) => wall !== main && wall !== boardWall);
  if (!spare) return null;

  // The table is sized to the wall it heads, not to a fixed 1.74m: on a 3.7m
  // wall that left more than a metre of bare floor at each end of it.
  const { depth: tableDepth, z: tableZ, ...table } = tablePlan(room);
  const front = tableZ + tableDepth / 2;
  const boardRuns = runsOn(boardWall, 0.95, Math.min(1.86, boardWall.half * 1.0));
  const board = boardRuns[0] ?? fitOn(boardWall, 0.95, -1, 1.2);
  const art = fitOn(spare, 1.8, 1, Math.min(0.86, spare.half * 0.44));
  // On an unpierced wall both fits land on centre, so hand-separate them along
  // the wall's own length rather than at a fixed 0.62m.
  const artX = Math.abs(art.x) < 0.02 ? -spare.half * 0.4 : art.x;
  const rackX = Math.abs(art.x) < 0.02 ? spare.half * 0.42 : -art.x;
  // A top this deep seats two a side; the anchor plinth keeps the head.
  const endOffsets = tableDepth > 0.94 ? [-0.28, 0.28] : [0];
  const seats: { x: number; z: number; yaw: number }[] = [
    { x: table.x - table.width * 0.26, z: front - 0.05, yaw: Math.PI },
    { x: table.x + table.width * 0.26, z: front - 0.05, yaw: Math.PI },
    ...endOffsets.flatMap((dz) => [
      { x: table.x - table.width / 2 - 0.03, z: tableZ + dz, yaw: Math.PI / 2 },
      { x: table.x + table.width / 2 + 0.03, z: tableZ + dz, yaw: -Math.PI / 2 },
    ]),
  ];
  const settings: [number, number][] = [
    [-table.width * 0.26, tableDepth / 2 - 0.18],
    [table.width * 0.26, tableDepth / 2 - 0.18],
    ...endOffsets.flatMap((dz): [number, number][] => [
      [-table.width / 2 + 0.18, dz],
      [table.width / 2 - 0.18, dz],
    ]),
  ];
  // The spare chairs that always stand against a dining room's other wall, and
  // the reason its ends no longer read as bare skirting: either side of the
  // sideboard on a clear wall, or filling the run beyond the doorway.
  const spareChairs: number[] =
    boardRuns.length > 1
      ? (boardRuns[1]!.width > 1.0 ? [-0.27, 0.27] : [0]).map((offset) => boardRuns[1]!.x + offset)
      : board.width / 2 + 0.46 < boardWall.half - 0.26
        ? [-1, 1].map((side) => side * (board.width / 2 + 0.46))
        : [];
  // The last wall used to be the one at the walker's back and carried nothing.
  // The case stops well clear of the ceiling because a dining room gets sloped
  // and vaulted ones too, and both come down to meet the wall head.
  const caseHeight = Math.min(1.98, room.size.height - 0.44);
  const clockRuns = other ? runsOn(other, caseHeight, 0.52) : [];
  const clockRun = clockRuns[0] ?? null;
  // A doored wall hands back two runs and the clock and the bell pull take one
  // each; a clear wall hands back one, so they are separated along it by hand.
  const clockX =
    clockRuns.length > 1 ? clockRuns[0]!.x : other ? clampX(other, -other.half * 0.44, 0.3) : 0;
  const pullX =
    clockRuns.length > 1 ? clockRuns[1]!.x : other ? clampX(other, other.half * 0.46, 0.12) : 0;
  // The mirror clears the decanter on the sideboard below it, which puts its
  // plate at eye height for anyone standing at the sideboard.
  const mirrorWidth = Math.min(1.14, Math.max(0.66, board.width * 0.72));
  const mirrorX = hangAbove(boardWall, 1.92, board.x, mirrorWidth / 2);
  // A rug from the wall the table heads to just short of the plinth.
  const rugBack = -main.back + 0.04;
  const rugFront = Math.min(front + 0.46, -0.58);
  const rugWidth = Math.min(table.width + 1.0, main.half * 2 - 0.34);

  return (
    <group>
      <group rotation={[0, main.yaw, 0]}>
        <Rug
          width={rugWidth}
          depth={rugFront - rugBack}
          color={shade(accent, -0.34)}
          field={shade(PALETTE.walnutDark, 0.14)}
          position={[table.x, 0.016, (rugFront + rugBack) / 2]}
        />
        <group position={[table.x, 0, tableZ]}>
          <DiningTable width={table.width} depth={tableDepth} seed={seed} detail={detail} />
          {/* Runner: two cloth layers, kept clear of the place settings. */}
          <Box
            size={[table.width * 0.56, 0.008, tableDepth * 0.32]}
            position={[0, TABLE_TOP + 0.004, 0]}
            color={shade(accent, -0.4)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[table.width * 0.48, 0.012, tableDepth * 0.24]}
            position={[0, TABLE_TOP + 0.011, 0]}
            color={accent}
            finish="fabric"
            castShadow={false}
          />
          <group position={[0, TABLE_TOP + 0.017, 0]}>
            <Candelabra seed={seed} immersive={immersive} />
          </group>
          {high
            ? settings.map(([x, z], index) => (
                <group key={`setting${index}`} position={[x, TABLE_TOP + 0.002, z]}>
                  <PlaceSetting seed={seed} salt={index * 7} immersive={immersive} />
                </group>
              ))
            : null}
        </group>
        {seats.map((seat, index) => (
          <group key={`chair${index}`} position={[seat.x, 0, seat.z]} rotation={[0, seat.yaw, 0]}>
            <Chair accent={PALETTE.leather} detail={detail} immersive={immersive} />
          </group>
        ))}
        <group position={[table.x, 0, tableZ]}>
          <Pendant
            ceiling={room.size.height}
            drop={room.size.height - 1.72}
            immersive={immersive}
          />
        </group>
      </group>

      <group rotation={[0, boardWall.yaw, 0]}>
        <group position={[board.x, 0, -boardWall.back + 0.25]}>
          <Sideboard width={board.width} seed={seed} detail={detail} immersive={immersive} />
        </group>
        {mirrorX === null ? null : (
          <group position={[mirrorX, 1.52, -boardWall.back + 0.04]}>
            <Overmantel width={mirrorWidth} height={0.74} detail={detail} immersive={immersive} />
          </group>
        )}
        {spareChairs.map((x, index) => (
          <group
            key={`spare${index}`}
            position={[clampX(boardWall, x, 0.26), 0, -boardWall.back + 0.28]}
            rotation={[0, seededRange(seed, 140 + index, -0.06, 0.06), 0]}
          >
            <Chair accent={PALETTE.leather} detail={detail} immersive={immersive} />
          </group>
        ))}
      </group>

      <group rotation={[0, spare.yaw, 0]}>
        <Picture
          width={0.62}
          height={0.48}
          position={[artX, 1.62, -spare.back + 0.04]}
          frame={PALETTE.oak}
          mat={PALETTE.linen}
        >
          <Box
            size={[0.4, 0.26, 0.01]}
            color={shade(PALETTE.foliageDeep, 0.12)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Sphere
            position={[0.08, 0.05, 0.012]}
            radius={0.05}
            segments={8}
            color={shade(accent, 0.1)}
            finish="paintedTrim"
            castShadow={false}
          />
        </Picture>
        {high ? (
          <group position={[rackX, 1.34, -spare.back + 0.12]}>
            {/* Plate rack: a grooved rail with plates standing on edge. */}
            <Box
              size={[0.82, 0.028, 0.11]}
              position={[0, -0.132, 0.01]}
              color={PALETTE.oak}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[0.82, 0.016, 0.018]}
              position={[0, -0.11, 0.046]}
              color={shade(PALETTE.oak, -0.2)}
              finish="timber"
              castShadow={false}
            />
            {[0, 1, 2].map((index) => {
              const radius = seededRange(seed, 90 + index, 0.1, 0.115);
              return (
                <TablePlate
                  key={index}
                  radius={radius}
                  color={shade(PALETTE.trim, seededRange(seed, 96 + index, -0.08, 0.04))}
                  y={0}
                  position={[
                    (index - 1) * 0.25 + seededRange(seed, 102 + index, -0.012, 0.012),
                    -0.118 + radius,
                    0,
                  ]}
                  rotation={[Math.PI / 2 - 0.14, 0, seededRange(seed, 108 + index, -0.06, 0.06)]}
                />
              );
            })}
          </group>
        ) : null}
      </group>

      {clockRun === null || other === null ? null : (
        <group rotation={[0, other.yaw, 0]}>
          {/* The dado rail stands a hand's breadth proud of the plaster, so a
              case tall enough to cross it stands in front of it, not against
              the wall — which is where a real one ends up too. */}
          <group position={[clockX, 0, -other.back + 0.115]}>
            <LongcaseClock
              width={Math.min(0.52, clockRun.width)}
              height={caseHeight}
              detail={detail}
              immersive={immersive}
            />
          </group>
          <group position={[pullX, 0, -other.back + 0.03]}>
            <BellPull
              tape={shade(accent, -0.3)}
              seed={seed}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      )}
    </group>
  );
};

/**
 * The pendant over the table.
 *
 * This room stands three lit candles on the table and hangs a shaded pendant
 * over them, and until now not one of them emitted a photon: the dining kit had
 * no `<pointLight>` at all, so the brightest-looking room in the house was lit
 * entirely by the shell. The pendant is the emitter that matters — it is
 * directly over the one surface the room exists to show. See `KitLight`.
 */
const lights = (room: RoomPlacement): KitLight[] => {
  const centre = tableCentre(room);
  return [
    {
      position: [centre.x, PENDANT_BULB, centre.z],
      color: PALETTE.lampWarm,
      intensity: 1.35,
      distance: 3.6,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
