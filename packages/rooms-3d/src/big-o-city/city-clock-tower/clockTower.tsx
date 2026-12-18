/**
 * Big-O Clock Tower — the city's complexity landmark.
 *
 * A red-brick tower with one face and one hand. The upper half of the dial is
 * the O itself, split into seven bands from green O(1) at nine o'clock, over
 * amber O(n) at twelve, to red O(n!) at three — and the bands narrow as they
 * climb, because the classes crowd together at the expensive end. Selected,
 * the hand climbs the O one class at a time, dwelling on each for a shorter
 * beat than the last (the tick quickens), the band under it lights, and a halo
 * round the bezel fills green to red behind it — the tower's tone warms with
 * the cost. On the ledge beneath, five pigeons sit sorted by size. As the hand
 * leaves amber the second-smallest flutters to the fat end of the row, and the
 * row bubbles it back: one hop left past a bigger neighbour per beat, sorted
 * again before the hand reaches red. Then the hand rewinds to green and the
 * reading starts over. Idle, the hand rests on O(n) and the pigeons are
 * already in order.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange, shade } from '../../shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  registerRoomPrimitiveCache,
} from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CityStage,
  Cone,
  Ring,
  STAGE_TOP,
  beat,
  bubbleSort,
  glow,
  track,
  type Key,
} from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The tower
 * ------------------------------------------------------------------ */

const BASE_TOP = STAGE_TOP + 0.08;
const SHAFT_TOP = 0.84;
const SHAFT_HALF_BOTTOM = 0.2;
const SHAFT_HALF_TOP = 0.165;
/** The pigeons' ledge doubles as the band the clock head sits on. */
const LEDGE_TOP = 0.865;
const HEAD_HALF = 0.2;
const HEAD_TOP = 1.235;
const CORNICE_TOP = 1.263;
const ROOF_HEIGHT = 0.085;
/** The face is a tight fit: the halo must clear the cornice above and the bezel the ledge below. */
const FACE_Y = 1.042;
/** The south face of the clock head, which the dial is mounted on. */
const FACE_Z = HEAD_HALF;

const BRICK = '#9b5a44';
const MORTAR = shade(BRICK, -0.22);
const STONE = PALETTE.stoneLight;
const SLATE = '#3f4c55';
const DIAL = '#f3e9d2';
const GLASS = '#1f2a3a';

/** Half-width of the tapering shaft at a height — so doors and windows sit on the wall. */
function shaftHalf(y: number): number {
  return lerp(SHAFT_HALF_BOTTOM, SHAFT_HALF_TOP, (y - BASE_TOP) / (SHAFT_TOP - BASE_TOP));
}

/* ------------------------------------------------------------------ *
 * The dial
 *
 * Seven classes, cheap to dear, each given a wedge of the upper half of the O.
 * Widths narrow as they climb: O(1) gets forty degrees, O(n!) twelve, and
 * amber O(n) lands centred on twelve o'clock. Angles below are clock angles —
 * radians clockwise from twelve — and a group turned by `-angle` about +Z
 * points its local +Y that way.
 * ------------------------------------------------------------------ */

const CLASSES = [
  { name: 'O(1)', color: '#37c96e', width: 40 },
  { name: 'O(log n)', color: '#a3d63a', width: 34 },
  { name: 'O(n)', color: '#f2cf35', width: 32 },
  { name: 'O(n log n)', color: '#f5ae2b', width: 26 },
  { name: 'O(n²)', color: '#ff8628', width: 20 },
  { name: 'O(2ⁿ)', color: '#ff5233', width: 16 },
  { name: 'O(n!)', color: '#e0293b', width: 12 },
] as const;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Sector edges: BOUNDS[i]…BOUNDS[i + 1] is class i, from nine o'clock round to three. */
const BOUNDS = CLASSES.reduce<number[]>(
  (edges, cls) => [...edges, edges[edges.length - 1]! + rad(cls.width)],
  [-Math.PI / 2],
);
const CENTRES = CLASSES.map((_, index) => (BOUNDS[index]! + BOUNDS[index + 1]!) / 2);
/** A halo arc lights once the hand is this far into its sector — the bezel warms a hair behind the hand. */
const HALO_LEAD = 0.02;

