/**
 * Neo — bit manipulation.
 *
 * Giant glowing zeroes and ones flip under his hands.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Character,
  poseCharacter,
  SKELETON,
  useCharacterRig,
  type CharacterDetail,
  type CharacterRig,
} from '@linearbits/rooms-3d/shared/character';
import { Ring, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

const MATRIX_GREEN = '#39ff88';

function Digit({ value, color, active }: { value: 0 | 1; color: string; active: boolean }) {
  const emissiveIntensity = active ? 1.1 : 0.22;
  return (
    <group>
      {value === 0 ? (
        <Ring
          radius={0.115}
          tube={0.035}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={emissiveIntensity}
        />
      ) : (
        <>
          <Box
            size={[0.06, 0.25, 0.055]}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={emissiveIntensity}
          />
          <Box
            size={[0.13, 0.05, 0.055]}
            position={[-0.025, -0.115, 0]}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={emissiveIntensity}
          />
        </>
      )}
    </group>
  );
}

/** A slate tile with a 0 on one face and a 1 on the other — one flippable bit. */
function BitTile({
  color,
  active,
  zero,
  fine,
}: {
  color: string;
  active: boolean;
  zero: boolean;
  fine: boolean;
}) {
  return (
    <group>
      <SoftBox size={[0.28, 0.35, 0.055]} radius={0.035} color={PALETTE.slate} finish="stone" />
      {fine ? (
        <>
          <Box
            size={[0.3, 0.02, 0.075]}
            position={[0, 0.177, 0]}
            color={shade(PALETTE.slate, 0.2)}
            finish="iron"
          />
          <Box
            size={[0.3, 0.02, 0.075]}
            position={[0, -0.177, 0]}
            color={shade(PALETTE.slate, 0.2)}
            finish="iron"
          />
        </>
      ) : null}
      <group position={[0, 0, 0.04]}>
        <Digit value={zero ? 0 : 1} color={color} active={active} />
      </group>
      <group position={[0, 0, -0.04]} rotation={[0, Math.PI, 0]}>
        <Digit value={zero ? 1 : 0} color={color} active={active} />
      </group>
    </group>
  );
}

function Neo({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.78}
      detail={detail}
      rig={rig}
      skin="#c48b68"
      coat="#101413"
      trousers="#080a0a"
      shoes="#0b0d0d"
      hair="#241b17"
      eye="#3d5a4a"
      stance="wide"
    >
      {/* The duster: a back panel plus two front skirts, cut away at the centre
          so the legs still read when he throws himself sideways. */}
      <Box
        size={[0.32, 0.5, 0.028]}
        position={[0, SKELETON.hip - 0.04, -0.085]}
        color="#0b0e0e"
        finish="fabric"
      />
      <Box
        size={[0.1, 0.44, 0.028]}
        position={[-0.135, SKELETON.hip - 0.06, 0.072]}
        rotation={[0, 0, 0.07]}
        color="#0b0e0e"
        finish="fabric"
      />
      <Box
        size={[0.1, 0.44, 0.028]}
        position={[0.135, SKELETON.hip - 0.06, 0.072]}
        rotation={[0, 0, -0.07]}
        color="#0b0e0e"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.neck - 0.004, -0.008]}
        radiusTop={0.082}
        radiusBottom={0.066}
        height={0.104}
        segments={12}
        color="#0d1010"
        finish="fabric"
      />
      {/* Shades hung on the brow line: a bridge, two lenses, two temples. */}
      <Box
        size={[0.192, 0.016, 0.026]}
        position={[0, SKELETON.head + 0.044, 0.096]}
        color="#101414"
        finish="iron"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.074, 0.032, 0.02]}
          radius={0.008}
          position={[side * 0.05, SKELETON.head + 0.024, 0.101]}
          rotation={[0, side * -0.2, side * -0.07]}
          color={MATRIX_GREEN}
          finish="glass"
          emissive={MATRIX_GREEN}
          emissiveIntensity={0.55}
        />
      ))}
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.018, 0.012, 0.096]}
              position={[side * 0.106, SKELETON.head + 0.036, 0.046]}
              color="#101414"
              finish="iron"
            />
          ))}
          <Box
            size={[0.15, 0.02, 0.022]}
            position={[0, SKELETON.chest + 0.055, 0.078]}
            color="#181f1c"
            finish="fabric"
          />
          <Box
            size={[0.23, 0.028, 0.14]}
            position={[0, SKELETON.waist - 0.042, 0]}
            color="#0a0c0c"
            finish="polishedTimber"
          />
        </>
      ) : null}
    </Character>
  );
}

