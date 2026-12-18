/**
 * Kitchen kit — the working room.
 *
 * A run of base cabinets with a butler sink under the best wall, the range and
 * its hood opposite, open shelves of crockery above, pans on a rail and a
 * scrubbed prep table standing free of the anchor plinth.
 *
 * Everything is modelled as an assembly rather than a tinted block: cabinet
 * doors are frame-and-panel standing proud of a darker carcass, the worktop has
 * a bullnose front edge and an upstand, the sink has a thick fireclay rim,
 * plates have rims and bowls have walls, pans have a rolled rim and a riveted
 * handle. At low detail the part count drops but every silhouette survives.
 */

import type { RoomPlacement, KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { PALETTE, seededRange } from '../materials';
import {
  overhead,
  splitOn,
  OPPOSITE,
  blockedHalf,
  clampX,
  farEnd,
  fitOn,
  orderedWalls,
  runsOn,
  type Wall,
} from '../layout';
import { CARCASS_DEPTH, COUNTER_RETURN, RANGE_RETURN, BaseRun } from './kitchen/cabinetry';
import { OpenShelves } from './kitchen/crockeryAndShelves';
import { PanRail, JarShelf, PrepTable, BroomAndPail, PotRack } from './kitchen/cookwareAndPrep';
import { Range, LarderPress, HangingCupboard } from './kitchen/rangeAndStorage';

/* ------------------------------------------------------------------ *
 * Wall solver — see ./wallPlan for the frame convention.
 * ------------------------------------------------------------------ */

/** A stretch of one wall, measured along it from the wall's midpoint. */
type Span = { from: number; to: number };

const between = (a: number, b: number): Span => ({ from: Math.min(a, b), to: Math.max(a, b) });

/**
 * A point built in one wall's frame, read off in another's.
 *
 * The counter is laid out against its own wall and the side walls need to know
 * where it ends up in theirs; both frames are the room's, turned by their yaw,
 * so the difference of the two yaws is the whole transform.
 */
function acrossWalls(from: Wall, to: Wall, x: number, z: number): { x: number; z: number } {
  const turn = from.yaw - to.yaw;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return { x: x * cos + z * sin, z: -x * sin + z * cos };
}

/** The widest stretch of `within` that none of `blockers` covers. */
function widestGap(within: Span, blockers: Span[]): Span {
  let best: Span = { from: 0, to: 0 };
  let cursor = within.from;
  for (const blocker of [...blockers].sort((left, right) => left.from - right.from)) {
    const stop = Math.min(blocker.from, within.to);
    if (stop - cursor > best.to - best.from) best = { from: cursor, to: stop };
    cursor = Math.max(cursor, blocker.to);
  }
  if (within.to - cursor > best.to - best.from) best = { from: cursor, to: within.to };
  return best;
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'tile',
  wall: PALETTE.plasterCool,
  ceiling: PALETTE.trim,
  grain: 'x',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const ordered = orderedWalls(room);
  const main = ordered[0];
  if (!main) return null;
  const stoveWall = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  if (!stoveWall) return null;
  // No `panWall` in a room with a cut-away side — see `orderedWalls`.
  const [dresserWall, panWall = null] = ordered.filter(
    (wall) => wall !== main && wall !== stoveWall,
  );
  if (!dresserWall) return null;

  // Fitted joinery runs the whole clear length of its wall. The old fixed
  // ideals (2.5m of counter, 1.3m of shelf) stopped short of a 3.7m wall and
  // left a metre of bare plaster at the end of the run.
  const run = fitOn(main, 0.85, -1, main.half * 2);
  const shelves = runsOn(main, 1.9, main.half * 2);
  // A range is a fixed appliance, so the stove wall keeps its 0.86m of cast
  // iron and gives the rest of the wall to the larder press.
  /* The press has a 50mm cornice overhang, so it has to be sized to the clear
     wall MINUS that overhang or the moulding pushes out through the return. */
  const larderRoom = Math.max(0.34, stoveWall.half - blockedHalf(stoveWall, 0.95) - 0.1);
  const [range, larder] = splitOn(
    stoveWall,
    0.95,
    0.86,
    Math.min(1.3, stoveWall.half * 0.68, larderRoom),
  );
  const rangeX = clampX(stoveWall, range.x, range.width / 2 + 0.11);
  const larderX = larder.x;
  const jars = fitOn(dresserWall, 1.5, 1, Math.min(1.9, dresserWall.half * 1.02));
  const pans = panWall ? fitOn(panWall, 1.6, -1, Math.min(1.7, panWall.half * 0.92)) : null;

  /* Where the prep table stands. Named because the side walls have to know
     which of them it has backed itself up against. It takes the end of the
     counter away from the cameras: at the near end it stood between the
     doorway view and the anchor. */
  const prepX = farEnd(room, main) * (main.half - 0.62);
  const prepZ = -main.back + CARCASS_DEPTH + 0.86;

  /**
   * What is left of a side wall at a given height, once its opening, the
   * joinery filling both of its corners, the prep table and anything already
   * hung on it are taken out.
   *
   * The walk view stands the learner against these two walls, and they were
   * plaster from the skirting to head height. What survives is usually half a
   * metre — the width of one hung cupboard, which is why the pieces below are
   * that size and no bigger.
   */
  const sideBand = (wall: Wall, height: number, taken: Span[]): Span => {
    const blockers: Span[] = [...taken];
    const blocked = blockedHalf(wall, height);
    if (blocked > 0.02) blockers.push({ from: -blocked, to: blocked });
    // Which end of this wall the counter comes round, and which the range.
    const counterEnd = acrossWalls(main, wall, 0, -main.back).x >= 0 ? 1 : -1;
    blockers.push(
      between(counterEnd * wall.half, counterEnd * (main.back - COUNTER_RETURN)),
      between(-counterEnd * wall.half, -counterEnd * (main.back - RANGE_RETURN)),
    );
    const table = acrossWalls(main, wall, prepX, prepZ);
    if (table.z + wall.back < 0.9) {
      blockers.push({ from: table.x - 0.62, to: table.x + 0.62 });
    }
    return widestGap({ from: -wall.half, to: wall.half }, blockers);
  };

  const spanOf = (fitted: { x: number; width: number }): Span =>
    between(fitted.x - fitted.width / 2, fitted.x + fitted.width / 2);

  /* The cupboard hangs at head height, so it has to dodge the shelf or the rail
     already on its wall. The besom stands under them and does not. */
  const jarBand = sideBand(dresserWall, 1.7, [spanOf(jars)]);
  const panBand = panWall && pans ? sideBand(panWall, 1.7, [spanOf(pans)]) : null;
  const hangOnJarWall = panBand === null || jarBand.to - jarBand.from >= panBand.to - panBand.from;
  const hangWall = hangOnJarWall || panWall === null ? dresserWall : panWall;
  const hangBand = hangOnJarWall || panBand === null ? jarBand : panBand;
  const cupboard = Math.min(0.46, hangBand.to - hangBand.from - 0.05);
  const cupboardX = (hangBand.from + hangBand.to) / 2;

  const otherWall = hangOnJarWall ? panWall : dresserWall;
  const otherBand = otherWall ? sideBand(otherWall, 1.15, []) : null;
  const sameBand = sideBand(
    hangWall,
    1.15,
    cupboard >= 0.3 ? [{ from: cupboardX - 0.34, to: cupboardX + 0.34 }] : [],
  );
  /* The besom prefers the wall the cupboard did not take, so that both side
     walls get something; failing that it goes to the far end of the cupboard's
     own wall. */
  const broomOnOther = otherBand !== null && otherBand.to - otherBand.from >= 0.34;
  const broomWall = broomOnOther && otherWall ? otherWall : hangWall;
  const broomBand = broomOnOther && otherBand ? otherBand : sameBand;

  /* A wide standoff, because this wall carries 0.6 m of carcass, a 0.56 m
     larder press and a chimney hood: the rack has to hang clear of all three. */
  const rack = overhead(room, seed, 7, { standoff: 0.78, headroom: 2.06, maxDrop: 0.5 });

  return (
    <group>
      <group rotation={[0, main.yaw, 0]}>
        <group position={[run.x, 0, -main.back + CARCASS_DEPTH / 2 + 0.01]}>
          <BaseRun
            width={run.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
        </group>
        {shelves.map((shelf) => (
          <group key={shelf.x} position={[shelf.x, 0, -main.back + 0.16]}>
            <OpenShelves
              width={shelf.width}
              seed={`${seed}-${shelf.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
        {/* The prep table stands off the counter by a working gangway, derived
            from where the base run actually ends. */}
        <group position={[prepX, 0, prepZ]} rotation={[0, seededRange(seed, 3, -0.08, 0.08), 0]}>
          <PrepTable seed={seed} detail={detail} immersive={immersive} />
        </group>
      </group>

      <group rotation={[0, stoveWall.yaw, 0]}>
        <group position={[rangeX, 0, -stoveWall.back + 0.35]}>
          <Range
            width={range.width}
            ceiling={room.size.height}
            detail={detail}
            immersive={immersive}
          />
        </group>
        <group position={[larderX, 0, -stoveWall.back + 0.3]}>
          <LarderPress
            width={larder.width}
            ceiling={room.size.height}
            seed={seed}
            detail={detail}
            immersive={immersive}
          />
        </group>
      </group>

      <group rotation={[0, dresserWall.yaw, 0]}>
        <group position={[jars.x, 0, -dresserWall.back + 0.13]}>
          <JarShelf
            width={jars.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
        </group>
      </group>

      {panWall && pans ? (
        <group rotation={[0, panWall.yaw, 0]}>
          <group position={[pans.x, 0, -panWall.back + 0.1]}>
            <PanRail width={pans.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {cupboard >= 0.3 ? (
        <group rotation={[0, hangWall.yaw, 0]}>
          <group position={[cupboardX, 0, -hangWall.back]}>
            <HangingCupboard
              width={cupboard}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      <group position={[rack.x, 0, rack.z]} rotation={[0, seededRange(seed, 9, -0.14, 0.14), 0]}>
        <PotRack mount={rack} seed={seed} detail={detail} immersive={immersive} />
      </group>

      {broomBand.to - broomBand.from >= 0.34 ? (
        <group rotation={[0, broomWall.yaw, 0]}>
          <group position={[(broomBand.from + broomBand.to) / 2, 0, -broomWall.back]}>
            <BroomAndPail seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
};

/**
 * The rack's lamp, as data.
 *
 * The fixture glows on its own, but a glow is not a light: nothing in this room
 * casts. A real `<pointLight>` here would change the scene's live light count as
 * the camera crosses a doorway, and `numPointLights` is part of three's program
 * cache key — so the emitter is declared rather than mounted, and the scene's
 * fixed light pool aims one of its lights at it.
 */
const lights = (room: RoomPlacement): KitLight[] => {
  const rack = overhead(room, room.locusId, 7, { standoff: 0.78, headroom: 2.06, maxDrop: 0.5 });
  return [
    {
      position: [rack.x, rack.y - 0.215, rack.z],
      color: PALETTE.lampWarm,
      intensity: 1.4,
      distance: 4,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
