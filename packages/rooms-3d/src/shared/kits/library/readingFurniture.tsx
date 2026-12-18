import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../primitives';

/* ------------------------------------------------------------------ *
 * The reading corner
 * ------------------------------------------------------------------ */

/** Turned cabriole-ish leg: a square block at the seat rail, a tapered shaft, a brass toe. */
function TurnedLeg({
  position,
  height,
  top = 0.042,
}: {
  position: Vec3;
  height: number;
  top?: number;
}) {
  const shaft = height - 0.062;
  return (
    <group position={position}>
      <Box
        size={[top * 1.7, 0.055, top * 1.7]}
        position={[0, height - 0.028, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, shaft / 2 + 0.028, 0]}
        radiusTop={top}
        radiusBottom={top * 0.6}
        height={shaft}
        segments={8}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.014, 0]}
        radiusTop={top * 0.72}
        radiusBottom={top * 0.66}
        height={0.028}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Wing chair: turned front legs, a rail'd frame, a welted seat cushion, a
 * buttoned back and scrolled arm fronts.
 */
export function WingChair({ accent, immersive }: { accent: string; immersive: boolean }) {
  const body = PALETTE.wool;
  /* Seat 0.45 off the floor, arms 0.24 above that, back top at 1.18. */
  const rail = 0.19;
  const seat = 0.45;
  return (
    <group>
      <TurnedLeg position={[-0.3, 0, 0.28]} height={rail} />
      <TurnedLeg position={[0.3, 0, 0.28]} height={rail} />
      {[-1, 1].map((side) => (
        <Cylinder
          key={`rear${side}`}
          position={[side * 0.3, rail / 2, -0.29]}
          rotation={[-0.09, 0, side * 0.05]}
          radiusTop={0.036}
          radiusBottom={0.026}
          height={rail + 0.02}
          segments={8}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Frame rail, showing as a band of timber beneath the upholstery. */}
      <Box
        size={[0.72, 0.06, 0.66]}
        position={[0, rail + 0.02, 0]}
        color={shade(PALETTE.walnut, -0.1)}
        finish="timber"
        castShadow={false}
      />
      <SoftBox
        size={[0.78, 0.12, 0.74]}
        radius={0.04}
        position={[0, 0.29, 0]}
        color={shade(body, -0.08)}
        finish="fabric"
      />
      {/* Loose seat cushion, and the welt piped round its edge. */}
      <SoftBox
        size={[0.62, 0.13, 0.62]}
        radius={0.05}
        position={[0, seat - 0.065, 0.03]}
        color={accent}
        finish="fabric"
      />
      <SoftBox
        size={[0.64, 0.026, 0.64]}
        radius={0.013}
        position={[0, seat - 0.065, 0.03]}
        color={shade(accent, -0.28)}
        finish="fabric"
        castShadow={false}
      />
      {/* Back: the upholstered panel, then a buttoned squab in front of it. */}
      <SoftBox
        size={[0.78, 0.84, 0.18]}
        radius={0.09}
        position={[0, 0.76, -0.29]}
        rotation={[-0.11, 0, 0]}
        color={body}
        finish="fabric"
      />
      <group position={[0, 0.72, -0.21]} rotation={[-0.13, 0, 0]}>
        <SoftBox size={[0.6, 0.62, 0.13]} radius={0.06} color={shade(body, 0.07)} finish="fabric" />
        {immersive
          ? Array.from({ length: 6 }, (_, index) => (
              <Sphere
                key={index}
                position={[-0.15 + (index % 3) * 0.15, -0.13 + Math.floor(index / 3) * 0.2, 0.063]}
                radius={0.019}
                segments={8}
                scale={[1, 1, 0.55]}
                color={shade(body, -0.32)}
                finish="fabric"
                castShadow={false}
              />
            ))
          : null}
      </group>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Arm, and the scroll rolled over its front. */}
          <SoftBox
            size={[0.18, 0.32, 0.64]}
            radius={0.07}
            position={[side * 0.31, 0.5, -0.01]}
            color={shade(body, 0.05)}
            finish="fabric"
          />
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[side * 0.31, 0.6, 0.3]}
            radiusTop={0.085}
            height={0.18}
            segments={12}
            color={shade(body, 0.11)}
            finish="fabric"
          />
          {/* Wing, canted in toward the sitter's head. */}
          <SoftBox
            size={[0.15, 0.48, 0.2]}
            radius={0.07}
            position={[side * 0.32, 0.95, -0.2]}
            rotation={[-0.13, 0, side * 0.17]}
            color={body}
            finish="fabric"
          />
        </group>
      ))}
    </group>
  );
}

