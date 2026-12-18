import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, surfaceMaterial, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';

/** High edge of the desk: wrist height for someone standing up to write. */
const LECTERN_TOP = 1.02;

/**
 * Backless viewing bench: timber slats with real gaps on two cross rails,
 * tapered turned legs, an H stretcher, and a leather squab that leaves the
 * slat ends bare.
 */
export function Bench({ length, detail }: { length: number; detail: RoomDetail }) {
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
export function Plinth({
  seed,
  accent,
  detail,
}: {
  seed: string;
  accent: string;
  detail: RoomDetail;
}) {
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
 * The visitors' book, on the desk it lives on: two standards, a stretcher, a
 * raked top with a ledge to stop the book sliding off it, and the book itself
 * left open at the spread the last person to sign it used. The pencil is on a
 * short cord because the room is a public one.
 */
export function Lectern({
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
export function HandLists({ seed, accent }: { seed: string; accent: string }) {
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
export function FloorSculpture({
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
export function SpotTrack({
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
