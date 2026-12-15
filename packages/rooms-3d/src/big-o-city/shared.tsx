/**
 * What every Big O City anchor stands on and poses with.
 *
 * The crossover museum grew these helpers twice, once per file, and neither
 * copy was importable. The city has sixteen modules, so they live here once:
 * the stage every district is built on, the small torus/cone/glow parts, the
 * posing helpers that point a rigged arm at a thing in stage space or land a
 * hand ON it, and the small timeline helpers (a hold, a keyframe track, the
 * bubble sort two districts stage).
 *
 * `CityStage` is deliberately not the museum's ebony disc. A district stands
 * on a pale pavement slab with a painted kerb in the locus accent — bright
 * Big O City, not the dark house — and the kerb is the one glow the stage
 * contributes, so an anchor's own accent element still reads as THE element.
 */

import { useMemo, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade, type FinishName } from '../shared/materials';
import {
  Cylinder,
  Ring as SharedRing,
  SoftBox,
  type RingProps as SharedRingProps,
  type Vec3,
} from '../shared/primitives';
import { SKELETON, type CharacterRig } from '../shared/character';

const { clamp, smoothstep } = THREE.MathUtils;
const STRUT_UP = new THREE.Vector3(0, 1, 0);
const strutDirection = new THREE.Vector3();
const strutQuaternion = new THREE.Quaternion();
const strutEuler = new THREE.Euler();

export type Emission = { emissive: string; emissiveIntensity: number };

/** Accent emissive pair — quiet at rest, lit when the locus is selected. */
export function glow(color: string, active: boolean, strength = 1): Emission {
  return { emissive: color, emissiveIntensity: (active ? 1.05 : 0.18) * strength };
}

/** Stage radius; anchors keep their footprint inside it so they stay in the 1.3 m box. */
const STAGE_RADIUS = 0.6;
/** Top face of the stage — where feet go. */
export const STAGE_TOP = 0.08;

