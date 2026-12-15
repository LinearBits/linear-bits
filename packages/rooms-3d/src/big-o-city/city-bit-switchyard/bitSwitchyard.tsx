/**
 * Bit Switchyard — Bitty at a wall of eight giant lever switches.
 *
 * Every lever is one bit (up = 1, and its lamp is lit), and the three beats
 * that repeat are the three things the pattern ever does to a word. MASK: a
 * translucent window drops over the low four lamps and only those stay
 * bright — the rest are still 1, just out of play, so they dim rather than
 * die. FLIP: Bitty walks the window throwing each of those levers over with
 * both stubs, and each lamp inverts as its lever crosses. SHIFT: the window
 * lifts and every lit lamp slides one slot toward bit 7 — the top lamp falls
 * off the end of the wall — while the rightmost lever drops to 0. Bitty's
 * screen reads the low three bits the whole time. Three cycles chain (each
 * starts from the word the last one left), then the yard reloads 10110010.
 * Idle: that word on the wall, the mask raised, both stubs on the one lit
 * lever of the low nibble.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Bitty } from '../cast/machines';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, STAGE_TOP, glow, toFigureSpace } from '../shared';

const { smoothstep, lerp, clamp } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The wall
 * ------------------------------------------------------------------ */

const BITS = 8;
const MASK_BITS = 4;
const SLOT = 0.115;
const PANEL_W = 0.98;
const PANEL_H = 0.72;
const PANEL_DEPTH = 0.07;
const PANEL_Z = -0.26;
const PANEL_FRONT = PANEL_Z + PANEL_DEPTH / 2;
const PANEL_TOP = STAGE_TOP + PANEL_H;

/** Bit 7 at the west end, bit 0 at the east — the word reads left to right. */
function slotX(bit: number): number {
  return (3.5 - bit) * SLOT;
}

/**
 * Levers pivot at Bitty's chest and swing in a short arc in front of it: the
 * arc's deepest reach into the yard (`BOSS_Z + ROD` plus the grip) must stay
 * clear of Bitty's chest at `BITTY_Z`, and the up-grip must sit below the
 * monitor's chin, or a throw sweeps the bar through the CRT.
 */
const PIVOT_Y = STAGE_TOP + 0.14;
const BOSS_LEN = 0.06;
const BOSS_Z = PANEL_FRONT + BOSS_LEN;
const ROD = 0.09;
/** Narrower than a slot, so two neighbouring up-levers never fuse into one bar. */
const GRIP_W = 0.09;
const GRIP_R = 0.015;
/** Rod tilt from vertical, rotated about the pivot's x axis toward the yard. */
const LEVER_UP = 0.6;
const LEVER_DOWN = Math.PI - 0.9;
const LAMP_Y = STAGE_TOP + 0.52;

const MASK_X = (slotX(MASK_BITS - 1) + slotX(0)) / 2;
const MASK_W = 0.42;
const MASK_H = 0.24;
/** In front of the bulbs' crowns, behind nothing Bitty walks under. */
const MASK_Z = PANEL_FRONT + 0.105;
/** Rails run between the lamp housings, closer to the wall than the pane. */
const RAIL_Z = PANEL_FRONT + 0.065;
const MASK_DOWN_Y = LAMP_Y;
const MASK_UP_Y = 1.0;
const RAIL_BOTTOM = STAGE_TOP + 0.22;
const RAIL_TOP = 1.2;
const RAIL_X: readonly number[] = [0, 0.46];

const PANEL = '#2c3a48';
const PLATE = shade(PANEL, -0.35);
const GRIP = '#2a2f2e';
const LENS_DARK = '#1c2926';
const MASK_GLASS = '#d7e3ea';

function leverAngle(bit: number): number {
  return bit ? LEVER_UP : LEVER_DOWN;
}

/** Where a lever's grip is, in stage space, at a given tilt. */
function gripAt(out: Vec3, bit: number, angle: number): Vec3 {
  out[0] = slotX(bit);
  out[1] = PIVOT_Y + ROD * Math.cos(angle);
  out[2] = BOSS_Z + ROD * Math.sin(angle);
  return out;
}

