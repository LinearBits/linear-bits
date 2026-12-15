/**
 * Kids PD Precinct — two pointers.
 *
 * Eight evidence cards pinned along the precinct's cork wall in ascending
 * order, and the case card over the middle naming the sum the pair must make.
 * Ness starts at the door, H at the far wall, and the sum of the two cards
 * they stand beside is the compass: too big and H steps in, too small and
 * Ness does. Every card a detective walks past greys out, because on a sorted
 * line nothing behind a pointer can ever be part of the answer. They close
 * until one card is left between them and the sum lands, the badges flare,
 * and they walk back to the ends to run it again.
 *
 * The step order is not authored. `WALK` is the algorithm itself, run once at
 * module load over the literal card values, so the choreography cannot drift
 * from the code it teaches.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE } from '../../shared/materials';
import { Box, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { CAST_BUILD, H, Ness } from '../cast/kidsPd';
import { CAST_HEIGHT } from '../cast/types';
import {
  SKELETON,
  poseCharacter,
  useCharacterRig,
  type CharacterRig,
} from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CityStage,
  Cone,
  GlowBox,
  Ring,
  STAGE_TOP,
  aimArm,
  glow,
  mix,
  toFigureSpace,
} from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The case
 * ------------------------------------------------------------------ */

const VALUES: readonly number[] = [1, 3, 6, 8, 9, 12, 18, 21];
const TARGET = 20;
const LAST = VALUES.length - 1;

type Step = Readonly<{ lo: number; hi: number; mover: 'lo' | 'hi' | 'found' }>;

/** `while lo < hi`, the sum deciding who steps — recorded one beat per iteration. */
function twoPointerWalk(values: readonly number[], target: number): Step[] {
  const steps: Step[] = [];
  let lo = 0;
  let hi = values.length - 1;
  while (lo < hi) {
    const sum = values[lo]! + values[hi]!;
    if (sum === target) {
      steps.push({ lo, hi, mover: 'found' });
      return steps;
    }
    if (sum < target) {
      steps.push({ lo, hi, mover: 'lo' });
      lo += 1;
    } else {
      steps.push({ lo, hi, mover: 'hi' });
      hi -= 1;
    }
  }
  // The values above are a literal table; a miss here is an authoring slip,
  // and a found beat that shows the wrong pair would teach the wrong thing.
  throw new Error('kidsPd: the evidence values must hold a pair that sums to the target');
}

const WALK = twoPointerWalk(VALUES, TARGET);
const FOUND = WALK[WALK.length - 1]!;
const MOVES = WALK.length - 1;

/* ------------------------------------------------------------------ *
 * Timeline: one beat per step, a beat to hold the find, a beat to rewind.
 * ------------------------------------------------------------------ */

const BEAT = 1.15;
const FOUND_BEAT = MOVES;
const REWIND_BEAT = MOVES + 1;
const CYCLE = (MOVES + 2) * BEAT;
/** How far the compass leans toward the detective who must step. */
const COMPASS_TILT = 1.15;

function compassAngle(step: Step): number {
  if (step.mover === 'found') return 0;
  // Rotating +Y about Z by a negative angle lays the needle along +X — east, H's end.
  return step.mover === 'hi' ? -COMPASS_TILT : COMPASS_TILT;
}

/* ------------------------------------------------------------------ *
 * Layout, in stage space
 * ------------------------------------------------------------------ */

const TILE_PITCH = 0.108;
const tileX = (index: number): number => (index - LAST / 2) * TILE_PITCH;
const RAIL_WEST = tileX(0) - TILE_PITCH / 2;
const RAIL_EAST = tileX(LAST) + TILE_PITCH / 2;
/**
 * The hall's inner faces. Everything a detective can stand on stays inside
 * the stage's kerb ring, whose top rides 8 mm above STAGE_TOP: a floor laid
 * over it would show the ring through its corners, and a heel on it would
 * sink. The door and the far wall alone straddle the ring, and swallow it.
 */
const HALL_HALF = 0.475;
const WALL_Z = -0.24;
const CARD_Z = WALL_Z + 0.02;
const CARD_Y = STAGE_TOP + 0.36;
const CASE_Y = STAGE_TOP + 0.63;
const CASE_CARD: Vec3 = [0, CASE_Y, CARD_Z];
/** The value that fills a card's ink bar. */
const BAR_FULL = 24;
const barHeight = (value: number): number => (value / BAR_FULL) * 0.1;
const CASE_BAR_BASE = CASE_Y - 0.065;
const caseBarHeight = (value: number): number => (value / BAR_FULL) * 0.115;