export function CityStage({ color, children }: { color: string; children: ReactNode }) {
  return (
    <group>
      <Cylinder
        position={[0, STAGE_TOP / 2, 0]}
        radiusTop={STAGE_RADIUS + 0.01}
        radiusBottom={STAGE_RADIUS + 0.04}
        height={STAGE_TOP}
        segments={28}
        color={shade(PALETTE.stoneLight, 0.18)}
        finish="stone"
      />
      <Ring
        position={[0, STAGE_TOP - 0.004, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={STAGE_RADIUS - 0.04}
        tube={0.012}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={0.24}
      />
      {children}
    </group>
  );
}

export type RingProps = Omit<SharedRingProps, 'tube'> & { tube?: number };

/** The city's ring: the shared `Ring` defaulting to a 15 mm tube, seven sides and 28 around. */
export function Ring({ tube = 0.015, radialSegments = 7, segments = 28, ...props }: RingProps) {
  return <SharedRing tube={tube} radialSegments={radialSegments} segments={segments} {...props} />;
}

export function Cone({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius,
  height,
  color,
  finish = 'fabric',
  emissive,
  emissiveIntensity,
  segments = 16,
}: {
  position?: Vec3;
  rotation?: Vec3;
  radius: number;
  height: number;
  color: string;
  finish?: FinishName;
  emissive?: string;
  emissiveIntensity?: number;
  segments?: number;
}) {
  return (
    <Cylinder
      position={position}
      rotation={rotation}
      radiusTop={0}
      radiusBottom={radius}
      height={height}
      segments={segments}
      color={color}
      finish={finish}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
}

export function GlowBox({
  size,
  position,
  rotation,
  color,
  active,
  finish = 'ceramic',
  radius = 0.025,
}: {
  size: Vec3;
  position: Vec3;
  rotation?: Vec3;
  color: string;
  active: boolean;
  finish?: FinishName;
  radius?: number;
}) {
  return (
    <SoftBox
      size={size}
      radius={radius}
      position={position}
      rotation={rotation}
      color={color}
      finish={finish}
      emissive={color}
      emissiveIntensity={active ? 0.9 : 0.18}
    />
  );
}

/** A +Y cylinder laid along `from` → `to` — a rod, a rope, a rail, a chain link. */
export function Strut({
  from,
  to,
  radius = 0.014,
  radiusEnd,
  color,
  finish = 'iron',
  segments = 8,
  emissive,
  emissiveIntensity,
  castShadow = false,
}: {
  from: Vec3;
  to: Vec3;
  radius?: number;
  radiusEnd?: number;
  color: string;
  finish?: FinishName;
  segments?: number;
  emissive?: string;
  emissiveIntensity?: number;
  castShadow?: boolean;
}) {
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  const placement = useMemo(() => {
    const delta = strutDirection.set(bx - ax, by - ay, bz - az);
    const length = Math.max(delta.length(), 0.0001);
    const euler = strutEuler.setFromQuaternion(
      strutQuaternion.setFromUnitVectors(STRUT_UP, delta.divideScalar(length)),
    );
    return {
      position: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2] as Vec3,
      rotation: [euler.x, euler.y, euler.z] as Vec3,
      length,
    };
  }, [ax, ay, az, bx, by, bz]);
  return (
    <Cylinder
      position={placement.position}
      rotation={placement.rotation}
      radiusTop={radiusEnd ?? radius}
      radiusBottom={radius}
      height={placement.length}
      segments={segments}
      color={color}
      finish={finish}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
      castShadow={castShadow}
      receiveShadow={false}
    />
  );
}

/* ------------------------------------------------------------------ *
 * Posing helpers
 *
 * `SKELETON` publishes the joint HEIGHTS, which is what a hat or a held prop
 * needs. An arm that has to point at something also needs the shoulder's
 * lateral offset and the rotation order the rig composes in, so both live here.
 * ------------------------------------------------------------------ */

/** Half the shoulder span in `character.tsx`; a rigged arm swings from ±this. */
export const SHOULDER_HALF = 0.133;
/** The hand group hangs this far below the wrist in `character.tsx` — what a held prop or a landing wrist adds to a forearm. */
export const HAND_DROP = 0.03;
/** The share of a `turn` that `poseCharacter` gives the chest; arms hang from the chest, so an aim must undo it. */
export const CHEST_FOLLOW = 0.33;

/**
 * Euler angles that point an arm at a point in the figure's own space.
 *
 * A shoulder group hangs its segment down its own -Y, and three.js composes an
 * XYZ Euler as Rx·Ry·Rz — so the arm ends up along
 * `(sin z, -cos z · cos x, -cos z · sin x)`. Inverting that is the whole
 * helper: the Z term carries the sideways component, the X term the
 * fore-and-aft one.
 */
export function aimArm(side: 1 | -1, target: Vec3): [number, number, number] {
  const dx = target[0]! - side * SHOULDER_HALF;
  const dy = target[1]! - SKELETON.shoulder;
  const dz = target[2]!;
  const length = Math.max(1e-4, Math.hypot(dx, dy, dz));
  return [Math.atan2(-dz, -dy), 0, Math.asin(THREE.MathUtils.clamp(dx / length, -1, 1))];
}

/** Points a rigged arm at a target (figure space) and folds the elbow behind it. */
export function reachFor(
  shoulder: RefObject<THREE.Group | null>,
  elbow: RefObject<THREE.Group | null>,
  side: 1 | -1,
  target: Vec3,
  bend = 0,
): void {
  const dx = target[0]! - side * SHOULDER_HALF;
  const dy = target[1]! - SKELETON.shoulder;
  const dz = target[2]!;
  const length = Math.max(1e-4, Math.hypot(dx, dy, dz));
  if (shoulder.current) {
    shoulder.current.rotation.set(
      Math.atan2(-dz, -dy),
      0,
      Math.asin(THREE.MathUtils.clamp(dx / length, -1, 1)),
    );
  }
  if (elbow.current) elbow.current.rotation.set(bend, 0, 0);
}

/** Re-expresses a stage-space point in the local space of a placed figure. */
export function toFigureSpace(
  target: Vec3,
  origin: Vec3,
  rotationY: number,
  scale: number,
  out?: [number, number, number],
): Vec3 {
  const dx = target[0]! - origin[0]!;
  const dy = target[1]! - origin[1]!;
  const dz = target[2]! - origin[2]!;
  const cos = Math.cos(-rotationY);
  const sin = Math.sin(-rotationY);
  const x = (dx * cos + dz * sin) / scale;
  const y = dy / scale;
  const z = (-dx * sin + dz * cos) / scale;
  if (out) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
  }
  return [x, y, z];
}

/** Bends a pair of legs into a crouch and drops the hips so the feet stay down. */
/**
 * How far the sole reaches ahead of the ankle pivot, in rig units.
 *
 * Measured off `Shoe` in `character.tsx`: the sole is 0.185 long and sits 0.03
 * ahead of the pivot, so its front edge is at 0.03 + 0.185 / 2.
 */
const TOE_REACH = 0.1225;

export function crouch(rig: CharacterRig, amount: number): void {
  const thigh = SKELETON.hip - SKELETON.knee;
  const shin = SKELETON.knee - SKELETON.ankle;
  const hipAngle = -0.95 * amount;
  const kneeAngle = 1.7 * amount;
  if (rig.leftLeg.current) rig.leftLeg.current.rotation.set(hipAngle, 0, -0.12 * amount);
  if (rig.rightLeg.current) rig.rightLeg.current.rotation.set(hipAngle, 0, 0.12 * amount);
  if (rig.leftShin.current) rig.leftShin.current.rotation.x = kneeAngle;
  if (rig.rightShin.current) rig.rightShin.current.rotation.x = kneeAngle;
  if (rig.root.current) {
    // Folding the leg shortens it; without this the figure hovers.
    const drop = thigh * (1 - Math.cos(hipAngle)) + shin * (1 - Math.cos(hipAngle + kneeAngle));
    // The shared rig has no ANKLE, so the shoe pitches with the shin and its toe
    // is driven into the floor — a couple of millimetres at rest, over a
    // centimetre at the deepest brace. Lift by exactly the toe's descent so the
    // sole grazes the floor instead of cutting through it; the heel comes up,
    // which is what weight-forward bracing looks like anyway. Delete this term
    // (and TOE_REACH) once `character.tsx` grows a foot group to level.
    const pitch = hipAngle + kneeAngle;
    const toe = pitch > 0 ? TOE_REACH * Math.sin(pitch) : 0;
    rig.root.current.position.y = -drop + toe;
  }
}

/** 0 → 1 → 0 hold-and-release, for a beat that pauses at each end. */
export function beat(time: number, period: number, offset = 0): number {
  const phase = ((time + offset) % period) / period;
  return (
    THREE.MathUtils.smoothstep(phase, 0.1, 0.45) *
    (1 - THREE.MathUtils.smoothstep(phase, 0.6, 0.95))
  );
}

/** 0 → 1 over [a, b], held, then 1 → 0 over [c, d]: a hand goes to a thing, stays, and comes back. */
export function hold(t: number, a: number, b: number, c: number, d: number): number {
  return smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
}

export function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t];
}

