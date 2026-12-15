/**
 * Trie — the lettered tree.
 *
 * Every letter chooses the next branch, so every branch carries one.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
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
  CabinetGlyph,
  Limb,
  MeshCone,
  SegmentedRing,
  SparkBurst,
  glow,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/**
 * Yoda, as a dressing of the shared figure.
 *
 * The ears, the robe and the walking stick are the identity. He is rigged
 * because the whole locus is one slow, deliberate lift.
 */
function Yoda({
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
      grounded="#30402d"
      scale={0.44}
      detail={detail}
      rig={rig}
      skin="#8bb268"
      coat="#c9b58c"
      sleeves="#b8a276"
      trousers="#8f7f5e"
      shoes="#6d6047"
      hair={null}
      eye="#5a4a2a"
      tailored={false}
      stance="wide"
      leftHand={rig ? undefined : [-0.3, 0.62, 0.14]}
      rightHand={rig ? undefined : [0.3, 0.62, 0.14]}
    >
      {/* Robe over the legs, and a sash at the waist. */}
      <MeshCone position={[0, 0.22, 0]} radius={0.2} height={0.32} color="#c9b58c" />
      <Cylinder
        position={[0, SKELETON.waist - 0.03, 0]}
        radiusTop={0.128}
        radiusBottom={0.134}
        height={0.05}
        segments={12}
        color="#9c8558"
        finish="fabric"
      />
      <Sphere
        position={[0, SKELETON.neck - 0.05, -0.06]}
        radius={0.13}
        scale={[1.05, 0.6, 0.75]}
        segments={12}
        color="#ded5bb"
        finish="fabric"
      />
      {/* The ears. Nothing else on the figure has to be right if these are. */}
      {([-1, 1] as const).map((side) => (
        <MeshCone
          key={side}
          position={[side * 0.163, SKELETON.head + 0.024, -0.012]}
          rotation={[0, 0, side * -1.28]}
          radius={0.05}
          height={0.18}
          color="#8bb268"
          finish="fabric"
        />
      ))}
      {fine ? (
        <>
          {/* Brow furrows, because a serene Yoda is the wrong Yoda. */}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.06, 0.014, 0.014]}
              radius={0.006}
              position={[side * 0.03, SKELETON.head + 0.062, 0.086]}
              rotation={[0, 0, side * -0.22]}
              color="#6f9451"
              finish="fabric"
            />
          ))}
          <SegmentedRing
            position={[0, 0.22, 0.1]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.1}
            tube={0.011}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={active ? 0.4 : 0.06}
          />
        </>
      ) : null}
    </Character>
  );
}

/** A youngling perched on a branch — small enough that a full figure is waste. */
function Youngling({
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
      <MeshCone position={[0, 0.2, 0]} radius={0.17} height={0.36} color="#c9b58c" />
      <Sphere
        position={[0, 0.47, 0]}
        radius={0.13}
        scale={[1, 0.88, 0.82]}
        color="#75a45d"
        finish="fabric"
      />
      <MeshCone
        position={[-0.18, 0.49, 0]}
        rotation={[0, 0, Math.PI / 2]}
        radius={0.065}
        height={0.28}
        color="#75a45d"
        finish="fabric"
      />
      <MeshCone
        position={[0.18, 0.49, 0]}
        rotation={[0, 0, -Math.PI / 2]}
        radius={0.065}
        height={0.28}
        color="#75a45d"
        finish="fabric"
      />
      <Sphere position={[-0.045, 0.5, 0.095]} radius={0.018} color="#171c18" finish="ceramic" />
      <Sphere position={[0.045, 0.5, 0.095]} radius={0.018} color="#171c18" finish="ceramic" />
      <Box
        size={[0.07, 0.012, 0.015]}
        position={[0, 0.43, 0.102]}
        color="#365a37"
        finish="fabric"
      />
      <Sphere
        position={[0, 0.57, -0.02]}
        radius={0.11}
        scale={[1.1, 0.35, 0.8]}
        color="#ded5bb"
        finish="fabric"
      />
      <SegmentedRing
        position={[0, 0.24, 0.1]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.09}
        tube={0.01}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.4 : 0.06}
      />
    </group>
  );
}

