import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';

export const RAIL_Y = 2.06;

/** Museum hang: every work is centred on this line, whatever its size. */
export const CENTRE_LINE = 1.5;

/**
 * How far a case stands out from the wall. Shallow enough that someone walking
 * the wall at arm's length does not catch a shoulder on it.
 */
const CASE_DEPTH = 0.24;

/** Distance from the room centre to the wall plane a kit group is placed on. */

/** Abstract work on the canvas — flat colour fields composed, never a texture. */
function Artwork({
  width,
  height,
  seed,
  accent,
  feature,
  detail,
}: {
  width: number;
  height: number;
  seed: string;
  accent: string;
  feature: boolean;
  detail: RoomDetail;
}) {
  const kind = seededPick(seed, 3, ['bands', 'block', 'stripes'] as const);
  const ground = feature
    ? shade(accent, 0.36)
    : seededPick(seed, 1, [
        PALETTE.linen,
        PALETTE.plasterCool,
        shade(PALETTE.wool, 0.36),
        shade(PALETTE.render, 0.14),
      ] as const);
  const mark = feature
    ? shade(accent, -0.34)
    : seededPick(seed, 2, [PALETTE.walnut, PALETTE.wool, PALETTE.leather, PALETTE.stone] as const);
  const marks = detail === 'low' ? 1 : kind === 'stripes' ? 3 : 2;

  return (
    <group>
      <Box size={[width, height, 0.01]} color={ground} finish="paintedTrim" castShadow={false} />
      {Array.from({ length: marks }, (_, index) => {
        // Three stripes on salts `index + 5/7/9` collided — stripe 2's width
        // and stripe 0's x were both salt 7 — so the widest bar always sat at
        // the same place. A block per mark keeps the three independent.
        const salt = index * 16;
        const z = 0.006 + index * 0.002;
        const tone = shade(mark, index * 0.17 - 0.12);
        if (kind === 'bands') {
          const thickness = height * seededRange(seed, salt + 1, 0.08, 0.2);
          return (
            <Box
              key={index}
              size={[width * 0.98, thickness, 0.004]}
              position={[0, seededRange(seed, salt + 2, -height * 0.3, height * 0.26), z]}
              color={tone}
              finish="paintedTrim"
              castShadow={false}
            />
          );
        }
        if (kind === 'stripes') {
          const barWidth = width * seededRange(seed, salt + 1, 0.07, 0.18);
          return (
            <Box
              key={index}
              size={[barWidth, height * seededRange(seed, salt + 3, 0.6, 0.94), 0.004]}
              position={[seededRange(seed, salt + 2, -width * 0.34, width * 0.34), 0, z]}
              color={tone}
              finish="paintedTrim"
              castShadow={false}
            />
          );
        }
        const blockWidth = width * (index === 0 ? seededRange(seed, 11, 0.4, 0.62) : 0.2);
        const blockHeight = height * (index === 0 ? seededRange(seed, 13, 0.36, 0.58) : 0.16);
        return (
          <Box
            key={index}
            size={[blockWidth, blockHeight, 0.004]}
            position={[
              seededRange(seed, salt + 5, -width * 0.2, width * 0.22),
              seededRange(seed, salt + 6, -height * 0.2, height * 0.22),
              z,
            ]}
            color={tone}
            finish="paintedTrim"
            castShadow={false}
          />
        );
      })}
    </group>
  );
}

/** Four rails making one rectangular section of a frame moulding. */
function Moulding({
  width,
  height,
  face,
  depth,
  z,
  radius,
  tone,
  finish,
}: {
  width: number;
  height: number;
  face: number;
  depth: number;
  z: number;
  radius: number;
  tone: string;
  finish: 'polishedTimber' | 'brass' | 'paintedTrim';
}) {
  const stile = Math.max(0.02, height - face * 2);
  return (
    <>
      <SoftBox
        size={[width, face, depth]}
        position={[0, height / 2 - face / 2, z]}
        radius={radius}
        smoothness={1}
        color={tone}
        finish={finish}
      />
      <SoftBox
        size={[width, face, depth]}
        position={[0, -height / 2 + face / 2, z]}
        radius={radius}
        smoothness={1}
        color={tone}
        finish={finish}
      />
      <SoftBox
        size={[face, stile, depth]}
        position={[-width / 2 + face / 2, 0, z]}
        radius={radius}
        smoothness={1}
        color={tone}
        finish={finish}
      />
      <SoftBox
        size={[face, stile, depth]}
        position={[width / 2 - face / 2, 0, z]}
        radius={radius}
        smoothness={1}
        color={tone}
        finish={finish}
      />
    </>
  );
}

