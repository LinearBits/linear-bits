/**
 * Hash map — Harry at the pigeonhole wall.
 *
 * A key flies STRAIGHT to one pigeonhole and nowhere else.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '@linearbits/rooms-3d/shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  surfaceMaterial,
} from '@linearbits/rooms-3d/shared/primitives';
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
  SegmentedRing,
  SparkBurst,
} from '@linearbits/rooms-3d/shared/anchorPrimitives';
import { glow } from '@linearbits/rooms-3d/shared/glow';

/** Handle, shaft and a lit tip — hung off the wrist so it points where he does. */
function Wand({
  color,
  active,
  detail,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
}) {
  return (
    <group position={[0, -0.05, 0.01]} rotation={[0.28, 0, 0]}>
      <Cylinder
        position={[0, 0.03, 0]}
        radiusTop={0.011}
        radiusBottom={0.013}
        height={0.06}
        segments={8}
        color="#2c1b12"
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.15, 0]}
        radiusTop={0.006}
        radiusBottom={0.011}
        height={0.19}
        segments={8}
        color="#4a3020"
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, 0.25, 0]}
          radius={0.016}
          segments={10}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.4)}
        />
      ) : null}
    </group>
  );
}

function Harry({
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
      grounded={PALETTE.walnutDark}
      scale={0.7}
      detail={detail}
      rig={rig}
      skin="#d4a077"
      coat="#1f2639"
      sleeves="#1f2639"
      trousers="#20202a"
      shoes="#211d1c"
      hair="#171518"
      eye="#4e7a52"
      // A school robe, not a suit: no lapels, no buttons, no belt.
      tailored={false}
      leftHand={rig ? undefined : [-0.22, 0.45, 0.06]}
      rightHand={rig ? undefined : [0.35, 0.62, 0.1]}
      rightHold={<Wand color={color} active={active} detail={detail} />}
    >
      {/* Robe: two front panels hanging open over a hem, plus the hood behind. */}
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.09, 0.34, 0.035]}
          radius={0.014}
          position={[side * 0.085, SKELETON.waist - 0.035, 0.07]}
          rotation={[0, 0, side * 0.06]}
          color="#18202f"
          finish="fabric"
        />
      ))}
      <SoftBox
        size={[0.27, 0.11, 0.19]}
        radius={0.05}
        position={[0, SKELETON.hip - 0.03, -0.01]}
        color="#18202f"
        finish="fabric"
      />
      {fine ? (
        <Sphere
          position={[0, SKELETON.neck - 0.03, -0.09]}
          radius={0.11}
          scale={[1, 0.72, 0.6]}
          segments={12}
          color="#161d2b"
          finish="fabric"
        />
      ) : null}

      {/* House scarf: a wrap at the neck and one striped tail down the chest. */}
      <Cylinder
        position={[0, SKELETON.neck - 0.038, 0]}
        radiusTop={0.068}
        radiusBottom={0.072}
        height={0.05}
        segments={12}
        color="#8c2432"
        finish="fabric"
      />
      <Box
        size={[0.056, 0.24, 0.024]}
        position={[0.03, SKELETON.chest - 0.02, 0.082]}
        color="#8c2432"
        finish="fabric"
      />
      {fine
        ? [0, 1].map((band) => (
            <Box
              key={band}
              size={[0.058, 0.026, 0.026]}
              position={[0.03, SKELETON.chest - 0.055 - band * 0.07, 0.083]}
              color="#e7bb43"
              finish="fabric"
            />
          ))
        : null}

      {/* Round wire glasses and the scar — the two things that make him Harry. */}
      {([-1, 1] as const).map((side) => (
        <SegmentedRing
          key={side}
          position={[side * 0.044, SKELETON.head + 0.022, 0.09]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.032}
          tube={0.006}
          color="#20202a"
          finish="iron"
        />
      ))}
      <Box
        size={[0.026, 0.008, 0.008]}
        position={[0, SKELETON.head + 0.022, 0.09]}
        color="#20202a"
        finish="iron"
      />
      <Box
        size={[0.016, 0.042, 0.012]}
        position={[-0.04, SKELETON.head + 0.082, 0.072]}
        rotation={[0, 0, 0.5]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <Box
        size={[0.016, 0.038, 0.012]}
        position={[-0.022, SKELETON.head + 0.058, 0.078]}
        rotation={[0, 0, -0.5]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
    </Character>
  );
}

