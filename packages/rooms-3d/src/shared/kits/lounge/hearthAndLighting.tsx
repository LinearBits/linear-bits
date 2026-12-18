import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import type { RoomDetail } from '../../types';

export function FloorLamp({ immersive }: { immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.015, 0]}
        radiusTop={0.17}
        radiusBottom={0.18}
        height={0.03}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.1}
        radiusBottom={0.15}
        height={0.05}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.72, 0]}
        radiusTop={0.019}
        radiusBottom={0.023}
        height={1.28}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Knop halfway up the column — the cue that says turned metal. */}
      <Cylinder
        position={[0, 0.66, 0]}
        radiusTop={0.034}
        radiusBottom={0.034}
        height={0.05}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.38, 0]}
        radiusTop={0.03}
        radiusBottom={0.036}
        height={0.05}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {/* Shade: cloth drum with a visible frame ring top and bottom. */}
      <Cylinder
        position={[0, 1.55, 0]}
        radiusTop={0.15}
        radiusBottom={0.21}
        height={0.28}
        segments={18}
        color={PALETTE.linen}
        finish="fabric"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.75}
      />
      <Cylinder
        position={[0, 1.687, 0]}
        radiusTop={0.152}
        height={0.008}
        segments={18}
        color={shade(PALETTE.linen, -0.3)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.414, 0]}
        radiusTop={0.212}
        height={0.008}
        segments={18}
        color={shade(PALETTE.linen, -0.3)}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 1.72, 0]}
          radiusTop={0.014}
          radiusBottom={0.02}
          height={0.05}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Sphere
        position={[0, 1.5, 0]}
        radius={0.07}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
      <pointLight
        position={[0, 1.48, 0]}
        color={PALETTE.lampWarm}
        intensity={1.15}
        distance={3.4}
        decay={2}
      />
    </group>
  );
}

/**
 * Wall light: a shaped brass back plate with a rosette over its fixing, an arm
 * swept out level, a drip pan and a small cloth shade sitting on it.
 *
 * The shade is emissive and nothing else. The fire and the standard lamp
 * already light this room, and a real source on a sconce would be paid for by
 * every fragment in the frame — a wall light only has to LOOK lit.
 */
