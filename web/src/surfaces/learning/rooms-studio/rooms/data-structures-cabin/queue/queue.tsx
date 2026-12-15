import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import {
  CHARRED,
  IRON,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const HOOKS = [-0.55, -0.33, -0.11, 0.11, 0.33, 0.55];
const WOOL = ['#d5a66d', '#bd8367', '#9a8dba', '#719ca0', '#6793ad'];

function MittenPair({ color, detail }: { color: string; detail: 'low' | 'high' }) {
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.045, 0, 0]}>
          <SoftBox
            position={[0, -0.11, 0]}
            size={[0.07, 0.15, 0.055]}
            radius={0.024}
            color={color}
            finish="fabric"
          />
          <SoftBox
            position={[side * 0.045, -0.125, 0.002]}
            rotation={[0, 0, side * 0.38]}
            size={[0.038, 0.072, 0.047]}
            radius={0.016}
            color={color}
            finish="fabric"
          />
          <Box
            position={[0, -0.035, 0]}
            size={[0.077, 0.035, 0.06]}
            color={TIMBER_PALE}
            finish="fabric"
          />
          {detail === 'high' ? (
            <Box
              position={[0, -0.057, 0.032]}
              size={[0.055, 0.008, 0.004]}
              color={CHARRED}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

function SockPair({ color }: { color: string }) {
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.045, 0, 0]}>
          <SoftBox
            position={[0, -0.12, 0]}
            size={[0.063, 0.19, 0.045]}
            radius={0.018}
            color={color}
            finish="fabric"
          />
          <SoftBox
            position={[side * 0.014, -0.22, 0.023]}
            size={[0.09, 0.048, 0.095]}
            radius={0.02}
            color={color}
            finish="fabric"
          />
          <Box
            position={[0, -0.025, 0]}
            size={[0.066, 0.025, 0.05]}
            color={TIMBER_PALE}
            finish="fabric"
          />
        </group>
      ))}
    </group>
  );
}

export function MittenRailAnchor({ active, detail }: AnchorProps) {
  return (
    <group>
      <Box position={[0, 0.22, -0.25]} size={[0.77, 0.43, 0.48]} color={IRON} finish="iron" />
      <Box position={[0, 0.45, -0.25]} size={[0.82, 0.045, 0.53]} color={CHARRED} finish="iron" />
      <Box
        position={[0, 0.19, 0.001]}
        size={[0.44, 0.24, 0.018]}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Box
        position={[0, 0.19, 0.013]}
        size={[0.37, 0.17, 0.01]}
        color="#dd8650"
        emissive="#bd4e20"
        emissiveIntensity={active ? 0.55 : 0.3}
        castShadow={false}
      />
      <Box position={[0, 0.76, -0.34]} size={[0.14, 0.62, 0.14]} color={IRON} finish="iron" />
      {[-0.67, 0.67].map((x) => (
        <group key={x}>
          <Box
            position={[x, 0.47, -0.03]}
            size={[0.075, 0.91, 0.12]}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box position={[x, 0.08, 0.03]} size={[0.14, 0.06, 0.2]} color={TIMBER} finish="timber" />
        </group>
      ))}
      <Box position={[0, 0.88, -0.03]} size={[1.42, 0.1, 0.12]} color={TIMBER} finish="timber" />
      <Box
        position={[0, 0.91, 0.038]}
        size={[1.36, 0.024, 0.012]}
        color={TIMBER_PALE}
        finish="timber"
        castShadow={false}
      />
      {HOOKS.map((x, index) => (
        <group key={index}>
          <Cylinder
            position={[x, 0.79, 0.085]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.012}
            radiusBottom={0.012}
            height={0.19}
            segments={8}
            color={IRON}
            finish="iron"
          />
          <Sphere
            position={[x, 0.79, 0.185]}
            radius={0.019}
            segments={8}
            color={PALETTE.brassDark}
            finish="brass"
          />
          {index < WOOL.length ? (
            <group position={[x, 0.72, 0.21]}>
              {index === 2 ? (
                <SockPair color={WOOL[index]!} />
              ) : (
                <MittenPair color={WOOL[index]!} detail={detail} />
              )}
            </group>
          ) : null}
        </group>
      ))}
      {detail === 'high' ? (
        <>
          <Sphere
            position={[-0.53, 0.58, 0.29]}
            radius={0.045}
            color="#e6ede1"
            opacity={0.35}
            transparent
            castShadow={false}
          />
          <Sphere
            position={[-0.47, 0.68, 0.31]}
            radius={0.03}
            color="#e6ede1"
            opacity={0.25}
            transparent
            castShadow={false}
          />
          <Box
            position={[0.55, 0.035, 0.23]}
            size={[0.16, 0.008, 0.1]}
            color="#789aa5"
            opacity={0.45}
            transparent
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}
