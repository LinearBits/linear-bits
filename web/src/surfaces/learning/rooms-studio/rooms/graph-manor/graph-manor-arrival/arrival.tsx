import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { Box, Cylinder, Ring } from '@linearbits/rooms-3d/shared/primitives';

export function GraphManorArrivalAnchor({ color, active, detail }: AnchorProps) {
  return (
    <group>
      <Box
        position={[0, 0.035, 0]}
        size={[0.96, 0.07, 0.62]}
        color="#40554b"
        roughness={0.7}
        metalness={0}
      />
      {[-0.3, 0.3].map((x) => (
        <Box
          key={x}
          position={[x, 0.3, -0.14]}
          size={[0.055, 0.5, 0.06]}
          color={color}
          metalness={0.65}
          roughness={0.28}
        />
      ))}
      <Ring
        position={[0, 0.55, -0.14]}
        radius={0.3}
        tube={0.028}
        radialSegments={8}
        segments={24}
        arc={Math.PI}
        color={color}
        metalness={0.65}
        roughness={0.28}
      />
      <Box
        position={[0, 0.1, 0.06]}
        rotation={[-Math.PI / 2, 0, 0]}
        size={[0.54, 0.34, 0.008]}
        color="#eadfbd"
        roughness={0.85}
        metalness={0}
      />
      <Box
        position={[0, 0.108, 0.06]}
        size={[0.025, 0.008, 0.24]}
        color={color}
        emissive={color}
        emissiveIntensity={active ? 0.22 : 0}
      />
      {detail === 'high'
        ? [-0.055, 0.175].map((z) => (
            <Cylinder
              key={z}
              position={[0, 0.114, z]}
              rotation={[-Math.PI / 2, 0, 0]}
              radiusTop={0.038}
              height={0.008}
              segments={12}
              color="#397769"
              roughness={0.7}
              metalness={0}
            />
          ))
        : null}
    </group>
  );
}
