import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import { HEMP, IRON, IRON_PALE } from '@linearbits/rooms-3d/shared/cabinPrimitives';

export const HOIST_BEAM_Y = 1.1;

export const HOIST_UPPER_Y = 0.925;

export const HOIST_UPPER_R = 0.075;

export const HOIST_LOWER_Y = 0.7;

export const HOIST_LOWER_R = 0.055;

/** Rope centreline, riding proud of a sheave rim by its own radius. */
export const HOIST_ROPE = 0.014;

/** Gap between the blocks — the lift has to stay well short of closing it. */
export const HOIST_DROP = HOIST_UPPER_Y - HOIST_LOWER_Y;

export const HOIST_LIFT = 0.055;

/**
 * The three places a load can hang: the hook, and the two below it.
 *
 * Place 0 is the top of the heap and the only one within reach. 1 and 2 are its
 * children, and nothing about their order is promised — which is why 2 hangs
 * higher than 1 here and it still reads correctly.
 */
export const SIFT_PLACES = [
  { x: 0, y: 0.475, z: 0 },
  { x: -0.37, y: 0.39, z: -0.14 },
  { x: 0.39, y: 0.33, z: -0.08 },
];

/**
 * A sift is a run of pairwise swaps with a PARENT, never a rotation: swap with
 * the parent below the top, then swap into the top. Alternating those two swaps
 * returns the loft to its starting order after six rounds, so the loop closes —
 * and on the way each sack takes its turn at the hook and is pushed back down by
 * the next one, which is exactly what repeated pushes do to a heap.
 */
export const SIFT_SWAPS: [number, number][] = [
  [1, 2],
  [0, 1],
];

export const SIFT_ROUNDS = 6;

/** Swaps per pass that bring a load up onto the hook, and so wind the blocks. */
export const HAULS_PER_PASS = SIFT_SWAPS.filter((swap) => swap.includes(0)).length;

/** Seconds for one swap. */
export const SIFT_CYCLE = 2.7;

/** Unit length of a hanging line, before it is scaled to reach the beam. */
export const SACK_LINE = 1;

/** Pulley wheel about its own axle, so a parent group can simply spin it. */
export function SheaveWheel({
  radius,
  width,
  detail,
}: {
  radius: number;
  width: number;
  detail: 'low' | 'high';
}) {
  const ribs = detail === 'high' ? 3 : 2;
  return (
    <group>
      <Cylinder
        radiusTop={radius * 0.86}
        radiusBottom={radius * 0.86}
        height={width}
        segments={14}
        color={IRON}
        finish="iron"
      />
      {[-1, 1].map((side) => (
        <Cylinder
          key={side}
          position={[0, (side * width) / 2, 0]}
          radiusTop={radius}
          radiusBottom={radius}
          height={width * 0.26}
          segments={14}
          color={shade(IRON, 0.1)}
          finish="iron"
          castShadow={false}
        />
      ))}
      {/* ribs raised off the face — without them a turning wheel reads as still */}
      {Array.from({ length: ribs }, (_, index) => (
        <Box
          key={`rib${index}`}
          position={[0, width * 0.8, 0]}
          rotation={[0, (index * Math.PI) / ribs, 0]}
          size={[radius * 1.5, width * 0.24, radius * 0.16]}
          color={IRON_PALE}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Cylinder
        position={[0, width * 0.94, 0]}
        radiusTop={radius * 0.24}
        radiusBottom={radius * 0.24}
        height={width * 0.34}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A grain sack, modelled downward from its neck so it can hang off a hook or a
 * line. The heavier the sack, the further the cloth sags around the load.
 */
export function Sack({
  radius,
  seed,
  salt,
  cloth,
  collar = HEMP,
  emissive,
  emissiveIntensity,
  detail,
}: {
  radius: number;
  seed: string;
  salt: number;
  cloth: string;
  collar?: string;
  emissive?: string;
  emissiveIntensity?: number;
  detail: 'low' | 'high';
}) {
  const high = detail === 'high';
  const sag = seededRange(seed, salt, 1.08, 1.2);
  return (
    <group>
      {/* the gathered neck, and the cord that closes it */}
      <Cylinder
        position={[0, -radius * 0.2, 0]}
        radiusTop={radius * 0.3}
        radiusBottom={radius * 0.66}
        height={radius * 0.42}
        segments={10}
        color={shade(cloth, 0.08)}
        finish="fabric"
      />
      <Cylinder
        position={[0, -radius * 0.12, 0]}
        radiusTop={radius * 0.36}
        radiusBottom={radius * 0.36}
        height={radius * 0.12}
        segments={10}
        color={collar}
        finish="fabric"
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
        castShadow={false}
      />
      {/* the body, and the weight that has settled into the bottom of it */}
      <Sphere
        position={[0, -radius * sag, 0]}
        radius={radius}
        segments={high ? 14 : 10}
        scale={[1, sag * 0.92, 0.94]}
        color={cloth}
        finish="fabric"
      />
      <Sphere
        position={[0, -radius * sag * 1.42, 0]}
        radius={radius * 0.82}
        segments={high ? 12 : 8}
        scale={[1.04, 0.66, 0.98]}
        color={shade(cloth, -0.1)}
        finish="fabric"
        castShadow={false}
      />
      {high
        ? [-1, 1].map((side) => (
            <Sphere
              key={side}
              position={[side * radius * 0.55, -radius * 0.34, 0]}
              radius={radius * 0.2}
              segments={8}
              scale={[1, 0.7, 0.8]}
              color={shade(cloth, -0.05)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      {high ? (
        <>
          {/* the knot in the cord, and the stencil stamped on the hessian */}
          <Sphere
            position={[radius * 0.3, -radius * 0.1, radius * 0.28]}
            radius={radius * 0.16}
            segments={7}
            color={shade(collar, -0.12)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            position={[0, -radius * sag * 0.95, radius * 0.9]}
            rotation={[0.1, 0, 0]}
            size={[radius * 0.9, radius * 0.34, 0.008]}
            color={shade(cloth, -0.3)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            position={[-radius * 0.66, -radius * sag * 1.3, radius * 0.6]}
            rotation={[0, 0.4, 0.3]}
            size={[radius * 0.42, radius * 0.36, 0.008]}
            color={shade(cloth, 0.12)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}