const FIGURE_Z = 0.1;
const FIGURE_SCALE = 0.9;
/** Facing inward along the hall, turned a third of a right angle toward the viewer. */
const NESS_YAW = Math.PI / 2 - 0.35;
const H_YAW = -NESS_YAW;
/** Stage metres per rig unit: a stage point divides by this to land in `SKELETON` space. */
const NESS_INNER = (CAST_HEIGHT['ness-detective']! / 0.95) * FIGURE_SCALE;
const H_INNER = (CAST_HEIGHT['h-detective']! / 0.95) * FIGURE_SCALE;
/** Frame widths on x and z, which `toFigureSpace` does not know about; a gaze is a ratio of the two, so only the arms need them. */
const NESS_BUILD = CAST_BUILD['ness-detective']!;
const H_BUILD = CAST_BUILD['h-detective']!;
const NESS_EYE = STAGE_TOP + SKELETON.head * NESS_INNER;
const H_EYE = STAGE_TOP + SKELETON.head * H_INNER;

const CORK = '#c79a63';
const PAPER = PALETTE.trim;
const INK = '#2f3440';
const VEIL = '#5f605c';
const DOOR = '#2e3d6b';
const LINO = '#b7b1a3';

/* ------------------------------------------------------------------ *
 * The frame, as a pure function of the clock
 * ------------------------------------------------------------------ */

type Frame = Readonly<{
  nessX: number;
  hX: number;
  nessYaw: number;
  hYaw: number;
  nessStride: number;
  hStride: number;
  /** Which card each pointer lights: snaps on arrival, slides home on the rewind. */
  loX: number;
  hiX: number;
  /** Where each detective is looking, and how much of that the neck follows. */
  nessLook: Vec3;
  hLook: Vec3;
  gaze: number;
  sum: number;
  needle: number;
  /** Arm-pointing weight; it drops while a detective walks. */
  nessPoint: number;
  hPoint: number;
  found: number;
}>;

const cardAt = (x: number): Vec3 => [x, CARD_Y, CARD_Z];
const headOf = (x: number, eye: number): Vec3 => [x, eye, FIGURE_Z];

/**
 * Where each detective looks during move `beat`, the mover `travel` of the way
 * along: the mover at the card it is stepping to, the other at the mover.
 */
function moveLook(beat: number, travel: number): [ness: Vec3, h: Vec3] {
  const step = WALK[beat]!;
  const next = WALK[beat + 1]!;
  if (step.mover === 'lo') {
    return [cardAt(tileX(next.lo)), headOf(lerp(tileX(step.lo), tileX(next.lo), travel), NESS_EYE)];
  }
  return [headOf(lerp(tileX(step.hi), tileX(next.hi), travel), H_EYE), cardAt(tileX(next.hi))];
}

/** The opening tableau's gaze — what the rewind turns back into. */
const OPENING_LOOK: [Vec3, Vec3] = MOVES > 0 ? moveLook(0, 0) : [CASE_CARD, CASE_CARD];

