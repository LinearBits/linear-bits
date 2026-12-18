import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Wall solver — see wallPlan.ts for the frame convention and primitives.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Paper and bindings — the two things a study is actually full of
 * ------------------------------------------------------------------ */

export const BINDING: readonly string[] = [
  PALETTE.leather,
  shade(PALETTE.brick, -0.12),
  shade(PALETTE.wool, -0.2),
  PALETTE.walnutDark,
  shade(PALETTE.stone, -0.12),
  shade(PALETTE.ebony, 0.16),
];

export const PAPER = [
  PALETTE.linen,
  shade(PALETTE.linen, -0.09),
  shade(PALETTE.trim, -0.05),
] as const;

/**
 * A bound ledger stood on end: cloth boards, a spine proud between its hinge
 * grooves, and the cream head of the text block set in from the board edges.
 */
export function Ledger({
  width,
  height,
  depth,
  tone,
  page,
  immersive,
}: {
  width: number;
  height: number;
  depth: number;
  tone: string;
  page: string;
  immersive: boolean;
}): ReactElement {
  return (
    <group>
      <Box
        size={[width, height, depth]}
        position={[0, height / 2, 0]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[Math.max(0.006, width - 0.007), 0.015, depth - 0.014]}
        position={[0, height - 0.007, -0.005]}
        color={page}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <Box
          size={[Math.max(0.006, width - 0.006), height - 0.006, 0.012]}
          position={[0, height / 2, depth / 2 + 0.004]}
          color={shade(tone, 0.11)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** A book laid flat: cream page block sandwiched between two overhanging boards. */
export function FlatVolume({
  span,
  depth,
  thickness,
  tone,
  page,
}: {
  span: number;
  depth: number;
  thickness: number;
  tone: string;
  page: string;
}): ReactElement {
  const block = thickness - 0.006;
  return (
    <group>
      <Box
        size={[span - 0.012, block, depth - 0.012]}
        position={[0, block / 2, 0]}
        color={page}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[span, 0.006, depth]}
        position={[0, thickness - 0.003, 0]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.01, thickness, depth]}
        position={[-span / 2 + 0.005, thickness / 2, 0]}
        color={shade(tone, 0.08)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A short pile of loose sheets. The point is the EDGES: four or five separate
 * leaves, each a millimetre thick and each turned a degree or two off its
 * neighbour, so the stack has a ragged shadowed edge instead of a flat face.
 */
export function Sheets({
  seed,
  width,
  depth,
  count,
  immersive,
}: {
  seed: string;
  width: number;
  depth: number;
  count: number;
  immersive: boolean;
}): ReactElement {
  return (
    <group>
      {Array.from({ length: count }, (_, index) => (
        <group
          key={index}
          position={[
            seededRange(seed, index * 4, -0.006, 0.006),
            0.0013 * index,
            seededRange(seed, index * 4 + 1, -0.007, 0.007),
          ]}
          rotation={[0, seededRange(seed, index * 4 + 2, -0.05, 0.05), 0]}
        >
          <Box
            size={[width, 0.0013, depth]}
            position={[0, 0.00065, 0]}
            color={shade(
              seededPick(seed, index * 4 + 3, PAPER),
              seededRange(seed, index + 90, -0.05, 0.03),
            )}
            finish="paintedTrim"
            castShadow={false}
          />
        </group>
      ))}
      {immersive
        ? [0, 1, 2].map((line) => (
            <Box
              key={`rule${line}`}
              size={[width * 0.62, 0.0006, 0.0022]}
              position={[
                -width * 0.08,
                0.0014 * count + 0.0004,
                -depth * 0.22 + line * depth * 0.16,
              ]}
              color={shade(PALETTE.wool, -0.28)}
              finish="paintedTrim"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}
