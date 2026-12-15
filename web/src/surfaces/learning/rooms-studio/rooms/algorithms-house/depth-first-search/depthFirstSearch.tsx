/**
 * Indiana Jones — depth-first search.
 *
 * One tunnel is walked to its end before anything is rewound.
 */

import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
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
import { Cone, Link, Ring, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** Pier, capital, voussoir arch, keystone and lintel — a built arch, not a hoop. */
function CaveArch({
  z,
  scale,
  color,
  fine,
}: {
  z: number;
  scale: number;
  color: string;
  fine: boolean;
}) {
  return (
    <group position={[0, 0, z]} scale={scale}>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Box
            size={[0.2, 0.06, 0.14]}
            position={[side * 0.43, 0.1, 0]}
            color={shade(color, -0.14)}
            finish="stone"
          />
          <Box
            size={[0.16, 0.56, 0.11]}
            position={[side * 0.43, 0.4, 0]}
            color={color}
            finish="stone"
          />
          <Box
            size={[0.2, 0.05, 0.14]}
            position={[side * 0.43, 0.69, 0]}
            color={shade(color, 0.1)}
            finish="stone"
          />
          {fine ? (
            <Box
              size={[0.09, 0.09, 0.02]}
              position={[side * 0.43, 0.42, 0.066]}
              color={shade(color, 0.16)}
              finish="stone"
            />
          ) : null}
        </group>
      ))}
      <Ring position={[0, 0.69, 0]} radius={0.43} tube={0.08} color={color} finish="stone" />
      <Box
        size={[0.12, 0.14, 0.13]}
        position={[0, 0.78, 0]}
        color={shade(color, 0.14)}
        finish="stone"
      />
      <Box size={[0.88, 0.11, 0.12]} position={[0, 0.9, 0]} color={color} finish="stone" />
      {fine ? (
        <Box
          size={[0.94, 0.05, 0.15]}
          position={[0, 0.97, 0]}
          color={shade(color, -0.1)}
          finish="stone"
        />
      ) : null}
    </group>
  );
}

function Indiana({
  detail,
  rig,
  torch,
}: {
  detail: CharacterDetail;
  rig: CharacterRig;
  torch: RefObject<THREE.Group | null>;
}) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.62}
      detail={detail}
      rig={rig}
      skin="#d49b6f"
      coat="#8b5a2b"
      trousers="#4d3424"
      shoes="#3a2418"
      hair="#4a2f20"
      eye="#5a6f4e"
      leftHold={
        <group position={[0, -0.02, 0]}>
          <Cylinder
            position={[0, -0.16, 0]}
            radiusTop={0.019}
            radiusBottom={0.024}
            height={0.3}
            segments={8}
            color={PALETTE.walnutDark}
            finish="timber"
          />
          <Cylinder
            position={[0, -0.29, 0]}
            radiusTop={0.032}
            radiusBottom={0.032}
            height={0.05}
            segments={8}
            color="#5a3a24"
            finish="fabric"
          />
          <group ref={torch} position={[0, -0.38, 0]}>
            <Cone
              rotation={[Math.PI, 0, 0]}
              radius={0.062}
              height={0.16}
              segments={8}
              color={PALETTE.ember}
              finish="ceramic"
              emissive={PALETTE.ember}
              emissiveIntensity={1.4}
            />
            <Cone
              position={[0, -0.03, 0]}
              rotation={[Math.PI, 0, 0]}
              radius={0.032}
              height={0.1}
              segments={7}
              color={PALETTE.lampCore}
              finish="ceramic"
              emissive={PALETTE.lampCore}
              emissiveIntensity={1.6}
            />
          </group>
        </group>
      }
    >
      {/* Fedora: brim, crown, pinch and band. */}
      <Cylinder
        position={[0, SKELETON.crown - 0.012, 0.008]}
        radiusTop={0.185}
        radiusBottom={0.185}
        height={0.026}
        segments={16}
        color="#6b4326"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.crown + 0.03, 0]}
        radiusTop={0.098}
        radiusBottom={0.118}
        height={0.084}
        segments={14}
        color="#7c4e2a"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.crown + 0.006, 0]}
        radiusTop={0.122}
        radiusBottom={0.122}
        height={0.02}
        segments={14}
        color="#4a2f1c"
        finish="fabric"
      />
      {fine ? (
        <SoftBox
          size={[0.05, 0.05, 0.13]}
          radius={0.02}
          position={[0, SKELETON.crown + 0.07, 0]}
          color="#6b4326"
          finish="fabric"
        />
      ) : null}
      {/* Satchel on a cross strap, and the whip coiled on the other hip. */}
      <Box
        size={[0.05, 0.34, 0.022]}
        position={[0.05, SKELETON.chest, 0.07]}
        rotation={[0, 0, 0.42]}
        color="#5d3d24"
        finish="fabric"
      />
      <SoftBox
        size={[0.14, 0.12, 0.06]}
        radius={0.022}
        position={[-0.16, SKELETON.hip + 0.03, 0.05]}
        color="#6a4426"
        finish="fabric"
      />
      {fine ? (
        <>
          <Box
            size={[0.14, 0.035, 0.062]}
            position={[-0.16, SKELETON.hip + 0.085, 0.052]}
            color="#4a2f1c"
            finish="fabric"
          />
          {[0, 1, 2].map((index) => (
            <Ring
              key={index}
              position={[0.16, SKELETON.hip + 0.01, 0]}
              rotation={[0, Math.PI / 2, 0]}
              radius={0.055 - index * 0.008}
              tube={0.008}
              color="#4b2d1c"
              finish="fabric"
            />
          ))}
          <SoftBox
            size={[0.15, 0.045, 0.115]}
            radius={0.02}
            position={[0, SKELETON.neck - 0.05, 0.006]}
            color="#7d5230"
            finish="fabric"
          />
        </>
      ) : null}
    </Character>
  );
}

