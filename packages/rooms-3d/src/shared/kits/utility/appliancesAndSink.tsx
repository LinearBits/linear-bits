import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { ENAMEL, CHROME, PAPER, DrapedCloth, FoldedCloth } from './linensAndConstants';

/**
 * Front-loading machine: enamel shell with a lid seam, a recessed fascia with
 * a programme dial and a lit display, a detergent drawer, and a porthole door
 * standing proud of the front with a chrome bezel and a bulged glass port.
 */
export function Machine({
  position,
  accent,
  drum,
  detail,
}: {
  position: Vec3;
  accent: string;
  drum: string;
  detail: RoomDetail;
}) {
  const width = 0.6;
  const height = 0.84;
  const depth = 0.58;
  const base = 0.03;
  const top = base + height;
  const front = depth / 2;
  const doorY = 0.36;
  return (
    <group position={position}>
      {/* Shell, lid seam and the dark shadow gap over the feet. */}
      <SoftBox
        size={[width, height, depth]}
        radius={0.022}
        smoothness={2}
        position={[0, base + height / 2, 0]}
        color={ENAMEL}
        finish="ceramic"
      />
      <Box
        size={[width - 0.012, 0.014, depth - 0.012]}
        position={[0, top - 0.007, 0]}
        color={shade(ENAMEL, -0.14)}
        finish="ceramic"
        castShadow={false}
      />
      <Box
        size={[width - 0.08, 0.05, 0.014]}
        position={[0, 0.055, front + 0.002]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />

      {/* Recessed control fascia with its moulded under-lip. */}
      <Box
        size={[width - 0.04, 0.13, 0.03]}
        position={[0, top - 0.09, front + 0.005]}
        color={shade(ENAMEL, -0.12)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[width, 0.022, 0.055]}
        position={[0, top - 0.166, front + 0.004]}
        color={shade(ENAMEL, -0.04)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[width / 2 - 0.11, top - 0.09, front + 0.032]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.046}
        height={0.028}
        segments={14}
        color={CHROME}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[width / 2 - 0.11, top - 0.09, front + 0.045]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.032}
        height={0.014}
        segments={14}
        color={shade(PALETTE.iron, 0.1)}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.14, 0.042, 0.014]}
        position={[-width / 2 + 0.12, top - 0.08, front + 0.024]}
        color={PALETTE.ebony}
        finish="glass"
        castShadow={false}
      />
      <Box
        size={[0.09, 0.014, 0.008]}
        position={[-width / 2 + 0.12, top - 0.08, front + 0.033]}
        color={accent}
        finish="paintedTrim"
        emissive={accent}
        emissiveIntensity={0.9}
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[0.008, 0.026, 0.01]}
            position={[width / 2 - 0.122, top - 0.068, front + 0.054]}
            rotation={[0, 0, 0.5]}
            color={PALETTE.trim}
            finish="paintedTrim"
            castShadow={false}
          />
          {[-0.04, 0.03].map((dx) => (
            <Cylinder
              key={dx}
              position={[dx, top - 0.09, front + 0.028]}
              radiusTop={0.024}
              height={0.024}
              rotation={[Math.PI / 2, 0, 0]}
              segments={10}
              color={shade(CHROME, -0.14)}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Sphere
            position={[-width / 2 + 0.12, top - 0.125, front + 0.026]}
            radius={0.009}
            segments={8}
            color={PALETTE.ember}
            emissive={PALETTE.ember}
            emissiveIntensity={1.4}
            finish="ceramic"
            castShadow={false}
          />
        </>
      ) : null}

      {/* Detergent drawer, proud of the shell with a finger pull. */}
      <Box
        size={[0.24, 0.09, 0.03]}
        position={[-width / 2 + 0.16, top - 0.24, front + 0.008]}
        color={shade(ENAMEL, 0.03)}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[0.17, 0.014, 0.016]}
          position={[-width / 2 + 0.16, top - 0.272, front + 0.022]}
          color={CHROME}
          finish="iron"
          castShadow={false}
        />
      ) : null}

      {/* Porthole door: proud disc, chrome bezel, bulged glass, drum behind. */}
      <Cylinder
        position={[0, doorY, front + 0.022]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.2}
        height={0.045}
        segments={22}
        color={shade(ENAMEL, -0.04)}
        finish="ceramic"
      />
      <mesh
        scale={0.183}
        geometry={unitTorus(0.023 / 0.183, 6, 22)}
        position={[0, doorY, front + 0.044]}
        castShadow={false}
        receiveShadow
      >
        <Surface color={shade(CHROME, 0.12)} finish="iron" />
      </mesh>
      <Cylinder
        position={[0, doorY, front - 0.026]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.148}
        height={0.07}
        segments={16}
        color={shade(PALETTE.iron, -0.1)}
        finish="iron"
        castShadow={false}
      />
      <Sphere
        position={[0, doorY, front + 0.028]}
        radius={0.145}
        segments={16}
        scale={[1, 1, 0.28]}
        color={drum}
        finish="glass"
        opacity={0.52}
        depthWrite={false}
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          {[-1, 1].map((sy) => (
            <Box
              key={`hinge-${sy}`}
              size={[0.035, 0.05, 0.05]}
              position={[-0.198, doorY + sy * 0.105, front + 0.016]}
              color={shade(CHROME, -0.16)}
              finish="iron"
              castShadow={false}
            />
          ))}
          <SoftBox
            size={[0.042, 0.12, 0.05]}
            radius={0.014}
            smoothness={2}
            position={[0.206, doorY, front + 0.03]}
            color={shade(CHROME, 0.06)}
            finish="iron"
            castShadow={false}
          />
          {[-1, 1].map((sy) => (
            <Box
              key={`paddle-${sy}`}
              size={[0.05, 0.05, 0.05]}
              position={[sy * 0.075, doorY - sy * 0.075, front - 0.05]}
              rotation={[0, 0, sy * 0.6]}
              color={shade(PALETTE.iron, 0.2)}
              finish="iron"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`foot-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.06), 0.015, sz * (depth / 2 - 0.06)]}
            radiusTop={0.03}
            radiusBottom={0.026}
            height={0.03}
            segments={8}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        )),
      )}
    </group>
  );
}

/** Glass bottle: body, shoulder, neck, cap — and a paper label round the body. */
function Bottle({
  position,
  height,
  radius,
  tint,
  label,
  detail,
}: {
  position: Vec3;
  height: number;
  radius: number;
  tint: string;
  label: string;
  detail: RoomDetail;
}) {
  const body = height * 0.7;
  const shoulder = height * 0.16;
  const neck = height * 0.14;
  return (
    <group position={position}>
      <Cylinder
        position={[0, body / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.94}
        height={body}
        segments={12}
        color={tint}
        finish="glass"
        opacity={0.82}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, body + shoulder / 2, 0]}
        radiusTop={radius * 0.36}
        radiusBottom={radius}
        height={shoulder}
        segments={12}
        color={tint}
        finish="glass"
        opacity={0.82}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, body + shoulder + neck / 2, 0]}
        radiusTop={radius * 0.34}
        radiusBottom={radius * 0.36}
        height={neck}
        segments={10}
        color={tint}
        finish="glass"
        opacity={0.82}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, body + shoulder + neck + 0.014, 0]}
        radiusTop={radius * 0.44}
        radiusBottom={radius * 0.4}
        height={0.028}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, body * 0.46, 0]}
          radiusTop={radius * 1.03}
          radiusBottom={radius * 1.0}
          height={body * 0.44}
          segments={12}
          color={label}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Card soap box: body, lid overhanging it, printed band on the front. */
export function SoapBox({
  position,
  rotationY,
  width,
  color,
  accent,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  width: number;
  color: string;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 0.19;
  const depth = 0.13;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <SoftBox
        size={[width, height, depth]}
        radius={0.012}
        smoothness={2}
        position={[0, height / 2, 0]}
        color={color}
        finish="fabric"
      />
      <SoftBox
        size={[width + 0.012, 0.03, depth + 0.012]}
        radius={0.01}
        smoothness={2}
        position={[0, height + 0.012, 0]}
        color={shade(color, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[width * 0.78, 0.055, 0.008]}
          position={[0, height * 0.56, depth / 2 + 0.003]}
          color={accent}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Bracketed wall shelf carrying bottles, soap boxes and folded cloths. */
export function WallShelf({
  width,
  seed,
  accent,
  detail,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
}) {
  const slots = Math.max(2, Math.floor(width / (detail === 'low' ? 0.42 : 0.27)));
  const step = width / slots;
  return (
    <group>
      <Box size={[width, 0.032, 0.24]} color={PALETTE.oakLight} finish="timber" />
      <Box
        size={[width, 0.026, 0.026]}
        position={[0, -0.006, 0.114]}
        color={shade(PALETTE.oakLight, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width, 0.03, 0.03]}
        position={[0, 0.03, -0.108]}
        color={shade(PALETTE.oakLight, -0.14)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (width / 2 - 0.11), 0, 0]}>
          <Box
            size={[0.022, 0.2, 0.03]}
            position={[0, -0.12, -0.104]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.022, 0.024, 0.2]}
            position={[0, -0.03, -0.018]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Box
              size={[0.018, 0.21, 0.02]}
              position={[0, -0.122, -0.036]}
              rotation={[0.64, 0, 0]}
              color={shade(PALETTE.iron, 0.08)}
              finish="iron"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      {Array.from({ length: slots }, (_, index) => {
        const x = -width / 2 + step * (index + 0.5);
        const roll = seededUnit(seed, index * 3 + 1);
        const jitter = seededRange(seed, index * 3 + 4, -0.03, 0.03);
        if (roll > 0.72) {
          return (
            <SoapBox
              key={index}
              position={[x, 0.016, jitter]}
              rotationY={seededRange(seed, index * 3 + 2, -0.24, 0.24)}
              width={Math.min(step * 0.72, 0.17)}
              color={index % 3 === 0 ? shade(accent, 0.2) : shade(PALETTE.render, -0.04)}
              accent={shade(accent, -0.2)}
              detail={detail}
            />
          );
        }
        if (roll > 0.56 && detail === 'high') {
          return (
            <group key={index}>
              {[0, 1].map((layer) => (
                <FoldedCloth
                  key={layer}
                  position={[x + layer * 0.008, 0.036 + layer * 0.042, jitter]}
                  rotation={[0, seededRange(seed, index * 3 + layer + 9, -0.16, 0.16), 0]}
                  width={Math.min(step * 0.78, 0.19)}
                  depth={0.15}
                  height={0.04}
                  color={shade(PALETTE.linen, layer === 0 ? -0.06 : 0.04)}
                  detail={detail}
                />
              ))}
            </group>
          );
        }
        return (
          <Bottle
            key={index}
            position={[x, 0.016, jitter]}
            height={seededRange(seed, index * 3 + 5, 0.15, 0.25)}
            radius={0.046}
            tint={seededPick(seed, index * 3 + 6, [
              PALETTE.glass,
              PALETTE.glassCool,
              PALETTE.wool,
              PALETTE.glassCool,
            ] as const)}
            label={index % 4 === 0 ? shade(accent, 0.26) : PAPER}
            detail={detail}
          />
        );
      })}
    </group>
  );
}

/** Deep fireclay butler sink on an iron stand, with a gooseneck pillar tap. */
export function ButlerSink({
  width,
  detail,
  immersive,
}: {
  width: number;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const height = 0.9;
  const depth = 0.56;
  const basin = 0.34;
  const wall = 0.055;
  const apron = 0.075;
  const standTop = height - basin - 0.06;
  return (
    <group>
      {/* Fireclay bowl: base, side and back walls, and a thick moulded front apron. */}
      <SoftBox
        size={[width, 0.07, depth]}
        radius={0.014}
        smoothness={2}
        position={[0, height - basin - 0.035, 0]}
        color={ENAMEL}
        finish="ceramic"
      />
      {[-1, 1].map((sx) => (
        <SoftBox
          key={sx}
          size={[wall, basin, depth]}
          radius={0.016}
          smoothness={2}
          position={[sx * (width / 2 - wall / 2), height - basin / 2, 0]}
          color={ENAMEL}
          finish="ceramic"
        />
      ))}
      <SoftBox
        size={[width, basin, wall]}
        radius={0.016}
        smoothness={2}
        position={[0, height - basin / 2, -depth / 2 + wall / 2]}
        color={ENAMEL}
        finish="ceramic"
      />
      <SoftBox
        size={[width, basin + 0.07, apron]}
        radius={0.018}
        smoothness={2}
        position={[0, height - (basin + 0.07) / 2, depth / 2 - apron / 2]}
        color={ENAMEL}
        finish="ceramic"
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.14, basin - 0.06, 0.016]}
          position={[0, height - basin / 2 - 0.02, depth / 2 + 0.004]}
          color={shade(ENAMEL, -0.07)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[width * 0.72, 0.012, depth - 0.16]}
        position={[0, height - basin + 0.035, -0.01]}
        color={shade(PALETTE.glassCool, -0.1)}
        finish="glass"
        opacity={0.48}
        depthWrite={false}
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[0, height - basin + 0.028, -0.01]}
            radiusTop={0.032}
            height={0.014}
            segments={12}
            color={CHROME}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, height - 0.06, -depth / 2 + wall + 0.01]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.02}
            height={0.02}
            segments={10}
            color={shade(PALETTE.iron, 0.1)}
            finish="iron"
            castShadow={false}
          />
        </>
      ) : null}

      {/* Iron stand: legs, a stretcher, and a towel rail with a cloth over it. */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`leg-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.08), standTop / 2, sz * (depth / 2 - 0.09)]}
            radiusTop={0.024}
            radiusBottom={0.03}
            height={standTop}
            segments={8}
            color={PALETTE.iron}
            finish="iron"
          />
        )),
      )}
      <Box
        size={[width - 0.16, 0.03, 0.03]}
        position={[0, 0.2, -depth / 2 + 0.09]}
        color={shade(PALETTE.iron, 0.08)}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].map((sx) => (
        <Box
          key={`arm-${sx}`}
          size={[0.02, 0.02, 0.14]}
          position={[sx * (width / 2 - 0.08), standTop - 0.06, depth / 2 - 0.02]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Cylinder
        position={[0, standTop - 0.06, depth / 2 + 0.045]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.014}
        height={width - 0.1}
        segments={8}
        color={shade(CHROME, -0.1)}
        finish="iron"
        castShadow={false}
      />
      {detail === 'high' ? (
        <group position={[width * 0.14, standTop - 0.06, depth / 2 + 0.045]}>
          <DrapedCloth
            width={0.26}
            drop={0.3}
            color={shade(PALETTE.linen, -0.04)}
            lean={0.09}
            sag={0.05}
            detail={detail}
          />
        </group>
      ) : null}

      {/* Pillar tap: base, riser, gooseneck arc, aerator and cross-head handles. */}
      <group position={[0, height, -depth / 2 + 0.05]}>
        <Cylinder
          position={[0, 0.02, 0]}
          radiusTop={0.048}
          radiusBottom={0.055}
          height={0.04}
          segments={12}
          color={CHROME}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.15, 0]}
          radiusTop={0.021}
          height={0.24}
          segments={10}
          color={CHROME}
          finish="brass"
        />
        <mesh
          scale={0.07}
          geometry={unitTorus(0.02 / 0.07, 6, 14, Math.PI)}
          position={[0, 0.27, 0.07]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        >
          <Surface color={CHROME} finish="brass" />
        </mesh>
        <Cylinder
          position={[0, 0.235, 0.14]}
          radiusTop={0.021}
          height={0.07}
          segments={10}
          color={CHROME}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.198, 0.14]}
          radiusTop={0.026}
          radiusBottom={0.023}
          height={0.018}
          segments={10}
          color={shade(CHROME, -0.16)}
          finish="iron"
          castShadow={false}
        />
        {detail === 'high'
          ? [-1, 1].map((sx) => (
              <group key={sx} position={[sx * 0.095, 0.05, 0]}>
                <Cylinder
                  position={[0, 0, 0]}
                  radiusTop={0.019}
                  radiusBottom={0.024}
                  height={0.07}
                  segments={8}
                  color={CHROME}
                  finish="brass"
                  castShadow={false}
                />
                <Box
                  size={[0.075, 0.012, 0.014]}
                  position={[0, 0.04, 0]}
                  color={CHROME}
                  finish="brass"
                  castShadow={false}
                />
                <Box
                  size={[0.014, 0.012, 0.075]}
                  position={[0, 0.04, 0]}
                  color={CHROME}
                  finish="brass"
                  castShadow={false}
                />
                <Cylinder
                  position={[0, 0.05, 0]}
                  radiusTop={0.014}
                  height={0.012}
                  segments={8}
                  color={shade(CHROME, 0.14)}
                  finish="brass"
                  castShadow={false}
                />
              </group>
            ))
          : null}
      </group>

      {detail === 'high' ? (
        <>
          <group position={[width / 2 - 0.15, height + 0.012, depth / 2 - 0.2]}>
            <SoftBox
              size={[0.12, 0.018, 0.085]}
              radius={0.008}
              smoothness={2}
              color={CHROME}
              finish="iron"
              castShadow={false}
            />
            <SoftBox
              size={[0.085, 0.035, 0.06]}
              radius={0.016}
              smoothness={2}
              position={[0, 0.024, 0]}
              color={shade(PALETTE.render, 0.16)}
              finish="ceramic"
              castShadow={false}
            />
          </group>
          <group
            position={[-width / 2 + 0.17, height + 0.02, depth / 2 - 0.2]}
            rotation={[0, 0.42, 0]}
          >
            <SoftBox
              size={[0.13, 0.03, 0.06]}
              radius={0.012}
              smoothness={2}
              color={PALETTE.oakPale}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[0.115, 0.022, 0.05]}
              position={[0, -0.025, 0]}
              color={shade(PALETTE.linen, -0.24)}
              finish="fabric"
              castShadow={false}
            />
            {immersive ? (
              <Box
                size={[0.03, 0.014, 0.05]}
                position={[0.08, 0.004, 0]}
                color={shade(PALETTE.oakPale, -0.14)}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        </>
      ) : null}
    </group>
  );
}
