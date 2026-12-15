/**
 * Professor Quest's Dig — backtracking.
 *
 * A dig pit floored with six trapdoors in two columns, and the Professor
 * working down the aisle between them. At every door the order is the
 * skeleton's: plant a flag in the door's peg (choose), kneel, heave the lid
 * and peer in (recurse), and when the cell shows the red dead-end plate,
 * lower the lid and PULL the flag back out (unchoose) before stepping to the
 * next door — so each door is tried from a clean frame. The third or fourth
 * door (seeded) holds the idol: it rises glowing, his arms go up, and the dig
 * resets. The south row wears chalk crosses — pruned, and never opened.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange, shade } from '../../shared/materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { ProfessorQuest } from '../cast/citizens';
import { CAST_HEIGHT } from '../cast/types';
import {
  SKELETON,
  poseCharacter,
  useCharacterRig,
  type CharacterRig,
} from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Cone, Ring, STAGE_TOP, glow, hold, ikArm, mix, toFigureSpace } from '../shared';

const DEG = Math.PI / 180;
const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

/* ------------------------------------------------------------------ *
 * The pit
 *
 * Two columns of doors either side of a 0.24 m aisle, three rows deep. A
 * door is addressed by index: even doors are the west column, odd the east,
 * and `index >> 1` is the row from north to south.
 * ------------------------------------------------------------------ */

const PIT_TOP = STAGE_TOP + 0.03;
const PIT_SIZE: Vec3 = [0.8, 0.03, 0.74];
const PIT_Z = -0.04;
const DOOR_X = 0.24;
const ROW_Z: readonly number[] = [-0.27, -0.04, 0.19];
const DOORS: readonly number[] = [0, 1, 2, 3, 4, 5];

const FRAME_OUTER: [number, number] = [0.24, 0.2];
const FRAME_RAIL = 0.02;
const FRAME_HEIGHT = 0.03;
const LID_SIZE: Vec3 = [0.2, 0.012, 0.16];
/** Hinge height: the lid's top face lies flush with the rails when shut. */
const LID_Y = PIT_TOP + FRAME_HEIGHT - LID_SIZE[1]! / 2;
const LID_OPEN = 95 * DEG;
const POST_HEIGHT = 0.06;
const POST_TOP = PIT_TOP + FRAME_HEIGHT + POST_HEIGHT;
const FLAG_HEIGHT = 0.17;
/** How far a flag rides above its socket while it is being planted or pulled. */
const FLAG_LIFT = 0.07;
const IDOL_RISE = 0.2;

const SAND = '#c9a97a';
const SAND_DEEP = '#5a4a36';
const CHALK = '#f1e7ce';
const DEAD_END = '#d9483b';
const GOLD = '#e8c25a';

/** −1 for the west column, +1 for the east. */
function doorSide(door: number): -1 | 1 {
  return door % 2 === 0 ? -1 : 1;
}

function doorRowZ(door: number): number {
  return ROW_Z[door >> 1]!;
}

/** The peg post stands mid-way along the frame's south rail, clear of the lid's swing and of a kneeling body. */
function postAt(door: number): Vec3 {
  return [doorSide(door) * DOOR_X, PIT_TOP + FRAME_HEIGHT, doorRowZ(door) + 0.09];
}

/** Where the flag is gripped: on the pole just above the socket, plus however far the flag is riding. */
function pegGrip(door: number, lift: number): Vec3 {
  const [x, , z] = postAt(door);
  return [x, POST_TOP + 0.035 + lift, z];
}

/**
 * Where a hand holds the lid: a point on its free edge, `inset` from the
 * aisle-side corner, followed round the hinge as the lid opens. The hinge
 * runs along x on the door's north edge and the lid turns about it by −θ, so
 * the free edge rises over the hinge to the north and the cell stays open to
 * the south — and to the viewer.
 */
function lidGrip(door: number, theta: number, inset: number): Vec3 {
  const side = doorSide(door);
  const y = 0.01 * Math.cos(theta) + LID_SIZE[2]! * Math.sin(theta);
  const z = -0.01 * Math.sin(theta) + LID_SIZE[2]! * Math.cos(theta);
  return [
    side * (DOOR_X - LID_SIZE[0]! / 2 + inset),
    LID_Y + y,
    doorRowZ(door) - LID_SIZE[2]! / 2 + z,
  ];
}

