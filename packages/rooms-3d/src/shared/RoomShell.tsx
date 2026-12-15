import { useMemo } from 'react';
import type { Side } from '../types';
import { FittedCarpet, PlankFloor, TileFloor } from './floors';
import { PALETTE, seededRange, shade } from './materials';
import { Box, Cylinder, Rug, SoftBox, Sphere } from './primitives';
import { ANCHOR_HALF } from './floorPlan';
import type { RoomPlacement, RoomSurfaces } from './types';

/** Height of the picture rail: above every door head, under the cornice. */
const PICTURE_RAIL = (height: number) => height - 0.42;

/**
 * The pendant over the plinth: a plaster ceiling rose, a chain, an enamelled
 * shade and the bulb inside it, plus the warm pool of light it throws on the
 * exhibit. Every room reads as lit from above its memory object.
 */
function Pendant({ height, color }: { height: number; color: string }) {
  const drop = Math.min(0.78, Math.max(0.5, height - 2.1));
  const bulbY = height - drop;
  return (
    <group>
      <Cylinder
        position={[0, height - 0.012, 0]}
        radiusTop={0.19}
        radiusBottom={0.21}
        height={0.024}
        segments={20}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <Cylinder
        position={[0, height - drop / 2 + 0.05, 0]}
        radiusTop={0.008}
        height={drop - 0.1}
        segments={6}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, bulbY + 0.1, 0]}
        radiusTop={0.07}
        radiusBottom={0.27}
        height={0.2}
        segments={22}
        color={shade(color, -0.45)}
        finish="ceramic"
      />
      <Cylinder
        position={[0, bulbY + 0.005, 0]}
        radiusTop={0.262}
        radiusBottom={0.262}
        height={0.012}
        segments={22}
        color="#f7efe0"
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, bulbY + 0.04, 0]}
        radius={0.045}
        segments={12}
        color="#fff1cf"
        emissive="#ffc872"
        emissiveIntensity={1.6}
        castShadow={false}
      />
      <pointLight
        position={[0, bulbY - 0.04, 0]}
        color="#ffd7a3"
        intensity={1.1}
        distance={6.5}
        decay={2}
      />
    </group>
  );
}

const wallAngle: Record<Side, number> = {
  north: 0,
  east: -Math.PI / 2,
  south: Math.PI,
  west: Math.PI / 2,
};

function wallLength(placement: RoomPlacement, side: Side): number {
  return side === 'north' || side === 'south' ? placement.size.width : placement.size.depth;
}

function wallOrigin(placement: RoomPlacement, side: Side): [number, number, number] {
  const { width, depth } = placement.size;
  const inset = placement.wallThickness / 2;
  if (side === 'north') return [0, 0, -depth / 2 + inset];
  if (side === 'south') return [0, 0, depth / 2 - inset];
  if (side === 'west') return [-width / 2 + inset, 0, 0];
  return [width / 2 - inset, 0, 0];
}

