/**
 * Binary search — the line-up.
 *
 * The line-up halves and the survivors close ranks.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Character,
  poseCharacter,
  SKELETON,
  useCharacterRig,
  type CharacterDetail,
} from '@linearbits/rooms-3d/shared/character';
import {
  Detective,
  Digit,
  SegmentedRing,
  SparkBurst,
  glow,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

type Window = { lo: number; hi: number; mid: number };

/**
 * The windows the search actually walks through, computed rather than authored,
 * so the picture cannot drift out of step with the algorithm it teaches.
 */
function searchWindows(count: number, target: number): Window[] {
  const windows: Window[] = [];
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = Math.floor(lo + (hi - lo) / 2);
    windows.push({ lo, hi, mid });
    if (target > mid) lo = mid + 1;
    else hi = mid;
  }
  windows.push({ lo, hi, mid: lo });
  return windows;
}

const STAGE_SECONDS = 1.5;

const RAIL_HALF = 0.42;

/** Where a suspect stands once the window has closed to `[lo, hi]`. */
function railX(slot: number, span: number): number {
  return span <= 1 ? 0 : -RAIL_HALF + slot * ((RAIL_HALF * 2) / (span - 1));
}

/** Which window is on screen, and how far into its move we are. */
function searchPhase(time: number, active: boolean, stages: number) {
  if (!active) return { index: 0, within: 1, resetting: 0 };
  const cycle = time % (STAGE_SECONDS * stages + 1.2);
  const raw = cycle / STAGE_SECONDS;
  const index = Math.min(stages - 1, Math.floor(raw));
  return {
    index,
    within: Math.min(1, raw - index),
    resetting: THREE.MathUtils.smoothstep(
      cycle,
      STAGE_SECONDS * stages + 0.7,
      STAGE_SECONDS * stages + 1.15,
    ),
  };
}

/**
 * One figure in the line-up.
 *
 * Each owns its rig and reads the same clock, so the whole line halves without
 * the anchor holding a ref to every body in it. A suspect outside the window
 * sinks and folds away; the survivors close ranks, and walk while they do.
 */
