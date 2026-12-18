import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';

export function Pendant({
  ceiling,
  drop,
  immersive,
}: {
  ceiling: number;
  drop: number;
  immersive: boolean;
}) {
  const shadeY = ceiling - drop;
  return (
    <group>
      <Cylinder
        position={[0, ceiling - 0.03, 0]}
        radiusTop={0.07}
        radiusBottom={0.05}
        height={0.06}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, (ceiling + shadeY) / 2, 0]}
        radiusTop={0.008}
        height={ceiling - shadeY}
        segments={6}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY + 0.02, 0]}
        radiusTop={0.05}
        radiusBottom={0.045}
        height={0.05}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY - 0.12, 0]}
        radiusTop={0.07}
        radiusBottom={0.27}
        height={0.24}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Rolled edge on the shade, so the rim has thickness. */}
      <Cylinder
        position={[0, shadeY - 0.246, 0]}
        radiusTop={0.278}
        radiusBottom={0.272}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY - 0.235, 0]}
        radiusTop={0.262}
        height={0.02}
        segments={16}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.8}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Sphere
          position={[0, shadeY - 0.17, 0]}
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={1.8}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Overmantel mirror, for the metre of bare plaster every sideboard leaves
 * between its top and the cornice.
 *
 * A mirror seen from half a metre away is four planes, not one bright
 * rectangle: the moulded frame, a gilt slip round the opening, the chamfered
 * bevel of the plate, and the silvered field standing proud inside it. The
 * frame is oak to match the sideboard's top rather than its walnut carcass —
 * the same hand made both.
 */
