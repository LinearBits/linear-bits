/**
 * Gallery kit.
 *
 * A hung room. Works sit in moulded frames — an outer section against the wall,
 * a narrower gilt lip proud of it, a cream mount and a canvas set back in the
 * rebate — hung from picture-rail hooks on splayed wires, all on one museum
 * centre line. A slatted viewing bench with a leather squab faces the longest
 * wall, plinths carry small sculptures, and a brass picture light washes the
 * feature work.
 *
 * The hang skips the cutaway sides, because a work drawn on a wall the
 * dollhouse camera looks through would hang in mid-air. On foot those are
 * ordinary plastered walls with a window in the middle, and they were the only
 * bare ones in the room — so their piers carry a glazed wall case and the
 * visitors' book instead.
 */

import { PALETTE, seededRange, shade } from '../materials';
import { Rug } from '../primitives';
import type { RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { island, overhead, runAllocator, wallDistance, wallFrame, wallRuns } from '../layout';
import { RAIL_Y, CENTRE_LINE, HungWork, PictureLight, WallCase } from './gallery/wallWorks';
import {
  Bench,
  Plinth,
  Lectern,
  HandLists,
  FloorSculpture,
  SpotTrack,
} from './gallery/sculpturesAndFixtures';

/**
 * How far a plinth stands off the wall: half its own 0.36 m footprint plus the
 * corner a ±0.4 rad spin swings out, so it reads as touching the wall instead
 * of hovering the 0.1 m the old flat 0.34 left.
 */
const PLINTH_STANDOFF = 0.26;

/**
 * Where a wall case is centred. Below the museum centre line on purpose: a case
 * is read looking DOWN into it, and the walker's eye is at 1.52.
 */
const CASE_CENTRE = 1.29;

/**
 * How far the desk stands off the wall: half its own 0.34 m top, so its back
 * edge is let into the plaster the way the plinths are rather than hovering.
 */
const LECTERN_STANDOFF = 0.2;

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: shade(PALETTE.plaster, 0.03),
  wainscot: PALETTE.wool,
  ceiling: PALETTE.trim,
  grain: 'z',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const hangRuns = wallRuns(room, 1.9, 0.42).filter((run) => !run.open);
  const floorRuns = wallRuns(room, 0.5, 0.7);
  const { take } = runAllocator(room, floorRuns);

  const benchRun = take(0.86, 0.7);
  const plinthA = take(0.5, 0.28);
  const plinthB = take(0.5, 0.28);
  // A third plinth once the room has a fourth free pocket to stand it in. The
  // extra floor a 3.7 × 4.05 m bay buys is display space, not circulation.
  const plinthC = take(0.5, 0.28);

  // The walls the hang skips. A cutaway side is a real plastered wall the
  // moment you are inside on foot — it is what you turn round into — but every
  // run on one is dropped from `hangRuns`, so it was the only bare plaster
  // left in the room. Read at case height, so the window in the middle is
  // already cut out and what is left are its two piers. Only a corner room's
  // SECOND cut-away side answers here: `wallRuns` never offers the one the
  // doorway camera looks through.
  const bareRuns = wallRuns(room, CASE_CENTRE, 0.7).filter((run) => run.open);
  const caseRun = bareRuns[0];
  // The desk wants the OTHER bare wall, so a room with two of them has both
  // holding something; failing that the far pier of the same wall, and failing
  // that — a room with no cutaway side has no bare wall — whatever pocket of
  // floor the bench and the plinths have left.
  const deskRun =
    bareRuns.find((run) => run.side !== caseRun?.side) ?? bareRuns[1] ?? take(0.72, 0.28);

  // Space the hang so the whole room stays inside the mesh budget: widen the
  // pitch until the total number of works fits. The budget itself is scaled to
  // the room — a bigger gallery with the same fifteen works just reads as more
  // bare wall between them.
  const budget = (room.size.width + room.size.depth) / 6.8;
  const maxWorks = Math.round((detail === 'low' ? 9 : 15) * budget);
  const slotsAt = (value: number) =>
    hangRuns.reduce((total, run) => total + Math.max(1, Math.floor(run.length / value)), 0);
  let pitch = detail === 'low' ? 0.92 : 0.66;
  while (pitch < 2.4 && slotsAt(pitch) > maxWorks) pitch += 0.08;

  const featureRun = hangRuns[0];
  const featureSlots = featureRun ? Math.max(1, Math.floor(featureRun.length / pitch)) : 1;
  const featureIndex = Math.floor(featureSlots / 2);
  const featureX = featureRun
    ? featureRun.center -
      featureRun.length / 2 +
      (featureRun.length / featureSlots) * (featureIndex + 0.5)
    : 0;
  const runner = room.size.depth > room.size.width;

  // Keep the bench clear of the 1.4 m anchor square in the middle of the room.
  const benchStandoff = benchRun
    ? Math.max(0.12, Math.min(0.6, wallDistance(room, benchRun.side) - 0.95))
    : 0.4;
  const benchLength = benchRun ? Math.min(1.8, benchRun.length - 0.04) : 0;

  /* The centre piece stands on whatever floor the bench, plinths and lectern
     have left, and skips entirely when the room genuinely has none — a gallery
     with a sculpture jammed into a doorway is worse than one without. */
  const centre = island(room, { width: 0.6, depth: 0.6 }, seed, 61, { standoff: 0.34 });
  const track = overhead(room, seed, 63, { standoff: 0.6, headroom: 2.14, maxDrop: 0.34 });
  const trackLength = Math.min(1.3, room.size.width - 1.4, room.size.depth - 1.4);

  return (
    <group>
      <group position={[0, 0.012, 0]} rotation={[0, seededRange(seed, 3, -0.02, 0.02), 0]}>
        <Rug
          width={
            runner ? Math.min(1.24, room.size.width * 0.32) : Math.min(2.9, room.size.width - 0.9)
          }
          depth={
            runner ? Math.min(3.0, room.size.depth - 0.85) : Math.min(1.24, room.size.depth * 0.32)
          }
          color={shade(accent, -0.3)}
          field={shade(PALETTE.wool, -0.28)}
        />
      </group>

      {trackLength > 0.6 ? (
        <group position={[track.x, 0, track.z]} rotation={[0, seededRange(seed, 65, -0.1, 0.1), 0]}>
          <SpotTrack mount={track} length={trackLength} detail={detail} />
        </group>
      ) : null}

      {centre ? (
        <group
          position={[centre.x, 0, centre.z]}
          rotation={[0, seededRange(seed, 67, -0.6, 0.6), 0]}
        >
          <FloorSculpture seed={`${seed}-centre`} accent={accent} detail={detail} />
        </group>
      ) : null}

      {hangRuns.map((run, runIndex) => {
        const frame = wallFrame(room, run.side);
        const slots = Math.max(1, Math.floor(run.length / pitch));
        const step = run.length / slots;
        return (
          <group
            key={`${run.side}-${runIndex}`}
            position={frame.position}
            rotation={[0, frame.rotationY, 0]}
          >
            {Array.from({ length: slots }, (_, index) => {
              const salt = runIndex * 31 + index * 7;
              const drift = seededRange(seed, salt + 4, -step * 0.06, step * 0.06);
              const x = run.center - run.length / 2 + step * (index + 0.5) + drift;
              const feature = runIndex === 0 && index === featureIndex;
              const width = Math.min(
                step - 0.18,
                feature
                  ? seededRange(seed, salt + 1, 0.5, 0.68)
                  : seededRange(seed, salt + 1, 0.3, 0.56),
              );
              const height = width * seededRange(seed, salt + 2, 0.68, 1.44);
              // A work has to finish clear of the picture rail it hangs from,
              // which is itself set from the storey height.
              if (width < 0.16 || CENTRE_LINE + height / 2 > RAIL_Y - 0.08) return null;
              return (
                <HungWork
                  key={index}
                  x={x}
                  width={width}
                  height={height}
                  seed={`${seed}-${runIndex}-${index}`}
                  accent={accent}
                  feature={feature}
                  detail={detail}
                  immersive={immersive}
                />
              );
            })}
          </group>
        );
      })}

      {featureRun ? (
        <group
          position={wallFrame(room, featureRun.side).position}
          rotation={[0, wallFrame(room, featureRun.side).rotationY, 0]}
        >
          <PictureLight
            position={[featureX, 1.99, 0.04]}
            width={Math.min(featureRun.length, 0.6)}
            cast={immersive}
            detail={detail}
          />
        </group>
      ) : null}

      {benchRun ? (
        <group
          position={wallFrame(room, benchRun.side).position}
          rotation={[0, wallFrame(room, benchRun.side).rotationY, 0]}
        >
          <group position={[benchRun.center, 0, benchStandoff]}>
            <Bench length={benchLength} detail={detail} />
            {/* The squab stops short of the slat ends, and a bare slat end is
                where anything gets put down. This is where the last person
                round the room left theirs — and it used to be gated on
                `immersive`, so the doorway view, which is how a learner first
                sees the room, showed no trace of anybody having been in it.
                Three meshes is not a detail level. */}
            <group position={[benchLength / 2 - 0.1, 0.45, seededRange(seed, 51, -0.05, 0.05)]}>
              <HandLists seed={`${seed}-lists`} accent={accent} />
            </group>
          </group>
        </group>
      ) : null}

      {plinthA ? (
        <group
          position={wallFrame(room, plinthA.side).position}
          rotation={[0, wallFrame(room, plinthA.side).rotationY, 0]}
        >
          <group
            position={[plinthA.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 41, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-a`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {plinthB && detail !== 'low' ? (
        <group
          position={wallFrame(room, plinthB.side).position}
          rotation={[0, wallFrame(room, plinthB.side).rotationY, 0]}
        >
          <group
            position={[plinthB.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 43, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-b`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {plinthC && detail === 'high' ? (
        <group
          position={wallFrame(room, plinthC.side).position}
          rotation={[0, wallFrame(room, plinthC.side).rotationY, 0]}
        >
          <group
            position={[plinthC.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 47, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-c`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {caseRun ? (
        <group
          position={wallFrame(room, caseRun.side).position}
          rotation={[0, wallFrame(room, caseRun.side).rotationY, 0]}
        >
          <group position={[caseRun.center, CASE_CENTRE, 0]}>
            {/* The margin is the window architrave one side and the return of
                the next wall the other; 0.72 is as wide as a pier ever gives. */}
            <WallCase
              width={Math.min(0.72, caseRun.length - 0.24)}
              seed={`${seed}-case`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {deskRun ? (
        <group
          position={wallFrame(room, deskRun.side).position}
          rotation={[0, wallFrame(room, deskRun.side).rotationY, 0]}
        >
          <group
            position={[deskRun.center, 0, LECTERN_STANDOFF]}
            rotation={[0, seededRange(seed, 53, -0.09, 0.09), 0]}
          >
            <Lectern seed={`${seed}-desk`} accent={accent} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