/** Both hands heave the lid: the near one at the corner, the far one a hand's width along the edge. */
const LID_GRIP_NEAR = 0.02;
const LID_GRIP_FAR = 0.065;

/* ------------------------------------------------------------------ *
 * The search
 *
 * The visit order is the aisle walked south: west, east, next row. The idol
 * waits under the third or fourth door tried; every door before it is a dead
 * end, and the south row is pruned — chalked, never opened.
 * ------------------------------------------------------------------ */

const VISIT: readonly number[] = [0, 1, 2, 3];
const IDOL_STOP = seededPick('quest-dig', 1, [2, 3]);
const IDOL_DOOR = VISIT[IDOL_STOP]!;
const DEAD_DOORS: readonly number[] = VISIT.slice(0, IDOL_STOP);
const TRIED_DOORS: readonly number[] = VISIT.slice(0, IDOL_STOP + 1);
const PRUNED_DOORS: readonly number[] = [4, 5];

const QUEST_SCALE = 0.95;
/** Body space (the rig's 0.95 m) → stage metres at Quest's canon height. */
const BODY = (CAST_HEIGHT['professor-quest']! / 0.95) * QUEST_SCALE;

/** Where he kneels to work a door: on the aisle, knees a hand from the frame rail. */
function standAt(door: number): Vec3 {
  return [doorSide(door) * 0.05, PIT_TOP, doorRowZ(door)];
}

/** The figure faces +z at yaw 0, so facing a column is ±π/2. */
function doorYaw(door: number): number {
  return doorSide(door) * (Math.PI / 2);
}

type StepKind = 'dead' | 'idol' | 'reset';
type Step = Readonly<{
  kind: StepKind;
  door: number;
  start: number;
  length: number;
  from: Vec3;
  to: Vec3;
  walkYaw: number;
  faceYaw: number;
}>;

const DEAD_BEAT = 3.5;
const IDOL_BEAT = 3.6;
const RESET_BEAT = 2.6;
const START = standAt(VISIT[0]!);

function walkYawBetween(from: Vec3, to: Vec3, fallback: number): number {
  const dx = to[0]! - from[0]!;
  const dz = to[2]! - from[2]!;
  return Math.hypot(dx, dz) < 0.02 ? fallback : Math.atan2(dx, dz);
}

const STEPS: readonly Step[] = (() => {
  const steps: Step[] = [];
  let start = 0;
  let from = START;
  TRIED_DOORS.forEach((door, index) => {
    const idol = index === IDOL_STOP;
    const to = standAt(door);
    const faceYaw = doorYaw(door);
    steps.push({
      kind: idol ? 'idol' : 'dead',
      door,
      start,
      length: idol ? IDOL_BEAT : DEAD_BEAT,
      from,
      to,
      walkYaw: walkYawBetween(from, to, faceYaw),
      faceYaw,
    });
    start += idol ? IDOL_BEAT : DEAD_BEAT;
    from = to;
  });
  const home = walkYawBetween(from, START, Math.PI);
  steps.push({
    kind: 'reset',
    door: IDOL_DOOR,
    start,
    length: RESET_BEAT,
    from,
    to: START,
    walkYaw: home,
    faceYaw: home,
  });
  return steps;
})();
const CYCLE = STEPS.reduce((sum, step) => sum + step.length, 0);

/** Idle freezes the first door mid-heave: flag planted, lid half up, the Professor kneeling over it and peering in. */
const IDLE_TIME = STEPS[0]!.start + 1.65;

/** Shortest-arc turn, so a half turn never goes the long way round through the back wall. */
function turn(from: number, to: number, t: number): number {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * t;
}

/* ------------------------------------------------------------------ *
 * Posture
 *
 * A 0.72 m figure standing on the aisle cannot get a hand down to a shut
 * trapdoor, and `crouch` alone leaves the shoulders a third of a metre short.
 * So he KNEELS (shins folded back, root dropped to the knee) and BOWS from
 * the waist — the chest group holds the arms and head, so pitching it about
 * a hip pivot brings the shoulders down and forward without tipping the
 * legs. The bow eases off as the lid comes up, which is how a person lifts a
 * hatch: leaning back with it.
 * ------------------------------------------------------------------ */

