/**
 * Conservatory / garden room kit.
 *
 * A glasshouse working room: a slatted potting bench with rolled-rim terracotta
 * pots, a galvanised soil tray and a trowel, a stone planter carrying a small
 * tree with a forking trunk and a clustered canopy, wire-hung baskets trailing
 * real vines, a cane armchair with a woven seat and a cushion, a watering can
 * with a rose, a vine climbing a trellis, a wall-hung pot board carrying a
 * cutting struck in a jam jar and a hand fork on its peg, a bucket with the
 * brush still in it, and a storm lantern for the one warm light.
 */

import type { RoomPlacement, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { PALETTE, seededRange, shade } from '../materials';
import { Cylinder } from '../primitives';
import { runAllocator } from '../floorPlan';
import {
  wallDistance,
  endCorner,
  wallFrame,
  wallHalf,
  wallRuns,
  type Run,
  type Side,
} from '../wallPlan';
import { TERRACOTTA, Pot } from './conservatory/foliage';
import { PottingBench, PotBoard } from './conservatory/potting';
import {
  TreePlanter,
  HangingBasket,
  CaneChair,
  TroughPlanter,
  Trellis,
  Bucket,
  StormLantern,
} from './conservatory/plantersAndFixtures';

const CORNER_KEYS = ['-1,-1', '1,-1', '1,1', '-1,1'] as const;

/** Distance from the room centre to the wall plane a kit group is placed on. */

/** Stand a piece of furniture off the wall without it reaching the anchor square. */
function standoff(room: RoomPlacement, side: Side, halfDepth: number, preferred: number): number {
  return Math.max(0.1, Math.min(preferred, wallDistance(room, side) - 0.74 - halfDepth));
}

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: shade(PALETTE.glassCool, 0.44),
  wainscot: shade(PALETTE.brick, -0.04),
  ceiling: shade(PALETTE.glassCool, 0.56),
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;
  const halfWidth = wallDistance(room, 'west');
  const halfDepth = wallDistance(room, 'north');

  const runs = wallRuns(room, 1.0, 0.6);
  const { take, used, corners } = runAllocator(room, runs);

  const benchRun = take(0.86, 0.72);
  const treeRun = take(0.6, 0.42);
  const chairRun = take(0.6, 0.4);
  // A fourth pocket, once the room has one: the trough spans it end to end.
  const troughRun = take(0.9, 0.5);
  const troughWidth = troughRun ? Math.min(2.1, troughRun.length - 0.12) : 0;

  // Floor pots beside the tree, kept inside the tree's own run instead of a
  // flat +0.54 m that walked into whatever the next opening was.
  const potDir: 1 | -1 = treeRun && treeRun.center > 0 ? -1 : 1;
  const potSlack = treeRun ? treeRun.length / 2 - 0.42 : 0;
  const potX = potDir * Math.min(0.54, Math.max(0, potSlack - 0.18));

  const trellisRun =
    wallRuns(room, 1.9, 0.55).filter((run) => !run.open && run.side !== chairRun?.side)[0] ??
    wallRuns(room, 1.9, 0.55).filter((run) => !run.open)[0];

  // Low enough to look down onto from 1.5 m, high enough that the back of a
  // chair passes under it. The upper board and its pots want 0.6 m over that,
  // which is what drops the whole piece in a bay with a low eave.
  const boardY = Math.min(1.36, room.size.height - 1.0);
  /** Lowest thing on it: the tines of the hand fork hanging off its peg. */
  const boardFoot = boardY - 0.28;

  /**
   * The corners a piece of this half-length on this run reaches into — the same
   * margin `claim` uses, but asked rather than taken, because something hung
   * high enough shares a corner instead of owning it.
   */
  const reaches = (run: Run, halfLength: number): string[] => {
    const half = wallHalf(room, run.side);
    const reach = Math.min(halfLength, run.length / 2);
    return [
      ...(run.center - reach < -half + 0.44 ? [endCorner(run.side, -1)] : []),
      ...(run.center + reach > half - 0.44 ? [endCorner(run.side, 1)] : []),
    ];
  };

  // How tall each floor piece stands, so the board can tell what it passes over
  // from what it would grow into. In a bay with three doorways every pocket is
  // already spoken for at floor level, and hanging above one is the only way
  // the wall a walker turns round to find holds anything at all.
  const standing = [
    { run: benchRun, halfLength: 0.72, top: 1.26 }, // backboard, shelf, lantern
    { run: treeRun, halfLength: 0.42, top: 1.95 }, // canopy
    { run: chairRun, halfLength: 0.4, top: 1.02 }, // crown of the back hoop
    { run: troughRun, halfLength: 0.5, top: 0.8 }, // coping and the clumps in it
  ];
  const overhead = standing.flatMap((piece) =>
    piece.run && piece.top > boardFoot ? [{ run: piece.run, halfLength: piece.halfLength }] : [],
  );
  const blocked = new Set(overhead.flatMap((piece) => reaches(piece.run, piece.halfLength)));
  const boardFits = runs.filter(
    (run) =>
      // A cut-away side has no wall to hang joinery on, and the trellis is
      // already growing up whichever pocket it chose.
      !run.open &&
      run.length >= 0.72 &&
      !overhead.some((piece) => piece.run === run) &&
      !(
        trellisRun &&
        run.side === trellisRun.side &&
        Math.abs(run.center - trellisRun.center) < 0.5
      ) &&
      reaches(run, 0.42).every((key) => !blocked.has(key)),
  );
  // A wall nothing is stood against wins: the board answers a bare wall, and is
  // only a second layer on a busy one when there is no bare wall left.
  const dressed = new Set(standing.map((piece) => piece.run?.side));
  const boardRun = boardFits.find((run) => !dressed.has(run.side)) ?? boardFits[0];
  const boardWidth = boardRun ? Math.min(1.0, boardRun.length - 0.16) : 0;
  // The bucket goes under the board, but only where the board hangs over an
  // empty pocket, and then at the doorway end of it so it stays out of the
  // corner whatever is on the next wall has already turned into.
  const bucketX =
    boardRun && !used.has(boardRun)
      ? boardRun.center - Math.sign(boardRun.center || 1) * Math.max(0, boardRun.length / 2 - 0.3)
      : undefined;

  const free = CORNER_KEYS.filter((key) => !corners.has(key));
  // A bigger glasshouse carries more baskets, not the same two further apart.
  const basketKeys = [...free, ...CORNER_KEYS.filter((key) => !free.includes(key))].slice(
    0,
    detail === 'low' ? 1 : room.size.width * room.size.depth > 13 ? 3 : 2,
  );

  return (
    <group>
      {benchRun ? (
        <group
          position={wallFrame(room, benchRun.side).position}
          rotation={[0, wallFrame(room, benchRun.side).rotationY, 0]}
        >
          <group position={[benchRun.center, 0, standoff(room, benchRun.side, 0.28, 0.34)]}>
            <PottingBench
              length={Math.min(1.75, benchRun.length - 0.06)}
              seed={`${seed}-bench`}
              accent={accent}
              detail={detail}
            />
            <StormLantern position={[0.02, 0.86, -0.05]} cast={immersive} detail={detail} />
          </group>
        </group>
      ) : null}

      {treeRun ? (
        <group
          position={wallFrame(room, treeRun.side).position}
          rotation={[0, wallFrame(room, treeRun.side).rotationY, 0]}
        >
          <group position={[treeRun.center, 0, standoff(room, treeRun.side, 0.36, 0.42)]}>
            <group rotation={[0, seededRange(seed, 31, -0.4, 0.4), 0]}>
              <TreePlanter seed={`${seed}-tree`} detail={detail} />
            </group>
            {detail === 'high' && Math.abs(potX) > 0.34 ? (
              <>
                <Cylinder
                  position={[potX, 0.009, 0.2]}
                  radiusTop={0.175}
                  radiusBottom={0.16}
                  height={0.018}
                  segments={12}
                  color={shade(TERRACOTTA, -0.16)}
                  finish="ceramic"
                  castShadow={false}
                />
                <Pot
                  position={[potX, 0.014, 0.2]}
                  radius={0.14}
                  height={0.24}
                  seed={`${seed}-floorpot-a`}
                  planted
                  rotationY={0.6}
                  detail={detail}
                />
                <Pot
                  position={[potX * 0.82, 0, -0.16]}
                  radius={0.1}
                  height={0.18}
                  seed={`${seed}-floorpot-b`}
                  rotationY={-0.5}
                  detail={detail}
                />
              </>
            ) : null}
          </group>
        </group>
      ) : null}

      {chairRun ? (
        <group
          position={wallFrame(room, chairRun.side).position}
          rotation={[0, wallFrame(room, chairRun.side).rotationY, 0]}
        >
          <group
            position={[chairRun.center, 0, standoff(room, chairRun.side, 0.26, 0.42)]}
            rotation={[0, seededRange(seed, 41, -0.7, -0.2), 0]}
          >
            <CaneChair accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {troughRun ? (
        <group
          position={wallFrame(room, troughRun.side).position}
          rotation={[0, wallFrame(room, troughRun.side).rotationY, 0]}
        >
          <group position={[troughRun.center, 0, standoff(room, troughRun.side, 0.19, 0.25)]}>
            <TroughPlanter width={troughWidth} seed={`${seed}-trough`} detail={detail} />
          </group>
          {/* Spare pots nested at the end of the trough — only when the run is
              genuinely longer than the trough, never spilling past its end. */}
          {detail === 'high' && troughRun.length / 2 - troughWidth / 2 > 0.4 ? (
            <group
              position={[
                troughRun.center - Math.sign(troughRun.center || 1) * (troughWidth / 2 + 0.22),
                0,
                0.28,
              ]}
            >
              <Pot
                position={[0, 0, 0]}
                radius={0.13}
                height={0.22}
                seed={`${seed}-spare-a`}
                rotationY={0.4}
                detail={detail}
              />
              <Pot
                position={[0.01, 0.16, 0.01]}
                radius={0.125}
                height={0.21}
                seed={`${seed}-spare-b`}
                rotationY={-0.7}
                detail={detail}
              />
              <Pot
                position={[0.26, 0, -0.09]}
                radius={0.09}
                height={0.16}
                seed={`${seed}-spare-c`}
                rotationY={1.1}
                detail={detail}
              />
            </group>
          ) : null}
        </group>
      ) : null}

      {boardRun ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group position={[boardRun.center, boardY, 0.02]}>
            <PotBoard
              width={boardWidth}
              seed={`${seed}-board`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {boardRun && bucketX !== undefined ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group position={[bucketX, 0, standoff(room, boardRun.side, 0.15, 0.24)]}>
            <Bucket seed={`${seed}-bucket`} detail={detail} />
          </group>
        </group>
      ) : null}

      {trellisRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, trellisRun.side).position}
          rotation={[0, wallFrame(room, trellisRun.side).rotationY, 0]}
        >
          <group position={[trellisRun.center, 0.3, 0.045]}>
            {/* A trellis is a wall finish: it runs its pocket rather than
                stopping at a fixed 1.2 m with bare glass either side. */}
            <Trellis
              width={Math.min(1.9, trellisRun.length - 0.1)}
              seed={`${seed}-vine`}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {basketKeys.map((key) => {
        const [cx = 0, cz = 0] = key.split(',').map(Number);
        return (
          <HangingBasket
            key={key}
            position={[cx * (halfWidth - 0.44), 0, cz * (halfDepth - 0.5)]}
            ceiling={room.size.height}
            seed={`${seed}-basket-${key}`}
            detail={detail}
          />
        );
      })}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
