/**
 * Floor treatments: the two ways a room's ground plane is laid out.
 *
 * Both tile a slab with many small boxes rather than one painted texture, so
 * the grain reads under raking light. `../primitives` re-exports them so no
 * call site has to know they live here.
 *
 * Both also honour `detail`. They did not, which meant `detail="low"` — the
 * setting that halves the prop count in every kit and every ceiling — left the
 * floor at full density: a 6 × 5 m room still emitted a mesh per plank and a
 * mesh per tile, about ninety of them, for a room seen through a doorway.
 */

import type { JSX } from 'react';
import { PALETTE, seededRange, shade } from './materials';
import { Box, type Vec3 } from './primitives';

/** Same two values as `RoomDetail`, spelled here so a primitive owes a kit nothing. */
type Detail = 'low' | 'high';

/** Plank floor with deterministic tone variation and staggered end joints. */
export function PlankFloor({
  width,
  depth,
  seed,
  position = [0, 0, 0],
  base = PALETTE.oak,
  plankWidth = 0.34,
  direction = 'x',
  detail = 'high',
  border = false,
}: {
  width: number;
  depth: number;
  seed: string;
  position?: Vec3;
  base?: string;
  plankWidth?: number;
  direction?: 'x' | 'z';
  detail?: Detail;
  /** Margin board framing the field, the way a real floor is laid. */
  border?: boolean;
}) {
  const inset = border ? 0.26 : 0;
  // Both axes, or the runs would cross the margin board at the same height and
  // the two would z-fight the length of the room.
  const across = (direction === 'x' ? depth : width) - inset * 2;
  const along = (direction === 'x' ? width : depth) - inset * 2;
  const runs = Math.max(2, Math.round(across / (detail === 'high' ? plankWidth : plankWidth * 2)));
  const step = across / runs;

  return (
    <group position={position}>
      <Box
        size={[width, 0.05, depth]}
        position={[0, -0.03, 0]}
        color={base}
        finish="timber"
        castShadow={false}
      />
      {Array.from({ length: runs }, (_, index) => {
        const offset = -across / 2 + step * (index + 0.5);
        const tone = shade(base, seededRange(seed, index, -0.14, 0.12));
        // Boards come in lengths, and a run crossing the whole room in one
        // piece is what gives away that this is a stripe and not a floor. The
        // end joint is also the only thing in the field that carries scale.
        const boards = detail === 'high' && along > 2.2 ? 2 : 1;
        const joint = seededRange(seed, index + 700, -0.18, 0.18) * along;
        return Array.from({ length: boards }, (_, piece) => {
          const start = piece === 0 ? -along / 2 : joint;
          const end = piece === boards - 1 ? along / 2 : joint;
          const length = end - start - 0.012;
          if (length < 0.1) return null;
          const centre = (start + end) / 2;
          return (
            <Box
              key={`${index}-${piece}`}
              size={direction === 'x' ? [length, 0.012, step * 0.94] : [step * 0.94, 0.012, length]}
              position={direction === 'x' ? [centre, 0, offset] : [offset, 0, centre]}
              color={tone}
              finish="polishedTimber"
              castShadow={false}
            />
          );
        });
      })}
      {border ? <FloorBorder width={width} depth={depth} inset={inset} color={base} /> : null}
    </group>
  );
}

/** Square tile floor, for kitchens and utility rooms. */
export function TileFloor({
  width,
  depth,
  seed,
  position = [0, 0, 0],
  base = PALETTE.stoneLight,
  tile = 0.62,
  detail = 'high',
  border = false,
}: {
  width: number;
  depth: number;
  seed: string;
  position?: Vec3;
  base?: string;
  tile?: number;
  detail?: Detail;
  border?: boolean;
}) {
  const inset = border ? 0.3 : 0;
  const fieldWidth = width - inset * 2;
  const fieldDepth = depth - inset * 2;
  const size = detail === 'high' ? tile : tile * 1.7;
  const columns = Math.max(2, Math.round(fieldWidth / size));
  const rows = Math.max(2, Math.round(fieldDepth / size));
  const tileWidth = fieldWidth / columns;
  const tileDepth = fieldDepth / rows;

  return (
    <group position={position}>
      <Box
        size={[width, 0.05, depth]}
        position={[0, -0.03, 0]}
        color={PALETTE.stone}
        finish="stone"
        castShadow={false}
      />
      {Array.from({ length: columns * rows }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const checker = (column + row) % 2 === 0;
        return (
          <Box
            key={index}
            size={[tileWidth * 0.95, 0.012, tileDepth * 0.95]}
            position={[
              -fieldWidth / 2 + tileWidth * (column + 0.5),
              0,
              -fieldDepth / 2 + tileDepth * (row + 0.5),
            ]}
            color={shade(
              checker ? base : shade(base, -0.16),
              seededRange(seed, index, -0.05, 0.05),
            )}
            finish="ceramic"
            castShadow={false}
          />
        );
      })}
      {border ? (
        <FloorBorder
          width={width}
          depth={depth}
          inset={inset}
          color={PALETTE.stone}
          finish="stone"
        />
      ) : null}
    </group>
  );
}

