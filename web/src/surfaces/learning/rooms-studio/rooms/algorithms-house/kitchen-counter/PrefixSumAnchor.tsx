/**
 * Prefix sum — Scrooge's counting house.
 *
 * A quill ticks down a column and each tick raises the next jar’s running total.
 */

import { useMemo, useRef } from 'react';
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
import { Digit, SegmentedRing } from '@linearbits/rooms-3d/shared/anchorPrimitives';
import { glow } from '@linearbits/rooms-3d/shared/glow';

/** Two splayed boards, a spine, page blocks and a ruled column of figures. */
function Ledger({ detail }: { detail: CharacterDetail }) {
  const fine = detail === 'high';
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        // Each leaf tips away from the spine, the way an open book lies flat.
        <group key={side} rotation={[0, 0, side * -0.05]}>
          <Box
            size={[0.2, 0.016, 0.26]}
            position={[side * 0.108, 0, 0]}
            color="#4d2a22"
            finish="polishedTimber"
          />
          <Box
            size={[0.186, 0.022, 0.244]}
            position={[side * 0.106, 0.018, 0]}
            color="#efe6cd"
            finish="paintedTrim"
          />
        </group>
      ))}
      <Box size={[0.034, 0.032, 0.266]} color="#3a1e18" finish="polishedTimber" />
      {fine ? (
        <>
          {[0, 1, 2, 3].map((line) => (
            <Box
              key={line}
              size={[0.12, 0.004, 0.007]}
              position={[0.096, 0.03, -0.066 + line * 0.044]}
              color="#8e7f66"
              finish="fabric"
            />
          ))}
          {/* The rule down the right margin is the running-total column. */}
          <Box
            size={[0.006, 0.005, 0.2]}
            position={[0.156, 0.031, 0]}
            color="#a3402f"
            finish="fabric"
          />
          <Box
            size={[0.012, 0.005, 0.31]}
            position={[-0.03, 0.03, 0.03]}
            rotation={[0, 0.22, 0]}
            color="#a3402f"
            finish="fabric"
          />
        </>
      ) : null}
    </group>
  );
}

/** Shaft, nib and vane. Hung off the wrist, so it ticks with the arm. */
function Quill({ detail }: { detail: CharacterDetail }) {
  return (
    <group position={[0, -0.045, 0.012]} rotation={[0.42, 0, 0.2]}>
      <Cylinder
        position={[0, 0.07, 0]}
        radiusTop={0.0045}
        radiusBottom={0.008}
        height={0.17}
        segments={6}
        color="#f3ead6"
        finish="fabric"
      />
      <Sphere
        position={[0, -0.026, 0]}
        radius={0.009}
        scale={[1, 1.9, 1]}
        segments={6}
        color="#2b2b33"
        finish="iron"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[0.032, 0.12, 0.012]}
          radius={0.006}
          position={[0.016, 0.13, 0]}
          rotation={[0, 0, -0.22]}
          color="#f7f1e2"
          finish="fabric"
        />
      ) : null}
    </group>
  );
}

/**
 * Scrooge, as a dressing of the shared figure.
 *
 * The stovepipe, the wire spectacles, the white side hair and the muffler carry
 * the identity; the blue counting-house coat and the body under it are the rig,
 * so his hunch and his tally are joint rotations rather than a group on a rail.
 */