/* ------------------------------------------------------------------ *
 * The word, beat by beat
 * ------------------------------------------------------------------ */

const IDLE_WORD = 0b10110010;
const LOW_MASK = 0b00001111;
const CYCLES = 3;

/** index = bit, so `bits[0]` is the rightmost lever. */
function toBits(word: number): readonly number[] {
  return Array.from({ length: BITS }, (_, bit) => (word >> bit) & 1);
}

type Cycle = { start: readonly number[]; flipped: readonly number[]; shifted: readonly number[] };

/** Each cycle starts from the word the last one ended on; the loop reloads the idle word. */
const CYCLE_WORDS: readonly Cycle[] = (() => {
  const cycles: Cycle[] = [];
  let word = IDLE_WORD;
  for (let index = 0; index < CYCLES; index += 1) {
    const flipped = word ^ LOW_MASK;
    const shifted = (flipped << 1) & 0xff;
    cycles.push({ start: toBits(word), flipped: toBits(flipped), shifted: toBits(shifted) });
    word = shifted;
  }
  return cycles;
})();
const IDLE_BITS = CYCLE_WORDS[0]!.start;

const MASK_T = 2.4;
const FLIP_T = 3.6;
const SHIFT_T = 3.0;
const CYCLE_T = MASK_T + FLIP_T + SHIFT_T;
const LOOP_T = CYCLE_T * CYCLES;

const FLIP_APPROACH = 0.45;
const THROW = 0.32;
const PER_LEVER = 0.7;
const LAST_THROW_END = FLIP_APPROACH + (MASK_BITS - 1) * PER_LEVER + THROW;

/* ------------------------------------------------------------------ *
 * Bitty
 * ------------------------------------------------------------------ */

const BITTY_SCALE = 1;
const BITTY_Z = 0.05;
const BACK_Z = 0.26;
/**
 * How far the monitor swivels to show the room the number it is holding.
 *
 * Bitty works a wall that faces away from the door, so for the ~60% of the loop
 * when its stubs are not on a grip the CRT — the whole point of the district —
 * was pointed at the panel. A CRT on a swivel is the honest way to fix that:
 * the body keeps its station, the screen turns to the reader.
 */
const SCREEN_TO_ROOM = Math.PI;
const HOME_X = MASK_X;
const STUB_SHOULDER_X = 0.098;
const STUB_SHOULDER_Y = 0.225;
const STUB_NECK_Y = 0.275;
/** Each stub takes its own end of the bar rather than both converging on the middle. */
const GRIP_REACH = 0.04;
/** Into the wall, on the throw. Any more and the monitor's chin meets the up-grip. */
const LEAN = 0.06;

type ArmPair = [[number, number], [number, number]];
type Pose = {
  /** What the levers show; the screen mirrors the low three. */
  bits: number[];
  /** What the lamps show — during the slide the old word, travelling. */
  lamps: readonly number[];
  /** 0..1 slot offset of every lit lamp toward bit 7. */
  slide: number;
  masked: boolean;
  paneY: number;
  levers: number[];
  bitty: {
    x: number;
    z: number;
    bob: number;
    lean: number;
    tilt: number;
    turn: number;
    arms: ArmPair;
  };
};

/** One pose, filled in place every frame: the callback allocates nothing that grows. */
const POSE: Pose = {
  bits: Array.from({ length: BITS }, () => 0),
  lamps: IDLE_BITS,
  slide: 0,
  masked: false,
  paneY: MASK_UP_Y,
  levers: Array.from({ length: BITS }, () => 0),
  bitty: {
    x: 0,
    z: 0,
    bob: 0,
    lean: 0,
    tilt: 0,
    turn: 0,
    arms: [
      [0, 0],
      [0, 0],
    ],
  },
};
const ORIGIN: Vec3 = [0, 0, 0];
const TARGET: Vec3 = [0, 0, 0];
const ARMS_A: ArmPair = [
  [0, 0],
  [0, 0],
];
const ARMS_B: ArmPair = [
  [0, 0],
  [0, 0],
];
const ARMS_C: ArmPair = [
  [0, 0],
  [0, 0],
];
const REST_ARMS: ArmPair = [
  [-0.35, -0.1],
  [-0.35, 0.1],
];
const FORWARD_ARMS: ArmPair = [
  [-1.45, -0.25],
  [-1.45, 0.25],
];

