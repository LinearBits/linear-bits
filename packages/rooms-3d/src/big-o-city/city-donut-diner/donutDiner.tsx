/**
 * Big O Donut Diner — sort, then solve.
 *
 * Six donuts of six sizes stand on the chrome tray of a diner counter in the
 * order they came out of the fryer. Selected, the row puts itself in order
 * first — one adjacent swap per beat, the smaller donut hopping forward over
 * the larger as it slides back, the neon O ticking each time — and only once
 * the row is sorted does Ben move: one clean pass of a hand from the west end,
 * climbing over each donut's top like a ramp, stopping at the one he came for
 * and lifting it. Pay the sort once; after that the answer is a single sweep.
 * Idle, the row is already sorted and the donut already in his hand.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange } from '../../shared/materials';
import { Box, Cylinder, SoftBox, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Ben, CAST_BUILD } from '../cast/kidsPd';
import { CAST_HEIGHT } from '../cast/types';
import {
  SKELETON,
  poseCharacter,
  useCharacterRig,
  type CharacterRig,
} from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CityStage,
  Ring,
  STAGE_TOP,
  bubbleSort,
  glow,
  ikArm,
  toFigureSpace,
  track,
  type Key,
} from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The counter and the row
 * ------------------------------------------------------------------ */

const COUNTER_TOP = 0.29;
const COUNTER_WIDTH = 0.94;
/** Centre line of the donut tray, at the back of the counter, under Ben's hands. */
const RAIL_Z = -0.03;
const RAIL_LEAN = -0.12;
const SLOT_X = [-0.325, -0.195, -0.065, 0.065, 0.195, 0.325] as const;
/** Outer radius by donut id — the id IS the size rank, so a sorted row reads 0…5. */
const OUTER = [0.028, 0.035, 0.042, 0.049, 0.056, 0.063] as const;
/** The donut Ben came for; once the row is sorted it stands in the slot of the same number. */
const TARGET = 3;
/** Donut id per slot before the sort — five inversions, five swaps. */
const SCRAMBLE = [2, 0, 4, 1, 5, 3] as const;

const DOUGH = '#d9a066';
const CHROME = PALETTE.steel;
const FROSTING = OUTER.map((_, id) =>
  seededPick('diner-frosting', id, ['#6b4126', '#f6e3b4', '#c9e6a3', '#ffd88a', '#e4d2ff']),
);
const SPRINKLES = OUTER.map((_, id) =>
  [0, 1, 2, 3].map((index) => ({
    angle: seededRange('diner-sprinkles', id * 10 + index, 0, Math.PI * 2),
    spin: seededRange('diner-sprinkles', id * 10 + index + 5, 0, Math.PI),
    color: seededPick('diner-sprinkles', id * 10 + index + 50, [
      '#fff4a3',
      '#8fd3ff',
      '#b6f2a0',
      '#fffdf6',
    ]),
  })),
);

const { swaps: SWAPS, stages: STAGES } = bubbleSort(SCRAMBLE);

/* ------------------------------------------------------------------ *
 * The clock
 *
 * One loop, two acts. Every number below is a time on it, and every moving
 * part reads its state off the same `t`, so a frame is a pure function of
 * the clock and the loop closes on itself: the last key of every track is
 * the first.
 * ------------------------------------------------------------------ */

const T_SORT = 0.6;
const SWAP = 0.9;
const T_SORTED = T_SORT + SWAPS.length * SWAP;
const T_WALK = T_SORTED + 0.6;
const T_TURN = T_WALK + 1.1;
const T_SWEEP = T_TURN + 0.5;
const SLOT_BEAT = 0.55;
const T_GRAB = T_SWEEP + TARGET * SLOT_BEAT;
const T_LIFT = T_GRAB + 0.35;
const T_HOLD = T_LIFT + 0.5;
const PERIOD = T_HOLD + 1.3;
/** Idle reads the loop at one fixed moment of the final hold: sorted row, donut up. */
const IDLE_TIME = T_HOLD + 0.6;

