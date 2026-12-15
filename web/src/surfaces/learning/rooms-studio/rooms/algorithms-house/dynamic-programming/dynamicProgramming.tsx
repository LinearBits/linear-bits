/**
 * Tony Stark — dynamic programming.
 *
 * Completed blueprint panels are saved and reused to build the suit.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, type FinishName } from '@linearbits/rooms-3d/shared/materials';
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
  Ring,
  Stage,
  reachFor,
  toFigureSpace,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function GlowBox({
  size,
  position,
  rotation,
  color,
  active,
  finish = 'ceramic',
}: {
  size: Vec3;
  position: Vec3;
  rotation?: Vec3;
  color: string;
  active: boolean;
  finish?: FinishName;
}) {
  return (
    <SoftBox
      size={size}
      radius={0.025}
      position={position}
      rotation={rotation}
      color={color}
      finish={finish}
      emissive={color}
      emissiveIntensity={active ? 0.9 : 0.18}
    />
  );
}

function Blueprint({
  position,
  rotation,
  color,
  active,
  fine,
}: {
  position: Vec3;
  rotation: Vec3;
  color: string;
  active: boolean;
  fine: boolean;
}) {
  return (
    <group position={position} rotation={rotation}>
      <GlowBox
        size={[0.29, 0.36, 0.025]}
        position={[0, 0, 0]}
        color={color}
        active={active}
        finish="glass"
      />
      {/* A frame with corner brackets, so a memo panel reads as a filed thing. */}
      <Box
        size={[0.31, 0.014, 0.03]}
        position={[0, 0.185, 0]}
        color={PALETTE.steel}
        finish="iron"
      />
      <Box
        size={[0.31, 0.014, 0.03]}
        position={[0, -0.185, 0]}
        color={PALETTE.steel}
        finish="iron"
      />
      <Box
        size={[0.2, 0.018, 0.012]}
        position={[0, 0.09, 0.025]}
        color={PALETTE.lampCore}
        finish="paintedTrim"
      />
      <Box
        size={[0.14, 0.018, 0.012]}
        position={[-0.03, 0.02, 0.025]}
        color={PALETTE.lampCore}
        finish="paintedTrim"
      />
      {fine ? (
        <>
          <Box
            size={[0.014, 0.38, 0.03]}
            position={[-0.15, 0, 0]}
            color={PALETTE.steel}
            finish="iron"
          />
          <Box
            size={[0.014, 0.38, 0.03]}
            position={[0.15, 0, 0]}
            color={PALETTE.steel}
            finish="iron"
          />
          <Box
            size={[0.11, 0.018, 0.012]}
            position={[0.01, -0.05, 0.025]}
            color={PALETTE.lampCore}
            finish="paintedTrim"
          />
          <Box
            size={[0.04, 0.1, 0.012]}
            position={[0.07, -0.1, 0.025]}
            rotation={[0, 0, 0.7]}
            color="#66ff9d"
            finish="ceramic"
          />
          <Box
            size={[0.1, 0.04, 0.012]}
            position={[0.1, -0.08, 0.025]}
            rotation={[0, 0, -0.7]}
            color="#66ff9d"
            finish="ceramic"
          />
          {[-0.08, 0, 0.08].map((x) => (
            <Sphere
              key={x}
              position={[x, 0.15, 0.026]}
              radius={0.011}
              scale={[1, 1, 0.4]}
              segments={7}
              color="#c8f7ff"
              finish="glass"
              emissive="#62eaff"
              emissiveIntensity={active ? 0.9 : 0.2}
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

const TONY_PART_SOURCES: Vec3[] = [
  [-0.46, 0.61, -0.14],
  [0.46, 0.61, -0.14],
  [0, 0.93, -0.24],
];

const TONY_PART_TARGETS: Vec3[] = [
  [-0.11, 0.48, 0.18],
  [0.11, 0.48, 0.18],
  [0, 0.79, 0.18],
];

const TONY_AT: Vec3 = [0, 0.08, 0.18];

const TONY_SCALE = 0.68;

function TonyStark({
  detail,
  rig,
  active,
}: {
  detail: CharacterDetail;
  rig: CharacterRig;
  active: boolean;
}) {
  const fine = detail === 'high';
  return (
    <Character
      scale={TONY_SCALE}
      detail={detail}
      rig={rig}
      skin="#c48662"
      coat="#a91f28"
      trousers="#7f1820"
      shoes="#3a1c1c"
      hair="#39251e"
      eye="#5c4a3a"
    >
      {/* Arc reactor: housing, ring, core. It is the one thing that glows. */}
      <Cylinder
        position={[0, SKELETON.chest + 0.01, 0.07]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.052}
        radiusBottom={0.052}
        height={0.02}
        segments={14}
        color={PALETTE.steel}
        finish="iron"
      />
      <Ring
        position={[0, SKELETON.chest + 0.01, 0.082]}
        radius={0.042}
        tube={0.014}
        color="#b8f4ff"
        finish="glass"
        emissive="#62eaff"
        emissiveIntensity={active ? 1.25 : 0.35}
      />
      <Sphere
        position={[0, SKELETON.chest + 0.01, 0.084]}
        radius={0.02}
        segments={10}
        color="#e5fbff"
        finish="glass"
        emissive="#62eaff"
        emissiveIntensity={0.8}
      />
      {/* Shoulder plates from the suit he is still building. */}
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.08, 0.055, 0.115]}
          radius={0.024}
          position={[side * 0.145, SKELETON.shoulder + 0.03, 0]}
          rotation={[0, 0, side * -0.24]}
          color={PALETTE.brass}
          finish="brass"
        />
      ))}
      {fine ? (
        <>
          {/* The goatee: a chin patch and a moustache, nothing more. */}
          <SoftBox
            size={[0.062, 0.03, 0.03]}
            radius={0.012}
            position={[0, SKELETON.head - 0.052, 0.092]}
            color="#2c1c15"
            finish="fabric"
          />
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.018, 0.05, 0.026]}
              radius={0.008}
              position={[side * 0.032, SKELETON.head - 0.078, 0.083]}
              color="#2c1c15"
              finish="fabric"
            />
          ))}
          <Box
            size={[0.06, 0.02, 0.026]}
            position={[0, SKELETON.head - 0.098, 0.084]}
            color="#2c1c15"
            finish="fabric"
          />
          <Box
            size={[0.2, 0.026, 0.14]}
            position={[0, SKELETON.waist - 0.038, 0]}
            color="#2a1518"
            finish="polishedTimber"
          />
        </>
      ) : null}
    </Character>
  );
}

