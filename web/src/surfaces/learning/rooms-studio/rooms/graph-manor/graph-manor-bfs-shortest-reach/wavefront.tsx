import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { Box, Ring, Sphere, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';

const JUNCTIONS: { position: [number, number]; reached: boolean }[] = [
  { position: [-0.43, 0.23], reached: true },
  { position: [0, 0.23], reached: true },
  { position: [0.43, 0.23], reached: true },
  { position: [0.43, -0.23], reached: true },
  { position: [-0.43, -0.23], reached: false },
];

const CORRIDORS: { start: [number, number]; end: [number, number] }[] = [
  { start: JUNCTIONS[0]!.position, end: JUNCTIONS[1]!.position },
  { start: JUNCTIONS[1]!.position, end: JUNCTIONS[2]!.position },
  { start: JUNCTIONS[2]!.position, end: JUNCTIONS[3]!.position },
];

function Hedge({ position, size }: { position: Vec3; size: Vec3 }) {
  return (
    <group position={position}>
      <Box size={size} color="#315b3a" roughness={0.95} />
      <Box
        position={[0, size[1] / 2, 0]}
        size={[size[0] + 0.025, 0.055, size[2] + 0.025]}
        color="#6c9b55"
        roughness={1}
      />
    </group>
  );
}

function Gigabyte() {
  return (
    <group position={[-0.43, 0.1, 0.23]}>
      <Box position={[0, 0.1, 0]} size={[0.19, 0.19, 0.16]} color="#f2d281" metalness={0.12} />
      <Box position={[-0.045, 0.125, 0.086]} size={[0.025, 0.035, 0.01]} color="#17382e" />
      <Box position={[0.045, 0.125, 0.086]} size={[0.025, 0.035, 0.01]} color="#17382e" />
      <Box position={[0, 0.07, 0.086]} size={[0.07, 0.012, 0.01]} color="#a2713e" />
      <Box position={[0, 0.207, 0]} size={[0.14, 0.025, 0.12]} color="#fff0b9" />
    </group>
  );
}

export function GraphManorWavefrontAnchor({ color, active, detail }: AnchorProps) {
  return (
    <group>
      <Box position={[0, 0.035, 0]} size={[1.28, 0.07, 1.08]} color="#19382e" roughness={0.85} />
      {CORRIDORS.map(({ start, end }, corridor) => {
        const horizontal = start[1] === end[1];
        return (
          <group key={corridor}>
            <Box
              position={[(start[0] + end[0]) / 2, 0.076, (start[1] + end[1]) / 2]}
              size={horizontal ? [0.43, 0.014, 0.13] : [0.13, 0.014, 0.46]}
              color="#a99469"
              roughness={1}
            />
            {Array.from({ length: 6 }, (_, stone) => {
              const step = (stone + 1) / 7;
              return (
                <Box
                  key={stone}
                  position={[
                    start[0] + (end[0] - start[0]) * step,
                    0.09,
                    start[1] + (end[1] - start[1]) * step,
                  ]}
                  size={horizontal ? [0.042, 0.018, 0.09] : [0.09, 0.018, 0.042]}
                  color="#e4d5ac"
                  roughness={0.9}
                />
              );
            })}
          </group>
        );
      })}
      <Hedge position={[-0.59, 0.19, 0]} size={[0.07, 0.23, 0.78]} />
      <Hedge position={[0, 0.19, -0.48]} size={[1.2, 0.23, 0.07]} />
      <Hedge position={[-0.25, 0.19, -0.02]} size={[0.54, 0.23, 0.07]} />
      <Hedge position={[-0.11, 0.19, -0.25]} size={[0.07, 0.23, 0.37]} />
      {JUNCTIONS.slice(1).map(({ position: [x, z], reached }, index) => (
        <group key={index}>
          {!reached ? (
            <Box position={[x, 0.22, z]} size={[0.055, 0.3, 0.055]} color="#53655d" />
          ) : null}
          <Sphere
            position={[x, reached ? 0.13 : 0.4, z]}
            radius={0.077}
            segments={detail === 'high' ? 16 : 10}
            color={reached ? color : '#85918a'}
            emissive={reached ? color : '#000000'}
            emissiveIntensity={reached && active ? 0.25 : 0}
            roughness={0.45}
            metalness={0.05}
          />
        </group>
      ))}
      <Gigabyte />
      {(detail === 'high' ? [0.17, 0.29] : [0.23]).map((radius) => (
        <Ring
          key={radius}
          position={[-0.43, 0.081, 0.23]}
          rotation={[-Math.PI / 2, 0, 0]}
          radius={radius}
          tube={0.009}
          radialSegments={5}
          segments={32}
          color="#a7e2cd"
          emissive={color}
          emissiveIntensity={active ? 0.35 : 0.08}
        />
      ))}
    </group>
  );
}
