/**
 * Fast & slow — two runners on one dial.
 *
 * A runner and a tortoise lap the same circular track until they meet.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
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
import { MeshCone, SegmentedRing, glow } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function Flash({
  color,
  active,
  detail,
  rig,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
  rig?: CharacterRig;
}) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.45}
      detail={detail}
      rig={rig}
      skin="#dca27b"
      coat="#c8262f"
      sleeves="#c8262f"
      trousers="#c8262f"
      // The cowl is the figure's own hair meshes, painted suit red — a cap that
      // leaves the face open rather than a ball over it.
      hair="#c8262f"
      shoes="#f4ca3d"
      eye="#3f5f74"
      tailored={false}
      leftHand={rig ? undefined : [-0.28, 0.56, 0]}
      rightHand={rig ? undefined : [0.28, 0.32, 0]}
    >
      {/* Ear wings and the chest bolt. */}
      {([-1, 1] as const).map((side) => (
        <MeshCone
          key={side}
          position={[side * 0.145, SKELETON.head + 0.09, -0.02]}
          rotation={[0, 0, side * -0.55]}
          radius={0.03}
          height={0.15}
          color="#f4ca3d"
          finish="brass"
        />
      ))}
      <Sphere
        position={[0, SKELETON.chest + 0.02, 0.075]}
        radius={0.055}
        scale={[1, 1, 0.35]}
        segments={12}
        color="#f4ca3d"
        finish="brass"
      />
      <Box
        size={[0.024, 0.07, 0.02]}
        position={[-0.008, SKELETON.chest + 0.032, 0.088]}
        rotation={[0, 0, 0.5]}
        color={color}
        finish="ceramic"
        {...glow(color, active, 1.2)}
      />
      <Box
        size={[0.024, 0.065, 0.02]}
        position={[0.01, SKELETON.chest + 0.002, 0.088]}
        rotation={[0, 0, -0.5]}
        color={color}
        finish="ceramic"
        {...glow(color, active, 1.2)}
      />
      {fine ? (
        <Cylinder
          position={[0, SKELETON.hip + 0.03, 0]}
          radiusTop={0.128}
          radiusBottom={0.128}
          height={0.038}
          segments={14}
          color="#f4ca3d"
          finish="brass"
        />
      ) : null}
    </Character>
  );
}

/**
 * The tortoise, with legs that actually paddle.
 *
 * It cannot use the shared rig — nothing about it is bipedal — so it gets its
 * own four-limb harness driven off the same clock as the runner. That the two
 * read the same seconds and move at wildly different rates is the pattern.
 */
function Turtle({
  color,
  active,
  detail,
  legs,
  neck,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
  legs?: Array<(node: THREE.Group | null) => void>;
  neck?: (node: THREE.Group | null) => void;
}) {
  const fine = detail === 'high';
  const corners: Array<readonly [number, number]> = [
    [-0.12, 0.11],
    [0.12, 0.11],
    [-0.12, -0.11],
    [0.12, -0.11],
  ];
  return (
    <group>
      {/* Carapace: dome, scutes, rim; plastron underneath. */}
      <Sphere radius={0.18} scale={[1.25, 0.72, 1]} segments={16} color="#446f43" finish="fabric" />
      <Sphere
        position={[0, -0.088, 0]}
        radius={0.16}
        scale={[1.2, 0.4, 0.95]}
        segments={12}
        color="#c6b077"
        finish="fabric"
      />
      <SegmentedRing
        radius={0.2}
        tube={0.022}
        rotation={[Math.PI / 2, 0, 0]}
        color="#3b5f3a"
        finish="fabric"
      />
      {fine
        ? [0, 1, 2, 3, 4, 5].map((index) => {
            const angle = (index / 6) * Math.PI * 2;
            return (
              <SoftBox
                key={index}
                size={[0.085, 0.03, 0.075]}
                radius={0.014}
                position={[
                  Math.sin(angle) * 0.12,
                  0.105 - Math.abs(Math.cos(angle)) * 0.012,
                  Math.cos(angle) * 0.095,
                ]}
                rotation={[0, -angle, 0]}
                color="#54804d"
                finish="fabric"
              />
            );
          })
        : null}
      <SoftBox
        size={[0.1, 0.035, 0.09]}
        radius={0.016}
        position={[0, 0.12, 0]}
        color="#5c8a52"
        finish="fabric"
      />

      {/* Neck and head, on their own group so they can crane forward. */}
      <group ref={neck ?? null} position={[0.17, -0.01, 0]}>
        <Cylinder
          position={[0.03, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.05}
          radiusBottom={0.058}
          height={0.09}
          segments={10}
          color="#77a55e"
          finish="fabric"
        />
        <Sphere
          position={[0.11, 0.015, 0]}
          radius={0.075}
          scale={[1.15, 0.85, 0.82]}
          segments={12}
          color="#82ad66"
          finish="fabric"
        />
        <SoftBox
          size={[0.07, 0.02, 0.075]}
          radius={0.008}
          position={[0.15, -0.015, 0]}
          color="#5f8a4d"
          finish="fabric"
        />
        {fine ? (
          <>
            {([-1, 1] as const).map((side) => (
              <group key={side}>
                <Sphere
                  position={[0.125, 0.045, side * 0.045]}
                  radius={0.019}
                  segments={8}
                  color="#f3efe8"
                  finish="ceramic"
                />
                <Sphere
                  position={[0.138, 0.045, side * 0.05]}
                  radius={0.01}
                  segments={8}
                  color="#171918"
                  finish="ceramic"
                />
                <Sphere
                  position={[0.172, 0.012, side * 0.022]}
                  radius={0.006}
                  segments={6}
                  color="#4c6f3e"
                  finish="fabric"
                />
              </group>
            ))}
          </>
        ) : null}
      </group>

      {/* Four legs, each a stump and a foot, so the paddle reads. */}
      {corners.map(([x, z], index) => (
        <group key={index} ref={legs?.[index] ?? null} position={[x, -0.06, z]}>
          <Cylinder
            position={[0, -0.03, 0]}
            rotation={[z > 0 ? 0.4 : -0.4, 0, 0]}
            radiusTop={0.042}
            radiusBottom={0.034}
            height={0.075}
            segments={8}
            color="#6f9b59"
            finish="fabric"
          />
          <SoftBox
            size={[0.062, 0.028, 0.075]}
            radius={0.012}
            position={[0, -0.065, z > 0 ? 0.03 : -0.03]}
            color="#5f8a4d"
            finish="fabric"
          />
        </group>
      ))}
      <MeshCone
        position={[-0.19, -0.02, 0]}
        rotation={[0, 0, Math.PI / 2]}
        radius={0.032}
        height={0.09}
        color="#6f9b59"
        finish="fabric"
      />
      <SegmentedRing
        position={[0, 0.135, 0]}
        radius={0.095}
        tube={0.011}
        rotation={[Math.PI / 2, 0, 0]}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.4 : 0.06}
      />
    </group>
  );
}