function frameAt(time: number): Frame {
  const phase = (time % CYCLE) / BEAT;
  const beat = Math.min(Math.floor(phase), REWIND_BEAT);
  const frac = phase - beat;
  // A gaze that jumped at every beat would read as a tic; it settles over the first third.
  const settle = smoothstep(frac, 0, 0.3);

  if (beat < MOVES) {
    const step = WALK[beat]!;
    const next = WALK[beat + 1]!;
    const travel = smoothstep(frac, 0.22, 0.78);
    const stride = smoothstep(frac, 0.14, 0.34) * (1 - smoothstep(frac, 0.66, 0.86));
    const lit = frac >= 0.78 ? next : step;
    const nessMoves = step.mover === 'lo';
    const [nessTo, hTo] = moveLook(beat, travel);
    const [nessFrom, hFrom] = beat === 0 ? OPENING_LOOK : moveLook(beat - 1, 1);
    return {
      nessX: nessMoves ? lerp(tileX(step.lo), tileX(next.lo), travel) : tileX(step.lo),
      hX: nessMoves ? tileX(step.hi) : lerp(tileX(step.hi), tileX(next.hi), travel),
      nessYaw: NESS_YAW,
      hYaw: H_YAW,
      nessStride: nessMoves ? stride : 0,
      hStride: nessMoves ? 0 : stride,
      loX: tileX(lit.lo),
      hiX: tileX(lit.hi),
      nessLook: mix(nessFrom, nessTo, settle),
      hLook: mix(hFrom, hTo, settle),
      gaze: 1,
      sum: VALUES[lit.lo]! + VALUES[lit.hi]!,
      needle: lerp(compassAngle(step), compassAngle(next), smoothstep(frac, 0.78, 0.98)),
      nessPoint: 1 - (nessMoves ? stride : 0),
      hPoint: 1 - (nessMoves ? 0 : stride),
      found: 0,
    };
  }

  if (beat === FOUND_BEAT) {
    const [nessFrom, hFrom] = MOVES > 0 ? moveLook(MOVES - 1, 1) : OPENING_LOOK;
    return {
      nessX: tileX(FOUND.lo),
      hX: tileX(FOUND.hi),
      nessYaw: NESS_YAW,
      hYaw: H_YAW,
      nessStride: 0,
      hStride: 0,
      loX: tileX(FOUND.lo),
      hiX: tileX(FOUND.hi),
      // The find is shared: each looks to the other while both arms go up to the case card.
      nessLook: mix(nessFrom, headOf(tileX(FOUND.hi), H_EYE), settle),
      hLook: mix(hFrom, headOf(tileX(FOUND.lo), NESS_EYE), settle),
      gaze: 1,
      sum: TARGET,
      needle: 0,
      nessPoint: 1,
      hPoint: 1,
      found: smoothstep(frac, 0, 0.18) * (1 - smoothstep(frac, 0.86, 1)),
    };
  }

  // Rewind: turn out through the camera, walk back to the ends, turn in again.
  const out = smoothstep(frac, 0, 0.2);
  const back = smoothstep(frac, 0.74, 0.98);
  const turned = out * (1 - back);
  const travel = smoothstep(frac, 0.2, 0.74);
  const stride = smoothstep(frac, 0.16, 0.3) * (1 - smoothstep(frac, 0.66, 0.82));
  const nessX = lerp(tileX(FOUND.lo), tileX(0), travel);
  const hX = lerp(tileX(FOUND.hi), tileX(LAST), travel);
  return {
    nessX,
    hX,
    nessYaw: lerp(NESS_YAW, -NESS_YAW, turned),
    hYaw: lerp(H_YAW, -H_YAW, turned),
    nessStride: stride,
    hStride: stride,
    loX: nessX,
    hiX: hX,
    // The shared look lets go as they pivot out, they walk looking where they go,
    // and the opening tableau's gaze comes back as they pivot in. Both targets stay
    // on the inward side, so the neck never has to swing through "behind".
    nessLook: mix(headOf(tileX(FOUND.hi), H_EYE), OPENING_LOOK[0]!, back),
    hLook: mix(headOf(tileX(FOUND.lo), NESS_EYE), OPENING_LOOK[1]!, back),
    gaze: Math.max(1 - out, back),
    sum: lerp(TARGET, VALUES[0]! + VALUES[LAST]!, travel),
    needle: lerp(0, compassAngle(WALK[0]!), back),
    nessPoint: 1 - turned,
    hPoint: 1 - turned,
    found: 0,
  };
}

/** The tableau the idle anchor holds: both at the ends, the compass already reading. */
const REST = frameAt(0);

/* ------------------------------------------------------------------ *
 * Posing
 * ------------------------------------------------------------------ */

/**
 * Blends a rigged arm from the swing `poseCharacter` just gave it toward a
 * point in figure space. Written after `poseCharacter` on purpose: that only
 * sets the shoulder's X, so Z is owned here and reset every frame, or a roll
 * from one beat would linger into the next. The arms hang from the chest,
 * which the same call has just turned a third of the head's yaw, so the
 * target is taken into chest space first or the arm misses by that third.
 */
