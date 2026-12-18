import { PALETTE, shade } from '../../materials';
import { Box, Cylinder, SoftBox, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';

export const ENAMEL = shade(PALETTE.trim, 0.02);

export const CHROME = PALETTE.steel;

export const PAPER = shade(PALETTE.linen, 0.08);

/**
 * A cloth thrown over a rail. The saddle over the rail plus two panels of
 * unequal drop is what makes it read as folded fabric rather than a plane.
 */
export function DrapedCloth({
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
export function FoldedCloth({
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
