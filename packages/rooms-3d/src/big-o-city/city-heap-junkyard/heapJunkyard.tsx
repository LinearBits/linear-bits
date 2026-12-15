/**
 * The Heap — Hipster Pete and top-K.
 *
 * A mound of scrap on the west, a three-step podium on the east, and Pete
 * between them with his own blue gem held up as the yardstick. The podium IS
 * the min-heap: three pedestals climbing away from him, the smallest find on
 * the lowest step nearest his hand, and only that step has a hatch. Finds pop
 * out of the mound one at a time; he holds each against the front gem — which
 * rises off its step to meet the look, so the pair being compared is always the
 * newcomer and the smallest, never his own gem — and if it wins, the front gem
 * drops through the hatch, rattles out of the chute
 * onto the gravel and the newcomer takes the step — then climbs past anything
 * it is bigger than, so the smallest is back at the hatch. A find that does
 * not beat the front gem drops straight back. The first three finds fill the
 * steps (nothing is evicted until the podium holds K), and at the end of the
 * stream the three winners go over his shoulder into the backpack, front step
 * first — which is all `return heap` ever is.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../../shared/primitives';
import { unitIcosahedron } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { HipsterPete } from '../cast/citizens';
import { CAST_HEIGHT } from '../cast/types';
import { SKELETON, poseCharacter, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CHEST_FOLLOW,
  CityStage,
  GlowBox,
  Ring,
  SHOULDER_HALF,
  STAGE_TOP,
  glow,
  rotY,
  toFigureSpace,
} from '../shared';

/* ------------------------------------------------------------------ *
 * The stream
 * ------------------------------------------------------------------ */

const K = 3;
/** Finds in the order the mound gives them up: the first K fill the podium, the rest are candidates. */
const VALUES: readonly number[] = [5, 8, 3, 6, 2, 9, 4, 7];
const ITEMS: readonly number[] = VALUES.map((_, index) => index);
/** A find's size is its value, so the podium reads by eye. */
const RADIUS: readonly number[] = VALUES.map((value) => 0.023 + value * 0.0048);
/** Vertical stretch on the icosahedron; its top vertex sits at 0.851 of that, so a gem's half-height is ~1.1 r. */
const GEM_TALL = 1.3;
const GEM_HALF = 0.851 * GEM_TALL;

const GEM_TONES: readonly string[] = [
  '#f2c14e',
  '#7bd389',
  '#e86a6a',
  '#c78bff',
  '#5eead4',
  '#f6f1e6',
  '#ff9f6e',
  '#9ad0ff',
];
const GEM_TONE: readonly string[] = ITEMS.map((item) =>
  seededPick('heap-junkyard-gem', item, GEM_TONES),
);
const GEM_TILT: readonly Vec3[] = ITEMS.map((item) => [
  seededRange('heap-junkyard-tilt', item, -0.28, 0.28),
  seededRange('heap-junkyard-tilt', item + 20, 0, Math.PI),
  seededRange('heap-junkyard-tilt', item + 40, -0.28, 0.28),
]);

/* ------------------------------------------------------------------ *
 * The yard
 * ------------------------------------------------------------------ */

const PETE_AT: Vec3 = [0.02, STAGE_TOP, 0.08];
const PETE_SCALE = 1;
/** Body space (the rig's 0.95 m) → stage metres at Pete's canon height. */
const PETE_BODY = (CAST_HEIGHT['hipster-pete']! / 0.95) * PETE_SCALE;

const MOUND_AT: Vec3 = [-0.33, STAGE_TOP + 0.02, -0.02];
const MOUND_R = 0.25;
const SCRAP = shade(PALETTE.gravel, -0.22);
/** Inside the mound: where a find waits, and where a loser goes back to. */
const STOW: Vec3 = MOUND_AT;
/** Where a find hangs while Pete weighs it — over the mound's south slope, a hand's reach past his gem. */
const HOVER: Vec3 = [-0.4, 0.56, 0.16];
/** Into the backpack's mouth, behind his shoulders. */
const BAG: Vec3 = [PETE_AT[0]!, 0.47, PETE_AT[2]! - 0.15 * PETE_BODY];
/** Where the right hand goes as a winner passes over his shoulder. */
const OVER = new THREE.Vector3(0.22, 0.74, 0.1);

