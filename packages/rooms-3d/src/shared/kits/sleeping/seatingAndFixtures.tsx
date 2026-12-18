import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';
import { BED_TIMBER, TaperedLeg } from './bedAndNightstand';

/** Cheval dressing mirror on a tilting stand. */
export function ChevalMirror({ detail }: { detail: RoomDetail }) {
  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={`foot-${sx}`} position={[sx * 0.28, 0, 0]}>
          <SoftBox
            size={[0.09, 0.055, 0.36]}
            radius={0.018}
            smoothness={2}
            position={[0, 0.03, 0.03]}
            color={shade(BED_TIMBER, -0.14)}
            finish="timber"
          />
          {detail === 'high'
            ? [-1, 1].map((sz) => (
                <Cylinder
                  key={sz}
                  position={[0, 0.008, 0.03 + sz * 0.13]}
                  radiusTop={0.022}
                  height={0.016}
                  segments={8}
                  color={shade(BED_TIMBER, -0.3)}
                  finish="timber"
                  castShadow={false}
                />
              ))
            : null}
        </group>
      ))}
      {[-1, 1].map((sx) => (
        <group key={`post-${sx}`} position={[sx * 0.28, 0, 0]}>
          <Cylinder
            position={[0, 0.76, 0]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.032}
            radiusBottom={0.042}
            height={1.4}
            segments={4}
            color={BED_TIMBER}
            finish="polishedTimber"
          />
          <Sphere
            position={[0, 1.49, 0]}
            radius={0.036}
            segments={8}
            scale={[1, 1.15, 1]}
            color={shade(BED_TIMBER, 0.1)}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
      <Box
        size={[0.5, 0.045, 0.045]}
        position={[0, 0.26, 0]}
        color={shade(BED_TIMBER, -0.04)}
        finish="polishedTimber"
        castShadow={false}
      />
      <group position={[0, 0.9, 0.05]} rotation={[-0.16, 0, 0]}>
        <SoftBox
          size={[0.54, 1.06, 0.05]}
          radius={0.014}
          smoothness={2}
          color={shade(BED_TIMBER, 0.08)}
          finish="polishedTimber"
        />
        <Box
          size={[0.47, 0.99, 0.02]}
          position={[0, 0, 0.026]}
          color={shade(BED_TIMBER, 0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[0.43, 0.95, 0.02]}
          position={[0, 0, 0.036]}
          color={shade(PALETTE.glassCool, 0.14)}
          roughness={0.05}
          metalness={0.72}
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.38, 0.28, 0.008]}
            position={[0, 0.24, 0.048]}
            color={shade(PALETTE.plaster, 0.05)}
            finish="glass"
            opacity={0.32}
            depthWrite={false}
            castShadow={false}
          />
        ) : null}
      </group>
      {[-1, 1].map((sx) => (
        <group key={`knob-${sx}`} position={[sx * 0.28, 0.9, 0.05]}>
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.02}
            radiusBottom={0.026}
            height={0.03}
            segments={8}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[sx * 0.026, 0, 0]}
            radius={0.028}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </group>
      ))}
    </group>
  );
}

/**
 * Low bedroom chair: tapered legs, a sprung seat cushion with a piped edge, a
 * buttoned back between two upright stiles, roll arms, and a throw folded over
 * one of them.
 *
 * It goes on the length of bed wall left over once the bed is pushed clear of
 * the anchor square — floor the old 3.2 m bay simply did not have.
 */
