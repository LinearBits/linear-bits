/**
 * What every Data Structures Cabin anchor is built out of.
 *
 * The cabin's material story is rustic where the house is refined — split oak,
 * blackened iron straps, hemp rope and horn — so the tones below are the whole
 * palette the twelve anchors draw on, and brass stays for hardware only. Under
 * them sit the parts every locus needs: `lit`, the strut/ring/billet wrappers
 * that keep a few hundred struts off per-render allocation, and the three
 * timing curves (`ease`, `settle`, `alive`) that make the cabin move as one
 * place rather than twelve. Anything a single locus needs lives in its module.
 */

import * as THREE from 'three';
import { PALETTE, seededRange, shade, type FinishName } from './materials';
import {
  Cylinder,
  Ring as SharedRing,
  type RingProps as SharedRingProps,
  type Vec3,
} from './primitives';

/* ------------------------------------------------------------------ tones */

export const TIMBER = PALETTE.oak;

export const TIMBER_LIGHT = PALETTE.oakLight;

export const TIMBER_PALE = PALETTE.oakPale;

export const TIMBER_DARK = PALETTE.walnut;

export const CHARRED = PALETTE.walnutDark;

export const IRON = PALETTE.iron;

export const IRON_PALE = PALETTE.steel;

export const HEMP = shade(PALETTE.oakPale, 0.16);

export const BONE = shade(PALETTE.trim, -0.04);

/** Accent emissive pair — quiet at rest, lit when the locus is selected. */
export function lit(color: string, active: boolean, rest = 0.2, peak = 1.15) {
  return { emissive: color, emissiveIntensity: active ? peak : rest };
}

/* ------------------------------------------------------------- primitives */

const AXIS_UP = new THREE.Vector3(0, 1, 0);

/**
 * Scratch maths, reused across calls.
 *
 * A cabin is a few hundred struts — rope, twine, rods, antler branches — and
 * every one of them was allocating a Vector3, a clone of it, a Quaternion and
 * an Euler on every render. The work is synchronous and the results are copied
 * into a plain tuple before returning, so one set of instances does for all.
 */
const strutDirection = new THREE.Vector3();

const strutQuaternion = new THREE.Quaternion();

const strutEuler = new THREE.Euler();

export type StrutFrame = { position: Vec3; rotation: Vec3; length: number };

/** Position/rotation/length that lays a +Y cylinder along `from` → `to`. */
export function strutFrame(from: Vec3, to: Vec3): StrutFrame {
  const direction = strutDirection.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = Math.max(direction.length(), 0.0001);
  const quaternion = strutQuaternion.setFromUnitVectors(AXIS_UP, direction.divideScalar(length));
  const euler = strutEuler.setFromQuaternion(quaternion);
  return {
    position: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    rotation: [euler.x, euler.y, euler.z],
    length,
  };
}

/** A rod, rope or string spanning two points. */
export function Strut({
  from,
  to,
  radius = 0.014,
  radiusEnd,
  color = IRON,
  finish = 'iron',
  segments = 6,
  emissive,
  emissiveIntensity,
  castShadow = false,
}: {
  from: Vec3;
  to: Vec3;
  radius?: number;
  radiusEnd?: number;
  color?: string;
  finish?: FinishName;
  segments?: number;
  emissive?: string;
  emissiveIntensity?: number;
  castShadow?: boolean;
}) {
  const frame = strutFrame(from, to);
  return (
    <Cylinder
      position={frame.position}
      rotation={frame.rotation}
      radiusTop={radiusEnd ?? radius}
      radiusBottom={radius}
      height={frame.length}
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

/** Iron ring, used for hanging hardware. */
export function Ring({
  tube = 0.009,
  color = IRON,
  ...props
}: Pick<SharedRingProps, 'position' | 'rotation' | 'radius' | 'emissive' | 'emissiveIntensity'> & {
  tube?: number;
  color?: string;
}) {
  return (
    <SharedRing
      tube={tube}
      radialSegments={6}
      segments={14}
      color={color}
      finish="iron"
      castShadow={false}
      receiveShadow={false}
      {...props}
    />
  );
}

/** Split billet: bark cylinder with a pale sawn face on each end. */
export function Billet({
  position,
  rotation = [0, 0, 0],
  radius,
  length,
  seed,
  salt,
  segments = 10,
  faceColor = TIMBER_PALE,
  faceEmissive,
  faceEmissiveIntensity,
  showFaces = true,
  rings = false,
}: {
  position: Vec3;
  rotation?: Vec3;
  radius: number;
  length: number;
  seed: string;
  salt: number;
  segments?: number;
  faceColor?: string;
  faceEmissive?: string;
  faceEmissiveIntensity?: number;
  showFaces?: boolean;
  /** Heartwood on the sawn faces and a bark ridge round the middle. */
  rings?: boolean;
}) {
  const bark = shade(TIMBER_DARK, seededRange(seed, salt, -0.12, 0.1));
  return (
    <group position={position} rotation={rotation}>
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 1.02}
        height={length}
        segments={segments}
        color={bark}
        finish="timber"
      />
      {showFaces
        ? [-1, 1].map((side) => (
            <group key={side}>
              <Cylinder
                position={[0, (side * length) / 2 + side * 0.006, 0]}
                radiusTop={radius * 0.99}
                radiusBottom={radius * 0.99}
                height={0.012}
                segments={segments}
                color={faceColor}
                finish="timber"
                emissive={faceEmissive}
                emissiveIntensity={faceEmissiveIntensity}
                castShadow={false}
              />
              {rings ? (
                <Cylinder
                  position={[0, (side * length) / 2 + side * 0.013, 0]}
                  radiusTop={radius * 0.42}
                  radiusBottom={radius * 0.42}
                  height={0.006}
                  segments={segments}
                  color={shade(faceColor, -0.16)}
                  finish="timber"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))
        : null}
      {rings ? (
        <Cylinder
          radiusTop={radius * 1.05}
          radiusBottom={radius * 1.05}
          height={length * 0.09}
          segments={segments}
          color={shade(bark, -0.14)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/* -------------------------------------------------------------- easing */

/** Cosine ease over a clamped 0..1 — the motion curve everything here shares. */
export function ease(k: number): number {
  return (1 - Math.cos(Math.PI * (k < 0 ? 0 : k > 1 ? 1 : k))) / 2;
}

/**
 * Offset ABOVE the resting height for something that has just landed: one
 * overshoot, then a squared decay. A drop that stops dead reads as a teleport.
 *
 * Zero before and after, so the piece sits at rest until it lands: holding the
 * full amplitude before `k = 0` floated it above the pile and snapped it down
 * at every loop.
 */
export function settle(k: number, amplitude: number): number {
  if (k <= 0 || k >= 1) return 0;
  const remaining = 1 - k;
  return Math.sin(k * Math.PI * 2.7) * amplitude * remaining * remaining;
}

/**
 * Floor for any animated scale.
 *
 * A zero scale gives a zero-determinant world matrix, which `StaticBatch` reads
 * as a mirrored transform and refuses to merge — the same cost as a negative
 * scale. Anything that "grows from nothing" starts here instead.
 */
export function alive(value: number): number {
  return value < 0.002 ? 0.002 : value;
}