const BEN_Z = -0.17;
/** How far east of Ben his sweeping hand runs, so the arm reaches ahead rather than across. */
const LEAD = 0.12;
const X_HOME = SLOT_X[TARGET]! - LEAD;
const X_START = SLOT_X[0]! - LEAD;
const BEN_FIGURE = CAST_HEIGHT['ben-detective']! / 0.95;
/** His frame is 12% wider than the rig's; `toFigureSpace` knows the height scale only. */
const BEN_BUILD = CAST_BUILD['ben-detective']!;

const SIGN_X = 0.33;
const SIGN_Y = 0.99;
const SIGN_Z = -0.16;

function headYawTo(x: number, z: number): number {
  return clamp(Math.atan2(x - X_HOME, z - BEN_Z), -0.9, 0.9);
}

const HOLD_TURN = 0.2;
const HOLD_NOD = 0.25;
const SIGN_TURN = 0.8;

const BEN_X: Key[] = [
  [0, X_HOME],
  [T_WALK, X_HOME],
  [T_TURN, X_START],
  [T_SWEEP, X_START],
  [T_GRAB, X_HOME, 'linear'],
  [PERIOD, X_HOME],
];
const BEN_YAW: Key[] = [
  [0, 0],
  [T_WALK, 0],
  [T_WALK + 0.4, -1.2],
  [T_TURN, -1.2],
  [T_SWEEP, 0.35],
  [T_LIFT, 0.35],
  [T_HOLD, 0],
  [PERIOD, 0],
];
const STRIDE: Key[] = [
  [0, 0],
  [T_WALK, 0],
  [T_WALK + 0.3, 1],
  [T_TURN - 0.3, 1],
  [T_TURN, 0],
  [T_SWEEP, 0],
  [T_SWEEP + 0.2, 0.45],
  [T_GRAB - 0.25, 0.45],
  [T_GRAB, 0],
  [PERIOD, 0],
];
/** 1 = the arms are posed, 0 = the walk cycle swings them. */
const REACH: Key[] = [
  [0, 1],
  [T_WALK, 1],
  [T_WALK + 0.3, 0],
  [T_TURN, 0],
  [T_SWEEP, 1],
  [PERIOD, 1],
];
/** 1 while he moves along the row, where the walk cycle's swing becomes a sidestep. */
const CRAB: Key[] = [
  [0, 0],
  [T_SWEEP, 0],
  [T_SWEEP + 0.2, 1],
  [T_GRAB - 0.25, 1],
  [T_GRAB, 0],
  [PERIOD, 0],
];
/** 1 = the right hand holds the donut up; 0 = it follows an aim. */
const HOLD: Key[] = [
  [0, 1],
  [T_SORT, 0],
  [T_LIFT, 0],
  [T_HOLD, 1],
  [PERIOD, 1],
];
/** 1 = the right hand aims at a point on the counter; 0 = at a point on Ben. */
const WORLD: Key[] = [
  [0, 0],
  [T_TURN, 0],
  [T_SWEEP, 1],
  [PERIOD, 1],
];
/** The sweep: one pass, constant speed, west end to the target. */
const HAND_X: Key[] = [
  [T_SWEEP, SLOT_X[0]!],
  [T_GRAB, SLOT_X[TARGET]!, 'linear'],
];
const NOD: Key[] = [
  [0, HOLD_NOD],
  [T_SORT, 0.35],
  [T_SORTED, 0.35],
  [T_SORTED + 0.3, -0.55],
  [T_WALK, -0.55],
  [T_WALK + 0.4, 0.1],
  [T_TURN, 0.1],
  [T_SWEEP + 0.1, 0.5],
  [T_GRAB, 0.5],
  [T_LIFT, 0.55],
  [T_HOLD, HOLD_NOD],
  [PERIOD, HOLD_NOD],
];
const LEAN: Key[] = [
  [0, 0.05],
  [T_SORT, 0.15],
  [T_SORTED, 0.15],
  [T_SORTED + 0.3, -0.08],
  [T_WALK, -0.08],
  [T_WALK + 0.4, 0.05],
  [T_SWEEP, 0.05],
  [T_SWEEP + 0.2, 0.3],
  [T_GRAB, 0.3],
  [T_LIFT, 0.35],
  [T_HOLD, 0.05],
  [PERIOD, 0.05],
];
/** The head follows each swap across the row, then goes up to the O, then down to the hand. */
const TURN: Key[] = [
  [0, HOLD_TURN],
  [T_SORT - 0.1, headYawTo(0, RAIL_Z)],
  ...SWAPS.map((slot, index): Key => [
    T_SORT + index * SWAP + 0.2,
    headYawTo((SLOT_X[slot]! + SLOT_X[slot + 1]!) / 2, RAIL_Z),
  ]),
  [T_SORTED + 0.3, SIGN_TURN],
  [T_WALK, SIGN_TURN],
  [T_WALK + 0.4, 0.1],
  [T_TURN, 0.1],
  [T_SWEEP + 0.1, 0.3],
  [T_GRAB, 0.3],
  [T_HOLD, HOLD_TURN],
  [PERIOD, HOLD_TURN],
];

