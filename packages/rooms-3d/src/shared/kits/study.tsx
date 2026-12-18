/**
 * Study kit — the room where the work gets written down.
 *
 * A pedestal desk under the best wall: graduated drawers whose fronts stand
 * proud of the carcass, brass bail pulls on their rosettes, and a leather
 * skiver let into the top inside a gilt tooled border. A captain's chair is
 * tucked into the kneehole; pigeonholes and a filing cabinet hold the paper
 * opposite; a ribboned noticeboard carries the notes; and the wastepaper
 * basket proves somebody has been thinking here.
 *
 * The other two walls answer to the walk: a plan press at waist height with a
 * drawer left open and the tea going cold on top of it, a regulator clock hung
 * with its dial on the eye line, and the coat and hat on the pegs by the door.
 */

import { PALETTE, seededRange, shade } from '../materials';
import { Rug } from '../primitives';
import type { RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { overhead } from '../floorPlan';
import {
  OPPOSITE,
  blockedHalf,
  clampX,
  fitOn,
  orderedWalls,
  splitOn,
  type Wall,
} from '../wallPlan';
import {
  DESK_TOP,
  DESK_DEPTH,
  PedestalDesk,
  CaptainsChair,
  DeskLamp,
} from './study/deskAndSeating';
import {
  Pigeonholes,
  FilingCabinet,
  DeedBoxes,
  WasteBasket,
  PRESS_TOP,
  PRESS_DEPTH,
  PlanPress,
} from './study/storageAndFiles';
import { Noticeboard, CLOCK_CASE, Regulator, PegRail, Gasolier } from './study/wallFixtures';

/* ------------------------------------------------------------------ *
 * The two walls the desk and the storage never claimed
 * ------------------------------------------------------------------ */

/**
 * How far in front of `-wall.back` anything flat has to stand.
 *
 * This used to be 0.13, to reach out through plaster that `wall.back` was
 * measured from the wrong side of — see the note on `WALL_INSET`. `wall.back`
 * is now the finished face, so all a flat thing needs is enough clearance not
 * to be coplanar with it.
 */
const WALL_FACE = 0.008;

/**
 * A short wall is shorter than it looks.
 *
 * The desk wall and the storage wall are both furnished corner to corner, and
 * the deepest of it — the desk — stands `DESK_DEPTH` out into the room. So the
 * last stretch at either end of the two OTHER walls is already inside somebody
 * else's furniture. Shrink the wall by that much before asking `wallPlan` where
 * anything goes, and every helper routes around the corners for nothing.
 */
function inboard(wall: Wall): Wall {
  return { ...wall, half: Math.max(0.4, wall.half - (DESK_DEPTH + 0.14)) };
}

const surfaces: RoomSurfaces = {
  floor: 'board',
  wall: PALETTE.plaster,
  wainscot: PALETTE.oak,
  ceiling: PALETTE.trim,
  grain: 'x',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const ordered = orderedWalls(room);
  const main = ordered[0];
  const storage = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  // The two walls the desk and the storage leave over. Seen from the doorway
  // they were both behind or beside the camera; on foot you stand against them.
  const rest = ordered.filter((wall) => wall !== main && wall !== storage);
  const spare = rest[0];
  if (!spare) return null;
  // Missing in a room with a cut-away side — see `orderedWalls`.
  const quiet: Wall | null = rest[1] ?? null;

  // The desk takes one end of its wall and a stack of deed boxes the other,
  // instead of a fixed 1.46m desk sitting alone in the middle of a 3.7m wall.
  const [desk, boxes] = splitOn(main, 0.8, Math.min(1.74, main.half * 0.96), 0.58);
  const deskZ = -main.back + 0.06 + DESK_DEPTH / 2;
  // Pigeonholes grow with the wall; the filing cabinet is a fixed 0.48 carcass.
  const [holes, files] = splitOn(storage, 1.9, Math.min(1.94, storage.half * 1.02), 0.52);
  const basketX = desk.x + (desk.x <= 0 ? 1 : -1) * (desk.width / 2 + 0.26);
  const boardAbove = blockedHalf(main, 1.6) < 0.02;
  const board = boardAbove
    ? { x: desk.x, width: Math.min(1.06, desk.width * 0.64) }
    : fitOn(spare, 1.6, 1, Math.min(1.2, spare.half * 0.72));
  // Whatever the pigeonholes and the cabinet leave between them on the storage
  // wall — on a 3.7m wall that is over a metre of bare skirting.
  const archiveLeft = holes.x + holes.width / 2;
  const archiveRight = files.x - 0.3;
  const archiveX = (archiveLeft + archiveRight) / 2;
  const archiveFits = archiveRight - archiveLeft > 0.72;

  // Dial at standing eye height, and the pegs a hand's reach above that. Both
  // drop if a low storey would otherwise push them into the cornice.
  const clockBase = Math.min(0.98, room.size.height - CLOCK_CASE - 0.3);
  const railY = Math.min(1.74, room.size.height - 0.62);
  // The press is waist high, so it can stand under a window; the clock wants
  // eye level, where that same window is in the way. Each asks the wall for its
  // own run rather than sharing one.
  const press = fitOn(inboard(spare), PRESS_TOP, -1, 1.42);
  // Under 0.72 there is no press worth the name — the wall has been eaten by a
  // doorway, and the clock above can carry that wall on its own.
  const pressFits = press.width > 0.72;
  // The noticeboard falls back onto `spare` whenever the desk wall cannot carry
  // it, and takes eye level there with it — so in that case the clock joins the
  // pegs on the last wall, at the other end of it.
  const shared = quiet ? splitOn(inboard(quiet), railY, 0.94, 0.44) : null;
  const clockWall = boardAbove ? spare : quiet;
  const clock = boardAbove
    ? fitOn(inboard(spare), clockBase + CLOCK_CASE, -1, 0.42)
    : (shared?.[1] ?? null);
  const rail =
    quiet && shared ? (boardAbove ? fitOn(inboard(quiet), railY, -1, 0.94) : shared[0]) : null;

  /* Hung clear of the plan press, the file run and the clock case, all of
     which stand off their own walls. */
  const gasolier = overhead(room, seed, 91, { standoff: 0.66, headroom: 2.04, maxDrop: 0.46 });

  return (
    <group>
      <group
        position={[gasolier.x, 0, gasolier.z]}
        rotation={[0, seededRange(seed, 93, -0.4, 0.4), 0]}
      >
        <Gasolier mount={gasolier} detail={detail} />
      </group>

      {/* A worked room has a carpet under the chair, and this one had bare
          boards from wall to wall — which gave the floor no scale at all. */}
      <group position={[0, 0.014, 0]} rotation={[0, seededRange(seed, 95, -0.02, 0.02), 0]}>
        <Rug
          width={Math.min(2.5, room.size.width - 1.05)}
          depth={Math.min(2.7, room.size.depth - 1.05)}
          color={shade(accent, -0.36)}
          field={shade(PALETTE.walnutDark, 0.1)}
        />
      </group>

      <group rotation={[0, main.yaw, 0]}>
        <group position={[desk.x, 0, deskZ]}>
          <PedestalDesk
            width={desk.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
          <group position={[desk.width * 0.33, DESK_TOP + 0.0055, -0.21]}>
            <DeskLamp immersive={immersive} />
          </group>
        </group>
        <group
          position={[desk.x + seededRange(seed, 71, -0.05, 0.05), 0, deskZ + 0.46]}
          rotation={[0, Math.PI + seededRange(seed, 72, -0.16, 0.16), 0]}
        >
          <CaptainsChair immersive={immersive} />
        </group>
        <group position={[basketX, 0, -main.back + 0.34]}>
          <WasteBasket seed={seed} immersive={immersive} />
        </group>
        <group position={[boxes.x, 0, -main.back + 0.26]}>
          <DeedBoxes
            seed={`${seed}-desk`}
            count={detail === 'high' ? 3 : 2}
            immersive={immersive}
          />
        </group>
        {boardAbove ? (
          <group position={[board.x, 1.48, -main.back + 0.035]}>
            <Noticeboard
              width={board.width}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ) : null}
      </group>

      <group rotation={[0, storage.yaw, 0]}>
        <group position={[holes.x, 0, -storage.back + 0.15]}>
          <Pigeonholes width={holes.width} seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[files.x, 0, -storage.back + 0.33]}>
          <FilingCabinet immersive={immersive} />
        </group>
        {archiveFits ? (
          <group position={[archiveX, 0, -storage.back + 0.25]}>
            <DeedBoxes
              seed={`${seed}-archive`}
              count={detail === 'high' ? 4 : 3}
              immersive={immersive}
            />
          </group>
        ) : null}
      </group>

      {boardAbove ? null : (
        <group rotation={[0, spare.yaw, 0]}>
          <group position={[board.x, 1.5, -spare.back + 0.035]}>
            <Noticeboard
              width={board.width}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      )}

      {pressFits ? (
        <group rotation={[0, spare.yaw, 0]}>
          <group
            position={[
              clampX(inboard(spare), press.x, press.width / 2),
              0,
              -spare.back + WALL_FACE + PRESS_DEPTH / 2,
            ]}
          >
            <PlanPress width={press.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {clockWall && clock ? (
        <group rotation={[0, clockWall.yaw, 0]}>
          <group
            position={[
              clampX(inboard(clockWall), clock.x, 0.17),
              clockBase,
              -clockWall.back + WALL_FACE,
            ]}
          >
            <Regulator seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {quiet && rail ? (
        <group rotation={[0, quiet.yaw, 0]}>
          <group
            position={[
              clampX(inboard(quiet), rail.x, rail.width / 2),
              railY,
              -quiet.back + WALL_FACE,
            ]}
          >
            <PegRail width={rail.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
};

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