/** Carcass dimensions, shared so the anchor can aim a hand at a hole. */
const WALL = { width: 0.52, depth: 0.28, base: 0.1, grid: 0.64 } as const;

/** Centre of compartment `index`, in wall-local space. */
function holeCentre(columns: number, rows: number, index: number): { x: number; y: number } {
  const cellW = WALL.width / columns;
  const cellH = WALL.grid / rows;
  return {
    x: -WALL.width / 2 + cellW * ((index % columns) + 0.5),
    y: WALL.base + WALL.grid - cellH * (Math.floor(index / columns) + 0.5),
  };
}

/**
 * The pigeonhole wall: carcass, plinth, cornice, dividers, and a grid of
 * labelled compartments. One of them is the address being read.
 */
function PigeonholeWall({
  columns,
  rows,
  color,
  active,
  detail,
  selected,
  drawerRef,
}: {
  columns: number;
  rows: number;
  color: string;
  active: boolean;
  detail: CharacterDetail;
  selected: number;
  drawerRef: (node: THREE.Group | null) => void;
}) {
  const fine = detail === 'high';
  const { width, depth, base, grid } = WALL;
  const cellW = width / columns;
  const cellH = grid / rows;
  const face = depth / 2;

  return (
    <group>
      {/* Carcass: two sides, a back, a plinth and a cornice. */}
      <Box
        size={[0.03, base + grid + 0.06, depth]}
        position={[-width / 2 - 0.015, (base + grid + 0.06) / 2, 0]}
        color="#4e3323"
        finish="polishedTimber"
      />
      <Box
        size={[0.03, base + grid + 0.06, depth]}
        position={[width / 2 + 0.015, (base + grid + 0.06) / 2, 0]}
        color="#4e3323"
        finish="polishedTimber"
      />
      <Box
        size={[width, grid, 0.02]}
        position={[0, base + grid / 2, -face + 0.01]}
        color="#3b2519"
        finish="timber"
      />
      <SoftBox
        size={[width + 0.1, base, depth + 0.04]}
        radius={0.012}
        position={[0, base / 2, 0]}
        color="#42291c"
        finish="polishedTimber"
      />
      <SoftBox
        size={[width + 0.12, 0.06, depth + 0.06]}
        radius={0.014}
        position={[0, base + grid + 0.03, 0]}
        color="#42291c"
        finish="polishedTimber"
      />

      {/* Dividers, so the holes are cut out of a carcass rather than drawn on. */}
      {Array.from({ length: columns - 1 }, (_, index) => (
        <Box
          key={`v${index}`}
          size={[0.012, grid, depth - 0.02]}
          position={[-width / 2 + cellW * (index + 1), base + grid / 2, 0]}
          color="#5c3c28"
          finish="timber"
        />
      ))}
      {Array.from({ length: rows - 1 }, (_, index) => (
        <Box
          key={`h${index}`}
          size={[width, 0.012, depth - 0.02]}
          position={[0, base + cellH * (index + 1), 0]}
          color="#5c3c28"
          finish="timber"
        />
      ))}

      {Array.from({ length: columns * rows }, (_, index) => {
        const { x, y } = holeCentre(columns, rows, index);
        const isSelected = index === selected;
        return (
          <group
            key={index}
            {...(isSelected ? { ref: drawerRef } : {})}
            position={[x, y, face - 0.035]}
          >
            <SoftBox
              size={[cellW - 0.024, cellH - 0.026, 0.05]}
              radius={0.008}
              color={isSelected ? color : '#7a563d'}
              finish="polishedTimber"
              {...(isSelected ? glow(color, active, 0.7) : {})}
            />
            <SoftBox
              size={[cellW * 0.5, 0.032, 0.014]}
              radius={0.006}
              position={[-cellW * 0.14, -cellH * 0.24, 0.03]}
              color="#efe4c6"
              finish="paintedTrim"
            />
            {fine ? (
              <CabinetGlyph
                kind={index}
                position={[-cellW * 0.14, cellH * 0.1, 0.03]}
                scale={0.85}
                color={isSelected ? '#fff6d5' : '#5c3c28'}
                active={isSelected && active}
              />
            ) : null}
            <Sphere
              position={[cellW * 0.28, -cellH * 0.24, 0.032]}
              radius={0.017}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
            />
          </group>
        );
      })}
    </group>
  );
}

