/**
 * Gallery kit.
 *
 * A hung room. Works sit in moulded frames — an outer section against the wall,
 * a narrower gilt lip proud of it, a cream mount and a canvas set back in the
 * rebate — hung from picture-rail hooks on splayed wires, all on one museum
 * centre line. A slatted viewing bench with a leather squab faces the longest
 * wall, plinths carry small sculptures, and a brass picture light washes the
 * feature work.
 *
 * The hang skips the cutaway sides, because a work drawn on a wall the
 * dollhouse camera looks through would hang in mid-air. On foot those are
 * ordinary plastered walls with a window in the middle, and they were the only
 * bare ones in the room — so their piers carry a glazed wall case and the
 * visitors' book instead.
 */

import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import {
  Box,
  Cylinder,
  Rug,
  SoftBox,
  Sphere,
  surfaceMaterial,
  unitTorus,
  type Vec3,
} from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { island, overhead, runAllocator, wallDistance, wallFrame, wallRuns } from '../layout';

const RAIL_Y = 2.06;
/** Museum hang: every work is centred on this line, whatever its size. */
const CENTRE_LINE = 1.5;
/**
 * How far a plinth stands off the wall: half its own 0.36 m footprint plus the
 * corner a ±0.4 rad spin swings out, so it reads as touching the wall instead
 * of hovering the 0.1 m the old flat 0.34 left.
 */
const PLINTH_STANDOFF = 0.26;

/**
 * Where a wall case is centred. Below the museum centre line on purpose: a case
 * is read looking DOWN into it, and the walker's eye is at 1.52.
 */
const CASE_CENTRE = 1.29;

/**
 * How far a case stands out from the wall. Shallow enough that someone walking
 * the wall at arm's length does not catch a shoulder on it.
 */
const CASE_DEPTH = 0.24;

/** High edge of the desk: wrist height for someone standing up to write. */
const LECTERN_TOP = 1.02;

/**
 * How far the desk stands off the wall: half its own 0.34 m top, so its back
 * edge is let into the plaster the way the plinths are rather than hovering.
 */
const LECTERN_STANDOFF = 0.2;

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
function HungWork({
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
function PictureLight({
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
 * Backless viewing bench: timber slats with real gaps on two cross rails,
 * tapered turned legs, an H stretcher, and a leather squab that leaves the
 * slat ends bare.
 */
function Bench({ length, detail }: { length: number; detail: RoomDetail }) {
  const seatY = 0.45;
  const depth = 0.42;
  const slats = detail === 'low' ? 3 : 5;
  const gap = 0.014;
  const slatDepth = (depth - gap * (slats - 1)) / slats;
  const railY = seatY - 0.053;
  const legTop = railY - 0.025;
  const timber = PALETTE.walnut;

  return (
    <group>
      {Array.from({ length: slats }, (_, index) => (
        <SoftBox
          key={`slat-${index}`}
          size={[length, 0.028, slatDepth]}
          radius={0.008}
          smoothness={1}
          position={[0, seatY - 0.014, -depth / 2 + slatDepth / 2 + (slatDepth + gap) * index]}
          color={shade(timber, index % 2 === 0 ? 0.04 : -0.03)}
          finish="polishedTimber"
        />
      ))}
      {[-1, 1].map((sx) => (
        <Box
          key={`rail-${sx}`}
          size={[0.07, 0.05, depth - 0.02]}
          position={[sx * (length / 2 - 0.17), railY, 0]}
          color={shade(timber, -0.12)}
          finish="timber"
        />
      ))}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`leg-${sx}-${sz}`}
            position={[sx * (length / 2 - 0.17), legTop / 2, sz * (depth / 2 - 0.07)]}
            radiusTop={0.026}
            radiusBottom={0.036}
            height={legTop}
            segments={8}
            color={shade(timber, -0.06)}
            finish="polishedTimber"
          />
        )),
      )}
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Cylinder
              key={`side-${sx}`}
              position={[sx * (length / 2 - 0.17), 0.15, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.017}
              height={depth - 0.14}
              segments={6}
              color={shade(timber, -0.16)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
      <Cylinder
        position={[0, 0.15, 0]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.019}
        height={length - 0.34}
        segments={6}
        color={shade(timber, -0.16)}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <SoftBox
          size={[length - 0.34, 0.055, depth - 0.16]}
          radius={0.022}
          smoothness={2}
          position={[0, seatY + 0.026, 0]}
          color={PALETTE.leather}
          finish="fabric"
        />
      ) : null}
    </group>
  );
}