/** Printed wall label on a standoff pin, tipped a couple of degrees off the wall. */
function WallLabel({ accent, immersive }: { accent: string; immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0, 0.008]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.005}
        height={0.016}
        segments={6}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <group position={[0, 0, 0.018]} rotation={[-0.09, 0, 0]}>
        <SoftBox
          size={[0.118, 0.066, 0.004]}
          radius={0.002}
          smoothness={1}
          color={shade(PALETTE.linen, 0.1)}
          finish="paintedTrim"
        />
        <Box
          size={[0.078, 0.007, 0.003]}
          position={[-0.014, 0.016, 0.004]}
          color={PALETTE.ebony}
          finish="paintedTrim"
          castShadow={false}
        />
        <Box
          size={[0.056, 0.005, 0.003]}
          position={[-0.025, 0.003, 0.004]}
          color={shade(accent, -0.24)}
          finish="paintedTrim"
          castShadow={false}
        />
        {immersive ? (
          <Box
            size={[0.09, 0.003, 0.003]}
            position={[-0.008, -0.012, 0.004]}
            color={shade(PALETTE.stone, 0.1)}
            finish="paintedTrim"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/** A hung work: moulded frame, mount, recessed canvas, wires to a rail hook, label beside. */
export function HungWork({
  x,
  width,
  height,
  seed,
  accent,
  feature,
  detail,
  immersive,
}: {
  x: number;
  width: number;
  height: number;
  seed: string;
  accent: string;
  feature: boolean;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const y = CENTRE_LINE + seededRange(seed, 29, -0.02, 0.02);
  const frameTone = seededPick(seed, 17, [
    PALETTE.walnut,
    PALETTE.walnutDark,
    PALETTE.ebony,
    PALETTE.oak,
  ] as const);
  const gilded = feature || seededUnit(seed, 19) > 0.62;
  const lipTone = gilded ? PALETTE.brass : shade(frameTone, 0.22);
  const tilt = seededUnit(seed, 31) > 0.78 ? seededRange(seed, 33, -0.014, 0.014) : 0;

  const face = Math.min(width * 0.16, feature ? 0.062 : seededRange(seed, 21, 0.036, 0.054));
  const lip = face * 0.42;
  const sightWidth = width - face * 2;
  const sightHeight = height - face * 2;
  const mounted = !feature && detail === 'high' && sightWidth > 0.2;
  const border = mounted ? Math.min(0.05, sightWidth * 0.15) : 0;
  const canvasWidth = mounted ? sightWidth - border * 2 + 0.02 : sightWidth - 0.008;
  const canvasHeight = mounted ? sightHeight - border * 2 + 0.02 : sightHeight - 0.008;

  const wireDrop = RAIL_Y - (y + height / 2);
  const wireSpread = width * 0.3;
  const wireLength = Math.hypot(wireDrop, wireSpread);

  if (detail === 'low') {
    return (
      <group position={[x, 0, 0]}>
        <SoftBox
          size={[width, height, 0.05]}
          radius={0.01}
          smoothness={1}
          position={[0, y, 0.03]}
          color={frameTone}
          finish="polishedTimber"
        />
        <Box
          size={[sightWidth, sightHeight, 0.012]}
          position={[0, y, 0.056]}
          color={shade(PALETTE.linen, 0.06)}
          finish="paintedTrim"
          castShadow={false}
        />
        <group position={[0, y, 0.062]}>
          <Artwork
            width={sightWidth * 0.74}
            height={sightHeight * 0.74}
            seed={`${seed}-art`}
            accent={accent}
            feature={feature}
            detail={detail}
          />
        </group>
      </group>
    );
  }

  return (
    <group position={[x, 0, 0]}>
      {wireDrop > 0.05 ? (
        <>
          {[-1, 1].map((sx) => (
            <Cylinder
              key={sx}
              position={[sx * wireSpread * 0.5, y + height / 2 + wireDrop / 2, 0.014]}
              rotation={[0, 0, sx * Math.atan2(wireSpread, wireDrop)]}
              radiusTop={0.005}
              height={wireLength}
              segments={5}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))}
          {immersive ? (
            <Box
              size={[0.026, 0.05, 0.03]}
              position={[0, RAIL_Y - 0.015, 0.024]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </>
      ) : null}

      <group position={[0, y, 0]} rotation={[0, 0, tilt]}>
        {/* Backboard, then canvas, then mount, then the two frame sections. */}
        <Box
          size={[width - 0.018, height - 0.018, 0.016]}
          position={[0, 0, 0.016]}
          color={PALETTE.walnutDark}
          finish="timber"
          castShadow={false}
        />
        {feature ? (
          <Box
            size={[canvasWidth + 0.012, canvasHeight + 0.012, 0.022]}
            position={[0, 0, 0.03]}
            color={shade(PALETTE.linen, -0.16)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        <group position={[0, 0, 0.031]}>
          <Artwork
            width={canvasWidth}
            height={canvasHeight}
            seed={`${seed}-art`}
            accent={accent}
            feature={feature}
            detail={detail}
          />
        </group>
        {mounted ? (
          <Moulding
            width={sightWidth}
            height={sightHeight}
            face={border}
            depth={0.008}
            z={0.05}
            radius={0.002}
            tone={shade(PALETTE.linen, 0.1)}
            finish="paintedTrim"
          />
        ) : null}
        <Moulding
          width={width}
          height={height}
          face={face}
          depth={0.055}
          z={0.036}
          radius={0.006}
          tone={frameTone}
          finish="polishedTimber"
        />
        <Moulding
          width={width - face * 1.05}
          height={height - face * 1.05}
          face={lip}
          depth={0.018}
          z={0.072}
          radius={0.004}
          tone={lipTone}
          finish={gilded ? 'brass' : 'polishedTimber'}
        />
      </group>

      <group position={[-width / 2 + 0.07, Math.max(1.05, y - height / 2 - 0.115), 0.006]}>
        <WallLabel accent={accent} immersive={immersive} />
      </group>
    </group>
  );
}

/** Brass picture light on a swan neck. */
export function PictureLight({
  position,
  width,
  cast,
  detail,
}: {
  position: Vec3;
  width: number;
  cast: boolean;
  detail: RoomDetail;
}) {
  const shadeLength = Math.min(width * 0.7, 0.42);
  return (
    <group position={position}>
      <SoftBox
        size={[0.09, 0.06, 0.03]}
        radius={0.008}
        smoothness={1}
        position={[0, 0, 0.014]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.055, 0.055]}
        rotation={[0.72, 0, 0]}
        radiusTop={0.011}
        radiusBottom={0.014}
        height={0.17}
        segments={6}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.1, 0.16]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.045}
        height={shadeLength}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.4}
      />
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Cylinder
              key={sx}
              position={[sx * (shadeLength / 2 + 0.006), 0.1, 0.16]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.046}
              height={0.012}
              segments={10}
              color={shade(PALETTE.brass, -0.18)}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
      <Box
        size={[shadeLength, 0.01, 0.06]}
        position={[0, 0.07, 0.16]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.9}
        finish="ceramic"
        castShadow={false}
      />
      {cast ? (
        <pointLight
          position={[0, 0.02, 0.24]}
          color={PALETTE.lampWarm}
          intensity={1.1}
          distance={3}
          decay={2}
        />
      ) : null}
    </group>
  );
}

/**
 * Wall case — what a gallery puts on the wall it cannot hang.
 *
 * A painted carcass let into the plaster on a moulded base, lined with felt and
 * a linen deck, three small finds each on the mount that holds it up, and a
 * brass-framed pane rebated over them. It sits on the pier beside a window,
 * which is the one stretch of a glazed wall that a case can have.
 */
export function WallCase({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const height = 0.54;
  const deckY = -height / 2 + 0.055;
  const carcass = shade(PALETTE.plaster, 0.03);
  const glassZ = CASE_DEPTH - 0.018;
  /** Finds sit off centre so the case reads as filled rather than laid out. */
  const spread = width * 0.29;

  if (detail === 'low') {
    return (
      <group>
        <SoftBox
          size={[width, height, CASE_DEPTH]}
          radius={0.008}
          smoothness={1}
          position={[0, 0, CASE_DEPTH / 2]}
          color={carcass}
          finish="paintedTrim"
        />
        <Box
          size={[width - 0.05, 0.016, CASE_DEPTH - 0.07]}
          position={[0, deckY, CASE_DEPTH / 2]}
          color={shade(PALETTE.linen, -0.06)}
          finish="fabric"
          castShadow={false}
        />
        <Sphere
          position={[0, deckY + 0.07, CASE_DEPTH / 2]}
          radius={0.048}
          segments={8}
          scale={[1, 1.12, 1]}
          color={shade(accent, -0.16)}
          finish="ceramic"
          castShadow={false}
        />
        <Box
          size={[width - 0.07, height - 0.07, 0.008]}
          position={[0, 0, glassZ]}
          color={PALETTE.glass}
          finish="glass"
          opacity={0.2}
          depthWrite={false}
          castShadow={false}
        />
      </group>
    );
  }

  return (
    <group>
      <SoftBox
        size={[width, height, CASE_DEPTH]}
        radius={0.008}
        smoothness={1}
        position={[0, 0, CASE_DEPTH / 2]}
        color={carcass}
        finish="paintedTrim"
      />
      {/* Moulded base: joinery screwed to a wall, not a box resting on nothing. */}
      <Box
        size={[width + 0.045, 0.03, CASE_DEPTH + 0.035]}
        position={[0, -height / 2 - 0.013, CASE_DEPTH / 2 + 0.016]}
        color={PALETTE.trim}
        finish="paintedTrim"
      />
      {/* Lined: felt up the back, linen over the deck. */}
      <Box
        size={[width - 0.05, height - 0.06, 0.01]}
        position={[0, 0, 0.032]}
        color={shade(accent, -0.42)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[width - 0.05, 0.016, CASE_DEPTH - 0.07]}
        position={[0, deckY, CASE_DEPTH / 2]}
        color={shade(PALETTE.linen, -0.06)}
        finish="fabric"
        castShadow={false}
      />

      {/* A tablet, leaning back on the brass cradle it rests in. */}
      <Cylinder
        position={[-spread, deckY + 0.02, CASE_DEPTH / 2 + 0.012]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.015}
        height={0.096}
        segments={6}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[0.108, 0.142, 0.016]}
        position={[-spread, deckY + 0.088, CASE_DEPTH / 2 - 0.004]}
        rotation={[-0.24, seededRange(seed, 5, -0.12, 0.12), 0]}
        color={shade(PALETTE.stoneLight, -0.06)}
        finish="stone"
        castShadow={false}
      />
      {/* A footed vessel, the tallest thing in the case and therefore central. */}
      <Cylinder
        position={[0, deckY + 0.022, CASE_DEPTH / 2]}
        radiusTop={0.03}
        radiusBottom={0.038}
        height={0.028}
        segments={10}
        color={shade(accent, -0.34)}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, deckY + 0.082, CASE_DEPTH / 2]}
        radius={0.048}
        segments={10}
        scale={[1, 1.12, 1]}
        color={shade(accent, -0.16)}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <>
          {/* A seal, faced to the glass on a pin because it is read, not held. */}
          <Cylinder
            position={[spread, deckY + 0.058, CASE_DEPTH / 2]}
            radiusTop={0.004}
            height={0.108}
            segments={5}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[spread, deckY + 0.114, CASE_DEPTH / 2 + 0.007]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.026}
            height={0.008}
            segments={12}
            color={shade(PALETTE.brass, -0.1)}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}

      <Box
        size={[width - 0.07, height - 0.07, 0.008]}
        position={[0, 0, glassZ]}
        color={PALETTE.glass}
        finish="glass"
        opacity={0.18}
        depthWrite={false}
        castShadow={false}
      />
      <Moulding
        width={width - 0.03}
        height={height - 0.03}
        face={0.022}
        depth={0.03}
        z={glassZ}
        radius={0.004}
        tone={shade(PALETTE.brass, -0.14)}
        finish="brass"
      />

      <group position={[-width / 2 + 0.06, -height / 2 - 0.115, 0.006]}>
        <WallLabel accent={accent} immersive={immersive} />
      </group>
    </group>
  );
}