export function WallLight({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  /* Far enough out that the shade clears the sofa back below it, near enough
     that nobody walking the wall catches a shoulder on it. */
  const reach = 0.16;
  const out = 0.026 + reach;
  return (
    <group>
      <SoftBox
        size={[0.11, 0.27, 0.026]}
        radius={0.032}
        position={[0, 0, 0.013]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, -0.085, 0.03]}
          radius={0.026}
          segments={8}
          scale={[1, 1, 0.55]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0.015, 0.026 + reach / 2]}
        radiusTop={0.011}
        radiusBottom={0.015}
        height={reach}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.042, out]}
          radiusTop={0.056}
          radiusBottom={0.028}
          height={0.018}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        position={[0, 0.15, out]}
        radiusTop={0.076}
        radiusBottom={0.098}
        height={0.13}
        segments={14}
        color={PALETTE.linen}
        finish="fabric"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.8}
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.087, out]}
          radiusTop={0.1}
          height={0.007}
          segments={14}
          color={shade(PALETTE.linen, -0.3)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Fireplace
 * ------------------------------------------------------------------ */

const HEARTH = 0.05;

const JAMB = 0.15;

/** Firebox opening for a wall slot, and from it the breast's overall width. */
function fireplaceOpening(width: number): number {
  return Math.max(0.4, Math.min(0.78, width - JAMB * 2));
}

export function fireplaceBreadth(width: number): number {
  return fireplaceOpening(width) + JAMB * 2 + 0.2;
}

/**
 * Fireplace: a plaster chimney breast, a stone surround made of two jambs and
 * a frieze under a mantel shelf, a real recessed firebox with a brick back, an
 * iron grate and logs burning in it.
 */
export function Fireplace({
  width,
  seed,
  detail,
  immersive,
  height,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
  height: number;
}) {
  const jamb = JAMB;
  const opening = fireplaceOpening(width);
  const surround = opening + jamb * 2;
  const openingTop = HEARTH + 0.68;
  const friezeBase = 1.06;
  const friezeTop = 1.22;
  const mantel = 1.27;
  const stone = PALETTE.stoneLight;
  return (
    <group>
      {/* Chimney breast. */}
      <Box
        size={[surround + 0.2, height, 0.26]}
        position={[0, height / 2, 0.13]}
        color={PALETTE.plaster}
        finish="plaster"
      />
      {/* Firebox: brick back, splayed cheeks, dark throat. */}
      <Box
        size={[opening - 0.02, openingTop - HEARTH, 0.02]}
        position={[0, (openingTop + HEARTH) / 2, 0.09]}
        color={shade(PALETTE.brick, -0.34)}
        finish="stone"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.02, openingTop - HEARTH, 0.17]}
          position={[side * (opening / 2 - 0.01), (openingTop + HEARTH) / 2, 0.185]}
          color={PALETTE.ebony}
          finish="stone"
          castShadow={false}
        />
      ))}
      <Box
        size={[opening, 0.02, 0.17]}
        position={[0, openingTop - 0.01, 0.185]}
        color={PALETTE.ebony}
        finish="stone"
        castShadow={false}
      />
      {/* Surround, built as a frame so the opening is a real hole. */}
      {[-1, 1].map((side) => (
        <Box
          key={`face${side}`}
          size={[jamb, friezeBase, 0.06]}
          position={[side * (opening / 2 + jamb / 2), friezeBase / 2, 0.29]}
          color={stone}
          finish="stone"
        />
      ))}
      <Box
        size={[opening, friezeBase - openingTop, 0.06]}
        position={[0, (friezeBase + openingTop) / 2, 0.29]}
        color={stone}
        finish="stone"
      />
      {/* Jamb pilasters, proud of the surround face, on plinth blocks. */}
      {[-1, 1].map((side) => (
        <group key={`jamb${side}`}>
          <Box
            size={[jamb - 0.02, friezeBase - 0.19, 0.08]}
            position={[
              side * (opening / 2 + jamb / 2),
              HEARTH + 0.13 + (friezeBase - 0.19) / 2,
              0.36,
            ]}
            color={shade(stone, 0.08)}
            finish="stone"
          />
          <Box
            size={[jamb + 0.02, 0.13, 0.1]}
            position={[side * (opening / 2 + jamb / 2), HEARTH + 0.065, 0.37]}
            color={shade(stone, -0.08)}
            finish="stone"
          />
          <Box
            size={[jamb + 0.02, 0.03, 0.1]}
            position={[side * (opening / 2 + jamb / 2), friezeBase - 0.015, 0.37]}
            color={shade(stone, -0.08)}
            finish="stone"
            castShadow={false}
          />
        </group>
      ))}
      {/* Frieze and its centre tablet. */}
      <Box
        size={[surround, friezeTop - friezeBase, 0.08]}
        position={[0, (friezeTop + friezeBase) / 2, 0.36]}
        color={shade(stone, 0.05)}
        finish="stone"
      />
      <Box
        size={[0.2, friezeTop - friezeBase - 0.04, 0.02]}
        position={[0, (friezeTop + friezeBase) / 2, 0.41]}
        color={shade(stone, -0.12)}
        finish="stone"
        castShadow={false}
      />
      {/* Mantel shelf on a bed moulding tucked under its overhang. */}
      <Box
        size={[surround + 0.12, 0.028, 0.4]}
        position={[0, friezeTop - 0.01, 0.2]}
        color={shade(PALETTE.oak, -0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[surround + 0.2, 0.048, 0.44]}
        position={[0, mantel - 0.024, 0.22]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      {/* Hearth slab, running back under the firebox. */}
      <Box
        size={[surround + 0.24, HEARTH, 0.68]}
        position={[0, HEARTH / 2, 0.34]}
        color={PALETTE.stone}
        finish="stone"
        receiveShadow
      />
      <Box
        size={[surround + 0.24, 0.012, 0.03]}
        position={[0, HEARTH - 0.006, 0.665]}
        color={shade(PALETTE.stone, -0.22)}
        finish="stone"
        castShadow={false}
      />
      {/* Fender: three brass rails round the hearth. */}
      <Box
        size={[surround + 0.16, 0.1, 0.026]}
        position={[0, HEARTH + 0.05, 0.64]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`rail${side}`}
          size={[0.026, 0.1, 0.24]}
          position={[side * ((surround + 0.16) / 2), HEARTH + 0.05, 0.53]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ))}
      {immersive
        ? [-1, 1].map((side) => (
            <Sphere
              key={`finial${side}`}
              position={[side * ((surround + 0.16) / 2), HEARTH + 0.115, 0.64]}
              radius={0.024}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
      {detail === 'high' ? (
        <group position={[0, HEARTH, 0.19]}>
          {/* Grate: an iron basket with front bars. */}
          <Box
            size={[opening - 0.16, 0.018, 0.16]}
            position={[0, 0.055, 0]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          {[-1, 1].map((side) => (
            <Box
              key={`cheek${side}`}
              size={[0.016, 0.17, 0.16]}
              position={[side * (opening / 2 - 0.09), 0.085, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          {[-1, 0, 1].map((bar) => (
            <Box
              key={`bar${bar}`}
              size={[0.014, 0.115, 0.014]}
              position={[bar * (opening - 0.2) * 0.28, 0.1175, 0.08]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          {/* Logs stacked two over one, each with its pale sawn end. */}
          {[-1, 0, 1].map((slot) => {
            const length = Math.max(0.2, opening - 0.2);
            return (
              <group
                key={`log${slot}`}
                position={[0, slot === 0 ? 0.156 : 0.106, slot * 0.05]}
                rotation={[0, seededRange(seed, 30 + slot, -0.24, 0.24), 0]}
              >
                <Cylinder
                  rotation={[0, 0, Math.PI / 2]}
                  radiusTop={0.045}
                  radiusBottom={0.037}
                  height={length}
                  segments={8}
                  color={shade(PALETTE.walnutDark, slot * 0.07)}
                  finish="timber"
                  castShadow={false}
                />
                {immersive
                  ? [-1, 1].map((end) => (
                      <Cylinder
                        key={end}
                        rotation={[0, 0, Math.PI / 2]}
                        position={[end * (length / 2 - 0.003), 0, 0]}
                        radiusTop={end < 0 ? 0.041 : 0.033}
                        height={0.006}
                        segments={8}
                        color={PALETTE.oakPale}
                        finish="timber"
                        castShadow={false}
                      />
                    ))
                  : null}
              </group>
            );
          })}
          <Box
            size={[opening - 0.22, 0.04, 0.13]}
            position={[0, 0.084, 0]}
            color={PALETTE.ember}
            emissive={PALETTE.ember}
            emissiveIntensity={1.6}
            finish="stone"
            castShadow={false}
          />
        </group>
      ) : (
        <Box
          size={[opening - 0.14, 0.14, 0.12]}
          position={[0, HEARTH + 0.09, 0.18]}
          color={PALETTE.ember}
          emissive={PALETTE.ember}
          emissiveIntensity={1.1}
          finish="stone"
          castShadow={false}
        />
      )}
      {detail === 'high'
        ? [-1, 1].map((side) => (
            <group key={`stick${side}`} position={[side * (surround / 2 - 0.09), mantel, 0.24]}>
              <Cylinder
                radiusTop={0.045}
                radiusBottom={0.055}
                height={0.018}
                position={[0, 0.009, 0]}
                segments={10}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.07, 0]}
                radiusTop={0.016}
                radiusBottom={0.026}
                height={0.1}
                segments={8}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.128, 0]}
                radiusTop={0.026}
                radiusBottom={0.022}
                height={0.018}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.2, 0]}
                radiusTop={0.017}
                radiusBottom={0.019}
                height={0.13}
                segments={8}
                color={PALETTE.linen}
                finish="ceramic"
                castShadow={false}
              />
              {immersive ? (
                <Sphere
                  position={[0, 0.28, 0]}
                  radius={0.016}
                  segments={8}
                  scale={[1, 1.5, 1]}
                  color={PALETTE.lampWarm}
                  emissive={PALETTE.ember}
                  emissiveIntensity={1.2}
                  finish="ceramic"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))
        : null}
    </group>
  );
}

/**
 * The drawing-room centre light: an alabaster bowl slung on three chains.
 *
 * The lounge is the most densely furnished kit in the house below waist height
 * — 287 of its 352 meshes under a metre — and had 14 above 1.7 m and none at
 * all above 2.3. Standing in it, the room was a thick carpet of upholstery with
 * two and a half metres of nothing over it, which is why it read as a set
 * rather than a room.
 *
 * A bowl uplighter is the fitting a room with a fireplace and a standard lamp
 * would have, and it is the right SHAPE for the problem: seen from a seat it is
 * a wide disc against the ceiling, and seen from the doorway it is a silhouette
 * hanging in the middle distance. The chains are what sell it — three thin
 * lines converging is read instantly as suspension.
 */
export function BowlLight({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const bowl = shade(PALETTE.linen, 0.1);
  const reach = 0.155;
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.02, 0]}
        radiusTop={0.07}
        radiusBottom={0.052}
        height={0.04}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => {
        const angle = (index * Math.PI * 2) / 3;
        // Each chain leans out from the rose to the rim, so the three of them
        // make a cone rather than three parallel wires.
        const lean = Math.atan2(reach, mount.drop);
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Cylinder
              position={[reach / 2, head + mount.drop / 2 + 0.02, 0]}
              rotation={[0, 0, lean]}
              radiusTop={0.006}
              height={Math.hypot(reach, mount.drop)}
              segments={5}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Bowl: a shallow cone under a wide rim, so the underside catches the
          room and the rim catches the ceiling wash. */}
      <Cylinder
        position={[0, head - 0.052, 0]}
        radiusTop={0.24}
        radiusBottom={0.09}
        height={0.11}
        segments={16}
        color={bowl}
        finish="ceramic"
      />
      <Cylinder
        position={[0, head + 0.008, 0]}
        radiusTop={0.246}
        radiusBottom={0.238}
        height={0.018}
        segments={16}
        color={shade(bowl, -0.14)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.002, 0]}
        radiusTop={0.222}
        height={0.012}
        segments={16}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.6}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, head - 0.104, 0]}
          radius={0.028}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}