export function IndianaDfsAnchor({ color, active, detail }: AnchorProps) {
  const explorer = useRef<THREE.Group>(null);
  const torch = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    // One tunnel, followed to its end, then rewound — the whole of DFS.
    const travel = active ? (Math.sin(time * 1.25) + 1) / 2 : 0;
    const outbound = Math.cos(time * 1.25) >= 0;
    if (explorer.current) {
      explorer.current.position.z = 0.28 - travel * 0.55;
      explorer.current.rotation.y = active && !outbound ? Math.PI : 0;
    }
    if (torch.current)
      torch.current.scale.set(1, active ? 0.88 + Math.sin(time * 11) * 0.14 : 1, 1);

    // Stride tracks his actual speed, so he slows at the dead end instead of
    // moonwalking, and the torch arm stays up the whole way.
    const speed = active ? Math.abs(Math.cos(time * 1.25)) : 0;
    poseCharacter(rig, {
      time,
      stride: speed * 0.95,
      nod: 0.14,
      turn: Math.sin(time * 0.9) * 0.22,
    });
    // Held high and out, so the flame clears his hat instead of grazing it.
    if (rig.leftArm.current) rig.leftArm.current.rotation.set(-2.55 - speed * 0.1, 0, -0.42);
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = 0.28;
  });

  return (
    <Stage color={color}>
      <Box
        size={[0.68, 0.025, 0.92]}
        position={[0, 0.09, -0.04]}
        color={PALETTE.stone}
        finish="stone"
      />
      {/* The thread he pays out behind him: the visited set, made of string. */}
      <Link
        from={[0, 0.105, 0.43]}
        to={[0, 0.105, -0.45]}
        radius={0.035}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.75 : 0.16}
      />
      <CaveArch z={-0.38} scale={1} color={PALETTE.slate} fine={fine} />
      {fine ? (
        <>
          <CaveArch z={-0.48} scale={0.72} color={shade(PALETTE.slate, -0.12)} fine={false} />
          <CaveArch z={-0.54} scale={0.48} color={shade(PALETTE.slate, -0.24)} fine={false} />
          {[0, 1, 2, 3].map((index) => (
            <Sphere
              key={index}
              position={[
                seededRange('cave-rubble', index, -0.52, 0.5),
                0.1 + seededRange('cave-rubble', index + 10, 0.01, 0.05),
                seededRange('cave-rubble', index + 20, -0.1, 0.36),
              ]}
              radius={seededRange('cave-rubble', index + 30, 0.032, 0.062)}
              segments={8}
              color={PALETTE.stoneLight}
              finish="stone"
            />
          ))}
        </>
      ) : null}
      <group ref={explorer} position={[0, 0.09, 0.28]}>
        <Indiana detail={detail} rig={rig} torch={torch} />
      </group>
    </Stage>
  );
}
