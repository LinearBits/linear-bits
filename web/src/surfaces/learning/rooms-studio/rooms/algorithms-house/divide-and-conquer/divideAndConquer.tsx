/**
 * Darth Vader — divide and conquer.
 *
 * A huge puzzle is split, the smaller pieces are solved, then recombined.
 */

import { useRef, type RefObject } from 'react';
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
  Cone,
  Stage,
  aimArm,
  toFigureSpace,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function SolvedCheck() {
  return (
    <group position={[0, 0, 0.043]} rotation={[0, 0, -0.08]}>
      <Box
        size={[0.035, 0.09, 0.015]}
        position={[-0.035, -0.015, 0]}
        rotation={[0, 0, -0.72]}
        color={PALETTE.lampCore}
        finish="paintedTrim"
      />
      <Box
        size={[0.035, 0.14, 0.015]}
        position={[0.035, 0.02, 0]}
        rotation={[0, 0, 0.62]}
        color={PALETTE.lampCore}
        finish="paintedTrim"
      />
    </group>
  );
}

function Vader({
  detail,
  rig,
  active,
  blade,
}: {
  detail: CharacterDetail;
  rig: CharacterRig;
  active: boolean;
  blade: RefObject<THREE.Group | null>;
}) {
  const fine = detail === 'high';
  return (
    <Character
      scale={VADER_SCALE}
      detail={detail}
      rig={rig}
      skin="#15181a"
      coat="#111315"
      trousers="#090a0b"
      shoes="#0b0d0e"
      hair={null}
      eye="#a83028"
      tailored={false}
      stance="wide"
      rightHold={
        /* Hilt then blade, both running on down the arm's axis. */
        <group position={[0, -0.02, 0]}>
          <Cylinder
            position={[0, -0.06, 0]}
            radiusTop={0.026}
            radiusBottom={0.026}
            height={0.14}
            segments={10}
            color="#1a1c1e"
            finish="iron"
          />
          <Cylinder
            position={[0, -0.135, 0]}
            radiusTop={0.03}
            radiusBottom={0.026}
            height={0.03}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
          />
          <Box
            size={[0.02, 0.05, 0.012]}
            position={[0, -0.06, 0.028]}
            color="#c51520"
            finish="ceramic"
            emissive="#ff2435"
            emissiveIntensity={active ? 1.2 : 0.3}
          />
          <Cylinder
            position={[0, 0.02, 0]}
            radiusTop={0.028}
            radiusBottom={0.024}
            height={0.03}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
          />
          <group ref={blade} position={[0, -0.16, 0]}>
            <Cylinder
              position={[0, -0.28, 0]}
              radiusTop={0.02}
              radiusBottom={0.022}
              height={0.56}
              segments={9}
              color="#c51520"
              finish="ceramic"
              emissive="#ff2435"
              emissiveIntensity={active ? 1.5 : 0.55}
            />
            <Cylinder
              position={[0, -0.28, 0]}
              radiusTop={0.009}
              radiusBottom={0.009}
              height={0.57}
              segments={7}
              color="#ffd9d9"
              finish="glass"
              emissive="#ffd9d9"
              emissiveIntensity={active ? 1.6 : 0.6}
            />
          </group>
        </group>
      }
    >
      {/* Helmet: dome, flared rim, faceplate, lenses, grille, cheek flares. */}
      <Cone
        position={[0, SKELETON.crown + 0.02, -0.01]}
        radius={0.142}
        height={0.24}
        segments={10}
        color="#0b0d0f"
        finish="iron"
      />
      <Cylinder
        position={[0, SKELETON.crown - 0.09, -0.01]}
        radiusTop={0.148}
        radiusBottom={0.138}
        height={0.05}
        segments={12}
        color="#0b0d0f"
        finish="iron"
      />
      <SoftBox
        size={[0.19, 0.16, 0.05]}
        radius={0.03}
        position={[0, SKELETON.head + 0.005, 0.086]}
        color="#202428"
        finish="iron"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.062, 0.026, 0.016]}
          radius={0.008}
          position={[side * 0.05, SKELETON.head + 0.03, 0.112]}
          rotation={[0, 0, side * 0.22]}
          color="#d8edf2"
          finish="glass"
        />
      ))}
      <SoftBox
        size={[0.075, 0.05, 0.03]}
        radius={0.014}
        position={[0, SKELETON.head - 0.055, 0.104]}
        color="#0e1012"
        finish="iron"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.05, 0.13, 0.09]}
          radius={0.02}
          position={[side * 0.108, SKELETON.head - 0.035, 0.03]}
          color="#0b0d0f"
          finish="iron"
        />
      ))}
      {/* Cape and mantle. */}
      <Box
        size={[0.44, 0.5, 0.024]}
        position={[0, SKELETON.chest - 0.09, -0.095]}
        color="#08090a"
        finish="fabric"
      />
      <Sphere
        position={[0, SKELETON.shoulder - 0.005, -0.03]}
        radius={0.17}
        scale={[1, 0.42, 0.85]}
        segments={13}
        color="#0c0e10"
        finish="fabric"
      />
      {/* Chest box and belt: the parts a fan checks for. */}
      <SoftBox
        size={[0.15, 0.09, 0.03]}
        radius={0.014}
        position={[0, SKELETON.chest - 0.02, 0.076]}
        color="#1a1d20"
        finish="iron"
      />
      <Box
        size={[0.24, 0.045, 0.145]}
        position={[0, SKELETON.waist - 0.04, 0]}
        color="#17191b"
        finish="iron"
      />
      {fine ? (
        <>
          {[-0.045, -0.015, 0.015, 0.045].map((x, index) => (
            <Box
              key={x}
              size={[0.02, 0.014, 0.014]}
              position={[x, SKELETON.chest + 0.005 - (index % 2) * 0.028, 0.092]}
              color={index % 2 ? '#c51520' : '#3fa8c8'}
              finish="ceramic"
              emissive={index % 2 ? '#ff2435' : '#62eaff'}
              emissiveIntensity={active ? 0.9 : 0.2}
            />
          ))}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.06, 0.05, 0.04]}
              radius={0.012}
              position={[side * 0.09, SKELETON.waist - 0.04, 0.062]}
              color="#1f2225"
              finish="iron"
            />
          ))}
          <Cylinder
            position={[0, SKELETON.neck - 0.03, 0]}
            radiusTop={0.072}
            radiusBottom={0.086}
            height={0.07}
            segments={12}
            color="#0e1012"
            finish="iron"
          />
          {[0, 1, 2].map((index) => (
            <Box
              key={index}
              size={[0.06, 0.008, 0.012]}
              position={[0, SKELETON.head - 0.042 - index * 0.014, 0.108]}
              color="#050607"
              finish="iron"
            />
          ))}
        </>
      ) : null}
    </Character>
  );
}

