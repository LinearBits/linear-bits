import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, Sphere, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { IRON } from './workbench';

/** Three-legged shop stool: dished seat, splayed legs, one stretcher ring. */
export function ShopStool({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const tone = shade(PALETTE.oakLight, -0.1);
  const seat = 0.63;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, seat, 0]}
        radiusTop={0.16}
        radiusBottom={0.165}
        height={0.036}
        segments={12}
        color={tone}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, seat + 0.02, 0]}
        radiusTop={0.13}
        height={0.012}
        segments={12}
        color={shade(tone, -0.14)}
        finish="polishedTimber"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => {
        const angle = (index * Math.PI * 2) / 3;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Cylinder
              position={[0.115, seat / 2, 0]}
              rotation={[0, 0, -0.17]}
              radiusTop={0.017}
              radiusBottom={0.026}
              height={seat}
              segments={7}
              color={shade(tone, -0.16)}
              finish="timber"
            />
            {detail === 'high' ? (
              <Cylinder
                position={[0.1, 0.2, 0.075]}
                rotation={[0, 0.9, Math.PI / 2]}
                radiusTop={0.012}
                height={0.19}
                segments={6}
                color={shade(tone, -0.24)}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** Splay-legged sawhorse with a kerfed beam. */
export function Sawhorse({
  position,
  rotationY,
  immersive,
}: {
  position: Vec3;
  rotationY: number;
  immersive: boolean;
}) {
  const beamY = 0.655;
  const legHeight = 0.7;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Box
        size={[0.72, 0.09, 0.11]}
        position={[0, beamY, 0]}
        color={PALETTE.oakLight}
        finish="timber"
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`${sx}-${sz}`}
            size={[0.052, legHeight, 0.052]}
            position={[sx * 0.26, 0.335, sz * 0.1]}
            rotation={[sz * -0.18, 0, sx * 0.16]}
            color={shade(PALETTE.oakLight, -0.16)}
            finish="timber"
          />
        )),
      )}
      <Box
        size={[0.5, 0.045, 0.028]}
        position={[0, 0.3, 0]}
        color={shade(PALETTE.oakLight, -0.24)}
        finish="timber"
        castShadow={false}
      />
      {immersive
        ? [-0.18, 0.04, 0.22].map((x) => (
            <Box
              key={`kerf-${x}`}
              size={[0.01, 0.016, 0.112]}
              position={[x, beamY + 0.04, 0]}
              color={PALETTE.walnutDark}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/**
 * A canvas apron on a peg rail.
 *
 * The only thing in this room that is about the person rather than the work:
 * it is off, so they are not here, and it hangs crooked because nobody squares
 * an apron up. It hangs from one peg by its neck strap rather than sitting flat
 * on the rail, which is why the strap is modelled and the waist ties are not.
 */
export function ApronPeg({ seed }: { seed: string }) {
  const canvas = shade(PALETTE.leather, -0.22);
  // How far off square it hangs. Small: an apron on a peg still finds plumb.
  const skew = seededRange(seed, 3, -0.06, 0.06);

  return (
    <group>
      <Box
        size={[0.34, 0.055, 0.03]}
        position={[0, 0, 0.016]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <Cylinder
        position={[-0.075, 0.004, 0.062]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.014}
        height={0.08}
        segments={8}
        color={PALETTE.oakPale}
        finish="polishedTimber"
      />
      {/* Neck strap, taking the whole weight off the one peg. */}
      <Box
        size={[0.026, 0.19, 0.012]}
        position={[-0.055, -0.095, 0.045]}
        rotation={[0, 0, -0.2]}
        color={shade(PALETTE.leather, 0.04)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.21, 0.22, 0.014]}
        position={[0.008, -0.29, 0.048]}
        rotation={[0, 0, skew]}
        color={canvas}
        finish="fabric"
      />
      <Box
        size={[0.34, 0.33, 0.016]}
        position={[0.012, -0.55, 0.05]}
        rotation={[0, 0, skew * 0.6]}
        color={shade(canvas, -0.04)}
        finish="fabric"
      />
      {/* Nail pocket across the front, sagging where it always sags. */}
      <Box
        size={[0.17, 0.1, 0.009]}
        position={[0.02, -0.6, 0.061]}
        rotation={[0, 0, skew * 0.6]}
        color={shade(PALETTE.leather, -0.34)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/** Swing-arm task lamp clamped to the back edge of the bench. */
export function TaskLamp({
  position,
  rotationY,
  cast,
}: {
  position: Vec3;
  rotationY: number;
  cast: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Clamp: two jaws gripping the benchtop, with a thumbscrew under them. */}
      <Box size={[0.085, 0.022, 0.12]} position={[0, 0.012, 0]} color={IRON} finish="iron" />
      <Box
        size={[0.085, 0.022, 0.12]}
        position={[0, -0.088, 0]}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.024, 0.09, 0.02]}
        position={[0, -0.038, -0.05]}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, -0.1, 0.03]}
        radiusTop={0.009}
        height={0.05}
        segments={6}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, -0.128, 0.03]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.006}
        height={0.07}
        segments={6}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />

      <Cylinder
        position={[0, 0.24, 0]}
        radiusTop={0.013}
        height={0.42}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
      />
      <Sphere
        position={[0, 0.45, 0]}
        radius={0.026}
        segments={8}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <group position={[0, 0.45, 0]} rotation={[0, 0, -0.62]}>
        <Cylinder
          position={[0, 0.16, 0]}
          radiusTop={0.012}
          height={0.34}
          segments={8}
          color={PALETTE.steel}
          finish="iron"
        />
        {/* Tension spring alongside the arm. */}
        <Cylinder
          position={[0.026, 0.16, 0]}
          radiusTop={0.008}
          height={0.24}
          segments={6}
          color={shade(PALETTE.steel, -0.22)}
          finish="iron"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.34, 0]}
          radius={0.024}
          segments={8}
          color={IRON}
          finish="iron"
          castShadow={false}
        />
        <group position={[0, 0.34, 0]} rotation={[0, 0, 1.3]}>
          <Cylinder
            position={[0, 0.09, 0]}
            radiusTop={0.13}
            radiusBottom={0.05}
            height={0.16}
            segments={14}
            color={shade(PALETTE.iron, 0.14)}
            finish="paintedTrim"
          />
          {/* White enamel lining, so the shade reads as a reflector. */}
          <Cylinder
            position={[0, 0.092, 0]}
            radiusTop={0.12}
            radiusBottom={0.048}
            height={0.15}
            segments={14}
            color={PALETTE.trim}
            finish="ceramic"
            emissive={PALETTE.lampWarm}
            emissiveIntensity={0.34}
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.017, 0]}
            radiusTop={0.133}
            radiusBottom={0.128}
            height={0.014}
            segments={14}
            color={shade(PALETTE.iron, 0.24)}
            finish="iron"
            castShadow={false}
          />
          <Sphere
            position={[0, 0.05, 0]}
            radius={0.045}
            segments={10}
            color={PALETTE.lampCore}
            emissive={PALETTE.lampWarm}
            emissiveIntensity={2.1}
            finish="ceramic"
            castShadow={false}
          />
          {cast ? (
            <pointLight
              position={[0, 0.0, 0]}
              color={PALETTE.lampWarm}
              intensity={1.3}
              distance={3.4}
              decay={2}
            />
          ) : null}
        </group>
      </group>
    </group>
  );
}