function pointArm(rig: CharacterRig, side: 1 | -1, target: Vec3, weight: number): void {
  const shoulder = side === 1 ? rig.rightArm : rig.leftArm;
  const elbow = side === 1 ? rig.rightForearm : rig.leftForearm;
  const chestYaw = rig.chest.current?.rotation.y ?? 0;
  const cos = Math.cos(chestYaw);
  const sin = Math.sin(chestYaw);
  const [pitch, , roll] = aimArm(side, [
    target[0]! * cos - target[2]! * sin,
    target[1]!,
    target[0]! * sin + target[2]! * cos,
  ]);
  if (shoulder.current) {
    shoulder.current.rotation.x = lerp(shoulder.current.rotation.x, pitch, weight);
    shoulder.current.rotation.z = lerp(side * 0.08, roll, weight);
  }
  if (elbow.current) elbow.current.rotation.x = lerp(elbow.current.rotation.x, 0, weight);
}

/** A stage point in a detective's rig space: `toFigureSpace` for the height, then the build undone on x and z. */
function inRig(target: Vec3, origin: Vec3, yaw: number, inner: number, build: number): Vec3 {
  const point = toFigureSpace(target, origin, yaw, inner);
  point[0] /= build;
  point[2] /= build;
  return point;
}

/** Head yaw that faces a stage point, within what a neck can do. */
function gazeTurn(target: Vec3, origin: Vec3, yaw: number, inner: number): number {
  const [x, , z] = toFigureSpace(target, origin, yaw, inner);
  return clamp(Math.atan2(x, z), -1, 1);
}

function flareHalo(halo: THREE.Group | null, found: number, flare: number): void {
  if (!halo) return;
  halo.visible = found > 0.02;
  halo.scale.setScalar(Math.max(flare, 0.001));
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** A pinned evidence card: paper, an ink bar as tall as its value, a brass pinhead. */
function EvidenceCard({ x, value, fine }: { x: number; value: number; fine: boolean }) {
  const bar = barHeight(value);
  return (
    <group position={[x, CARD_Y, CARD_Z]}>
      <SoftBox size={[0.09, 0.12, 0.006]} radius={0.004} color={PAPER} finish="paintedTrim" />
      <Box
        size={[0.05, bar, 0.005]}
        position={[0, -0.05 + bar / 2, 0.006]}
        color={INK}
        finish="ceramic"
        castShadow={false}
      />
      {fine ? (
        <Sphere
          position={[0, 0.05, 0.006]}
          radius={0.007}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** The door at Ness's end, closed, with the precinct's stencil plate over the lintel. */
function PrecinctDoor({ fine }: { fine: boolean }) {
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.03, 0.9, 0.05]}
          position={[side * 0.135, 0.45, 0]}
          color={PALETTE.trim}
          finish="paintedTrim"
        />
      ))}
      <Box
        size={[0.32, 0.04, 0.05]}
        position={[0, 0.92, 0]}
        color={PALETTE.trim}
        finish="paintedTrim"
      />
      <SoftBox
        size={[0.24, 0.88, 0.02]}
        radius={0.006}
        position={[0, 0.44, 0]}
        color={DOOR}
        finish="paintedTrim"
      />
      {fine ? (
        <>
          <Box
            size={[0.15, 0.2, 0.006]}
            position={[0, 0.68, 0.011]}
            color={PALETTE.glassCool}
            finish="glass"
            opacity={0.55}
            castShadow={false}
          />
          <Sphere
            position={[0.085, 0.44, 0.018]}
            radius={0.012}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <SoftBox
            size={[0.3, 0.06, 0.012]}
            radius={0.006}
            position={[0, 0.985, 0.004]}
            color={INK}
            finish="paintedTrim"
          />
        </>
      ) : null}
    </group>
  );
}