const BAND_R = 0.135;
const BAND_TUBE = 0.022;
const BEZEL_R = 0.163;
const HALO_R = 0.178;
const DIAL_Z = FACE_Z + 0.005;
const BAND_Z = FACE_Z + 0.022;
const HAND_Z = FACE_Z + 0.04;

function sectorOf(angle: number): number {
  let index = 0;
  while (index < CLASSES.length - 1 && angle >= BOUNDS[index + 1]!) index += 1;
  return index;
}

/* ------------------------------------------------------------------ *
 * The ledge
 * ------------------------------------------------------------------ */

const SLOT_X = [-0.15, -0.075, 0, 0.075, 0.15] as const;
/** Body scale by pigeon id — the id IS the size rank, so a sorted row reads 0…4. */
const PIGEON_SIZE = [0.62, 0.78, 0.94, 1.1, 1.26] as const;
const PIGEON_BODY = 0.024;
const LEDGE_Z = 0.262;
/** The one that strays: small enough that a row with it at the fat end is plainly wrong. */
const HOPPER = 1;
const SORTED = [0, 1, 2, 3, 4] as const;
const SIDES = [-1, 1] as const;
/** The row after the hopper flutters to the east end — three inversions, three hops back. */
const STRAYED = [0, 2, 3, 4, 1] as const;

const PIGEON_TONE = SLOT_X.map((_, id) =>
  id === HOPPER
    ? '#dad6cf'
    : seededPick('clock-pigeons', id, ['#8a92a0', '#7d8593', '#97a0ad', '#6f7784']),
);
const PIGEON_TILT = SLOT_X.map((_, id) => seededRange('clock-pigeons', id + 10, -0.12, 0.12));

const { swaps: SWAPS, stages: STAGES } = bubbleSort(STRAYED);

/* ------------------------------------------------------------------ *
 * The clock
 *
 * One loop. The hand dwells on each class for a shorter beat than the last,
 * so the tick quickens as the cost climbs; the pigeons run their whole sort
 * between the hand leaving amber and reaching red. Every moving part reads
 * its state off the same `t`, so a frame is a pure function of the clock.
 * ------------------------------------------------------------------ */

const DWELL = [1.4, 1.2, 1.0, 0.8, 0.65, 0.5, 0.45] as const;
const TRAVEL = 0.32;

function schedule(): { arrive: number[]; leave: number[] } {
  const arrive: number[] = [];
  const leave: number[] = [];
  let cursor = 0;
  DWELL.forEach((dwell, index) => {
    arrive[index] = cursor;
    leave[index] = cursor + dwell;
    cursor = leave[index]! + TRAVEL;
  });
  return { arrive, leave };
}
const { arrive: ARRIVE, leave: LEAVE } = schedule();
const LAST = CLASSES.length - 1;
const REWIND = 1.1;
const T_HOME = LEAVE[LAST]! + REWIND;
const PERIOD = T_HOME + 0.4;
/** Idle reads the loop at one fixed moment: hand centred on O(n), row untouched. */
const IDLE_TIME = ARRIVE[2]! + DWELL[2]! / 2;

const T_FLUTTER = LEAVE[2]! - 0.1;
const FLUTTER = 0.7;
const T_HOPS = T_FLUTTER + FLUTTER + 0.15;
const HOP = 0.45;
/** Sorted again here — as the hand leaves orange, a beat before ARRIVE[5], the first red the copy promises it beats. */
const T_SORTED = T_HOPS + SWAPS.length * HOP;

const T_FEATHER = T_FLUTTER + 0.3;
const FEATHER_FALL = 2.8;
const FEATHER_X = SLOT_X[2]! + 0.02;
const FEATHER_TOP = LEDGE_TOP + 0.09;

