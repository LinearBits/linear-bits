/**
 * Union Station — Bruno Uno, union-find.
 *
 * Three crews of monorail cars sit on converging rails under the station's
 * iron arches. Every car carries a thin rod pointing at the car it answers to
 * (its parent), and each crew's root flies a flag. Bruno stands under the
 * arches with a rope to two of the roots. The cycle is the three verbs of the
 * pattern: FIND — a bead of light climbs the rods from a car to its root, the
 * flag pulses, and the car it set out from swings its own rod straight at that
 * root, because walking a chain is what flattens it (COMPRESS is part of the
 * find, not a third act); UNION — Bruno hauls the smaller crew across until it
 * sits against the larger, its flag comes down and the survivor's pole grows,
 * leaving crew B's root answering to crew A's. Then it all slides back.
 *
 * At rest the two crews are apart, both flags up, both ropes taut in his fists:
 * the picture from the locus copy, before anything has been asked.
 */

import { useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Bruno } from '../cast/citizens';
import { poseCharacter, SKELETON, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Cone, Ring, STAGE_TOP, crouch, glow, reachFor } from '../shared';

/* ------------------------------------------------------------------ *
 * Layout — everything in a crew's group is measured from the stage top.
 * ------------------------------------------------------------------ */

const CREW_A = '#3d86d8';
const CREW_B = '#8fc63f';
const CREW_C = '#b779d9';
const ROPE = '#c8a56b';

const CAR_ROOF = 0.114;
const MAST_TOP = CAR_ROOF + 0.06;
const POLE_H = 0.3;
/** Heights up a root's pole: where a child's rod lands, where a joined root's rod leaves, where the rope ties. */
const POLE_HOOK = 0.19;
const POLE_UNION = 0.23;
const POLE_TIE = 0.27;
const POLE_REAR = -0.035;
/** Where a lowered flag stops: its lower edge a hair above the roof. */
const FLAG_DROP = 0.06;

const TIP_LEN = 0.03;
const TIP_GAP = 0.025;

type CarSpec = { x: number; z: number; yaw: number };

const A_ROOT: CarSpec = { x: -0.4, z: 0.28, yaw: 0 };
const A1: CarSpec = { x: -0.44, z: 0.1, yaw: 0 };
const A2: CarSpec = { x: -0.24, z: -0.06, yaw: 0 };
const B_ROOT: CarSpec = { x: 0.4, z: 0.28, yaw: 0 };
const B1: CarSpec = { x: 0.46, z: 0.1, yaw: 0 };
/** Crew C's root sits at the back so its pole stands clear of Bruno's right fist; the child car leads the rail out to the kerb. */
const C_ROOT: CarSpec = { x: 0.28, z: -0.36, yaw: -0.85 };
const C1: CarSpec = { x: 0.412, z: -0.21, yaw: -0.85 };

/** How far west crew B is hauled before it sits against crew A. */
const SLIDE = 0.62;

const mastTop = (car: CarSpec): Vec3 => [car.x, MAST_TOP, car.z];
/** A point up the flag pole, which stands at the rear of its car — rotated with the car's yaw. */
const polePoint = (car: CarSpec, height: number): Vec3 => [
  car.x + POLE_REAR * Math.sin(car.yaw),
  height,
  car.z + POLE_REAR * Math.cos(car.yaw),
];

const A1_FROM = mastTop(A1);
const A2_FROM = mastTop(A2);
const B1_FROM = mastTop(B1);
const C1_FROM = mastTop(C1);
const B_UNION_FROM = polePoint(B_ROOT, POLE_UNION);
const A_HOOK = polePoint(A_ROOT, POLE_HOOK);
const A_UNION = polePoint(A_ROOT, POLE_UNION);
const B_HOOK = polePoint(B_ROOT, POLE_HOOK);
const C_HOOK = polePoint(C_ROOT, POLE_HOOK);
const A_TIE = polePoint(A_ROOT, POLE_TIE);
const B_TIE = polePoint(B_ROOT, POLE_TIE);

const BRUNO_AT: Vec3 = [0, STAGE_TOP, -0.2];
const BRUNO_SCALE = 0.95;
/** Fists at rest, out to the ropes; and pulled in to the belly, elbows behind, at full haul. */
const GRIP_REST: Vec3 = [0.3, 0.42, 0.14];
const GRIP_HAUL: Vec3 = [0.17, 0.3, -0.14];
const BEND_REST = -0.15;
const BEND_HAUL = -1.7;
const FOREARM = SKELETON.elbow - SKELETON.wrist;

