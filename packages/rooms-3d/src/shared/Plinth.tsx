/**
 * The low display table every anchor object stands on.
 *
 * Both views need it — the dollhouse overview draws a plinth per room, and the
 * interior shell draws one under the camera's nose — so it lives here rather
 * than inside either of them, and both stack their anchor at `PLINTH_HEIGHT`.
 */

import { PALETTE, shade } from './materials';
import { Box, SoftBox, type BoxProps, type Vec3 } from './primitives';

/** Height of the plinth's top face above the finished floor. */
export const PLINTH_HEIGHT = 0.42;

/**
 * Scale of the exhibit standing on the plinth. The rooms grew to a 5 m bay, so
 * the algorithm object now shows at full size instead of the 0.82 it needed to
 * clear the furniture of a 3.7 m room.
 */
export const ANCHOR_SCALE = 1.15;

export type PlinthProps = {
  /** Locus accent, used for the inlaid band and the name plate. */
  color: string;
  position?: Vec3;
  /** Route number engraved on the plate. */
  order?: number;
  detail?: 'low' | 'high';
  /** Slightly smaller footprint for the dollhouse view. */
  compact?: boolean;
};

export function Plinth({
  color,
  position = [0, 0, 0],
  order,
  detail = 'high',
  compact = false,
}: PlinthProps) {
  const width = compact ? 0.68 : 1.1;
  const top = width + 0.12;
  const legOffset = width / 2 - 0.09;
  // In the overview, rounded edges are subpixel but their extrusions dominate
  // the plinth batch's vertex count and one-time occlusion bake.
  const edge = (props: BoxProps, radius: number) =>
    detail === 'low' ? <Box {...props} /> : <SoftBox {...props} radius={radius} />;

  return (
    <group position={position}>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <group key={`${x}:${z}`} position={[x * legOffset, 0, z * legOffset]}>
            {edge(
              {
                size: [0.11, 0.065, 0.11],
                position: [0, 0.0325, 0],
                color: PALETTE.walnutDark,
                finish: 'timber',
              },
              0.012,
            )}
            {edge(
              {
                size: [0.085, 0.3, 0.085],
                position: [0, 0.2, 0],
                color: PALETTE.walnut,
                finish: 'timber',
              },
              0.015,
            )}
          </group>
        )),
      )}
      {[-1, 1].map((direction) => (
        <group key={`apron:${direction}`}>
          <Box
            size={[width - 0.08, 0.08, 0.05]}
            position={[0, 0.33, direction * (width / 2 - 0.025)]}
            color={PALETTE.walnutDark}
            finish="timber"
          />
          <Box
            size={[0.05, 0.08, width - 0.08]}
            position={[direction * (width / 2 - 0.025), 0.33, 0]}
            color={PALETTE.walnutDark}
            finish="timber"
          />
        </group>
      ))}
      {edge(
        {
          size: [width - 0.12, 0.03, width - 0.12],
          position: [0, 0.14, 0],
          color: shade(PALETTE.walnut, -0.12),
          finish: 'timber',
        },
        0.012,
      )}
      {edge(
        {
          size: [top, 0.065, top],
          position: [0, PLINTH_HEIGHT - 0.0325, 0],
          color: PALETTE.oak,
          finish: 'polishedTimber',
        },
        0.024,
      )}
      <Box
        size={[width * 0.42, 0.025, 0.008]}
        position={[0, 0.33, width / 2 + 0.005]}
        color={color}
        finish="ceramic"
        metalness={0.18}
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[width * 0.24, 0.01, 0.008]}
            position={[0, 0.34, width / 2 + 0.01]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          {order !== undefined ? (
            <Box
              size={[width * 0.12, 0.01, 0.008]}
              position={[0, 0.32, width / 2 + 0.01]}
              color={shade(PALETTE.brassDark, -0.25)}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </>
      ) : null}
    </group>
  );
}
