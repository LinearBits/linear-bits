import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';

/** Stringer-and-tread step stool with a rounded tread nosing. */
export function StepStool({ position, rotationY }: { position: Vec3; rotationY: number }) {
  const tone = PALETTE.oakLight;
  const stringer = shade(tone, -0.16);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Treads overhang the stringers and are worn round on the nose. */}
      <SoftBox
        size={[0.48, 0.034, 0.3]}
        radius={0.014}
        position={[0, 0.445, -0.02]}
        color={tone}
        finish="polishedTimber"
      />
      <SoftBox
        size={[0.48, 0.034, 0.26]}
        radius={0.014}
        position={[0, 0.225, 0.17]}
        color={shade(tone, -0.05)}
        finish="polishedTimber"
      />
      <Box
        size={[0.042, 0.46, 0.46]}
        position={[-0.215, 0.23, 0.06]}
        color={stringer}
        finish="timber"
      />
      <Box
        size={[0.042, 0.46, 0.46]}
        position={[0.215, 0.23, 0.06]}
        color={stringer}
        finish="timber"
      />
      {/* Cleats under each tread and a brace across the back. */}
      <Box
        size={[0.4, 0.03, 0.05]}
        position={[0, 0.412, -0.09]}
        color={shade(tone, -0.24)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[0.4, 0.055, 0.026]}
        position={[0, 0.1, -0.14]}
        color={shade(tone, -0.24)}
        finish="timber"
        castShadow={false}
      />
    </group>
  );
}

/** Footprint radius of a coil, the loose tail included. */
export const ROPE_REACH = 0.4;

/** Coil of rope: flat concentric turns with a loose top turn and a tail. */
export function RopeCoil({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const hemp = shade(PALETTE.linen, -0.18);
  const turns = detail === 'low' ? 2 : 3;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {Array.from({ length: turns }, (_, turn) => (
        <mesh
          scale={0.2 - turn * 0.046}
          geometry={unitTorus(0.019 / (0.2 - turn * 0.046), 6, 18)}
          key={turn}
          position={[turn * 0.006, 0.02 + (turn % 2) * 0.004, turn * 0.004]}
          rotation={[Math.PI / 2, 0, turn * 0.5]}
          castShadow
          receiveShadow
        >
          <Surface color={shade(hemp, turn * -0.04)} finish="fabric" />
        </mesh>
      ))}
      {detail === 'high' ? (
        <>
          {/* Top turn, riding up off the flat coil. */}
          <mesh
            scale={0.17}
            geometry={unitTorus(0.019 / 0.17, 6, 18)}
            position={[0.01, 0.055, -0.01]}
            rotation={[Math.PI / 2 - 0.14, 0, 0.9]}
            castShadow
            receiveShadow
          >
            <Surface color={shade(hemp, 0.05)} finish="fabric" />
          </mesh>
          {/* Loose tail running away from the coil. */}
          <mesh
            scale={0.15}
            geometry={unitTorus(0.018 / 0.15, 5, 12, 1.7)}
            position={[0.19, 0.019, 0.12]}
            rotation={[Math.PI / 2, 0, -0.6]}
            castShadow={false}
            receiveShadow
          >
            <Surface color={shade(hemp, -0.06)} finish="fabric" />
          </mesh>
        </>
      ) : null}
    </group>
  );
}

