import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { TIMBER, TIMBER_DARK, TIMBER_PALE } from '@linearbits/rooms-3d/shared/cabinPrimitives';

const GRID_SIZE = 8;
const PATCH_STEP = 0.146;
const FIRST_PATCH = -((GRID_SIZE - 1) / 2) * PATCH_STEP;
const FABRICS = ['#c87669', '#dcc68f', '#88aeb0', '#a89bc1', '#d7ab83'];
const REST_ROW = 2;
const REST_COLUMN = 5;

export function PatchworkQuiltAnchor({ color, active, detail }: AnchorProps) {
  const rowBand = useRef<THREE.Group>(null);
  const columnBand = useRef<THREE.Group>(null);
  const selectedPatch = useRef<THREE.Group>(null);

  useActiveFrame(active, ({ clock }) => {
    const cell = active
      ? Math.floor(clock.elapsedTime / 0.46) % (GRID_SIZE * GRID_SIZE)
      : REST_ROW * GRID_SIZE + REST_COLUMN;
    const row = Math.floor(cell / GRID_SIZE);
    const column = cell % GRID_SIZE;
    const x = FIRST_PATCH + column * PATCH_STEP;
    const z = FIRST_PATCH + row * PATCH_STEP;
    if (rowBand.current) rowBand.current.position.z = z;
    if (columnBand.current) columnBand.current.position.x = x;
    if (selectedPatch.current) selectedPatch.current.position.set(x, 0.072, z);
  });

  return (
    <group>
      {[-0.59, 0.59].map((x) => (
        <group key={x}>
          <Box
            position={[x, 0.29, -0.39]}
            size={[0.07, 0.55, 0.08]}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box
            position={[x, 0.16, 0.43]}
            size={[0.07, 0.29, 0.08]}
            color={TIMBER_DARK}
            finish="timber"
          />
        </group>
      ))}
      <group position={[0, 0.49, 0]} rotation={[0.55, 0, 0]}>
        <Box position={[0, 0.002, 0]} size={[1.19, 0.025, 1.19]} color="#eee0c5" finish="fabric" />
        {Array.from({ length: GRID_SIZE }, (_, row) =>
          Array.from({ length: GRID_SIZE }, (_, column) => (
            <Box
              key={`${row}:${column}`}
              position={[FIRST_PATCH + column * PATCH_STEP, 0.024, FIRST_PATCH + row * PATCH_STEP]}
              size={[0.14, 0.014, 0.14]}
              color={FABRICS[(row * 3 + column * 2) % FABRICS.length]!}
              finish="fabric"
              castShadow={false}
            />
          )),
        )}
        {Array.from({ length: GRID_SIZE + 1 }, (_, seam) => {
          const coordinate = FIRST_PATCH - PATCH_STEP / 2 + seam * PATCH_STEP;
          return (
            <group key={seam}>
              <Box
                position={[coordinate, 0.036, 0]}
                size={[0.007, 0.005, 1.17]}
                color="#f3e6d0"
                finish="fabric"
                castShadow={false}
              />
              <Box
                position={[0, 0.036, coordinate]}
                size={[1.17, 0.005, 0.007]}
                color="#f3e6d0"
                finish="fabric"
                castShadow={false}
              />
            </group>
          );
        })}
        <Box
          position={[0, 0.02, -0.63]}
          size={[1.36, 0.085, 0.075]}
          color={TIMBER}
          finish="timber"
        />
        <Box
          position={[0, 0.02, 0.63]}
          size={[1.36, 0.085, 0.075]}
          color={TIMBER}
          finish="timber"
        />
        <Box
          position={[-0.63, 0.02, 0]}
          size={[0.075, 0.085, 1.29]}
          color={TIMBER}
          finish="timber"
        />
        <Box
          position={[0.63, 0.02, 0]}
          size={[0.075, 0.085, 1.29]}
          color={TIMBER}
          finish="timber"
        />
        <Box
          position={[0, 0.069, -0.63]}
          size={[1.32, 0.01, 0.04]}
          color={TIMBER_PALE}
          finish="timber"
          castShadow={false}
        />
        {detail === 'high'
          ? Array.from({ length: GRID_SIZE }, (_, column) => (
              <Sphere
                key={column}
                position={[FIRST_PATCH + column * PATCH_STEP, 0.08, -0.63]}
                radius={0.011}
                segments={7}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            ))
          : null}
        <group ref={rowBand} position={[0, 0, FIRST_PATCH + REST_ROW * PATCH_STEP]}>
          <Box
            size={[1.17, 0.008, 0.14]}
            position={[0, 0.047, 0]}
            color={color}
            opacity={0.28}
            transparent
            castShadow={false}
          />
        </group>
        <group ref={columnBand} position={[FIRST_PATCH + REST_COLUMN * PATCH_STEP, 0, 0]}>
          <Box
            size={[0.14, 0.008, 1.17]}
            position={[0, 0.052, 0]}
            color={color}
            opacity={0.28}
            transparent
            castShadow={false}
          />
        </group>
        <group
          ref={selectedPatch}
          position={[
            FIRST_PATCH + REST_COLUMN * PATCH_STEP,
            0.072,
            FIRST_PATCH + REST_ROW * PATCH_STEP,
          ]}
        >
          <Box
            size={[0.13, 0.01, 0.13]}
            color={color}
            emissive={color}
            emissiveIntensity={active ? 0.35 : 0.12}
            opacity={0.72}
            transparent
            castShadow={false}
          />
        </group>
      </group>
    </group>
  );
}