/** `mix` into a hoisted tuple, for a frame that must not allocate; `out` may alias `a` or `b`. */
export function mixInto(out: Vec3, a: Vec3, b: Vec3, t: number): Vec3 {
  out[0] = a[0]! + (b[0]! - a[0]!) * t;
  out[1] = a[1]! + (b[1]! - a[1]!) * t;
  out[2] = a[2]! + (b[2]! - a[2]!) * t;
  return out;
}

/** A point turned about +Y by `angle`, the way a group's rotation.y turns its children. */
export function rotY([x, y, z]: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c + z * s, y, -x * s + z * c];
}

/* ------------------------------------------------------------------ *
 * Timelines
 * ------------------------------------------------------------------ */

export type Key = readonly [time: number, value: number, ease?: 'linear'];

/** Piecewise keyframes, eased with smoothstep between neighbours unless a key asks for linear. */
export function track(keys: readonly Key[], time: number): number {
  if (time <= keys[0]![0]!) return keys[0]![1]!;
  for (let index = 1; index < keys.length; index += 1) {
    const [t1, v1, ease] = keys[index]!;
    if (time < t1) {
      const [t0, v0] = keys[index - 1]!;
      const u = (time - t0) / (t1 - t0);
      return v0 + (v1 - v0) * (ease === 'linear' ? u : smoothstep(u, 0, 1));
    }
  }
  return keys[keys.length - 1]![1]!;
}

