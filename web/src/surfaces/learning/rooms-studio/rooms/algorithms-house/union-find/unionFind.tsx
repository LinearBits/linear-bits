/**
 * Vin Diesel — union find.
 *
 * Groups are joined with family chains that all lead to one leader.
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
import { Link, Ring, Stage, reachFor } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function Chain({ from, to, color, fine }: { from: Vec3; to: Vec3; color: string; fine: boolean }) {
  const count = fine ? 8 : 5;
  return (
    <group>
      {Array.from({ length: count }, (_, index) => {
        const t = (index + 0.5) / count;
        const position: Vec3 = [
          THREE.MathUtils.lerp(from[0], to[0], t),
          THREE.MathUtils.lerp(from[1], to[1], t) + Math.sin(t * Math.PI) * 0.035,
          THREE.MathUtils.lerp(from[2], to[2], t),
        ];
        return (
          <Ring
            key={index}
            position={position}
            rotation={[index % 2 ? Math.PI / 2 : 0, 0, 0]}
            radius={0.04}
            tube={0.013}
            color={color}
            finish="brass"
          />
        );
      })}
      {fine ? (
        <>
          <Ring
            position={from}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.05}
            tube={0.012}
            color={shade(color, -0.2)}
            finish="iron"
          />
          <Ring
            position={to}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.05}
            tube={0.012}
            color={shade(color, -0.2)}
            finish="iron"
          />
        </>
      ) : null}
    </group>
  );
}

/** A set, drawn as the car that carries it: body, cabin, wheels, two crew. */
function FamilyPod({ color, fine }: { color: string; fine: boolean }) {
  return (
    <group>
      <SoftBox
        size={[0.3, 0.09, 0.16]}
        radius={0.03}
        position={[0, 0.075, 0]}
        color={color}
        finish="ceramic"
      />
      <SoftBox
        size={[0.17, 0.08, 0.14]}
        radius={0.03}
        position={[-0.01, 0.135, 0]}
        color={shade(color, -0.18)}
        finish="ceramic"
      />
      <Box
        size={[0.02, 0.055, 0.12]}
        position={[0.075, 0.135, 0]}
        rotation={[0, 0, -0.4]}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.55}
        depthWrite={false}
        castShadow={false}
      />
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Cylinder
            position={[-0.095, 0.045, side * 0.085]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.045}
            radiusBottom={0.045}
            height={0.035}
            segments={12}
            color={PALETTE.ebony}
            finish="fabric"
          />
          <Cylinder
            position={[0.095, 0.045, side * 0.085]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.045}
            radiusBottom={0.045}
            height={0.035}
            segments={12}
            color={PALETTE.ebony}
            finish="fabric"
          />
        </group>
      ))}
      <Sphere
        position={[-0.055, 0.19, 0.03]}
        radius={0.045}
        segments={11}
        color="#c48762"
        finish="ceramic"
      />
      <Sphere
        position={[0.04, 0.19, -0.03]}
        radius={0.045}
        segments={11}
        color="#7f4f39"
        finish="ceramic"
      />
      <Ring
        position={[-0.16, 0.075, 0]}
        rotation={[0, Math.PI / 2, 0]}
        radius={0.035}
        tube={0.011}
        color={PALETTE.brass}
        finish="brass"
      />
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[0.15, 0.085, side * 0.05]}
              radius={0.02}
              scale={[0.5, 1, 1]}
              segments={8}
              color={PALETTE.lampCore}
              finish="glass"
              emissive={PALETTE.lampWarm}
              emissiveIntensity={0.5}
            />
          ))}
          <Box
            size={[0.06, 0.02, 0.14]}
            position={[-0.13, 0.13, 0]}
            color={shade(color, -0.3)}
            finish="iron"
          />
          <Sphere
            position={[-0.055, 0.222, 0.028]}
            radius={0.045}
            scale={[1.02, 0.6, 0.95]}
            segments={10}
            color="#2c2118"
            finish="fabric"
          />
        </>
      ) : null}
    </group>
  );
}

/** Where his fists sit while he hauls; the chains are drawn to the same points. */
const VIN_AT: Vec3 = [0, 0.12, -0.27];

const VIN_SCALE = 0.78;

const VIN_GRIP: Vec3 = [0.2, 0.4, 0.24];

function VinDiesel({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={VIN_SCALE}
      detail={detail}
      rig={rig}
      skin="#a96f50"
      coat="#ece9df"
      sleeves="#a96f50"
      trousers="#24282a"
      shoes="#1d2022"
      hair={null}
      eye="#5b6b6a"
      stance="wide"
      tailored={false}
    >
      {/* Tank top: two straps over a scooped front, and the belt under it. */}
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.052, 0.15, 0.02]}
          radius={0.012}
          position={[side * 0.072, SKELETON.shoulder - 0.03, 0.062]}
          rotation={[0, 0, side * 0.1]}
          color="#f5f2e9"
          finish="fabric"
        />
      ))}
      <Box
        size={[0.23, 0.032, 0.145]}
        position={[0, SKELETON.waist - 0.038, 0]}
        color="#191c1e"
        finish="polishedTimber"
      />
      <Box
        size={[0.05, 0.036, 0.02]}
        position={[0, SKELETON.waist - 0.038, 0.076]}
        color={PALETTE.brass}
        finish="brass"
      />
      {fine ? (
        <>
          {/* Dog tags on a chain — the one thing he never takes off. */}
          <Link
            from={[-0.055, SKELETON.neck - 0.04, 0.05]}
            to={[0, SKELETON.chest - 0.02, 0.078]}
            radius={0.005}
            color={PALETTE.steel}
          />
          <Link
            from={[0.055, SKELETON.neck - 0.04, 0.05]}
            to={[0, SKELETON.chest - 0.02, 0.078]}
            radius={0.005}
            color={PALETTE.steel}
          />
          <SoftBox
            size={[0.028, 0.042, 0.008]}
            radius={0.006}
            position={[0, SKELETON.chest - 0.05, 0.08]}
            color={PALETTE.steel}
            finish="iron"
          />
          {([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.152, SKELETON.wrist + 0.03, 0]}
              radiusTop={0.04}
              radiusBottom={0.04}
              height={0.05}
              segments={10}
              color="#3d3f42"
              finish="fabric"
            />
          ))}
          <SoftBox
            size={[0.16, 0.05, 0.12]}
            radius={0.02}
            position={[0, SKELETON.neck - 0.055, 0.004]}
            color={shade('#ece9df', -0.12)}
            finish="fabric"
          />
        </>
      ) : null}
    </Character>
  );
}