/**
 * `aimArm` in shared.tsx inverts the humanoid rig's shoulder height and span;
 * Bitty's stubs pivot lower and closer, so the same inversion runs here on its
 * own numbers. Writes [rotation.x, rotation.z] for one stub.
 */
function aimStub(side: 1 | -1, local: Vec3, out: [number, number]): void {
  const dx = local[0]! + side * GRIP_REACH - side * STUB_SHOULDER_X;
  const dy = local[1]! - STUB_SHOULDER_Y;
  const dz = local[2]!;
  const length = Math.max(1e-4, Math.hypot(dx, dy, dz));
  out[0] = Math.atan2(-dz, -dy);
  out[1] = Math.asin(clamp(dx / length, -1, 1));
}

/** Both stubs at a stage-space target, from a figure standing at `origin` facing the wall. */
function stubsToward(target: Vec3, origin: Vec3, out: ArmPair): ArmPair {
  const local = toFigureSpace(target, origin, Math.PI, BITTY_SCALE);
  aimStub(-1, local, out[0]!);
  aimStub(1, local, out[1]!);
  return out;
}

function blendArms(from: ArmPair, to: ArmPair, t: number, out: ArmPair): ArmPair {
  for (let index = 0; index < 2; index += 1) {
    out[index]![0] = lerp(from[index]![0]!, to[index]![0]!, t);
    out[index]![1] = lerp(from[index]![1]!, to[index]![1]!, t);
  }
  return out;
}

/** Head tilt (rotation.x, negative looks up) toward a stage-space point. */
function lookAt(target: Vec3, origin: Vec3): number {
  const local = toFigureSpace(target, origin, Math.PI, BITTY_SCALE);
  // Capped short of straight up: past that the screen faces the ceiling and its digits go unread.
  return clamp(-Math.atan2(local[1]! - STUB_NECK_Y - 0.1, Math.max(0.05, local[2]!)), -0.5, 0.3);
}

function setOrigin(x: number, bob: number, z: number): Vec3 {
  ORIGIN[0] = x;
  ORIGIN[1] = STAGE_TOP + bob;
  ORIGIN[2] = z;
  return ORIGIN;
}

function setPane(y: number): Vec3 {
  TARGET[0] = MASK_X;
  TARGET[1] = y;
  TARGET[2] = MASK_Z;
  return TARGET;
}

function showWord(word: readonly number[]): void {
  for (let bit = 0; bit < BITS; bit += 1) {
    POSE.bits[bit] = word[bit]!;
    POSE.levers[bit] = leverAngle(word[bit]!);
  }
}

function placeBitty(
  x: number,
  z: number,
  bob: number,
  lean: number,
  tilt: number,
  turn: number,
): void {
  const { bitty } = POSE;
  bitty.x = x;
  bitty.z = z;
  bitty.bob = bob;
  bitty.lean = lean;
  bitty.tilt = tilt;
  bitty.turn = turn;
}

function idlePose(): Pose {
  const x = slotX(1);
  showWord(IDLE_BITS);
  POSE.lamps = IDLE_BITS;
  POSE.slide = 0;
  POSE.masked = false;
  POSE.paneY = MASK_UP_Y;
  placeBitty(x, BITTY_Z, 0, 0, 0.1, 0);
  stubsToward(
    gripAt(TARGET, 1, leverAngle(IDLE_BITS[1]!)),
    setOrigin(x, 0, BITTY_Z),
    POSE.bitty.arms,
  );
  return POSE;
}