/** Bubble sort, run once at module scope: the slot of each swap and the row before it. */
export function bubbleSort(start: readonly number[]): { swaps: number[]; stages: number[][] } {
  const row = [...start];
  const swaps: number[] = [];
  const stages = [[...row]];
  for (let pass = 0; pass < row.length - 1; pass += 1) {
    for (let slot = 0; slot + 1 < row.length - pass; slot += 1) {
      if (row[slot]! > row[slot + 1]!) {
        [row[slot]!, row[slot + 1]!] = [row[slot + 1]!, row[slot]!];
        swaps.push(slot);
        stages.push([...row]);
      }
    }
  }
  return { swaps, stages };
}

/* ------------------------------------------------------------------ *
 * Two-bone reach
 * ------------------------------------------------------------------ */

const UPPER_ARM = SKELETON.shoulder - SKELETON.elbow;
/** Elbow to the hand's centre: the forearm plus the hand drop — the hand is what lands on a target. */
const LOWER_ARM = SKELETON.elbow - SKELETON.wrist + HAND_DROP;

// Scratch for `ikArm`, hoisted: a reach is solved a few times a frame for the life of a district.
const ikTarget = new THREE.Vector3();
const ikPole = new THREE.Vector3();
const ikUpper = new THREE.Vector3();
const ikFore = new THREE.Vector3();
const ikX = new THREE.Vector3();
const ikY = new THREE.Vector3();
const ikZ = new THREE.Vector3();
const ikBasis = new THREE.Matrix4();
const ikEuler = new THREE.Euler();

/**
 * Two-bone reach, in chest space: the hand lands ON the target and the elbow
 * points the way `pole` says — out to the side for a hand on a hip, out and
 * back for a hand reaching over a counter. `aimArm` alone puts the hand at
 * full stretch whatever the distance, which is fine for pointing and wrong for
 * a hand that has to sit on a thing.
 *
 * The shoulder frame is built from its columns: the segment hangs down the
 * local -Y, and an elbow bent by a negative X folds the forearm toward the
 * local +Z, so +Z must be the direction the forearm leaves the upper arm in.
 * Returns the shoulder's XYZ Euler and the elbow's X, which `reachFor`-style
 * callers set directly and blended callers lerp toward.
 */
export function ikArm(
  side: 1 | -1,
  target: Vec3,
  pole: Vec3,
  out?: [pitch: number, yaw: number, roll: number, bend: number],
): [pitch: number, yaw: number, roll: number, bend: number] {
  ikTarget.set(target[0]! - side * SHOULDER_HALF, target[1]! - SKELETON.shoulder, target[2]!);
  const distance = clamp(ikTarget.length(), 1e-3, UPPER_ARM + LOWER_ARM - 1e-3);
  if (ikTarget.lengthSq() < 1e-8) ikTarget.set(0, -1, 0);
  ikTarget.normalize();
  const atShoulder = Math.acos(
    clamp((UPPER_ARM ** 2 + distance ** 2 - LOWER_ARM ** 2) / (2 * UPPER_ARM * distance), -1, 1),
  );
  ikPole.set(pole[0]!, pole[1]!, pole[2]!);
  ikPole.addScaledVector(ikTarget, -ikTarget.dot(ikPole));
  if (ikPole.lengthSq() < 1e-8) ikPole.set(0, 0, -1).addScaledVector(ikTarget, ikTarget.z);
  if (ikPole.lengthSq() < 1e-8) ikPole.set(1, 0, 0);
  ikPole.normalize();
  ikUpper
    .copy(ikTarget)
    .multiplyScalar(Math.cos(atShoulder))
    .addScaledVector(ikPole, Math.sin(atShoulder));
  ikFore.copy(ikTarget).multiplyScalar(distance).addScaledVector(ikUpper, -UPPER_ARM).normalize();
  ikY.copy(ikUpper).negate();
  ikZ.copy(ikFore).addScaledVector(ikUpper, -ikFore.dot(ikUpper));
  if (ikZ.lengthSq() < 1e-8) ikZ.copy(ikPole);
  ikZ.normalize();
  ikX.crossVectors(ikY, ikZ);
  ikEuler.setFromRotationMatrix(ikBasis.makeBasis(ikX, ikY, ikZ), 'XYZ');
  const bend = -Math.acos(clamp(ikFore.dot(ikUpper), -1, 1));
  if (out) {
    out[0] = ikEuler.x;
    out[1] = ikEuler.y;
    out[2] = ikEuler.z;
    out[3] = bend;
    return out;
  }
  return [ikEuler.x, ikEuler.y, ikEuler.z, bend];
}