function Scrooge({ detail, rig }: { detail: CharacterDetail; rig?: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      grounded="#5c3222"
      scale={0.72}
      detail={detail}
      rig={rig}
      skin="#dfb692"
      coat="#205aa0"
      sleeves="#1d5395"
      trousers="#2c3450"
      shoes="#241c18"
      hair="#efe9dc"
      eye="#4d6b7a"
      leftHand={rig ? undefined : [-0.26, 0.4, 0.16]}
      rightHand={rig ? undefined : [0.24, 0.44, 0.18]}
      rightHold={<Quill detail={detail} />}
    >
      {/* Stovepipe: crown, band, brim. Wider than the skull, or it reads as a cap. */}
      <Cylinder
        position={[0, SKELETON.crown + 0.1, 0]}
        radiusTop={0.128}
        radiusBottom={0.138}
        height={0.21}
        segments={16}
        color="#1c1a20"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.crown + 0.006, 0]}
        radiusTop={0.142}
        radiusBottom={0.142}
        height={0.028}
        segments={16}
        color="#3d1f24"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.crown - 0.014, 0]}
        radiusTop={0.196}
        height={0.024}
        segments={16}
        color="#1c1a20"
        finish="fabric"
      />
      {/* Muffler, wound at the neck with one end hanging down the chest. */}
      <Cylinder
        position={[0, SKELETON.neck - 0.03, 0]}
        radiusTop={0.072}
        radiusBottom={0.076}
        height={0.055}
        segments={12}
        color="#c72d35"
        finish="fabric"
      />
      <SoftBox
        size={[0.062, 0.19, 0.03]}
        radius={0.012}
        position={[0.05, SKELETON.chest + 0.01, 0.078]}
        rotation={[0, 0, 0.1]}
        color="#b32830"
        finish="fabric"
      />
      {fine ? (
        <>
          {/* Wire spectacles: two rims, a bridge, and temples back to the ears. */}
          {([-1, 1] as const).map((side) => (
            <SegmentedRing
              key={side}
              position={[side * 0.044, SKELETON.head + 0.022, 0.09]}
              rotation={[Math.PI / 2, 0, 0]}
              radius={0.031}
              tube={0.005}
              color={PALETTE.brass}
            />
          ))}
          <Box
            size={[0.03, 0.006, 0.008]}
            position={[0, SKELETON.head + 0.022, 0.09]}
            color={PALETTE.brass}
            finish="brass"
          />
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.01, 0.005, 0.08]}
              position={[side * 0.085, SKELETON.head + 0.024, 0.055]}
              rotation={[0, side * 0.32, 0]}
              color={PALETTE.brass}
              finish="brass"
            />
          ))}
          {/* Side whiskers, so the white hair reads as an old man's. */}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.034, 0.08, 0.06]}
              radius={0.016}
              position={[side * 0.104, SKELETON.head - 0.03, 0.006]}
              color="#e6e0d1"
              finish="fabric"
            />
          ))}
        </>
      ) : null}
    </Character>
  );
}

/** Coin: a milled edge over a struck face, rather than one plain disc. */
function Coin({
  position,
  color = '#f6c443',
  scale = 1,
  detail = 'high',
}: {
  position: Vec3;
  color?: string;
  scale?: number;
  detail?: CharacterDetail;
}) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <Cylinder
        radiusTop={0.062 * scale}
        height={0.024 * scale}
        segments={14}
        color={shade(color, -0.16)}
        finish="brass"
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[0, 0.013 * scale, 0]}
            radiusTop={0.05 * scale}
            height={0.004 * scale}
            segments={12}
            color={color}
            finish="brass"
          />
          <Cylinder
            position={[0, -0.013 * scale, 0]}
            radiusTop={0.05 * scale}
            height={0.004 * scale}
            segments={12}
            color={color}
            finish="brass"
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * A numbered jar whose fill IS the running total.
 *
 * The fill is its own group with its origin on the jar floor, so the anchor
 * raises it by scaling y — a level rising, not a cylinder sliding upward.
 */