export function Overmantel({
  width,
  height,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const silver = PALETTE.plasterCool;
  return (
    <group>
      <SoftBox
        size={[width, height, 0.055]}
        radius={0.02}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[width - 0.05, height - 0.05, 0.068]}
          radius={0.014}
          position={[0, 0, 0.007]}
          color={shade(PALETTE.oak, 0.14)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      {/* Gilt slip, the thin bright line that separates frame from glass. */}
      <Box
        size={[width - 0.09, height - 0.09, 0.014]}
        position={[0, 0, 0.032]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.115, height - 0.115, 0.01]}
          position={[0, 0, 0.036]}
          color={shade(silver, 0.14)}
          roughness={0.04}
          metalness={0.94}
          castShadow={false}
        />
      ) : null}
      <Box
        size={[width - 0.155, height - 0.155, 0.008]}
        position={[0, 0, 0.041]}
        color={silver}
        roughness={0.03}
        metalness={0.98}
        castShadow={false}
      />
      {/* Cornice board across the top: what makes it an overmantel and not a
          picture frame with glass in it. */}
      {detail === 'high' ? (
        <Box
          size={[width + 0.08, 0.036, 0.12]}
          position={[0, height / 2 + 0.018, 0.032]}
          color={shade(PALETTE.oak, -0.2)}
          finish="polishedTimber"
        />
      ) : null}
      {/* The silvering has gone in one corner, the way old plates always go. */}
      {immersive ? (
        <Box
          size={[width * 0.16, height * 0.13, 0.004]}
          position={[-(width / 2 - width * 0.15), -(height / 2 - height * 0.12), 0.046]}
          color={shade(silver, -0.18)}
          roughness={0.34}
          metalness={0.62}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Longcase clock, drawn about its own back so it sits flat on any wall.
 *
 * The proportions are what read from across the room: a wide hood, a narrow
 * waisted trunk and a plinth broader than the trunk — anything else is a
 * cupboard. The dial lands above eye height, so what rewards standing under it
 * is the silvered chapter ring, the hands and the bob behind the bullseye.
 */
export function LongcaseClock({
  width,
  height,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const baseH = height * 0.2;
  const hoodH = height * 0.25;
  const trunkH = height - baseH - hoodH;
  const trunkW = width * 0.7;
  /* The hood is the deepest part, the trunk the shallowest; all three are flush
     at the back so the whole case stands against the plaster. */
  const hoodFace = 0.225;
  const trunkFace = 0.175;
  const doorFace = trunkFace + 0.022;
  const hoodBase = baseH + trunkH;
  const dialY = hoodBase + hoodH * 0.55;
  const dialFace = hoodFace + 0.018;
  const timber = PALETTE.walnut;
  const hourLen = width * 0.2;
  const minuteLen = width * 0.3;
  // Ten past ten: the two hands make a V instead of hiding one behind the other.
  const hourYaw = 0.96;
  const minuteYaw = -1.047;
  const bullseyeY = baseH + trunkH * 0.3;

  return (
    <group>
      {/* Plinth, broader than the trunk it carries. */}
      <Box
        size={[width * 0.94, baseH, 0.215]}
        position={[0, baseH / 2, 0.1075]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {detail === 'high' ? (
        <Box
          size={[width * 0.99, 0.032, 0.238]}
          position={[0, baseH + 0.016, 0.119]}
          color={shade(timber, -0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[trunkW, trunkH, trunkFace]}
        position={[0, baseH + trunkH / 2, trunkFace / 2]}
        color={timber}
        finish="timber"
      />
      {/* Trunk door, proud of the carcass and a shade lighter, as veneer is. */}
      <SoftBox
        size={[trunkW - 0.06, trunkH - 0.1, 0.028]}
        radius={0.008}
        position={[0, baseH + trunkH / 2 - 0.01, trunkFace + 0.008]}
        color={shade(timber, 0.1)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Box
          size={[trunkW + 0.05, 0.03, trunkFace + 0.05]}
          position={[0, hoodBase - 0.015, (trunkFace + 0.05) / 2]}
          color={shade(timber, -0.16)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[width, hoodH, hoodFace]}
        position={[0, hoodBase + hoodH / 2, hoodFace / 2]}
        color={timber}
        finish="timber"
      />
      <Box
        size={[width + 0.04, 0.045, hoodFace + 0.04]}
        position={[0, hoodBase + hoodH - 0.022, (hoodFace + 0.04) / 2]}
        color={shade(timber, -0.2)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          {/* Gilt columns flanking the dial, standing proud of the hood face. */}
          {[-1, 1].map((side) => (
            <Cylinder
              key={side}
              position={[side * (width / 2 - 0.026), hoodBase + hoodH * 0.45, hoodFace + 0.012]}
              radiusTop={0.017}
              height={hoodH * 0.84}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))}
          <Box
            size={[width * 0.3, 0.055, hoodFace * 0.8]}
            position={[0, hoodBase + hoodH + 0.027, hoodFace * 0.4]}
            color={timber}
            finish="polishedTimber"
          />
          <Sphere
            position={[0, hoodBase + hoodH + 0.094, hoodFace * 0.4]}
            radius={0.038}
            segments={10}
            scale={[1, 1.25, 1]}
            color={PALETTE.brass}
            finish="brass"
          />
        </>
      ) : null}

      {/* Brass dial plate, silvered chapter ring, matted centre. */}
      <Box
        size={[width * 0.66, width * 0.66, 0.018]}
        position={[0, dialY, hoodFace + 0.009]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, dialY, dialFace + 0.004]}
        radiusTop={width * 0.29}
        height={0.01}
        segments={16}
        color={shade(PALETTE.linen, -0.02)}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, dialY, dialFace + 0.011]}
          radiusTop={width * 0.21}
          height={0.008}
          segments={14}
          color={shade(PALETTE.linen, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      {/* Hands are offset half their own length, so they run from the arbor. */}
      <Box
        size={[0.013, hourLen, 0.006]}
        position={[
          -Math.sin(hourYaw) * (hourLen / 2),
          dialY + Math.cos(hourYaw) * (hourLen / 2),
          dialFace + 0.019,
        ]}
        rotation={[0, 0, hourYaw]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.01, minuteLen, 0.005]}
        position={[
          -Math.sin(minuteYaw) * (minuteLen / 2),
          dialY + Math.cos(minuteYaw) * (minuteLen / 2),
          dialFace + 0.024,
        ]}
        rotation={[0, 0, minuteYaw]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />

      {immersive ? (
        <>
          {/* Bob and rod behind the bullseye — the reason the door is glazed. */}
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, bullseyeY - 0.03, doorFace + 0.005]}
            radiusTop={0.055}
            height={0.008}
            segments={14}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.008, 0.09, 0.005]}
            position={[0, bullseyeY + 0.05, doorFace + 0.005]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, bullseyeY, doorFace + 0.013]}
            radiusTop={Math.min(0.1, trunkW * 0.34)}
            height={0.008}
            segments={14}
            color={PALETTE.glassCool}
            finish="glass"
            opacity={0.38}
            depthWrite={false}
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Bell pull: the woven tape you tug for the next course, hung within reach of
 * the head of the table and finishing just above the dado rail.
 *
 * The brass acorn is the whole tell — a strip of cloth on a wall reads as
 * nothing without the weight on the end of it.
 */
export function BellPull({
  tape,
  seed,
  detail,
  immersive,
}: {
  tape: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 2.02;
  const handle = 1.36;
  const length = top - handle;
  return (
    <group>
      {detail === 'high' ? (
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, top, 0.008]}
          radiusTop={0.05}
          height={0.014}
          segments={12}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      {/* The tape swings from the rosette, not from the floor, so the tilt is
          taken at the top of it and the rosette stays flat on the plaster. */}
      <group position={[0, top, 0]} rotation={[0, 0, seededRange(seed, 150, -0.045, 0.045)]}>
        <Box
          size={[0.075, length, 0.012]}
          position={[0, -length / 2, 0.006]}
          color={tape}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          /* The tape doubles back over the rosette bar and is stitched down. */
          <Box
            size={[0.086, 0.09, 0.014]}
            position={[0, -0.03, 0.016]}
            color={shade(tape, -0.14)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        {immersive ? (
          <Box
            size={[0.022, length - 0.06, 0.004]}
            position={[0, -length / 2, 0.014]}
            color={shade(tape, 0.22)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        {detail === 'high' ? (
          <Cylinder
            position={[0, -length - 0.014, 0.008]}
            radiusTop={0.02}
            radiusBottom={0.026}
            height={0.05}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        <Sphere
          position={[0, -length - 0.07, 0.008]}
          radius={0.036}
          segments={10}
          scale={[1, 1.35, 1]}
          color={PALETTE.brass}
          finish="brass"
        />
      </group>
    </group>
  );
}