const PODIUM_Z = -0.02;
const STEP_X: readonly number[] = [0.23, 0.365, 0.5];
const STEP_H: readonly number[] = [0.1, 0.18, 0.26];
const STEP_W = 0.135;
const STEP_D = 0.18;
const HATCH_LIP = 0.024;
const HOLE = '#15171a';
/** Inside the front step under the hatch; then the chute mouth in its west face; then the gravel behind Pete's heels. */
const CHUTE_IN: Vec3 = [STEP_X[0]!, STAGE_TOP + 0.05, PODIUM_Z];
const MOUTH_Z = PODIUM_Z - 0.04;
const MOUTH_OUT: Vec3 = [STEP_X[0]! - STEP_W / 2 - 0.03, STAGE_TOP, MOUTH_Z];
const GRAVEL: Vec3 = [-0.08, STAGE_TOP, -0.1];

const CRATE_TILT: readonly Vec3[] = [0, 1].map((index) => [
  seededRange('heap-junkyard-crate', index, -0.3, 0.3),
  seededRange('heap-junkyard-crate', index + 10, 0, 1.2),
  seededRange('heap-junkyard-crate', index + 20, -0.3, 0.3),
]);

/** Gem centre resting on the ground at a floor-level point. */
function onGround(point: Vec3, item: number): Vec3 {
  return [point[0]!, point[1]! + GEM_HALF * RADIUS[item]!, point[2]!];
}

/** Gem centres resting on each step, by [slot][item]; and on the ground at the chute mouth and the gravel. */
const SLOT: readonly (readonly Vec3[])[] = STEP_X.map((x, slot) =>
  ITEMS.map((item): Vec3 => [x, STAGE_TOP + STEP_H[slot]! + GEM_HALF * RADIUS[item]!, PODIUM_Z]),
);
const MOUTH_AT: readonly Vec3[] = ITEMS.map((item) => onGround(MOUTH_OUT, item));
const GRAVEL_AT: readonly Vec3[] = ITEMS.map((item) => onGround(GRAVEL, item));

/* ------------------------------------------------------------------ *
 * The beats
 *
 * The heap is simulated once here, so every frame only has to look up which
 * find moves where. `before` is the podium as the beat opens (slot → item);
 * `hops` are the candidate's steps along the podium and `displaced[h]` is
 * the find that gives way on hop `h`.
 * ------------------------------------------------------------------ */

type Kind = 'fill' | 'accept' | 'reject' | 'clear';
type Hop = Readonly<{ item: number; from: number; to: number }>;
type Beat = Readonly<{
  kind: Kind;
  start: number;
  length: number;
  item: number;
  evicted: number;
  before: readonly number[];
  hops: readonly Hop[];
  displaced: readonly Hop[];
}>;

const LENGTH: Readonly<Record<Kind, number>> = { fill: 1.4, accept: 2.2, reject: 1.6, clear: 2.0 };

const BEATS: readonly Beat[] = (() => {
  const beats: Beat[] = [];
  const heap: number[] = [];
  let start = 0;
  const push = (beat: Omit<Beat, 'start' | 'length'>) => {
    const length = LENGTH[beat.kind]!;
    beats.push({ ...beat, start, length });
    start += length;
  };
  const swap = (a: number, b: number) => {
    const held = heap[a]!;
    heap[a] = heap[b]!;
    heap[b] = held;
  };
  for (const item of ITEMS) {
    const value = VALUES[item]!;
    const before = [...heap];
    const hops: Hop[] = [];
    const displaced: Hop[] = [];
    if (heap.length < K) {
      // Push: land on the last free step, then sift toward the hatch past anything bigger.
      let slot = heap.length;
      heap.push(item);
      while (slot > 0 && VALUES[heap[slot - 1]!]! > value) {
        hops.push({ item, from: slot, to: slot - 1 });
        displaced.push({ item: heap[slot - 1]!, from: slot - 1, to: slot });
        swap(slot - 1, slot);
        slot -= 1;
      }
      push({ kind: 'fill', item, evicted: -1, before, hops, displaced });
      continue;
    }
    if (value <= VALUES[heap[0]!]!) {
      push({ kind: 'reject', item, evicted: -1, before, hops, displaced });
      continue;
    }
    // Pop the min, push the find: it takes the hatch step and sifts up past anything smaller.
    const evicted = heap[0]!;
    heap[0] = item;
    let slot = 0;
    while (slot < K - 1 && VALUES[heap[slot + 1]!]! < value) {
      hops.push({ item, from: slot, to: slot + 1 });
      displaced.push({ item: heap[slot + 1]!, from: slot + 1, to: slot });
      swap(slot, slot + 1);
      slot += 1;
    }
    push({ kind: 'accept', item, evicted, before, hops, displaced });
  }
  push({ kind: 'clear', item: -1, evicted: -1, before: [...heap], hops: [], displaced: [] });
  return beats;
})();