/** Swept sawdust and plane shavings on the floor. */
export function Sawdust({
  position,
  seed,
  radius,
  detail,
}: {
  position: Vec3;
  seed: string;
  radius: number;
  detail: RoomDetail;
}) {
  const dust = shade(PALETTE.oakPale, 0.2);
  // Opaque, though it was authored at 0.9 and 0.92. `Surface` turns any opacity
  // under 1 into a transparent material and `StaticBatch` refuses transparency
  // outright, so a tenth of a percent of see-through nobody can perceive cost
  // six permanently-unmergeable, per-frame-depth-sorted draw calls — for dust.
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.005, 0]}
        radiusTop={radius}
        radiusBottom={radius * 1.12}
        height={0.011}
        segments={14}
        color={dust}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[radius * 0.42, 0.009, -radius * 0.3]}
        radiusTop={radius * 0.52}
        radiusBottom={radius * 0.66}
        height={0.014}
        segments={12}
        color={shade(dust, 0.06)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: 3 }, (_, index) => (
            <mesh
              scale={0.036}
              geometry={unitTorus(0.0045 / 0.036, 4, 10, 4.1)}
              key={index}
              position={[
                seededRange(seed, index + 3, -radius, radius),
                0.016,
                seededRange(seed, index + 7, -radius, radius),
              ]}
              rotation={[Math.PI / 2, 0, seededRange(seed, index + 11, 0, Math.PI)]}
              castShadow={false}
              receiveShadow
            >
              <Surface color={shade(PALETTE.oakPale, 0.24)} finish="timber" />
            </mesh>
          ))
        : null}
    </group>
  );
}

