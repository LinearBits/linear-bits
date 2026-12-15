import type { ComponentProps } from 'react';
import { Box, Ring, Sphere, type Vec3 } from './primitives';
import { glow } from './glow';

export function SegmentedRing(props: ComponentProps<typeof Ring>) {
  return <Ring {...props} />;
}

export function SparkBurst({
  color,
  active,
  scale = 1,
}: {
  color: string;
  active: boolean;
  scale?: number;
}) {
  return (
    <group scale={scale}>
      {Array.from({ length: 8 }, (_, index) => {
        const angle = (index / 8) * Math.PI * 2;
        return (
          <Box
            key={index}
            size={[0.018, 0.18, 0.018]}
            position={[Math.sin(angle) * 0.11, Math.cos(angle) * 0.11, 0]}
            rotation={[0, 0, -angle]}
            color={color}
            finish="ceramic"
            {...glow(color, active, 1.2)}
          />
        );
      })}
    </group>
  );
}

export function CabinetGlyph({
  kind,
  position = [0, 0, 0],
  scale = 1,
  color,
  active = false,
}: {
  kind: number;
  position?: Vec3;
  scale?: number;
  color: string;
  active?: boolean;
}) {
  const angle = (kind % 4) * (Math.PI / 4);
  return (
    <group position={position} scale={scale}>
      <Box
        size={[0.055, 0.009, 0.012]}
        rotation={[0, 0, angle]}
        color={color}
        finish="ceramic"
        {...glow(color, active, 0.65)}
      />
      <Box
        size={[0.055, 0.009, 0.012]}
        rotation={[0, 0, angle + Math.PI / 2]}
        color={color}
        finish="ceramic"
        {...glow(color, active, 0.65)}
      />
      {kind % 2 === 0 ? (
        <Sphere radius={0.012} color={color} finish="ceramic" {...glow(color, active, 0.65)} />
      ) : null}
    </group>
  );
}

const DIGIT_SEGMENTS: Record<number, readonly number[]> = {
  0: [0, 1, 2, 3, 4, 5],
  1: [1, 2],
  2: [0, 1, 3, 4, 6],
  3: [0, 1, 2, 3, 6],
  4: [1, 2, 5, 6],
  5: [0, 2, 3, 5, 6],
  6: [0, 2, 3, 4, 5, 6],
  7: [0, 1, 2],
  8: [0, 1, 2, 3, 4, 5, 6],
  9: [0, 1, 2, 5, 6],
};

export function Digit({
  value,
  position,
  scale = 1,
  color,
}: {
  value: number;
  position: Vec3;
  scale?: number;
  color: string;
}) {
  const segments: ReadonlyArray<{ position: Vec3; size: Vec3 }> = [
    { position: [0, 0.1, 0], size: [0.09, 0.018, 0.014] },
    { position: [0.045, 0.055, 0], size: [0.018, 0.09, 0.014] },
    { position: [0.045, -0.055, 0], size: [0.018, 0.09, 0.014] },
    { position: [0, -0.1, 0], size: [0.09, 0.018, 0.014] },
    { position: [-0.045, -0.055, 0], size: [0.018, 0.09, 0.014] },
    { position: [-0.045, 0.055, 0], size: [0.018, 0.09, 0.014] },
    { position: [0, 0, 0], size: [0.09, 0.018, 0.014] },
  ];
  return (
    <group position={position} scale={scale}>
      {(DIGIT_SEGMENTS[value] ?? DIGIT_SEGMENTS[8]!).map((index) => (
        <Box
          key={index}
          size={segments[index]!.size}
          position={segments[index]!.position}
          color={color}
          finish="fabric"
        />
      ))}
    </group>
  );
}
