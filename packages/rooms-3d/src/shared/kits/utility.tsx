/**
 * Utility / laundry kit.
 *
 * A tiled working room: a front-loading washer and dryer under a timber
 * worktop, a deep fireclay butler sink on an iron stand, a folding table
 * stacked with folded linen, an A-frame horse hung with draped cloths, shelves
 * of labelled bottles and soap boxes, an ironing board with the iron still
 * standing on it, and an enamel fuse board wired up the wall.
 *
 * At eye height, on the walls the low pieces left blank: a peg rail carrying
 * the apron and the washboard, and the gas meter on its bearer with the copper
 * riser climbing to it off the skirting.
 *
 * Every prop is modelled as the parts a real one has — a machine is a shell, a
 * fascia with dials, a proud porthole door with a chrome bezel and a glass
 * bulge, and feet; a cloth on a rail is a saddle over the rail plus two panels
 * of unequal drop with hems. A single tinted box never reads as the object.
 */

import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../primitives';
import { unitTorus } from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { runAllocator } from '../floorPlan';
import { wallDistance, wallFrame, wallRuns, type Run, type Side } from '../wallPlan';

const ENAMEL = shade(PALETTE.trim, 0.02);
const CHROME = PALETTE.steel;
const PAPER = shade(PALETTE.linen, 0.08);

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.7;

/** Distance from the room centre to the finished face of a wall. */

/**
 * A second station out towards one end of a run a main piece already sits on.
 *
 * Returns null when the run is too short to hold both without them touching or
 * without spilling into the corner, so a tight room is dressed exactly as it
 * was and only the extra wall length a bigger bay buys gets used.
 */
function flank(run: Run, mainHalf: number, itemHalf: number, dir: 1 | -1): number | null {
  const limit = run.length / 2 - 0.16 - itemHalf;
  if (limit < mainHalf + itemHalf + 0.06) return null;
  return run.center + dir * limit;
}

/**
 * A cloth thrown over a rail. The saddle over the rail plus two panels of
 * unequal drop is what makes it read as folded fabric rather than a plane.
 */
