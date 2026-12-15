/**
 * Two pointers — Holmes and Watson down the hall.
 *
 * Two detectives walk toward each other from opposite ends of the hallway.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, SoftBox } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { poseCharacter, useCharacterRig } from '@linearbits/rooms-3d/shared/character';
import { glow } from '@linearbits/rooms-3d/shared/glow';
import { Detective } from '@linearbits/rooms-3d/shared/detective';

export function TwoPointersCrossover({ color, active, detail }: AnchorProps) {
  const sherlock = useRef<THREE.Group>(null);
  const watson = useRef<THREE.Group>(null);
  const holmesRig = useCharacterRig();
  const watsonRig = useCharacterRig();
  const hi = detail === 'high';

  useActiveFrame(active, (state) => {
    const left = sherlock.current;
    const right = watson.current;
    if (!left || !right) return;
    const time = active ? state.clock.elapsedTime : 0;
    // The pair close on each other and ease to a stop nose to nose, which is the
    // pattern: two cursors converging from both ends of a sorted range.
    const closing = active ? 0.5 - Math.cos(time * 1.9) * 0.5 : 0;
    // Stride follows the SPEED of the closing, not its distance — they slow
    // down as they meet instead of moonwalking on the spot.
    const speed = active ? Math.abs(Math.sin(time * 1.9)) : 0;
    left.position.x = -0.49 + closing * 0.29;
    right.position.x = 0.49 - closing * 0.29;
    // Each looks across the rail at the other as they get close.
    const attention = closing * 0.34;
    poseCharacter(holmesRig, { time, stride: speed, turn: attention, phase: 0 });
    poseCharacter(watsonRig, { time, stride: speed, turn: -attention, phase: Math.PI });
  });

  return (
    <group rotation={[0, Math.PI / 4, 0]}>
      <SoftBox
        size={[1.24, 0.07, 0.56]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color={PALETTE.walnutDark}
        finish="polishedTimber"
      />
      {Array.from({ length: hi ? 7 : 4 }, (_, index) => (
        <Box
          key={index}
          size={[0.02, 0.012, 0.48]}
          position={[-0.54 + index * (1.08 / (hi ? 6 : 3)), 0.078, 0]}
          color={PALETTE.brassDark}
          finish="brass"
        />
      ))}
      <Box
        size={[0.06, 0.98, 0.1]}
        position={[-0.59, 0.57, -0.24]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[0.06, 0.98, 0.1]}
        position={[0.59, 0.57, -0.24]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[1.24, 0.07, 0.1]}
        position={[0, 1.04, -0.24]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[0.08, 0.06, 0.2]}
        position={[0, 0.105, -0.04]}
        rotation={[0, 0.55, 0]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <Box
        size={[0.08, 0.06, 0.2]}
        position={[0, 0.105, -0.04]}
        rotation={[0, -0.55, 0]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <group ref={sherlock} position={[-0.49, 0.07, -0.11]} rotation={[0, -0.22, 0]}>
        <Detective scale={0.67} detail={detail} rig={holmesRig} />
      </group>
      <group ref={watson} position={[0.49, 0.07, 0.12]} rotation={[0, 0.22, 0]}>
        <Detective scale={0.67} mirror watson detail={detail} rig={watsonRig} />
      </group>
    </group>
  );
}