const VADER_AT: Vec3 = [-0.33, 0.08, 0.17];

const VADER_SCALE = 0.68;

/** The centre of the puzzle, in Vader's own space — where the cut lands. */
const VADER_CUT: Vec3 = toFigureSpace([0.26, 0.54, 0.05], VADER_AT, 0, VADER_SCALE);

export function VaderDivideConquerAnchor({ color, active, detail }: AnchorProps) {
  const pieces = useRef<(THREE.Group | null)[]>([]);
  const solvedMarks = useRef<(THREE.Group | null)[]>([]);
  const blade = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const fine = detail === 'high';
  const bases: Vec3[] = [
    [0.15, 0.65, 0.05],
    [0.37, 0.65, 0.05],
    [0.15, 0.43, 0.05],
    [0.37, 0.43, 0.05],
  ];
  const offsets: Vec3[] = [
    [-0.07, 0.09, 0],
    [0.07, 0.09, 0],
    [-0.07, -0.09, 0],
    [0.07, -0.09, 0],
  ];

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const phase = active ? (time * 0.75) % 5 : 5;
    const split =
      !active || phase >= 4
        ? 0
        : phase < 1
          ? THREE.MathUtils.smoothstep(phase, 0, 1)
          : phase < 3.2
            ? 1
            : 1 - THREE.MathUtils.smoothstep(phase, 3.2, 4);
    pieces.current.forEach((piece, index) => {
      if (!piece) return;
      const base = bases[index];
      const offset = offsets[index];
      if (!base || !offset) return;
      piece.position.set(base[0] + offset[0] * split, base[1] + offset[1] * split, base[2]);
      const solveStart = 1.15 + index * 0.42;
      const solving =
        active && phase >= solveStart && phase < solveStart + 0.42
          ? Math.sin(((phase - solveStart) / 0.42) * Math.PI) * 0.18
          : 0;
      piece.rotation.z = offset[0] * split + solving;
      const mark = solvedMarks.current[index];
      if (mark) mark.visible = !active || phase >= solveStart;
    });

    // The raise IS the split: one slow, deliberate arm swinging from at-rest to
    // levelled at the puzzle, and the blade grows out of the hilt as it goes.
    poseCharacter(rig, { time, stride: 0, breath: 0.5, blink: false });
    const raise = split;
    const [pitch, , roll] = aimArm(1, VADER_CUT);
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.set(
        THREE.MathUtils.lerp(0.22, pitch, raise),
        0,
        THREE.MathUtils.lerp(0.24, roll, raise),
      );
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.35 + raise * 0.3;
    if (rig.leftArm.current) rig.leftArm.current.rotation.set(0.12, 0, -0.18 - raise * 0.1);
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.22;
    if (rig.chest.current) rig.chest.current.rotation.y = 0.2 * raise;
    if (rig.head.current) rig.head.current.rotation.y = 0.26 * raise;
    // A retracted sabre is a hilt. Nothing hangs through the plinth at rest,
    // and the blade is out well before the arm has finished travelling.
    if (blade.current)
      blade.current.scale.set(1, Math.max(0.06, THREE.MathUtils.smoothstep(raise, 0.05, 0.5)), 1);
  });

  return (
    <Stage color={color}>
      <group position={VADER_AT}>
        <Vader detail={detail} rig={rig} active={active} blade={blade} />
      </group>
      {bases.map((base, index) => (
        <group
          key={index}
          ref={(node) => {
            pieces.current[index] = node;
          }}
          position={base}
        >
          <SoftBox
            size={[0.21, 0.21, 0.065]}
            radius={0.035}
            color={index % 2 ? color : shade(color, -0.18)}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={active ? 0.7 : 0.16}
          />
          {fine ? (
            <Sphere
              position={[index % 2 ? -0.105 : 0.105, 0, 0]}
              radius={0.04}
              color={index % 2 ? color : shade(color, -0.18)}
              finish="ceramic"
            />
          ) : null}
          {fine ? (
            <Box
              size={[0.19, 0.014, 0.012]}
              position={[0, -0.075, 0.034]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
          ) : null}
          <group
            ref={(node) => {
              solvedMarks.current[index] = node;
            }}
          >
            <SolvedCheck />
          </group>
        </group>
      ))}
    </Stage>
  );
}
