/**
 * Workshop kit.
 *
 * A laminated-top workbench on chunky legs with an apron, stretchers and a
 * drawer bank; a cast-iron vice with timber jaw liners and a tommy bar; a
 * pegboard hung with tools that read in silhouette — a saw with a D-handle, a
 * hammer with a split claw, chisels with brass ferrules, an open-jawed spanner;
 * a painted tool chest with proud drawer fronts and cup pulls; sawhorses under
 * a part-built frame; and sawdust, shavings and offcuts on the floor.
 *
 * Standing in the room rather than looking across it adds three more: a pillar
 * drill on the wall nothing else claimed, a shelf of screw-top jars over the
 * bench at hand height, and an apron on a peg by the door.
 *
 * Placement is derived from the room's own doorways so nothing lands across an
 * opening, and every value is seeded from the room id.
 */

import { PALETTE, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder } from '../primitives';
import type { RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { overhead, runAllocator } from '../floorPlan';
import { wallDistance, wallFrame, wallRuns, type Run, type Side } from '../wallPlan';
import { BENCH_H, BENCH_D, Workbench, BenchShelf } from './workshop/workbench';
import { Pegboard, ToolChest, PillarDrill, LumberRack } from './workshop/toolsAndMachinery';
import {
  ShopStool,
  Sawhorse,
  ApronPeg,
  TaskLamp,
  Sawdust,
  OverheadStock,
} from './workshop/shopFixtures';

const CORNERS: readonly { x: number; z: number }[] = [
  { x: -1, z: -1 },
  { x: 1, z: -1 },
  { x: 1, z: 1 },
  { x: -1, z: 1 },
];

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.7;

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: shade(PALETTE.renderShade, 0.1),
  wainscot: shade(PALETTE.stone, 0.22),
  ceiling: PALETTE.plasterCool,
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;
  const halfWidth = wallDistance(room, 'west');
  const halfDepth = wallDistance(room, 'north');

  const lowRuns = wallRuns(room, 0.95, 0.85);
  // Only `claim` is used here: the bench picks its own run by span rather than
  // by the allocator's best-first order, and everything after it is fitted
  // around whichever corners the bench ended up owning.
  const { claim } = runAllocator(room, lowRuns);

  const bench = [...lowRuns].sort(
    (left, right) => right.length - (right.open ? 0.7 : 0) - (left.length - (left.open ? 0.7 : 0)),
  )[0];
  // The bench runs the wall it is on; the cap is only there so it stops looking
  // like a bench and starts looking like a counter.
  const benchLength = bench ? Math.min(2.5, bench.length - 0.06) : 0;
  if (bench) claim(bench, benchLength / 2);

  const toolWall = wallRuns(room, 1.9, 0.6)
    .filter((run) => !run.open && (!bench || run.side !== bench.side))
    .find((run) => claim(run, Math.min(0.5, run.length / 2)));
  // Pegboard spans its run instead of stopping at a fixed 1.5 m and leaving
  // bare wall either side of it.
  const pegWidth = toolWall ? Math.min(detail === 'low' ? 1.3 : 1.95, toolWall.length - 0.1) : 0;
  // Chest slid to one end of the same run rather than sitting dead centre under
  // the pegboard, so the two of them cover the wall between them.
  const chestOffset = toolWall
    ? Math.sign(toolWall.center || 1) * Math.max(0, toolWall.length / 2 - 0.42)
    : 0;

  // A third wall, once the room is wide enough to spare one: sawn stock has to
  // live somewhere, and the extra floor a bigger bay opens up is where it goes.
  const rackWall = wallRuns(room, 1.75, 1.0).find(
    (run) =>
      !run.open &&
      run.side !== bench?.side &&
      run.side !== toolWall?.side &&
      claim(run, Math.min(0.8, run.length / 2)),
  );
  const rackWidth = rackWall ? Math.min(1.75, rackWall.length - 0.12) : 0;

  // Shelf over the bench, cut back inside the bench's own run so it can never
  // reach past the clear stretch the bench was given.
  const shelfWidth = bench ? Math.min(1.5, benchLength - 0.24) : 0;

  /** Identifies a run across calls: every `wallRuns` height here cuts the same
   *  partition, so side plus centre is enough to say "that one is taken". */
  const runKey = (run: Run) => `${run.side}:${run.center.toFixed(3)}`;
  const taken = new Set<string>();
  for (const run of [bench, toolWall, rackWall]) if (run) taken.add(runKey(run));

  // The fourth wall. Nobody ever claimed it because nobody ever stood with
  // their back to it, and a workshop's spare wall is where the machine goes.
  const drillRuns = wallRuns(room, 1.6, 0.9);
  const drillWall =
    drillRuns.find(
      (run) =>
        !run.open &&
        run.side !== bench?.side &&
        run.side !== toolWall?.side &&
        run.side !== rackWall?.side &&
        claim(run, 0.24),
    ) ??
    // Four pieces and, in a tighter bay, three usable walls: a second clear run
    // on a wall already working beats another blank bay of plaster.
    drillRuns.find((run) => !run.open && !taken.has(runKey(run)) && claim(run, 0.24));
  if (drillWall) taken.add(runKey(drillWall));

  // Something hangs by every workshop door. It takes the free run beside the
  // opening — free meaning no other piece was given it, since at 1.7 m the
  // apron is above everything this kit stands against a wall.
  const doorSides = new Set(room.doorways.map((entry) => entry.side));
  const freeRuns = wallRuns(room, 1.9, 0.62).filter((run) => !run.open && !taken.has(runKey(run)));
  const pegRun = freeRuns.find((run) => doorSides.has(run.side)) ?? freeRuns[0];
  const pegDoor = pegRun
    ? room.doorways
        .filter((entry) => entry.side === pegRun.side)
        .sort(
          (left, right) =>
            Math.abs(left.offset - pegRun.center) - Math.abs(right.offset - pegRun.center),
        )[0]
    : undefined;
  // Pulled to the end of the run the doorway is at, and held far enough back
  // from it that the walking line through the opening stays clear.
  const railX = pegRun
    ? pegRun.center +
      (pegDoor
        ? Math.sign(pegDoor.offset - pegRun.center || 1) * Math.max(0, pegRun.length / 2 - 0.32)
        : 0)
    : 0;
  // Below the picture rail however low the storey is.
  const railY = Math.min(1.74, room.size.height - 0.7);

  const sideX = (side: Side | undefined) => (side === 'west' ? -1 : side === 'east' ? 1 : 0);
  const sideZ = (side: Side | undefined) => (side === 'north' ? -1 : side === 'south' ? 1 : 0);
  const blockedX = sideX(bench?.side);
  const blockedZ = sideZ(bench?.side);
  const pegX = sideX(toolWall?.side);
  const pegZ = sideZ(toolWall?.side);
  const rackX = sideX(rackWall?.side);
  const rackZ = sideZ(rackWall?.side);
  const drillX = sideX(drillWall?.side);
  const drillZ = sideZ(drillWall?.side);
  const spin = Math.floor(seededUnit(seed, 11) * CORNERS.length);
  const ordered = CORNERS.map((_, index) => CORNERS[(index + spin) % CORNERS.length]!);
  const horseCorner =
    ordered.find(
      (slot) =>
        slot.x !== blockedX &&
        slot.z !== blockedZ &&
        slot.x !== pegX &&
        slot.z !== pegZ &&
        slot.x !== rackX &&
        slot.z !== rackZ &&
        slot.x !== drillX &&
        slot.z !== drillZ,
    ) ??
    ordered.find(
      (slot) => slot.x !== blockedX && slot.z !== blockedZ && slot.x !== pegX && slot.z !== pegZ,
    ) ??
    ordered.find((slot) => slot.x !== blockedX && slot.z !== blockedZ) ??
    ordered[0]!;
  const horseFacing = Math.atan2(-horseCorner.x, -horseCorner.z);

  // How far the stool stands off the bench wall: clear of the bench front, and
  // never inside the anchor square however deep the room becomes.
  const stoolStandoff = bench
    ? Math.min(
        0.36 + BENCH_D / 2 + 0.3,
        Math.max(0.36 + BENCH_D / 2 + 0.12, wallDistance(room, bench.side) - ANCHOR_HALF - 0.2),
      )
    : 0;

  /* Slung high and clear: the bench, the rack and the pegboard all stand off
     their own walls, and stock at head height must not meet any of them. */
  const stock = overhead(room, seed, 111, { standoff: 0.72, headroom: 2.08, maxDrop: 0.3 });
  const stockSpan = Math.min(2.0, room.size.width - 1.2, room.size.depth - 1.2);

  return (
    <group>
      {stockSpan > 0.9 ? (
        <group
          position={[stock.x, 0, stock.z]}
          rotation={[0, room.size.width >= room.size.depth ? 0 : Math.PI / 2, 0]}
        >
          <OverheadStock mount={stock} span={stockSpan} seed={`${seed}-stock`} detail={detail} />
        </group>
      ) : null}

      {bench ? (
        <group
          position={wallFrame(room, bench.side).position}
          rotation={[0, wallFrame(room, bench.side).rotationY, 0]}
        >
          <group position={[bench.center, 0, 0.36]}>
            <Workbench
              length={benchLength}
              seed={`${seed}-bench`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {/* The strip of wall over the bench: what a walker at the bench is
              looking straight at, and the only surface here at hand height. */}
          {shelfWidth > 0.7 ? (
            <group position={[bench.center, 1.3, 0]}>
              <BenchShelf width={shelfWidth} seed={`${seed}-shelf`} detail={detail} />
            </group>
          ) : null}
          {/* Pulled up to the bench in the strip the deeper bay opened up. */}
          <ShopStool
            position={[bench.center + benchLength * 0.28, 0, stoolStandoff]}
            rotationY={seededRange(seed, 7, -0.6, 0.6)}
            detail={detail}
          />
          {/* Clamped across the end of the benchtop, arm swung out over it. */}
          <TaskLamp
            position={[bench.center - benchLength / 2 + 0.03, BENCH_H, 0.36 - 0.16]}
            rotationY={-Math.PI / 2 + seededRange(seed, 5, -0.12, 0.12)}
            cast={immersive}
          />
          {detail === 'high' ? (
            <>
              {/* Swept sawdust and offcuts under the working end of the bench. */}
              <Sawdust
                position={[bench.center - benchLength / 2 + 0.4, 0, 0.36 + 0.12]}
                seed={`${seed}-dust`}
                radius={0.28}
                detail={detail}
              />
              {/* Each chip owns a private block of sixteen salts.
                  The salts here used to be `index + 61/63/67/71/73`, which
                  overlap: chip 2 asked for width at salt 63 and chip 0 asked for
                  its x position at salt 63, so the same hash drove both and the
                  "variation" was correlated in a way that reads as a pattern.
                  Striding by more than the item count is the whole fix. */}
              {Array.from({ length: 3 }, (_, index) => (
                <Box
                  key={`chip-${index}`}
                  size={[seededRange(seed, index * 16 + 660, 0.14, 0.3), 0.032, 0.07]}
                  position={[
                    bench.center -
                      benchLength / 2 +
                      seededRange(seed, index * 16 + 661, 0.14, Math.max(0.2, benchLength - 0.2)),
                    0.016,
                    0.36 + seededRange(seed, index * 16 + 662, -0.08, 0.12),
                  ]}
                  rotation={[0, seededRange(seed, index * 16 + 663, -1.2, 1.2), 0]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 664, -0.16, 0.12))}
                  finish="timber"
                />
              ))}
            </>
          ) : null}
        </group>
      ) : null}

      {toolWall ? (
        <group
          position={wallFrame(room, toolWall.side).position}
          rotation={[0, wallFrame(room, toolWall.side).rotationY, 0]}
        >
          <group position={[toolWall.center, 1.52, 0.03]}>
            <Pegboard width={pegWidth} seed={`${seed}-peg`} detail={detail} immersive={immersive} />
          </group>
          <group position={[toolWall.center + chestOffset, 0, 0.26]}>
            <ToolChest accent={accent} detail={detail} />
          </group>
          {/* Stock of clamped-up work leaning against the wall at the other end
              of the run, where the chest used to sit on top of it. */}
          {detail === 'high' && Math.abs(chestOffset) > 0.5
            ? Array.from({ length: 3 }, (_, index) => (
                <Box
                  key={`lean-${index}`}
                  /* Kept under the pegboard's bottom edge at 1.06 m. */
                  size={[0.4 + index * 0.06, 0.8 + index * 0.09, 0.05]}
                  position={[
                    toolWall.center - chestOffset + seededRange(seed, index * 16 + 700, -0.1, 0.1),
                    (0.8 + index * 0.09) / 2,
                    0.1 + index * 0.055,
                  ]}
                  rotation={[
                    -0.06 - index * 0.014,
                    seededRange(seed, index * 16 + 701, -0.05, 0.05),
                    0,
                  ]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 702, -0.22, 0.06))}
                  finish="timber"
                />
              ))
            : null}
        </group>
      ) : null}

      {rackWall && detail !== 'low' ? (
        <group
          position={wallFrame(room, rackWall.side).position}
          rotation={[0, wallFrame(room, rackWall.side).rotationY, 0]}
        >
          <group position={[rackWall.center, 0, 0.02]}>
            <LumberRack width={rackWidth} seed={`${seed}-rack`} detail={detail} />
          </group>
          {detail === 'high' ? (
            <Sawdust
              position={[rackWall.center + rackWidth * 0.3, 0, 0.44]}
              seed={`${seed}-rack-dust`}
              radius={0.22}
              detail={detail}
            />
          ) : null}
        </group>
      ) : null}

      {drillWall ? (
        <group
          position={wallFrame(room, drillWall.side).position}
          rotation={[0, wallFrame(room, drillWall.side).rotationY, 0]}
        >
          {/* Stood off the wall by its own base depth, the way a drill has to be
              so the head can swing and the belt cover can come off. */}
          <group position={[drillWall.center, 0, 0.3]}>
            <PillarDrill
              accent={accent}
              seed={`${seed}-drill`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {pegRun && detail === 'high' ? (
        <group
          position={wallFrame(room, pegRun.side).position}
          rotation={[0, wallFrame(room, pegRun.side).rotationY, 0]}
        >
          <group position={[railX, railY, 0]}>
            <ApronPeg seed={`${seed}-apron`} />
          </group>
        </group>
      ) : null}

      <group
        position={[horseCorner.x * (halfWidth - 0.42), 0, horseCorner.z * (halfDepth - 0.48)]}
        rotation={[0, horseFacing, 0]}
      >
        <Sawhorse
          position={[-0.42, 0, 0]}
          rotationY={Math.PI / 2 + seededRange(seed, 31, -0.06, 0.06)}
          immersive={immersive}
        />
        <Sawhorse
          position={[0.42, 0, 0]}
          rotationY={Math.PI / 2 + seededRange(seed, 32, -0.06, 0.06)}
          immersive={immersive}
        />
        {/* Part-built frame resting across the horses. */}
        <group position={[0, 0.725, 0]} rotation={[0, seededRange(seed, 33, -0.05, 0.05), 0]}>
          <Box
            size={[1.1, 0.05, 0.08]}
            position={[0, 0, -0.22]}
            color={PALETTE.oakLight}
            finish="timber"
          />
          <Box
            size={[1.1, 0.05, 0.08]}
            position={[0, 0, 0.22]}
            color={PALETTE.oakLight}
            finish="timber"
          />
          <Box
            size={[0.08, 0.05, 0.44]}
            position={[-0.51, 0, 0]}
            color={shade(PALETTE.oakLight, -0.08)}
            finish="timber"
          />
          <Box
            size={[0.08, 0.05, 0.44]}
            position={[0.51, 0, 0]}
            color={shade(PALETTE.oakLight, -0.08)}
            finish="timber"
          />
          {detail === 'high' ? (
            <>
              <Box
                size={[0.62, 0.04, 0.07]}
                position={[0, 0.045, 0]}
                rotation={[0, 0.72, 0]}
                color={shade(PALETTE.oakPale, -0.04)}
                finish="timber"
              />
              {[-0.51, 0.51].flatMap((x) =>
                [-0.22, 0.22].map((z) => (
                  <Cylinder
                    key={`nail-${x}-${z}`}
                    position={[x, 0.03, z]}
                    radiusTop={0.008}
                    height={0.02}
                    segments={6}
                    color={PALETTE.steel}
                    finish="iron"
                    castShadow={false}
                  />
                )),
              )}
            </>
          ) : null}
        </group>
        {detail === 'high' ? (
          <>
            {Array.from({ length: 3 }, (_, index) => (
              <Box
                key={`pile-${index}`}
                size={[seededRange(seed, index * 16 + 740, 0.34, 0.6), 0.048, 0.11]}
                position={[
                  seededRange(seed, index * 16 + 741, -0.2, 0.2),
                  0.025 + index * 0.048,
                  0.46 + seededRange(seed, index * 16 + 742, -0.06, 0.06),
                ]}
                rotation={[0, seededRange(seed, index * 16 + 743, -0.5, 0.5), 0]}
                color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 744, -0.18, 0.06))}
                finish="timber"
              />
            ))}
            <Sawdust
              position={[0, 0, 0.2]}
              seed={`${seed}-horse-dust`}
              radius={0.34}
              detail={detail}
            />
            {/* Offcut bin: a boarded box of upright cut-offs. */}
            <group position={[0.06, 0, -0.4]}>
              <Box
                size={[0.36, 0.016, 0.3]}
                position={[0, 0.03, 0]}
                color={shade(PALETTE.oakPale, -0.3)}
                finish="timber"
              />
              {[-1, 1].map((sz) => (
                <Box
                  key={`bin-long-${sz}`}
                  size={[0.36, 0.36, 0.016]}
                  position={[0, 0.2, sz * 0.15]}
                  color={shade(PALETTE.oakPale, -0.22)}
                  finish="timber"
                />
              ))}
              {[-1, 1].map((sx) => (
                <Box
                  key={`bin-end-${sx}`}
                  size={[0.016, 0.36, 0.284]}
                  position={[sx * 0.18, 0.2, 0]}
                  color={shade(PALETTE.oakPale, -0.3)}
                  finish="timber"
                />
              ))}
              {Array.from({ length: 4 }, (_, index) => (
                <Box
                  key={index}
                  size={[0.05, 0.66, 0.05]}
                  position={[
                    seededRange(seed, index * 16 + 780, -0.1, 0.1),
                    0.36,
                    seededRange(seed, index * 16 + 781, -0.08, 0.08),
                  ]}
                  rotation={[
                    seededRange(seed, index * 16 + 782, -0.12, 0.12),
                    0,
                    seededRange(seed, index * 16 + 783, -0.12, 0.12),
                  ]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 784, -0.2, 0.05))}
                  finish="timber"
                />
              ))}
            </group>
          </>
        ) : null}
      </group>
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