const ARCH_R = 0.44;
const ARCH_POST = 0.4;

/** One cycle of find, union, compress and reset, in seconds. */
const PERIOD = 8;

/* ------------------------------------------------------------------ *
 * Timing helpers — every value below is a pure function of the phase.
 * ------------------------------------------------------------------ */

const step = (p: number, a: number, b: number): number => THREE.MathUtils.smoothstep(p, a, b);
/** Rises over [a, b] and falls over [c, d]. */
const win = (p: number, a: number, b: number, c: number, d: number): number =>
  step(p, a, b) * (1 - step(p, c, d));
/** A single 0 → 1 → 0 swell across [a, b]. */
const bump = (p: number, a: number, b: number): number =>
  Math.sin(THREE.MathUtils.clamp((p - a) / (b - a), 0, 1) * Math.PI);
const between = (p: number, a: number, b: number): boolean => p >= a && p < b;

const UP = new THREE.Vector3(0, 1, 0);
const DIR = new THREE.Vector3();
const HAND = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const VIA = new THREE.Vector3();
const GRIP_L: Vec3 = [0, 0, 0];
const GRIP_R: Vec3 = [0, 0, 0];

/** A fist's aim point between rest and full haul, written into `out` so a frame allocates nothing. */
function grip(out: Vec3, side: 1 | -1, pull: number): Vec3 {
  out[0] = side * THREE.MathUtils.lerp(GRIP_REST[0]!, GRIP_HAUL[0]!, pull);
  out[1] = THREE.MathUtils.lerp(GRIP_REST[1]!, GRIP_HAUL[1]!, pull);
  out[2] = THREE.MathUtils.lerp(GRIP_REST[2]!, GRIP_HAUL[2]!, pull);
  return out;
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

type PointerHandles = {
  aim: RefObject<THREE.Group | null>;
  rod: RefObject<THREE.Group | null>;
  tip: RefObject<THREE.Group | null>;
  lit: RefObject<THREE.Group | null>;
};

function usePointer(): PointerHandles {
  return {
    aim: useRef<THREE.Group>(null),
    rod: useRef<THREE.Group>(null),
    tip: useRef<THREE.Group>(null),
    lit: useRef<THREE.Group>(null),
  };
}

/** A parent pointer: an iron rod from a car's mast, tipped with a brass arrowhead, with a lit twin for when it is on a find path. */
function Pointer({
  handles,
  at,
  color,
  hidden = false,
}: {
  handles: PointerHandles;
  at: Vec3;
  color: string;
  hidden?: boolean;
}) {
  return (
    <group ref={handles.aim} position={at} visible={!hidden}>
      <group ref={handles.rod} scale={[1, 0.1, 1]}>
        <Box
          size={[0.011, 1, 0.011]}
          position={[0, 0.5, 0]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
        <group ref={handles.lit} visible={false}>
          <Box
            size={[0.02, 1, 0.02]}
            position={[0, 0.5, 0]}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={1}
            castShadow={false}
          />
        </group>
      </group>
      <group ref={handles.tip}>
        <Cone radius={0.014} height={TIP_LEN} color={PALETTE.brass} finish="brass" />
      </group>
    </group>
  );
}

/** Rotates a pointer's group from its own origin toward `to`, and stretches the rod to reach it. */
function aimPointer(handles: PointerHandles, from: Vec3, to: THREE.Vector3): void {
  const aim = handles.aim.current;
  if (!aim) return;
  DIR.set(to.x - from[0]!, to.y - from[1]!, to.z - from[2]!);
  const length = DIR.length();
  if (length < 1e-3) return;
  aim.quaternion.setFromUnitVectors(UP, DIR.divideScalar(length));
  const rod = Math.max(0.01, length - TIP_GAP - TIP_LEN);
  if (handles.rod.current) handles.rod.current.scale.y = rod;
  if (handles.tip.current) handles.tip.current.position.y = rod + TIP_LEN / 2;
}

type RopeHandles = { aim: RefObject<THREE.Group | null>; rod: RefObject<THREE.Group | null> };

function useRope(): RopeHandles {
  return { aim: useRef<THREE.Group>(null), rod: useRef<THREE.Group>(null) };
}

/** A crew rope, knotted to a root's pole and aimed at whichever fist is holding it. */
function Rope({ handles, at }: { handles: RopeHandles; at: Vec3 }) {
  return (
    <group ref={handles.aim} position={at}>
      <Sphere radius={0.02} segments={8} color={shade(ROPE, -0.2)} finish="fabric" />
      <group ref={handles.rod} scale={[1, 0.1, 1]}>
        <Cylinder
          position={[0, 0.5, 0]}
          radiusTop={0.011}
          height={1}
          segments={7}
          color={ROPE}
          finish="fabric"
          castShadow={false}
        />
      </group>
    </group>
  );
}

function aimRope(handles: RopeHandles, from: Vec3, to: THREE.Vector3): void {
  const aim = handles.aim.current;
  if (!aim) return;
  DIR.set(to.x - from[0]!, to.y - from[1]!, to.z - from[2]!);
  const length = DIR.length();
  if (length < 1e-3) return;
  aim.quaternion.setFromUnitVectors(UP, DIR.divideScalar(length));
  if (handles.rod.current) handles.rod.current.scale.y = length;
}

type PoleHandles = { pole: RefObject<THREE.Group | null>; flag: RefObject<THREE.Group | null> };

function usePole(): PoleHandles {
  return { pole: useRef<THREE.Group>(null), flag: useRef<THREE.Group>(null) };
}

/**
 * A root's flag pole. The pole scales from its foot so it can grow; the flag
 * rides a halyard ring in its own group so it can be lowered without the pole
 * moving, and pulsed when a find arrives.
 */
function Pole({
  handles,
  flag,
  emission,
  fine,
}: {
  handles?: PoleHandles;
  flag: string;
  emission?: { emissive: string; emissiveIntensity: number };
  fine: boolean;
}) {
  return (
    <group position={[0, CAR_ROOF, POLE_REAR]}>
      <group ref={handles?.pole ?? null}>
        <Cylinder
          position={[0, POLE_H / 2, 0]}
          radiusTop={0.008}
          height={POLE_H}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
        />
        {fine ? (
          <Sphere
            position={[0, POLE_H, 0]}
            radius={0.013}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
          />
        ) : null}
      </group>
      <group ref={handles?.flag ?? null} position={[0, POLE_H - 0.035, 0]}>
        <Box
          size={[0.1, 0.06, 0.006]}
          position={[0.058, 0, 0]}
          color={flag}
          finish="ceramic"
          {...emission}
        />
        {fine ? (
          <Ring
            position={[0, 0.03, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.014}
            tube={0.005}
            color={PALETTE.brass}
            segments={12}
          />
        ) : null}
      </group>
    </group>
  );
}

/** A low monorail car: body on the rail, a darker cabin, a window band, and a mast for its parent pointer. */
function Car({
  car,
  color,
  fine,
  mast,
  children,
}: {
  car: CarSpec;
  color: string;
  fine: boolean;
  mast: boolean;
  children?: ReactNode;
}) {
  return (
    <group position={[car.x, 0, car.z]} rotation={[0, car.yaw, 0]}>
      <SoftBox
        size={[0.15, 0.065, 0.1]}
        radius={0.02}
        position={[0, 0.055, 0]}
        color={color}
        finish="ceramic"
      />
      <SoftBox
        size={[0.11, 0.028, 0.08]}
        radius={0.01}
        position={[0, 0.1, 0]}
        color={shade(color, -0.25)}
        finish="ceramic"
      />
      <Box
        size={[0.152, 0.022, 0.07]}
        position={[0, 0.064, 0]}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.6}
        castShadow={false}
      />
      {mast ? (
        <Cylinder
          position={[0, CAR_ROOF + 0.03, 0]}
          radiusTop={0.006}
          height={0.06}
          segments={6}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.045, 0.02, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.018}
              height={0.03}
              segments={10}
              color={PALETTE.ebony}
              finish="fabric"
              castShadow={false}
            />
          ))}
          <Sphere
            position={[0.078, 0.055, 0]}
            radius={0.012}
            scale={[0.5, 1, 1]}
            segments={8}
            color={PALETTE.lampCore}
            finish="glass"
            emissive={PALETTE.lampWarm}
            emissiveIntensity={0.5}
            castShadow={false}
          />
        </>
      ) : null}
      {children}
    </group>
  );
}

