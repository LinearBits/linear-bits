import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere, Surface, unitCone } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  CHARRED,
  IRON,
  IRON_PALE,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const PEG_COUNT = 12;
const PEG_PITCH = 0.105;
const FIRST_PEG_X = -((PEG_COUNT - 1) / 2) * PEG_PITCH;
const READ_ORDER = [3, 0, 11, 5, 9, 1];
const READ_BEAT = 0.62;
const DIGIT_SEGMENTS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5],
  [1, 2],
  [0, 1, 6, 4, 3],
  [0, 1, 6, 2, 3],
  [5, 6, 1, 2],
  [0, 5, 6, 2, 3],
  [0, 5, 6, 4, 2, 3],
  [0, 1, 2],
  [0, 1, 2, 3, 4, 5, 6],
  [0, 1, 2, 3, 5, 6],
];
const SEGMENT_POSITIONS: [number, number][] = [
  [0, 0.024],
  [0.015, 0.012],
  [0.015, -0.012],
  [0, -0.024],
  [-0.015, -0.012],
  [-0.015, 0.012],
  [0, 0],
];

function PegNumber({ value }: { value: number }) {
  const digits = String(value).split('').map(Number);
  return (
    <group>
      <Box size={[0.083, 0.075, 0.012]} color={TIMBER_PALE} finish="timber" castShadow={false} />
      {digits.map((digit, digitIndex) => (
        <group
          key={digitIndex}
          position={[(digitIndex - (digits.length - 1) / 2) * 0.037, 0, 0.009]}
        >
          {DIGIT_SEGMENTS[digit]!.map((segment) => {
            const [x, y] = SEGMENT_POSITIONS[segment]!;
            const horizontal = segment === 0 || segment === 3 || segment === 6;
            return (
              <Box
                key={segment}
                position={[x, y, 0]}
                size={horizontal ? [0.028, 0.004, 0.004] : [0.004, 0.023, 0.004]}
                color={CHARRED}
                finish="timber"
                castShadow={false}
              />
            );
          })}
        </group>
      ))}
    </group>
  );
}

export function BootPegRailAnchor({ color, active, detail }: AnchorProps) {
  const pointer = useRef<THREE.Group>(null);
  const high = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    if (!pointer.current) return;
    const beat = active ? clock.elapsedTime / READ_BEAT : 0;
    const slot = active ? READ_ORDER[Math.floor(beat) % READ_ORDER.length]! : 3;
    pointer.current.position.x = FIRST_PEG_X + slot * PEG_PITCH;
  });

  return (
    <group>
      {[-0.66, 0.66].map((x) => (
        <group key={x}>
          <Box
            position={[x, 0.38, 0]}
            size={[0.08, 0.76, 0.17]}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box position={[x, 0.1, 0.11]} size={[0.16, 0.06, 0.28]} color={TIMBER} finish="timber" />
          <Cylinder
            position={[x, 0.74, 0]}
            radiusTop={0.045}
            radiusBottom={0.055}
            height={0.055}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
          />
        </group>
      ))}
      <Box position={[0, 0.51, 0]} size={[1.4, 0.27, 0.13]} color={TIMBER} finish="timber" />
      <Box
        position={[0, 0.63, 0.075]}
        size={[1.38, 0.028, 0.022]}
        color={TIMBER_PALE}
        finish="timber"
      />
      <Box
        position={[0, 0.28, 0.035]}
        size={[1.38, 0.075, 0.12]}
        color={TIMBER_DARK}
        finish="timber"
      />
      <Box position={[0, 0.76, 0.02]} size={[1.36, 0.027, 0.05]} color={IRON} finish="iron" />
      {Array.from({ length: PEG_COUNT }, (_, index) => {
        const x = FIRST_PEG_X + index * PEG_PITCH;
        return (
          <group key={index} position={[x, 0, 0]}>
            <Cylinder
              position={[0, 0.53, 0.16]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.015}
              radiusBottom={0.015}
              height={0.2}
              segments={8}
              color={IRON}
              finish="iron"
            />
            <Sphere
              position={[0, 0.53, 0.27]}
              radius={0.025}
              segments={10}
              color={IRON_PALE}
              finish="iron"
            />
            {high ? (
              <group position={[0, 0.37, 0.074]}>
                <PegNumber value={index} />
              </group>
            ) : null}
          </group>
        );
      })}
      <group ref={pointer} position={[FIRST_PEG_X + 3 * PEG_PITCH, 0, 0]}>
        <Box
          position={[0, 0.8, 0.02]}
          size={[0.08, 0.05, 0.09]}
          color={PALETTE.brassDark}
          finish="brass"
        />
        <mesh
          position={[0, 0.69, 0.06]}
          rotation={[Math.PI, 0, 0]}
          scale={[0.04, 0.07, 0.04]}
          geometry={unitCone(8)}
          castShadow
        >
          <Surface color={color} finish="brass" {...lit(color, active, 0.3, 1.4)} />
        </mesh>
      </group>
      {high ? (
        <group position={[0, 0.045, 0.32]}>
          <Box size={[1.08, 0.08, 0.1]} color={TIMBER_DARK} finish="timber" />
          {Array.from({ length: 16 }, (_, index) => (
            <Box
              key={index}
              position={[(index - 7.5) * 0.065, 0.05, 0]}
              size={[0.012, 0.07, 0.075]}
              color={IRON}
              finish="iron"
            />
          ))}
        </group>
      ) : null}
    </group>
  );
}