function poseAt(time: number): Pose {
  const loop = ((time % LOOP_T) + LOOP_T) % LOOP_T;
  const cycle = Math.floor(loop / CYCLE_T);
  const { start, flipped, shifted } = CYCLE_WORDS[cycle]!;
  const u = loop - cycle * CYCLE_T;

  if (u < MASK_T) {
    // MASK: the window comes down over the low nibble; the rest of the wall is not in play.
    const drop = smoothstep(u, 0.35, 1.25);
    showWord(start);
    POSE.lamps = start;
    POSE.slide = 0;
    POSE.masked = drop > 0.85;
    POSE.paneY = lerp(MASK_UP_Y, MASK_DOWN_Y, drop);
    const origin = setOrigin(HOME_X, 0, BACK_Z);
    const pane = setPane(POSE.paneY);
    placeBitty(HOME_X, BACK_Z, 0, 0, lookAt(pane, origin), SCREEN_TO_ROOM);
    stubsToward(pane, origin, POSE.bitty.arms);
    return POSE;
  }

  if (u < MASK_T + FLIP_T) {
    // FLIP: walk the window, bit 3 to bit 0, and throw each lever over with both stubs.
    const v = u - MASK_T;
    const approach = smoothstep(v, 0, FLIP_APPROACH);
    let x = lerp(HOME_X, slotX(MASK_BITS - 1), approach);
    let z = lerp(BACK_Z, BITTY_Z, approach);
    let walking = approach * (1 - approach) * 4;
    let glance = 0;
    // The bar in hand, the next one along, and how far the stubs have moved between them.
    let held = MASK_BITS - 1;
    let next = MASK_BITS - 1;
    let handoff = 0;
    showWord(start);
    for (let k = 0; k < MASK_BITS; k += 1) {
      const bit = MASK_BITS - 1 - k;
      const t0 = FLIP_APPROACH + k * PER_LEVER;
      const p = smoothstep(v, t0, t0 + THROW);
      POSE.levers[bit] = lerp(leverAngle(start[bit]!), leverAngle(flipped[bit]!), p);
      if (p >= 0.5) POSE.bits[bit] = flipped[bit]!;
      // The lamp inverts as the lever crosses: Bitty glances up to see it.
      glance = Math.max(glance, Math.sin(p * Math.PI));
      if (bit > 0) {
        const w = smoothstep(v, t0 + THROW, t0 + PER_LEVER);
        x = lerp(x, slotX(bit - 1), w);
        walking = Math.max(walking, w * (1 - w) * 4);
        if (w > 0) {
          held = bit;
          next = bit - 1;
          handoff = w;
        }
      }
    }
    const retreat = smoothstep(v, LAST_THROW_END + 0.05, FLIP_T - 0.05);
    x = lerp(x, HOME_X, retreat);
    z = lerp(z, BACK_Z, retreat);
    walking = Math.max(walking, retreat * (1 - retreat) * 4);
    const bob = walking * Math.abs(Math.sin(v * 22)) * 0.012;
    const origin = setOrigin(x, bob, z);
    POSE.lamps = POSE.bits;
    POSE.slide = 0;
    POSE.masked = true;
    POSE.paneY = MASK_DOWN_Y;

    // Stubs leave the lowered window for the first grip on the way in, follow
    // each bar through its throw, cross to the next bar as Bitty walks, and
    // drop to rest on the way out.
    const pane = setPane(MASK_DOWN_Y);
    const tiltIn = lerp(lookAt(pane, origin), lerp(0.1, -0.3, glance), approach);
    stubsToward(pane, origin, ARMS_A);
    stubsToward(gripAt(TARGET, held, POSE.levers[held]!), origin, ARMS_B);
    if (handoff > 0)
      blendArms(
        ARMS_B,
        stubsToward(gripAt(TARGET, next, POSE.levers[next]!), origin, ARMS_C),
        handoff,
        ARMS_B,
      );
    blendArms(ARMS_A, ARMS_B, approach, ARMS_A);
    blendArms(ARMS_A, REST_ARMS, retreat, POSE.bitty.arms);
    const swivel = lerp(lerp(SCREEN_TO_ROOM, 0, approach), SCREEN_TO_ROOM, retreat);
    placeBitty(x, z, bob, -LEAN * glance, lerp(tiltIn, -0.2, retreat), swivel);
    return POSE;
  }

  // SHIFT: the window lifts, every lit lamp slides one slot toward bit 7, the
  // top one off the end of the wall, and lever 0 drops. Levers follow the
  // light as a domino from bit 0 up.
  const w = u - MASK_T - FLIP_T;
  const rise = smoothstep(w, 0.1, 0.8);
  const slide = smoothstep(w, 1.05, 1.75);
  const reload = cycle === CYCLES - 1 ? smoothstep(w, 2.35, 2.85) : 0;
  showWord(flipped);
  for (let bit = 0; bit < BITS; bit += 1) {
    const t0 = 1.1 + bit * 0.075;
    const s = smoothstep(w, t0, t0 + 0.3);
    const from = leverAngle(flipped[bit]!);
    const to = leverAngle(shifted[bit]!);
    POSE.levers[bit] =
      reload > 0 ? lerp(to, leverAngle(IDLE_BITS[bit]!), reload) : lerp(from, to, s);
    if (reload >= 0.5) POSE.bits[bit] = IDLE_BITS[bit]!;
    else if (s >= 0.5) POSE.bits[bit] = shifted[bit]!;
  }
  POSE.lamps = slide < 1 ? flipped : reload >= 0.5 ? IDLE_BITS : shifted;
  POSE.slide = slide < 1 ? slide : 0;
  POSE.masked = rise < 0.3;
  POSE.paneY = lerp(MASK_DOWN_Y, MASK_UP_Y, rise);

  // Both stubs come up and sweep toward bit 7 — the direction the light goes —
  // then settle on the raised window, which is where the next MASK begins.
  const raise = smoothstep(w, 0.15, 0.85);
  const sweep = smoothstep(w, 0.95, 1.8) * (1 - smoothstep(w, 2.2, 2.6));
  const settle = smoothstep(w, 2.55, 2.95);
  const origin = setOrigin(HOME_X, 0, BACK_Z);
  const pane = setPane(POSE.paneY);
  blendArms(REST_ARMS, FORWARD_ARMS, raise, ARMS_A);
  ARMS_A[0]![1] = lerp(ARMS_A[0]![1]!, 1.2, sweep);
  ARMS_A[1]![1] = lerp(ARMS_A[1]![1]!, 1.2, sweep);
  blendArms(ARMS_A, stubsToward(pane, origin, ARMS_B), settle, POSE.bitty.arms);
  placeBitty(
    HOME_X,
    BACK_Z,
    0,
    0,
    lerp(lerp(-0.2, -0.1, sweep), lookAt(pane, origin), settle),
    SCREEN_TO_ROOM,
  );
  return POSE;
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

type Handle = (node: THREE.Group | null) => void;

function Lever({ bit, fine, pivot }: { bit: number; fine: boolean; pivot: Handle }) {
  return (
    <group position={[slotX(bit), PIVOT_Y, PANEL_FRONT]}>
      {fine ? (
        <Box
          size={[0.07, 0.16, 0.01]}
          position={[0, 0, 0.005]}
          color={PLATE}
          finish="paintedTrim"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, BOSS_LEN / 2]}
        radiusTop={0.028}
        radiusBottom={0.024}
        height={BOSS_LEN}
        segments={12}
        color={PALETTE.iron}
        finish="iron"
      />
      <group ref={pivot} position={[0, 0, BOSS_LEN]} rotation={[leverAngle(IDLE_BITS[bit]!), 0, 0]}>
        <Box
          size={[0.024, ROD, 0.024]}
          position={[0, ROD / 2, 0]}
          color={PALETTE.steel}
          finish="iron"
        />
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          position={[0, ROD, 0]}
          radiusTop={GRIP_R}
          height={GRIP_W}
          segments={10}
          color={GRIP}
          finish="fabric"
        />
      </group>
    </group>
  );
}

function Lamp({
  bit,
  color,
  active,
  bright,
  dim,
}: {
  bit: number;
  color: string;
  active: boolean;
  bright: Handle;
  dim: Handle;
}) {
  return (
    <group position={[slotX(bit), LAMP_Y, PANEL_FRONT]}>
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.025]}
        radiusTop={0.038}
        radiusBottom={0.034}
        height={0.05}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
      />
      <Sphere
        position={[0, 0, 0.05]}
        radius={0.03}
        segments={12}
        color={LENS_DARK}
        finish="glass"
        castShadow={false}
      />
      {/* Lit and masked-out are separate bulbs with `visible` swapped: materials are shared, so nothing is tinted per frame. */}
      <group ref={dim} visible={false}>
        <Sphere
          position={[0, 0, 0.052]}
          radius={0.031}
          segments={12}
          color={shade(color, -0.45)}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={0.22}
          castShadow={false}
        />
      </group>
      <group ref={bright} visible={IDLE_BITS[bit]! === 1}>
        <Sphere
          position={[0, 0, 0.053]}
          radius={0.033}
          segments={12}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.3)}
          castShadow={false}
        />
      </group>
    </group>
  );
}

