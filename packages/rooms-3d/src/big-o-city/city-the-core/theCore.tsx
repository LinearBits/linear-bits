/**
 * The Core — Mr. Null beside the gap in the sorted lattice.
 *
 * Nine sockets in a floating 3 × 3 lattice, eight of them holding a pale glass
 * shard. The shards grow down each column and column by column, so every row
 * and every column ascends and the panel reads as one sorted sequence from any
 * side. The second socket of the first column — index 1 of 9, at the middle
 * row — is a black hole, and the flat cut-out of static stands on the pavement
 * right beside it, his blank eyes level with it; the drained shard lies at his
 * feet. Active, one warm pulse of light walks the shards in sorted order and
 * leaves each one it touched lit. Coming down the first column it reaches the
 * hole: it halts above the open guard, the two jaws of the guard ring snap
 * shut around the gap, Mr. Null's eyes flare, and only then does the pulse
 * leap across the face of the ring to the shard below — the null check before
 * the touch. The static shakes harder the nearer the light comes to the gap.
 * Idle: the guard shut and dim, the pulse held at the rim, the thief still.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { MrNull } from '../cast/machines';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Cone, Ring, STAGE_TOP, Strut, glow, mixInto } from '../shared';

const { smoothstep, clamp } = THREE.MathUtils;

type Handle = (node: THREE.Group | null) => void;

/* ------------------------------------------------------------------ *
 * The lattice
 * ------------------------------------------------------------------ */

const ROWS = 3;
const COLS = 3;
const PITCH = 0.21;
/** Height of the middle row in stage space — Mr. Null's eye line. */
const MID_Y = 0.56;
const LATTICE_TILT = -0.14;
const GAP = 1;
const GUARD_R = 0.06;
const GUARD_TUBE = 0.011;
const JAW_OPEN = 0.03;
const SOCKET_R = 0.036;
const TIP = 0.026;

/** Column-major, top to bottom: index = col · 3 + row. Rows and columns both ascend, so the order reads from any side. */
const NODE_AT: readonly Vec3[] = Array.from({ length: ROWS * COLS }, (_, index) => {
  const col = Math.floor(index / ROWS);
  const row = index % ROWS;
  return [(col - 1) * PITCH, (1 - row) * PITCH, 0];
});
const SHARDS: readonly number[] = NODE_AT.map((_, index) => index).filter((index) => index !== GAP);

function shardHeight(index: number): number {
  return 0.042 + index * 0.0075;
}

function shardRadius(index: number): number {
  return 0.02 + index * 0.0014;
}

/** Every strut of the grid; the three that meet at the gap run into the socket, which hides their ends. */
const EDGES: readonly [number, number][] = (() => {
  const edges: [number, number][] = [];
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) {
      const index = col * ROWS + row;
      if (row + 1 < ROWS) edges.push([index, index + 1]);
      if (col + 1 < COLS) edges.push([index, index + ROWS]);
    }
  }
  return edges;
})();

/** Where the pulse halts: above the ring with its own radius to spare, so an open jaw never clips it. */
const STANDOFF: Vec3 = [NODE_AT[GAP]![0]!, NODE_AT[GAP]![1]! + GUARD_R + JAW_OPEN + 0.02, 0];
/** The leap's control point — in front of the ring's face and a little toward the thief. */
const HOP_CONTROL: Vec3 = [NODE_AT[GAP]![0]! - 0.05, NODE_AT[GAP]![1]! - 0.02, 0.2];

const SHARD = '#d6e6f1';
const SHARD_GLOW = '#8fc0de';
const FRAME = shade(PALETTE.steel, 0.1);
const VOID = '#050505';
const CORE_FLOOR = '#1f2a33';
const DEAD_SHARD = '#151719';
const LIGHT = PALETTE.lampCore;
const LIGHT_TRAIL = PALETTE.lampWarm;

/* ------------------------------------------------------------------ *
 * The route, beat by beat
 * ------------------------------------------------------------------ */