/** Portrait bust in stone, on its own socle. */
function Bust({ detail }: { detail: RoomDetail }) {
  const stone = PALETTE.stoneLight;
  return (
    <group>
      <Box
        size={[0.17, 0.035, 0.15]}
        position={[0, 0.018, 0]}
        color={shade(stone, -0.2)}
        finish="stone"
      />
      <Cylinder
        position={[0, 0.12, 0]}
        radiusTop={0.078}
        radiusBottom={0.115}
        height={0.17}
        segments={12}
        color={stone}
        finish="stone"
      />
      <group rotation={[0, 0.5, 0]}>
        <Cylinder
          position={[0, 0.235, 0]}
          radiusTop={0.036}
          radiusBottom={0.044}
          height={0.08}
          segments={10}
          color={shade(stone, 0.03)}
          finish="stone"
        />
        <Sphere
          position={[0, 0.315, 0.008]}
          radius={0.082}
          segments={12}
          scale={[0.88, 1.06, 0.96]}
          color={shade(stone, 0.07)}
          finish="stone"
        />
        <Sphere
          position={[0, 0.35, -0.024]}
          radius={0.072}
          segments={10}
          scale={[1.05, 0.72, 0.95]}
          color={shade(stone, -0.12)}
          finish="stone"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.016, 0.03, 0.022]}
            position={[0, 0.31, 0.078]}
            rotation={[0.25, 0, 0]}
            color={shade(stone, 0.1)}
            finish="stone"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/** Glazed vessel: footed, swelling body, shoulder, neck and an everted rim. */