export function BedroomChair({
  accent,
  seed,
  detail,
}: {
  accent: string;
  seed: string;
  detail: RoomDetail;
}) {
  const width = 0.6;
  const depth = 0.58;
  const seatY = 0.4;
  const cloth = shade(PALETTE.wool, 0.06);

  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <TaperedLeg
            key={`leg-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.06), 0.11, sz * (depth / 2 - 0.07)]}
            height={0.22}
            top={0.032}
            bottom={0.02}
            color={shade(BED_TIMBER, -0.14)}
          />
        )),
      )}
      {/* Frame rail the upholstery sits on, so the legs meet something. */}
      <Box
        size={[width - 0.04, 0.07, depth - 0.08]}
        position={[0, 0.255, 0]}
        color={shade(BED_TIMBER, -0.06)}
        finish="timber"
      />
      <SoftBox
        size={[width, 0.14, depth - 0.04]}
        radius={0.03}
        smoothness={2}
        position={[0, seatY - 0.035, 0]}
        color={cloth}
        finish="fabric"
      />
      <SoftBox
        size={[width - 0.09, 0.09, depth - 0.15]}
        radius={0.036}
        smoothness={2}
        position={[0, seatY + 0.05, 0.02]}
        color={shade(cloth, 0.08)}
        finish="fabric"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[width - 0.086, 0.022, depth - 0.146]}
          radius={0.01}
          smoothness={2}
          position={[0, seatY + 0.05, 0.02]}
          color={shade(cloth, -0.2)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}

      {/* Back: two stiles and a buttoned panel raked between them. */}
      {[-1, 1].map((sx) => (
        <Box
          key={`stile-${sx}`}
          size={[0.055, 0.62, 0.06]}
          position={[sx * (width / 2 - 0.03), 0.63, -depth / 2 + 0.05]}
          rotation={[-0.08, 0, 0]}
          color={BED_TIMBER}
          finish="polishedTimber"
        />
      ))}
      <Box
        size={[width - 0.02, 0.06, 0.07]}
        position={[0, 0.94, -depth / 2 + 0.028]}
        color={shade(BED_TIMBER, 0.12)}
        finish="polishedTimber"
      />
      <SoftBox
        size={[width - 0.11, 0.5, 0.09]}
        radius={0.032}
        smoothness={2}
        position={[0, 0.68, -depth / 2 + 0.075]}
        rotation={[-0.09, 0, 0]}
        color={shade(cloth, 0.03)}
        finish="fabric"
      />
      {detail === 'high'
        ? [-0.13, 0.13].map((x) => (
            <Sphere
              key={`button-${x}`}
              position={[x, 0.7, -depth / 2 + 0.126]}
              radius={0.016}
              segments={8}
              color={shade(cloth, -0.26)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}

      {/* Roll arms, each carried on the seat rail rather than floating. */}
      {[-1, 1].map((sx) => (
        <group key={`arm-${sx}`}>
          <Cylinder
            position={[sx * (width / 2 - 0.03), 0.61, 0.02]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.048}
            height={depth - 0.16}
            segments={9}
            color={shade(cloth, -0.05)}
            finish="fabric"
          />
          <Box
            size={[0.06, 0.19, depth - 0.18]}
            position={[sx * (width / 2 - 0.03), 0.5, 0.02]}
            color={shade(cloth, -0.1)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ))}

      {/* Throw folded over the near arm — the cue that a chair is in use. */}
      <group
        position={[-(width / 2 - 0.03), 0.62, 0.06]}
        rotation={[0, 0, seededRange(seed, 3, -0.05, 0.05)]}
      >
        <SoftBox
          size={[0.14, 0.05, 0.36]}
          radius={0.02}
          smoothness={2}
          color={shade(accent, 0.12)}
          finish="fabric"
        />
        <Box
          size={[0.05, 0.3, 0.34]}
          position={[-0.05, -0.17, 0.01]}
          rotation={[0, 0, 0.12]}
          color={shade(accent, 0.02)}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.055, 0.04, 0.35]}
            position={[-0.068, -0.31, 0.012]}
            color={shade(accent, -0.18)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/** A slipper: sole, vamp arch and the dark opening between them. */
export function Slipper({ position, rotationY }: { position: Vec3; rotationY: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <SoftBox
        size={[0.105, 0.028, 0.26]}
        radius={0.012}
        smoothness={2}
        position={[0, 0.014, 0]}
        color={shade(PALETTE.leather, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.105, 0.06, 0.12]}
        radius={0.028}
        smoothness={3}
        position={[0, 0.048, -0.068]}
        color={shade(PALETTE.leather, 0.1)}
        finish="fabric"
      />
      <Box
        size={[0.075, 0.02, 0.055]}
        position={[0, 0.04, 0.028]}
        color={shade(PALETTE.leather, -0.36)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.1, 0.05, 0.03]}
        radius={0.014}
        smoothness={2}
        position={[0, 0.038, 0.116]}
        color={shade(PALETTE.leather, 0.02)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * The nightgown, left on the peg by the door.
 *
 * One turned peg and not a rail of them: the hall has the rail, a bedroom hangs
 * a single thing beside the door and that is what it hangs. The gown falls in
 * two planes — the body off the peg, a sleeve swung forward of it — because
 * nothing worn ever hangs flat again.
 *
 * Origin is the peg's fixing, on the wall face.
 */
export function NightgownPeg({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const linen = shade(PALETTE.linen, 0.02);

  return (
    <group>
      <Cylinder
        position={[0, 0, 0.05]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.015}
        radiusBottom={0.027}
        height={0.1}
        segments={8}
        color={shade(BED_TIMBER, 0.04)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, 0, 0.105]}
          radius={0.021}
          segments={8}
          color={shade(BED_TIMBER, 0.12)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      <group position={[0, 0, 0.062]} rotation={[0, 0, seededRange(seed, 4, -0.07, 0.07)]}>
        <SoftBox
          size={[0.28, 0.58, 0.075]}
          radius={0.036}
          smoothness={2}
          position={[0, -0.31, 0]}
          color={linen}
          finish="fabric"
        />
        {detail === 'high' ? (
          <>
            <SoftBox
              size={[0.22, 0.13, 0.07]}
              radius={0.032}
              smoothness={2}
              position={[0, -0.055, 0.004]}
              color={shade(linen, 0.06)}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.075, 0.29, 0.05]}
              position={[-0.115, -0.435, 0.026]}
              rotation={[0, 0, 0.14]}
              color={shade(linen, -0.08)}
              finish="fabric"
              castShadow={false}
            />
          </>
        ) : null}
        {immersive ? (
          <Box
            size={[0.13, 0.035, 0.062]}
            position={[0, -0.022, 0.012]}
            color={shade(linen, -0.16)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * The bedroom's ceiling light: a pleated cloth shade on a plain cord.
 *
 * The sleeping room was the lightest-furnished kit in the house — 172 meshes,
 * only 16 of them above 1.7 m — and the whole volume over the joinery was
 * empty. A shade is the cheapest thing that fills it honestly: it is what hangs
 * in a bedroom, it costs eight meshes, and it reads from the doorway, which is
 * where a learner meets the room.
 *
 * Cloth rather than glass, so it stays quiet against the bed hangings, and the
 * warm rim under it is emissive only. See `KitLight`.
 */
export function CeilingShade({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const cloth = shade(PALETTE.linen, 0.06);
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.014, 0]}
        radiusTop={0.056}
        radiusBottom={0.046}
        height={0.028}
        segments={10}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.006}
        height={mount.drop}
        segments={6}
        color={shade(PALETTE.linen, -0.28)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.09, 0]}
        radiusTop={0.086}
        radiusBottom={0.166}
        height={0.19}
        segments={14}
        color={cloth}
        finish="fabric"
      />
      {/* A band top and bottom: the two hoops a fabric shade is built on, and
          the only parts of it that catch a highlight. */}
      <Cylinder
        position={[0, head - 0.004, 0]}
        radiusTop={0.088}
        height={0.012}
        segments={14}
        color={shade(cloth, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.19, 0]}
        radiusTop={0.168}
        height={0.014}
        segments={14}
        color={shade(cloth, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.176, 0]}
        radiusTop={0.152}
        height={0.012}
        segments={14}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.5}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, head - 0.13, 0]}
          radius={0.042}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}
