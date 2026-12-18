import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox } from '../../primitives';
import { FlatBook } from './booksAndShelves';

/* ------------------------------------------------------------------ *
 * Upholstery
 * ------------------------------------------------------------------ */

export const SEAT = 0.44;

/** Turned timber feet, tapered, of the kind a sofa or a chair stands on. */
function Feet({
  width,
  depth,
  count = 4,
  height = 0.14,
  color = PALETTE.walnut,
}: {
  width: number;
  depth: number;
  count?: number;
  height?: number;
  color?: string;
}) {
  const rows = [-depth / 2 + 0.1, depth / 2 - 0.1];
  const columns =
    count > 4 ? [-width / 2 + 0.1, 0, width / 2 - 0.1] : [-width / 2 + 0.1, width / 2 - 0.1];
  return (
    <>
      {rows.flatMap((z) =>
        columns.map((x) => (
          <Cylinder
            key={`${x}:${z}`}
            position={[x, height / 2, z]}
            radiusTop={0.036}
            radiusBottom={0.024}
            height={height}
            segments={8}
            color={color}
            finish="polishedTimber"
          />
        )),
      )}
    </>
  );
}

/**
 * Sofa: a frame on turned feet, loose seat cushions with a real gap between
 * them, back cushions that read as separate from the back, rolled arms with a
 * scroll on the front face, and a welt round the base.
 */