function Vessel({ accent, detail }: { accent: string; detail: RoomDetail }) {
  const glaze = shade(accent, -0.12);
  return (
    <group>
      <Cylinder
        position={[0, 0.012, 0]}
        radiusTop={0.062}
        radiusBottom={0.072}
        height={0.024}
        segments={12}
        color={shade(glaze, -0.28)}
        finish="ceramic"
      />
      <Sphere
        position={[0, 0.125, 0]}
        radius={0.108}
        segments={14}
        scale={[1, 0.98, 1]}
        color={glaze}
        finish="ceramic"
      />
      <Cylinder
        position={[0, 0.225, 0]}
        radiusTop={0.05}
        radiusBottom={0.086}
        height={0.06}
        segments={12}
        color={shade(glaze, 0.08)}
        finish="ceramic"
      />
      <Cylinder
        position={[0, 0.278, 0]}
        radiusTop={0.042}
        radiusBottom={0.047}
        height={0.05}
        segments={12}
        color={shade(glaze, 0.02)}
        finish="ceramic"
        castShadow={false}
      />
      <mesh
        scale={0.046}
        geometry={unitTorus(0.011 / 0.046, 5, 14)}
        position={[0, 0.303, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow={false}
        receiveShadow
        material={surfaceMaterial({ color: shade(glaze, 0.2), finish: 'ceramic' })}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.155, 0]}
          radiusTop={0.106}
          radiusBottom={0.106}
          height={0.016}
          segments={14}
          color={shade(PALETTE.linen, -0.04)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Small cast bronze: a base slab and a tapering form that leans as it rises. */
function BronzeForm({ seed, detail }: { seed: string; detail: RoomDetail }) {
  const lean = seededRange(seed, 9, 0.12, 0.26);
  const spin = seededRange(seed, 11, 0, 2);
  const parts = detail === 'low' ? 2 : 3;
  return (
    <group>
      <SoftBox
        size={[0.17, 0.028, 0.15]}
        radius={0.006}
        smoothness={1}
        position={[0, 0.014, 0]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <group position={[0, 0.028, 0]} rotation={[0, spin, 0]}>
        {Array.from({ length: parts }, (_, index) => {
          const base = 0.054 - index * 0.011;
          const tilt = lean * (index % 2 === 0 ? 1 : -0.7);
          return (
            <Cylinder
              key={index}
              position={[(index % 2 === 0 ? 1 : -1) * index * 0.012, 0.065 + index * 0.115, 0]}
              rotation={[0, 0, tilt]}
              radiusTop={base * 0.74}
              radiusBottom={base}
              height={0.13}
              segments={9}
              color={shade(PALETTE.brassDark, index * 0.07 - 0.06)}
              finish="brass"
            />
          );
        })}
        <Sphere
          position={[(parts % 2 === 0 ? -1 : 1) * (parts - 1) * 0.012, 0.045 + parts * 0.115, 0]}
          radius={0.036}
          segments={10}
          scale={[1, 1.3, 0.85]}
          color={shade(PALETTE.brass, -0.08)}
          finish="brass"
        />
      </group>
    </group>
  );
}

/** Display plinth: shadow-gap base, painted shaft, thin cap, one sculpture. */
function Plinth({ seed, accent, detail }: { seed: string; accent: string; detail: RoomDetail }) {
  const height = 0.94;
  const width = 0.36;
  const kind = seededPick(seed, 3, ['bust', 'vessel', 'form'] as const);
  return (
    <group>
      <Box
        size={[width - 0.05, 0.03, width - 0.05]}
        position={[0, 0.015, 0]}
        color={shade(PALETTE.stone, -0.18)}
        finish="stone"
      />
      <SoftBox
        size={[width, height - 0.06, width]}
        radius={0.006}
        smoothness={1}
        position={[0, 0.03 + (height - 0.06) / 2, 0]}
        color={shade(PALETTE.plaster, 0.03)}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.014, 0.02, width + 0.014]}
        position={[0, height - 0.02, 0]}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <group position={[0, height - 0.01, 0]} rotation={[0, seededRange(seed, 23, -0.5, 0.5), 0]}>
        {kind === 'bust' ? <Bust detail={detail} /> : null}
        {kind === 'vessel' ? <Vessel accent={accent} detail={detail} /> : null}
        {kind === 'form' ? <BronzeForm seed={`${seed}-form`} detail={detail} /> : null}
      </group>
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
function WallCase({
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

/**
 * The visitors' book, on the desk it lives on: two standards, a stretcher, a
 * raked top with a ledge to stop the book sliding off it, and the book itself
 * left open at the spread the last person to sign it used. The pencil is on a
 * short cord because the room is a public one.
 */
function Lectern({
  seed,
  accent,
  detail,
  immersive,
}: {
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const boardWidth = 0.46;
  const boardDepth = 0.34;
  /** Rake of the top. Enough to read down at, shallow enough to write on. */
  const rake = 0.26;
  const timber = PALETTE.walnut;
  const standX = boardWidth / 2 - 0.055;
  const standHeight = LECTERN_TOP - 0.05;

  return (
    <group>
      {[-1, 1].map((sx) => (
        <Box
          key={`stand-${sx}`}
          size={[0.036, standHeight, boardDepth - 0.08]}
          position={[sx * standX, standHeight / 2, 0]}
          color={shade(timber, -0.06)}
          finish="polishedTimber"
        />
      ))}
      <Cylinder
        position={[0, 0.19, 0]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.019}
        height={standX * 2}
        segments={6}
        color={shade(timber, -0.16)}
        finish="timber"
        castShadow={false}
      />
      <group position={[0, LECTERN_TOP - 0.03, 0]} rotation={[rake, 0, 0]}>
        <Box size={[boardWidth, 0.03, boardDepth]} color={timber} finish="polishedTimber" />
        <Box
          size={[boardWidth, 0.026, 0.022]}
          position={[0, 0.027, boardDepth / 2 - 0.014]}
          color={shade(timber, 0.1)}
          finish="polishedTimber"
          castShadow={false}
        />
        {detail === 'low' ? (
          <Box
            size={[0.31, 0.032, 0.225]}
            position={[0, 0.031, -0.012]}
            color={shade(PALETTE.linen, 0.04)}
            finish="fabric"
            castShadow={false}
          />
        ) : (
          <group position={[0, 0.022, -0.012]} rotation={[0, seededRange(seed, 7, -0.07, 0.07), 0]}>
            {/* Boards, then the two halves of the text block tipped off the gutter. */}
            <Box
              size={[0.32, 0.014, 0.235]}
              position={[0, 0.007, 0]}
              color={shade(PALETTE.leather, -0.12)}
              finish="fabric"
              castShadow={false}
            />
            {[-1, 1].map((sx) => (
              <Box
                key={`leaf-${sx}`}
                size={[0.148, 0.016, 0.215]}
                position={[sx * 0.079, 0.022, 0]}
                rotation={[0, 0, sx * 0.05]}
                color={shade(PALETTE.linen, sx > 0 ? 0.08 : 0.02)}
                finish="fabric"
                castShadow={false}
              />
            ))}
            {immersive
              ? [0, 1].map((row) => (
                  <Box
                    key={`hand-${row}`}
                    size={[seededRange(seed, row + 11, 0.05, 0.098), 0.003, 0.006]}
                    position={[0.072, 0.031, -0.042 + row * 0.046]}
                    color={shade(PALETTE.ebony, 0.24)}
                    finish="paintedTrim"
                    castShadow={false}
                  />
                ))
              : null}
            <group
              position={[-0.024, 0.036, 0.062]}
              rotation={[0, seededRange(seed, 9, 0.3, 0.9), 0]}
            >
              <Cylinder
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.005}
                height={0.15}
                segments={5}
                color={shade(accent, -0.2)}
                finish="paintedTrim"
                castShadow={false}
              />
            </group>
          </group>
        )}
      </group>
    </group>
  );
}

/**
 * Hand-lists left on the bench: a short stack, and the top one opened and put
 * back down askew by whoever was working their way round the room.
 */
function HandLists({ seed, accent }: { seed: string; accent: string }) {
  return (
    <group rotation={[0, seededRange(seed, 3, -0.6, 0.6), 0]}>
      <Box
        size={[0.14, 0.007, 0.19]}
        position={[0, 0.0035, 0]}
        color={shade(PALETTE.linen, 0.08)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.14, 0.005, 0.19]}
        position={[0.008, 0.0095, -0.006]}
        rotation={[0, seededRange(seed, 5, -0.32, 0.32), 0]}
        color={shade(PALETTE.linen, 0.02)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.088, 0.004, 0.011]}
        position={[-0.005, 0.0125, 0.05]}
        color={shade(accent, -0.28)}
        finish="paintedTrim"
        castShadow={false}
      />
    </group>
  );
}

/**
 * The piece in the middle of the room.
 *
 * A gallery census found 159 of this kit's 177 meshes against the plaster, 15
 * in the middle band and 3 anywhere near the centre: works hung on four walls
 * around a completely empty floor. That is why the room read flat from the
 * doorway — a hang is a plane, and a plane at a fixed distance gives the eye
 * nothing to measure depth with.
 *
 * A free-standing sculpture is the fix a gallery would actually use. It is a
 * SECOND distance: the viewer's eye now has something at two metres and
 * something at five, and every step round it changes what it occludes.
 */
function FloorSculpture({
  seed,
  accent,
  detail,
}: {
  seed: string;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 0.5;
  const width = 0.44;
  return (
    <group>
      {/* A low, wide base rather than a pedestal: this is a piece you walk
          around, and a narrow shaft would read as a fourth wall plinth adrift. */}
      <Box
        size={[width + 0.08, 0.024, width + 0.08]}
        position={[0, 0.012, 0]}
        color={shade(PALETTE.stone, -0.22)}
        finish="stone"
      />
      <SoftBox
        size={[width, height - 0.05, width]}
        radius={0.008}
        smoothness={1}
        position={[0, 0.024 + (height - 0.05) / 2, 0]}
        color={shade(PALETTE.stone, 0.18)}
        finish="stone"
      />
      <Box
        size={[width + 0.02, 0.018, width + 0.02]}
        position={[0, height - 0.014, 0]}
        color={shade(PALETTE.stoneLight, 0.08)}
        finish="stone"
        castShadow={false}
      />
      <group
        position={[0, height - 0.004, 0]}
        rotation={[0, seededRange(seed, 29, -0.7, 0.7), 0]}
        scale={1.35}
      >
        <BronzeForm seed={`${seed}-cast`} detail={detail} />
      </group>
      {detail === 'high' ? (
        /* Floor label on a raked stanchion, the way a piece off the wall is
           captioned. It is also the cue that reads at a distance: a small
           angled plate at knee height says "exhibit" before anything else does. */
        <group position={[width * 0.62, 0, width * 0.44]}>
          <Cylinder
            position={[0, 0.006, 0]}
            radiusTop={0.052}
            radiusBottom={0.058}
            height={0.012}
            segments={10}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.16, 0]}
            radiusTop={0.011}
            radiusBottom={0.014}
            height={0.3}
            segments={8}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <group position={[0, 0.32, 0]} rotation={[-0.6, 0, 0]}>
            <SoftBox
              size={[0.14, 0.088, 0.005]}
              radius={0.003}
              smoothness={1}
              color={shade(PALETTE.linen, 0.08)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.094, 0.008, 0.004]}
              position={[-0.018, 0.022, 0.004]}
              color={PALETTE.ebony}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.062, 0.005, 0.004]}
              position={[-0.034, 0.006, 0.004]}
              color={shade(accent, -0.24)}
              finish="paintedTrim"
              castShadow={false}
            />
          </group>
        </group>
      ) : null}
    </group>
  );
}