/** Shoulder pitch, shoulder roll, elbow bend: the donut held up at chin height, out front. */
const HOLD_POSE: Vec3 = [-1.0, 0.3, -1.4];
/**
 * Figure space: hands on the hips while the row does its own work. His belly
 * stands on the counter's back edge, so a hand "resting on the counter" is a
 * hand in the row — and a left hand that trails the sweep at rail height
 * mows down the donuts the right hand has already passed.
 */
const REST_RIGHT: Vec3 = [0.175, 0.35, 0];
const REST_LEFT: Vec3 = [-0.175, 0.35, 0];
/** Where the elbow points (chest space, right arm; reflected for the left): out for a hand on a hip, out and back for one over the counter. */
const HIP_POLE: Vec3 = [1, 0.15, -0.35];
const REACH_POLE: Vec3 = [0.5, 0.35, -0.8];
/** Where the lifted donut hangs from the wrist in Ben's frame (figure units), and where it rides once held up (hand space). */
const UNDER_WRIST: Vec3 = [0, -0.045, 0.035];
const AT_FINGERS: Vec3 = [0, -0.06, 0.03];

/** Height of the sorted row's top under `x` — monotone, so the hand climbs a ramp. */
function railTop(x: number): number {
  const u = clamp((x - SLOT_X[0]!) / (SLOT_X[5]! - SLOT_X[0]!), 0, 1) * 5;
  const index = Math.min(4, Math.floor(u));
  return COUNTER_TOP + 2 * lerp(OUTER[index]!, OUTER[index + 1]!, u - index);
}

function bump(u: number, duration: number): number {
  return u > 0 && u < duration ? Math.sin((Math.PI * u) / duration) : 0;
}

/** The neon ticks once per swap and settles with a longer flare when the row is in order. */
function signPulse(t: number): number {
  let scale = 1 + bump(t - T_SORTED, 0.7) * 0.3;
  for (let index = 0; index < SWAPS.length; index += 1)
    scale += bump(t - (T_SORT + index * SWAP), 0.35) * 0.14;
  return scale;
}

/** A stage-space point in Ben's figure space, allowing for the build the rig does not know about. */
function benSpace(target: Vec3, x: number, yaw: number): Vec3 {
  const [fx, fy, fz] = toFigureSpace(target, [x, STAGE_TOP, BEN_Z], yaw, BEN_FIGURE);
  return [fx / BEN_BUILD, fy, fz / BEN_BUILD];
}