/**
 * Timber stored overhead, on two joists slung from the ceiling.
 *
 * The workshop had the emptiest upper volume in the house by a wide margin:
 * seven of its 278 meshes above 1.7 m and none above 2.3. Everything it owns —
 * bench, rack, chest, pegboard — tops out at 1.7, so from the doorway the room
 * was a band of tools with two metres of bare plaster over it.
 *
 * A shop stores its long stock in the roof, which is the one place nobody
 * bumps into it. That is the honest fixture here, and it happens to be the best
 * possible occluder: boards laid across the room at head height cross the whole
 * space, are seen end-on from one door and broadside from another, and the gaps
 * between them let the ceiling through so it never reads as a lid.
 */
export function OverheadStock({
  mount,
  span,
  seed,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  span: number;
  seed: string;
  detail: RoomDetail;
}) {
  const bearers = 2;
  const gauge = 0.44;
  const boards = detail === 'high' ? 5 : 3;
  return (
    <group>
      {Array.from({ length: bearers }, (_, index) => {
        const z = (index - (bearers - 1) / 2) * gauge;
        return (
          <group key={index} position={[0, 0, z]}>
            {[-1, 1].map((side) => (
              <Box
                key={side}
                size={[0.05, mount.drop, 0.05]}
                position={[side * (span / 2 - 0.1), mount.y + mount.drop / 2, 0]}
                color={PALETTE.iron}
                finish="iron"
                castShadow={false}
              />
            ))}
            <Box
              size={[span, 0.075, 0.055]}
              position={[0, mount.y - 0.038, 0]}
              color={shade(PALETTE.oakPale, -0.22)}
              finish="timber"
            />
          </group>
        );
      })}

      {Array.from({ length: boards }, (_, index) => {
        const salt = index * 16 + 820;
        const width = seededRange(seed, salt, 0.075, 0.14);
        const thickness = seededRange(seed, salt + 1, 0.022, 0.042);
        // Laid across the bearers with the ends ragged, the way a stack that
        // has been drawn from actually sits — a flush stack reads as a slab.
        const z = -gauge * 0.72 + (gauge * 1.44 * index) / Math.max(1, boards - 1);
        return (
          <Box
            key={index}
            size={[span * seededRange(seed, salt + 2, 0.74, 0.98), thickness, width]}
            position={[
              seededRange(seed, salt + 3, -0.09, 0.09),
              mount.y + thickness / 2 + 0.001,
              z + seededRange(seed, salt + 4, -0.018, 0.018),
            ]}
            rotation={[0, seededRange(seed, salt + 5, -0.03, 0.03), 0]}
            color={shade(PALETTE.oakPale, seededRange(seed, salt + 6, -0.16, 0.1))}
            finish="timber"
          />
        );
      })}

      {detail === 'high' ? (
        /* A coil of flex and a hook hanging off the near bearer — the detail
           that says this is working storage rather than a shelf. */
        <group position={[span * 0.26, mount.y - 0.076, -gauge / 2]}>
          <Cylinder
            position={[0, -0.055, 0]}
            radiusTop={0.007}
            height={0.11}
            segments={6}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <mesh
            scale={0.062}
            geometry={unitTorus(0.014 / 0.062, 5, 12)}
            position={[0, -0.16, 0]}
            rotation={[0.4, 0, 0]}
            castShadow={false}
            receiveShadow
          >
            <Surface color={shade(PALETTE.ebony, 0.14)} finish="iron" />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}