const DWELL_T = 0.3;
const RIDE_T = 0.55;
const FLY_T = 0.8;
const HOLD_T = 0.5;
const HOP_T = 0.75;
const HOME_T = 1.1;
const SNAP_T = 0.12;
const RELEASE_AFTER = 0.3;
const RELEASE_T = 0.4;
const FLASH_T = 0.35;

type Leg = { from: Vec3; to: Vec3; t0: number; t1: number; arc: boolean };
type Visit = { node: number; t0: number; t1: number };

const ROUTE = (() => {
  const legs: Leg[] = [];
  const visits: Visit[] = [];
  let t = 0;
  const dwell = (node: number) => {
    visits.push({ node, t0: t, t1: t + DWELL_T });
    t += DWELL_T;
  };
  const move = (from: Vec3, to: Vec3, seconds: number, arc = false) => {
    legs.push({ from, to, t0: t, t1: t + seconds, arc });
    t += seconds;
  };

  dwell(0);
  move(NODE_AT[0]!, STANDOFF, RIDE_T);
  const guardAt = t;
  t += HOLD_T;
  move(STANDOFF, NODE_AT[2]!, HOP_T, true);
  const releaseAt = t + RELEASE_AFTER;

  const rest = SHARDS.filter((node) => node > GAP);
  rest.forEach((node, k) => {
    dwell(node);
    const next = rest[k + 1]!;
    if (next === undefined) return;
    const sameColumn = Math.floor(node / ROWS) === Math.floor(next / ROWS);
    move(NODE_AT[node]!, NODE_AT[next]!, sameColumn ? RIDE_T : FLY_T);
  });
  move(NODE_AT[rest[rest.length - 1]!]!, NODE_AT[0]!, HOME_T);

  const visitAt = NODE_AT.map(
    (_, node) => visits.find((visit) => visit.node === node)?.t0 ?? Infinity,
  );
  return { legs, visits, visitAt, guardAt, releaseAt, loop: t };
})();

type Pose = {
  pulse: Vec3;
  /** 0 jaws parted … 1 shut. */
  closed: number;
  flare: number;
  /** -1 hidden, else the shockwave's progress 0 … 1. */
  flash: number;
  touched: number | null;
  pop: number;
  /** Loop time, so a shard is lit once its visit has begun; -1 lights none. */
  progress: number;
  /** Gain on Mr. Null's shake: the static grows as the light nears the gap. */
  hiss: number;
};

const IDLE: Readonly<Pose> = {
  pulse: [STANDOFF[0]!, STANDOFF[1]!, STANDOFF[2]!],
  closed: 1,
  flare: 0,
  flash: -1,
  touched: null,
  pop: 0,
  progress: -1,
  hiss: 0,
};

/** Rewritten in place every frame, so `poseAt` allocates nothing; read it before the next call. */
const SCRATCH: Pose = { ...IDLE, pulse: [0, 0, 0] };

function bezier3Into(out: Vec3, a: Vec3, c: Vec3, b: Vec3, t: number): void {
  const s = 1 - t;
  out[0] = s * s * a[0]! + 2 * s * t * c[0]! + t * t * b[0]!;
  out[1] = s * s * a[1]! + 2 * s * t * c[1]! + t * t * b[1]!;
  out[2] = s * s * a[2]! + 2 * s * t * c[2]! + t * t * b[2]!;
}

