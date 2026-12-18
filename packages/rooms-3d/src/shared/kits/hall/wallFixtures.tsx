import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';

/**
 * Shelf board height. Low enough that a 1.52 m eye still reads what is set on
 * it, high enough to walk under and to clear the head of anyone on the bench.
 */
export const SHELF = 1.58;

/** Depth of the shelf board — a hat's worth, no more. */
export const SHELF_DEPTH = 0.22;

/** Centre of the key board: dead on the eye line of someone standing at it. */
export const RACK = 1.46;

export function WallClock({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  return (
    <group>
      {/* Case, with a moulded edge standing proud behind the bezel. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.2}
        height={0.07}
        segments={16}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.024]}
        radiusTop={0.212}
        height={0.022}
        segments={16}
        color={shade(PALETTE.walnut, -0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Brass bezel ring. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.042]}
        radiusTop={0.19}
        height={0.024}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Dial, with the chapter ring left proud of the sunk centre. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.05]}
        radiusTop={0.163}
        height={0.012}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.052]}
        radiusTop={0.142}
        height={0.008}
        segments={16}
        color={shade(PALETTE.linen, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
      <Box
        size={[0.016, 0.115, 0.008]}
        position={[0.018, 0.03, 0.06]}
        rotation={[0, 0, -0.55]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.013, 0.075, 0.008]}
        position={[-0.026, -0.012, 0.06]}
        rotation={[0, 0, 1.15]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {immersive ? (
        <Box
          size={[0.006, 0.15, 0.005]}
          position={[-0.03, 0.02, 0.064]}
          rotation={[0, 0, 0.4]}
          color={PALETTE.brick}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <Sphere
        position={[0, 0, 0.066]}
        radius={0.016}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: 12 }, (_, index) => {
            const angle = (index / 12) * Math.PI * 2;
            return (
              <Box
                key={index}
                size={[0.011, index % 3 === 0 ? 0.028 : 0.018, 0.006]}
                position={[Math.sin(angle) * 0.152, Math.cos(angle) * 0.152, 0.057]}
                rotation={[0, 0, -angle]}
                color={PALETTE.ebony}
                finish="iron"
                castShadow={false}
              />
            );
          })
        : null}
      {immersive
        ? [-0.055, 0.055].map((x) => (
            <Cylinder
              key={x}
              rotation={[Math.PI / 2, 0, 0]}
              position={[x, -0.055, 0.058]}
              radiusTop={0.008}
              height={0.004}
              segments={8}
              color={shade(PALETTE.linen, -0.4)}
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
      {/* Glass over the dial. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.062]}
        radiusTop={0.17}
        height={0.006}
        segments={16}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.16}
        depthWrite={false}
        castShadow={false}
      />
    </group>
  );
}

/**
 * Hall shelf: a moulded board on two shaped brackets.
 *
 * The wall the bench stands against carried nothing above knee height, and a
 * walker turning round is looking straight at that elevation. A shelf is what a
 * hall actually puts there — the ledge things land on when your hands are full.
 */
export function HallShelf({ width, detail }: { width: number; detail: 'low' | 'high' }) {
  const bracketX = width / 2 - 0.1;
  return (
    <group>
      <Box
        size={[width, 0.03, SHELF_DEPTH]}
        position={[0, 0, SHELF_DEPTH / 2 - 0.02]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* A nosing under the front edge. From below — which is how anyone in the
          room sees this board — the underside is most of what reads. */}
      <Box
        size={[width, 0.022, 0.034]}
        position={[0, -0.024, SHELF_DEPTH - 0.038]}
        color={shade(PALETTE.walnut, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * bracketX, 0, 0]}>
          {/* Diagonal brace, running from the wall foot up to the board front. */}
          <Box
            size={[0.028, 0.235, 0.03]}
            position={[0, -0.115, 0.085]}
            rotation={[0.7, 0, 0]}
            color={shade(PALETTE.walnut, -0.08)}
            finish="timber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Box
              size={[0.028, 0.19, 0.034]}
              position={[0, -0.113, 0.002]}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

/**
 * The porch lantern, kept on the shelf: a six-sided glazed drum between brass
 * rings under a domed cap, with a candle burning in it. The flame is emissive
 * and nothing more.
 *
 * That used to be stated here as doctrine — "the room takes its light from the
 * shell, never from props" — and it had stopped being true: nine of the twelve
 * kits mount a `<pointLight>` inside a fixture. The real constraint is narrower
 * and is written up on `KitLight` in `kitTypes.ts`: a light count that changes
 * as the camera moves re-resolves every shader program in the scene, so a NEW
 * fixture declares its emitter as data instead of mounting one.
 */
export function Lantern({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  return (
    <group>
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.012, 0]}
          radiusTop={0.062}
          radiusBottom={0.068}
          height={0.024}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
        />
      ) : null}
      <Cylinder
        position={[0, 0.036, 0]}
        radiusTop={0.056}
        radiusBottom={0.059}
        height={0.03}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Six-sided, because a lantern is panes in a frame rather than a tube. */}
      <Cylinder
        position={[0, 0.131, 0]}
        radiusTop={0.052}
        height={0.16}
        segments={6}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.26}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.086, 0]}
        radiusTop={0.012}
        radiusBottom={0.014}
        height={0.08}
        segments={8}
        color={shade(PALETTE.linen, -0.06)}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, 0.14, 0]}
        radius={0.017}
        segments={8}
        scale={[0.72, 1.5, 0.72]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.1}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.216, 0]}
          radiusTop={0.058}
          radiusBottom={0.055}
          height={0.014}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        position={[0, 0.247, 0]}
        radiusTop={0.018}
        radiusBottom={0.056}
        height={0.05}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      {immersive ? (
        <Sphere
          position={[0, 0.283, 0]}
          radius={0.015}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** A felt hat set down crown-up: brim, tapered crown, ribbon band proud of it. */
export function Hat({ seed, tone }: { seed: string; tone: string }) {
  return (
    <group rotation={[0, seededRange(seed, 170, -0.6, 0.6), 0]}>
      <Cylinder
        position={[0, 0.009, 0]}
        radiusTop={0.107}
        radiusBottom={0.103}
        height={0.018}
        segments={12}
        color={tone}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.066, 0]}
        radiusTop={0.069}
        radiusBottom={0.082}
        height={0.096}
        segments={12}
        color={tone}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.034, 0]}
        radiusTop={0.084}
        radiusBottom={0.087}
        height={0.026}
        segments={12}
        color={shade(tone, -0.3)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A pair of gloves left on the shelf. The second one hangs over the nosing, so
 * it breaks the board's edge and falls to the walker's own eye line.
 */
export function Gloves({ seed }: { seed: string }) {
  return (
    <group>
      <SoftBox
        size={[0.075, 0.026, 0.12]}
        radius={0.012}
        position={[0, 0.028, SHELF_DEPTH * 0.44]}
        rotation={[0, seededRange(seed, 172, -0.5, 0.5), 0]}
        color={shade(PALETTE.leather, -0.1)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.07, 0.13, 0.03]}
        radius={0.013}
        position={[0.085, -0.045, SHELF_DEPTH - 0.032]}
        rotation={[0.22, seededRange(seed, 173, -0.2, 0.2), 0.07]}
        color={PALETTE.leather}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Letter rack and key hooks — the board by the door holding the things you
 * cannot leave without. A backboard under a moulded cap, hooks in a row across
 * the top with keys off them, and a slatted pocket at the foot with cards
 * standing in it. It hangs at eye height on purpose: the clock is above head
 * height and the umbrella stand is at the ankle, and between them the wall used
 * to be a metre of blank plaster.
 */
export function LetterRack({
  seed,
  accent,
  detail,
  immersive,
}: {
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const width = 0.36;
  const height = 0.3;
  const hooks = detail === 'high' ? 3 : 2;
  const span = width - 0.13;
  const hookY = height / 2 - 0.058;
  const pocketFoot = -height / 2 + 0.012;
  return (
    <group>
      <Box size={[width, height, 0.016]} color={PALETTE.walnut} finish="polishedTimber" />
      {/* Cap standing proud on all three exposed faces, so the board has a top. */}
      <Box
        size={[width + 0.032, 0.026, 0.052]}
        position={[0, height / 2 + 0.009, 0.016]}
        color={shade(PALETTE.walnut, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Pocket: one slat across the foot, and a lip so the cards cannot slide. */}
      <Box
        size={[width - 0.032, 0.1, 0.014]}
        position={[0, pocketFoot + 0.05, 0.046]}
        color={shade(PALETTE.walnut, 0.08)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.032, 0.016, 0.03]}
          position={[0, pocketFoot + 0.104, 0.052]}
          color={shade(PALETTE.walnut, -0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: hooks }, (_, index) => {
        const x = -span / 2 + (span / (hooks - 1)) * index;
        return (
          <group key={index} position={[x, hookY, 0]}>
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[0, 0, 0.021]}
              radiusTop={0.006}
              radiusBottom={0.008}
              height={0.034}
              segments={6}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive && index < 2 ? (
              <group position={[0, 0, 0.03]}>
                {/* Ward end down, bow over the hook: a key hangs the way it hangs. */}
                <Cylinder
                  position={[0, -0.052, 0]}
                  radiusTop={0.0035}
                  height={0.072}
                  segments={6}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, -0.02, 0]}
                  radiusTop={0.013}
                  height={0.004}
                  segments={8}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              </group>
            ) : null}
          </group>
        );
      })}
      {detail === 'high' ? (
        <>
          <Box
            size={[0.1, 0.092, 0.005]}
            position={[-0.055, pocketFoot + 0.116, 0.03]}
            rotation={[0.13, seededRange(seed, 174, -0.12, 0.12), 0.04]}
            color={PALETTE.linen}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[0.088, 0.074, 0.005]}
            position={[0.048, pocketFoot + 0.106, 0.026]}
            rotation={[0.11, seededRange(seed, 175, -0.14, 0.14), -0.05]}
            color={shade(accent, 0.34)}
            finish="paintedTrim"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * The hall lantern, hung on its chain.
 *
 * The hall was the emptiest room in the house above waist height — 32 of its
 * 248 meshes over 1.7 m, and 218 of them within touching distance of a wall.
 * From the doorway it read as a corridor of joinery with a hole in the middle,
 * because nothing crossed the space the eye travels through.
 *
 * A lantern is the right answer rather than merely a convenient one: it is what
 * hangs in a hall, it is legible from every angle, and eight meshes buy an
 * occluder at the exact height and depth the room was missing. It carries the
 * same six-sided drum as the porch lantern on the shelf, at twice the size, so
 * the two read as a pair rather than as two unrelated brass objects.
 */
export function HangingLantern({
  mount,
  detail,
  immersive,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const head = mount.y;
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.018, 0]}
        radiusTop={0.075}
        radiusBottom={0.058}
        height={0.036}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {/* One rod reading as a chain, with a link at each end: three dozen real
          links would be three dozen draw calls for a line 8 mm wide. */}
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.008}
        height={mount.drop}
        segments={6}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + 0.012, 0]}
        radiusTop={0.026}
        radiusBottom={0.03}
        height={0.024}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Domed cap, then the glazed drum, then the base ring — read top down,
          which is how a hung lantern is actually seen. */}
      <Cylinder
        position={[0, head - 0.052, 0]}
        radiusTop={0.036}
        radiusBottom={0.112}
        height={0.1}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, head - 0.112, 0]}
        radiusTop={0.116}
        radiusBottom={0.11}
        height={0.026}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.28, 0]}
        radiusTop={0.104}
        segments={6}
        height={0.31}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.24}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.448, 0]}
        radiusTop={0.11}
        radiusBottom={0.116}
        height={0.028}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* The candle, and the flame that makes the whole thing read as lit. */}
      <Cylinder
        position={[0, head - 0.36, 0]}
        radiusTop={0.021}
        radiusBottom={0.024}
        height={0.15}
        segments={8}
        color={shade(PALETTE.linen, -0.05)}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, head - 0.264, 0]}
        radius={0.03}
        segments={10}
        scale={[0.72, 1.5, 0.72]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.3}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high'
        ? /* Corner posts between the rings: what turns a glass tube into a frame
           of panes, and the one part that survives being seen in silhouette. */
          [0, 1, 2].map((index) => {
            const angle = (index * Math.PI * 2) / 3;
            return (
              <Box
                key={index}
                size={[0.014, 0.32, 0.014]}
                position={[Math.cos(angle) * 0.098, head - 0.28, Math.sin(angle) * 0.098]}
                rotation={[0, -angle, 0]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            );
          })
        : null}
      {immersive ? (
        <Sphere
          position={[0, head - 0.472, 0]}
          radius={0.022}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}