/** A straight run of monorail beam, on sleepers at high detail. */
function Rail({ from, to, fine }: { from: [number, number]; to: [number, number]; fine: boolean }) {
  const dx = to[0]! - from[0]!;
  const dz = to[1]! - from[1]!;
  const length = Math.hypot(dx, dz);
  const yaw = -Math.atan2(dz, dx);
  return (
    <group position={[(from[0]! + to[0]!) / 2, 0, (from[1]! + to[1]!) / 2]} rotation={[0, yaw, 0]}>
      <Box
        size={[length, 0.02, 0.028]}
        position={[0, 0.01, 0]}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      {fine
        ? [-0.3, 0, 0.3].map((t) => (
            <Box
              key={t}
              size={[0.03, 0.012, 0.07]}
              position={[t * length, 0.006, 0]}
              color={PALETTE.walnutDark}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** One iron rib of the station roof: a half torus on two posts. */
function Arch({ z }: { z: number }) {
  return (
    <group position={[0, STAGE_TOP + ARCH_POST, z]}>
      <Ring
        radius={ARCH_R}
        tube={0.02}
        segments={24}
        arc={Math.PI}
        color={PALETTE.iron}
        finish="iron"
      />
      {([-1, 1] as const).map((side) => (
        <Cylinder
          key={side}
          position={[side * ARCH_R, -ARCH_POST / 2, 0]}
          radiusTop={0.02}
          height={ARCH_POST}
          segments={10}
          color={PALETTE.iron}
          finish="iron"
        />
      ))}
    </group>
  );
}

/** The bead of light that climbs a find path, hidden between finds. */
function Bead({ handle, color }: { handle: RefObject<THREE.Group | null>; color: string }) {
  return (
    <group ref={handle ?? null} visible={false}>
      <Sphere
        radius={0.02}
        segments={10}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={1.1}
        castShadow={false}
      />
    </group>
  );
}

/** The rope loop in a fist. Hung off the wrist so it travels with the arm. */
function RopeLoop() {
  return (
    <Ring
      position={[0, -0.02, 0.028]}
      rotation={[0, Math.PI / 2, 0]}
      radius={0.028}
      tube={0.009}
      color={ROPE}
      finish="fabric"
      segments={14}
      castShadow={false}
    />
  );
}

/**
 * World position of a rope loop, read off the posed rig rather than
 * re-deriving the arm's kinematics: the rope goes wherever the fist actually
 * went, elbow fold and body lean included.
 */
function loopPoint(forearm: RefObject<THREE.Group | null>, out: THREE.Vector3): boolean {
  const joint = forearm.current;
  if (!joint) return false;
  joint.updateWorldMatrix(true, false);
  out.set(0, -(FOREARM + 0.05), 0.028);
  joint.localToWorld(out);
  return true;
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function UnionStationAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const crewA = useRef<THREE.Group>(null);
  const crewB = useRef<THREE.Group>(null);
  const beadA = useRef<THREE.Group>(null);
  const beadB = useRef<THREE.Group>(null);
  const a1 = usePointer();
  const a2 = usePointer();
  const b1 = usePointer();
  const c1 = usePointer();
  const union = usePointer();
  const poleA = usePole();
  const poleB = usePole();
  const ropeA = useRope();
  const ropeB = useRope();

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : 0;
    // Phase 0 is the resting tableau: nothing found, nothing joined.
    const p = active ? time % PERIOD : 0;
    const reset = 1 - step(p, 6.8, 7.6);

    // FIND: hand-over-hand tugs on each rope while its bead climbs.
    const tugL = 0.5 * (bump(p, 0.55, 1.1) + bump(p, 1.1, 1.65));
    const tugR = 0.5 * bump(p, 1.7, 2.3);
    // UNION: three heaves; the crew moves only while he pulls.
    const haul = bump(p, 2.7, 3.25) + bump(p, 3.3, 3.85) + bump(p, 3.9, 4.45);
    const slide = ((step(p, 2.7, 3.25) + step(p, 3.3, 3.85) + step(p, 3.9, 4.45)) / 3) * reset;
    const lowerB = step(p, 3.85, 4.5) * reset;
    const growA = step(p, 4.0, 4.7) * reset;
    // COMPRESS rides the FIND, because that is when a disjoint set actually
    // does it: the walk from A2 up to the root is what leaves A2 pointing at
    // the root. Staging it after the union instead made the picture claim the
    // union flattens paths, which it does not.
    const compressA2 = win(p, 1.1, 1.65, 6.9, 7.5);
    // One snap on both ropes as the knot takes the strain.
    const snap = 0.35 * bump(p, 4.85, 5.45);

    const turn =
      -0.45 * win(p, 0.45, 0.75, 1.55, 1.85) +
      0.45 * win(p, 1.55, 1.85, 2.45, 2.75) +
      0.08 * Math.sin(p * 9) * haul;
    const nod = 0.12 - 0.4 * bump(p, 5.5, 6.1);
    poseCharacter(rig, { time, stride: 0, turn, nod });
    crouch(rig, 0.14 + 0.18 * haul);
    const pullL = Math.min(1, tugL + haul + snap);
    const pullR = Math.min(1, tugR + haul + snap);
    reachFor(
      rig.leftArm,
      rig.leftForearm,
      -1,
      grip(GRIP_L, -1, pullL),
      THREE.MathUtils.lerp(BEND_REST, BEND_HAUL, pullL),
    );
    reachFor(
      rig.rightArm,
      rig.rightForearm,
      1,
      grip(GRIP_R, 1, pullR),
      THREE.MathUtils.lerp(BEND_REST, BEND_HAUL, pullR),
    );
    if (rig.root.current) rig.root.current.rotation.x = -0.05 - 0.14 * haul;
    if (rig.chest.current) rig.chest.current.rotation.y += (pullL - pullR) * 0.15;

    const offsetB = -SLIDE * slide;
    if (crewB.current) crewB.current.position.x = offsetB;

    if (poleA.pole.current) poleA.pole.current.scale.y = 1 + 0.4 * growA;
    if (poleA.flag.current) {
      poleA.flag.current.position.y = POLE_H * (1 + 0.4 * growA) - 0.035;
      poleA.flag.current.scale.setScalar(1 + 0.35 * bump(p, 1.55, 2.0));
    }
    if (poleB.flag.current) {
      poleB.flag.current.position.y = THREE.MathUtils.lerp(POLE_H - 0.035, FLAG_DROP, lowerB);
      poleB.flag.current.scale.setScalar(1 + 0.35 * bump(p, 2.2, 2.65));
    }

    /* Pointers — parents that never change first, then the ones that do. */
    aimPointer(a1, A1_FROM, TARGET.fromArray(A_HOOK));
    aimPointer(c1, C1_FROM, TARGET.fromArray(C_HOOK));
    aimPointer(a2, A2_FROM, TARGET.fromArray(A1_FROM).lerp(VIA.fromArray(A_HOOK), compressA2));
    aimPointer(b1, B1_FROM, TARGET.fromArray(B_HOOK));
    aimPointer(union, B_UNION_FROM, TARGET.fromArray(A_UNION).setX(A_UNION[0]! - offsetB));
    if (union.aim.current) union.aim.current.visible = between(p, 4.25, 6.8);

    if (a2.lit.current) a2.lit.current.visible = between(p, 1.05, 2.7) || between(p, 4.8, 6.3);
    if (a1.lit.current) a1.lit.current.visible = between(p, 1.55, 2.7);
    if (b1.lit.current) b1.lit.current.visible = between(p, 2.15, 2.7) || between(p, 5.1, 6.3);
    if (union.lit.current) union.lit.current.visible = between(p, 4.25, 6.3);

    /* Find beads: A2 → A1 → root, and B1 → root. */
    if (beadA.current) {
      beadA.current.visible = between(p, 0.55, 1.7);
      if (p < 1.1) TARGET.fromArray(A2_FROM).lerp(VIA.fromArray(A1_FROM), step(p, 0.55, 1.1));
      else TARGET.fromArray(A1_FROM).lerp(VIA.fromArray(A_HOOK), step(p, 1.1, 1.65));
      beadA.current.position.copy(TARGET);
    }
    if (beadB.current) {
      beadB.current.visible = between(p, 1.7, 2.3);
      beadB.current.position.copy(
        TARGET.fromArray(B1_FROM).lerp(VIA.fromArray(B_HOOK), step(p, 1.7, 2.25)),
      );
    }

    /* Ropes: from each root's pole to the fist that holds it, wherever the pose put that fist. */
    if (crewA.current && loopPoint(rig.leftForearm, HAND)) {
      crewA.current.updateWorldMatrix(true, false);
      aimRope(ropeA, A_TIE, crewA.current.worldToLocal(HAND));
    }
    if (crewB.current && loopPoint(rig.rightForearm, HAND)) {
      crewB.current.updateWorldMatrix(true, false);
      aimRope(ropeB, B_TIE, crewB.current.worldToLocal(HAND));
    }
  });

  return (
    <CityStage color={color}>
      <Arch z={-0.41} />
      {fine ? <Arch z={-0.34} /> : null}

      <group position={[0, STAGE_TOP, 0]}>
        <Rail from={[-0.5, 0.28]} to={[0.5, 0.28]} fine={fine} />
        <Rail from={[-0.53, 0.1]} to={[0.53, 0.1]} fine={fine} />
        <Rail from={[-0.36, -0.06]} to={[-0.1, -0.06]} fine={fine} />
        <Rail from={[0.194, -0.46]} to={[0.5, -0.11]} fine={fine} />
      </group>

      {/* Crew A — the larger crew; its root is the one that survives, so its flag is the accent. */}
      <group ref={crewA} position={[0, STAGE_TOP, 0]}>
        <Car car={A_ROOT} color={CREW_A} fine={fine} mast={false}>
          <Pole handles={poleA} flag={color} emission={glow(color, active)} fine={fine} />
        </Car>
        <Car car={A1} color={CREW_A} fine={fine} mast />
        <Car car={A2} color={CREW_A} fine={fine} mast />
        <Pointer handles={a1} at={A1_FROM} color={color} />
        <Pointer handles={a2} at={A2_FROM} color={color} />
        <Rope handles={ropeA} at={A_TIE} />
        <Bead handle={beadA} color={color} />
      </group>

      {/* Crew B — the smaller crew, hauled across and hung under A's root. */}
      <group ref={crewB} position={[0, STAGE_TOP, 0]}>
        <Car car={B_ROOT} color={CREW_B} fine={fine} mast={false}>
          <Pole handles={poleB} flag={CREW_B} fine={fine} />
        </Car>
        <Car car={B1} color={CREW_B} fine={fine} mast />
        <Pointer handles={b1} at={B1_FROM} color={color} />
        <Pointer handles={union} at={B_UNION_FROM} color={color} hidden />
        <Rope handles={ropeB} at={B_TIE} />
        <Bead handle={beadB} color={color} />
      </group>

      {/* Crew C — a third component nobody asked about: a different root, so still its own crew. */}
      <group position={[0, STAGE_TOP, 0]}>
        <Car car={C_ROOT} color={CREW_C} fine={fine} mast={false}>
          <Pole flag={CREW_C} fine={fine} />
        </Car>
        <Car car={C1} color={CREW_C} fine={fine} mast />
        <Pointer handles={c1} at={C1_FROM} color={color} />
      </group>

      <Bruno
        position={BRUNO_AT}
        scale={BRUNO_SCALE}
        detail={detail}
        color={color}
        active={active}
        rig={rig}
        leftHold={<RopeLoop />}
        rightHold={<RopeLoop />}
      >
        {/* The UNO print is backlit in the accent and its three letters glow: the tee is the accent, not just the buckle. */}
        <SoftBox
          size={[0.14, 0.08, 0.008]}
          radius={0.004}
          position={[0, SKELETON.chest + 0.028, 0.088]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 0.9)}
        />
        {fine
          ? [-1, 0, 1].map((slot) => (
              // A hair larger than Bruno's own letter blocks, so no face of the two coincides.
              <Box
                key={slot}
                size={[0.024, 0.032, 0.006]}
                position={[slot * 0.034, SKELETON.chest + 0.028, 0.101]}
                color={color}
                finish="ceramic"
                {...glow(color, active)}
                castShadow={false}
              />
            ))
          : null}
      </Bruno>
    </CityStage>
  );
}