/**
 * Re-aims the fore-and-aft swing `poseCharacter` left on the hips into a step
 * toward +x: the lead leg steps out, the trailing leg gathers to it, knees
 * straight, and the feet never cross. Without it he moonwalks along the row.
 */
function sidestep(rig: CharacterRig, stride: number, amount: number): void {
  const left = rig.leftLeg.current;
  const right = rig.rightLeg.current;
  if (left && right) {
    const swing = left.rotation.x;
    left.rotation.z = amount * (0.15 * stride - 0.24 * swing);
    right.rotation.z = amount * (0.15 * stride + 0.24 * swing);
    left.rotation.x *= 1 - 0.7 * amount;
    right.rotation.x *= 1 - 0.7 * amount;
  }
  if (rig.leftShin.current) rig.leftShin.current.rotation.x *= 1 - amount;
  if (rig.rightShin.current) rig.rightShin.current.rotation.x *= 1 - amount;
}

/** Blends a rigged arm from the swing `poseCharacter` left on it toward an aimed pose. */
function poseArm(
  rig: CharacterRig,
  side: 1 | -1,
  pitch: number,
  yaw: number,
  roll: number,
  bend: number,
  weight: number,
): void {
  const shoulder = side === 1 ? rig.rightArm.current : rig.leftArm.current;
  const elbow = side === 1 ? rig.rightForearm.current : rig.leftForearm.current;
  if (shoulder)
    shoulder.rotation.set(lerp(shoulder.rotation.x, pitch, weight), yaw * weight, roll * weight);
  if (elbow) elbow.rotation.set(lerp(elbow.rotation.x, bend, weight), 0, 0);
}

