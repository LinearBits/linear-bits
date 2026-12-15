import { useMemo, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade, type FinishName } from './materials';
import { Box, Cylinder, Ring as SharedRing, Surface, unitCone, type Vec3 } from './primitives';
import { SKELETON } from './character';

export { SegmentedRing, SparkBurst, CabinetGlyph, Digit } from './anchorPrimitives';
export { Detective } from './detective';
export { glow } from './glow';

const LIMB_UP = new THREE.Vector3(0, 1, 0);

const limbDirection = new THREE.Vector3();

const limbQuaternion = new THREE.Quaternion();

const limbEuler = new THREE.Euler();

export function Limb({
  from,
  to,
  radius,
  color,
  finish = 'timber',
  emissive,
  emissiveIntensity,
}: {
  from: Vec3;
  to: Vec3;
  radius: number;
  color: string;
  finish?: FinishName;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
}) {
  // Deps are the six SCALARS, not the two tuples. Every call site writes its
  // endpoints as array literals in JSX, so a fresh identity arrives on every
  // render and a memo keyed on `[from, to]` recomputed every time while paying
  // for the cache as well.
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  const transform = useMemo(() => {
    const delta = limbDirection.set(bx - ax, by - ay, bz - az);
    const length = Math.max(0.001, delta.length());
    const rotation = limbEuler.setFromQuaternion(
      limbQuaternion.setFromUnitVectors(LIMB_UP, delta.divideScalar(length)),
    );
    return {
      position: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2] as Vec3,
      rotation: [rotation.x, rotation.y, rotation.z] as Vec3,
      length,
    };
  }, [ax, ay, az, bx, by, bz]);

  return (
    <Cylinder
      position={transform.position}
      rotation={transform.rotation}
      radiusTop={radius * 0.78}
      radiusBottom={radius}
      height={transform.length}
      segments={8}
      color={color}
      finish={finish}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
}

/**
 * A cone drawn straight off the cached unit-cone geometry, at a fixed sixteen
 * radial segments. NOT `Cone` below, which reaches the same shape through the
 * `Cylinder` primitive with a caller-set segment count.
 */
export function MeshCone({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius,
  height,
  color,
  finish = 'fabric',
  emissive,
  emissiveIntensity,
}: {
  position?: Vec3;
  rotation?: Vec3;
  radius: number;
  height: number;
  color: string;
  finish?: FinishName;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
}) {
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={[radius, height, radius]}
      geometry={unitCone(16)}
      castShadow
      receiveShadow
    >
      <Surface
        color={color}
        finish={finish}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  );
}

export type LinkProps = {
  from: Vec3;
  to: Vec3;
  radius?: number;
  color: string;
  finish?: FinishName;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
  segments?: number;
};

/**
 * A cylinder stretched between two points.
 *
 * Goes through the `Cylinder` primitive rather than minting a `cylinderGeometry`
 * per call, so every strut, cable and chain in this file draws off the cached
 * unit shapes in `resources.ts`.
 */
