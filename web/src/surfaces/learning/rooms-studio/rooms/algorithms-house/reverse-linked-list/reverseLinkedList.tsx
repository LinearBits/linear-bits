/**
 * Reverse a list — the ice chain.
 *
 * The chain reverses one clasp at a time while the links stay put.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';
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
import {
  Limb,
  MeshCone,
  SegmentedRing,
  glow,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function IceCrystal({
  position,
  scale = 1,
  color,
  active,
}: {
  position: Vec3;
  scale?: number;
  color: string;
  active: boolean;
}) {
  return (
    <group position={position} scale={scale}>
      {[0, Math.PI / 3, -Math.PI / 3].map((angle) => (
        <Box
          key={angle}
          size={[0.018, 0.19, 0.018]}
          rotation={[0, 0, angle]}
          color={color}
          finish="glass"
          {...glow(color, active, 0.9)}
        />
      ))}
    </group>
  );
}

/** A link: rim, frozen core, and the two clasp nubs the arrow hangs between. */
function IceLink({
  tint,
  color,
  active,
  detail,
}: {
  tint: string;
  color: string;
  active: boolean;
  detail: CharacterDetail;
}) {
  return (
    <group>
      <SegmentedRing
        radius={0.058}
        tube={0.019}
        color={tint}
        finish="glass"
        emissive={color}
        emissiveIntensity={active ? 0.32 : 0.05}
      />
      <Sphere
        radius={0.042}
        scale={[0.85, 1.15, 0.85]}
        segments={12}
        color={tint}
        finish="glass"
        opacity={0.72}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      {detail === 'high'
        ? ([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.074, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.016}
              radiusBottom={0.02}
              height={0.026}
              segments={8}
              color="#cfe9f2"
              finish="glass"
            />
          ))
        : null}
    </group>
  );
}

/**
 * Elsa, as a dressing of the shared figure.
 *
 * The gown is a cone over the rig and the braid is a segmented tail off the
 * skull, so the arm underneath is still free to conduct the chain.
 */
