/**
 * Library kit — walls of books.
 *
 * Two walls carry floor-to-ceiling cases: plinth, uprights, shelves, cornice
 * and a seeded run of real books. A book here is a case-bound object, not a
 * tinted box: cloth-covered boards, a proud spine set between the hinge
 * grooves, and a cream text block whose head sits in from the board edges.
 * Runs leave gaps, lean into them and carry the odd stack laid flat.
 *
 * A rolling ladder rides the main case; a wing chair, footstool, terrestrial
 * globe and lamp-lit tripod table fill the floor.
 *
 * The two walls the cases do not take carry the overflow of a working library:
 * a shelf put up on brackets when the cases filled, the barometer on the pier
 * beside it and a coast survey hung on the wall opposite.
 */

import { PALETTE, seededRange, shade } from '../materials';
import { Box, Picture, Rug } from '../primitives';
import type { RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import {
  OPPOSITE,
  audienceSide,
  clampX,
  farEnd,
  orderedWalls,
  runsOn,
  type Wall,
} from '../wallPlan';
import { CASE_DEPTH, BookCase, RollingLadder, FloorPile } from './library/bookcases';
import { WingChair, Footstool, Globe, SideTable } from './library/readingFurniture';
import {
  HANG_DEPTH,
  SHELF_HEIGHT,
  DIAL_HEIGHT,
  CHART_HEIGHT,
  HangingShelf,
  Barometer,
} from './library/wallFixtures';

/* ------------------------------------------------------------------ */

type Fit = { x: number; width: number };

/** The longest clear stretch of a wall, or null when nothing on it is clear. */
function longestRun(runs: Fit[]): Fit | null {
  return runs.reduce<Fit | null>(
    (best, run) => (best === null || run.width > best.width ? run : best),
    null,
  );
}

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: PALETTE.render,
  wainscot: PALETTE.walnutDark,
  ceiling: PALETTE.plaster,
  grain: 'z',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const height = Math.min(room.size.height - 0.06, 2.36);
  const ordered = orderedWalls(room);
  const main = ordered[0];
  const facing = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];

  // Cases take the WHOLE clear length of their wall. The old fixed ideal of
  // 1.34m stranded one case in the middle of a wall that is now 3.7m long, with
  // bare plaster either side of it; a library is meant to be walls of books.
  const casesOn = (wall: Wall) =>
    runsOn(wall, height, wall.half * 2).map((run) => ({
      ...run,
      x: clampX(wall, run.x, run.width / 2 + 0.07),
    }));
  const mainCases = casesOn(main);
  const facingCases = casesOn(facing);

  const widest = mainCases.reduce<{ x: number; width: number }>(
    (best, run) => (run.width > best.width ? run : best),
    { x: 0, width: 0.9 },
  );
  /* The rail runs the length of the case it serves, stopping short of the
     returns at either end of the wall. */
  const ladderRail = Math.min(widest.width + 0.16, main.half * 2 - 0.24);
  const ladderX = clampX(main, widest.x, ladderRail / 2);

  // The floor divides into two bands running the width of the room, between the
  // cases on the end walls and the walk that crosses the middle past the anchor
  // plinth. Everything free-standing lives in one band or the other.
  const band = Math.max(1.02, main.back - 0.8);
  // The reading end takes the end of the wall away from the cameras, and when
  // its band is the one they look in across, the pair of chairs is one chair:
  // the second stood in the doorway, the first thing in the lens.
  const readingEnd = farEnd(room, main);
  const chairX = readingEnd * (main.half - 0.46);
  const pairOfChairs = facing.side !== audienceSide(room);

  // The two walls the cases do not take. They held nothing at all while the
  // camera only ever looked across the room from one doorway; on foot they are
  // what you turn round into. Both ends of each run into the return of a case,
  // so the stretch of plaster between them is a case-depth shorter than the
  // wall and everything below has to place itself on that, not on the wall.
  // No `chartWall` in a room with a cut-away side — see `orderedWalls`.
  const [shelfWall, chartWall = null] = ordered.filter((wall) => wall !== main && wall !== facing);
  if (!shelfWall) return null;
  const pier = (wall: Wall): Wall => ({
    ...wall,
    half: Math.max(0.3, wall.half - CASE_DEPTH - 0.06),
  });

  const shelfPier = pier(shelfWall);
  /* Ask for the whole pier and then take a shelf's worth of it, rather than
     asking for a shelf's worth: what is left over is what the shelf is free to
     slide along, and on a clear wall that is most of it. */
  const shelfRun = longestRun(runsOn(shelfPier, SHELF_HEIGHT, shelfPier.half * 2));
  const shelfWidth = shelfRun ? Math.min(1.15, shelfRun.width - 0.14) : 0;
  /* Not dead centre: a shelf that went up as an afterthought went up wherever
     there was room, which is to one side of whatever the run is. */
  const shelfX = shelfRun
    ? clampX(
        shelfPier,
        shelfRun.x + ((shelfRun.width - shelfWidth) / 2) * seededRange(seed, 23, -0.9, 0.9),
        shelfWidth / 2 + 0.05,
      )
    : 0;
  /* A pier between a window and a case return is only half a metre wide, and a
     half-metre shelf is still a shelf; below that it reads as a bracket. */
  const shelfFits = shelfRun !== null && shelfWidth >= 0.44;

  /* The barometer takes the pier the shelf left: the clear run furthest from
     it, and the end of that run rather than its middle. */
  const dialRun = runsOn(shelfPier, DIAL_HEIGHT, shelfPier.half * 2).reduce<Fit | null>(
    (far, run) => (far === null || Math.abs(run.x - shelfX) > Math.abs(far.x - shelfX) ? run : far),
    null,
  );
  const dialX = dialRun
    ? clampX(shelfPier, dialRun.x + (dialRun.x < shelfX ? -1 : 1) * (dialRun.width / 2 - 0.2), 0.16)
    : 0;
  const dialFits =
    detail === 'high' &&
    shelfFits &&
    dialRun !== null &&
    Math.abs(dialX - shelfX) > shelfWidth / 2 + 0.28;

  const chartPier = chartWall ? pier(chartWall) : null;
  const chartRun = chartPier
    ? longestRun(runsOn(chartPier, CHART_HEIGHT, chartPier.half * 2))
    : null;
  const chartWidth = chartRun ? Math.min(1.06, chartRun.width - 0.2) : 0;
  const chartHeight = chartWidth * 0.72;
  const chartX = chartRun && chartPier ? clampX(chartPier, chartRun.x, chartWidth / 2 + 0.05) : 0;
  const chartFits = chartRun !== null && chartWidth >= 0.38;
  /* Hung by eye, then dropped if the room is too low to take it at that height. */
  const chartY = Math.min(CHART_HEIGHT, height - chartHeight / 2 - 0.24);

  return (
    <group>
      <Rug
        width={room.size.width - 1.4}
        depth={room.size.depth - 1.4}
        color={shade(accent, -0.24)}
        field={shade(PALETTE.walnutDark, 0.12)}
        position={[0, 0.016, 0]}
      />

      <group rotation={[0, main.yaw, 0]}>
        {mainCases.map((run) => (
          <group key={run.x} position={[run.x, 0, -main.back + CASE_DEPTH / 2]}>
            <BookCase
              width={run.width}
              height={height}
              seed={`${seed}-m${run.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
        <group position={[ladderX, 0, -main.back]}>
          <RollingLadder height={height} rail={ladderRail} immersive={immersive} />
        </group>

        {/* Reading end. Two chairs and the lamp table share the band of floor in
            front of the far cases — one chair alone left the far half of a room
            this size as empty carpet. */}
        <group
          position={[chairX, 0, band]}
          rotation={[0, Math.PI + seededRange(seed, 5, -0.12, 0.12), 0]}
        >
          <WingChair accent={accent} immersive={immersive} />
        </group>
        {pairOfChairs ? (
          <group
            position={[chairX - readingEnd * 1.42, 0, band + 0.02]}
            rotation={[0, Math.PI + seededRange(seed, 15, -0.22, 0.22), 0]}
          >
            <WingChair accent={shade(accent, -0.16)} immersive={immersive} />
          </group>
        ) : null}
        <group position={[chairX - readingEnd * 0.71, 0, band - 0.02]}>
          <SideTable seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group
          position={[chairX - readingEnd * 0.3, 0, band - 0.62]}
          rotation={[0, seededRange(seed, 6, -0.3, 0.3), 0]}
        >
          <Footstool accent={shade(accent, -0.18)} />
        </group>

        {/* The other band, in front of the main cases: globe at one end, the
            books that never made it back onto a shelf at the other. */}
        <group position={[-(main.half - 0.54), 0, -band]}>
          <Globe seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[main.half - 0.72, 0, -band + 0.08]}>
          <FloorPile seed={`${seed}-pileA`} immersive={immersive} />
        </group>
        {detail === 'high' ? (
          <group position={[main.half - 1.26, 0, -band - 0.14]}>
            <FloorPile seed={`${seed}-pileB`} immersive={immersive} />
          </group>
        ) : null}
      </group>

      <group rotation={[0, facing.yaw, 0]}>
        {facingCases.map((run) => (
          <group key={run.x} position={[run.x, 0, -facing.back + CASE_DEPTH / 2]}>
            <BookCase
              width={run.width}
              height={height}
              seed={`${seed}-f${run.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
      </group>

      {shelfFits ? (
        <group rotation={[0, shelfWall.yaw, 0]}>
          <group position={[shelfX, SHELF_HEIGHT, -shelfWall.back + HANG_DEPTH / 2]}>
            <HangingShelf
              width={shelfWidth}
              seed={`${seed}-hang`}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {dialFits ? (
            <group position={[dialX, DIAL_HEIGHT, -shelfWall.back + 0.03]}>
              <Barometer seed={seed} immersive={immersive} />
            </group>
          ) : null}
        </group>
      ) : null}

      {chartFits && chartWall ? (
        <group rotation={[0, chartWall.yaw, 0]}>
          <Picture
            width={chartWidth}
            height={chartHeight}
            position={[chartX, chartY, -chartWall.back + 0.04]}
            frame={PALETTE.walnutDark}
            mat={shade(PALETTE.linen, -0.05)}
          >
            {detail === 'high' ? (
              <>
                {/* A coast survey: the sea laid in flat, the land standing off
                    it, and the cartouche in the corner the engraver signed. */}
                <Box
                  size={[chartWidth * 0.78, chartHeight * 0.72, 0.008]}
                  color={shade(PALETTE.glassCool, -0.36)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[chartWidth * 0.46, chartHeight * 0.38, 0.01]}
                  position={[-chartWidth * 0.11, chartHeight * 0.12, 0.005]}
                  color={shade(PALETTE.oakPale, 0.14)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[chartWidth * 0.2, chartHeight * 0.11, 0.012]}
                  position={[chartWidth * 0.25, -chartHeight * 0.22, 0.007]}
                  color={PALETTE.linen}
                  finish="paintedTrim"
                  castShadow={false}
                />
              </>
            ) : null}
          </Picture>
        </group>
      ) : null}
    </group>
  );
};

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