export function Footstool({ accent }: { accent: string }) {
  return (
    <group>
      {(
        [
          [-0.16, -0.12],
          [0.16, -0.12],
          [-0.16, 0.12],
          [0.16, 0.12],
        ] as [number, number][]
      ).map(([x, z]) => (
        <TurnedLeg key={`${x}:${z}`} position={[x, 0, z]} height={0.19} top={0.03} />
      ))}
      <Box
        size={[0.44, 0.05, 0.34]}
        position={[0, 0.215, 0]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />
      <SoftBox
        size={[0.42, 0.13, 0.32]}
        radius={0.05}
        position={[0, 0.295, 0]}
        color={accent}
        finish="fabric"
      />
      <SoftBox
        size={[0.44, 0.024, 0.34]}
        radius={0.012}
        position={[0, 0.295, 0]}
        color={shade(accent, -0.3)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Terrestrial globe: a tilted sphere turning on its axis inside a brass
 * meridian arc, cradled by a timber horizon ring on a splayed tripod.
 */
export function Globe({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const radius = 0.19;
  const centre = 0.78;
  const meridian = radius + 0.028;
  const horizon = radius + 0.05;
  const arcCount = detail === 'high' ? (immersive ? 9 : 6) : 0;
  const hoopCount = detail === 'high' ? (immersive ? 14 : 10) : 6;
  const legMid = horizon + 0.03;
  const legLean = 0.1;
  const legTop = centre - 0.02;
  const legHalf = (legTop - 0.03) / 2;
  const splay = legHalf * Math.sin(legLean);
  return (
    <group>
      {/* Three splayed uprights carrying the horizon ring, brass-shod. */}
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.5;
        return (
          <group key={index}>
            <Cylinder
              position={[Math.sin(angle) * legMid, (legTop + 0.03) / 2, Math.cos(angle) * legMid]}
              rotation={[-Math.cos(angle) * legLean, 0, Math.sin(angle) * legLean]}
              radiusTop={0.019}
              radiusBottom={0.028}
              height={legTop - 0.03}
              segments={8}
              color={PALETTE.walnut}
              finish="polishedTimber"
            />
            <Cylinder
              position={[
                Math.sin(angle) * (legMid + splay),
                0.019,
                Math.cos(angle) * (legMid + splay),
              ]}
              radiusTop={0.034}
              radiusBottom={0.028}
              height={0.038}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Stretchers tying the legs together, and the turned centre finial. */}
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.5 + Math.PI / 3;
        const reach = legMid + splay * 0.45;
        return (
          <group key={`tie${index}`} rotation={[0, angle, 0]}>
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              position={[0, 0.2, reach * 0.5]}
              radiusTop={0.014}
              height={reach * 1.72}
              segments={6}
              color={shade(PALETTE.walnut, -0.08)}
              finish="polishedTimber"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Horizon ring — a real annulus of short segments, not a solid disc. */}
      {Array.from({ length: hoopCount }, (_, index) => {
        const angle = (index / hoopCount) * Math.PI * 2;
        const chord = (2 * Math.PI * horizon) / hoopCount + 0.008;
        return (
          <group
            key={`hoop${index}`}
            position={[Math.sin(angle) * horizon, centre, Math.cos(angle) * horizon]}
            rotation={[0, angle, 0]}
          >
            <Box
              size={[chord, 0.02, 0.052]}
              color={PALETTE.oakPale}
              finish="polishedTimber"
              castShadow={false}
            />
            {detail === 'high' ? (
              <Box
                size={[chord, 0.008, 0.06]}
                position={[0, -0.013, 0]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {/* Everything below turns about the globe's own centre, tilted 23.5°. */}
      <group position={[0, centre, 0]} rotation={[0, 0, 0.41]}>
        <Sphere radius={radius} segments={18} color={PALETTE.glassCool} finish="ceramic" />
        {detail === 'high'
          ? Array.from({ length: immersive ? 5 : 3 }, (_, index) => {
              const lon = seededRange(seed, index * 3, 0, Math.PI * 2);
              const lat = seededRange(seed, index * 3 + 1, -0.9, 0.9);
              const ring = Math.cos(lat) * radius;
              return (
                <Sphere
                  key={index}
                  position={[Math.sin(lon) * ring, Math.sin(lat) * radius, Math.cos(lon) * ring]}
                  radius={seededRange(seed, index * 3 + 2, 0.05, 0.082)}
                  segments={8}
                  scale={[1, 0.62, 1]}
                  color={index % 2 === 0 ? PALETTE.foliage : PALETTE.foliageDeep}
                  finish="ceramic"
                  castShadow={false}
                />
              );
            })
          : null}
        {/* Meridian: a brass half-ring, each segment laid tangent to the arc. */}
        {Array.from({ length: arcCount }, (_, index) => {
          const angle = -Math.PI / 2 + (Math.PI * (index + 0.5)) / arcCount;
          return (
            <Box
              key={`mer${index}`}
              size={[0.012, (Math.PI * meridian) / arcCount + 0.006, 0.018]}
              position={[Math.cos(angle) * meridian, Math.sin(angle) * meridian, 0]}
              rotation={[0, 0, angle]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          );
        })}
        {/* Axis pins through the poles, into the meridian. */}
        {[-1, 1].map((pole) => (
          <Cylinder
            key={pole}
            position={[0, pole * (radius + 0.016), 0]}
            radiusTop={0.009}
            height={0.034}
            segments={6}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        ))}
      </group>
    </group>
  );
}

/**
 * Tripod table carrying the room's single practical light. The book left on it
 * is the same object the shelves are full of, boards, page block and all.
 */
export function SideTable({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 0.62;
  return (
    <group>
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.4;
        return (
          <group key={index}>
            <Box
              size={[0.055, 0.09, 0.32]}
              position={[Math.sin(angle) * 0.16, 0.045, Math.cos(angle) * 0.16]}
              rotation={[0, -angle, 0]}
              color={PALETTE.walnut}
              finish="polishedTimber"
            />
            <Cylinder
              position={[Math.sin(angle) * 0.305, 0.045, Math.cos(angle) * 0.305]}
              radiusTop={0.034}
              radiusBottom={0.029}
              height={0.09}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Turned column: foot, shaft, knop, cap. */}
      <Cylinder
        position={[0, 0.12, 0]}
        radiusTop={0.055}
        radiusBottom={0.075}
        height={0.14}
        segments={12}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.38, 0]}
        radiusTop={0.04}
        radiusBottom={0.052}
        height={0.42}
        segments={12}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.28, 0]}
        radiusTop={0.075}
        radiusBottom={0.07}
        height={0.06}
        segments={12}
        color={shade(PALETTE.walnut, 0.1)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, top - 0.047, 0]}
        radiusTop={0.1}
        radiusBottom={0.055}
        height={0.07}
        segments={12}
        color={shade(PALETTE.walnut, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Top with a moulded, slightly dished edge. */}
      <Cylinder
        position={[0, top - 0.012, 0]}
        radiusTop={0.285}
        radiusBottom={0.27}
        height={0.02}
        segments={22}
        color={shade(PALETTE.oak, -0.22)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, top + 0.008, 0]}
        radiusTop={0.29}
        radiusBottom={0.29}
        height={0.022}
        segments={22}
        color={PALETTE.oakLight}
        finish="polishedTimber"
      />
      {/* Lamp — the room's single practical light. */}
      <group position={[0.05, top + 0.019, -0.02]}>
        <Cylinder
          radiusTop={0.085}
          radiusBottom={0.1}
          height={0.028}
          segments={14}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.035, 0]}
          radiusTop={0.045}
          radiusBottom={0.055}
          height={0.04}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.16, 0]}
          radiusTop={0.022}
          radiusBottom={0.03}
          height={0.21}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
        />
        <Cylinder
          position={[0, 0.35, 0]}
          radiusTop={0.11}
          radiusBottom={0.16}
          height={0.2}
          segments={16}
          color={PALETTE.linen}
          finish="fabric"
          emissive={PALETTE.lampWarm}
          emissiveIntensity={0.8}
        />
        <Cylinder
          position={[0, 0.451, 0]}
          radiusTop={0.112}
          radiusBottom={0.112}
          height={0.008}
          segments={16}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.475, 0]}
          radius={0.018}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.33, 0]}
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2.2}
          finish="ceramic"
          castShadow={false}
        />
        <pointLight
          position={[0, 0.32, 0]}
          color={PALETTE.lampWarm}
          intensity={1.05}
          distance={3}
          decay={2}
        />
      </group>
      {detail === 'high' ? (
        <group
          position={[-0.13, top + 0.019, 0.1]}
          rotation={[0, seededRange(seed, 9, -0.5, 0.5), 0]}
        >
          {/* Boards, page block, spine — the shelf book, off duty. */}
          <Box
            size={[0.15, 0.026, 0.21]}
            position={[0, 0.017, 0]}
            color={shade(PALETTE.linen, -0.05)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.163, 0.007, 0.222]}
            position={[0, 0.0335, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.163, 0.007, 0.222]}
            position={[0, 0.0035, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.014, 0.04, 0.222]}
            position={[-0.082, 0.019, 0]}
            color={shade(PALETTE.leather, 0.1)}
            finish="fabric"
            castShadow={false}
          />
          {immersive ? (
            <Box
              size={[0.05, 0.004, 0.012]}
              position={[0.02, 0.038, 0.02]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ) : null}
    </group>
  );
}
