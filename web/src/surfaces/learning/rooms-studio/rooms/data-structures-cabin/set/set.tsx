import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  BONE,
  CHARRED,
  IRON,
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  ease,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const HOOK_X = [-0.48, -0.16, 0.16, 0.48];
const OFFER_CYCLE = 3.2;

function Antlers({ detail }: { detail: 'low' | 'high' }) {
  return (
    <group>
      <Strut
        from={[0, 0, 0]}
        to={[0, 0.12, 0.01]}
        radius={0.022}
        color={BONE}
        finish="stone"
        castShadow
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Strut
            from={[0, 0.1, 0.01]}
            to={[side * 0.1, 0.21, 0.025]}
            radius={0.017}
            radiusEnd={0.012}
            color={BONE}
            finish="stone"
            castShadow
          />
          <Strut
            from={[side * 0.1, 0.21, 0.025]}
            to={[side * 0.17, 0.32, 0.04]}
            radius={0.012}
            radiusEnd={0.006}
            color={BONE}
            finish="stone"
            castShadow
          />
          {detail === 'high' ? (
            <Strut
              from={[side * 0.1, 0.21, 0.025]}
              to={[side * 0.075, 0.33, 0.04]}
              radius={0.01}
              radiusEnd={0.005}
              color={BONE}
              finish="stone"
              castShadow
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

export function AntlerSetAnchor({ color, active, detail }: AnchorProps) {
  const duplicate = useRef<THREE.Group>(null);

  useActiveFrame(active, ({ clock }) => {
    if (!duplicate.current) return;
    const phase = active ? (clock.elapsedTime % OFFER_CYCLE) / OFFER_CYCLE : 0;
    const offer = active ? ease((phase - 0.08) / 0.27) - ease((phase - 0.48) / 0.31) : 0;
    duplicate.current.position.set(0.25 - 0.73 * offer, 0.23 + 0.48 * offer, 0.25 - 0.13 * offer);
    duplicate.current.rotation.x = (-Math.PI / 2) * (1 - offer);
  });

  return (
    <group>
      {[-0.64, 0.64].map((x) => (
        <group key={x}>
          <Box
            position={[x, 0.43, -0.18]}
            size={[0.08, 0.85, 0.1]}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box
            position={[x, 0.06, -0.04]}
            size={[0.16, 0.07, 0.36]}
            color={TIMBER}
            finish="timber"
          />
        </group>
      ))}
      <Box position={[0, 0.75, -0.18]} size={[1.36, 0.12, 0.12]} color={TIMBER} finish="timber" />
      <Box
        position={[0, 0.82, -0.17]}
        size={[1.38, 0.025, 0.15]}
        color={TIMBER_PALE}
        finish="timber"
      />
      <Box position={[0, 0.18, 0.1]} size={[1.42, 0.09, 0.7]} color={TIMBER} finish="timber" />
      <Box
        position={[0, 0.13, 0.46]}
        size={[1.34, 0.055, 0.07]}
        color={TIMBER_DARK}
        finish="timber"
      />
      <Box
        position={[0, 0.223, 0.12]}
        size={[1.32, 0.008, 0.55]}
        color={TIMBER_PALE}
        finish="timber"
        castShadow={false}
      />
      {HOOK_X.map((x, index) => (
        <group key={index}>
          <Cylinder
            position={[x, 0.73, -0.075]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.019}
            radiusBottom={0.019}
            height={0.17}
            segments={8}
            color={IRON}
            finish="iron"
          />
          <Sphere
            position={[x, 0.73, 0.02]}
            radius={0.025}
            segments={9}
            color={PALETTE.brassDark}
            finish="brass"
          />
          <group position={[x, 0.54, -0.1]}>
            <Box
              size={[0.12, 0.07, 0.012]}
              color={TIMBER_PALE}
              finish="timber"
              castShadow={false}
            />
            {Array.from({ length: index + 1 }, (_, mark) => (
              <Box
                key={mark}
                position={[(mark - index / 2) * 0.018, 0, 0.009]}
                size={[0.007, 0.038, 0.005]}
                color={CHARRED}
                finish="timber"
                castShadow={false}
              />
            ))}
          </group>
          <group position={[x, 0.73, 0.085]} scale={index === 0 ? 1 : 0.72 + index * 0.055}>
            <Antlers detail={detail} />
          </group>
        </group>
      ))}
      <group ref={duplicate} position={[0.25, 0.23, 0.25]} rotation={[-Math.PI / 2, 0, 0]}>
        <Antlers detail={detail} />
      </group>
      <Box
        position={[-0.47, 0.232, 0.27]}
        size={[0.19, 0.008, 0.035]}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}