function poseAt(time: number): Readonly<Pose> {
  const u = ((time % ROUTE.loop) + ROUTE.loop) % ROUTE.loop;
  const { guardAt, releaseAt } = ROUTE;
  const pose = SCRATCH;
  const { pulse } = pose;

  pose.touched = null;
  pose.pop = 0;
  let leg: Leg | undefined;
  for (const candidate of ROUTE.legs) {
    if (u >= candidate.t0 && u < candidate.t1) leg = candidate;
  }
  let visit: Visit | undefined;
  for (const candidate of ROUTE.visits) {
    if (u >= candidate.t0 && u < candidate.t1) visit = candidate;
  }
  if (leg) {
    const v = smoothstep(u, leg.t0, leg.t1);
    if (leg.arc) bezier3Into(pulse, leg.from, HOP_CONTROL, leg.to, v);
    else mixInto(pulse, leg.from, leg.to, v);
  } else if (visit) {
    const at = NODE_AT[visit.node]!;
    pulse[0] = at[0]!;
    pulse[1] = at[1]!;
    pulse[2] = at[2]!;
    pose.touched = visit.node;
    pose.pop = Math.sin((Math.PI * (u - visit.t0)) / DWELL_T);
  } else {
    // Held at the rim: the light quivers against the check it cannot pass.
    pulse[0] = STANDOFF[0]! + Math.sin(u * 40) * 0.004;
    pulse[1] = STANDOFF[1]!;
    pulse[2] = STANDOFF[2]!;
  }

  pose.closed =
    smoothstep(u, guardAt, guardAt + SNAP_T) *
    (1 - smoothstep(u, releaseAt, releaseAt + RELEASE_T));
  pose.flare =
    smoothstep(u, guardAt, guardAt + 0.08) * (1 - smoothstep(u, guardAt + 0.2, guardAt + 0.8));
  pose.flash = u >= guardAt && u < guardAt + FLASH_T ? (u - guardAt) / FLASH_T : -1;
  pose.progress = u;

  const gap = NODE_AT[GAP]!;
  const distance = Math.hypot(pulse[0]! - gap[0]!, pulse[1]! - gap[1]!, pulse[2]! - gap[2]!);
  const proximity = 1 - clamp(distance / 0.5, 0, 1);
  pose.hiss = 1 + 3 * proximity * proximity + 4 * pose.flare;

  return pose;
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

function Pedestal({ fine }: { fine: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, STAGE_TOP + 0.012, 0]}
        radiusTop={0.3}
        radiusBottom={0.32}
        height={0.024}
        segments={28}
        color={CORE_FLOOR}
        finish="glass"
        emissive={SHARD_GLOW}
        emissiveIntensity={0.08}
      />
      <Ring
        position={[0, 0.2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.3}
        tube={0.009}
        color={SHARD}
        finish="glass"
        emissive={SHARD_GLOW}
        emissiveIntensity={0.3}
        opacity={0.55}
        castShadow={false}
      />
      {fine ? (
        <Ring
          position={[0, 0.15, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.34}
          tube={0.006}
          color={SHARD}
          finish="glass"
          emissive={SHARD_GLOW}
          emissiveIntensity={0.2}
          opacity={0.3}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

function Shard({
  index,
  fine,
  handle,
  halo,
}: {
  index: number;
  fine: boolean;
  handle: Handle;
  halo: Handle;
}) {
  const height = shardHeight(index);
  const radius = shardRadius(index);
  const glass = {
    color: SHARD,
    finish: 'glass' as const,
    emissive: SHARD_GLOW,
    emissiveIntensity: 0.35,
  };
  return (
    <group ref={handle} position={NODE_AT[index]!}>
      <Cylinder radiusTop={radius} height={height} segments={6} {...glass} castShadow={false} />
      {/* The halo is the visited set — it stays at 'low', or the walk forgets where it has been. */}
      <group ref={halo} visible={false}>
        <Sphere
          radius={radius + 0.03}
          segments={fine ? 12 : 8}
          color={LIGHT_TRAIL}
          finish="glass"
          opacity={0.28}
          emissive={LIGHT_TRAIL}
          emissiveIntensity={0.8}
          castShadow={false}
        />
      </group>
      {fine ? (
        <>
          <Cone
            position={[0, height / 2 + TIP / 2, 0]}
            radius={radius}
            height={TIP}
            segments={6}
            {...glass}
          />
          <Cone
            position={[0, -(height / 2 + TIP / 2), 0]}
            rotation={[Math.PI, 0, 0]}
            radius={radius}
            height={TIP}
            segments={6}
            {...glass}
          />
        </>
      ) : null}
    </group>
  );
}

function Socket() {
  return (
    <group position={NODE_AT[GAP]!}>
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={SOCKET_R}
        height={0.02}
        segments={16}
        color={VOID}
        finish="fabric"
        castShadow={false}
      />
      <Ring
        radius={SOCKET_R}
        tube={0.006}
        color={shade(FRAME, -0.5)}
        finish="iron"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Two jaws that part east–west, not up–down: the slit then faces the pulse
 * coming down the column, so the hole is visibly open to the light until the
 * guard shuts under it. A half torus is the +y half, and Rz(+π/2) carries
 * that to -x — so the WEST jaw is the one turned by +π/2, and each jaw slides
 * toward its own side to open.
 */
function Guard({
  color,
  active,
  fine,
  jaws,
  flash,
}: {
  color: string;
  active: boolean;
  fine: boolean;
  jaws: readonly Handle[];
  flash: Handle;
}) {
  const emission = glow(color, active, 1.2);
  return (
    <group position={NODE_AT[GAP]!}>
      {([-1, 1] as const).map((side, half) => (
        <group key={side} ref={jaws[half]!}>
          <Ring
            rotation={[0, 0, (-side * Math.PI) / 2]}
            radius={GUARD_R}
            tube={GUARD_TUBE}
            segments={20}
            arc={Math.PI}
            color={color}
            finish="ceramic"
            castShadow={false}
            {...emission}
          />
          {fine
            ? ([-1, 1] as const).map((end) => (
                <Box
                  key={end}
                  size={[0.012, 0.02, 0.026]}
                  position={[side * 0.005, end * GUARD_R, 0]}
                  color={PALETTE.steel}
                  finish="iron"
                  castShadow={false}
                />
              ))
            : null}
        </group>
      ))}
      <group ref={flash} visible={false}>
        <Ring
          radius={GUARD_R}
          tube={0.005}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1.8}
          castShadow={false}
        />
      </group>
    </group>
  );
}

function Pulse({ fine }: { fine: boolean }) {
  return (
    <>
      <Sphere
        radius={0.02}
        segments={12}
        color={LIGHT}
        finish="ceramic"
        emissive={LIGHT}
        emissiveIntensity={1.6}
        castShadow={false}
      />
      {fine ? (
        <Sphere
          radius={0.034}
          segments={12}
          color={LIGHT}
          finish="glass"
          opacity={0.3}
          emissive={LIGHT_TRAIL}
          emissiveIntensity={0.9}
          castShadow={false}
        />
      ) : null}
    </>
  );
}

/** The gap's own shard, drained and lying at the thief's feet. */
function StolenShard({ fine }: { fine: boolean }) {
  const height = shardHeight(GAP);
  const radius = shardRadius(GAP);
  return (
    <group position={[-0.31, STAGE_TOP + radius * 0.87, 0.22]} rotation={[0, 0.55, Math.PI / 2]}>
      <Cylinder radiusTop={radius} height={height} segments={6} color={DEAD_SHARD} finish="glass" />
      {fine ? (
        <>
          <Cone
            position={[0, height / 2 + TIP / 2, 0]}
            radius={radius}
            height={TIP}
            segments={6}
            color={DEAD_SHARD}
            finish="glass"
          />
          <Cone
            position={[0, -(height / 2 + TIP / 2), 0]}
            rotation={[Math.PI, 0, 0]}
            radius={radius}
            height={TIP}
            segments={6}
            color={DEAD_SHARD}
            finish="glass"
          />
        </>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

const NULL_AT: Vec3 = [-0.47, STAGE_TOP, 0.03];

export function TheCoreAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const shards = useRef<Array<THREE.Group | null>>([]);
  const halos = useRef<Array<THREE.Group | null>>([]);
  const jaws = useRef<Array<THREE.Group | null>>([]);
  const flash = useRef<THREE.Group | null>(null);
  const pulse = useRef<THREE.Group>(null);
  const nullRoot = useRef<THREE.Group | null>(null);
  const nullEyes = useRef<THREE.Group | null>(null);

  // Stable callbacks, or every render detaches and re-attaches every handle.
  const handles = useMemo(() => {
    const into =
      (list: RefObject<Array<THREE.Group | null>>, index: number): Handle =>
      (node) => {
        list.current[index] = node;
      };
    const one =
      (slot: RefObject<THREE.Group | null>): Handle =>
      (node) => {
        slot.current = node;
      };
    return {
      shard: NODE_AT.map((_, index) => into(shards, index)),
      halo: NODE_AT.map((_, index) => into(halos, index)),
      jaw: [into(jaws, 0), into(jaws, 1)],
      flash: one(flash),
      mrNull: { root: one(nullRoot), eyes: one(nullEyes) },
    };
  }, []);

  useActiveFrame(active, ({ clock }) => {
    const time = clock.getElapsedTime();
    const pose = active ? poseAt(time) : IDLE;

    if (pulse.current) pulse.current.position.set(pose.pulse[0]!, pose.pulse[1]!, pose.pulse[2]!);
    jaws.current.forEach((jaw, half) => {
      if (jaw) jaw.position.x = (half === 0 ? -1 : 1) * JAW_OPEN * (1 - pose.closed);
    });
    if (flash.current) {
      flash.current.visible = pose.flash >= 0;
      // Contracts onto the ring and never below it: a zero scale is a zero determinant.
      flash.current.scale.setScalar(1.9 - 0.9 * Math.max(0, pose.flash));
    }
    shards.current.forEach((shard, index) => {
      if (shard) shard.scale.setScalar(1 + (pose.touched === index ? 0.16 * pose.pop : 0));
    });
    halos.current.forEach((halo, index) => {
      if (halo) halo.visible = pose.progress >= ROUTE.visitAt[index]!;
    });

    if (nullRoot.current) {
      const gain = pose.hiss;
      // The lift is one-signed: the shake must never push his feet into the pavement.
      nullRoot.current.position.set(
        (Math.sin(time * 31.7) * 0.003 + Math.sin(time * 17.3 + 2) * 0.002) * gain,
        Math.abs(Math.sin(time * 23.1 + 1)) * 0.002 * gain,
        0,
      );
      nullRoot.current.rotation.set(
        0,
        Math.sin(time * 9.1 + 0.5) * 0.025 * gain,
        Math.sin(time * 13.7) * 0.012 * gain,
      );
      const drop = (time * 1.4) % 1;
      nullRoot.current.visible = !active || drop < 0.9 || drop > 0.935;
    }
    if (nullEyes.current) nullEyes.current.scale.setScalar(1 + 0.6 * pose.flare);
  });

  return (
    <CityStage color={color}>
      <Pedestal fine={fine} />
      <group position={[0, MID_Y, 0]} rotation={[LATTICE_TILT, 0, 0]}>
        {EDGES.map(([a, b]) => (
          <Strut
            key={`${a}-${b}`}
            from={NODE_AT[a]!}
            to={NODE_AT[b]!}
            radius={0.007}
            color={FRAME}
            finish="iron"
            emissive={SHARD_GLOW}
            emissiveIntensity={0.2}
          />
        ))}
        {SHARDS.map((index) => (
          <Shard
            key={index}
            index={index}
            fine={fine}
            handle={handles.shard[index]!}
            halo={handles.halo[index]!}
          />
        ))}
        <Socket />
        <Guard color={color} active={active} fine={fine} jaws={handles.jaw} flash={handles.flash} />
        <group ref={pulse} position={STANDOFF}>
          <Pulse fine={fine} />
        </group>
      </group>
      <group position={NULL_AT}>
        <MrNull detail={detail} color={color} active={active} handles={handles.mrNull} />
      </group>
      <StolenShard fine={fine} />
    </CityStage>
  );
}