export function KidsPdAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const nessRig = useCharacterRig();
  const hRig = useCharacterRig();
  const ness = useRef<THREE.Group>(null);
  const h = useRef<THREE.Group>(null);
  const loFrame = useRef<THREE.Group>(null);
  const hiFrame = useRef<THREE.Group>(null);
  const westVeil = useRef<THREE.Mesh>(null);
  const eastVeil = useRef<THREE.Mesh>(null);
  const sumBar = useRef<THREE.Mesh>(null);
  const needle = useRef<THREE.Group>(null);
  const nessHalo = useRef<THREE.Group>(null);
  const hHalo = useRef<THREE.Group>(null);

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : 0;
    const frame = active ? frameAt(time) : REST;
    const nessAt: Vec3 = [frame.nessX, STAGE_TOP, FIGURE_Z];
    const hAt: Vec3 = [frame.hX, STAGE_TOP, FIGURE_Z];

    if (ness.current) {
      ness.current.position.x = frame.nessX;
      ness.current.rotation.y = frame.nessYaw;
    }
    if (h.current) {
      h.current.position.x = frame.hX;
      h.current.rotation.y = frame.hYaw;
    }

    // Each points at the card beside them; on the find both swing up to the case card.
    // The arms hang from the chest, so they are aimed after the pose has turned it.
    poseCharacter(nessRig, {
      time,
      stride: frame.nessStride,
      turn: frame.gaze * gazeTurn(frame.nessLook, nessAt, frame.nessYaw, NESS_INNER),
      nod: 0.05,
    });
    poseCharacter(hRig, {
      time,
      stride: frame.hStride,
      turn: frame.gaze * gazeTurn(frame.hLook, hAt, frame.hYaw, H_INNER),
      nod: 0.12,
      phase: 1.7,
    });
    const nessAim = mix(cardAt(frame.loX), CASE_CARD, frame.found);
    const hAim = mix(cardAt(frame.hiX), CASE_CARD, frame.found);
    // Ness faces east, so her wall-side arm is the rig's right; H faces west, so his is the left.
    pointArm(
      nessRig,
      1,
      inRig(nessAim, nessAt, frame.nessYaw, NESS_INNER, NESS_BUILD),
      frame.nessPoint,
    );
    pointArm(hRig, -1, inRig(hAim, hAt, frame.hYaw, H_INNER, H_BUILD), frame.hPoint);

    if (loFrame.current) loFrame.current.position.x = frame.loX;
    if (hiFrame.current) hiFrame.current.position.x = frame.hiX;

    // The greyed-out cards: everything a pointer has already walked past.
    const westWidth = Math.max(0, frame.loX - TILE_PITCH / 2 - RAIL_WEST);
    if (westVeil.current) {
      westVeil.current.visible = westWidth > 0.002;
      westVeil.current.scale.x = Math.max(westWidth, 0.001);
      westVeil.current.position.x = RAIL_WEST + westWidth / 2;
    }
    const eastWidth = Math.max(0, RAIL_EAST - (frame.hiX + TILE_PITCH / 2));
    if (eastVeil.current) {
      eastVeil.current.visible = eastWidth > 0.002;
      eastVeil.current.scale.x = Math.max(eastWidth, 0.001);
      eastVeil.current.position.x = RAIL_EAST - eastWidth / 2;
    }

    if (sumBar.current) {
      const height = caseBarHeight(frame.sum);
      sumBar.current.scale.y = height;
      sumBar.current.position.y = CASE_BAR_BASE + height / 2;
    }
    if (needle.current) needle.current.rotation.z = frame.needle;

    const flare = frame.found * (1 + Math.sin(time * 14) * 0.12);
    flareHalo(nessHalo.current, frame.found, flare);
    flareHalo(hHalo.current, frame.found, flare);
  });

  const restSum = caseBarHeight(REST.sum);

  return (
    <CityStage color={color}>
      {/* The lino runs from the cork wall out past the front foot of either detective, wall to wall. */}
      <Box
        size={[HALL_HALF * 2, 0.008, 0.485]}
        position={[0, STAGE_TOP - 0.002, 0.0175]}
        color={LINO}
        finish="paintedTrim"
      />
      {/* The cork wall the cards are pinned to, the length of the hall. */}
      <Box
        size={[1, 0.75, 0.03]}
        position={[0, STAGE_TOP + 0.365, WALL_Z]}
        color={CORK}
        finish="fabric"
      />
      {fine ? (
        <Box
          size={[1, 0.028, 0.05]}
          position={[0, STAGE_TOP + 0.754, WALL_Z]}
          color={PALETTE.trim}
          finish="paintedTrim"
        />
      ) : null}

      {/* Ness's end is the door; H's is the far wall. Both stand on the stage disc itself, 1 cm under STAGE_TOP. */}
      <group
        position={[-(HALL_HALF + 0.025), STAGE_TOP - 0.01, -0.085]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <PrecinctDoor fine={fine} />
      </group>
      <Box
        size={[0.04, 0.91, 0.27]}
        position={[HALL_HALF + 0.02, STAGE_TOP + 0.445, -0.09]}
        color={PALETTE.plaster}
        finish="plaster"
      />
      {fine ? (
        <Box
          size={[0.008, 0.1, 0.16]}
          position={[HALL_HALF - 0.004, STAGE_TOP + 0.62, -0.09]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}

      {VALUES.map((value, index) => (
        <EvidenceCard key={index} x={tileX(index)} value={value} fine={fine} />
      ))}

      {/* The two lit cards: accent borders that travel with the pointers. */}
      <group ref={loFrame} position={[REST.loX, CARD_Y, CARD_Z - 0.005]}>
        <GlowBox
          size={[0.104, 0.134, 0.004]}
          position={[0, 0, 0]}
          radius={0.006}
          color={color}
          active={active}
        />
      </group>
      <group ref={hiFrame} position={[REST.hiX, CARD_Y, CARD_Z - 0.005]}>
        <GlowBox
          size={[0.104, 0.134, 0.004]}
          position={[0, 0, 0]}
          radius={0.006}
          color={color}
          active={active}
        />
      </group>
      {/* The veils start at zero width — the idle hall has nothing discarded yet. */}
      <Box
        ref={westVeil}
        size={[0.001, 0.17, 0.004]}
        position={[RAIL_WEST, CARD_Y, CARD_Z + 0.016]}
        color={VEIL}
        finish="fabric"
        opacity={0.78}
        castShadow={false}
      />
      <Box
        ref={eastVeil}
        size={[0.001, 0.17, 0.004]}
        position={[RAIL_EAST, CARD_Y, CARD_Z + 0.016]}
        color={VEIL}
        finish="fabric"
        opacity={0.78}
        castShadow={false}
      />

      {/* The case card: the target bar in accent, the live sum beside it, the compass under it. */}
      <SoftBox
        size={[0.2, 0.16, 0.008]}
        radius={0.005}
        position={[0, CASE_Y, CARD_Z]}
        color={PAPER}
        finish="paintedTrim"
      />
      {fine ? (
        <Sphere
          position={[0, CASE_Y + 0.07, CARD_Z + 0.007]}
          radius={0.008}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.045, caseBarHeight(TARGET), 0.006]}
        position={[-0.035, CASE_BAR_BASE + caseBarHeight(TARGET) / 2, CARD_Z + 0.007]}
        color={color}
        finish="ceramic"
        castShadow={false}
        {...glow(color, active)}
      />
      <Box
        ref={sumBar}
        size={[0.045, restSum, 0.006]}
        position={[0.035, CASE_BAR_BASE + restSum / 2, CARD_Z + 0.007]}
        color={INK}
        finish="ceramic"
        castShadow={false}
      />
      <group
        ref={needle}
        position={[0, CASE_Y - 0.1, CARD_Z + 0.012]}
        rotation={[0, 0, REST.needle]}
      >
        <Box
          size={[0.012, 0.075, 0.008]}
          position={[0, 0.0375, 0]}
          color={INK}
          finish="ceramic"
          castShadow={false}
        />
        <Cone
          position={[0, 0.095, 0]}
          radius={0.022}
          height={0.04}
          segments={10}
          color={INK}
          finish="ceramic"
        />
      </group>

      <group
        ref={ness}
        position={[REST.nessX, STAGE_TOP, FIGURE_Z]}
        rotation={[0, REST.nessYaw, 0]}
      >
        <Ness detail={detail} color={color} active={active} scale={FIGURE_SCALE} rig={nessRig}>
          {/* Badge and halo both hang in body space, off the root, so the chest's turn moves neither. */}
          <group
            ref={nessHalo}
            position={[-0.05, SKELETON.chest + 0.05, 0.097]}
            rotation={[0, 0, -0.19]}
            visible={false}
          >
            <Ring
              radius={0.036}
              tube={0.006}
              segments={20}
              color={color}
              finish="ceramic"
              emissive={color}
              emissiveIntensity={1.2}
              castShadow={false}
            />
          </group>
        </Ness>
      </group>
      <group ref={h} position={[REST.hX, STAGE_TOP, FIGURE_Z]} rotation={[0, REST.hYaw, 0]}>
        <H detail={detail} color={color} active={active} scale={FIGURE_SCALE} rig={hRig}>
          <group ref={hHalo} position={[0, SKELETON.chest + 0.014, 0.094]} visible={false}>
            <Ring
              radius={0.05}
              tube={0.006}
              segments={20}
              color={color}
              finish="ceramic"
              emissive={color}
              emissiveIntensity={1.2}
              castShadow={false}
            />
          </group>
        </H>
      </group>
    </CityStage>
  );
}