/** Clock angle of the hand: a dwell on each centre, then one quick rewind to green. */
const HAND: Key[] = [
  ...CLASSES.flatMap((_, index): Key[] => [
    [ARRIVE[index]!, CENTRES[index]!],
    [LEAVE[index]!, CENTRES[index]!],
  ]),
  [T_HOME, CENTRES[0]!],
  [PERIOD, CENTRES[0]!],
];

type RowState = { from: readonly number[]; to: readonly number[]; u: number; flight: boolean };

/** Which row the ledge is between at `t`, how far across, and whether the hopper is on its long flight. */
function rowAt(t: number, row: RowState): void {
  row.flight = false;
  if (t < T_FLUTTER || t >= T_SORTED) {
    row.from = row.to = SORTED;
    row.u = 0;
  } else if (t < T_FLUTTER + FLUTTER) {
    row.from = SORTED;
    row.to = STRAYED;
    row.u = smoothstep((t - T_FLUTTER) / FLUTTER, 0.04, 0.96);
    row.flight = true;
  } else if (t < T_HOPS) {
    row.from = row.to = STRAYED;
    row.u = 0;
  } else {
    const step = Math.min(SWAPS.length - 1, Math.floor((t - T_HOPS) / HOP));
    row.from = STAGES[step]!;
    row.to = STAGES[step + 1]!;
    row.u = smoothstep((t - T_HOPS) / HOP - step, 0.1, 0.9);
  }
}
/** Filled in place each frame rather than allocated. */
const ROW: RowState = { from: SORTED, to: SORTED, u: 0, flight: false };

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/**
 * Unit-radius sector arcs, built once per proportion and sweep.
 *
 * Not `unitTorus`: it snaps a sweep to a 128th of a turn, which on these widths
 * would leave up to a degree of the dark base band showing between two sectors
 * of the O. The sectors are fixed, so an exact cache stays this small.
 */
const arcGeometries = new Map<string, THREE.TorusGeometry>();
registerRoomPrimitiveCache(arcGeometries);
function arcGeometry(tubeRatio: number, length: number): THREE.TorusGeometry {
  const key = `${tubeRatio}:${length}`;
  let geometry = arcGeometries.get(key);
  if (!geometry) {
    geometry = new THREE.TorusGeometry(
      1,
      tubeRatio,
      7,
      Math.max(6, Math.round(length * 16)),
      length,
    );
    arcGeometries.set(key, geometry);
  }
  return geometry;
}

/**
 * A band of the O: a torus arc between two clock angles, squashed flat. The
 * arc grows anticlockwise from local +X, so the mesh is turned to put its
 * start at the sector's END and swept back through the sector's width.
 */
function Arc({
  from,
  to,
  radius,
  tube,
  flatten = 1,
  z,
  color,
  finish = 'ceramic',
  emissive,
  emissiveIntensity,
}: {
  from: number;
  to: number;
  radius: number;
  tube: number;
  flatten?: number;
  z: number;
  color: string;
  finish?: 'ceramic' | 'stone' | 'brass';
  emissive?: string;
  emissiveIntensity?: number;
}) {
  const length = to - from;
  return (
    <mesh
      position={[0, 0, z]}
      rotation={[0, 0, Math.PI / 2 - to]}
      scale={[radius, radius, radius * flatten]}
      geometry={arcGeometry(tube / radius, length)}
      castShadow
      receiveShadow
    >
      <Surface
        color={color}
        finish={finish}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  );
}

/** A pointed window let into the shaft: dark glass with a faint lamp behind it, an arched head, a sill. */
function TowerWindow({
  y,
  side,
  fine,
}: {
  y: number;
  side: 'south' | 'east' | 'west';
  fine: boolean;
}) {
  const half = shaftHalf(y);
  const glass = {
    color: GLASS,
    finish: 'glass',
    emissive: PALETTE.lampWarm,
    emissiveIntensity: 0.22,
  } as const;
  if (side === 'south') {
    return (
      <group position={[0, y, half + 0.002]}>
        <Box size={[0.06, 0.11, 0.016]} {...glass} />
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0.055, 0]}
          radiusTop={0.03}
          height={0.016}
          segments={12}
          {...glass}
        />
        {fine ? (
          <Box
            size={[0.09, 0.012, 0.03]}
            position={[0, -0.06, 0.008]}
            color={STONE}
            finish="stone"
          />
        ) : null}
      </group>
    );
  }
  const x = side === 'east' ? half + 0.002 : -(half + 0.002);
  return (
    <group position={[x, y, 0]}>
      <Box size={[0.016, 0.11, 0.06]} {...glass} />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.055, 0]}
        radiusTop={0.03}
        height={0.016}
        segments={12}
        {...glass}
      />
    </group>
  );
}