/**
 * The margin between the field and the skirting.
 *
 * Four boards, mitred by overlap rather than by geometry — the corners are in
 * the skirting's shadow and nobody has read a mitre from standing height. What
 * it buys is a line parallel to every wall, which is what tells the eye where
 * the floor stops and the wall starts.
 *
 * Deliberately in the SUB-FLOOR's own material — matte where the field is
 * polished, coarse stone where the field is glazed tile. That is how a margin
 * board is actually laid, and it means the four boards join a bucket that
 * already exists instead of minting a merge group, and so a draw call, of
 * their own.
 */
function FloorBorder({
  width,
  depth,
  inset,
  color,
  finish = 'timber',
}: {
  width: number;
  depth: number;
  inset: number;
  color: string;
  finish?: 'timber' | 'stone';
}) {
  const band = inset - 0.02;
  return (
    <>
      <Box
        size={[width, 0.012, band]}
        position={[0, 0, -depth / 2 + band / 2]}
        color={color}
        finish={finish}
        castShadow={false}
      />
      <Box
        size={[width, 0.012, band]}
        position={[0, 0, depth / 2 - band / 2]}
        color={color}
        finish={finish}
        castShadow={false}
      />
      <Box
        size={[band, 0.012, depth - band * 2]}
        position={[-width / 2 + band / 2, 0, 0]}
        color={color}
        finish={finish}
        castShadow={false}
      />
      <Box
        size={[band, 0.012, depth - band * 2]}
        position={[width / 2 - band / 2, 0, 0]}
        color={color}
        finish={finish}
        castShadow={false}
      />
    </>
  );
}

export function FittedCarpet({
  width,
  depth,
  seed,
  detail,
  grain,
}: {
  width: number;
  depth: number;
  seed: string;
  detail: Detail;
  grain: 'x' | 'z';
}): JSX.Element {
  const base = shade(PALETTE.wool, seededRange(seed, 8, -0.08, 0.14));
  const innerWidth = width - 0.1;
  const innerDepth = depth - 0.1;
  const across = grain === 'x' ? innerDepth : innerWidth;
  const step = detail === 'high' ? 0.17 : 0.34;
  const runs = Math.max(4, Math.round(across / step));
  const spacing = across / runs;

  return (
    <group>
      <Box
        size={[width, 0.05, depth]}
        position={[0, -0.03, 0]}
        color={shade(base, -0.42)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[width, 0.024, depth]}
        position={[0, 0.012, 0]}
        color={shade(base, -0.12)}
        finish="fabric"
        castShadow={false}
      />
      {Array.from({ length: runs }, (_, index) => {
        const offset = -across / 2 + spacing * (index + 0.5);
        // Two tones, not two-plus-jitter. The nap IS the alternation; the
        // seeded wobble on top only widened it into six near-identical
        // materials, which is six merge buckets and six draw calls for a
        // difference no eye resolves across a 30 mm strip of wool.
        const tone = shade(base, index % 2 === 0 ? 0.05 : -0.03);
        return (
          <Box
            key={index}
            size={
              grain === 'x'
                ? [innerWidth, 0.03, spacing * 0.98]
                : [spacing * 0.98, 0.03, innerDepth]
            }
            position={grain === 'x' ? [0, 0.016, offset] : [offset, 0.016, 0]}
            color={tone}
            finish="fabric"
            castShadow={false}
          />
        );
      })}
      <Box
        size={[width, 0.034, 0.06]}
        position={[0, 0.018, -depth / 2 + 0.03]}
        color={shade(base, -0.26)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[width, 0.034, 0.06]}
        position={[0, 0.018, depth / 2 - 0.03]}
        color={shade(base, -0.26)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.06, 0.034, depth]}
        position={[-width / 2 + 0.03, 0.018, 0]}
        color={shade(base, -0.26)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.06, 0.034, depth]}
        position={[width / 2 - 0.03, 0.018, 0]}
        color={shade(base, -0.26)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}