function SwitchWall({ fine }: { fine: boolean }) {
  return (
    <group>
      <SoftBox
        size={[PANEL_W, PANEL_H, PANEL_DEPTH]}
        radius={0.02}
        position={[0, STAGE_TOP + PANEL_H / 2, PANEL_Z]}
        color={PANEL}
        finish="paintedTrim"
      />
      <Box
        size={[PANEL_W + 0.04, 0.035, PANEL_DEPTH + 0.05]}
        position={[0, PANEL_TOP + 0.0175, PANEL_Z]}
        color={PALETTE.iron}
        finish="iron"
      />
      <Box
        size={[PANEL_W + 0.04, 0.06, PANEL_DEPTH + 0.05]}
        position={[0, STAGE_TOP + 0.03, PANEL_Z]}
        color={PALETTE.iron}
        finish="iron"
      />
      {fine ? (
        <>
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0, STAGE_TOP + 0.08, PANEL_FRONT + 0.02]}
            radiusTop={0.014}
            height={0.9}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.16, 0.05, 0.01]}
            position={[-0.36, PANEL_TOP - 0.055, PANEL_FRONT + 0.005]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          {([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.38, (PANEL_TOP + STAGE_TOP) / 2, PANEL_Z - 0.1]}
              rotation={[0.19, 0, 0]}
              radiusTop={0.012}
              height={PANEL_H + 0.02}
              segments={8}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

function MaskGantry({ fine, pane }: { fine: boolean; pane: Handle }) {
  return (
    <group>
      {RAIL_X.map((x) => (
        <Cylinder
          key={x}
          position={[x, (RAIL_BOTTOM + RAIL_TOP) / 2, RAIL_Z]}
          radiusTop={0.01}
          height={RAIL_TOP - RAIL_BOTTOM}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[MASK_X, RAIL_TOP, RAIL_Z]}
        radiusTop={0.012}
        height={RAIL_X[1]! - RAIL_X[0]! + 0.04}
        segments={8}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <group ref={pane} position={[MASK_X, MASK_UP_Y, MASK_Z]}>
        <SoftBox
          size={[MASK_W, MASK_H, 0.024]}
          radius={0.01}
          color={MASK_GLASS}
          finish="glass"
          opacity={0.3}
          transparent
          emissive={MASK_GLASS}
          emissiveIntensity={0.12}
          castShadow={false}
        />
        {fine
          ? RAIL_X.map((x) => (
              <Box
                key={x}
                size={[0.034, 0.06, MASK_Z - RAIL_Z + 0.03]}
                position={[x - MASK_X, 0, (RAIL_Z - MASK_Z) / 2]}
                color={PALETTE.steel}
                finish="iron"
                castShadow={false}
              />
            ))
          : null}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function BitSwitchyardAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const levers = useRef<Array<THREE.Group | null>>([]);
  const brights = useRef<Array<THREE.Group | null>>([]);
  const dims = useRef<Array<THREE.Group | null>>([]);
  const pane = useRef<THREE.Group | null>(null);
  const bittyRoot = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group | null>(null);
  const arms = useRef<Array<THREE.Group | null>>([]);
  const screen = useRef<THREE.Group | null>(null);

  // Stable callbacks, or every render detaches and re-attaches every handle.
  const handles = useMemo(() => {
    const into =
      (list: { current: Array<THREE.Group | null> }, index: number): Handle =>
      (node) => {
        list.current[index] = node;
      };
    return {
      lever: Array.from({ length: BITS }, (_, bit) => into(levers, bit)),
      bright: Array.from({ length: BITS }, (_, bit) => into(brights, bit)),
      dim: Array.from({ length: BITS }, (_, bit) => into(dims, bit)),
      pane: (node: THREE.Group | null) => {
        pane.current = node;
      },
      bitty: {
        head: (node: THREE.Group | null) => {
          head.current = node;
        },
        arms: [into(arms, 0), into(arms, 1)],
        screen: (node: THREE.Group | null) => {
          screen.current = node;
        },
      },
    };
  }, []);

  useActiveFrame(active, ({ clock }) => {
    const pose = active ? poseAt(clock.getElapsedTime()) : idlePose();

    levers.current.forEach((lever, bit) => {
      if (lever) lever.rotation.x = pose.levers[bit]!;
    });
    brights.current.forEach((bulb, bit) => {
      if (!bulb) return;
      const lit = pose.lamps[bit]! === 1;
      const out = pose.masked && bit >= MASK_BITS;
      bulb.visible = lit && !out;
      bulb.position.x = -SLOT * pose.slide;
      // The top bit has no slot to slide into: it shrinks away past the end of the wall.
      bulb.scale.setScalar(bit === BITS - 1 ? 1 - pose.slide * 0.75 : 1);
    });
    dims.current.forEach((bulb, bit) => {
      if (bulb) bulb.visible = pose.lamps[bit]! === 1 && pose.masked && bit >= MASK_BITS;
    });
    if (pane.current) pane.current.position.y = pose.paneY;

    const { bitty } = pose;
    if (bittyRoot.current) {
      bittyRoot.current.position.set(bitty.x, STAGE_TOP + bitty.bob, bitty.z);
      bittyRoot.current.rotation.x = bitty.lean;
    }
    arms.current.forEach((arm, index) => {
      if (arm) arm.rotation.set(bitty.arms[index]![0]!, 0, bitty.arms[index]![1]!);
    });
    // XYZ order: the tilt is applied in the head's own frame, so once the
    // monitor has swivelled past 90 degrees a "look up at the pane" leans the
    // screen away from the room instead of toward it. cos(turn) flips it back.
    if (head.current) head.current.rotation.set(bitty.tilt * Math.cos(bitty.turn), bitty.turn, 0);
    if (screen.current) {
      // Digits read left to right, so digit k is bit 2 - k; each holds glyph-0 then glyph-1 (machines.tsx).
      screen.current.children.forEach((digit, index) => {
        const bit = pose.bits[2 - index]!;
        digit.children[0]!.visible = bit === 0;
        digit.children[1]!.visible = bit === 1;
      });
    }
  });

  return (
    <CityStage color={color}>
      <SwitchWall fine={fine} />
      {Array.from({ length: BITS }, (_, bit) => (
        <Lever key={bit} bit={bit} fine={fine} pivot={handles.lever[bit]!} />
      ))}
      {Array.from({ length: BITS }, (_, bit) => (
        <Lamp
          key={bit}
          bit={bit}
          color={color}
          active={active}
          bright={handles.bright[bit]!}
          dim={handles.dim[bit]!}
        />
      ))}
      <MaskGantry fine={fine} pane={handles.pane} />
      <group ref={bittyRoot} position={[slotX(1), STAGE_TOP, BITTY_Z]}>
        <Bitty
          rotation={[0, Math.PI, 0]}
          scale={BITTY_SCALE}
          detail={detail}
          color={color}
          active={active}
          handles={handles.bitty}
        />
      </group>
    </CityStage>
  );
}