function TotalJar({
  position,
  number,
  color,
  active,
  detail,
  fillRef,
}: {
  position: Vec3;
  number: number;
  color: string;
  active: boolean;
  detail: CharacterDetail;
  fillRef: (node: THREE.Group | null) => void;
}) {
  const fine = detail === 'high';
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.009, 0]}
        radiusTop={0.048}
        radiusBottom={0.054}
        height={0.018}
        segments={12}
        color="#8a6a3a"
        finish="brass"
      />
      <group ref={fillRef} position={[0, 0.018, 0]}>
        <Cylinder
          position={[0, 0.075, 0]}
          radiusTop={0.042}
          height={0.15}
          segments={12}
          color="#e8b93c"
          finish="brass"
          emissive={color}
          emissiveIntensity={active ? 0.3 : 0.05}
        />
      </group>
      <Cylinder
        position={[0, 0.105, 0]}
        radiusTop={0.047}
        radiusBottom={0.05}
        height={0.19}
        segments={14}
        color="#bfe3e6"
        finish="glass"
        opacity={0.28}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      <SegmentedRing
        position={[0, 0.2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.049}
        tube={0.007}
        color={PALETTE.brass}
      />
      {fine ? (
        <>
          <Sphere
            position={[0, 0.216, 0]}
            radius={0.016}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
          />
          <Box
            size={[0.05, 0.036, 0.005]}
            position={[0, 0.055, 0.05]}
            color="#f4ecd6"
            finish="paintedTrim"
          />
          <Digit value={number} position={[0, 0.055, 0.055]} scale={0.28} color="#4a3526" />
        </>
      ) : null}
    </group>
  );
}

/** Sloped book-rest, flat top, turned legs, a drawer and an inkwell. */
function ClerkDesk({ detail }: { detail: CharacterDetail }) {
  const fine = detail === 'high';
  const top = 0.4;
  return (
    <group position={[0.02, 0, 0.07]}>
      <SoftBox
        size={[1.06, 0.04, 0.38]}
        radius={0.012}
        position={[0, top - 0.02, 0]}
        color="#6b4029"
        finish="polishedTimber"
      />
      <SoftBox
        size={[1.06, 0.03, 0.05]}
        radius={0.01}
        position={[0, top - 0.05, 0.18]}
        color="#54301e"
        finish="polishedTimber"
      />
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <Cylinder
            key={`${sx}:${sz}`}
            position={[sx * 0.47, (top - 0.04) / 2, sz * 0.15]}
            radiusTop={0.022}
            radiusBottom={0.03}
            height={top - 0.04}
            segments={10}
            color="#5b3521"
            finish="timber"
          />
        )),
      )}
      <Box size={[0.96, 0.022, 0.022]} position={[0, 0.09, 0]} color="#4c2c1c" finish="timber" />
      {fine ? (
        <>
          <SoftBox
            size={[0.3, 0.09, 0.3]}
            radius={0.012}
            position={[-0.24, top - 0.09, 0.02]}
            color="#7a4a2e"
            finish="polishedTimber"
          />
          <Sphere
            position={[-0.24, top - 0.09, 0.175]}
            radius={0.02}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
          />
          {/* Inkwell: pot, brass collar, ink. */}
          <Cylinder
            position={[0.44, top + 0.026, -0.12]}
            radiusTop={0.034}
            radiusBottom={0.042}
            height={0.05}
            segments={12}
            color="#25333a"
            finish="ceramic"
          />
          <SegmentedRing
            position={[0.44, top + 0.05, -0.12]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.033}
            tube={0.006}
            color={PALETTE.brass}
          />
          <Cylinder
            position={[0.44, top + 0.05, -0.12]}
            radiusTop={0.028}
            height={0.006}
            segments={10}
            color="#141c26"
            finish="glass"
          />
        </>
      ) : null}
    </group>
  );
}