export function FastSlowCrossover({ color, active, detail }: AnchorProps) {
  const flashArm = useRef<THREE.Group>(null);
  const turtleArm = useRef<THREE.Group>(null);
  const flashRig = useCharacterRig();
  const turtleLegs = useRef<Array<THREE.Group | null>>([]);
  const turtleNeck = useRef<THREE.Group | null>(null);
  const hi = detail === 'high';
  // Stable callbacks, or every render detaches and re-attaches four legs.
  const legRefs = useMemo(
    () =>
      [0, 1, 2, 3].map((index) => (node: THREE.Group | null) => {
        turtleLegs.current[index] = node;
      }),
    [],
  );

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    // ONE clock, two speeds. Everything else about this anchor is decoration.
    if (flashArm.current) flashArm.current.rotation.y = active ? -time * 2.4 : 0.2;
    if (turtleArm.current) turtleArm.current.rotation.y = active ? -time * 0.4 + Math.PI : Math.PI;

    poseCharacter(flashRig, { time: time * 2.6, stride: active ? 1 : 0, turn: -0.2, nod: -0.08 });
    if (flashRig.chest.current) flashRig.chest.current.rotation.x = active ? 0.14 : 0;

    turtleLegs.current.forEach((leg, index) => {
      if (!leg) return;
      // Diagonal pairs, a quarter of the runner's cadence — the slow pointer.
      const phase = index === 0 || index === 3 ? 0 : Math.PI;
      leg.rotation.z = active ? Math.sin(time * 1.1 + phase) * 0.34 : 0;
    });
    if (turtleNeck.current) {
      turtleNeck.current.rotation.z = active ? Math.sin(time * 0.55) * 0.16 : 0;
      turtleNeck.current.position.x = 0.17 + (active ? Math.sin(time * 0.55 + 1) * 0.018 : 0);
    }
  });

  return (
    <group>
      <SoftBox
        size={[1.23, 0.07, 0.55]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#33413e"
        finish="paintedTrim"
      />
      <group position={[0, 0.18, 0]} scale={0.84}>
        <SegmentedRing
          position={[0, 0.1, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.43}
          tube={0.055}
          color="#a04b42"
          finish="fabric"
        />
        <SegmentedRing
          position={[0, 0.105, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.31}
          tube={0.014}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={active ? 0.7 : 0.12}
        />
        {hi ? (
          <SegmentedRing
            position={[0, 0.108, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.52}
            tube={0.012}
            color="#f1e7ce"
            finish="paintedTrim"
          />
        ) : null}
        {/* Hour marks: the loop is a dial, and two hands can only meet on it. */}
        {Array.from({ length: hi ? 12 : 4 }, (_, index) => {
          const angle = (index / (hi ? 12 : 4)) * Math.PI * 2;
          const quarter = index % (hi ? 3 : 1) === 0;
          return (
            <Box
              key={index}
              size={[0.024, 0.012, quarter ? 0.07 : 0.042]}
              position={[Math.sin(angle) * 0.485, 0.115, Math.cos(angle) * 0.485]}
              rotation={[0, angle, 0]}
              color={quarter ? PALETTE.brass : '#d8cdb4'}
              finish="brass"
              castShadow={false}
            />
          );
        })}
        <group ref={flashArm} rotation={[0, 0.2, 0]}>
          <group position={[0.46, 0.15, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <Flash color={color} active={active} detail={detail} rig={flashRig} />
            <Box
              size={[0.32, 0.02, 0.025]}
              position={[-0.31, 0.34, -0.02]}
              rotation={[0, 0, 0.2]}
              color={color}
              finish="ceramic"
              {...glow(color, active)}
            />
            {hi ? (
              <Box
                size={[0.24, 0.018, 0.022]}
                position={[-0.27, 0.2, 0.04]}
                rotation={[0, 0, -0.16]}
                color={color}
                finish="ceramic"
                {...glow(color, active)}
              />
            ) : null}
          </group>
        </group>
        <group ref={turtleArm} rotation={[0, Math.PI, 0]}>
          <group position={[0.3, 0.22, 0]} rotation={[0, -Math.PI / 2, 0]} scale={0.95}>
            <Turtle
              color={color}
              active={active}
              detail={detail}
              neck={(node) => {
                turtleNeck.current = node;
              }}
              legs={legRefs}
            />
          </group>
        </group>
      </group>
    </group>
  );
}