const LAST = BEATS[BEATS.length - 1]!;
const CYCLE = LAST.start + LAST.length;

function beatAt(phase: number): Beat {
  let found = BEATS[0]!;
  for (const beat of BEATS) if (phase >= beat.start) found = beat;
  return found;
}

/** Idle freezes the first eviction as it opens: podium full, gem held up, the candidate half out of the mound. */
const IDLE_BEAT = BEATS.find((beat) => beat.kind === 'accept') ?? BEATS[0]!;
const IDLE_TIME = IDLE_BEAT.start + IDLE_BEAT.length * 0.048;

/* ------------------------------------------------------------------ *
 * Pete's hands
 *
 * Stage-space targets, all of them: the chest turns with his gaze, and an
 * arm target fixed in chest space swings behind his shoulder the moment he
 * looks at the mound — his gem has to stay against the find, not follow
 * the turn.
 * ------------------------------------------------------------------ */

/** His own gem, held up beside his head. */
const HOLD_UP: Vec3 = [-0.26, 0.7, 0.22];
/** Right hand at rest, in figure space. */
const RIGHT_REST: Vec3 = [0.25, 0.28, 0.1];
/** How far above a gem's centre the pointing hand hovers: the podium is within his reach, so a point at the gem is a touch. */
const POINT_ABOVE = 0.16;
/** How far the front gem rises off its step while Pete weighs a find against it. */
const WEIGH_LIFT = 0.03;

const scratch = {
  pos: ITEMS.map(() => new THREE.Vector3()),
  shown: ITEMS.map(() => false),
  focus: new THREE.Vector3(),
  look: new THREE.Vector3(),
  aim: new THREE.Vector3(),
  hold: new THREE.Vector3(),
  hover: new THREE.Vector3().fromArray(HOVER),
  dir: new THREE.Vector3(),
};

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Points a rigged arm at a figure-space target, like `reachFor`, but by the
 * minimal rotation from the hanging pose. `aimArm` parameterises the shoulder
 * as an XYZ Euler, and the twist that implies swings through a right angle as
 * the target crosses the shoulder plane — which a chest that follows the gaze
 * drives it across on every glance, dropping the held gem 7 cm mid-weigh.
 */
function aimStable(
  shoulder: RefObject<THREE.Group | null>,
  elbow: RefObject<THREE.Group | null>,
  side: 1 | -1,
  target: Vec3,
  bend: number,
): void {
  const dir = scratch.dir.set(
    target[0]! - side * SHOULDER_HALF,
    target[1]! - SKELETON.shoulder,
    target[2]!,
  );
  if (dir.lengthSq() < 1e-8) dir.copy(DOWN);
  dir.normalize();
  if (shoulder.current) shoulder.current.quaternion.setFromUnitVectors(DOWN, dir);
  if (elbow.current) elbow.current.rotation.set(bend, 0, 0);
}

/**
 * Eased travel from → to, lifted at mid-flight and bowed north by `back`;
 * `e` is already 0..1. Every flight between the mound and the podium crosses
 * Pete's shoulders, so it bows behind his head rather than through his hat.
 */