/** A lettered node: a pod, its collar, and the mark that chooses the branch. */
function TrieNode({
  kind,
  color,
  active,
  detail,
  terminal = false,
}: {
  kind: number;
  color: string;
  active: boolean;
  detail: CharacterDetail;
  terminal?: boolean;
}) {
  return (
    <group>
      <Sphere radius={0.062} scale={[1, 0.92, 1]} segments={12} color="#e8dfc4" finish="ceramic" />
      <SegmentedRing
        radius={0.062}
        tube={0.009}
        rotation={[Math.PI / 2, 0, 0]}
        color={PALETTE.brass}
      />
      <CabinetGlyph
        kind={kind}
        position={[0, 0, 0.06]}
        scale={1.1}
        color="#4d5c3c"
        active={active}
      />
      {/* A word can end anywhere, so an end flag belongs on any node. */}
      {terminal ? (
        <Sphere
          position={[0, 0.078, 0]}
          radius={0.019}
          segments={8}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.3)}
        />
      ) : null}
      {detail === 'high' ? (
        <Cylinder
          position={[0, -0.075, 0]}
          radiusTop={0.007}
          radiusBottom={0.01}
          height={0.04}
          segments={6}
          color={shade(PALETTE.walnut, 0.1)}
          finish="timber"
        />
      ) : null}
    </group>
  );
}

