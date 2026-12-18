/**
 * Bedroom kit.
 *
 * A frame-and-panel bed with turned posts, a mattress with a piped side seam,
 * a duvet whose top edge is turned back to show its lining, and plump piped
 * pillows; nightstands with proud drawers and brass knobs wherever the doorways
 * leave room (a brass reading lamp over the headboard when they don't); a chest
 * of drawers with graduated fronts standing proud of the carcass; a panelled
 * wardrobe with real stiles and rails; a cheval mirror, a bedside rug and a
 * pair of slippers.
 *
 * Furniture is allocated to free wall runs and claims the corners it reaches,
 * so two pieces never end up in the same corner of the room.
 *
 * The wall the doorway is in gets what a bedroom hangs there and nothing else
 * will fit: a shallow cupboard screwed to the plaster with an open shelf under
 * it — chamberstick, tumbler, a towel over the front edge — and the nightgown
 * on a single peg the other side of the door.
 */

import { PALETTE, seededRange, seededUnit, shade } from '../materials';
import { Box, Rug, SoftBox } from '../primitives';
import type { RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { overhead, runAllocator } from '../floorPlan';
import { wallDistance, endCorner, wallFrame, wallHalf, wallRuns, type Run } from '../wallPlan';
import { BED_TIMBER, Bed, Nightstand, ReadingLamp } from './sleeping/bedAndNightstand';
import {
  Wardrobe,
  ChestOfDrawers,
  HangingCupboard,
  WardrobeTop,
  ChestTop,
} from './sleeping/storageFurniture';
import {
  ChevalMirror,
  BedroomChair,
  Slipper,
  NightgownPeg,
  CeilingShade,
} from './sleeping/seatingAndFixtures';

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.92;

/**
 * How far a corner piece reaches back along the NEXT wall, measured from where
 * that wall's runs stop rather than from the corner itself — `wallHalf` already
 * sits 0.14 inside the corner, and counting the return from the plaster would
 * charge that margin twice. The wardrobe is the worst of them: 0.56 deep
 * standing 0.34 off its own wall, so 0.62 from the plaster and 0.48 past the
 * end of the runs, plus a knuckle's clearance to hang something beside it.
 */
const CORNER_RETURN = 0.52;

const surfaces: RoomSurfaces = {
  floor: 'carpet',
  wall: PALETTE.plaster,
  wainscot: shade(PALETTE.linen, -0.03),
  ceiling: PALETTE.trim,
  grain: 'z',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const runs = wallRuns(room, 1.95, 0.66);
  const { take, used } = runAllocator(room, runs);

  const bedRun = take(0.86, 0.7);
  const bedSide = bedRun?.side ?? 'north';
  const bedHalf = wallHalf(room, bedSide);
  // The bed can only be as wide as the wall left over once the anchor square is
  // subtracted from one end of it — 1.32 m was a flat guess that pushed the
  // frame over the plinth in every bay narrower than about 4 m.
  const bedWidth = bedRun
    ? Math.min(1.32, Math.max(0.9, bedRun.length - 0.04), Math.max(0.9, bedHalf - ANCHOR_HALF))
    : 0.94;
  // Real bed length, but never long enough to charge into the opposite wall.
  const bedLength = Math.min(1.96, wallDistance(room, bedSide) * 2 - 0.5);
  const preferred =
    Math.sign(bedRun?.center || 1) *
    Math.max(Math.abs(bedRun?.center ?? 0), ANCHOR_HALF + bedWidth / 2);
  const lateral = bedRun
    ? Math.min(
        Math.max(preferred, bedRun.center - bedRun.length / 2 + bedWidth / 2),
        bedRun.center + bedRun.length / 2 - bedWidth / 2,
      )
    : 0;
  const clampedLateral = Math.min(
    Math.max(lateral, -bedHalf + bedWidth / 2),
    bedHalf - bedWidth / 2,
  );

  const standFits = (offset: number): boolean => {
    if (!bedRun) return false;
    const from = offset - 0.24;
    const to = offset + 0.24;
    return (
      from > bedRun.center - bedRun.length / 2 - 0.02 &&
      to < bedRun.center + bedRun.length / 2 + 0.02
    );
  };
  const leftStand = clampedLateral - bedWidth / 2 - 0.28;
  const rightStand = clampedLateral + bedWidth / 2 + 0.28;
  const stands = [leftStand, rightStand].filter(standFits);

  const wardrobeRun = take(0.72, 0.62);
  const chestRun = take(0.7, 0.55);
  const mirrorRun = take(0.5, 0.34);

  // Nothing above has ever touched the wall the doorway is in. `take` hands out
  // a corner along with every run, so once the bed, wardrobe, chest and cheval
  // hold the four corners it refuses everything afterwards, however much bare
  // plaster is left between them — and that plaster is exactly what the walker
  // turns round into.
  //
  // Hung, the corner is a different question. Only a piece that stands PAST the
  // height the joinery hangs at is in the way: the wardrobe, the cheval, and
  // the headboard post at the bed's corner. The chest tops out at 0.89 and the
  // nightstand lamps just under a metre, so both pass beneath it.
  const tallCorners = new Set<string>();
  const noteTall = (run: Run | undefined, halfLength: number) => {
    if (!run) return;
    const half = wallHalf(room, run.side);
    const reach = Math.min(halfLength, run.length / 2);
    if (run.center - reach < -half + 0.44) tallCorners.add(endCorner(run.side, -1));
    if (run.center + reach > half - 0.44) tallCorners.add(endCorner(run.side, 1));
  };
  noteTall(bedRun, 0.7);
  noteTall(wardrobeRun, 0.62);
  noteTall(mirrorRun, 0.34);

  /**
   * A stretch of bare wall to hang something on, measured from the doorway end.
   *
   * The far side of an opening is the one part of a pierced wall guaranteed to
   * stay clear — nothing may block a door — and it is where a hand puts things
   * anyway. An end that runs into a corner one of the tall pieces holds gets
   * pulled in past its return first; a run bounded at both ends the same way
   * has no near side, so that one centres.
   */
  const hang = (width: number): { run: Run; center: number } | undefined => {
    for (const run of runs) {
      if (used.has(run)) continue;
      const half = wallHalf(room, run.side);
      const low = run.center - run.length / 2;
      const high = run.center + run.length / 2;
      const from = tallCorners.has(endCorner(run.side, -1))
        ? Math.max(low, -half + CORNER_RETURN)
        : low;
      const to = tallCorners.has(endCorner(run.side, 1))
        ? Math.min(high, half - CORNER_RETURN)
        : high;
      if (to - from < width + 0.06) continue;
      used.add(run);
      const lowOpen = low > -half + 0.02;
      const highOpen = high < half - 0.02;
      if (lowOpen === highOpen) return { run, center: (from + to) / 2 };
      return { run, center: lowOpen ? from + width / 2 + 0.05 : to - width / 2 - 0.05 };
    }
    return undefined;
  };

  // Joinery in this house stops under the picture rail, and RoomShell hangs
  // that rail 0.42 below the ceiling — so the cupboard reads its height off the
  // room instead of guessing one, and a lower bay simply hangs it lower.
  const railY = room.size.height - 0.42;
  const cupHeight = 0.5;
  const cupTop = railY - 0.06;
  // Below this the shelf would land in the top of a chest of drawers.
  const cupboard = cupTop - cupHeight > 1.28 ? hang(0.56) : undefined;
  const peg = hang(0.3);
  const pegY = Math.min(1.62, railY - 0.4);

  const bedFrame = bedRun ? wallFrame(room, bedRun.side) : null;
  const rugSide = clampedLateral <= 0 ? 1 : -1;

  // Bedside rug: sized and stood off the wall from the strip between the bed
  // wall and the anchor square, instead of a fixed 0.72 × 1.34 m at 0.95 m —
  // which slid its corner under the plinth as soon as the room grew.
  const bedWallDistance = wallDistance(room, bedSide);
  const rugDepth = Math.min(1.34, Math.max(0.72, bedWallDistance - ANCHOR_HALF - 0.12));
  const rugWidth = Math.min(0.82, Math.max(0.52, Math.abs(clampedLateral) - bedWidth / 2 - 0.08));
  const rugStandoff = 0.08 + rugDepth / 2;

  // The far end of the bed wall, which a 3.7 m bay leaves genuinely empty once
  // the bed is pushed clear of the middle: that is where the chair goes.
  const chairDir: 1 | -1 = clampedLateral > 0 ? -1 : 1;
  const towardChair = (value: number) => chairDir * value;
  // Bounded by the RUN, not just the wall, so the chair can never drift across
  // the doorway that split the run in the first place.
  const chairU = Math.min(
    bedHalf - 0.4,
    bedRun ? towardChair(bedRun.center) + bedRun.length / 2 - 0.34 : 0,
  );
  const occupiedU = Math.max(
    towardChair(clampedLateral) + bedWidth / 2,
    ...stands.map((offset) => towardChair(offset) + 0.24),
  );
  const chairLateral = bedRun && chairU - 0.32 > occupiedU + 0.16 ? towardChair(chairU) : null;
  const chairStandoff = Math.min(0.44, Math.max(0.34, bedWallDistance - ANCHOR_HALF - 0.32));

  /* Hung nearer the ceiling than most fixtures in the house: a bedroom shade is
     wide, and the bed and the wardrobe are both under it. */
  const shadeMount = overhead(room, seed, 81, { standoff: 0.5, headroom: 2.02, maxDrop: 0.42 });
  const wardrobeWidth = wardrobeRun ? Math.min(1.32, wardrobeRun.length - 0.06) : 0;
  const chestWidth = chestRun ? Math.min(1.16, chestRun.length - 0.06) : 0;

  return (
    <group>
      <group position={[shadeMount.x, 0, shadeMount.z]}>
        <CeilingShade mount={shadeMount} detail={detail} />
      </group>

      {bedRun && bedFrame ? (
        <group position={bedFrame.position} rotation={[0, bedFrame.rotationY, 0]}>
          <group position={[clampedLateral, 0, 0.04]}>
            <Bed width={bedWidth} length={bedLength} accent={accent} detail={detail} />
          </group>
          {stands.map((offset, index) => (
            <Nightstand
              key={offset}
              position={[offset, 0, 0.3]}
              rotationY={0}
              cast={immersive && index === 0}
              detail={detail}
              immersive={immersive}
            />
          ))}
          {stands.length === 0 ? (
            <ReadingLamp
              position={[clampedLateral + bedWidth / 2 - 0.12, 1.44, 0.05]}
              cast={immersive}
            />
          ) : null}
          <group
            position={[
              clampedLateral + rugSide * (bedWidth / 2 + rugWidth / 2 + 0.06),
              0.015,
              rugStandoff,
            ]}
          >
            <Rug
              width={rugWidth}
              depth={rugDepth}
              color={shade(accent, -0.18)}
              field={shade(PALETTE.wool, -0.24)}
            />
            {detail === 'high' ? (
              <>
                <Slipper position={[-0.09, 0.03, -rugDepth * 0.26]} rotationY={0.24} />
                <Slipper position={[0.08, 0.03, -rugDepth * 0.22]} rotationY={-0.18} />
              </>
            ) : null}
          </group>
          {chairLateral !== null && detail !== 'low' ? (
            <group
              position={[chairLateral, 0, chairStandoff]}
              rotation={[0, chairDir * -0.42 + seededRange(seed, 15, -0.12, 0.12), 0]}
            >
              <BedroomChair accent={accent} seed={`${seed}-chair`} detail={detail} />
            </group>
          ) : null}
        </group>
      ) : null}

      {wardrobeRun ? (
        <group
          position={wallFrame(room, wardrobeRun.side).position}
          rotation={[0, wallFrame(room, wardrobeRun.side).rotationY, 0]}
        >
          <group position={[wardrobeRun.center, 0, 0.34]}>
            <Wardrobe
              width={wardrobeWidth}
              seed={`${seed}-wardrobe`}
              detail={detail}
              immersive={immersive}
            />
            {/* The cornice top face, 1.961 m up. */}
            <group position={[0, 1.961, 0]}>
              <WardrobeTop seed={`${seed}-top`} width={wardrobeWidth} detail={detail} />
            </group>
          </group>
        </group>
      ) : null}

      {chestRun ? (
        <group
          position={wallFrame(room, chestRun.side).position}
          rotation={[0, wallFrame(room, chestRun.side).rotationY, 0]}
        >
          <group position={[chestRun.center, 0, 0.29]}>
            <ChestOfDrawers
              width={chestWidth}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
            {/* The chest's own top face. */}
            <group position={[0, 0.885, 0]}>
              <ChestTop
                seed={`${seed}-chest-top`}
                width={chestWidth}
                accent={accent}
                detail={detail}
              />
            </group>
          </group>
        </group>
      ) : null}

      {mirrorRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, mirrorRun.side).position}
          rotation={[0, wallFrame(room, mirrorRun.side).rotationY, 0]}
        >
          <group
            position={[mirrorRun.center, 0, 0.32]}
            rotation={[0, seededRange(seed, 9, -0.5, 0.5), 0]}
          >
            <ChevalMirror detail={detail} />
          </group>
        </group>
      ) : null}

      {detail === 'high' && seededUnit(seed, 13) > 0.4 && chestRun ? (
        <group
          position={wallFrame(room, chestRun.side).position}
          rotation={[0, wallFrame(room, chestRun.side).rotationY, 0]}
        >
          <group position={[chestRun.center, 1.72, 0.04]}>
            <SoftBox
              size={[0.46, 0.56, 0.045]}
              radius={0.014}
              smoothness={2}
              color={shade(BED_TIMBER, 0.1)}
              finish="polishedTimber"
            />
            <Box
              size={[0.4, 0.5, 0.016]}
              position={[0, 0, 0.028]}
              color={shade(BED_TIMBER, 0.24)}
              finish="polishedTimber"
              castShadow={false}
            />
            <Box
              size={[0.34, 0.44, 0.014]}
              position={[0, 0, 0.038]}
              color={shade(PALETTE.linen, 0.06)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.21, 0.25, 0.01]}
              position={[0, 0.02, 0.047]}
              color={shade(accent, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          </group>
        </group>
      ) : null}

      {cupboard ? (
        <group
          position={wallFrame(room, cupboard.run.side).position}
          rotation={[0, wallFrame(room, cupboard.run.side).rotationY, 0]}
        >
          {/* Screwed to the plaster, so it clears the skirting the standing
              furniture has to hold off for. */}
          <group position={[cupboard.center, cupTop - cupHeight - 0.05, 0.012]}>
            <HangingCupboard
              width={0.56}
              height={cupHeight}
              accent={accent}
              seed={`${seed}-cupboard`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {peg ? (
        <group
          position={wallFrame(room, peg.run.side).position}
          rotation={[0, wallFrame(room, peg.run.side).rotationY, 0]}
        >
          <group position={[peg.center, pegY, 0.012]}>
            <NightgownPeg seed={`${seed}-gown`} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