const KNEE_FOLD = 1.25;
/** Knee joint on the floor, less the thigh's radius so the trouser sits on it rather than in it. */
const KNEEL_DROP = SKELETON.knee - 0.05;
/** Where the waist bends: just above the hip joint, inside the overlap of the hip and waist blocks. */
const CHEST_PIVOT = SKELETON.hip + 0.02;
/** Bow at the shut lid, at the peg, and once the lid is up; radians from upright. */
const BOW_LID = 1.05;
const BOW_PEG = 0.55;
const BOW_OPEN = 0.2;

function kneel(rig: CharacterRig, amount: number): void {
  const fold = KNEE_FOLD * amount;
  if (rig.leftLeg.current) rig.leftLeg.current.rotation.set(0, 0, -0.1 * amount);
  if (rig.rightLeg.current) rig.rightLeg.current.rotation.set(0, 0, 0.1 * amount);
  if (rig.leftShin.current) rig.leftShin.current.rotation.x = fold;
  if (rig.rightShin.current) rig.rightShin.current.rotation.x = fold;
  // Squared so the feet fold up before the body comes down, instead of the shoes ploughing through the slab.
  if (rig.root.current) rig.root.current.position.y = -KNEEL_DROP * amount * amount;
}

/** Pitches the chest about `CHEST_PIVOT`, on top of whatever breath `poseCharacter` gave it. */
function bow(rig: CharacterRig, angle: number): void {
  const chest = rig.chest.current;
  if (!chest) return;
  chest.position.y += CHEST_PIVOT * (1 - Math.cos(angle));
  chest.position.z = -CHEST_PIVOT * Math.sin(angle);
  chest.rotation.x = angle;
}

/**
 * A stage-space point in the chest's own space — undo the figure's placement
 * and yaw, the root's kneel drop, then the bow about its pivot — because the
 * shoulders the arms swing from are all inside that bow.
 */
function inChest(target: Vec3, at: Vec3, yaw: number, rootY: number, angle: number): Vec3 {
  const [x, y, z] = toFigureSpace(target, at, yaw, BODY);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dy = y - rootY - CHEST_PIVOT * (1 - c);
  const dz = z + CHEST_PIVOT * s;
  return [x, dy * c + dz * s, -dy * s + dz * c];
}

// Scratch for `handTo`, hoisted: a reach is solved twice a frame for the life of the district.
const reachEuler = new THREE.Euler();
const reachPose = new THREE.Quaternion();
/** The elbow's natural side of the shoulder→hand line, per arm: back, up and out. */
const ELBOW_OUT: Readonly<Record<-1 | 1, Vec3>> = { [-1]: [-0.5, 0.35, -1], [1]: [0.5, 0.35, -1] };

/**
 * Puts the HAND on a chest-space point, weighted against the pose the arm
 * already holds. `reachFor` aims a STRAIGHT arm, so any target inside its
 * length is overshot by the difference; this is the two-bone `ikArm` solve
 * instead, blended in through the shoulder's quaternion so a reach that
 * starts mid-swing arrives without a flip.
 */