export function Sofa({
  width,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const body = PALETTE.wool;
  const welt = shade(body, -0.3);
  const depth = 0.88;
  const armWidth = 0.19;
  const inner = Math.max(0.44, width - armWidth * 2);
  /* One cushion per ~0.62m of clear seat: a longer sofa gains a third seat
     rather than stretching two of them across the whole frame. */
  const seats = Math.max(1, Math.min(4, Math.round(inner / 0.66)));
  const gap = 0.024;
  const cushionWidth = (inner - gap * (seats + 1)) / seats;
  const seatX = (index: number) =>
    -inner / 2 + gap + cushionWidth / 2 + index * (cushionWidth + gap);
  const deck = 0.3;
  const cushionThickness = SEAT - deck;

  return (
    <group>
      <Feet width={width - 0.06} depth={depth - 0.08} count={width > 1.6 ? 6 : 4} />
      {/* Upholstered base frame, with a welt along the bottom front edge. */}
      <SoftBox
        size={[width, deck - 0.14, depth - 0.03]}
        radius={0.035}
        position={[0, 0.14 + (deck - 0.14) / 2, 0]}
        color={body}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.152, depth / 2 - 0.02]}
        radiusTop={0.009}
        height={width - 0.04}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      {/* Back frame, standing behind the loose back cushions. */}
      <SoftBox
        size={[width, 0.6, 0.16]}
        radius={0.05}
        position={[0, 0.56, -depth / 2 + 0.08]}
        color={shade(body, -0.06)}
        finish="fabric"
      />
      {/* Seat cushions — separate, with the gap between them left visible. */}
      {Array.from({ length: seats }, (_, index) => (
        <group key={`seat${index}`}>
          <SoftBox
            size={[cushionWidth, cushionThickness, 0.62]}
            radius={0.05}
            position={[seatX(index), deck + cushionThickness / 2, 0.11]}
            rotation={[0, seededRange(seed, 40 + index, -0.012, 0.012), 0]}
            color={shade(body, 0.09)}
            finish="fabric"
          />
          {detail === 'high' ? (
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              position={[seatX(index), deck + cushionThickness / 2, 0.415]}
              radiusTop={0.009}
              height={cushionWidth - 0.02}
              segments={6}
              color={welt}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      {/* Back cushions, tipped forward off the frame. */}
      {Array.from({ length: seats }, (_, index) => (
        <SoftBox
          key={`back${index}`}
          size={[cushionWidth - 0.01, 0.42, 0.17]}
          radius={0.07}
          position={[seatX(index), 0.66, -depth / 2 + 0.24]}
          rotation={[-0.13, 0, seededRange(seed, 50 + index, -0.03, 0.03)]}
          color={shade(body, 0.03)}
          finish="fabric"
        />
      ))}
      {/* Rolled arms: a panel with a bolster over it and a scroll at the front. */}
      {[-1, 1].map((side) => (
        <group key={`arm${side}`}>
          <SoftBox
            size={[armWidth, 0.36, depth - 0.02]}
            radius={0.045}
            position={[side * (width / 2 - armWidth / 2), 0.32, 0]}
            color={body}
            finish="fabric"
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[side * (width / 2 - armWidth / 2), 0.5, 0]}
            radiusTop={armWidth / 2}
            height={depth - 0.02}
            segments={12}
            color={shade(body, 0.05)}
            finish="fabric"
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * (width / 2 - armWidth / 2), 0.5, depth / 2 - 0.014]}
              radiusTop={armWidth / 2 - 0.032}
              height={0.012}
              segments={10}
              color={shade(body, -0.14)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      {/* Cushions and a throw over one arm. */}
      <SoftBox
        size={[0.34, 0.34, 0.13]}
        radius={0.07}
        position={[-inner / 2 + 0.22, 0.63, -0.1]}
        rotation={[-0.3, 0.25, 0.18]}
        color={accent}
        finish="fabric"
      />
      {detail === 'high' ? (
        <>
          <SoftBox
            size={[0.31, 0.31, 0.12]}
            radius={0.06}
            position={[inner / 2 - 0.2, 0.61, -0.08]}
            rotation={[-0.26, -0.3, -0.22]}
            color={seededPick(seed, 3, [PALETTE.linen, PALETTE.oakPale])}
            finish="fabric"
          />
          <SoftBox
            size={[0.3, 0.045, 0.6]}
            radius={0.02}
            position={[width / 2 - armWidth / 2 + 0.01, 0.585, -0.02]}
            rotation={[0, 0.05, -0.04]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
          <SoftBox
            size={[0.055, 0.34, 0.5]}
            radius={0.022}
            position={[width / 2 + 0.02, 0.4, -0.02]}
            rotation={[0, 0.05, 0.03]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Armchair: the sofa's language at one seat — frame, cushion, rolled arms. */
export function Armchair({
  seed,
  accent,
  immersive,
}: {
  seed: string;
  accent: string;
  immersive: boolean;
}) {
  const body = PALETTE.leather;
  const welt = shade(body, -0.3);
  const width = 0.78;
  const depth = 0.8;
  const armWidth = 0.17;
  const deck = 0.3;
  const cushionWidth = width - armWidth * 2 - 0.03;
  return (
    <group rotation={[0, seededRange(seed, 21, -0.12, 0.12), 0]}>
      <Feet width={width - 0.06} depth={depth - 0.08} />
      <SoftBox
        size={[width, deck - 0.14, depth - 0.03]}
        radius={0.035}
        position={[0, 0.14 + (deck - 0.14) / 2, 0]}
        color={body}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.152, depth / 2 - 0.02]}
        radiusTop={0.008}
        height={width - 0.04}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.58, 0.15]}
        radius={0.05}
        position={[0, 0.55, -depth / 2 + 0.075]}
        color={shade(body, -0.08)}
        finish="fabric"
      />
      <SoftBox
        size={[cushionWidth, SEAT - deck, 0.58]}
        radius={0.05}
        position={[0, deck + (SEAT - deck) / 2, 0.08]}
        color={shade(body, 0.11)}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, deck + (SEAT - deck) / 2, 0.365]}
        radiusTop={0.008}
        height={cushionWidth - 0.02}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[cushionWidth, 0.4, 0.16]}
        radius={0.07}
        position={[0, 0.65, -depth / 2 + 0.22]}
        rotation={[-0.14, 0, 0]}
        color={shade(body, 0.04)}
        finish="fabric"
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox
            size={[armWidth, 0.34, depth - 0.02]}
            radius={0.045}
            position={[side * (width / 2 - armWidth / 2), 0.31, 0]}
            color={body}
            finish="fabric"
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[side * (width / 2 - armWidth / 2), 0.48, 0]}
            radiusTop={armWidth / 2}
            height={depth - 0.02}
            segments={12}
            color={shade(body, 0.06)}
            finish="fabric"
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * (width / 2 - armWidth / 2), 0.48, depth / 2 - 0.014]}
              radiusTop={armWidth / 2 - 0.03}
              height={0.012}
              segments={10}
              color={shade(body, -0.16)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      <SoftBox
        size={[0.3, 0.3, 0.11]}
        radius={0.06}
        position={[0.02, 0.6, -0.12]}
        rotation={[-0.34, 0, 0.1]}
        color={accent}
        finish="fabric"
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Table things
 * ------------------------------------------------------------------ */

/** Cup on a saucer: a footed body with a lip, a dark surface and a handle. */
function CupAndSaucer({ accent, immersive }: { accent: string; immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.003, 0]}
        radiusTop={0.068}
        radiusBottom={0.058}
        height={0.006}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      {/* The well, sunk a touch into the saucer. */}
      <Cylinder
        position={[0, 0.0075, 0]}
        radiusTop={0.05}
        height={0.003}
        segments={16}
        color={shade(PALETTE.linen, -0.12)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.011, 0]}
        radiusTop={0.027}
        radiusBottom={0.024}
        height={0.005}
        segments={12}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.045, 0]}
        radiusTop={0.037}
        radiusBottom={0.027}
        height={0.063}
        segments={16}
        color={PALETTE.trim}
        finish="ceramic"
      />
      {/* Rim lip, standing just proud of the body. */}
      <Cylinder
        position={[0, 0.079, 0]}
        radiusTop={0.039}
        radiusBottom={0.037}
        height={0.006}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.0785, 0]}
        radiusTop={0.034}
        height={0.004}
        segments={14}
        color={PALETTE.walnutDark}
        finish="ceramic"
        castShadow={false}
      />
      {/* Handle, three short sections making the loop. */}
      <Cylinder
        position={[0.043, 0.036, 0]}
        radiusTop={0.006}
        height={0.03}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, 0.9]}
        position={[0.05, 0.055, 0]}
        radiusTop={0.006}
        height={0.028}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, -0.9]}
        position={[0.05, 0.02, 0]}
        radiusTop={0.006}
        height={0.028}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.072, 0]}
          radiusTop={0.0375}
          radiusBottom={0.0365}
          height={0.005}
          segments={16}
          color={accent}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Low table: tapered legs, an apron, a moulded top edge and a lower shelf. */