export function PrefixSumCrossover({ color, active, detail }: AnchorProps) {
  const rig = useCharacterRig();
  const fills = useRef<Array<THREE.Group | null>>([]);
  const flying = useRef<THREE.Group>(null);
  const hi = detail === 'high';
  // The array being summed, and the prefix totals it produces. The jar fills
  // ARE those totals, which is the whole of the locus in one picture.
  const values = useMemo(() => (hi ? [2, 3, 1, 4] : [2, 3, 4]), [hi]);
  const totals = useMemo(
    () => values.map((_, index) => values.slice(0, index + 1).reduce((sum, v) => sum + v, 0)),
    [values],
  );
  const grand = totals[totals.length - 1] ?? 1;
  const jarX = (index: number) => 0.04 + index * 0.145;

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const phase = active ? (time * 0.14) % 1 : 0.999;
    // One tick per jar over the first 86% of the cycle, then a beat to reset.
    const step = Math.min(values.length, (phase / 0.86) * values.length);
    const reset = THREE.MathUtils.smoothstep(phase, 0.9, 1);
    const index = Math.min(values.length - 1, Math.floor(step));
    const within = step - Math.floor(step);

    fills.current.forEach((fill, slot) => {
      if (!fill) return;
      const filled = THREE.MathUtils.smoothstep(step, slot, slot + 0.65);
      fill.scale.y = Math.max(0.02, ((totals[slot] ?? 0) / grand) * filled * (1 - reset));
    });

    if (flying.current) {
      const eased = THREE.MathUtils.smoothstep(within, 0.15, 0.9);
      flying.current.visible = active && phase < 0.86;
      flying.current.position.x = THREE.MathUtils.lerp(-0.16, jarX(index), eased);
      flying.current.position.y = 0.5 + Math.sin(eased * Math.PI) * 0.16 - eased * 0.04;
      flying.current.position.z = THREE.MathUtils.lerp(0.0, 0.06, eased);
      flying.current.rotation.z = eased * Math.PI * 3;
    }

    // Quill hand works DOWN the column of coins, one tick per entry; the head
    // nods on the same beat, and the torso stays folded over the desk.
    const descent = step / values.length;
    const tick = Math.sin(within * Math.PI);
    poseCharacter(rig, { time, stride: 0, turn: 0.2, nod: 0.3 + tick * 0.07, breath: 0.7 });
    // A hunch, not a stoop: the chest group pivots at the feet, so a small angle
    // here is already a torso folded over the desk.
    if (rig.chest.current) rig.chest.current.rotation.x = 0.15;
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -1.72 + descent * 0.4 + tick * 0.08;
      rig.rightArm.current.rotation.z = 0.3;
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.24 - tick * 0.18;
    if (rig.leftArm.current) {
      rig.leftArm.current.rotation.x = -1.3;
      rig.leftArm.current.rotation.z = -0.1;
    }
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.16;
  });

  return (
    <group>
      <SoftBox
        size={[1.22, 0.08, 0.54]}
        radius={0.03}
        position={[0, 0.04, 0]}
        color="#5c3222"
        finish="polishedTimber"
      />
      <ClerkDesk detail={detail} />
      <group position={[-0.34, 0.08, -0.18]} rotation={[0, 0.15, 0]}>
        <Scrooge detail={detail} rig={rig} />
      </group>

      {/* Open under his left hand — the book he keeps the running total in. */}
      <group position={[-0.42, 0.415, 0.03]} rotation={[0, 0.2, 0]}>
        <Ledger detail={detail} />
      </group>

      {/* The column being tallied: the input array, stacked. */}
      <group position={[-0.16, 0.4, 0.0]}>
        {Array.from({ length: hi ? 5 : 3 }, (_, index) => (
          <Coin
            key={index}
            position={[0, 0.016 + index * 0.026, 0]}
            scale={0.8}
            detail={detail}
            color={index % 2 === 0 ? '#f4c34b' : '#e5b23c'}
          />
        ))}
      </group>

      <group ref={flying} position={[-0.16, 0.5, 0]}>
        <Coin position={[0, 0, 0]} color={color} scale={1.1} detail={detail} />
      </group>

      <group position={[0, 0.4, 0.08]}>
        {values.map((_, index) => (
          <TotalJar
            key={index}
            position={[jarX(index), 0, 0]}
            number={index + 1}
            color={color}
            active={active}
            detail={detail}
            fillRef={(node) => {
              fills.current[index] = node;
            }}
          />
        ))}
      </group>

      {/* Running total, spelled out: this jar plus the one before it. */}
      <Box
        size={[0.16, 0.022, 0.022]}
        position={[0.28, 0.76, 0.02]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <Box
        size={[0.022, 0.16, 0.022]}
        position={[0.28, 0.76, 0.02]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
    </group>
  );
}