/** Dust sheet over a stored chest: pooled hem, draped corners. */
export function DustSheet({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const cloth = shade(PALETTE.linen, 0.06);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* The chest underneath, only its dark feet showing. */}
      <Box
        size={[0.74, 0.6, 0.48]}
        position={[0, 0.3, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <SoftBox
        size={[0.86, 0.7, 0.6]}
        radius={0.13}
        position={[0, 0.37, 0]}
        color={cloth}
        finish="fabric"
      />
      {/* Skirt flaring out, then a hem pooled on the floor. */}
      <SoftBox
        size={[0.9, 0.24, 0.64]}
        radius={0.07}
        position={[0.01, 0.14, 0.005]}
        rotation={[0, 0, 0.03]}
        color={shade(cloth, -0.07)}
        finish="fabric"
      />
      <SoftBox
        size={[0.96, 0.05, 0.68]}
        radius={0.05}
        position={[0.02, 0.025, 0.01]}
        rotation={[0, 0.06, 0]}
        color={shade(cloth, -0.13)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[0.19, 0.4, 0.02]}
            position={[0.36, 0.24, 0.29]}
            rotation={[0.1, 0.24, 0.3]}
            color={shade(cloth, -0.15)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.17, 0.34, 0.02]}
            position={[-0.37, 0.26, -0.27]}
            rotation={[-0.1, 0.3, -0.24]}
            color={shade(cloth, -0.15)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Coopered barrel: bulged staves, iron hoops, a head recessed inside the chime. */
export function Barrel({ position, detail }: { position: Vec3; detail: RoomDetail }) {
  const stave = PALETTE.walnut;
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.19, 0]}
        radiusTop={0.245}
        radiusBottom={0.2}
        height={0.38}
        segments={14}
        color={stave}
        finish="timber"
      />
      <Cylinder
        position={[0, 0.55, 0]}
        radiusTop={0.205}
        radiusBottom={0.245}
        height={0.34}
        segments={14}
        color={shade(stave, 0.05)}
        finish="timber"
      />
      {(detail === 'high' ? [0.07, 0.37, 0.66] : [0.37]).map((y) => (
        <Cylinder
          key={y}
          position={[0, y, 0]}
          radiusTop={0.246}
          radiusBottom={0.238}
          height={0.042}
          segments={14}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      {/* Chime: the stave ends standing proud of the head. */}
      <Cylinder
        position={[0, 0.715, 0]}
        radiusTop={0.203}
        radiusBottom={0.207}
        height={0.055}
        segments={14}
        color={shade(stave, -0.16)}
        finish="timber"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.708, 0]}
        radiusTop={0.185}
        height={0.026}
        segments={14}
        color={shade(stave, 0.16)}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.46, 0.226]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.028}
          height={0.03}
          segments={10}
          color={shade(stave, -0.3)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Broom: ferruled head, bristles splaying and worn off square. */
export function Broom({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const bristle = shade(PALETTE.linen, -0.3);
  return (
    <group position={position} rotation={[0.16, rotationY, 0.1]}>
      <Cylinder
        position={[0, 0.76, 0]}
        radiusTop={0.019}
        radiusBottom={0.022}
        height={1.4}
        segments={8}
        color={PALETTE.oakPale}
        finish="timber"
      />
      {/* Ferrule where the handle enters the stock. */}
      <Cylinder
        position={[0, 0.2, 0]}
        radiusTop={0.03}
        height={0.055}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.3, 0.07, 0.085]}
        position={[0, 0.15, 0]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <Box
        size={[0.29, 0.08, 0.07]}
        position={[0, 0.075, 0]}
        color={bristle}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[0.34, 0.055, 0.095]}
          position={[0, 0.026, 0.004]}
          color={shade(bristle, -0.1)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Deck pallet — the thing a stack of crates actually stands on. */
export function Pallet({
  position,
  rotationY = 0,
  width,
  depth,
  seed,
  detail,
}: {
  position: Vec3;
  rotationY?: number;
  width: number;
  depth: number;
  seed: string;
  detail: RoomDetail;
}) {
  const tone = shade(PALETTE.oakPale, -0.22);
  const boards = detail === 'low' ? 3 : 5;
  const step = depth / boards;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-1, 0, 1].map((sx) => (
        <Box
          key={sx}
          size={[0.085, 0.072, depth]}
          position={[sx * (width / 2 - 0.05), 0.036, 0]}
          color={shade(tone, -0.16)}
          finish="timber"
        />
      ))}
      {Array.from({ length: boards }, (_, index) => (
        <Box
          key={`deck-${index}`}
          size={[width, 0.019, step * 0.72]}
          position={[0, 0.082, -depth / 2 + step * (index + 0.5)]}
          color={shade(tone, seededRange(seed, index, -0.1, 0.08))}
          finish="timber"
          castShadow={false}
        />
      ))}
    </group>
  );
}