function Elsa({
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
      grounded="#28444e"
      scale={0.74}
      detail={detail}
      rig={rig}
      skin="#efd0b3"
      coat="#9fe4ef"
      sleeves="#c8eef5"
      trousers="#bfe8f1"
      shoes="#d9f0f6"
      hair="#f1e5b0"
      eye="#5f9fb8"
      tailored={false}
      leftHand={rig ? undefined : [-0.24, 0.44, 0.08]}
      rightHand={rig ? undefined : [0.32, 0.55, 0.12]}
    >
      <MeshCone
        position={[0, 0.26, 0]}
        radius={0.215}
        height={0.3}
        color="#7fd4e7"
        emissive={color}
        emissiveIntensity={active ? 0.2 : 0.03}
      />
      <SegmentedRing
        position={[0, 0.13, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.2}
        tube={0.024}
        color="#a9e5f1"
        finish="glass"
      />
      {/* Ice cape, off the shoulders and trailing behind. */}
      <SoftBox
        size={[0.24, 0.3, 0.03]}
        radius={0.018}
        position={[0, SKELETON.chest - 0.03, -0.085]}
        rotation={[-0.12, 0, 0]}
        color="#bfeff8"
        finish="glass"
        opacity={0.6}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      <Cylinder
        position={[0, SKELETON.neck - 0.05, -0.04]}
        radiusTop={0.086}
        radiusBottom={0.076}
        height={0.045}
        segments={12}
        color="#d5f2f8"
        finish="glass"
      />
      {/* Braid, over the left shoulder, in three tapering knots. */}
      {[0, 1, 2].map((knot) => (
        <Sphere
          key={knot}
          position={[
            -0.09 - knot * 0.008,
            SKELETON.head - 0.03 - knot * 0.08,
            0.038 + knot * 0.024,
          ]}
          radius={0.036 - knot * 0.006}
          scale={[1, 1.15, 1]}
          segments={10}
          color="#f1e5b0"
          finish="fabric"
        />
      ))}
      {fine ? (
        <>
          <Sphere
            position={[0, SKELETON.head + 0.084, -0.04]}
            radius={0.058}
            scale={[1, 0.85, 0.9]}
            segments={12}
            color="#f5ecc4"
            finish="fabric"
          />
          <IceCrystal
            position={[0, SKELETON.head + 0.13, 0.02]}
            scale={0.32}
            color={color}
            active={active}
          />
        </>
      ) : null}
    </Character>
  );
}

export function ReverseLinkedListCrossover({ color, active, detail }: AnchorProps) {
  const linkRefs = useRef<Array<THREE.Group | null>>([]);
  const arrowRefs = useRef<Array<THREE.Group | null>>([]);
  const cursor = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const hi = detail === 'high';
  const tints = ['#e9f6fb', '#cfeaf6', '#b6dff2', '#9fd4ee', '#88c9ea'];
  const links = hi ? tints.length : 3;
  const linkX = (index: number) => -0.28 + index * (0.56 / (links - 1));

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const cycle = active ? (time * 0.16) % 1 : 0;
    // A cursor walks the chain and each clasp turns as it passes: prev, cur,
    // next, one node at a time. The links themselves never move — that is the
    // in-place part, and the reason nothing here slides.
    const walk = THREE.MathUtils.clamp((cycle / 0.82) * links, 0, links);
    const reset = THREE.MathUtils.smoothstep(cycle, 0.88, 1);

    arrowRefs.current.forEach((arrow, index) => {
      if (!arrow) return;
      const flipped = THREE.MathUtils.smoothstep(walk, index + 0.4, index + 1) * (1 - reset);
      arrow.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, Math.PI / 2, flipped);
    });
    linkRefs.current.forEach((link, index) => {
      if (!link) return;
      const touched = THREE.MathUtils.smoothstep(walk, index - 0.2, index + 0.5) * (1 - reset);
      link.rotation.z = Math.sin(touched * Math.PI) * 0.9;
      link.scale.setScalar(1 + Math.sin(touched * Math.PI) * 0.16);
    });
    if (cursor.current) {
      cursor.current.position.x = linkX(THREE.MathUtils.clamp(walk, 0, links - 1));
      cursor.current.rotation.z = time * 1.2;
      cursor.current.visible = active && cycle < 0.88;
    }

    // She conducts it: the hand tracks the cursor and the head follows the hand.
    const along = THREE.MathUtils.clamp(walk / Math.max(1, links - 1), 0, 1);
    const flick = Math.sin(walk * Math.PI * 2);
    poseCharacter(rig, { time, stride: 0, turn: 0.16 + along * 0.36, nod: -0.08, breath: 0.8 });
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -1.62 + along * 0.16;
      rig.rightArm.current.rotation.z = 0.34 + along * 0.42;
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.14 + flick * 0.12;
    if (rig.leftArm.current) {
      rig.leftArm.current.rotation.x = -0.5;
      rig.leftArm.current.rotation.z = -0.42;
    }
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.55;
  });

  return (
    <group>
      <SoftBox
        size={[1.23, 0.07, 0.52]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#28444e"
        finish="paintedTrim"
      />
      <group position={[-0.42, 0.07, 0.06]} rotation={[0, 0.42, 0]}>
        <Elsa color={color} active={active} detail={detail} rig={rig} />
      </group>

      {/* The chain, on a frozen rail, with its clasps between the links. */}
      <group position={[0.2, 0.6, 0.08]}>
        <Limb
          from={[-0.34, 0, 0]}
          to={[0.34, 0, 0]}
          radius={0.014}
          color={color}
          finish="glass"
          emissive={color}
          emissiveIntensity={active ? 0.8 : 0.12}
        />
        {Array.from({ length: links }, (_, index) => (
          <group
            key={index}
            ref={(node) => {
              linkRefs.current[index] = node;
            }}
            position={[linkX(index), 0, 0]}
          >
            <IceLink
              tint={tints[index % tints.length]!}
              color={color}
              active={active}
              detail={detail}
            />
          </group>
        ))}
        {Array.from({ length: links - 1 }, (_, index) => (
          <group
            key={index}
            ref={(node) => {
              arrowRefs.current[index] = node;
            }}
            position={[(linkX(index) + linkX(index + 1)) / 2, 0.105, 0]}
            rotation={[0, 0, -Math.PI / 2]}
          >
            <MeshCone
              radius={0.032}
              height={0.09}
              color={color}
              finish="glass"
              emissive={color}
              emissiveIntensity={active ? 0.7 : 0.1}
            />
            <Cylinder
              position={[0, -0.075, 0]}
              radiusTop={0.009}
              height={0.06}
              segments={6}
              color={color}
              finish="glass"
              emissive={color}
              emissiveIntensity={active ? 0.4 : 0.06}
            />
          </group>
        ))}
        <group ref={cursor} position={[linkX(0), 0, 0.06]}>
          <SegmentedRing
            radius={0.085}
            tube={0.009}
            color={color}
            finish="ceramic"
            {...glow(color, active, 1.4)}
          />
          <IceCrystal position={[0, 0, 0]} scale={0.4} color={color} active={active} />
        </group>
      </group>

      <IceCrystal position={[0.4, 0.24, 0.06]} scale={0.7} color={color} active={active} />
      {hi ? (
        <>
          <IceCrystal position={[0.06, 0.3, -0.04]} scale={0.42} color={color} active={active} />
          <IceCrystal position={[0.5, 0.86, -0.05]} scale={0.5} color={color} active={active} />
        </>
      ) : null}
    </group>
  );
}
