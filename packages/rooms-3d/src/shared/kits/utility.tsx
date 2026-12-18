/**
 * Utility / laundry kit.
 *
 * A tiled working room: a front-loading washer and dryer under a timber
 * worktop, a deep fireclay butler sink on an iron stand, a folding table
 * stacked with folded linen, an A-frame horse hung with draped cloths, shelves
 * of labelled bottles and soap boxes, an ironing board with the iron still
 * standing on it, and an enamel fuse board wired up the wall.
 *
 * At eye height, on the walls the low pieces left blank: a peg rail carrying
 * the apron and the washboard, and the gas meter on its bearer with the copper
 * riser climbing to it off the skirting.
 *
 * Every prop is modelled as the parts a real one has — a machine is a shell, a
 * fascia with dials, a proud porthole door with a chrome bezel and a glass
 * bulge, and feet; a cloth on a rail is a saddle over the rail plus two panels
 * of unequal drop with hems. A single tinted box never reads as the object.
 */

import { PALETTE, seededRange, shade } from '../materials';
import { Box, SoftBox } from '../primitives';
import type { RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { runAllocator } from '../floorPlan';
import { wallDistance, wallFrame, wallRuns, type Run, type Side } from '../wallPlan';
import { FoldedCloth } from './utility/linensAndConstants';
import { Machine, SoapBox, WallShelf, ButlerSink } from './utility/appliancesAndSink';
import {
  FoldingTable,
  LaundryBasket,
  DryingRack,
  IroningBoard,
  BroomCupboard,
} from './utility/laundryAndStorage';
import {
  pegX,
  pegCount,
  PegRail,
  Apron,
  Washboard,
  FuseBoard,
  GasMeter,
  BulkheadLamp,
} from './utility/wallFixtures';

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.7;

/** Distance from the room centre to the finished face of a wall. */

/**
 * A second station out towards one end of a run a main piece already sits on.
 *
 * Returns null when the run is too short to hold both without them touching or
 * without spilling into the corner, so a tight room is dressed exactly as it
 * was and only the extra wall length a bigger bay buys gets used.
 */
function flank(run: Run, mainHalf: number, itemHalf: number, dir: 1 | -1): number | null {
  const limit = run.length / 2 - 0.16 - itemHalf;
  if (limit < mainHalf + itemHalf + 0.06) return null;
  return run.center + dir * limit;
}

/** Finished worktop height over the machines. */
const WORKTOP = 0.915;

/**
 * Board height of the peg rail. Set so what hangs on it meets a 1.52 m eye, and
 * so the apron's hem finishes above the linen stacked on the folding table.
 */
const PEG_RAIL = 1.62;

/** Centre of the meter case — chest height, which is where a meter is read. */
const METER = 1.34;

/** Height the riser turns into the wall: clear of the 0.14 m skirting. */
const RISER_FOOT = 0.24;

const surfaces: RoomSurfaces = {
  floor: 'tile',
  wall: shade(PALETTE.plasterCool, 0.05),
  wainscot: shade(PALETTE.glassCool, -0.02),
  ceiling: PALETTE.trim,
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const runs = wallRuns(room, 0.95, 0.66);
  const { take } = runAllocator(room, runs, { preferFreshSides: true });

  const machineRun = take(1.34, 0.7) ?? take(0.66, 0.4);
  const sinkRun = take(0.86, 0.45);
  const tableRun = take(0.8, 0.45);
  const rackRun = take(0.72, 0.4);
  const boardRun = take(0.7, 0.4);
  const stacked = !machineRun || machineRun.length < 1.34;

  /** True when a shelf of this width would cut across a window opening. */
  const windowClash = (side: Side, center: number, width: number): boolean =>
    room.windows.some(
      (slot) => slot.side === side && Math.abs(slot.offset - center) < (slot.width + width) / 2,
    );

  const tallRuns = wallRuns(room, 1.9, 0.5).filter((run) => !run.open);
  const boardWall =
    tallRuns.find((run) => run.side !== machineRun?.side && run.side !== sinkRun?.side) ??
    tallRuns[0];
  // Kept off the machine wall where it can, so it never lands on top of the
  // broom cupboard now standing at the end of that run.
  const lampWall =
    tallRuns.find((run) => run !== boardWall && run.side !== machineRun?.side) ??
    tallRuns.find((run) => run !== boardWall) ??
    boardWall;

  const machineWidth = 0.6;
  const worktop = machineRun ? Math.min(machineRun.length - 0.06, 1.42) : 1.42;

  // The wall length a 3.7 m bay adds beside the machines, spent on the piece the
  // room never had room for. It always takes the end AWAY from the fuse board,
  // which is wired to the +x end of its own run.
  const cupboardX = machineRun && !stacked ? flank(machineRun, worktop / 2, 0.3, -1) : null;
  // The shelf over the machines spans its run, but never far enough to reach
  // over the cupboard now standing at the end of it.
  const machineShelf = machineRun
    ? Math.min(
        machineRun.length - 0.1,
        1.5,
        cupboardX === null
          ? Number.POSITIVE_INFINITY
          : (Math.abs(cupboardX - machineRun.center) - 0.36) * 2,
      )
    : 0;

  // The fuse board is wired to a fixed point on its own run, and it is the only
  // fitting already standing in the band the wall pieces below want. Naming its
  // x here is what lets them step round it instead of hanging across it.
  const fuseX = boardWall
    ? boardWall.center + (boardWall.length > 1.1 ? boardWall.length / 2 - 0.36 : 0)
    : 0;
  const clearOfFuse = (run: Run, half: number): boolean =>
    !boardWall || run.side !== boardWall.side || Math.abs(run.center - fuseX) > half + 0.32;

  // The horse, the folding table and the ironing board are all under a metre
  // tall, so their walls run blank from the skirting to the cornice — and at a
  // 1.52 m eye that blank IS the wall. The peg rail takes the first run long
  // enough to carry an apron; the meter takes another, never the table's, whose
  // top the riser would run straight through.
  const blankRuns = [tableRun, rackRun, boardRun].filter((run): run is Run => run !== undefined);
  const railRun = blankRuns.find((run) => run.length >= 0.8 && clearOfFuse(run, 0.44));
  const railWidth = railRun ? Math.min(railRun.length - 0.18, 0.96) : 0;
  const railPegs = pegCount(detail);
  const meterRun = blankRuns.find(
    (run) => run !== railRun && run !== tableRun && run.length >= 0.62 && clearOfFuse(run, 0.26),
  );

  const sinkShelf = sinkRun ? Math.min(sinkRun.length - 0.08, 1.6) : 0;
  const splashback = sinkRun ? Math.min(sinkRun.length - 0.04, 1.3) : 0;

  // Baskets stand in front of the folding table, spread across its width rather
  // than both landing on its centre line.
  const tableWidth = tableRun ? Math.min(1.2, tableRun.length - 0.06) : 0;
  const basketStandoff = tableRun
    ? Math.min(0.72, Math.max(0.5, wallDistance(room, tableRun.side) - ANCHOR_HALF - 0.3))
    : 0.68;

  return (
    <group>
      {machineRun ? (
        <group
          position={wallFrame(room, machineRun.side).position}
          rotation={[0, wallFrame(room, machineRun.side).rotationY, 0]}
        >
          <group position={[machineRun.center, 0, 0.36]}>
            {stacked ? (
              <>
                <Machine
                  position={[0, 0, 0]}
                  accent={accent}
                  drum={PALETTE.ebony}
                  detail={detail}
                />
                <group position={[0, 0.87, 0]}>
                  <Machine
                    position={[0, 0, 0]}
                    accent={shade(accent, -0.2)}
                    drum={shade(PALETTE.iron, -0.1)}
                    detail={detail}
                  />
                </group>
              </>
            ) : (
              <>
                <Machine
                  position={[-machineWidth / 2 - 0.03, 0, 0]}
                  accent={accent}
                  drum={PALETTE.ebony}
                  detail={detail}
                />
                <Machine
                  position={[machineWidth / 2 + 0.03, 0, 0]}
                  accent={shade(accent, -0.2)}
                  drum={shade(PALETTE.iron, -0.1)}
                  detail={detail}
                />
                <SoftBox
                  size={[worktop, 0.045, 0.66]}
                  radius={0.014}
                  smoothness={2}
                  position={[0, WORKTOP - 0.0225, 0.02]}
                  color={PALETTE.oak}
                  finish="polishedTimber"
                />
                <Box
                  size={[worktop, 0.03, 0.024]}
                  position={[0, WORKTOP - 0.026, 0.348]}
                  color={shade(PALETTE.oak, -0.18)}
                  finish="timber"
                  castShadow={false}
                />
                {detail === 'high' ? (
                  <>
                    <SoapBox
                      position={[-0.52, WORKTOP, -0.08]}
                      rotationY={0.22}
                      width={0.19}
                      color={shade(PALETTE.render, -0.03)}
                      accent={accent}
                      detail={detail}
                    />
                    {[0, 1, 2].map((index) => (
                      <FoldedCloth
                        key={index}
                        position={[0.44 + index * 0.006, WORKTOP + 0.026 + index * 0.05, 0.02]}
                        rotation={[0, seededRange(seed, index + 41, -0.14, 0.14), 0]}
                        width={0.3}
                        depth={0.23}
                        height={0.048}
                        color={shade(PALETTE.linen, index * -0.05)}
                        detail={detail}
                      />
                    ))}
                  </>
                ) : null}
              </>
            )}
          </group>
          {!stacked &&
          detail !== 'low' &&
          machineShelf > 0.5 &&
          !windowClash(machineRun.side, machineRun.center, machineShelf) ? (
            <group position={[machineRun.center, 1.62, 0.14]}>
              <WallShelf
                width={machineShelf}
                seed={`${seed}-shelf-a`}
                accent={accent}
                detail={detail}
              />
            </group>
          ) : null}
          {cupboardX !== null && detail !== 'low' ? (
            <group position={[cupboardX, 0, 0.24]}>
              <BroomCupboard accent={accent} detail={detail} immersive={immersive} />
            </group>
          ) : null}
        </group>
      ) : null}

      {sinkRun ? (
        <group
          position={wallFrame(room, sinkRun.side).position}
          rotation={[0, wallFrame(room, sinkRun.side).rotationY, 0]}
        >
          <group position={[sinkRun.center, 0, 0.32]}>
            <ButlerSink
              width={Math.min(0.86, sinkRun.length - 0.06)}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {/* Shelf and splashback are wall FINISHES, not objects: they run the
              length of their pocket instead of stopping at a fixed 1.1 m and
              leaving tiled wall showing at each end. */}
          {!windowClash(sinkRun.side, sinkRun.center, sinkShelf) ? (
            <group position={[sinkRun.center, 1.5, 0.14]}>
              <WallShelf
                width={sinkShelf}
                seed={`${seed}-shelf-b`}
                accent={accent}
                detail={detail}
              />
            </group>
          ) : null}
          {detail === 'high' && !windowClash(sinkRun.side, sinkRun.center, splashback) ? (
            <>
              <Box
                size={[splashback, 0.5, 0.02]}
                position={[sinkRun.center, 1.14, 0.012]}
                color={shade(PALETTE.glassCool, 0.16)}
                finish="ceramic"
                castShadow={false}
              />
              <Box
                size={[splashback, 0.022, 0.035]}
                position={[sinkRun.center, 1.4, 0.018]}
                color={shade(PALETTE.glassCool, -0.12)}
                finish="ceramic"
                castShadow={false}
              />
            </>
          ) : null}
        </group>
      ) : null}

      {tableRun ? (
        <group
          position={wallFrame(room, tableRun.side).position}
          rotation={[0, wallFrame(room, tableRun.side).rotationY, 0]}
        >
          <group position={[tableRun.center, 0, 0.34]}>
            <FoldingTable
              width={tableWidth}
              accent={accent}
              seed={`${seed}-table`}
              detail={detail}
            />
          </group>
          <LaundryBasket
            position={[
              tableRun.center - (tableWidth > 0.9 ? tableWidth * 0.28 : 0),
              0,
              basketStandoff,
            ]}
            rotationY={seededRange(seed, 17, -0.5, 0.5)}
            detail={detail}
          />
          {/* Second basket — one to wash, one to fold — spread across the table
              rather than stacked on the same spot. */}
          {tableWidth > 0.9 && detail !== 'low' ? (
            <LaundryBasket
              position={[tableRun.center + tableWidth * 0.28, 0, basketStandoff - 0.05]}
              rotationY={seededRange(seed, 19, -0.5, 0.5)}
              detail={detail}
            />
          ) : null}
        </group>
      ) : null}

      {rackRun ? (
        <group
          position={wallFrame(room, rackRun.side).position}
          rotation={[0, wallFrame(room, rackRun.side).rotationY, 0]}
        >
          <group position={[rackRun.center, 0, 0.36]}>
            <DryingRack
              width={Math.min(1.32, rackRun.length - 0.06)}
              seed={`${seed}-rack`}
              accent={accent}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {boardRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group
            position={[boardRun.center, 0, 0.34]}
            rotation={[0, seededRange(seed, 23, -0.12, 0.12), 0]}
          >
            <IroningBoard
              length={Math.min(1.34, boardRun.length - 0.06)}
              accent={accent}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {boardWall ? (
        <group
          position={wallFrame(room, boardWall.side).position}
          rotation={[0, wallFrame(room, boardWall.side).rotationY, 0]}
        >
          <group position={[fuseX, 1.72, 0.05]}>
            <FuseBoard detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {lampWall ? (
        <group
          position={wallFrame(room, lampWall.side).position}
          rotation={[0, wallFrame(room, lampWall.side).rotationY, 0]}
        >
          <group
            position={[
              lampWall.center - (lampWall.length > 1.1 ? lampWall.length / 2 - 0.3 : 0),
              2.12,
              0.04,
            ]}
          >
            <BulkheadLamp cast={immersive} detail={detail} />
          </group>
        </group>
      ) : null}

      {railRun ? (
        <group
          position={wallFrame(room, railRun.side).position}
          rotation={[0, wallFrame(room, railRun.side).rotationY, 0]}
        >
          <group position={[railRun.center, PEG_RAIL, 0.02]}>
            <PegRail width={railWidth} detail={detail} />
            {/* Both hang from a peg the rail actually has, so a shorter run
                moves them in with it rather than leaving them in mid-air. */}
            <group
              position={[pegX(railWidth, 0, railPegs), -0.014, 0.092]}
              rotation={[0, seededRange(seed, 53, -0.2, 0.2), 0]}
            >
              <Apron color={shade(accent, 0.22)} detail={detail} />
            </group>
            {detail === 'high' ? (
              <group
                position={[pegX(railWidth, railPegs - 1, railPegs), -0.014, 0.088]}
                rotation={[0, seededRange(seed, 57, -0.14, 0.14), 0]}
              >
                <Washboard detail={detail} immersive={immersive} />
              </group>
            ) : null}
          </group>
        </group>
      ) : null}

      {meterRun ? (
        <group
          position={wallFrame(room, meterRun.side).position}
          rotation={[0, wallFrame(room, meterRun.side).rotationY, 0]}
        >
          <group position={[meterRun.center, METER, 0.008]}>
            <GasMeter drop={METER - RISER_FOOT} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
