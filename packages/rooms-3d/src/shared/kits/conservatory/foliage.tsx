import type { ReactElement } from 'react';
import { PALETTE, seededRange, seededUnit, shade } from '../../materials';
import { Cylinder, Sphere, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';

export const TERRACOTTA = shade(PALETTE.brick, 0.16);

export const LEAF = PALETTE.foliage;

export const LEAF_DEEP = PALETTE.foliageDeep;

/** One leaf blade: a flattened ovoid growing out along +x from its stalk. */
export function Leaf({
  position,
  rotation,
  length,
  tone,
}: {
  position?: Vec3;
  rotation?: Vec3;
  length: number;
  tone: string;
}) {
  return (
    <group {...(position ? { position } : {})} {...(rotation ? { rotation } : {})}>
      <Sphere
        position={[length * 0.5, 0, 0]}
        radius={length * 0.5}
        segments={6}
        scale={[1, 0.16, 0.58]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/** A vine: a chain of stem segments, each carrying leaves, curling as it goes. */
export function Vine({
  segments,
  length,
  thickness,
  lean,
  leanStep,
  spin,
  leafLength,
  seed,
  salt,
  detail,
  alternate = false,
}: {
  segments: number;
  length: number;
  thickness: number;
  lean: number;
  leanStep: number;
  spin: number;
  leafLength: number;
  seed: string;
  salt: number;
  detail: RoomDetail;
  /** True for a climber, which weaves either side of vertical instead of curling one way. */
  alternate?: boolean;
}): ReactElement | null {
  if (segments <= 0) return null;
  const tone = shade(salt % 2 === 0 ? LEAF : LEAF_DEEP, seededRange(seed, salt + 2, -0.1, 0.12));
  return (
    <group rotation={[lean, spin + seededRange(seed, salt, -0.3, 0.3), 0]}>
      <Cylinder
        position={[0, length / 2, 0]}
        radiusTop={thickness * 0.82}
        radiusBottom={thickness}
        height={length}
        segments={5}
        color={shade(LEAF_DEEP, -0.06)}
        finish="fabric"
        castShadow={false}
      />
      <Leaf
        position={[0, length * 0.52, 0]}
        rotation={[0, seededRange(seed, salt + 1, -0.45, 0.45), 0.55]}
        length={leafLength}
        tone={tone}
      />
      {detail === 'high' ? (
        <Leaf
          position={[0, length * 0.84, 0]}
          rotation={[0, Math.PI + seededRange(seed, salt + 3, -0.45, 0.45), -0.4]}
          length={leafLength * 0.84}
          tone={shade(tone, -0.08)}
        />
      ) : null}
      <group position={[0, length, 0]}>
        <Vine
          segments={segments - 1}
          length={length * 0.88}
          thickness={thickness * 0.84}
          lean={leanStep}
          leanStep={alternate ? -leanStep : leanStep}
          spin={seededRange(seed, salt + 5, -0.25, 0.25)}
          leafLength={leafLength * 0.9}
          seed={seed}
          salt={salt + 7}
          detail={detail}
          alternate={alternate}
        />
      </group>
    </group>
  );
}

/** A small plant sitting in a pot: splayed stems, each with a blade or two. */
export function PottedPlant({
  radius,
  baseY,
  seed,
  detail,
}: {
  radius: number;
  baseY: number;
  seed: string;
  detail: RoomDetail;
}) {
  const stems = detail === 'low' ? 2 : 3;
  return (
    <group position={[0, baseY, 0]}>
      {Array.from({ length: stems }, (_, index) => {
        // A private block of salts per stem. Written as `index + 3/5/7` the
        // blocks overlapped: with three stems the third stem's lean and the
        // first stem's length were the same hash, so the "variation" moved in
        // lockstep and the clump read as a repeat.
        const salt = index * 16;
        const spin = (index / stems) * Math.PI * 2 + seededUnit(seed, salt);
        const lean = seededRange(seed, salt + 1, 0.24, 0.62);
        const length = radius * seededRange(seed, salt + 2, 1.5, 2.4);
        const tone = shade(
          index % 2 === 0 ? LEAF : LEAF_DEEP,
          seededRange(seed, salt + 3, -0.1, 0.12),
        );
        return (
          <group key={index} rotation={[0, spin, 0]}>
            <group rotation={[lean, 0, 0]}>
              <Cylinder
                position={[0, length / 2, 0]}
                radiusTop={0.005}
                radiusBottom={0.008}
                height={length}
                segments={5}
                color={shade(LEAF_DEEP, -0.08)}
                finish="fabric"
                castShadow={false}
              />
              <Leaf
                position={[0, length * 0.94, 0]}
                rotation={[0, 0, -0.55]}
                length={radius * 1.15}
                tone={tone}
              />
              {detail === 'high' ? (
                <Leaf
                  position={[0, length * 0.58, 0]}
                  rotation={[0, Math.PI, 0.5]}
                  length={radius * 0.85}
                  tone={shade(tone, -0.1)}
                />
              ) : null}
            </group>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Terracotta pot: a tapered body on a small foot, a collar and a rolled rim
 * that stands proud of it, dark soil high in the pot or a shadowed interior
 * well down inside an empty one.
 */
export function Pot({
  position,
  radius,
  height,
  seed,
  planted,
  tone = TERRACOTTA,
  rotationY = 0,
  detail,
}: {
  position: Vec3;
  radius: number;
  height: number;
  seed: string;
  planted?: boolean;
  tone?: string;
  rotationY?: number;
  detail: RoomDetail;
}) {
  const bodyHeight = height - 0.02;
  const rimHeight = Math.min(0.03, height * 0.18);
  const roll = Math.min(0.014, radius * 0.17);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.009, 0]}
          radiusTop={radius * 0.74}
          radiusBottom={radius * 0.79}
          height={0.018}
          segments={12}
          color={shade(tone, -0.2)}
          finish="ceramic"
        />
      ) : null}
      <Cylinder
        position={[0, bodyHeight / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.7}
        height={bodyHeight}
        segments={12}
        color={tone}
        finish="ceramic"
      />
      <Cylinder
        position={[0, height - rimHeight / 2 - 0.012, 0]}
        radiusTop={radius * 1.05}
        radiusBottom={radius * 1.01}
        height={rimHeight}
        segments={12}
        color={shade(tone, 0.08)}
        finish="ceramic"
        castShadow={false}
      />
      <mesh
        scale={radius * 1.02}
        geometry={unitTorus(roll / (radius * 1.02), 5, 14)}
        position={[0, height - 0.008, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(tone, 0.18)} finish="ceramic" />
      </mesh>
      <Cylinder
        position={[0, planted ? height - 0.03 : height * 0.52, 0]}
        radiusTop={planted ? radius * 0.95 : radius * 0.84}
        height={0.016}
        segments={12}
        color={planted ? PALETTE.walnutDark : shade(tone, -0.52)}
        finish="plaster"
        castShadow={false}
      />
      {planted ? (
        <PottedPlant radius={radius} baseY={height - 0.026} seed={seed} detail={detail} />
      ) : null}
    </group>
  );
}