export function HashMapCrossover({ color, active, detail }: AnchorProps) {
  const rig = useCharacterRig();
  const drawer = useRef<THREE.Group | null>(null);
  const found = useRef<THREE.Group>(null);
  const key = useRef<THREE.Group>(null);
  const hi = detail === 'high';
  const columns = hi ? 4 : 3;
  const rows = hi ? 3 : 2;
  // Left column, middle row: the one address the key resolves to.
  const selected = columns * (rows === 3 ? 1 : 0);
  const wallX = 0.22;
  const wallY = 0.07;
  const hole = holeCentre(columns, rows, selected);
  const slot = { x: wallX + hole.x, y: wallY + hole.y };

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    // One flight per cycle: the key goes STRAIGHT to its slot. No scanning —
    // that absence is the pattern.
    const cycle = active ? (time * 0.34) % 1 : 0;
    const flight = THREE.MathUtils.smoothstep(cycle, 0.06, 0.34);
    const open =
      THREE.MathUtils.smoothstep(cycle, 0.34, 0.52) *
      (1 - THREE.MathUtils.smoothstep(cycle, 0.84, 0.97));

    if (key.current) {
      key.current.visible = active && cycle < 0.4;
      key.current.position.x = THREE.MathUtils.lerp(-0.18, slot.x, flight);
      key.current.position.y = THREE.MathUtils.lerp(0.62, slot.y, flight);
      key.current.position.z = THREE.MathUtils.lerp(0.24, 0.2, flight);
      key.current.rotation.z = flight * Math.PI * 2;
    }
    if (drawer.current) drawer.current.position.z = 0.105 + open * 0.16;
    if (found.current) {
      found.current.visible = !active || open > 0.02;
      found.current.position.z = 0.26 + open * 0.16;
      found.current.rotation.y = time * 2.2;
      found.current.scale.setScalar(Math.max(0.001, 0.3 + open * 0.75));
    }

    // The arm goes to the slot and stays there — direct address, held.
    const reach =
      THREE.MathUtils.smoothstep(cycle, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(cycle, 0.88, 1));
    poseCharacter(rig, { time, stride: 0, turn: 0.18 + reach * 0.3, nod: -0.05 });
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -0.25 - reach * 1.62;
      rig.rightArm.current.rotation.z = -0.16 * reach;
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.5 + reach * 0.5;
    if (rig.leftArm.current) rig.leftArm.current.rotation.z = -0.14;
  });

  return (
    <group>
      <SoftBox
        size={[1.22, 0.07, 0.5]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color={PALETTE.walnutDark}
        finish="polishedTimber"
      />
      <group position={[-0.22, 0.07, 0.16]} rotation={[0, 1.0, 0]}>
        <Harry color={color} active={active} detail={detail} rig={rig} />
      </group>

      {/* The key, in flight from his wand to the one compartment that holds it. */}
      <group ref={key} position={[-0.18, 0.62, 0.24]}>
        <CabinetGlyph kind={selected} scale={1.7} color={color} active={active} />
      </group>

      <group position={[wallX, wallY, -0.05]} rotation={[0, 0.06, 0]}>
        <PigeonholeWall
          columns={columns}
          rows={rows}
          color={color}
          active={active}
          detail={detail}
          selected={selected}
          drawerRef={(node) => {
            drawer.current = node;
          }}
        />
        <group ref={found} position={[hole.x, hole.y, 0.26]}>
          <mesh
            castShadow
            material={surfaceMaterial({ color, finish: 'ceramic', ...glow(color, active, 1.5) })}
          >
            <octahedronGeometry args={[0.075, 0]} />
          </mesh>
          <CabinetGlyph
            kind={selected}
            position={[0, 0, 0.085]}
            scale={1.5}
            color="#fff6d5"
            active={active}
          />
          <SparkBurst color={color} active={active} scale={0.7} />
        </group>
      </group>
    </group>
  );
}
