/**
 * Sliding window — the frame across the mural.
 *
 * The Mona Lisa pushes a glowing frame that slides across a mural.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import { Box, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Character,
  poseCharacter,
  SKELETON,
  useCharacterRig,
} from '@linearbits/rooms-3d/shared/character';
import { glow } from '@linearbits/rooms-3d/shared/glow';

export function SlidingWindowCrossover({ color, active, detail }: AnchorProps) {
  const frame = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const hi = detail === 'high';

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const swing = active ? Math.sin(time * 1.25) : -0.6;
    const slide = 0.02 + swing * 0.11;
    if (frame.current) frame.current.position.x = slide;

    // Her hand stays on the leading stile: the window is pushed, not carried.
    const track = (swing + 1) / 2;
    poseCharacter(rig, { time, stride: 0, turn: 0.16 + track * 0.2, nod: 0.04, breath: 0.9 });
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -1.34 - track * 0.1;
      rig.rightArm.current.rotation.z = 0.42 + track * 0.62;
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.28 + track * 0.12;
    if (rig.leftArm.current) rig.leftArm.current.rotation.z = -0.2;
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.3;
  });

  return (
    <group>
      <SoftBox
        size={[1.24, 0.08, 0.32]}
        radius={0.02}
        position={[0, 0.04, 0]}
        color={PALETTE.stone}
        finish="stone"
      />
      <Box
        size={[1.12, 0.84, 0.06]}
        position={[0, 0.59, -0.19]}
        color="#60715a"
        finish="paintedTrim"
      />
      {/* Rail, sill and skirting, so the wall is a room and not a backdrop. */}
      <Box
        size={[1.16, 0.05, 0.09]}
        position={[0, 1.0, -0.185]}
        color="#e6dcc4"
        finish="paintedTrim"
      />
      <Box
        size={[1.16, 0.05, 0.11]}
        position={[0, 0.2, -0.183]}
        color="#e6dcc4"
        finish="paintedTrim"
      />
      {hi ? (
        <>
          <Sphere
            position={[-0.42, 0.82, -0.145]}
            radius={0.12}
            scale={[1.4, 0.75, 0.2]}
            color="#a8b98a"
            finish="fabric"
          />
          <Sphere
            position={[0.33, 0.38, -0.145]}
            radius={0.18}
            scale={[1.3, 0.5, 0.2]}
            color="#4f6550"
            finish="fabric"
          />
          <Box
            size={[0.19, 0.13, 0.02]}
            position={[0.39, 0.79, -0.145]}
            color="#c7a563"
            finish="paintedTrim"
          />
          <Box
            size={[1.1, 0.03, 0.03]}
            position={[0, 1.05, -0.13]}
            color={PALETTE.brass}
            finish="brass"
          />
        </>
      ) : null}

      <group position={[-0.46, 0.08, 0.11]} rotation={[0, -0.1, 0]}>
        <Character
          grounded={PALETTE.stone}
          scale={0.72}
          detail={detail}
          rig={rig}
          skin="#c9956f"
          coat="#3a3326"
          sleeves="#463d2d"
          trousers="#2f2a22"
          shoes="#241d18"
          hair="#241b16"
          eye="#5b4a3a"
          tailored={false}
          stance="wide"
        >
          {/* Housekeeper's apron and cap: pinafore, waistband, ties. */}
          <SoftBox
            size={[0.2, 0.34, 0.03]}
            radius={0.014}
            position={[0, SKELETON.waist + 0.02, 0.075]}
            color="#ddd3bd"
            finish="fabric"
          />
          <Box
            size={[0.24, 0.028, 0.05]}
            position={[0, SKELETON.waist - 0.06, 0.068]}
            color="#c5b99f"
            finish="fabric"
          />
          <Sphere
            position={[0, SKELETON.crown - 0.02, -0.01]}
            radius={0.125}
            scale={[1, 0.5, 1]}
            segments={12}
            color="#efe7d2"
            finish="fabric"
          />
          {hi ? (
            <Sphere
              position={[0, SKELETON.head + 0.07, -0.1]}
              radius={0.075}
              scale={[1, 0.9, 0.7]}
              segments={10}
              color="#efe7d2"
              finish="fabric"
            />
          ) : null}
        </Character>
      </group>

      <group ref={frame} position={[-0.04, 0, 0.13]}>
        <Box
          size={[0.055, 0.8, 0.08]}
          position={[-0.25, 0.6, 0]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.25)}
        />
        <Box
          size={[0.055, 0.8, 0.08]}
          position={[0.25, 0.6, 0]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.25)}
        />
        <Box
          size={[0.55, 0.055, 0.08]}
          position={[0, 0.22, 0]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.25)}
        />
        <Box
          size={[0.55, 0.055, 0.08]}
          position={[0, 0.98, 0]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.25)}
        />
        {hi ? (
          <>
            <Box
              size={[0.03, 0.76, 0.05]}
              position={[0, 0.6, 0]}
              color={color}
              finish="ceramic"
              {...glow(color, active, 0.9)}
            />
            <Sphere
              position={[-0.25, 0.6, 0.06]}
              radius={0.032}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
            />
          </>
        ) : null}
      </group>
    </group>
  );
}