/**
 * Spotlight track on the ceiling.
 *
 * The height census put 19 of the gallery's meshes above 1.7 m and none at all
 * above 2.3 — the entire upper third of the room was bare plaster. A track is
 * what a gallery hangs there, it is legible in silhouette from anywhere in the
 * room, and its heads aim at the walls the works are on, which is the reading
 * the room is asking for.
 *
 * The heads carry an emissive lens rather than a `<spotLight>`; see `KitLight`
 * for why a kit does not mount its own lights.
 */
function SpotTrack({
  mount,
  length,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  length: number;
  detail: RoomDetail;
}) {
  const heads = detail === 'high' ? 3 : 2;
  return (
    <group>
      {[-1, 1].map((side) => (
        <Cylinder
          key={side}
          position={[side * (length / 2 - 0.06), mount.ceiling - mount.drop / 2, 0]}
          radiusTop={0.012}
          height={mount.drop}
          segments={6}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Box
        size={[length, 0.042, 0.05]}
        position={[0, mount.y - 0.02, 0]}
        color={PALETTE.iron}
        finish="iron"
      />
      {Array.from({ length: heads }, (_, index) => {
        const x = -length / 2 + (length * (index + 0.5)) / heads;
        // Alternate which wall a head is turned towards, so the track reads as
        // aimed rather than as a row of identical cylinders.
        const tilt = 0.7 + (index % 2) * 0.25;
        const spin = index % 2 === 0 ? 0.35 : Math.PI - 0.35;
        return (
          <group key={index} position={[x, mount.y - 0.05, 0]} rotation={[0, spin, 0]}>
            <Cylinder
              position={[0, -0.02, 0]}
              radiusTop={0.018}
              radiusBottom={0.022}
              height={0.04}
              segments={8}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <group rotation={[tilt, 0, 0]}>
              <Cylinder
                position={[0, -0.06, 0]}
                radiusTop={0.038}
                radiusBottom={0.03}
                height={0.11}
                segments={10}
                color={shade(PALETTE.iron, 0.12)}
                finish="iron"
              />
              <Cylinder
                position={[0, -0.114, 0]}
                radiusTop={0.037}
                height={0.008}
                segments={10}
                color={PALETTE.lampWarm}
                emissive={PALETTE.lampWarm}
                emissiveIntensity={1.8}
                finish="ceramic"
                castShadow={false}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: shade(PALETTE.plaster, 0.03),
  wainscot: PALETTE.wool,
  ceiling: PALETTE.trim,
  grain: 'z',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const hangRuns = wallRuns(room, 1.9, 0.42).filter((run) => !run.open);
  const floorRuns = wallRuns(room, 0.5, 0.7);
  const { take } = runAllocator(room, floorRuns);

  const benchRun = take(0.86, 0.7);
  const plinthA = take(0.5, 0.28);
  const plinthB = take(0.5, 0.28);
  // A third plinth once the room has a fourth free pocket to stand it in. The
  // extra floor a 3.7 × 4.05 m bay buys is display space, not circulation.
  const plinthC = take(0.5, 0.28);

  // The walls the hang skips. A cutaway side is a real plastered wall the
  // moment you are inside on foot — it is what you turn round into — but every
  // run on one is dropped from `hangRuns`, so it was the only bare plaster
  // left in the room. Read at case height, so the window in the middle is
  // already cut out and what is left are its two piers. Only a corner room's
  // SECOND cut-away side answers here: `wallRuns` never offers the one the
  // doorway camera looks through.
  const bareRuns = wallRuns(room, CASE_CENTRE, 0.7).filter((run) => run.open);
  const caseRun = bareRuns[0];
  // The desk wants the OTHER bare wall, so a room with two of them has both
  // holding something; failing that the far pier of the same wall, and failing
  // that — a room with no cutaway side has no bare wall — whatever pocket of
  // floor the bench and the plinths have left.
  const deskRun =
    bareRuns.find((run) => run.side !== caseRun?.side) ?? bareRuns[1] ?? take(0.72, 0.28);

  // Space the hang so the whole room stays inside the mesh budget: widen the
  // pitch until the total number of works fits. The budget itself is scaled to
  // the room — a bigger gallery with the same fifteen works just reads as more
  // bare wall between them.
  const budget = (room.size.width + room.size.depth) / 6.8;
  const maxWorks = Math.round((detail === 'low' ? 9 : 15) * budget);
  const slotsAt = (value: number) =>
    hangRuns.reduce((total, run) => total + Math.max(1, Math.floor(run.length / value)), 0);
  let pitch = detail === 'low' ? 0.92 : 0.66;
  while (pitch < 2.4 && slotsAt(pitch) > maxWorks) pitch += 0.08;

  const featureRun = hangRuns[0];
  const featureSlots = featureRun ? Math.max(1, Math.floor(featureRun.length / pitch)) : 1;
  const featureIndex = Math.floor(featureSlots / 2);
  const featureX = featureRun
    ? featureRun.center -
      featureRun.length / 2 +
      (featureRun.length / featureSlots) * (featureIndex + 0.5)
    : 0;
  const runner = room.size.depth > room.size.width;

  // Keep the bench clear of the 1.4 m anchor square in the middle of the room.
  const benchStandoff = benchRun
    ? Math.max(0.12, Math.min(0.6, wallDistance(room, benchRun.side) - 0.95))
    : 0.4;
  const benchLength = benchRun ? Math.min(1.8, benchRun.length - 0.04) : 0;

  /* The centre piece stands on whatever floor the bench, plinths and lectern
     have left, and skips entirely when the room genuinely has none — a gallery
     with a sculpture jammed into a doorway is worse than one without. */
  const centre = island(room, { width: 0.6, depth: 0.6 }, seed, 61, { standoff: 0.34 });
  const track = overhead(room, seed, 63, { standoff: 0.6, headroom: 2.14, maxDrop: 0.34 });
  const trackLength = Math.min(1.3, room.size.width - 1.4, room.size.depth - 1.4);

  return (
    <group>
      <group position={[0, 0.012, 0]} rotation={[0, seededRange(seed, 3, -0.02, 0.02), 0]}>
        <Rug
          width={
            runner ? Math.min(1.24, room.size.width * 0.32) : Math.min(2.9, room.size.width - 0.9)
          }
          depth={
            runner ? Math.min(3.0, room.size.depth - 0.85) : Math.min(1.24, room.size.depth * 0.32)
          }
          color={shade(accent, -0.3)}
          field={shade(PALETTE.wool, -0.28)}
        />
      </group>

      {trackLength > 0.6 ? (
        <group position={[track.x, 0, track.z]} rotation={[0, seededRange(seed, 65, -0.1, 0.1), 0]}>
          <SpotTrack mount={track} length={trackLength} detail={detail} />
        </group>
      ) : null}

      {centre ? (
        <group
          position={[centre.x, 0, centre.z]}
          rotation={[0, seededRange(seed, 67, -0.6, 0.6), 0]}
        >
          <FloorSculpture seed={`${seed}-centre`} accent={accent} detail={detail} />
        </group>
      ) : null}

      {hangRuns.map((run, runIndex) => {
        const frame = wallFrame(room, run.side);
        const slots = Math.max(1, Math.floor(run.length / pitch));
        const step = run.length / slots;
        return (
          <group
            key={`${run.side}-${runIndex}`}
            position={frame.position}
            rotation={[0, frame.rotationY, 0]}
          >
            {Array.from({ length: slots }, (_, index) => {
              const salt = runIndex * 31 + index * 7;
              const drift = seededRange(seed, salt + 4, -step * 0.06, step * 0.06);
              const x = run.center - run.length / 2 + step * (index + 0.5) + drift;
              const feature = runIndex === 0 && index === featureIndex;
              const width = Math.min(
                step - 0.18,
                feature
                  ? seededRange(seed, salt + 1, 0.5, 0.68)
                  : seededRange(seed, salt + 1, 0.3, 0.56),
              );
              const height = width * seededRange(seed, salt + 2, 0.68, 1.44);
              // A work has to finish clear of the picture rail it hangs from,
              // which is itself set from the storey height.
              if (width < 0.16 || CENTRE_LINE + height / 2 > RAIL_Y - 0.08) return null;
              return (
                <HungWork
                  key={index}
                  x={x}
                  width={width}
                  height={height}
                  seed={`${seed}-${runIndex}-${index}`}
                  accent={accent}
                  feature={feature}
                  detail={detail}
                  immersive={immersive}
                />
              );
            })}
          </group>
        );
      })}

      {featureRun ? (
        <group
          position={wallFrame(room, featureRun.side).position}
          rotation={[0, wallFrame(room, featureRun.side).rotationY, 0]}
        >
          <PictureLight
            position={[featureX, 1.99, 0.04]}
            width={Math.min(featureRun.length, 0.6)}
            cast={immersive}
            detail={detail}
          />
        </group>
      ) : null}

      {benchRun ? (
        <group
          position={wallFrame(room, benchRun.side).position}
          rotation={[0, wallFrame(room, benchRun.side).rotationY, 0]}
        >
          <group position={[benchRun.center, 0, benchStandoff]}>
            <Bench length={benchLength} detail={detail} />
            {/* The squab stops short of the slat ends, and a bare slat end is
                where anything gets put down. This is where the last person
                round the room left theirs — and it used to be gated on
                `immersive`, so the doorway view, which is how a learner first
                sees the room, showed no trace of anybody having been in it.
                Three meshes is not a detail level. */}
            <group position={[benchLength / 2 - 0.1, 0.45, seededRange(seed, 51, -0.05, 0.05)]}>
              <HandLists seed={`${seed}-lists`} accent={accent} />
            </group>
          </group>
        </group>
      ) : null}

      {plinthA ? (
        <group
          position={wallFrame(room, plinthA.side).position}
          rotation={[0, wallFrame(room, plinthA.side).rotationY, 0]}
        >
          <group
            position={[plinthA.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 41, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-a`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {plinthB && detail !== 'low' ? (
        <group
          position={wallFrame(room, plinthB.side).position}
          rotation={[0, wallFrame(room, plinthB.side).rotationY, 0]}
        >
          <group
            position={[plinthB.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 43, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-b`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {plinthC && detail === 'high' ? (
        <group
          position={wallFrame(room, plinthC.side).position}
          rotation={[0, wallFrame(room, plinthC.side).rotationY, 0]}
        >
          <group
            position={[plinthC.center, 0, PLINTH_STANDOFF]}
            rotation={[0, seededRange(seed, 47, -0.4, 0.4), 0]}
          >
            <Plinth seed={`${seed}-plinth-c`} accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {caseRun ? (
        <group
          position={wallFrame(room, caseRun.side).position}
          rotation={[0, wallFrame(room, caseRun.side).rotationY, 0]}
        >
          <group position={[caseRun.center, CASE_CENTRE, 0]}>
            {/* The margin is the window architrave one side and the return of
                the next wall the other; 0.72 is as wide as a pier ever gives. */}
            <WallCase
              width={Math.min(0.72, caseRun.length - 0.24)}
              seed={`${seed}-case`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {deskRun ? (
        <group
          position={wallFrame(room, deskRun.side).position}
          rotation={[0, wallFrame(room, deskRun.side).rotationY, 0]}
        >
          <group
            position={[deskRun.center, 0, LECTERN_STANDOFF]}
            rotation={[0, seededRange(seed, 53, -0.09, 0.09), 0]}
          >
            <Lectern seed={`${seed}-desk`} accent={accent} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