function DrapedCloth({
  width,
  drop,
  color,
  lean = 0.07,
  sag = 0,
  rail = 0.019,
  detail,
}: {
  width: number;
  drop: number;
  color: string;
  lean?: number;
  sag?: number;
  rail?: number;
  detail: RoomDetail;
}) {
  const hem = shade(color, -0.18);
  return (
    <group>
      <Cylinder
        position={[0, 0.006, 0]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={rail}
        height={width}
        segments={8}
        color={shade(color, 0.06)}
        finish="fabric"
        castShadow={false}
      />
      <group position={[0, 0.004, rail]} rotation={[-lean, 0, sag]}>
        <Box
          size={[width, drop, 0.014]}
          position={[0, -drop / 2, 0]}
          color={color}
          finish="fabric"
        />
        {detail === 'high' ? (
          <Box
            size={[width * 0.99, 0.035, 0.019]}
            position={[0, -drop + 0.018, 0]}
            color={hem}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
      <group position={[0, 0.004, -rail]} rotation={[lean * 0.7, 0, -sag * 0.6]}>
        <Box
          size={[width * 0.97, drop * 0.78, 0.014]}
          position={[0, -drop * 0.39, 0]}
          color={shade(color, -0.08)}
          finish="fabric"
        />
        {detail === 'high' ? (
          <Box
            size={[width * 0.95, 0.03, 0.019]}
            position={[0, -drop * 0.78 + 0.015, 0]}
            color={hem}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * A folded cloth: the slab, the crisp rounded fold spine on one edge and the
 * paler open leaves on the other. The spine is the cue that says "folded".
 */
function FoldedCloth({
  position,
  rotation = [0, 0, 0],
  width,
  depth,
  height,
  color,
  detail,
}: {
  position: Vec3;
  rotation?: Vec3;
  width: number;
  depth: number;
  height: number;
  color: string;
  detail: RoomDetail;
}) {
  return (
    <group position={position} rotation={rotation}>
      <SoftBox
        size={[width, height, depth]}
        radius={Math.min(0.018, height / 2.3)}
        smoothness={2}
        color={color}
        finish="fabric"
      />
      <SoftBox
        size={[width * 0.98, height * 0.96, 0.022]}
        radius={Math.min(0.01, height / 2.3)}
        smoothness={2}
        position={[0, 0, depth / 2 - 0.006]}
        color={shade(color, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[width * 0.94, height * 0.44, 0.014]}
          position={[0, 0, -depth / 2 + 0.005]}
          color={shade(color, 0.16)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Front-loading machine: enamel shell with a lid seam, a recessed fascia with
 * a programme dial and a lit display, a detergent drawer, and a porthole door
 * standing proud of the front with a chrome bezel and a bulged glass port.
 */
function Machine({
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
function SoapBox({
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
function WallShelf({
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
function ButlerSink({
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

/** Trestle-legged folding table stacked with folded linen. */
function FoldingTable({
  width,
  accent,
  seed,
  detail,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: RoomDetail;
}) {
  const height = 0.76;
  const depth = 0.52;
  const stacks = detail === 'low' ? 1 : 2;
  const perStack = detail === 'low' ? 2 : 4;
  return (
    <group>
      <SoftBox
        size={[width, 0.038, depth]}
        radius={0.012}
        smoothness={2}
        position={[0, height, 0]}
        color={PALETTE.oakPale}
        finish="polishedTimber"
      />
      <Box
        size={[width - 0.08, 0.05, 0.05]}
        position={[0, height - 0.042, -depth / 2 + 0.06]}
        color={shade(PALETTE.oakPale, -0.16)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width - 0.08, 0.04, 0.04]}
        position={[0, height - 0.038, depth / 2 - 0.05]}
        color={shade(PALETTE.oakPale, -0.16)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (width / 2 - 0.16), 0, 0]}>
          <Box
            size={[0.05, height, 0.05]}
            position={[0, height / 2, -0.14]}
            rotation={[-0.22, 0, 0]}
            color={PALETTE.walnut}
            finish="timber"
          />
          <Box
            size={[0.05, height, 0.05]}
            position={[0, height / 2, 0.14]}
            rotation={[0.22, 0, 0]}
            color={PALETTE.walnut}
            finish="timber"
          />
          <Box
            size={[0.04, 0.04, 0.32]}
            position={[0, height * 0.4, 0]}
            color={shade(PALETTE.walnut, -0.12)}
            finish="timber"
            castShadow={false}
          />
        </group>
      ))}
      {detail === 'high' ? (
        <Cylinder
          position={[0, height * 0.4, 0]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.016}
          height={width - 0.34}
          segments={8}
          color={shade(PALETTE.walnut, -0.18)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: stacks }, (_, stack) => (
        <group
          key={stack}
          position={[
            (stack - (stacks - 1) / 2) * Math.min(0.44, width / 2),
            height + 0.019,
            seededRange(seed, stack, -0.05, 0.05),
          ]}
        >
          {Array.from({ length: perStack }, (_, index) => (
            <FoldedCloth
              key={index}
              position={[
                seededRange(seed, stack * 5 + index, -0.018, 0.018),
                0.026 + index * 0.05,
                seededRange(seed, stack * 5 + index + 31, -0.014, 0.014),
              ]}
              rotation={[0, seededRange(seed, stack * 5 + index + 2, -0.11, 0.11), 0]}
              width={0.3}
              depth={0.23}
              height={0.048}
              color={index === 1 ? shade(accent, 0.18) : shade(PALETTE.linen, index * -0.045)}
              detail={detail}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Woven laundry basket, heaped with linen and a cloth spilling over the rim. */
function LaundryBasket({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const weave = shade(PALETTE.oakPale, -0.04);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, 0.22, 0]}
        radiusTop={0.25}
        radiusBottom={0.2}
        height={0.44}
        segments={14}
        color={weave}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.012, 0]}
        radiusTop={0.205}
        radiusBottom={0.195}
        height={0.025}
        segments={14}
        color={shade(weave, -0.26)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high'
        ? [0.08, 0.22, 0.36].map((y) => (
            <Cylinder
              key={y}
              position={[0, y, 0]}
              radiusTop={0.253}
              radiusBottom={0.248}
              height={0.03}
              segments={14}
              color={shade(weave, -0.16)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      <mesh
        scale={0.25}
        geometry={unitTorus(0.022 / 0.25, 6, 18)}
        position={[0, 0.44, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(weave, -0.24)} finish="fabric" />
      </mesh>
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={`lug-${sx}`}
              size={[0.05, 0.045, 0.03]}
              position={[sx * 0.245, 0.36, 0]}
              color={shade(weave, -0.3)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      <Sphere
        position={[0, 0.45, 0]}
        radius={0.2}
        segments={12}
        scale={[1, 0.5, 1]}
        color={PALETTE.linen}
        finish="fabric"
      />
      {detail === 'high' ? (
        <>
          <Sphere
            position={[0.08, 0.52, -0.04]}
            radius={0.11}
            segments={10}
            scale={[1, 0.6, 1]}
            color={shade(PALETTE.linen, -0.1)}
            finish="fabric"
          />
          <group position={[-0.12, 0.44, 0.14]} rotation={[0, 0.5, 0]}>
            <DrapedCloth
              width={0.16}
              drop={0.2}
              color={shade(PALETTE.linen, -0.14)}
              lean={0.16}
              sag={0.12}
              rail={0.026}
              detail={detail}
            />
          </group>
        </>
      ) : null}
    </group>
  );
}

/** A-frame clothes horse hung with draped cloths. */
function DryingRack({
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
  const height = 1.04;
  const rails = detail === 'low' ? 2 : 4;
  const cloths = detail === 'low' ? 2 : 4;
  const splay = 0.14;
  const railY = (index: number) =>
    height - 0.05 - index * ((height - 0.22) / Math.max(1, rails - 1));
  const railZ = (sz: number, y: number) => sz * (0.16 - (y - height / 2) * Math.sin(splay));

  return (
    <group>
      {[-1, 1].map((sz) => (
        <group key={sz}>
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <Box
                size={[0.04, height, 0.04]}
                position={[sx * (width / 2 - 0.03), height / 2, sz * 0.16]}
                rotation={[sz * -splay, 0, 0]}
                color={PALETTE.oakLight}
                finish="timber"
              />
              {detail === 'high' ? (
                <Box
                  size={[0.055, 0.02, 0.06]}
                  position={[
                    sx * (width / 2 - 0.03),
                    0.01,
                    sz * (0.16 + (height / 2) * Math.sin(splay)),
                  ]}
                  color={shade(PALETTE.oakLight, -0.26)}
                  finish="timber"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))}
          {Array.from({ length: rails }, (_, index) => {
            const y = railY(index);
            return (
              <Cylinder
                key={index}
                position={[0, y, railZ(sz, y)]}
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.013}
                height={width - 0.06}
                segments={8}
                color={shade(PALETTE.oakLight, -0.08)}
                finish="timber"
                castShadow={false}
              />
            );
          })}
        </group>
      ))}
      {Array.from({ length: cloths }, (_, index) => {
        const sz = index % 2 === 0 ? 1 : -1;
        const railIndex = index % 2 === 0 ? 0 : Math.min(1, rails - 1);
        const y = railY(railIndex);
        const span = Math.min(0.3, (width - 0.14) / Math.max(1, cloths / 2 + 0.2));
        const lane = Math.floor(index / 2);
        const lanes = Math.max(1, Math.ceil(cloths / 2));
        const x = -width / 2 + 0.08 + ((lane + 0.5) * (width - 0.16)) / lanes;
        return (
          <group key={index} position={[x, y, railZ(sz, y)]}>
            <DrapedCloth
              width={span}
              drop={seededRange(seed, index * 16, 0.34, 0.56)}
              color={
                index === 1
                  ? shade(accent, 0.14)
                  : shade(PALETTE.linen, seededRange(seed, index * 16 + 1, -0.14, 0.06))
              }
              lean={seededRange(seed, index * 16 + 2, 0.05, 0.11)}
              sag={seededRange(seed, index * 16 + 3, -0.07, 0.07)}
              detail={detail}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Ironing board under a linen cover, with the iron standing on its heel. */
function IroningBoard({
  length,
  accent,
  detail,
}: {
  length: number;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 0.82;
  const width = 0.34;
  const cover = shade(PALETTE.linen, 0.03);
  return (
    <group>
      <SoftBox
        size={[length, 0.035, width]}
        radius={0.014}
        smoothness={2}
        position={[0, height, 0]}
        color={cover}
        finish="fabric"
      />
      <Cylinder
        position={[-length / 2, height, 0]}
        radiusTop={width / 2}
        height={0.035}
        segments={14}
        color={cover}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[length * 0.98, 0.014, width + 0.014]}
            position={[0, height - 0.02, 0]}
            color={shade(cover, -0.2)}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[-length / 2, height - 0.02, 0]}
            radiusTop={width / 2 + 0.007}
            height={0.014}
            segments={14}
            color={shade(cover, -0.2)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      <Box
        size={[length * 0.86, 0.02, width - 0.06]}
        position={[0, height - 0.032, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`leg-${sx}-${sz}`}
            size={[0.035, height, 0.035]}
            position={[sx * length * 0.16, height / 2 - 0.008, sz * (width / 2 - 0.06)]}
            rotation={[0, 0, sx * -0.22]}
            color={sx < 0 ? PALETTE.steel : shade(PALETTE.steel, -0.1)}
            finish="iron"
          />
        )),
      )}
      <Cylinder
        position={[0, height * 0.48, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.012}
        height={width - 0.1}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />

      {/* The iron: pointed soleplate, body, arched handle, heel rest, dial. */}
      <group position={[length / 2 - 0.2, height + 0.026, 0]} rotation={[0, 0.18, 0]}>
        <Box
          size={[0.16, 0.016, 0.1]}
          position={[0, 0, 0]}
          color={shade(CHROME, 0.1)}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.07, 0.016, 0.07]}
          position={[0.1, 0, 0]}
          rotation={[0, Math.PI / 4, 0]}
          color={shade(CHROME, 0.1)}
          finish="iron"
          castShadow={false}
        />
        <SoftBox
          size={[0.16, 0.055, 0.086]}
          radius={0.02}
          smoothness={2}
          position={[-0.005, 0.04, 0]}
          color={accent}
          finish="paintedTrim"
        />
        {detail === 'high' ? (
          <>
            {[-1, 1].map((sx) => (
              <Box
                key={`post-${sx}`}
                size={[0.02, 0.045, 0.02]}
                position={[sx * 0.055, 0.09, 0]}
                color={shade(accent, -0.34)}
                finish="paintedTrim"
                castShadow={false}
              />
            ))}
            <SoftBox
              size={[0.15, 0.024, 0.03]}
              radius={0.011}
              smoothness={2}
              position={[0, 0.118, 0]}
              color={shade(accent, -0.34)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Cylinder
              position={[-0.075, 0.045, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.02}
              height={0.016}
              segments={10}
              color={CHROME}
              finish="iron"
              castShadow={false}
            />
          </>
        ) : null}
        <Box
          size={[0.03, 0.06, 0.07]}
          position={[-0.086, 0.03, 0]}
          rotation={[0, 0, -0.2]}
          color={shade(PALETTE.iron, 0.1)}
          finish="iron"
          castShadow={false}
        />
      </group>
    </group>
  );
}

/**
 * Tall broom cupboard: plinth, painted carcass, one frame-and-panel door with a
 * porcelain knob, and a mop and bucket parked beside it.
 *
 * This is what a utility room of this size has always been missing — it goes on
 * the length of wall the wider bay freed up beside the machines.
 */
function BroomCupboard({
  accent,
  detail,
  immersive,
}: {
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const width = 0.54;
  const depth = 0.42;
  const height = 1.92;
  const carcase = shade(PALETTE.trim, -0.06);
  const face = depth / 2 + 0.016;

  return (
    <group>
      <Box
        size={[width - 0.03, 0.09, depth - 0.03]}
        position={[0, 0.045, 0]}
        color={shade(carcase, -0.3)}
        finish="paintedTrim"
      />
      <Box
        size={[width, height - 0.16, depth]}
        position={[0, 0.09 + (height - 0.16) / 2, 0]}
        color={carcase}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.04, 0.05, depth + 0.04]}
        position={[0, height - 0.045, 0]}
        color={shade(carcase, -0.14)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[width + 0.06, 0.022, depth + 0.06]}
        position={[0, height - 0.006, 0]}
        color={shade(carcase, 0.08)}
        finish="paintedTrim"
        castShadow={false}
      />

      {/* The door: a slab, two stiles, three rails and a sunk field. */}
      <group position={[0, 0, face]}>
        <Box
          size={[width - 0.03, height - 0.24, 0.026]}
          position={[0, 0.11 + (height - 0.24) / 2, 0]}
          color={shade(carcase, -0.1)}
          finish="paintedTrim"
        />
        {[-1, 1].map((sx) => (
          <Box
            key={`stile-${sx}`}
            size={[0.075, height - 0.26, 0.016]}
            position={[sx * (width / 2 - 0.055), 0.12 + (height - 0.26) / 2, 0.02]}
            color={shade(carcase, 0.06)}
            finish="paintedTrim"
            castShadow={false}
          />
        ))}
        {[0.22, 1.02, 1.78].map((y) => (
          <Box
            key={`rail-${y}`}
            size={[width - 0.18, 0.1, 0.016]}
            position={[0, y, 0.02]}
            color={shade(carcase, 0.06)}
            finish="paintedTrim"
            castShadow={false}
          />
        ))}
        {detail === 'high' ? (
          <>
            <Box
              size={[width - 0.24, 0.66, 0.012]}
              position={[0, 0.62, 0.016]}
              color={shade(carcase, 0.14)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[width - 0.24, 0.62, 0.012]}
              position={[0, 1.4, 0.016]}
              color={shade(carcase, 0.14)}
              finish="paintedTrim"
              castShadow={false}
            />
          </>
        ) : null}
        <Cylinder
          position={[width / 2 - 0.1, 1.06, 0.03]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.016}
          height={0.03}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[width / 2 - 0.1, 1.06, 0.056]}
          radius={0.026}
          segments={8}
          color={ENAMEL}
          finish="ceramic"
          castShadow={false}
        />
        {immersive ? (
          <Box
            size={[0.014, 0.026, 0.006]}
            position={[width / 2 - 0.1, 0.99, 0.032]}
            color={PALETTE.ebony}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Wicker box and folded linen on the cornice — all inside the cupboard's
          own footprint, so its half-width stays the only number the wall
          allocation has to reason about. */}
      {detail === 'high' ? (
        <>
          <Box
            size={[width - 0.1, 0.16, depth - 0.12]}
            position={[0, height + 0.086, -0.01]}
            color={shade(PALETTE.oakPale, -0.06)}
            finish="fabric"
          />
          <Box
            size={[width - 0.06, 0.026, depth - 0.08]}
            position={[0, height + 0.176, -0.01]}
            color={shade(PALETTE.oakPale, -0.2)}
            finish="fabric"
            castShadow={false}
          />
          <FoldedCloth
            position={[0.02, height + 0.213, -0.01]}
            width={width - 0.16}
            depth={depth - 0.18}
            height={0.05}
            color={shade(accent, 0.24)}
            detail={detail}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Where the pegs land on a rail of a given width.
 *
 * Shared by the rail and by everything hung off it, so an apron hangs FROM a
 * peg rather than near one on a rail that turned out to be a different length.
 */
function pegX(width: number, index: number, count: number): number {
  const span = width - 0.22;
  return count <= 1 ? 0 : -span / 2 + (span / (count - 1)) * index;
}

/** Three pegs carries an apron and a board with one left over, which is what
 *  makes a rail read as in use rather than as a decoration. */
function pegCount(detail: RoomDetail): number {
  return detail === 'low' ? 2 : 3;
}

/**
 * Peg rail: a board with a moulded cap and turned pegs.
 *
 * The horse, the folding table and the ironing board are all under a metre
 * tall, and above them the wall ran to the cornice with nothing on it — the
 * band a walker at 1.52 m spends most of their time looking straight at. A peg
 * rail is what a working room puts there, and it pays for itself twice by
 * giving the apron somewhere to live.
 */
function PegRail({ width, detail }: { width: number; detail: RoomDetail }) {
  const pegs = pegCount(detail);
  return (
    <group>
      <Box size={[width, 0.15, 0.024]} color={PALETTE.oakLight} finish="polishedTimber" />
      {/* Cap proud of the board on its top and its face, so the rail catches an
          edge of light rather than dying flat into the tile behind it. */}
      <Box
        size={[width, 0.028, 0.05]}
        position={[0, 0.089, 0.014]}
        color={shade(PALETTE.oakLight, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      {Array.from({ length: pegs }, (_, index) => (
        <group key={index} position={[pegX(width, index, pegs), -0.014, 0]}>
          <Cylinder
            position={[0, 0, 0.056]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.012}
            radiusBottom={0.019}
            height={0.1}
            segments={8}
            color={PALETTE.oak}
            finish="polishedTimber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Sphere
              position={[0, 0, 0.112]}
              radius={0.019}
              segments={8}
              color={shade(PALETTE.oak, 0.1)}
              finish="polishedTimber"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

/**
 * A pinafore left on a peg: neck loop, bib, waistband, skirt and two ties.
 *
 * The ties are cut to different lengths because nobody straightens them before
 * hanging it up, and that one asymmetry is most of what says somebody works in
 * this room.
 */
function Apron({ color, detail }: { color: string; detail: RoomDetail }) {
  const band = shade(color, -0.16);
  return (
    <group>
      {detail === 'high' ? (
        <Box
          size={[0.028, 0.13, 0.012]}
          position={[0, -0.062, 0.006]}
          rotation={[0, 0, 0.14]}
          color={band}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      <Box size={[0.2, 0.26, 0.014]} position={[0, -0.25, -0.004]} color={color} finish="fabric" />
      {detail === 'high' ? (
        <Box
          size={[0.29, 0.045, 0.02]}
          position={[0, -0.396, -0.002]}
          color={band}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.33, 0.34, 0.016]}
        position={[0.008, -0.585, -0.012]}
        color={shade(color, 0.06)}
        finish="fabric"
      />
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={sx}
              size={[0.024, sx < 0 ? 0.19 : 0.27, 0.01]}
              position={[sx * 0.16, -0.4 - (sx < 0 ? 0.095 : 0.135), 0.004]}
              rotation={[0, 0, sx * -0.16]}
              color={band}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/**
 * A washboard on the far peg: two stiles, a crown to hang it by, the ribbed
 * zinc field between them, and the soap ledge at the foot with the bar still on
 * it, worn down to a curve.
 *
 * It hangs rather than stands because the tub it belongs in went away with the
 * machines — and hung is what puts it at 1.2 m, close enough that the ribs are
 * worth walking up to.
 */
function Washboard({ detail, immersive }: { detail: RoomDetail; immersive: boolean }) {
  const timber = PALETTE.walnut;
  const width = 0.28;
  const ribs = 4;
  const fieldTop = -0.12;
  const fieldHeight = 0.25;
  return (
    <group>
      <Box size={[width, 0.075, 0.026]} position={[0, -0.052, 0]} color={timber} finish="timber" />
      {[-1, 1].map((sx) => (
        <Box
          key={sx}
          size={[0.03, 0.4, 0.028]}
          position={[sx * (width / 2 - 0.015), -0.27, 0]}
          color={shade(timber, 0.08)}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[width - 0.06, fieldHeight, 0.014]}
        position={[0, fieldTop - fieldHeight / 2, 0.004]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {immersive
        ? Array.from({ length: ribs }, (_, index) => (
            <Cylinder
              key={index}
              position={[0, fieldTop - 0.03 - (index * (fieldHeight - 0.06)) / (ribs - 1), 0.014]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.008}
              height={width - 0.07}
              segments={6}
              color={shade(PALETTE.steel, 0.12)}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      <Box
        size={[width, 0.05, 0.055]}
        position={[0, -0.44, 0.02]}
        color={timber}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <SoftBox
          size={[0.085, 0.032, 0.05]}
          radius={0.014}
          smoothness={2}
          position={[-0.028, -0.399, 0.026]}
          color={shade(PALETTE.render, 0.18)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Enamel fuse board: back box, hinged cover, brass switch dollies, conduit. */
function FuseBoard({ detail, immersive }: { detail: RoomDetail; immersive: boolean }) {
  const switches = detail === 'low' ? 3 : 5;
  const enamel = shade(PALETTE.iron, 0.26);
  return (
    <group>
      <Box size={[0.52, 0.3, 0.09]} color={enamel} finish="paintedTrim" />
      <Box
        size={[0.48, 0.26, 0.02]}
        position={[0, 0, 0.052]}
        color={shade(enamel, 0.1)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[0.44, 0.09, 0.016]}
        position={[0, -0.045, 0.064]}
        color={PALETTE.ebony}
        finish="paintedTrim"
        castShadow={false}
      />
      {Array.from({ length: switches }, (_, index) => {
        const x = -0.18 + (index * 0.36) / Math.max(1, switches - 1);
        const up = index % 2 === 0;
        return (
          <group key={index} position={[x, 0.045, 0.062]}>
            <Cylinder
              position={[0, 0, 0.008]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.017}
              height={0.014}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.016, 0.045, 0.018]}
              position={[0, up ? 0.02 : -0.018, 0.018]}
              rotation={[up ? 0.35 : -0.35, 0, 0]}
              color={index % 3 === 0 ? PALETTE.ember : PALETTE.trim}
              finish="paintedTrim"
              castShadow={false}
            />
          </group>
        );
      })}
      {detail === 'high' ? (
        <>
          <Box
            size={[0.2, 0.045, 0.012]}
            position={[0, 0.115, 0.062]}
            color={PAPER}
            finish="fabric"
            castShadow={false}
          />
          {immersive ? (
            <Box
              size={[0.15, 0.008, 0.006]}
              position={[0, 0.115, 0.069]}
              color={shade(PALETTE.iron, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
          {[-1, 1].map((sy) => (
            <Box
              key={`hinge-${sy}`}
              size={[0.03, 0.026, 0.02]}
              position={[-0.245, sy * 0.09, 0.05]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
      <Cylinder
        position={[0.2, 0.42, 0.02]}
        radiusTop={0.018}
        height={0.55}
        segments={8}
        color={shade(PALETTE.steel, -0.2)}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0.2, 0.17, 0.02]}
        radiusTop={0.026}
        radiusBottom={0.023}
        height={0.05}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[0.05, 0.016, 0.05]}
          position={[0.2, 0.6, 0.014]}
          color={shade(PALETTE.iron, 0.1)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * The gas meter and its rising main: a tinned case on a stained bearer, the
 * index plate across its face, and a copper riser off the skirting through a
 * brass cock into the inlet union.
 *
 * A service is the honest thing to hang on the one wall the kit only ever
 * dressed at floor level — a utility room is where the house's pipework comes
 * indoors. The riser is what earns it: it draws a line from the skirting to
 * chest height, so the wall has something on it at every height a walker looks.
 */
function GasMeter({
  drop,
  detail,
  immersive,
}: {
  drop: number;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const copper = shade(PALETTE.brassDark, -0.1);
  const tin = shade(PALETTE.iron, 0.14);
  const inletX = -0.13;
  // Pipes run this close to the wall so the drying horse and the ironing board,
  // which stand 0.13 out from it, always pass in front of them.
  const pipeZ = 0.075;
  const unionFoot = -0.185;
  return (
    <group>
      <Box
        size={[0.46, 0.4, 0.03]}
        position={[0, 0, 0.015]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <SoftBox
        size={[0.36, 0.28, 0.16]}
        radius={0.02}
        smoothness={2}
        position={[0, 0.012, 0.11]}
        color={tin}
        finish="iron"
      />
      {detail === 'high' ? (
        <Box
          size={[0.25, 0.13, 0.012]}
          position={[0, 0.05, 0.186]}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.21, 0.09, 0.012]}
        position={[0, 0.05, 0.192]}
        color={PALETTE.ebony}
        finish="glass"
        castShadow={false}
      />
      {immersive
        ? [-0.055, 0, 0.055].map((dx) => (
            <Box
              key={dx}
              size={[0.045, 0.05, 0.008]}
              position={[dx, 0.05, 0.199]}
              color={PAPER}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}

      {/* Inlet and outlet unions, tucked up under the case where the pipes take
          their turn into the wall. */}
      <Cylinder
        position={[inletX, -0.15, pipeZ]}
        radiusTop={0.026}
        radiusBottom={0.03}
        height={0.07}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-inletX, -0.15, pipeZ]}
            radiusTop={0.026}
            radiusBottom={0.03}
            height={0.07}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[-inletX, unionFoot, pipeZ / 2]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.021}
            height={pipeZ}
            segments={8}
            color={copper}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}

      <Cylinder
        position={[inletX, (unionFoot - drop) / 2, pipeZ]}
        radiusTop={0.021}
        height={drop + unionFoot}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[inletX, -drop, pipeZ]}
        radius={0.028}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[inletX, -drop, pipeZ / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.021}
        height={pipeZ}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[inletX, -0.42, pipeZ]}
            radiusTop={0.036}
            radiusBottom={0.032}
            height={0.08}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          {/* Lever across the cock, left square to the pipe: the gas is on. */}
          <Box
            size={[0.11, 0.018, 0.028]}
            position={[inletX, -0.42, pipeZ + 0.043]}
            rotation={[0, 0, 0.28]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
      {immersive ? (
        <Sphere
          position={[inletX + 0.03, unionFoot - 0.03, pipeZ + 0.02]}
          radius={0.013}
          segments={6}
          scale={[1, 0.6, 1]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Enamel bulkhead lamp behind a wire guard — the room's single light. */
function BulkheadLamp({ cast, detail }: { cast: boolean; detail: RoomDetail }) {
  return (
    <group>
      <Box size={[0.17, 0.17, 0.06]} color={PALETTE.iron} finish="iron" castShadow={false} />
      <Cylinder
        position={[0, 0, 0.05]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.15}
        radiusBottom={0.12}
        height={0.04}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0, 0.13]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.12}
        radiusBottom={0.15}
        height={0.14}
        segments={14}
        color={ENAMEL}
        finish="ceramic"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.7}
      />
      <Sphere
        position={[0, 0, 0.11]}
        radius={0.07}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2}
        finish="ceramic"
        castShadow={false}
      />
      <mesh
        scale={0.1}
        geometry={unitTorus(0.008 / 0.1, 5, 14)}
        position={[0, 0, 0.215]}
        castShadow={false}
      >
        <Surface color={shade(PALETTE.iron, 0.14)} finish="iron" />
      </mesh>
      {detail === 'high'
        ? [0, 1, 2].map((index) => (
            <Box
              key={index}
              size={[0.013, 0.26, 0.013]}
              position={[0, 0, 0.212]}
              rotation={[0, 0, (index * Math.PI) / 3]}
              color={shade(PALETTE.iron, 0.14)}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      {cast ? (
        <pointLight
          position={[0, 0, 0.3]}
          color={PALETTE.lampWarm}
          intensity={1.3}
          distance={3.8}
          decay={2}
        />
      ) : null}
    </group>
  );
}

/** Finished worktop height over the machines. */
const WORKTOP = 0.915;

/**
 * Board height of the peg rail. Set so what hangs on it meets a 1.52 m eye, and
 * so the apron's hem finishes above the linen stacked on the folding table.
 */
const PEG_RAIL = 1.62;

/** Centre of the meter case — chest height, which is where a meter is read. */
const METER = 1.34;

/** Height the riser turns into the wall: clear of the 0.14 m skirting. */
const RISER_FOOT = 0.24;

const surfaces: RoomSurfaces = {
  floor: 'tile',
  wall: shade(PALETTE.plasterCool, 0.05),
  wainscot: shade(PALETTE.glassCool, -0.02),
  ceiling: PALETTE.trim,
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const runs = wallRuns(room, 0.95, 0.66);
  const { take } = runAllocator(room, runs, { preferFreshSides: true });

  const machineRun = take(1.34, 0.7) ?? take(0.66, 0.4);
  const sinkRun = take(0.86, 0.45);
  const tableRun = take(0.8, 0.45);
  const rackRun = take(0.72, 0.4);
  const boardRun = take(0.7, 0.4);
  const stacked = !machineRun || machineRun.length < 1.34;

  /** True when a shelf of this width would cut across a window opening. */
  const windowClash = (side: Side, center: number, width: number): boolean =>
    room.windows.some(
      (slot) => slot.side === side && Math.abs(slot.offset - center) < (slot.width + width) / 2,
    );

  const tallRuns = wallRuns(room, 1.9, 0.5).filter((run) => !run.open);
  const boardWall =
    tallRuns.find((run) => run.side !== machineRun?.side && run.side !== sinkRun?.side) ??
    tallRuns[0];
  // Kept off the machine wall where it can, so it never lands on top of the
  // broom cupboard now standing at the end of that run.
  const lampWall =
    tallRuns.find((run) => run !== boardWall && run.side !== machineRun?.side) ??
    tallRuns.find((run) => run !== boardWall) ??
    boardWall;

  const machineWidth = 0.6;
  const worktop = machineRun ? Math.min(machineRun.length - 0.06, 1.42) : 1.42;

  // The wall length a 3.7 m bay adds beside the machines, spent on the piece the
  // room never had room for. It always takes the end AWAY from the fuse board,
  // which is wired to the +x end of its own run.
  const cupboardX = machineRun && !stacked ? flank(machineRun, worktop / 2, 0.3, -1) : null;
  // The shelf over the machines spans its run, but never far enough to reach
  // over the cupboard now standing at the end of it.
  const machineShelf = machineRun
    ? Math.min(
        machineRun.length - 0.1,
        1.5,
        cupboardX === null
          ? Number.POSITIVE_INFINITY
          : (Math.abs(cupboardX - machineRun.center) - 0.36) * 2,
      )
    : 0;

  // The fuse board is wired to a fixed point on its own run, and it is the only
  // fitting already standing in the band the wall pieces below want. Naming its
  // x here is what lets them step round it instead of hanging across it.
  const fuseX = boardWall
    ? boardWall.center + (boardWall.length > 1.1 ? boardWall.length / 2 - 0.36 : 0)
    : 0;
  const clearOfFuse = (run: Run, half: number): boolean =>
    !boardWall || run.side !== boardWall.side || Math.abs(run.center - fuseX) > half + 0.32;

  // The horse, the folding table and the ironing board are all under a metre
  // tall, so their walls run blank from the skirting to the cornice — and at a
  // 1.52 m eye that blank IS the wall. The peg rail takes the first run long
  // enough to carry an apron; the meter takes another, never the table's, whose
  // top the riser would run straight through.
  const blankRuns = [tableRun, rackRun, boardRun].filter((run): run is Run => run !== undefined);
  const railRun = blankRuns.find((run) => run.length >= 0.8 && clearOfFuse(run, 0.44));
  const railWidth = railRun ? Math.min(railRun.length - 0.18, 0.96) : 0;
  const railPegs = pegCount(detail);
  const meterRun = blankRuns.find(
    (run) => run !== railRun && run !== tableRun && run.length >= 0.62 && clearOfFuse(run, 0.26),
  );

  const sinkShelf = sinkRun ? Math.min(sinkRun.length - 0.08, 1.6) : 0;
  const splashback = sinkRun ? Math.min(sinkRun.length - 0.04, 1.3) : 0;

  // Baskets stand in front of the folding table, spread across its width rather
  // than both landing on its centre line.
  const tableWidth = tableRun ? Math.min(1.2, tableRun.length - 0.06) : 0;
  const basketStandoff = tableRun
    ? Math.min(0.72, Math.max(0.5, wallDistance(room, tableRun.side) - ANCHOR_HALF - 0.3))
    : 0.68;

  return (
    <group>
      {machineRun ? (
        <group
          position={wallFrame(room, machineRun.side).position}
          rotation={[0, wallFrame(room, machineRun.side).rotationY, 0]}
        >
          <group position={[machineRun.center, 0, 0.36]}>
            {stacked ? (
              <>
                <Machine
                  position={[0, 0, 0]}
                  accent={accent}
                  drum={PALETTE.ebony}
                  detail={detail}
                />
                <group position={[0, 0.87, 0]}>
                  <Machine
                    position={[0, 0, 0]}
                    accent={shade(accent, -0.2)}
                    drum={shade(PALETTE.iron, -0.1)}
                    detail={detail}
                  />
                </group>
              </>
            ) : (
              <>
                <Machine
                  position={[-machineWidth / 2 - 0.03, 0, 0]}
                  accent={accent}
                  drum={PALETTE.ebony}
                  detail={detail}
                />
                <Machine
                  position={[machineWidth / 2 + 0.03, 0, 0]}
                  accent={shade(accent, -0.2)}
                  drum={shade(PALETTE.iron, -0.1)}
                  detail={detail}
                />
                <SoftBox
                  size={[worktop, 0.045, 0.66]}
                  radius={0.014}
                  smoothness={2}
                  position={[0, WORKTOP - 0.0225, 0.02]}
                  color={PALETTE.oak}
                  finish="polishedTimber"
                />
                <Box
                  size={[worktop, 0.03, 0.024]}
                  position={[0, WORKTOP - 0.026, 0.348]}
                  color={shade(PALETTE.oak, -0.18)}
                  finish="timber"
                  castShadow={false}
                />
                {detail === 'high' ? (
                  <>
                    <SoapBox
                      position={[-0.52, WORKTOP, -0.08]}
                      rotationY={0.22}
                      width={0.19}
                      color={shade(PALETTE.render, -0.03)}
                      accent={accent}
                      detail={detail}
                    />
                    {[0, 1, 2].map((index) => (
                      <FoldedCloth
                        key={index}
                        position={[0.44 + index * 0.006, WORKTOP + 0.026 + index * 0.05, 0.02]}
                        rotation={[0, seededRange(seed, index + 41, -0.14, 0.14), 0]}
                        width={0.3}
                        depth={0.23}
                        height={0.048}
                        color={shade(PALETTE.linen, index * -0.05)}
                        detail={detail}
                      />
                    ))}
                  </>
                ) : null}
              </>
            )}
          </group>
          {!stacked &&
          detail !== 'low' &&
          machineShelf > 0.5 &&
          !windowClash(machineRun.side, machineRun.center, machineShelf) ? (
            <group position={[machineRun.center, 1.62, 0.14]}>
              <WallShelf
                width={machineShelf}
                seed={`${seed}-shelf-a`}
                accent={accent}
                detail={detail}
              />
            </group>
          ) : null}
          {cupboardX !== null && detail !== 'low' ? (
            <group position={[cupboardX, 0, 0.24]}>
              <BroomCupboard accent={accent} detail={detail} immersive={immersive} />
            </group>
          ) : null}
        </group>
      ) : null}

      {sinkRun ? (
        <group
          position={wallFrame(room, sinkRun.side).position}
          rotation={[0, wallFrame(room, sinkRun.side).rotationY, 0]}
        >
          <group position={[sinkRun.center, 0, 0.32]}>
            <ButlerSink
              width={Math.min(0.86, sinkRun.length - 0.06)}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {/* Shelf and splashback are wall FINISHES, not objects: they run the
              length of their pocket instead of stopping at a fixed 1.1 m and
              leaving tiled wall showing at each end. */}
          {!windowClash(sinkRun.side, sinkRun.center, sinkShelf) ? (
            <group position={[sinkRun.center, 1.5, 0.14]}>
              <WallShelf
                width={sinkShelf}
                seed={`${seed}-shelf-b`}
                accent={accent}
                detail={detail}
              />
            </group>
          ) : null}
          {detail === 'high' && !windowClash(sinkRun.side, sinkRun.center, splashback) ? (
            <>
              <Box
                size={[splashback, 0.5, 0.02]}
                position={[sinkRun.center, 1.14, 0.012]}
                color={shade(PALETTE.glassCool, 0.16)}
                finish="ceramic"
                castShadow={false}
              />
              <Box
                size={[splashback, 0.022, 0.035]}
                position={[sinkRun.center, 1.4, 0.018]}
                color={shade(PALETTE.glassCool, -0.12)}
                finish="ceramic"
                castShadow={false}
              />
            </>
          ) : null}
        </group>
      ) : null}

      {tableRun ? (
        <group
          position={wallFrame(room, tableRun.side).position}
          rotation={[0, wallFrame(room, tableRun.side).rotationY, 0]}
        >
          <group position={[tableRun.center, 0, 0.34]}>
            <FoldingTable
              width={tableWidth}
              accent={accent}
              seed={`${seed}-table`}
              detail={detail}
            />
          </group>
          <LaundryBasket
            position={[
              tableRun.center - (tableWidth > 0.9 ? tableWidth * 0.28 : 0),
              0,
              basketStandoff,
            ]}
            rotationY={seededRange(seed, 17, -0.5, 0.5)}
            detail={detail}
          />
          {/* Second basket — one to wash, one to fold — spread across the table
              rather than stacked on the same spot. */}
          {tableWidth > 0.9 && detail !== 'low' ? (
            <LaundryBasket
              position={[tableRun.center + tableWidth * 0.28, 0, basketStandoff - 0.05]}
              rotationY={seededRange(seed, 19, -0.5, 0.5)}
              detail={detail}
            />
          ) : null}
        </group>
      ) : null}

      {rackRun ? (
        <group
          position={wallFrame(room, rackRun.side).position}
          rotation={[0, wallFrame(room, rackRun.side).rotationY, 0]}
        >
          <group position={[rackRun.center, 0, 0.36]}>
            <DryingRack
              width={Math.min(1.32, rackRun.length - 0.06)}
              seed={`${seed}-rack`}
              accent={accent}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {boardRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group
            position={[boardRun.center, 0, 0.34]}
            rotation={[0, seededRange(seed, 23, -0.12, 0.12), 0]}
          >
            <IroningBoard
              length={Math.min(1.34, boardRun.length - 0.06)}
              accent={accent}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {boardWall ? (
        <group
          position={wallFrame(room, boardWall.side).position}
          rotation={[0, wallFrame(room, boardWall.side).rotationY, 0]}
        >
          <group position={[fuseX, 1.72, 0.05]}>
            <FuseBoard detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {lampWall ? (
        <group
          position={wallFrame(room, lampWall.side).position}
          rotation={[0, wallFrame(room, lampWall.side).rotationY, 0]}
        >
          <group
            position={[
              lampWall.center - (lampWall.length > 1.1 ? lampWall.length / 2 - 0.3 : 0),
              2.12,
              0.04,
            ]}
          >
            <BulkheadLamp cast={immersive} detail={detail} />
          </group>
        </group>
      ) : null}

      {railRun ? (
        <group
          position={wallFrame(room, railRun.side).position}
          rotation={[0, wallFrame(room, railRun.side).rotationY, 0]}
        >
          <group position={[railRun.center, PEG_RAIL, 0.02]}>
            <PegRail width={railWidth} detail={detail} />
            {/* Both hang from a peg the rail actually has, so a shorter run
                moves them in with it rather than leaving them in mid-air. */}
            <group
              position={[pegX(railWidth, 0, railPegs), -0.014, 0.092]}
              rotation={[0, seededRange(seed, 53, -0.2, 0.2), 0]}
            >
              <Apron color={shade(accent, 0.22)} detail={detail} />
            </group>
            {detail === 'high' ? (
              <group
                position={[pegX(railWidth, railPegs - 1, railPegs), -0.014, 0.088]}
                rotation={[0, seededRange(seed, 57, -0.14, 0.14), 0]}
              >
                <Washboard detail={detail} immersive={immersive} />
              </group>
            ) : null}
          </group>
        </group>
      ) : null}

      {meterRun ? (
        <group
          position={wallFrame(room, meterRun.side).position}
          rotation={[0, wallFrame(room, meterRun.side).rotationY, 0]}
        >
          <group position={[meterRun.center, METER, 0.008]}>
            <GasMeter drop={METER - RISER_FOOT} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