export function TonyStarkDynamicProgrammingAnchor({ color, active, detail }: AnchorProps) {
  const panels = useRef<THREE.Group>(null);
  const parts = useRef<(THREE.Group | null)[]>([]);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    // Two hands, two different phases: a memo table fills more than one cell.
    const reuse = [0, 1, 2].map((index) =>
      active ? (Math.sin(time * 1.5 - index * 0.7) + 1) * 0.5 : 0,
    );
    if (panels.current) panels.current.rotation.y = active ? Math.sin(time * 0.8) * 0.05 : 0;
    const live: Vec3[] = TONY_PART_SOURCES.map((source, index) => {
      const target = TONY_PART_TARGETS[index] ?? source;
      const progress = reuse[index] ?? 0;
      return [
        THREE.MathUtils.lerp(source[0], target[0], progress),
        THREE.MathUtils.lerp(source[1], target[1], progress),
        THREE.MathUtils.lerp(source[2], target[2], progress),
      ];
    });
    parts.current.forEach((part, index) => {
      const position = live[index];
      if (part && position) part.position.set(...position);
    });

    poseCharacter(rig, { time, stride: 0, nod: 0.12, turn: Math.sin(time * 0.75) * 0.14 });
    // Each hand shepherds the part on its own side into place.
    reachFor(
      rig.leftArm,
      rig.leftForearm,
      -1,
      toFigureSpace(live[0]!, TONY_AT, 0, TONY_SCALE),
      -0.5,
    );
    reachFor(
      rig.rightArm,
      rig.rightForearm,
      1,
      toFigureSpace(live[1]!, TONY_AT, 0, TONY_SCALE),
      -0.5,
    );
  });

  return (
    <Stage color={color}>
      <group ref={panels}>
        <Blueprint
          position={[-0.43, 0.68, -0.24]}
          rotation={[0, 0.25, -0.05]}
          color="#2bc7e8"
          active={active}
          fine={fine}
        />
        <Blueprint
          position={[0.43, 0.68, -0.24]}
          rotation={[0, -0.25, 0.05]}
          color="#2bc7e8"
          active={active}
          fine={fine}
        />
        {fine ? (
          <Blueprint
            position={[0, 1.02, -0.3]}
            rotation={[0, 0, 0]}
            color="#2bc7e8"
            active={active}
            fine
          />
        ) : null}
      </group>
      <group position={TONY_AT}>
        <TonyStark detail={detail} rig={rig} active={active} />
      </group>
      {([0, 1] as const).map((index) => (
        <group
          key={index}
          ref={(node) => {
            parts.current[index] = node;
          }}
          position={TONY_PART_SOURCES[index]!}
        >
          <SoftBox size={[0.13, 0.2, 0.09]} radius={0.03} color="#b5232c" finish="ceramic" />
          <Box
            size={[0.14, 0.03, 0.1]}
            position={[0, 0.085, 0]}
            color={PALETTE.brass}
            finish="brass"
          />
          {fine ? (
            <Sphere
              position={[0, -0.06, 0.05]}
              radius={0.02}
              scale={[1, 1, 0.5]}
              segments={8}
              color="#c8f7ff"
              finish="glass"
              emissive="#62eaff"
              emissiveIntensity={active ? 0.9 : 0.2}
            />
          ) : null}
        </group>
      ))}
      <group
        ref={(node) => {
          parts.current[2] = node;
        }}
        position={TONY_PART_SOURCES[2]!}
      >
        <SoftBox size={[0.2, 0.16, 0.1]} radius={0.04} color={PALETTE.brass} finish="brass" />
        <Box
          size={[0.05, 0.025, 0.012]}
          position={[-0.05, 0.02, 0.06]}
          color="#c8f7ff"
          finish="glass"
          emissive="#62eaff"
          emissiveIntensity={0.7}
        />
        <Box
          size={[0.05, 0.025, 0.012]}
          position={[0.05, 0.02, 0.06]}
          color="#c8f7ff"
          finish="glass"
          emissive="#62eaff"
          emissiveIntensity={0.7}
        />
        {fine ? (
          <Box
            size={[0.09, 0.03, 0.02]}
            position={[0, -0.05, 0.052]}
            color={PALETTE.brassDark}
            finish="brass"
          />
        ) : null}
      </group>
    </Stage>
  );
}