function arc(out: THREE.Vector3, from: Vec3, to: Vec3, e: number, lift: number, back = 0): void {
  const bulge = Math.sin(e * Math.PI);
  out.set(
    from[0]! + (to[0]! - from[0]!) * e,
    from[1]! + (to[1]! - from[1]!) * e + bulge * lift,
    from[2]! + (to[2]! - from[2]!) * e - bulge * back,
  );
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** Gravel apron, the mound itself, and the scrap that pokes out of it — tyre, crates, hubcap, mug. */
function Mound({ fine }: { fine: boolean }) {
  return (
    <group position={MOUND_AT}>
      <Cylinder
        position={[0, -0.013, 0]}
        radiusTop={MOUND_R + 0.01}
        radiusBottom={MOUND_R + 0.02}
        height={0.014}
        segments={24}
        color={PALETTE.gravel}
        finish="stone"
      />
      <Sphere
        position={[0, 0.02, 0]}
        radius={MOUND_R}
        scale={[1, 0.45, 0.88]}
        segments={18}
        color={SCRAP}
        finish="stone"
      />
      <Ring
        position={[-0.1, 0.06, 0.13]}
        rotation={[1.25, 0.5, 0.2]}
        radius={0.08}
        tube={0.028}
        color="#26282a"
        finish="fabric"
        segments={20}
      />
      <SoftBox
        size={[0.11, 0.09, 0.1]}
        radius={0.01}
        position={[0.1, 0.1, -0.13]}
        rotation={CRATE_TILT[0]!}
        color={PALETTE.oak}
        finish="timber"
      />
      {fine ? (
        <>
          <SoftBox
            size={[0.09, 0.07, 0.08]}
            radius={0.01}
            position={[-0.14, 0.08, -0.09]}
            rotation={CRATE_TILT[1]!}
            color="#b8453a"
            finish="paintedTrim"
          />
          <Cylinder
            position={[0.06, 0.11, 0.15]}
            rotation={[1.1, 0, -0.3]}
            radiusTop={0.055}
            height={0.008}
            segments={16}
            color={PALETTE.steel}
            finish="iron"
          />
          <Cylinder
            position={[0.19, 0.018, 0.17]}
            radiusTop={0.024}
            radiusBottom={0.02}
            height={0.048}
            segments={12}
            color="#e7dcc6"
            finish="ceramic"
          />
          <Ring
            position={[0.22, 0.018, 0.17]}
            radius={0.016}
            tube={0.005}
            color="#e7dcc6"
            finish="ceramic"
            segments={12}
          />
        </>
      ) : null}
    </group>
  );
}

type PodiumProps = {
  color: string;
  active: boolean;
  fine: boolean;
  flap: RefObject<THREE.Group | null>;
};

/**
 * Three steps climbing east. Only the front one is a hatch: a lip around a
 * dark well, a flap hinged on the east edge that swings down into it, and the
 * chute mouth in the west face the dropped find rattles out of.
 */
function Podium({ color, active, fine, flap }: PodiumProps) {
  const inner: Vec3 = [STEP_W - 0.03, 0.01, STEP_D - 0.03];
  return (
    <group>
      {STEP_X.map((x, slot) => {
        const height = slot === 0 ? STEP_H[0]! - HATCH_LIP : STEP_H[slot]!;
        return (
          <group key={slot}>
            <Box
              size={[STEP_W, height, STEP_D]}
              position={[x, STAGE_TOP + height / 2, PODIUM_Z]}
              color="#3f4c5a"
              finish="iron"
            />
            {slot === 0 ? null : (
              <Box
                size={[STEP_W + 0.012, 0.012, STEP_D + 0.012]}
                position={[x, STAGE_TOP + STEP_H[slot]! + 0.006, PODIUM_Z]}
                color={PALETTE.steel}
                finish="iron"
              />
            )}
          </group>
        );
      })}
      {/* The well under the hatch, and its lip. */}
      <Box
        size={[inner[0]!, 0.004, inner[2]!]}
        position={[STEP_X[0]!, STAGE_TOP + STEP_H[0]! - HATCH_LIP + 0.002, PODIUM_Z]}
        color={HOLE}
        finish="fabric"
        castShadow={false}
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={`ns${side}`}
          size={[STEP_W, HATCH_LIP, 0.015]}
          position={[
            STEP_X[0]!,
            STAGE_TOP + STEP_H[0]! - HATCH_LIP / 2,
            PODIUM_Z + side * (STEP_D / 2 - 0.0075),
          ]}
          color={PALETTE.steel}
          finish="iron"
        />
      ))}
      {([-1, 1] as const).map((side) => (
        <Box
          key={`ew${side}`}
          size={[0.015, HATCH_LIP, STEP_D - 0.03]}
          position={[
            STEP_X[0]! + side * (STEP_W / 2 - 0.0075),
            STAGE_TOP + STEP_H[0]! - HATCH_LIP / 2,
            PODIUM_Z,
          ]}
          color={PALETTE.steel}
          finish="iron"
        />
      ))}
      <group
        ref={flap}
        position={[STEP_X[0]! + STEP_W / 2 - 0.015, STAGE_TOP + STEP_H[0]! - 0.006, PODIUM_Z]}
      >
        <Box
          size={inner}
          position={[-inner[0]! / 2, 0, 0]}
          color={shade(PALETTE.steel, 0.08)}
          finish="iron"
        />
      </group>
      <Box
        size={[0.01, 0.05, 0.07]}
        position={[STEP_X[0]! - STEP_W / 2 + 0.004, STAGE_TOP + 0.04, MOUTH_Z]}
        color={HOLE}
        finish="fabric"
        castShadow={false}
      />
      {/* The root marker: the one step he ever has to watch. */}
      <GlowBox
        size={[0.1, 0.014, 0.006]}
        radius={0.003}
        position={[STEP_X[0]!, STAGE_TOP + 0.045, PODIUM_Z + STEP_D / 2 + 0.003]}
        color={color}
        active={active}
      />
      {fine ? (
        <Box
          size={[0.05, 0.008, 0.024]}
          position={[STEP_X[0]! - STEP_W / 2 - 0.02, STAGE_TOP + 0.012, MOUTH_Z]}
          rotation={[0, 0, 0.35]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

type FindSlots = {
  root: (node: THREE.Group | null) => void;
  plain: (node: THREE.Mesh | null) => void;
  lit: (node: THREE.Mesh | null) => void;
};

/**
 * One find: a stone the size of its value, and the same stone lit from inside
 * for while it is the one at the hatch. Two meshes rather than one whose
 * emissive is driven per frame: `Surface` hands out a material shared by every
 * prop with the same colour and finish, so dimming one gem would dim them all.
 */
function Find({
  item,
  color,
  active,
  refs,
}: {
  item: number;
  color: string;
  active: boolean;
  refs: FindSlots;
}) {
  const r = RADIUS[item]!;
  const [tx, , tz] = GEM_TILT[item]!;
  return (
    <group ref={refs.root} position={STOW}>
      <mesh
        ref={refs.plain}
        rotation={[tx, 0, tz]}
        scale={[r, r * GEM_TALL, r]}
        geometry={unitIcosahedron(0)}
        castShadow
        receiveShadow
      >
        <Surface color={GEM_TONE[item]!} finish="glass" />
      </mesh>
      <mesh
        ref={refs.lit}
        visible={false}
        rotation={[tx, 0, tz]}
        scale={[r, r * GEM_TALL, r]}
        geometry={unitIcosahedron(0)}
        castShadow
        receiveShadow
      >
        <Surface color={GEM_TONE[item]!} finish="glass" {...glow(color, active)} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

type FindRefs = { root: THREE.Group | null; plain: THREE.Mesh | null; lit: THREE.Mesh | null };

export function HeapJunkyardAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const flap = useRef<THREE.Group>(null);
  const finds = useRef<FindRefs[]>(ITEMS.map(() => ({ root: null, plain: null, lit: null })));
  // Stable callbacks, or every render detaches and re-attaches twenty-four nodes.
  const slots = useMemo<FindSlots[]>(
    () =>
      ITEMS.map((item) => ({
        root: (node: THREE.Group | null) => {
          finds.current[item]!.root = node;
        },
        plain: (node: THREE.Mesh | null) => {
          finds.current[item]!.plain = node;
        },
        lit: (node: THREE.Mesh | null) => {
          finds.current[item]!.lit = node;
        },
      })),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : IDLE_TIME;
    const S = THREE.MathUtils.smoothstep;
    const phase = time % CYCLE;
    const beat = beatAt(phase);
    const u = (phase - beat.start) / beat.length;
    const { pos, shown, focus, look, aim, hold, hover } = scratch;

    // The podium as the beat opens; everything else waits inside the mound.
    for (const item of ITEMS) {
      pos[item]!.fromArray(STOW);
      shown[item] = false;
    }
    beat.before.forEach((item, slot) => {
      pos[item]!.fromArray(SLOT[slot]![item]!);
      shown[item] = true;
    });
    let front = beat.before.length > 0 ? beat.before[0]! : -1;
    let lift = 0;
    let point = 0;
    let yes = 0;
    let shake = 0;
    let open = 0;
    const c = beat.item;
    aim.fromArray(SLOT[0]![front >= 0 ? front : 0]!).y += POINT_ABOVE;

    // A hop: the candidate takes the next step while the find there gives way under it.
    const hopAll = (at: number, gap: number, span: number) => {
      beat.hops.forEach((hop, h) => {
        const e = S(u, at + h * gap, at + h * gap + span);
        if (e <= 0) return;
        arc(pos[c]!, SLOT[hop.from]![c]!, SLOT[hop.to]![c]!, e, 0.09);
        const d = beat.displaced[h]!;
        arc(pos[d.item]!, SLOT[d.from]![d.item]!, SLOT[d.to]![d.item]!, e, 0.03);
        if (e >= 0.5) front = hop.to === 0 ? c : d.to === 0 ? d.item : front;
      });
    };

    if (beat.kind === 'fill') {
      const n = beat.before.length;
      const popped = S(u, 0, 0.24);
      const flown = S(u, 0.3, 0.52);
      shown[c] = true;
      if (flown <= 0) arc(pos[c]!, STOW, HOVER, popped, 0.05);
      else arc(pos[c]!, HOVER, SLOT[n]![c]!, flown, 0.5, 0.26);
      if (n === 0 && flown >= 0.5) front = c;
      hopAll(0.58, 0.18, 0.14);
      focus.copy(pos[c]!);
      aim.fromArray(SLOT[n]![c]!).y += POINT_ABOVE;
      point = S(u, 0.28, 0.4) - S(u, 0.82, 0.95);
      lift = S(u, 0.05, 0.18) - S(u, 0.32, 0.46);
    } else if (beat.kind === 'accept') {
      const e0 = beat.evicted;
      const popped = S(u, 0, 0.16);
      const flown = S(u, 0.5, 0.66);
      shown[c] = true;
      if (flown <= 0) arc(pos[c]!, STOW, HOVER, popped, 0.05);
      else arc(pos[c]!, HOVER, SLOT[0]![c]!, flown, 0.5, 0.26);
      // The loser: through the hatch, out of the chute, along the gravel, back under.
      const drop = S(u, 0.44, 0.52);
      const slide = S(u, 0.52, 0.6);
      const roll = S(u, 0.6, 0.78);
      const sink = S(u, 0.78, 0.9);
      if (sink >= 1) shown[e0] = false;
      else if (sink > 0) arc(pos[e0]!, GRAVEL_AT[e0]!, STOW, sink, 0);
      else if (roll > 0) arc(pos[e0]!, MOUTH_AT[e0]!, GRAVEL_AT[e0]!, roll, 0.015);
      else if (slide > 0) arc(pos[e0]!, CHUTE_IN, MOUTH_AT[e0]!, slide, 0);
      else if (drop > 0) arc(pos[e0]!, SLOT[0]![e0]!, CHUTE_IN, drop, 0);
      if (drop > 0) front = -1;
      if (flown >= 0.9) front = c;
      hopAll(0.7, 0.14, 0.12);
      open = S(u, 0.4, 0.47) - S(u, 0.56, 0.64);
      // Pete: eyes on the find, then on the front gem, a nod, and the hand pushes it through
      // — and is back out of the way before the winner lands where it was.
      const glance = S(u, 0.22, 0.32) - S(u, 0.48, 0.56);
      // The front gem rises to the look — the comparison is newcomer against
      // smallest — and is back on its step before the hatch opens under it.
      pos[e0]!.y += WEIGH_LIFT * (S(u, 0.22, 0.32) - S(u, 0.38, 0.44));
      look.fromArray(SLOT[0]![e0]!);
      focus.copy(pos[c]!).lerp(look, glance);
      yes = S(u, 0.34, 0.4) - S(u, 0.4, 0.48);
      point = S(u, 0.24, 0.34) - S(u, 0.52, 0.62);
      aim.fromArray(SLOT[0]![e0]!).y += POINT_ABOVE - S(u, 0.4, 0.47) * 0.14;
      lift = S(u, 0.12, 0.22) - S(u, 0.55, 0.7);
    } else if (beat.kind === 'reject') {
      const popped = S(u, 0, 0.2);
      const dropped = S(u, 0.62, 0.76);
      shown[c] = dropped < 1;
      if (dropped > 0) arc(pos[c]!, HOVER, STOW, dropped, 0);
      else arc(pos[c]!, STOW, HOVER, popped, 0.05);
      const glance = S(u, 0.26, 0.36) - S(u, 0.48, 0.58);
      pos[beat.before[0]!]!.y += WEIGH_LIFT * glance;
      look.fromArray(SLOT[0]![beat.before[0]!]!);
      focus.copy(pos[c]!).lerp(look, glance);
      point = S(u, 0.28, 0.38) - S(u, 0.6, 0.72);
      shake = S(u, 0.5, 0.56) - S(u, 0.66, 0.74);
      lift = S(u, 0.14, 0.26) - S(u, 0.62, 0.78);
    } else {
      // Clear: the winners leave front step first, over his shoulder into the pack.
      // The hand waits up by the shoulder rather than pointing at each one: a
      // point at the front step is a touch, and the first winner lifts through it.
      focus.fromArray(SLOT[0]![beat.before[0]!]!);
      beat.before.forEach((item, slot) => {
        const e = S(u, 0.1 + slot * 0.26, 0.36 + slot * 0.26);
        if (e <= 0) return;
        if (slot === 0 && e > 0.2) front = -1;
        if (e >= 1) {
          shown[item] = false;
          return;
        }
        arc(pos[item]!, SLOT[slot]![item]!, BAG, e, 0.3, 0.12);
        focus.copy(pos[item]!);
      });
      aim.copy(OVER);
      point = S(u, 0.04, 0.12) - S(u, 0.9, 0.98);
    }

    ITEMS.forEach((item) => {
      const refs = finds.current[item]!;
      if (!refs.root) return;
      refs.root.position.copy(pos[item]!);
      refs.root.visible = shown[item]!;
      refs.root.rotation.y = GEM_TILT[item]![1]! + time * 0.7;
      const lit = item === front;
      if (refs.plain) refs.plain.visible = !lit;
      if (refs.lit) refs.lit.visible = lit;
    });
    if (flap.current) flap.current.rotation.z = open * 1.35;

    // Pete looks at the thing that matters this instant; the head does most of the turn, the chest a third.
    const f = toFigureSpace([focus.x, focus.y, focus.z], PETE_AT, 0, PETE_BODY);
    const want = THREE.MathUtils.clamp(Math.atan2(f[0]!, f[2]!), -1.35, 1.35);
    const turn = want / (1 + CHEST_FOLLOW) + shake * Math.sin(time * 18) * 0.14;
    const nod =
      THREE.MathUtils.clamp(
        Math.atan2(SKELETON.head - f[1]!, Math.hypot(f[0]!, f[2]!)),
        -0.35,
        0.5,
      ) +
      yes * 0.28;
    poseCharacter(rig, { time, stride: 0, turn, nod, blink: active });
    const chestYaw = turn * CHEST_FOLLOW;

    const inChest = (target: THREE.Vector3): Vec3 =>
      rotY(toFigureSpace([target.x, target.y, target.z], PETE_AT, 0, PETE_BODY), -chestYaw);
    hold.fromArray(HOLD_UP).lerp(hover, lift);
    aimStable(rig.leftArm, rig.leftForearm, -1, inChest(hold), -0.2);
    const reach = inChest(aim);
    for (let axis = 0; axis < 3; axis += 1)
      reach[axis] = RIGHT_REST[axis]! + (reach[axis]! - RIGHT_REST[axis]!) * point;
    aimStable(rig.rightArm, rig.rightForearm, 1, reach, -0.25 * (1 - point));
  });

  return (
    <CityStage color={color}>
      <Mound fine={fine} />
      <Podium color={color} active={active} fine={fine} flap={flap} />
      {ITEMS.map((item) => (
        <Find key={item} item={item} color={color} active={active} refs={slots[item]!} />
      ))}
      <group position={PETE_AT}>
        <HipsterPete detail={detail} color={color} active={active} rig={rig} scale={PETE_SCALE} />
      </group>
    </CityStage>
  );
}