function LineupSuspect({
  index,
  windows,
  coat,
  hat,
  detail,
  active,
  color,
  target,
}: {
  index: number;
  windows: Window[];
  coat: string;
  hat: boolean;
  detail: CharacterDetail;
  active: boolean;
  color: string;
  target: boolean;
}) {
  const rig = useCharacterRig();
  const body = useRef<THREE.Group>(null);
  const seed = `lineup-${index}`;

  useActiveFrame(active, (state) => {
    const node = body.current;
    if (!node) return;
    const time = active ? state.clock.elapsedTime : 0;
    const { index: stage, within, resetting } = searchPhase(time, active, windows.length);
    const at = (step: number) => {
      const window = windows[THREE.MathUtils.clamp(step, 0, windows.length - 1)]!;
      const inside = index >= window.lo && index <= window.hi;
      return { inside, x: railX(index - window.lo, window.hi - window.lo + 1) };
    };
    const previous = at(stage - 1);
    const current = at(stage);
    const move = THREE.MathUtils.smoothstep(within, 0, 0.5);

    // Position is derived from the clock, never accumulated, so two mounts of
    // the same anchor land on identical numbers.
    node.position.x = THREE.MathUtils.lerp(previous.x, current.x, move);
    const standing = current.inside || resetting > 0.5 ? 1 : Math.max(0.06, 1 - move);
    node.scale.setScalar(THREE.MathUtils.lerp(standing, 1, resetting));
    node.position.y = (standing - 1) * 0.24 * (1 - resetting);

    // They walk only while the line is closing ranks.
    const shifting = Math.abs(current.x - previous.x) > 0.01 && current.inside;
    const stride = shifting ? Math.sin(Math.min(1, within / 0.5) * Math.PI) : 0;
    const found =
      target && stage === windows.length - 1 ? THREE.MathUtils.smoothstep(within, 0, 0.6) : 0;
    poseCharacter(rig, {
      time,
      stride,
      phase: seededRange(seed, 3, 0, Math.PI * 2),
      turn: found * 0.3,
      nod: -found * 0.1,
      breath: 0.8,
    });
  });

  return (
    <group ref={body}>
      <Character
        grounded={PALETTE.walnutDark}
        scale={0.46}
        detail={detail}
        rig={rig}
        skin={seededPick(seed, 1, ['#c99065', '#8d5d3f', '#e0b189', '#a06f4c'])}
        coat={coat}
        trousers={seededPick(seed, 2, ['#3a3b42', '#2e2a33', '#454038'])}
        shoes="#211b19"
        hair={seededPick(seed, 5, ['#2b2220', '#4a3226', '#171518', '#6b5340'])}
        eye="#4a5a62"
        stance="wide"
      >
        {hat ? (
          <>
            <Cylinder
              position={[0, SKELETON.crown + 0.05, 0]}
              radiusTop={0.112}
              radiusBottom={0.124}
              height={0.11}
              segments={12}
              color="#28272a"
              finish="fabric"
            />
            <Cylinder
              position={[0, SKELETON.crown - 0.008, 0]}
              radiusTop={0.166}
              height={0.022}
              segments={12}
              color="#28272a"
              finish="fabric"
            />
          </>
        ) : null}
        {/* Everyone in a line-up holds a board. It is also the index label. */}
        <SoftBox
          size={[0.19, 0.11, 0.016]}
          radius={0.008}
          position={[0, SKELETON.waist + 0.03, 0.096]}
          color="#efe7d2"
          finish="paintedTrim"
        />
        <Digit
          value={index + 1}
          position={[0, SKELETON.waist + 0.03, 0.108]}
          scale={0.5}
          color="#2c2a26"
        />
        {target ? (
          <SegmentedRing
            position={[0, SKELETON.crown + 0.14, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.09}
            tube={0.012}
            color={color}
            finish="ceramic"
            {...glow(color, active, 1.3)}
          />
        ) : null}
      </Character>
    </group>
  );
}

/** Backdrop, height rules, floor strip and a brass rail. */
function LineupRail({
  detail,
  color,
  active,
}: {
  detail: CharacterDetail;
  color: string;
  active: boolean;
}) {
  const fine = detail === 'high';
  return (
    <group>
      <Box
        size={[1.16, 0.9, 0.04]}
        position={[0, 0.52, -0.2]}
        color="#4a4d52"
        finish="paintedTrim"
      />
      <Box
        size={[1.2, 0.05, 0.08]}
        position={[0, 0.98, -0.2]}
        color="#33363a"
        finish="paintedTrim"
      />
      {Array.from({ length: fine ? 5 : 3 }, (_, index) => {
        const y = 0.22 + index * (fine ? 0.17 : 0.28);
        return (
          <group key={index}>
            <Box
              size={[1.1, 0.012, 0.012]}
              position={[0, y, -0.176]}
              color="#8b9099"
              finish="paintedTrim"
              castShadow={false}
            />
            {fine ? (
              <Digit
                value={index + 4}
                position={[-0.53, y + 0.045, -0.17]}
                scale={0.32}
                color="#9ba2ab"
              />
            ) : null}
          </group>
        );
      })}
      {/* Numbered floor strip: the sorted index the search is halving. */}
      <SoftBox
        size={[1.06, 0.02, 0.14]}
        radius={0.006}
        position={[0, 0.078, 0.06]}
        color="#33363a"
        finish="paintedTrim"
      />
      <Box
        size={[1.06, 0.012, 0.014]}
        position={[0, 0.09, 0.128]}
        color={color}
        finish="ceramic"
        {...glow(color, active, 0.8)}
      />
      {fine
        ? ([-1, 1] as const).map((side) => (
            <group key={side}>
              <Cylinder
                position={[side * 0.58, 0.36, 0.16]}
                radiusTop={0.018}
                radiusBottom={0.024}
                height={0.58}
                segments={10}
                color={PALETTE.steel}
                finish="iron"
              />
              <Sphere
                position={[side * 0.58, 0.66, 0.16]}
                radius={0.028}
                segments={10}
                color={PALETTE.brass}
                finish="brass"
              />
            </group>
          ))
        : null}
      {/* The rail clears the tallest hat in the line — it frames, never crops. */}
      {fine ? (
        <Cylinder
          position={[0, 0.64, 0.16]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.014}
          height={1.16}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
        />
      ) : null}
    </group>
  );
}

export function BinarySearchCrossover({ color, active, detail }: AnchorProps) {
  const beam = useRef<THREE.Group>(null);
  const detective = useCharacterRig();
  const hi = detail === 'high';
  const count = hi ? 6 : 4;
  const target = count - 2;
  const windows = useMemo(() => searchWindows(count, target), [count, target]);
  const coats = ['#6d4245', '#435a6e', '#805d77', '#765e3f', '#4a6e69', '#667044'];
  const searcher: Vec3 = [-0.52, 0.07, 0.28];
  const bodyYaw = 1.95;

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const { index: stage, within } = searchPhase(time, active, windows.length);
    const window = windows[stage]!;
    const midX = railX(window.mid - window.lo, window.hi - window.lo + 1);

    if (beam.current) {
      const previous = windows[Math.max(0, stage - 1)]!;
      const fromX = railX(previous.mid - previous.lo, previous.hi - previous.lo + 1);
      beam.current.position.x = THREE.MathUtils.lerp(
        fromX,
        midX,
        THREE.MathUtils.smoothstep(within, 0, 0.45),
      );
      beam.current.scale.y = active ? 0.86 + Math.abs(Math.sin(time * 5)) * 0.28 : 1;
    }

    // His head swings to whichever suspect is the current middle; the body
    // stays put, so the look is the search and not a walk.
    const wanted = Math.atan2(midX - searcher[0], 0.02 - searcher[2]);
    poseCharacter(detective, {
      time,
      stride: 0,
      turn: THREE.MathUtils.clamp(wanted - bodyYaw, -0.62, 0.62),
      nod: 0.06,
    });
    if (detective.leftArm.current) detective.leftArm.current.rotation.z = -0.16;
    if (detective.rightArm.current) {
      detective.rightArm.current.rotation.x = -0.85;
      detective.rightArm.current.rotation.z = 0.2;
    }
    if (detective.rightForearm.current) detective.rightForearm.current.rotation.x = -0.7;
  });

  return (
    <group>
      <SoftBox
        size={[1.25, 0.07, 0.62]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color={PALETTE.walnutDark}
        finish="polishedTimber"
      />
      <LineupRail detail={detail} color={color} active={active} />
      <group position={searcher} rotation={[0, bodyYaw, 0]}>
        <Detective scale={0.62} detail={detail} rig={detective} />
      </group>
      <group position={[0, 0.07, 0.02]}>
        {Array.from({ length: count }, (_, index) => (
          <LineupSuspect
            key={index}
            index={index}
            windows={windows}
            coat={index === target ? color : coats[index % coats.length]!}
            hat={hi ? index % 2 === 0 : false}
            detail={index === target ? detail : 'low'}
            active={active}
            color={color}
            target={index === target}
          />
        ))}
      </group>
      <group ref={beam} position={[0, 0.5, 0.14]}>
        <Box
          size={[0.022, 0.62, 0.03]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.4)}
        />
        <SparkBurst color={color} active={active} scale={0.3} />
      </group>
    </group>
  );
}