export function NeoBitTricksAnchor({ color, active, detail }: AnchorProps) {
  const leftBit = useRef<THREE.Group>(null);
  const rightBit = useRef<THREE.Group>(null);
  const orbit = useRef<(THREE.Group | null)[]>([]);
  const neo = useCharacterRig();
  const fine = detail === 'high';

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const flip = active ? (Math.sin(time * 1.8) + 1) * 0.5 : 0;
    if (leftBit.current) leftBit.current.rotation.y = 0.18 + flip * Math.PI;
    if (rightBit.current) rightBit.current.rotation.y = -0.18 - flip * Math.PI;
    // The small bits do not flip together: a mask flips the bits it selects and
    // leaves the rest alone, so each carries its own offset.
    orbit.current.forEach((tile, index) => {
      if (!tile) return;
      tile.rotation.y = active ? (Math.sin(time * 1.4 + index * 1.7) + 1) * 0.5 * Math.PI : 0;
    });

    // The dodge: he leans away, the arms counter-balance, the knees take the
    // weight. Nothing slides on a rail — every part of it is a joint.
    const dodge = active ? Math.sin(time * 1.1) : 0;
    const drop = active ? (Math.cos(time * 1.1) + 1) * 0.5 : 0;
    poseCharacter(neo, { time, stride: 0, blink: false });
    if (neo.root.current) {
      neo.root.current.rotation.x = -0.32 * Math.abs(dodge);
      neo.root.current.rotation.y = dodge * 0.34;
      neo.root.current.rotation.z = dodge * 0.12;
    }
    if (neo.leftArm.current)
      neo.leftArm.current.rotation.set(-0.5 - drop * 0.5, 0, -0.85 - dodge * 0.3);
    if (neo.rightArm.current)
      neo.rightArm.current.rotation.set(-0.3 + drop * 0.5, 0, 0.9 - dodge * 0.3);
    if (neo.leftForearm.current) neo.leftForearm.current.rotation.x = -0.5 - drop * 0.4;
    if (neo.rightForearm.current) neo.rightForearm.current.rotation.x = -0.75 + drop * 0.4;
    if (neo.leftLeg.current) neo.leftLeg.current.rotation.set(-0.24 * drop, 0, -0.1);
    if (neo.rightLeg.current) neo.rightLeg.current.rotation.set(0.3 * drop, 0, 0.1);
    if (neo.leftShin.current) neo.leftShin.current.rotation.x = 0.3 * drop;
    if (neo.rightShin.current) neo.rightShin.current.rotation.x = 0.12 * drop;
  });

  return (
    <Stage color={color}>
      {fine
        ? [-0.5, -0.38, 0.38, 0.5].map((x, index) => (
            <Box
              key={x}
              size={[0.012, 0.5 - index * 0.04, 0.012]}
              position={[x, 0.55, -0.3]}
              color={MATRIX_GREEN}
              finish="ceramic"
              emissive={MATRIX_GREEN}
              emissiveIntensity={active ? 0.7 : 0.16}
            />
          ))
        : null}
      <group ref={leftBit} position={[-0.41, 0.68, 0.04]} rotation={[0, 0.18, 0]}>
        <BitTile color={MATRIX_GREEN} active={active} zero fine={fine} />
      </group>
      <group ref={rightBit} position={[0.41, 0.68, 0.04]} rotation={[0, -0.18, 0]}>
        <BitTile color={MATRIX_GREEN} active={active} zero={false} fine={fine} />
      </group>
      {fine
        ? (
            [
              [-0.3, 1.02, -0.16],
              [0.3, 1.02, -0.16],
              [0, 1.12, -0.26],
            ] as const
          ).map(([x, y, z], index) => (
            <group
              key={x}
              ref={(node) => {
                orbit.current[index] = node;
              }}
              position={[x, y, z]}
              scale={0.4}
            >
              <BitTile color={MATRIX_GREEN} active={active} zero={index % 2 === 0} fine={false} />
            </group>
          ))
        : null}
      <group position={[0, 0.08, 0.07]}>
        <Neo detail={detail} rig={neo} />
      </group>
    </Stage>
  );
}