export function VinDieselUnionFindAnchor({ color, active, detail }: AnchorProps) {
  const leftPod = useRef<THREE.Group>(null);
  const rightPod = useRef<THREE.Group>(null);
  const rearPod = useRef<THREE.Group>(null);
  const chains = useRef<(THREE.Group | null)[]>([]);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  // Fist positions in stage space, so the chains land where the hands are.
  const fist = (side: 1 | -1): Vec3 => [
    VIN_AT[0] + side * VIN_GRIP[0] * VIN_SCALE,
    VIN_AT[1] + VIN_GRIP[1] * VIN_SCALE,
    VIN_AT[2] + VIN_GRIP[2] * VIN_SCALE,
  ];

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const phase = active ? (time * 0.72) % 4.8 : 4.6;
    const sideJoin = THREE.MathUtils.smoothstep(phase, 0.65, 1.55);
    const rearJoin = THREE.MathUtils.smoothstep(phase, 1.8, 2.7);
    if (leftPod.current) leftPod.current.position.x = -0.5 + sideJoin * 0.11;
    if (rightPod.current) rightPod.current.position.x = 0.5 - sideJoin * 0.11;
    // The third set is already his, and closes up behind him on the ground —
    // a car hanging in mid-air was the old pod's one unforgivable tell.
    if (rearPod.current) rearPod.current.position.z = -0.46 + rearJoin * 0.06;
    chains.current.forEach((chain, index) => {
      if (chain) chain.visible = !active || phase > (index < 2 ? 1.45 + index * 0.22 : 2.6);
    });

    // The haul: both arms drag on the same beat, the chest counter-rotates, and
    // the knees brace. Two sets become one, and he is the root they point at.
    const pull = active ? (Math.sin(time * 1.9) + 1) * 0.5 : 0.35;
    poseCharacter(rig, { time, stride: 0, turn: Math.sin(time * 1.9) * 0.16 });
    const grip: Vec3 = [VIN_GRIP[0], VIN_GRIP[1] + pull * 0.03, VIN_GRIP[2] - pull * 0.09];
    reachFor(rig.leftArm, rig.leftForearm, -1, [-grip[0], grip[1], grip[2]], -0.15 - pull * 0.55);
    reachFor(rig.rightArm, rig.rightForearm, 1, grip, -0.15 - pull * 0.55);
    if (rig.chest.current) rig.chest.current.rotation.y = Math.sin(time * 1.9) * 0.14;
    if (rig.leftLeg.current) rig.leftLeg.current.rotation.set(0.28 + pull * 0.1, 0, -0.1);
    if (rig.rightLeg.current) rig.rightLeg.current.rotation.set(-0.2 - pull * 0.12, 0, 0.1);
    if (rig.leftShin.current) rig.leftShin.current.rotation.x = 0.1;
    if (rig.rightShin.current) rig.rightShin.current.rotation.x = 0.32 + pull * 0.16;
    if (rig.root.current) rig.root.current.rotation.x = -0.12 - pull * 0.06;
  });

  return (
    <group>
      <Stage color={color}>
        <group ref={leftPod} position={[-0.5, 0.09, 0.1]}>
          <FamilyPod color="#4879a8" fine={fine} />
        </group>
        <group ref={rightPod} position={[0.5, 0.09, 0.1]}>
          <FamilyPod color="#a8504a" fine={fine} />
        </group>
        <group ref={rearPod} position={[0.02, 0.09, -0.46]}>
          <FamilyPod color="#6b9b59" fine={fine} />
        </group>
        <group
          ref={(node) => {
            chains.current[0] = node;
          }}
        >
          <Chain from={[-0.34, 0.16, 0.1]} to={fist(-1)} color={color} fine={fine} />
        </group>
        <group
          ref={(node) => {
            chains.current[1] = node;
          }}
        >
          <Chain from={[0.34, 0.16, 0.1]} to={fist(1)} color={color} fine={fine} />
        </group>
        {/* The set he is already carrying, hooked to his belt rather than held. */}
        <group
          ref={(node) => {
            chains.current[2] = node;
          }}
        >
          <Chain from={[0.02, 0.16, -0.36]} to={[0, 0.4, -0.28]} color={color} fine={fine} />
        </group>
        <group position={VIN_AT}>
          <VinDiesel detail={detail} rig={rig} />
        </group>
      </Stage>
    </group>
  );
}