export function CoffeeTable({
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
  const width = 0.9;
  const depth = 0.5;
  const top = 0.42;
  const legs: [number, number][] = [
    [-width / 2 + 0.07, -depth / 2 + 0.07],
    [width / 2 - 0.07, -depth / 2 + 0.07],
    [-width / 2 + 0.07, depth / 2 - 0.07],
    [width / 2 - 0.07, depth / 2 - 0.07],
  ];
  return (
    <group>
      {legs.map(([x, z]) => (
        <Cylinder
          key={`${x}:${z}`}
          position={[x, 0.175, z]}
          radiusTop={0.032}
          radiusBottom={0.021}
          height={0.35}
          segments={8}
          color={PALETTE.oak}
          finish="polishedTimber"
        />
      ))}
      {/* Lower shelf on stretchers, the way a real one is carried. */}
      <Box
        size={[width - 0.2, 0.022, depth - 0.16]}
        position={[0, 0.15, 0]}
        color={shade(PALETTE.oak, -0.12)}
        finish="timber"
        castShadow={false}
      />
      {/* Apron below the top. */}
      <Box
        size={[width - 0.1, 0.055, depth - 0.1]}
        position={[0, top - 0.062, 0]}
        color={shade(PALETTE.oak, -0.08)}
        finish="timber"
      />
      {/* Top board with a moulded lip standing proud beneath it. */}
      <Box
        size={[width + 0.02, 0.016, depth + 0.02]}
        position={[0, top - 0.032, 0]}
        color={shade(PALETTE.oak, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.028, depth]}
        radius={0.006}
        position={[0, top - 0.014, 0]}
        color={PALETTE.oakLight}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          <FlatBook
            thickness={0.042}
            height={0.24}
            depth={0.17}
            cloth={PALETTE.leather}
            position={[-0.19, top + 0.021, -0.02]}
            yaw={seededRange(seed, 101, -0.2, 0.2)}
          />
          <FlatBook
            thickness={0.034}
            height={0.22}
            depth={0.155}
            cloth={PALETTE.foliageDeep}
            position={[-0.185, top + 0.059, -0.008]}
            yaw={seededRange(seed, 102, -0.3, 0.3)}
          />
          <FlatBook
            thickness={0.028}
            height={0.2}
            depth={0.145}
            cloth={PALETTE.brick}
            position={[-0.2, top + 0.09, 0.006]}
            yaw={seededRange(seed, 103, -0.35, 0.35)}
          />
          <group position={[0.21, top, 0.03]} rotation={[0, seededRange(seed, 104, -0.5, 0.5), 0]}>
            <CupAndSaucer accent={accent} immersive={immersive} />
          </group>
        </>
      ) : (
        <>
          <FlatBook
            thickness={0.042}
            height={0.24}
            depth={0.17}
            cloth={PALETTE.leather}
            position={[-0.18, top + 0.021, -0.02]}
            yaw={0.14}
          />
          <FlatBook
            thickness={0.034}
            height={0.21}
            depth={0.15}
            cloth={PALETTE.wool}
            position={[-0.185, top + 0.059, -0.006]}
            yaw={-0.2}
          />
        </>
      )}
    </group>
  );
}