export function Link({
  from,
  to,
  radius = 0.018,
  color,
  finish = 'iron',
  emissive,
  emissiveIntensity,
  segments = 8,
}: LinkProps) {
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  const placement = useMemo(() => {
    const delta = limbDirection.set(bx - ax, by - ay, bz - az);
    const length = Math.max(0.001, delta.length());
    const euler = limbEuler.setFromQuaternion(
      limbQuaternion.setFromUnitVectors(LIMB_UP, delta.divideScalar(length)),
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
      radiusTop={radius}
      radiusBottom={radius}
      height={placement.length}
      segments={segments}
      color={color}
      finish={finish}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
}

/** A cone, taken off the shared cylinder cache by driving the top radius to nothing. */
export function Cone({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius,
  height,
  color,
  finish = 'fabric',
  emissive,
  emissiveIntensity,
  segments = 12,
}: {
  position?: Vec3;
  rotation?: Vec3;
  radius: number;
  height: number;
  color: string;
  finish?: FinishName;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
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

export type RingProps = {
  position?: Vec3;
  rotation?: Vec3;
  radius: number;
  tube?: number;
  color: string;
  finish?: FinishName;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
  opacity?: number | undefined;
};

/** The shared `Ring` at seven sides and 28 around; a see-through one neither casts nor writes depth. */
export function Ring({ tube = 0.015, opacity, ...props }: RingProps) {
  const opaque = opacity === undefined || opacity >= 1;
  return (
    <SharedRing
      tube={tube}
      radialSegments={7}
      segments={28}
      opacity={opacity}
      castShadow={opaque}
      depthWrite={opaque}
      {...props}
    />
  );
}

export function Stage({ color, children }: { color: string; children: ReactNode }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.035, 0]}
        radiusTop={0.61}
        radiusBottom={0.64}
        height={0.07}
        segments={28}
        color={PALETTE.ebony}
        finish="polishedTimber"
      />
      <Ring
        position={[0, 0.075, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.56}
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

/* ------------------------------------------------------------------ *
 * Posing helpers
 *
 * `SKELETON` publishes the joint HEIGHTS, which is what a hat or a held prop
 * needs. An arm that has to point at something also needs the shoulder's
 * lateral offset and the rotation order the rig composes in, so both live here.
 * ------------------------------------------------------------------ */

/** Half the shoulder span in `character.tsx`; a rigged arm swings from ±this. */
export const SHOULDER_HALF = 0.133;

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
  const dx = target[0] - side * SHOULDER_HALF;
  const dy = target[1] - SKELETON.shoulder;
  const dz = target[2];
  const length = Math.max(1e-4, Math.hypot(dx, dy, dz));
  return [Math.atan2(-dz, -dy), 0, Math.asin(THREE.MathUtils.clamp(dx / length, -1, 1))];
}

/** Points a rigged arm at a target and folds the elbow behind it. */
export function reachFor(
  shoulder: RefObject<THREE.Group | null>,
  elbow: RefObject<THREE.Group | null>,
  side: 1 | -1,
  target: Vec3,
  bend = 0,
): void {
  const [pitch, , roll] = aimArm(side, target);
  if (shoulder.current) shoulder.current.rotation.set(pitch, 0, roll);
  if (elbow.current) elbow.current.rotation.set(bend, 0, 0);
}

/** Re-expresses a stage-space point in the local space of a placed figure. */
export function toFigureSpace(target: Vec3, origin: Vec3, rotationY: number, scale: number): Vec3 {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const dz = target[2] - origin[2];
  const cos = Math.cos(-rotationY);
  const sin = Math.sin(-rotationY);
  return [(dx * cos + dz * sin) / scale, dy / scale, (-dx * sin + dz * cos) / scale];
}

/**
 * The active/fine coin. NOT the same component as `Coin` in prefixSum.tsx,
 * which takes a colour and a detail level instead — same collision as `Digit`
 * above, resolved the same way: the single-exhibit variant stays local.
 */
export function Coin({
  position,
  radius,
  active = false,
  fine = true,
}: {
  position: Vec3;
  radius: number;
  active?: boolean;
  fine?: boolean;
}) {
  return (
    <group position={position}>
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={radius}
        radiusBottom={radius}
        height={0.035}
        segments={20}
        color={PALETTE.brass}
        finish="brass"
        emissive={active ? PALETTE.brass : undefined}
        emissiveIntensity={active ? 0.8 : 0}
      />
      <Ring
        position={[0, 0, 0.022]}
        radius={radius * 0.67}
        tube={radius * 0.09}
        color={PALETTE.brassDark}
        finish="brass"
      />
      {fine ? (
        <>
          <Ring
            position={[0, 0, -0.022]}
            radius={radius * 0.67}
            tube={radius * 0.09}
            color={PALETTE.brassDark}
            finish="brass"
          />
          <Box
            size={[radius * 0.22, radius * 0.62, 0.01]}
            position={[0, 0, 0.024]}
            color={shade(PALETTE.brass, 0.24)}
            finish="brass"
          />
        </>
      ) : null}
    </group>
  );
}