const handQuaternion = new THREE.Quaternion();
const handInverse = new THREE.Quaternion();
const jointQuaternion = new THREE.Quaternion();
const donutEuler = new THREE.Euler();
const chestInverse = new THREE.Quaternion();
const chestPoint = new THREE.Vector3();
const fingerPoint = new THREE.Vector3();

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** Dough, a frosting torus a hair fatter and pushed forward, sprinkles at high. Sized by id. */
function Donut({
  id,
  color,
  active,
  fine,
  lean = RAIL_LEAN,
}: {
  id: number;
  color: string;
  active: boolean;
  fine: boolean;
  lean?: number;
}) {
  const outer = OUTER[id]!;
  const tube = outer * 0.3;
  const ring = outer - tube;
  const accent = id === TARGET;
  return (
    <group rotation={[lean, 0, 0]}>
      <Ring
        radius={ring}
        tube={tube}
        radialSegments={8}
        segments={20}
        color={DOUGH}
        finish="fabric"
      />
      <Ring
        position={[0, 0, tube * 0.3]}
        radius={ring}
        tube={tube * 1.04}
        radialSegments={8}
        segments={20}
        color={accent ? color : FROSTING[id]!}
        finish="ceramic"
        {...(accent ? glow(color, active, 0.9) : {})}
      />
      {fine
        ? SPRINKLES[id]!.map((sprinkle, index) => (
            <Box
              key={index}
              size={[outer * 0.22, 0.004, 0.004]}
              position={[
                Math.cos(sprinkle.angle) * ring,
                Math.sin(sprinkle.angle) * ring,
                tube * 1.34,
              ]}
              rotation={[0, 0, sprinkle.spin]}
              color={sprinkle.color}
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** Formica top on a chrome band, a teal front, a chrome kick, and the tray lip behind the row. */
function Counter({ fine }: { fine: boolean }) {
  const frontHeight = COUNTER_TOP - 0.043 - STAGE_TOP;
  return (
    <group>
      <SoftBox
        size={[COUNTER_WIDTH, 0.03, 0.3]}
        radius={0.01}
        position={[0, COUNTER_TOP - 0.015, 0.07]}
        color="#efe7d6"
        finish="ceramic"
      />
      <Box
        size={[COUNTER_WIDTH + 0.01, 0.018, 0.31]}
        position={[0, COUNTER_TOP - 0.034, 0.07]}
        color={CHROME}
        finish="iron"
      />
      <Box
        size={[COUNTER_WIDTH - 0.02, frontHeight, 0.27]}
        position={[0, STAGE_TOP + frontHeight / 2, 0.06]}
        color="#3d6b7c"
        finish="paintedTrim"
      />
      <Box
        size={[COUNTER_WIDTH - 0.1, 0.022, 0.012]}
        position={[0, COUNTER_TOP + 0.011, RAIL_Z - 0.045]}
        color={CHROME}
        finish="iron"
      />
      {fine ? (
        <>
          <Box
            size={[COUNTER_WIDTH - 0.02, 0.035, 0.272]}
            position={[0, STAGE_TOP + 0.0175, 0.06]}
            color={CHROME}
            finish="iron"
          />
          {([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.42, COUNTER_TOP + 0.03, RAIL_Z - 0.045]}
              radiusTop={0.008}
              height={0.06}
              segments={8}
              color={CHROME}
              finish="iron"
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

/** A diner stool: chrome base, chrome post, red vinyl seat. */
function Stool({ x }: { x: number }) {
  return (
    <group position={[x, STAGE_TOP, 0.38]}>
      <Cylinder
        position={[0, 0.0075, 0]}
        radiusTop={0.07}
        height={0.015}
        segments={16}
        color={CHROME}
        finish="iron"
      />
      <Cylinder
        position={[0, 0.08, 0]}
        radiusTop={0.016}
        height={0.13}
        segments={8}
        color={CHROME}
        finish="iron"
      />
      <Cylinder
        position={[0, 0.16, 0]}
        radiusTop={0.065}
        radiusBottom={0.055}
        height={0.03}
        segments={16}
        color="#c94a58"
        finish="ceramic"
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function DonutDinerAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const ben = useRef<THREE.Group>(null);
  const held = useRef<THREE.Group>(null);
  const signO = useRef<THREE.Group>(null);
  const rail = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches six donuts.
  const railRefs = useMemo(
    () =>
      OUTER.map((_, id) => (node: THREE.Group | null) => {
        rail.current[id] = node;
      }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const t = active ? clock.getElapsedTime() % PERIOD : IDLE_TIME;

    // Act one: the row sorts itself. STAGES[step] is the row before swap `step`;
    // idle, and once the swaps are spent, it is the sorted row.
    const step = !active
      ? SWAPS.length
      : t < T_SORT
        ? 0
        : Math.min(SWAPS.length, Math.floor((t - T_SORT) / SWAP));
    const row = STAGES[step]!;
    const left = step < SWAPS.length ? SWAPS[step]! : -1;
    const progress = left < 0 ? 0 : smoothstep(((t - T_SORT) / SWAP) % 1, 0.12, 0.88);
    const arc = Math.sin(Math.PI * progress);
    row.forEach((id, slot) => {
      const donut = rail.current[id]!;
      if (!donut) return;
      let x: number = SLOT_X[slot]!;
      let y = COUNTER_TOP + OUTER[id]!;
      let z = RAIL_Z;
      if (left >= 0 && slot === left) {
        // The larger of the pair slides east, low and back toward the lip.
        x = lerp(SLOT_X[left]!, SLOT_X[left + 1]!, progress);
        y += arc * 0.02;
        z -= arc * 0.015;
      } else if (left >= 0 && slot === left + 1) {
        // The smaller hops west over it, up and forward.
        x = lerp(SLOT_X[left + 1]!, SLOT_X[left]!, progress);
        y += arc * 0.07;
        z += arc * 0.05;
      }
      donut.position.set(x, y, z);
      // A pure function of the clock, like every other moving part here. The
      // `!active` escape used to put the target donut back on the rail while it
      // was also in Ben's hand, so idle showed the same donut twice.
      donut.visible = id !== TARGET || t < T_LIFT;
    });
    if (signO.current) signO.current.scale.setScalar(active ? signPulse(t) : 1);

    // Ben: at home for the sort, west to the start of the row, then one pass east.
    const x = track(BEN_X, t);
    const yaw = track(BEN_YAW, t);
    if (ben.current) {
      ben.current.position.x = x;
      ben.current.rotation.y = yaw;
    }
    const stride = track(STRIDE, t);
    // Blink only while selected: the idle clock is a fixed instant, and this one
    // lands inside the rig's blink window — Ben would rest with his eyes shut.
    poseCharacter(rig, {
      time: t * 1.6,
      stride,
      turn: track(TURN, t),
      nod: track(NOD, t),
      blink: active,
    });
    sidestep(rig, stride, track(CRAB, t));
    const chest = rig.chest.current;
    if (chest) {
      // The chest group's origin is the ground, so a bare rotation would lean
      // him from the ankles and pull the waist off the hips; pivot it there.
      const lean = track(LEAN, t);
      chest.rotation.x = lean;
      chest.position.y += SKELETON.hip * (1 - Math.cos(lean));
      chest.position.z = -SKELETON.hip * Math.sin(lean);
      chestInverse.copy(chest.quaternion).invert();
    }
    // Arms hang from the chest, so every hand target is re-expressed in its frame.
    const inChest = (target: Vec3): Vec3 => {
      chestPoint.set(target[0]!, target[1]!, target[2]!);
      if (chest) chestPoint.sub(chest.position).applyQuaternion(chestInverse);
      return [chestPoint.x, chestPoint.y, chestPoint.z];
    };

    // Act two: the hand. It leaves the hip, sweeps the sorted row at one
    // speed rising over each top, dips onto the target, and lifts it.
    const reach = track(REACH, t);
    const hold = track(HOLD, t);
    const world = track(WORLD, t);
    const grab = smoothstep(t, T_GRAB, T_LIFT);
    const handX = track(HAND_X, t);
    // Hover clears the fingers over each top; the grab puts the wrist where
    // the hang from it lands exactly on the rail's twin, so the donut that
    // appears in the hand is where the one on the rail vanished.
    const hang = UNDER_WRIST[2]! * BEN_FIGURE * BEN_BUILD;
    const target = benSpace(
      [
        lerp(handX, SLOT_X[TARGET]! - hang * Math.sin(yaw), grab),
        lerp(
          railTop(handX) + 0.04,
          COUNTER_TOP + OUTER[TARGET]! - UNDER_WRIST[1]! * BEN_FIGURE,
          grab,
        ),
        lerp(RAIL_Z, RAIL_Z - hang * Math.cos(yaw), grab),
      ],
      x,
      yaw,
    );
    const rest = inChest(REST_RIGHT);
    const aim = inChest(target);
    const [aimPitch, aimYaw, aimRoll, aimBend] = ikArm(
      1,
      [
        lerp(rest[0]!, aim[0]!, world),
        lerp(rest[1]!, aim[1]!, world),
        lerp(rest[2]!, aim[2]!, world),
      ],
      [
        lerp(HIP_POLE[0]!, REACH_POLE[0]!, world),
        lerp(HIP_POLE[1]!, REACH_POLE[1]!, world),
        lerp(HIP_POLE[2]!, REACH_POLE[2]!, world),
      ],
    );
    poseArm(
      rig,
      1,
      lerp(aimPitch, HOLD_POSE[0]!, hold),
      aimYaw * (1 - hold),
      lerp(aimRoll, HOLD_POSE[1]!, hold),
      lerp(aimBend, HOLD_POSE[2]!, hold),
      reach,
    );
    const [leftPitch, leftYaw, leftRoll, leftBend] = ikArm(-1, inChest(REST_LEFT), [
      -HIP_POLE[0]!,
      HIP_POLE[1]!,
      HIP_POLE[2]!,
    ]);
    poseArm(rig, -1, leftPitch, leftYaw, leftRoll, leftBend, reach);

    // The lifted donut stays upright in Ben's frame whatever the hand does —
    // he carries it by the rim like a wheel — so it is counter-rotated by the
    // joints between the root and the hand. It hangs under the wrist as it
    // comes off the rail (where the one on the rail was) and rides past the
    // fingertips once it is held up.
    if (
      held.current &&
      rig.root.current &&
      rig.chest.current &&
      rig.rightArm.current &&
      rig.rightForearm.current
    ) {
      held.current.visible = !active || t >= T_LIFT;
      handQuaternion
        .setFromEuler(rig.root.current.rotation)
        .multiply(jointQuaternion.setFromEuler(rig.chest.current.rotation))
        .multiply(jointQuaternion.setFromEuler(rig.rightArm.current.rotation))
        .multiply(jointQuaternion.setFromEuler(rig.rightForearm.current.rotation));
      handInverse.copy(handQuaternion).invert();
      held.current.quaternion
        .copy(handInverse)
        .multiply(jointQuaternion.setFromEuler(donutEuler.set(lerp(RAIL_LEAN, 0.1, hold), 0, 0)));
      fingerPoint
        .set(AT_FINGERS[0]!, AT_FINGERS[1]!, AT_FINGERS[2]!)
        .applyQuaternion(handQuaternion);
      held.current.position
        .set(UNDER_WRIST[0]!, UNDER_WRIST[1]!, UNDER_WRIST[2]!)
        .lerp(fingerPoint, hold)
        .applyQuaternion(handInverse);
    }
  });

  return (
    <CityStage color={color}>
      <Counter fine={fine} />
      {fine ? ([-0.22, 0.22] as const).map((x) => <Stool key={x} x={x} />) : null}

      {OUTER.map((_, id) => (
        <group
          key={id}
          ref={railRefs[id]!}
          position={[SLOT_X[id]!, COUNTER_TOP + OUTER[id]!, RAIL_Z]}
        >
          <Donut id={id} color={color} active={active} fine={fine} />
        </group>
      ))}

      {/* The sign: a pole at the east end, a dark board, three neon tiles and the O. */}
      <Cylinder
        position={[0.42, STAGE_TOP + 0.47, SIGN_Z]}
        radiusTop={0.014}
        height={0.94}
        segments={10}
        color={CHROME}
        finish="iron"
      />
      <SoftBox
        size={[0.5, 0.2, 0.03]}
        radius={0.015}
        position={[0.19, SIGN_Y, SIGN_Z]}
        color="#22263a"
        finish="paintedTrim"
      />
      {fine
        ? (
            [
              [0.02, 0.05],
              [0.095, 0.02],
              [0.165, 0.05],
            ] as const
          ).map(([x, width]) => (
            <Box
              key={x}
              size={[width, 0.1, 0.012]}
              position={[x, SIGN_Y, SIGN_Z + 0.02]}
              color="#fff0c8"
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
      <group ref={signO} position={[SIGN_X, SIGN_Y, SIGN_Z + 0.02]}>
        <Ring
          radius={0.056}
          tube={0.014}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.2)}
        />
      </group>

      <group ref={ben} position={[X_HOME, STAGE_TOP, BEN_Z]}>
        <Ben
          detail={detail}
          color={color}
          active={active}
          rig={rig}
          rightHold={
            // Hand space is figure space; the donut is scaled back up so it
            // matches its twin on the rail at the moment it leaves it. Its
            // axes are counter-rotated to Ben's frame, so his build can be
            // undone here too — a round donut, not one 12% wider than the row's.
            <group
              ref={held}
              scale={[1 / (BEN_FIGURE * BEN_BUILD), 1 / BEN_FIGURE, 1 / (BEN_FIGURE * BEN_BUILD)]}
              visible={false}
            >
              <Donut id={TARGET} color={color} active={active} fine={fine} lean={0} />
            </group>
          }
        />
      </group>
    </CityStage>
  );
}
