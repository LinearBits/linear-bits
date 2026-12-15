import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const LANDINGS: [number, number][] = [
  [0, 0.19],
  [-0.34, 0.55],
  [0.34, 0.55],
  [-0.56, 0.93],
  [-0.13, 0.93],
  [0.13, 0.93],
  [0.56, 0.93],
];
const RUNS: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
  [2, 5],
  [2, 6],
];
const SEARCH_PATH = [0, 2, 5];

function LadderRun({ from, to }: { from: [number, number]; to: [number, number] }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const offsetX = (-dy / length) * 0.033;
  const offsetY = (dx / length) * 0.033;
  return (
    <group>
      {[-1, 1].map((side) => (
        <Strut
          key={side}
          from={[from[0] + offsetX * side, from[1] + offsetY * side, 0]}
          to={[to[0] + offsetX * side, to[1] + offsetY * side, 0]}
          radius={0.013}
          color={TIMBER}
          finish="polishedTimber"
          castShadow
        />
      ))}
      {[0.25, 0.5, 0.75].map((step) => {
        const x = from[0] + dx * step;
        const y = from[1] + dy * step;
        return (
          <Strut
            key={step}
            from={[x - offsetX, y - offsetY, 0.005]}
            to={[x + offsetX, y + offsetY, 0.005]}
            radius={0.012}
            color={TIMBER_PALE}
            finish="timber"
            castShadow
          />
        );
      })}
    </group>
  );
}

function Books({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <group position={[x, y, -0.13]} scale={scale}>
      {[-1, 0, 1].map((book) => (
        <Box
          key={book}
          position={[book * 0.044, 0.065 + (book + 1) * 0.012, 0]}
          size={[0.037, 0.13 + (book + 1) * 0.024, 0.065]}
          color={['#796252', '#a87c67', '#726b80'][book + 1]!}
          finish="fabric"
        />
      ))}
    </group>
  );
}

export function ForkingLibraryLadderAnchor({ color, active, detail }: AnchorProps) {
  const marker = useRef<THREE.Group>(null);
  useActiveFrame(active, ({ clock }) => {
    if (!marker.current) return;
    const step = active ? Math.floor(clock.elapsedTime / 0.9) % (SEARCH_PATH.length + 1) : 0;
    const [x, y] = LANDINGS[SEARCH_PATH[Math.min(step, SEARCH_PATH.length - 1)]!]!;
    marker.current.position.set(x, y + 0.055, 0.14);
    marker.current.visible = step < SEARCH_PATH.length;
  });

  return (
    <group>
      <Box position={[0, 0.035, 0]} size={[1.38, 0.07, 0.5]} color={TIMBER_DARK} finish="timber" />
      <Box
        position={[0, 0.073, 0]}
        size={[1.32, 0.012, 0.44]}
        color={TIMBER_PALE}
        finish="timber"
        castShadow={false}
      />
      {RUNS.map(([parent, child]) => (
        <LadderRun key={`${parent}:${child}`} from={LANDINGS[parent]!} to={LANDINGS[child]!} />
      ))}
      {LANDINGS.map(([x, y], index) => (
        <group key={index}>
          <Box position={[x, y, 0]} size={[0.18, 0.03, 0.24]} color={TIMBER} finish="timber" />
          <Box
            position={[x, y + 0.019, 0.02]}
            size={[0.14, 0.008, 0.19]}
            color={TIMBER_PALE}
            finish="timber"
            castShadow={false}
          />
          {index > 2 && detail === 'high' ? (
            <Books x={x} y={y + 0.018} scale={index % 2 === 1 ? 0.8 : 1.04} />
          ) : null}
        </group>
      ))}
      <group ref={marker} position={[0, 0.245, 0.14]}>
        <Sphere
          radius={0.04}
          segments={12}
          color={color}
          emissive={color}
          emissiveIntensity={active ? 0.5 : 0.15}
          finish="brass"
        />
      </group>
      <Box
        position={[0, 0.105, 0.2]}
        size={[0.18, 0.018, 0.035]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}