/** Body, head with beak, a lifted tail; eyes, wings and feet at high. Sized by rank. */
function Pigeon({
  size,
  tone,
  fine,
  head,
  wings,
}: {
  size: number;
  tone: string;
  fine: boolean;
  head: (node: THREE.Group | null) => void;
  wings: readonly [(node: THREE.Group | null) => void, (node: THREE.Group | null) => void];
}) {
  const r = PIGEON_BODY;
  return (
    <group scale={size}>
      <Sphere
        position={[0, 0.95 * r, 0]}
        radius={r}
        scale={[1, 0.88, 1.3]}
        segments={12}
        color={tone}
        finish="fabric"
      />
      <group ref={head} position={[0, 1.65 * r, 0.95 * r]}>
        <Sphere radius={0.56 * r} segments={10} color={tone} finish="fabric" />
        <Cone
          position={[0, -0.05 * r, 0.7 * r]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.17 * r}
          height={0.45 * r}
          segments={8}
          color="#e6a94f"
          finish="ceramic"
        />
        {fine
          ? SIDES.map((side) => (
              <Sphere
                key={side}
                position={[side * 0.3 * r, 0.15 * r, 0.42 * r]}
                radius={0.09 * r}
                segments={8}
                color="#1c1c22"
                finish="ceramic"
                castShadow={false}
              />
            ))
          : null}
      </group>
      <Box
        size={[0.85 * r, 0.12 * r, 0.9 * r]}
        position={[0, 1.15 * r, -1.4 * r]}
        rotation={[0.45, 0, 0]}
        color={shade(tone, -0.18)}
        finish="fabric"
      />
      {fine
        ? SIDES.map((side, index) => (
            <group key={side} ref={wings[index]!} position={[side * 0.72 * r, 1.15 * r, -0.15 * r]}>
              <Sphere
                position={[side * 0.35 * r, 0, 0]}
                radius={0.62 * r}
                scale={[0.32, 0.55, 1.05]}
                segments={10}
                color={shade(tone, -0.1)}
                finish="fabric"
              />
            </group>
          ))
        : null}
      {fine
        ? SIDES.map((side) => (
            <Box
              key={side}
              size={[0.12 * r, 0.06 * r, 0.3 * r]}
              position={[side * 0.3 * r, 0.03 * r, 0.1 * r]}
              color="#d97b5a"
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

type GroupRef = (node: THREE.Group | null) => void;

export function ClockTowerAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const hand = useRef<THREE.Group>(null);
  const feather = useRef<THREE.Group>(null);
  const lamps = useRef<Array<THREE.Group | null>>([]);
  const halo = useRef<Array<THREE.Group | null>>([]);
  const birds = useRef<Array<THREE.Group | null>>([]);
  const heads = useRef<Array<THREE.Group | null>>([]);
  const wings = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches the whole dial and flock.
  const refs = useMemo(
    () => ({
      lamps: CLASSES.map((_, index): GroupRef => (node) => {
        lamps.current[index] = node;
      }),
      halo: CLASSES.map((_, index): GroupRef => (node) => {
        halo.current[index] = node;
      }),
      birds: SLOT_X.map((_, id): GroupRef => (node) => {
        birds.current[id] = node;
      }),
      heads: SLOT_X.map((_, id): GroupRef => (node) => {
        heads.current[id] = node;
      }),
      wings: SLOT_X.map(
        (_, id) =>
          [0, 1].map((side): GroupRef => (node) => {
            wings.current[id * 2 + side] = node;
          }) as [GroupRef, GroupRef],
      ),
    }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const t = active ? clock.getElapsedTime() % PERIOD : IDLE_TIME;

    // The hand: one climb through the classes, then the rewind. The band it
    // is on lights; the halo arcs stay lit behind it, so the bezel reads how
    // far up the cost has climbed and goes dark again as the hand rewinds.
    const angle = track(HAND, t);
    if (hand.current) hand.current.rotation.z = -angle;
    const current = sectorOf(angle);
    CLASSES.forEach((_, index) => {
      const lamp = lamps.current[index]!;
      if (lamp) lamp.visible = index === current;
      const arc = halo.current[index]!;
      if (arc) arc.visible = angle >= BOUNDS[index]! + HALO_LEAD;
    });

    // The ledge: the row between two stages of its sort. The stray hops high
    // and forward — clear of the fattest head — and the neighbour it passes
    // shuffles the other way, low.
    rowAt(t, ROW);
    const { from, to, u, flight } = ROW;
    SLOT_X.forEach((_, id) => {
      const fromSlot = from.indexOf(id);
      const toSlot = to.indexOf(id);
      const moving = fromSlot !== toSlot;
      const stray = id === HOPPER;
      // On the long flight the row closes the gap ahead of the landing, or the
      // stray comes down on the fat one's back.
      const progress = flight && !stray ? smoothstep(u, 0, 0.8) : u;
      const arc = moving ? Math.sin(Math.PI * progress) : 0;
      const lift = stray ? (flight ? 0.1 : 0.09) : 0.012;
      const out = stray ? (flight ? 0.035 : 0.05) : 0;
      const bird = birds.current[id]!;
      if (bird) {
        bird.position.set(
          lerp(SLOT_X[fromSlot]!, SLOT_X[toSlot]!, progress),
          LEDGE_TOP + arc * lift,
          LEDGE_Z + arc * out,
        );
        bird.rotation.set(
          -arc * 0.25,
          (moving ? Math.sign(toSlot - fromSlot) * arc * 1.1 : 0) + PIGEON_TILT[id]!,
          0,
        );
      }
      const head = heads.current[id]!;
      if (head) head.rotation.x = beat(t, 1.9 + id * 0.23, id * 0.61) * 0.5 * (1 - arc);
      const flap = arc * (0.3 + Math.abs(Math.sin(t * 40)) * 0.9);
      SIDES.forEach((side, index) => {
        const wing = wings.current[id * 2 + index]!;
        if (wing) wing.rotation.z = -side * flap;
      });
    });

    // One feather off the stray's first flight, drifting past the face to the pavement.
    if (feather.current) {
      const fall = clamp((t - T_FEATHER) / FEATHER_FALL, 0, 1);
      // It lies on the pavement until the loop is about to wrap, then shrinks
      // away — a scale, not a fade, because `Surface` shares its material.
      const gone = smoothstep(t, PERIOD - 0.7, PERIOD - 0.1);
      feather.current.scale.setScalar(Math.max(0.02, 1 - gone));
      feather.current.visible = active && t >= T_FEATHER && gone < 0.98;
      feather.current.position.set(
        FEATHER_X + Math.sin(fall * 11) * 0.035,
        lerp(FEATHER_TOP, STAGE_TOP + 0.003, fall),
        0.34 + fall * 0.06,
      );
      feather.current.rotation.set(0, fall * 2.2, Math.cos(fall * 11) * 0.6 * (1 - fall));
    }
  });

  const doorZ = shaftHalf(BASE_TOP + 0.065) + 0.002;

  return (
    <CityStage color={color}>
      {/* Base, shaft, string courses, door. */}
      <SoftBox
        size={[0.52, 0.08, 0.52]}
        radius={0.01}
        position={[0, STAGE_TOP + 0.04, 0]}
        color={STONE}
        finish="stone"
      />
      {fine ? (
        <Box
          size={[0.58, 0.02, 0.58]}
          position={[0, STAGE_TOP + 0.01, 0]}
          color={shade(STONE, -0.1)}
          finish="stone"
        />
      ) : null}
      <Cylinder
        position={[0, (BASE_TOP + SHAFT_TOP) / 2, 0]}
        rotation={[0, Math.PI / 4, 0]}
        radiusTop={SHAFT_HALF_TOP * Math.SQRT2}
        radiusBottom={SHAFT_HALF_BOTTOM * Math.SQRT2}
        height={SHAFT_TOP - BASE_TOP}
        segments={4}
        color={BRICK}
        finish="stone"
      />
      {fine
        ? [0.32, 0.5, 0.68].map((y) => (
            <Box
              key={y}
              size={[shaftHalf(y) * 2 + 0.012, 0.014, shaftHalf(y) * 2 + 0.012]}
              position={[0, y, 0]}
              color={MORTAR}
              finish="stone"
              castShadow={false}
            />
          ))
        : null}
      <group position={[0, BASE_TOP + 0.065, doorZ]}>
        <Box size={[0.1, 0.13, 0.016]} color="#2c2a33" finish="paintedTrim" />
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0.065, 0]}
          radiusTop={0.05}
          height={0.016}
          segments={14}
          color="#2c2a33"
          finish="paintedTrim"
        />
        {fine ? (
          <Sphere
            position={[0.03, 0, 0.01]}
            radius={0.007}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>
      <TowerWindow y={0.44} side="south" fine={fine} />
      <TowerWindow y={0.64} side="south" fine={fine} />
      {fine ? (
        <>
          <TowerWindow y={0.54} side="east" fine={fine} />
          <TowerWindow y={0.54} side="west" fine={fine} />
        </>
      ) : null}

      {/* The ledge the head sits on, deeper to the south for the flock; corbels under the lip. */}
      <Box
        size={[0.46, LEDGE_TOP - SHAFT_TOP, 0.56]}
        position={[0, (LEDGE_TOP + SHAFT_TOP) / 2, 0.04]}
        color={STONE}
        finish="stone"
      />
      {fine
        ? SIDES.map((side) => (
            <Box
              key={side}
              size={[0.03, 0.05, 0.11]}
              position={[side * 0.18, SHAFT_TOP - 0.025, 0.225]}
              color={STONE}
              finish="stone"
            />
          ))
        : null}

      {/* Clock head, cornice, pyramid roof, finial. */}
      <SoftBox
        size={[HEAD_HALF * 2, HEAD_TOP - LEDGE_TOP, HEAD_HALF * 2]}
        radius={0.008}
        position={[0, (HEAD_TOP + LEDGE_TOP) / 2, 0]}
        color={BRICK}
        finish="stone"
      />
      <Box
        size={[0.44, CORNICE_TOP - HEAD_TOP, 0.44]}
        position={[0, (CORNICE_TOP + HEAD_TOP) / 2, 0]}
        color={STONE}
        finish="stone"
      />
      <Cone
        position={[0, CORNICE_TOP + ROOF_HEIGHT / 2, 0]}
        rotation={[0, Math.PI / 4, 0]}
        radius={0.22 * Math.SQRT2}
        height={ROOF_HEIGHT}
        segments={4}
        color={SLATE}
        finish="stone"
      />
      <Sphere
        position={[0, CORNICE_TOP + ROOF_HEIGHT + 0.008, 0]}
        radius={0.013}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {fine
        ? SIDES.flatMap((sx) =>
            SIDES.map((sz) => (
              <Cone
                key={`${sx}${sz}`}
                position={[sx * 0.19, CORNICE_TOP + 0.03, sz * 0.19]}
                radius={0.02}
                height={0.06}
                segments={6}
                color={STONE}
                finish="stone"
              />
            )),
          )
        : null}

      {/* The face: a pale dial, the O in seven bands over a dark lower half, the bezel and its halo. */}
      <group position={[0, FACE_Y, 0]}>
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0, DIAL_Z]}
          radiusTop={BEZEL_R}
          height={0.02}
          segments={36}
          color={DIAL}
          finish="ceramic"
        />
        <Arc
          from={Math.PI / 2}
          to={(3 * Math.PI) / 2}
          radius={BAND_R}
          tube={BAND_TUBE}
          flatten={0.36}
          z={BAND_Z}
          color="#4b3b35"
          finish="stone"
        />
        {CLASSES.map((cls, index) => (
          <Arc
            key={cls.name}
            from={BOUNDS[index]!}
            to={BOUNDS[index + 1]!}
            radius={BAND_R}
            tube={BAND_TUBE}
            flatten={0.36}
            z={BAND_Z}
            color={cls.color}
            emissive={cls.color}
            emissiveIntensity={0.1}
          />
        ))}
        {/* Wedge lamps: a brighter twin of each band, shown only under the hand. */}
        {CLASSES.map((cls, index) => (
          <group key={cls.name} ref={refs.lamps[index]!} visible={index === 2}>
            <Arc
              from={BOUNDS[index]!}
              to={BOUNDS[index + 1]!}
              radius={BAND_R}
              tube={BAND_TUBE + 0.002}
              flatten={0.4}
              z={BAND_Z + 0.003}
              color={cls.color}
              emissive={cls.color}
              emissiveIntensity={active ? 1.1 : 0.5}
            />
          </group>
        ))}
        <Ring
          position={[0, 0, BAND_Z]}
          radius={BEZEL_R}
          tube={0.011}
          color={PALETTE.brass}
          finish="brass"
        />
        {/* Halo: the tower's tone, filling green to red behind the hand. */}
        {CLASSES.map((cls, index) => (
          <group key={cls.name} ref={refs.halo[index]!} visible={index <= 2}>
            <Arc
              from={BOUNDS[index]!}
              to={BOUNDS[index + 1]!}
              radius={HALO_R}
              tube={0.009}
              z={FACE_Z + 0.012}
              color={cls.color}
              emissive={cls.color}
              emissiveIntensity={active ? 1.2 : 0.55}
            />
          </group>
        ))}
        {fine
          ? BOUNDS.map((edge) => (
              <Box
                key={edge}
                size={[0.005, 0.02, 0.006]}
                position={[Math.sin(edge) * 0.147, Math.cos(edge) * 0.147, BAND_Z + 0.01]}
                rotation={[0, 0, -edge]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ))
          : null}
        {/* The hand: the accent. Shaft, arrow tip into the band, a short counterweight, and the cap it turns on. */}
        <group ref={hand} position={[0, 0, HAND_Z]} rotation={[0, 0, -CENTRES[2]!]}>
          <Box
            size={[0.013, 0.12, 0.008]}
            position={[0, 0.06, 0]}
            color={color}
            finish="ceramic"
            {...glow(color, active, 1.2)}
          />
          <Cone
            position={[0, 0.135, 0]}
            radius={0.013}
            height={0.032}
            segments={8}
            color={color}
            finish="ceramic"
            {...glow(color, active, 1.2)}
          />
          <Box
            size={[0.022, 0.04, 0.008]}
            position={[0, -0.028, 0]}
            color={PALETTE.brassDark}
            finish="brass"
          />
        </group>
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0, HAND_Z + 0.004]}
          radiusTop={0.017}
          height={0.012}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
        />
      </group>

      {/* The flock, smallest to fattest, west to east. */}
      {SLOT_X.map((x, id) => (
        <group
          key={id}
          ref={refs.birds[id]!}
          position={[x, LEDGE_TOP, LEDGE_Z]}
          rotation={[0, PIGEON_TILT[id]!, 0]}
        >
          <Pigeon
            size={PIGEON_SIZE[id]!}
            tone={PIGEON_TONE[id]!}
            fine={fine}
            head={refs.heads[id]!}
            wings={refs.wings[id]!}
          />
        </group>
      ))}
      {fine ? (
        <group ref={feather} position={[FEATHER_X, FEATHER_TOP, 0.34]} visible={false}>
          <SoftBox
            size={[0.009, 0.002, 0.026]}
            radius={0.001}
            color="#e9e6df"
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </CityStage>
  );
}