function handTo(rig: CharacterRig, side: -1 | 1, target: Vec3, weight: number): void {
  if (weight <= 0) return;
  const shoulder = side < 0 ? rig.leftArm : rig.rightArm;
  const elbow = side < 0 ? rig.leftForearm : rig.rightForearm;
  if (!shoulder.current || !elbow.current) return;
  const [pitch, yaw, roll, bend] = ikArm(side, target, ELBOW_OUT[side]!);
  reachPose.setFromEuler(reachEuler.set(pitch, yaw, roll, 'XYZ'));
  shoulder.current.quaternion.slerp(reachPose, weight);
  elbow.current.rotation.x = lerp(elbow.current.rotation.x, bend, weight);
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

type DoorProps = {
  door: number;
  fine: boolean;
  deadEnd: boolean;
  pruned: boolean;
  lid: (node: THREE.Group | null) => void;
  panel: (node: THREE.Group | null) => void;
};

/**
 * One trapdoor: a sunk cell floor, four frame rails, the hinged lid with its
 * ring pull, and the peg post on the south rail that a flag goes into. The
 * dead-end plate lives in its own group and is shown, not dimmed. A pruned
 * door's chalk cross survives 'low': it is the one thing that says the south
 * row was never worth opening.
 */
function Trapdoor({ door, fine, deadEnd, pruned, lid, panel }: DoorProps) {
  const side = doorSide(door);
  const x = side * DOOR_X;
  const z = doorRowZ(door);
  const [outerW, outerD] = FRAME_OUTER;
  const railY = PIT_TOP + FRAME_HEIGHT / 2;
  const [postX, postY, postZ] = postAt(door);
  return (
    <group>
      <Box
        size={[LID_SIZE[0]!, 0.008, LID_SIZE[2]!]}
        position={[x, PIT_TOP + 0.004, z]}
        color={SAND_DEEP}
        finish="stone"
        castShadow={false}
      />
      {deadEnd ? (
        <group ref={panel} visible={false}>
          <Box
            size={[0.16, 0.006, 0.12]}
            position={[x, PIT_TOP + 0.012, z]}
            color={DEAD_END}
            finish="ceramic"
            emissive={DEAD_END}
            emissiveIntensity={0.9}
            castShadow={false}
          />
        </group>
      ) : null}
      {([-1, 1] as const).map((end) => (
        <Box
          key={`z${end}`}
          size={[outerW, FRAME_HEIGHT, FRAME_RAIL]}
          position={[x, railY, z + (end * (outerD - FRAME_RAIL)) / 2]}
          color={PALETTE.walnut}
          finish="timber"
        />
      ))}
      {([-1, 1] as const).map((end) => (
        <Box
          key={`x${end}`}
          size={[FRAME_RAIL, FRAME_HEIGHT, outerD - FRAME_RAIL * 2]}
          position={[x + (end * (outerW - FRAME_RAIL)) / 2, railY, z]}
          color={PALETTE.walnut}
          finish="timber"
        />
      ))}
      {fine ? (
        <Cylinder
          position={[x, LID_Y + 0.007, z - LID_SIZE[2]! / 2 - 0.004]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.006}
          height={LID_SIZE[0]! + 0.02}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <group ref={lid} position={[x, LID_Y, z - LID_SIZE[2]! / 2]}>
        <Box
          size={LID_SIZE}
          position={[0, 0, LID_SIZE[2]! / 2]}
          color={PALETTE.oakLight}
          finish="polishedTimber"
        />
        {fine ? (
          <Ring
            position={[0, 0.009, 0.125]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.014}
            tube={0.0035}
            color={PALETTE.iron}
            finish="iron"
            segments={16}
          />
        ) : null}
        {pruned
          ? ([-1, 1] as const).map((stroke) => (
              <Box
                key={stroke}
                size={[0.15, 0.004, 0.012]}
                position={[0, 0.008, LID_SIZE[2]! / 2]}
                rotation={[0, stroke * 0.66, 0]}
                color={CHALK}
                finish="fabric"
                castShadow={false}
              />
            ))
          : null}
      </group>
      <Cylinder
        position={[postX, postY + POST_HEIGHT / 2, postZ]}
        radiusTop={0.01}
        radiusBottom={0.012}
        height={POST_HEIGHT}
        segments={8}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {fine ? (
        <Ring
          position={[postX, POST_TOP - 0.004, postZ]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.012}
          tube={0.003}
          color={PALETTE.brass}
          segments={12}
        />
      ) : null}
    </group>
  );
}

/** A khaki flag on a pole, planted point-down in a peg socket; the head is the accent. */
function Flag({
  door,
  color,
  active,
  flag,
}: {
  door: number;
  color: string;
  active: boolean;
  flag: (node: THREE.Group | null) => void;
}) {
  const [x, , z] = postAt(door);
  const side = doorSide(door);
  return (
    <group ref={flag} position={[x, POST_TOP, z]} visible={false}>
      <Cylinder
        position={[0, FLAG_HEIGHT / 2, 0]}
        radiusTop={0.005}
        radiusBottom={0.006}
        height={FLAG_HEIGHT}
        segments={6}
        color={PALETTE.linen}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.06, 0.036, 0.004]}
        position={[-side * 0.032, FLAG_HEIGHT - 0.022, 0]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
        castShadow={false}
      />
    </group>
  );
}

/** The golden idol under the winning door: base, body, head, headdress, and a halo in the accent. */
function Idol({
  color,
  active,
  fine,
  idol,
}: {
  color: string;
  active: boolean;
  fine: boolean;
  idol: RefObject<THREE.Group | null>;
}) {
  const side = doorSide(IDOL_DOOR);
  return (
    <group
      ref={idol}
      position={[side * DOOR_X, PIT_TOP + 0.012, doorRowZ(IDOL_DOOR)]}
      visible={false}
    >
      <Cylinder
        position={[0, 0.01, 0]}
        radiusTop={0.032}
        radiusBottom={0.036}
        height={0.02}
        segments={12}
        color={shade(GOLD, -0.2)}
        finish="brass"
      />
      <Box
        size={[0.05, 0.08, 0.04]}
        position={[0, 0.06, 0]}
        color={GOLD}
        finish="brass"
        {...glow(color, active, 0.6)}
      />
      <Sphere
        position={[0, 0.125, 0]}
        radius={0.028}
        segments={12}
        color={GOLD}
        finish="brass"
        {...glow(color, active, 0.6)}
      />
      {fine ? (
        <Cone
          position={[0, 0.17, 0]}
          radius={0.03}
          height={0.045}
          color={shade(GOLD, 0.15)}
          finish="brass"
          segments={10}
        />
      ) : null}
      {fine ? (
        <Ring
          position={[0, 0.06, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.06}
          tube={0.005}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={active ? 1.3 : 0.2}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Spoil heaps and a spade at the pit's edge: the site is a dig, not a floor. */
function Spoil() {
  return (
    <>
      {([-1, 1] as const).map((side) => (
        <Sphere
          key={side}
          position={[
            side * 0.49,
            STAGE_TOP + 0.01,
            -0.2 + seededRange('quest-dig', side + 4, -0.04, 0.04),
          ]}
          radius={0.062}
          scale={[1, 0.5, 0.85]}
          segments={10}
          color={SAND}
          finish="fabric"
        />
      ))}
      <group position={[0.5, STAGE_TOP + 0.02, -0.02]} rotation={[0, 0, -0.32]}>
        <Cylinder
          position={[0, 0.17, 0]}
          radiusTop={0.008}
          height={0.3}
          segments={6}
          color={PALETTE.oak}
          finish="timber"
        />
        <Box
          size={[0.06, 0.07, 0.008]}
          position={[0, 0.03, 0]}
          color={PALETTE.steel}
          finish="iron"
        />
        <Box
          size={[0.036, 0.012, 0.012]}
          position={[0, 0.325, 0]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function QuestDigAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const pivot = useRef<THREE.Group>(null);
  const idol = useRef<THREE.Group>(null);
  const lids = useRef<Array<THREE.Group | null>>([]);
  const panels = useRef<Array<THREE.Group | null>>([]);
  const flags = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches every lid.
  const slots = useMemo(
    () => ({
      lid: DOORS.map((door) => (node: THREE.Group | null) => {
        lids.current[door] = node;
      }),
      panel: DOORS.map((door) => (node: THREE.Group | null) => {
        panels.current[door] = node;
      }),
      flag: DOORS.map((door) => (node: THREE.Group | null) => {
        flags.current[door] = node;
      }),
    }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : IDLE_TIME;
    const phase = time % CYCLE;
    let index = 0;
    for (let candidate = 1; candidate < STEPS.length; candidate += 1) {
      if (phase >= STEPS[candidate]!.start) index = candidate;
    }
    const step = STEPS[index]!;
    const before = STEPS[(index + STEPS.length - 1) % STEPS.length]!;
    const u = phase - step.start;
    const door = step.door;
    const side = doorSide(door);

    // The beat, as the skeleton has it: walk up, plant (choose), kneel, heave
    // the lid and look (recurse), and on a dead end lower the lid and pull the
    // flag (unchoose) before moving on. Only the idol beat ends differently.
    let walked = 0;
    let stride = 0;
    let yaw = step.faceYaw;
    let down = 0;
    let bend = 0;
    let planted = 0;
    let lidOpen = 0;
    let peer = 0;
    let pegHand = 0;
    let lidHands = 0;
    let risen = 0;
    let cheer = 0;
    if (step.kind === 'reset') {
      cheer = 1 - smooth(u, 0, 0.45);
      risen = 1 - smooth(u, 0.1, 0.55);
      down = smooth(u, 0.35, 0.7) - smooth(u, 1.75, 2.05);
      lidHands = hold(u, 0.55, 0.7, 1.1, 1.2);
      lidOpen = 1 - smooth(u, 0.75, 1.05);
      pegHand = hold(u, 1.1, 1.25, 1.5, 1.65);
      planted = 1 - smooth(u, 1.25, 1.45);
      bend =
        BOW_OPEN * smooth(u, 0.35, 0.7) +
        (BOW_LID - BOW_OPEN) * (1 - lidOpen) -
        (BOW_LID - BOW_PEG) * smooth(u, 1.1, 1.25) -
        BOW_PEG * smooth(u, 1.7, 2.0);
      yaw = turn(before.faceYaw, step.walkYaw, smooth(u, 1.9, 2.2));
      walked = smooth(u, 2.1, 2.55);
      stride = hold(u, 2.1, 2.25, 2.4, 2.55);
    } else {
      walked = smooth(u, 0.05, 0.55);
      stride = hold(u, 0.05, 0.2, 0.4, 0.55);
      yaw = turn(
        turn(before.faceYaw, step.walkYaw, smooth(u, 0.05, 0.35)),
        step.faceYaw,
        smooth(u, 0.4, 0.7),
      );
      pegHand = hold(u, 0.75, 0.9, 1.2, 1.35);
      planted = smooth(u, 0.95, 1.2);
      lidOpen = smooth(u, 1.45, 1.85);
      peer = hold(u, 1.85, 2.0, 2.2, 2.35);
      if (step.kind === 'dead') {
        down = smooth(u, 0.55, 0.9) - smooth(u, 3.1, 3.4);
        lidHands = hold(u, 1.3, 1.45, 2.65, 2.75);
        lidOpen -= smooth(u, 2.3, 2.6);
        pegHand += hold(u, 2.6, 2.75, 3.0, 3.15);
        planted -= smooth(u, 2.75, 2.95);
      } else {
        down = smooth(u, 0.55, 0.9) - smooth(u, 2.35, 2.7);
        lidHands = hold(u, 1.3, 1.45, 2.3, 2.45);
        risen = smooth(u, 2.2, 2.8);
        cheer = smooth(u, 2.4, 2.9);
      }
      // The bow follows the lid, so it reads the lid's FINAL angle — lowered, on a dead end.
      bend =
        BOW_PEG * smooth(u, 0.55, 0.9) +
        (BOW_LID - BOW_PEG) * smooth(u, 1.25, 1.5) -
        (BOW_LID - BOW_OPEN) * lidOpen +
        0.3 * peer;
      bend -=
        step.kind === 'dead'
          ? (BOW_LID - BOW_PEG) * smooth(u, 2.6, 2.75) + BOW_PEG * smooth(u, 3.05, 3.35)
          : BOW_OPEN * smooth(u, 2.35, 2.7);
    }
    bend = clamp(bend, 0, BOW_LID);
    const theta = lidOpen * LID_OPEN;
    const lift = (1 - planted) * FLAG_LIFT;
    const walkDistance = Math.hypot(step.to[0]! - step.from[0]!, step.to[2]! - step.from[2]!);
    const at = mix(step.from, step.to, walked);

    if (pivot.current) {
      pivot.current.position.set(at[0]!, at[1]!, at[2]!);
      pivot.current.rotation.y = yaw;
    }

    // Exactly one door moves. A scan would be every lid twitching; none does.
    for (const each of DOORS) {
      const lid = lids.current[each]!;
      if (lid) lid.rotation.x = each === door ? -theta : 0;
      const panel = panels.current[each]!;
      if (panel) panel.visible = each === door && step.kind === 'dead' && lidOpen > 0.45;
      const flag = flags.current[each]!;
      if (flag) {
        // A flag goes IN when planted and comes OUT when pulled; it only exists in his hand or in its socket.
        const amount = each === door ? planted : 0;
        flag.position.y = POST_TOP + (1 - amount) * FLAG_LIFT;
        flag.visible = amount > 0.02;
      }
    }
    if (idol.current) {
      idol.current.visible = risen > 0.005;
      idol.current.position.y = PIT_TOP + 0.012 + risen * IDOL_RISE;
      idol.current.rotation.y = time * 1.3;
    }

    poseCharacter(rig, {
      time,
      stride: stride * Math.min(1, walkDistance / 0.2),
      nod: 0.2 * bend + 0.35 * peer - 0.5 * cheer,
    });
    // `poseCharacter` only writes a limb's pitch; a reach weighted against
    // the current pose, or a kneel that has just ended, would otherwise keep
    // last frame's roll for ever, and the frame stops being a function of time.
    for (const limb of [rig.leftArm, rig.rightArm, rig.leftLeg, rig.rightLeg]) {
      if (limb.current) limb.current.rotation.set(limb.current.rotation.x, 0, 0);
    }
    if (down > 0.001) kneel(rig, down);
    bow(rig, bend);
    const rootY = rig.root.current?.position.y ?? 0;

    // Facing a column, the arm on the door's side of the aisle is the north
    // one. The south hand plants and pulls the flag on the frame's south
    // rail, then both heave the lid: south hand at the corner, north hand
    // along the edge, each following its point round the hinge. The south
    // hand starts the lift and lets go as the edge swings north out of its
    // reach; the north hand takes over on the way up and holds it.
    const pegSide: -1 | 1 = side < 0 ? 1 : -1;
    const heave = Math.min(1, lidHands);
    handTo(rig, pegSide, inChest(pegGrip(door, lift), at, yaw, rootY, bend), pegHand);
    handTo(
      rig,
      pegSide,
      inChest(lidGrip(door, theta, LID_GRIP_NEAR), at, yaw, rootY, bend),
      heave * (1 - smooth(lidOpen, 0.6, 0.85)),
    );
    handTo(
      rig,
      side,
      inChest(lidGrip(door, theta, LID_GRIP_FAR), at, yaw, rootY, bend),
      heave * smooth(lidOpen, 0.35, 0.55),
    );

    if (cheer > 0) {
      for (const armSide of [-1, 1] as const) {
        const shoulder = armSide < 0 ? rig.leftArm : rig.rightArm;
        const elbow = armSide < 0 ? rig.leftForearm : rig.rightForearm;
        if (shoulder.current) {
          shoulder.current.rotation.x = lerp(shoulder.current.rotation.x, -2.5, cheer);
          shoulder.current.rotation.z = lerp(shoulder.current.rotation.z, armSide * 0.45, cheer);
        }
        if (elbow.current) elbow.current.rotation.x = lerp(elbow.current.rotation.x, 0.3, cheer);
      }
    }
  });

  return (
    <CityStage color={color}>
      <Box
        size={PIT_SIZE}
        position={[0, PIT_TOP - PIT_SIZE[1]! / 2, PIT_Z]}
        color={SAND}
        finish="fabric"
      />
      {/* Kerb planks round the pit. */}
      {([-1, 1] as const).map((end) => (
        <Box
          key={`kz${end}`}
          size={[PIT_SIZE[0]! + 0.03, 0.05, 0.03]}
          position={[0, PIT_TOP + 0.01, PIT_Z + end * (PIT_SIZE[2]! / 2 + 0.015)]}
          color={PALETTE.oak}
          finish="timber"
        />
      ))}
      {([-1, 1] as const).map((end) => (
        <Box
          key={`kx${end}`}
          size={[0.03, 0.05, PIT_SIZE[2]!]}
          position={[end * (PIT_SIZE[0]! / 2 + 0.015), PIT_TOP + 0.01, PIT_Z]}
          color={PALETTE.oak}
          finish="timber"
        />
      ))}
      {DOORS.map((door) => (
        <Trapdoor
          key={door}
          door={door}
          fine={fine}
          deadEnd={DEAD_DOORS.includes(door)}
          pruned={PRUNED_DOORS.includes(door)}
          lid={slots.lid[door]!}
          panel={slots.panel[door]!}
        />
      ))}
      {TRIED_DOORS.map((door) => (
        <Flag key={door} door={door} color={color} active={active} flag={slots.flag[door]!} />
      ))}
      <Idol color={color} active={active} fine={fine} idol={idol} />
      {fine ? <Spoil /> : null}
      <group ref={pivot} position={START} rotation={[0, STEPS[0]!.faceYaw, 0]}>
        <ProfessorQuest
          detail={detail}
          color={color}
          active={active}
          rig={rig}
          scale={QUEST_SCALE}
          rightHold={null}
        />
      </group>
    </CityStage>
  );
}