export function TreesCrossover({ color, active, detail }: AnchorProps) {
  const canopy = useRef<THREE.Group>(null);
  const lifted = useRef<THREE.Group>(null);
  const tinyA = useRef<THREE.Group>(null);
  const tinyB = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const hi = detail === 'high';
  // Where the new letter is being set: an empty branch tip, high on the left.
  const perch: Vec3 = [-0.4, 0.86, 0.02];

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    if (canopy.current) canopy.current.rotation.z = active ? Math.sin(time * 0.9) * 0.035 : 0;
    if (tinyA.current) tinyA.current.position.y = active ? Math.sin(time * 2.1) * 0.025 : 0;
    if (tinyB.current) tinyB.current.position.y = active ? Math.cos(time * 2.1) * 0.025 : 0;

    // One slow breath in, one slow lift. Nothing here is allowed to snap.
    const lift = active ? 0.5 - Math.cos(time * 0.44) * 0.5 : 0;
    const eased = THREE.MathUtils.smoothstep(lift, 0, 1);
    if (lifted.current) {
      lifted.current.position.x = THREE.MathUtils.lerp(-0.14, perch[0], eased);
      lifted.current.position.y = THREE.MathUtils.lerp(0.16, perch[1], eased);
      lifted.current.position.z = THREE.MathUtils.lerp(0.26, perch[2], eased);
      lifted.current.rotation.y = eased * 1.6;
      lifted.current.scale.setScalar(0.7 + eased * 0.3);
    }

    poseCharacter(rig, {
      time,
      stride: 0,
      turn: -0.2 - eased * 0.16,
      nod: -0.1 - eased * 0.24,
      breath: 1.3,
    });
    ([rig.leftArm, rig.rightArm] as const).forEach((arm, index) => {
      if (!arm.current) return;
      arm.current.rotation.x = -0.4 - eased * 1.15;
      arm.current.rotation.z = (index === 0 ? -1 : 1) * (0.34 + eased * 0.2);
    });
    ([rig.leftForearm, rig.rightForearm] as const).forEach((forearm) => {
      if (forearm.current) forearm.current.rotation.x = -0.7 + eased * 0.62;
    });
  });

  return (
    <group>
      <SoftBox
        size={[1.22, 0.07, 0.53]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#30402d"
        finish="paintedTrim"
      />
      {/* Root flare, then the trunk: the shared prefix everything hangs off. */}
      <Cylinder
        position={[0, 0.11, 0]}
        radiusTop={0.16}
        radiusBottom={0.23}
        height={0.12}
        segments={12}
        color={shade(PALETTE.walnut, -0.12)}
        finish="timber"
      />
      <Cylinder
        position={[0, 0.34, 0]}
        radiusTop={0.09}
        radiusBottom={0.16}
        height={0.46}
        segments={12}
        color={PALETTE.walnut}
        finish="timber"
      />
      {hi
        ? [0, 1, 2].map((index) => (
            <Box
              key={index}
              size={[0.018, 0.34, 0.02]}
              position={[-0.06 + index * 0.06, 0.34, 0.11 - Math.abs(index - 1) * 0.02]}
              rotation={[0, 0, (index - 1) * 0.05]}
              color={shade(PALETTE.walnut, -0.16)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}

      <group ref={canopy} position={[0, 0.2, 0]}>
        <Limb from={[0, 0.2, 0]} to={[-0.4, 0.48, 0]} radius={0.07} color={PALETTE.walnut} />
        <Limb from={[0, 0.25, 0]} to={[0.4, 0.54, 0]} radius={0.065} color={PALETTE.walnut} />
        <Limb
          from={[-0.18, 0.36, 0]}
          to={[-0.44, 0.7, -0.03]}
          radius={0.045}
          color={shade(PALETTE.walnut, 0.08)}
        />
        <Limb
          from={[0.2, 0.42, 0]}
          to={[0.18, 0.76, -0.02]}
          radius={0.045}
          color={shade(PALETTE.walnut, 0.08)}
        />
        <Sphere
          position={[-0.46, 0.69, -0.08]}
          radius={0.15}
          scale={[1.15, 0.72, 0.75]}
          color="#527b4c"
          finish="fabric"
        />
        <Sphere
          position={[0.46, 0.7, -0.07]}
          radius={0.16}
          scale={[1.15, 0.7, 0.75]}
          color="#477447"
          finish="fabric"
        />
        <Sphere
          position={[0, 0.85, -0.12]}
          radius={0.18}
          scale={[1.3, 0.65, 0.75]}
          color="#5b8250"
          finish="fabric"
        />

        {/* Every letter chooses the next branch, so every branch carries one. */}
        <group position={[-0.2, 0.31, 0.05]}>
          <TrieNode kind={1} color={color} active={active} detail={detail} />
        </group>
        <group position={[0.21, 0.36, 0.05]}>
          <TrieNode kind={2} color={color} active={active} detail={detail} />
        </group>
        {hi ? (
          <>
            <group position={[-0.42, 0.55, 0.02]}>
              <TrieNode kind={3} color={color} active={active} detail={detail} terminal />
            </group>
            <group position={[0.19, 0.6, 0.02]}>
              <TrieNode kind={0} color={color} active={active} detail={detail} terminal />
            </group>
          </>
        ) : null}

        <group ref={tinyA}>
          <Youngling position={[-0.36, 0.42, 0.14]} scale={0.28} color={color} active={active} />
        </group>
        <group ref={tinyB}>
          <Youngling position={[0.38, 0.47, 0.13]} scale={0.27} color={color} active={active} />
        </group>
      </group>

      <group position={[-0.18, 0.07, 0.24]} rotation={[0, 0.3, 0]}>
        <Yoda color={color} active={active} detail={detail} rig={rig} />
      </group>
      <group ref={lifted} position={[-0.14, 0.16, 0.26]}>
        <TrieNode kind={5} color={color} active={active} detail={detail} terminal />
        <SparkBurst color={color} active={active} scale={0.42} />
      </group>

      <SegmentedRing
        position={[0, 0.09, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.45}
        tube={0.014}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.55 : 0.08}
      />
    </group>
  );
}