function RoomWall({
  placement,
  surfaces,
  side,
}: {
  placement: RoomPlacement;
  surfaces: RoomSurfaces;
  side: Side;
}) {
  const length = wallLength(placement, side);
  const { height } = placement.size;
  const thickness = placement.wallThickness;
  const opening = placement.doorways.find((door) => door.side === side);
  const doorWidth = opening?.width ?? 0;
  const doorHeight = opening?.height ?? 0;
  const jamb = (length - doorWidth) / 2;
  const lintel = height - doorHeight;
  const wall = surfaces.wall;

  return (
    <group position={wallOrigin(placement, side)} rotation={[0, wallAngle[side], 0]}>
      {doorWidth > 0 ? (
        <>
          {[-1, 1].map((direction) => (
            <group key={direction} position={[(direction * (doorWidth + jamb)) / 2, 0, 0]}>
              <Box
                size={[jamb, height, thickness]}
                position={[0, height / 2, 0]}
                color={wall}
                finish="plaster"
              />
              <Box
                size={[jamb, 0.86, thickness + 0.024]}
                position={[0, 0.43, 0.015]}
                color={surfaces.wainscot ?? PALETTE.walnut}
                finish="polishedTimber"
              />
              <Box
                size={[jamb, 0.06, thickness + 0.05]}
                position={[0, 0.9, 0.02]}
                color={PALETTE.walnutDark}
                finish="timber"
              />
            </group>
          ))}
          <Box
            size={[length, lintel, thickness]}
            position={[0, height - lintel / 2, 0]}
            color={wall}
            finish="plaster"
          />
          <Box
            size={[length, 0.075, thickness + 0.08]}
            position={[0, height - 0.038, 0.02]}
            color={PALETTE.trim}
            finish="paintedTrim"
          />
          <Box
            size={[doorWidth + 0.13, 0.08, thickness + 0.08]}
            position={[0, doorHeight + 0.04, 0.02]}
            color={PALETTE.oak}
            finish="polishedTimber"
          />
          {[-1, 1].map((direction) => (
            <SoftBox
              key={direction}
              size={[0.068, doorHeight, 0.09]}
              radius={0.014}
              position={[
                direction * (doorWidth / 2 + 0.035),
                doorHeight / 2,
                thickness / 2 + 0.025,
              ]}
              color={PALETTE.oak}
              finish="polishedTimber"
            />
          ))}
          <Box
            size={[doorWidth, 0.045, thickness + 0.16]}
            position={[0, 0.022, 0]}
            color={PALETTE.stoneLight}
            finish="stone"
          />
          {opening ? (
            <>
              <Box
                size={[doorWidth - 0.06, doorHeight - 0.03, 0.02]}
                position={[0, doorHeight / 2, -thickness / 2 - 0.03]}
                color={shade(PALETTE.walnutDark, -0.37)}
                finish="timber"
                castShadow={false}
              />
              <group
                position={[-doorWidth / 2 + 0.025, 0, thickness / 2 - 0.01]}
                rotation={[0, -0.48, 0]}
              >
                <SoftBox
                  size={[doorWidth - 0.05, doorHeight - 0.07, 0.055]}
                  radius={0.015}
                  position={[(doorWidth - 0.05) / 2, doorHeight / 2, 0]}
                  color={PALETTE.walnut}
                  finish="polishedTimber"
                />
                <Box
                  size={[doorWidth * 0.53, doorHeight * 0.53, 0.012]}
                  position={[doorWidth / 2, doorHeight * 0.57, 0.038]}
                  color={shade(PALETTE.walnut, 0.12)}
                  finish="polishedTimber"
                />
                <SoftBox
                  size={[0.045, 0.045, 0.025]}
                  radius={0.02}
                  position={[doorWidth - 0.19, 0.96, 0.06]}
                  color={PALETTE.brass}
                  finish="brass"
                />
              </group>
            </>
          ) : null}
        </>
      ) : (
        <>
          <Box
            size={[length, height, thickness]}
            position={[0, height / 2, 0]}
            color={wall}
            finish="plaster"
          />
          <Box
            size={[length, 0.86, thickness + 0.024]}
            position={[0, 0.43, 0.015]}
            color={surfaces.wainscot ?? PALETTE.walnut}
            finish="polishedTimber"
          />
        </>
      )}
      <Box
        size={[length, 0.075, thickness + 0.1]}
        position={[0, 0.04, 0.02]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {/* Picture rail: a run of moulding the whole length of the wall. */}
      <Box
        size={[length, 0.032, thickness + 0.05]}
        position={[0, PICTURE_RAIL(height), 0.02]}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
    </group>
  );
}

export function RoomShell({
  placement,
  surfaces,
  cutawaySide,
}: {
  placement: RoomPlacement;
  surfaces: RoomSurfaces;
  cutawaySide?: Side;
}) {
  const { width, depth, height } = placement.size;
  const flags = useMemo(() => {
    const rows = Math.max(2, Math.round(depth / 1.05));
    const columns = Math.max(2, Math.round(width / 1.05));
    const flagDepth = depth / rows;
    const flagWidth = width / columns;
    const pieces: { x: number; z: number; width: number; depth: number }[] = [];
    for (let row = 0; row < rows; row += 1) {
      const shift = row % 2 === 1 ? flagWidth / 2 : 0;
      const count = shift > 0 ? columns + 1 : columns;
      for (let piece = 0; piece < count; piece += 1) {
        const rawStart = -width / 2 - shift + piece * flagWidth;
        const start = Math.max(-width / 2, rawStart);
        const end = Math.min(width / 2, rawStart + flagWidth);
        if (end - start < 0.1) continue;
        pieces.push({
          x: (start + end) / 2,
          z: -depth / 2 + (row + 0.5) * flagDepth,
          width: end - start,
          depth: flagDepth,
        });
      }
    }
    return pieces;
  }, [width, depth]);
  const beamCount = Math.max(3, Math.round(depth / 1.15));
  const joists = Math.max(4, Math.round(width / 0.42));
  const rugWidth = Math.min(width - 1.2, ANCHOR_HALF * 2.4);
  const rugDepth = Math.min(depth - 1.2, ANCHOR_HALF * 2.6);
  return (
    <group>
      <Rug
        width={rugWidth}
        depth={rugDepth}
        position={[0, 0.012, 0]}
        color={shade(surfaces.wainscot ?? PALETTE.walnut, -0.08)}
        field={shade(surfaces.wall, -0.22)}
      />
      <Pendant height={height} color={surfaces.wainscot ?? PALETTE.walnut} />
      {surfaces.floor === 'stone' ? (
        <>
          <Box
            size={[width, 0.18, depth]}
            position={[0, -0.09, 0]}
            color={PALETTE.stone}
            finish="stone"
          />
          {flags.map((flag, index) => (
            <Box
              key={index}
              size={[
                flag.width - 0.038,
                0.016 + seededRange(placement.locusId, index, 0, 0.006),
                flag.depth - 0.038,
              ]}
              position={[flag.x, 0.007, flag.z]}
              color={shade(
                PALETTE.stoneLight,
                seededRange(placement.locusId, index + 60, -0.09, 0.05),
              )}
              finish="stone"
              castShadow={false}
            />
          ))}
        </>
      ) : surfaces.floor === 'tile' ? (
        <TileFloor width={width} depth={depth} seed={placement.locusId} detail="high" border />
      ) : surfaces.floor === 'carpet' ? (
        <FittedCarpet
          width={width}
          depth={depth}
          seed={placement.locusId}
          detail="high"
          grain={surfaces.grain ?? 'x'}
        />
      ) : (
        <PlankFloor
          width={width}
          depth={depth}
          seed={placement.locusId}
          base={shade(PALETTE.oak, seededRange(placement.locusId, 7, -0.12, 0.06))}
          direction={surfaces.grain ?? 'x'}
          detail="high"
          border
        />
      )}
      {(['north', 'east', 'south', 'west'] as const)
        .filter((side) => side !== cutawaySide)
        .map((side) => (
          <RoomWall key={side} side={side} placement={placement} surfaces={surfaces} />
        ))}
      {[-1, 1].map((direction) => (
        <group key={direction}>
          <Box
            size={[0.1, 0.13, depth]}
            position={[direction * (width / 2 - 0.15), height - 0.065, 0]}
            color={PALETTE.walnut}
            finish="timber"
          />
          <Box
            size={[width, 0.13, 0.1]}
            position={[0, height - 0.065, direction * (depth / 2 - 0.15)]}
            color={PALETTE.walnut}
            finish="timber"
          />
        </group>
      ))}
      {Array.from({ length: beamCount }, (_, index) => {
        const z = -depth / 2 + (depth / beamCount) * (index + 0.5);
        const tone = shade(PALETTE.walnut, seededRange(placement.locusId, index + 12, -0.07, 0.05));
        return (
          <group key={index} position={[0, 0, z]}>
            <Box
              size={[width, 0.26, 0.2]}
              position={[0, height - 0.11, 0]}
              color={tone}
              finish="timber"
            />
            <Box
              size={[width, 0.05, 0.14]}
              position={[0, height - 0.245, 0]}
              color={shade(tone, -0.18)}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
      {Array.from({ length: joists }, (_, index) => (
        <Box
          key={index}
          size={[0.09, 0.13, depth]}
          position={[-width / 2 + (width / joists) * (index + 0.5), height - 0.055, 0]}
          color={shade(PALETTE.oak, seededRange(placement.locusId, index + 30, -0.06, 0.04))}
          finish="timber"
          castShadow={false}
        />
      ))}
    </group>
  );
}
