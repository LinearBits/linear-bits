/**
 * Link's Coupling Depot — Link Lincoln, reverse a linked list.
 *
 * Five monorail cars stand on a short beam up on jacks. Each carries a roof
 * arrow — its NEXT coupling — pointing east at the car ahead; a head lamp sits
 * on the outer nose of the first car, and a striped buffer stops each end of
 * the beam: the null the tail points at, and the null prev starts as. Three
 * pucks on the depot floor are the three variables. Link works along the
 * train from behind it with a chain in each fist — the left on the car he is
 * turning (cur), the right on the car ahead (nxt) — and every car is one pass
 * of the loop body, in order: reach ahead and hook the next car, haul this
 * car's arrow round to face the car behind, edge one car east with the pucks.
 * When the last arrow is round the lamp hops to the far end of the train:
 * return prev, never head. Then the whole yard slides back to the start.
 *
 * At rest the first arrow is most of the way round in his left fist and the
 * second car is in his right — the frame the locus copy describes.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Link } from '../cast/citizens';
import { CAST_HEIGHT } from '../cast/types';
import {
  poseCharacter,
  SKELETON,
  useCharacterRig,
  type CharacterRig,
} from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CityStage,
  Cone,
  HAND_DROP,
  Ring,
  SHOULDER_HALF,
  STAGE_TOP,
  Strut,
  crouch,
  glow,
  reachFor,
} from '../shared';

/* ------------------------------------------------------------------ *
 * Layout — stage space, feet and floor at STAGE_TOP.
 * ------------------------------------------------------------------ */

const LIVERY = '#d9a94a';
const LIVERY_DARK = '#8a6320';
const JACK = '#b3352b';
const BUFFER = '#2e3336';
const STRIPE = '#f2c94c';
const CHAIN = '#8c8f93';
const CHAIN_LIGHT = '#b4b7bb';
const PUCK_PREV = '#8b9196';
const PUCK_NEXT = '#3f9b4f';
const SIGN = '#efe6d4';

const PITCH = 0.165;
const CAR_X: readonly number[] = [-2, -1, 0, 1, 2].map((index) => index * PITCH);
const NULL_X = 0.5;
/** Puck slots: -1 is the west buffer, 0–4 the cars, 5 the east buffer. */
const SLOT_X: readonly number[] = [-NULL_X, ...CAR_X, NULL_X];

const BEAM_H = 0.03;
const BEAM_TOP = STAGE_TOP + 0.2;
const JACK_H = BEAM_TOP - BEAM_H - STAGE_TOP;
const CAR_LEN = 0.12;
const CAR_W = 0.085;
const CAR_H = 0.06;
const CAR_MID = BEAM_TOP + CAR_H / 2;
const ROOF_Y = BEAM_TOP + CAR_H + 0.02;
const MAST_H = 0.035;
const ARROW_Y = ROOF_Y + MAST_H;
const ARROW_LEN = 0.072;
const TIP_H = 0.03;
/** On the head car's outer nose, lens out toward the buffer; the hop lands it on the far nose of the tail, turned about. */
const LAMP_X0 = CAR_X[0]! - CAR_LEN / 2 - 0.014;

/** Three painted lanes in front of the beam, one per pointer, so the pucks never stack. */
const LANE_PREV = 0.1;
const LANE_CUR = 0.17;
const LANE_NEXT = 0.24;

/**
 * Far enough behind the beam that an arrow swept round through his side of
 * the train sits at about arm's length: a nearer stance folds the elbow of a
 * raised arm back over the shoulder and runs the chain through his head.
 */
const LINK_Z = -0.27;
const LINK_SCALE = 1;
const RIG_SCALE = (CAST_HEIGHT['link-lincoln']! / 0.95) * LINK_SCALE;
const FOREARM = SKELETON.elbow - SKELETON.wrist;
/** The shackle in a fist, forearm-local: the hand hangs `HAND_DROP` below the wrist and the shackle 0.03 below that. */
const SHACKLE_DROP = HAND_DROP + 0.03;
const SHACKLE: Vec3 = [0, -(FOREARM + SHACKLE_DROP), 0.02];
/** A straight arm's reach in body space, shoulder to shackle. */
const ARM_REACH = SKELETON.shoulder - SKELETON.wrist + SHACKLE_DROP;

/* ------------------------------------------------------------------ *
 * Timing — one pass of the loop body per car: save next, flip, step.
 * ------------------------------------------------------------------ */

const T_SAVE = 0.5;
const T_FLIP = 0.6;
const T_STEP = 0.5;
const T_ITER = T_SAVE + T_FLIP + T_STEP;
const LOOP_END = 5 * T_ITER;
const RESET_START = LOOP_END + 1.5;
const PERIOD = RESET_START + 1.1;
/** The resting frame: car 0's arrow most of the way round, in his fist. */
const IDLE_P = T_SAVE + 0.72 * T_FLIP;

const step = (p: number, a: number, b: number): number => THREE.MathUtils.smoothstep(p, a, b);
const clamp01 = (value: number): number => THREE.MathUtils.clamp(value, 0, 1);
const lerp = THREE.MathUtils.lerp;

function slotX(slot: number): number {
  const s = THREE.MathUtils.clamp(slot, -1, 5) + 1;
  const index = Math.min(Math.floor(s), SLOT_X.length - 2);
  return lerp(SLOT_X[index]!, SLOT_X[index + 1]!, s - index);
}

/**
 * `a` → `mid` over the first half of `s`, `mid` → `b` over the second; a null
 * end is the middle itself. The hand carrying a loose chain from one hook to
 * the next passes through its carry point, so the chain is seen to come off.
 */
function blend3(
  out: THREE.Vector3,
  a: THREE.Vector3 | null,
  mid: THREE.Vector3,
  b: THREE.Vector3 | null,
  s: number,
): THREE.Vector3 {
  if (s < 0.5) return out.copy(a ?? mid).lerp(mid, step(s, 0, 0.5));
  return out.copy(mid).lerp(b ?? mid, step(s, 0.5, 1));
}

const UP = new THREE.Vector3(0, 1, 0);
const DIR = new THREE.Vector3();
const TIP_K = new THREE.Vector3();
const TIP_N = new THREE.Vector3();
const TIP_0 = new THREE.Vector3();
const HOLD_K = new THREE.Vector3();
const HOLD_N = new THREE.Vector3();
const HOLD_0 = new THREE.Vector3();
const CARRY_L = new THREE.Vector3();
const CARRY_R = new THREE.Vector3();
const PRESENT = new THREE.Vector3();
const FIST_L = new THREE.Vector3();
const FIST_R = new THREE.Vector3();
const HAND_L = new THREE.Vector3();
const HAND_R = new THREE.Vector3();
const DANGLE_L = new THREE.Vector3();
const DANGLE_R = new THREE.Vector3();
const CHAIN_L = new THREE.Vector3();
const CHAIN_R = new THREE.Vector3();
const GAZE = new THREE.Vector3();
const LOCAL: Vec3 = [0, 0, 0];
const ANGLES = [0, 0, 0, 0, 0];

/** Where car `j`'s arrow tip is at `angle` — 0 points east, π west, and the sweep between passes north, through Link's side. */
function tipAt(out: THREE.Vector3, car: number, angle: number): THREE.Vector3 {
  return out.set(CAR_X[car]! + ARROW_LEN * Math.cos(angle), ARROW_Y, -ARROW_LEN * Math.sin(angle));
}

/** Where a fist sits to hold that tip by a short chain: just above and behind it, drifting west as the sweep comes round. */
function holdAt(out: THREE.Vector3, tip: THREE.Vector3, angle: number): THREE.Vector3 {
  return out.set(tip.x - 0.02 * Math.sin(angle), tip.y + 0.03, tip.z - 0.04);
}

/** Points one of Link's arms at a stage-space target; a near target folds the elbow so the fist pulls the chain in, not through it. */
function aimAt(rig: CharacterRig, side: 1 | -1, linkX: number, target: THREE.Vector3): void {
  LOCAL[0] = (target.x - linkX) / RIG_SCALE;
  LOCAL[1] = (target.y - STAGE_TOP) / RIG_SCALE;
  LOCAL[2] = (target.z - LINK_Z) / RIG_SCALE;
  const reach = Math.hypot(
    LOCAL[0]! - side * SHOULDER_HALF,
    LOCAL[1]! - SKELETON.shoulder,
    LOCAL[2]!,
  );
  const bend = -0.2 - 1.8 * clamp01((ARM_REACH - reach) / 0.16);
  if (side === -1) reachFor(rig.leftArm, rig.leftForearm, side, LOCAL, bend);
  else reachFor(rig.rightArm, rig.rightForearm, side, LOCAL, bend);
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

type CouplingHandles = {
  pivot: RefObject<THREE.Group | null>;
  plain: RefObject<THREE.Group | null>;
  lit: RefObject<THREE.Group | null>;
};

function useCoupling(): CouplingHandles {
  return {
    pivot: useRef<THREE.Group>(null),
    plain: useRef<THREE.Group>(null),
    lit: useRef<THREE.Group>(null),
  };
}

/** A car's NEXT pointer: a mast on the roof and an arrow that pivots about it — a cone on a strut, with a lit twin for the car being worked. */
function Coupling({
  handles,
  x,
  color,
  active,
}: {
  handles: CouplingHandles;
  x: number;
  color: string;
  active: boolean;
}) {
  return (
    <group position={[x, ROOF_Y, 0]}>
      <Cylinder
        position={[0, MAST_H / 2, 0]}
        radiusTop={0.007}
        radiusBottom={0.009}
        height={MAST_H}
        segments={8}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <group ref={handles.pivot} position={[0, MAST_H, 0]}>
        <Box
          size={[ARROW_LEN, 0.012, 0.012]}
          position={[ARROW_LEN / 2, 0, 0]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
        <group ref={handles.plain}>
          <Cone
            position={[ARROW_LEN + TIP_H / 2, 0, 0]}
            rotation={[0, 0, -Math.PI / 2]}
            radius={0.016}
            height={TIP_H}
            color={PALETTE.brass}
            finish="brass"
            segments={12}
          />
        </group>
        <group ref={handles.lit} visible={false}>
          <Cone
            position={[ARROW_LEN + TIP_H / 2, 0, 0]}
            rotation={[0, 0, -Math.PI / 2]}
            radius={0.019}
            height={TIP_H + 0.004}
            color={color}
            finish="ceramic"
            segments={12}
            {...glow(color, active)}
          />
        </group>
      </group>
    </group>
  );
}

/** A monorail car sitting on the beam: body, cabin, a window band, and a door on the street side. */
function Car({ x, fine }: { x: number; fine: boolean }) {
  return (
    <group position={[x, BEAM_TOP, 0]}>
      <SoftBox
        size={[CAR_LEN, CAR_H, CAR_W]}
        radius={0.018}
        position={[0, CAR_H / 2, 0]}
        color={LIVERY}
        finish="ceramic"
      />
      <SoftBox
        size={[CAR_LEN - 0.02, 0.02, CAR_W - 0.015]}
        radius={0.008}
        position={[0, CAR_H + 0.01, 0]}
        color={LIVERY_DARK}
        finish="ceramic"
      />
      <Box
        size={[CAR_LEN - 0.024, 0.02, CAR_W + 0.002]}
        position={[0, CAR_H * 0.62, 0]}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.6}
        castShadow={false}
      />
      {fine ? (
        <Box
          size={[0.026, 0.034, 0.004]}
          position={[0.03, CAR_H * 0.38, CAR_W / 2]}
          color={LIVERY_DARK}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      {fine ? (
        <Box
          size={[CAR_LEN - 0.03, 0.008, 0.01]}
          position={[0, 0.006, CAR_W / 2]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** The beam the cars ride, up on a hydraulic jack under every car. */
function Beam({ fine }: { fine: boolean }) {
  return (
    <group>
      <Box
        size={[1.06, BEAM_H, 0.05]}
        position={[0, BEAM_TOP - BEAM_H / 2, 0]}
        color={PALETTE.iron}
        finish="iron"
      />
      {fine ? (
        <Box
          size={[1.06, 0.006, 0.03]}
          position={[0, BEAM_TOP + 0.003, 0]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {CAR_X.map((x) => (
        <group key={x} position={[x, STAGE_TOP, 0]}>
          <Cylinder
            position={[0, JACK_H / 2, 0]}
            radiusTop={0.011}
            radiusBottom={0.015}
            height={JACK_H}
            segments={8}
            color={JACK}
            finish="ceramic"
          />
          {fine ? (
            <Box
              size={[0.05, 0.01, 0.05]}
              position={[0, 0.005, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

/** A striped stop block at a beam end — null, with a pad facing the cars. */
function Buffer({ x, fine }: { x: number; fine: boolean }) {
  const inward = x > 0 ? -1 : 1;
  return (
    <group position={[x, BEAM_TOP, 0]}>
      <Box size={[0.05, 0.075, 0.075]} position={[0, 0.0375, 0]} color={BUFFER} finish="iron" />
      {fine
        ? [0.02, 0.05].map((y) => (
            <Box
              key={y}
              size={[0.053, 0.011, 0.078]}
              position={[0, y, 0]}
              color={STRIPE}
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
      <Box
        size={[0.014, 0.024, 0.05]}
        position={[inward * 0.032, 0.035, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
    </group>
  );
}

/** A floor puck: a pointer variable, parked under the car it names. */
function Puck({
  handle,
  lane,
  color,
  emission,
  fine,
}: {
  handle: RefObject<THREE.Group | null>;
  lane: number;
  color: string;
  emission?: { emissive: string; emissiveIntensity: number };
  fine: boolean;
}) {
  return (
    <group ref={handle} position={[0, STAGE_TOP, lane]}>
      <Cylinder
        position={[0, 0.007, 0]}
        radiusTop={0.03}
        height={0.014}
        segments={16}
        color={color}
        finish="ceramic"
        castShadow={false}
        {...emission}
      />
      {fine ? (
        <Ring
          position={[0, 0.014, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={0.026}
          tube={0.0035}
          color={shade(color, -0.35)}
          finish="ceramic"
          segments={20}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** The HEAD lamp: a housing on the train's outer nose, lens out — whichever end it is on is the front. */
function HeadLamp({
  handle,
  color,
  active,
  fine,
}: {
  handle: RefObject<THREE.Group | null>;
  color: string;
  active: boolean;
  fine: boolean;
}) {
  return (
    <group ref={handle} position={[LAMP_X0, CAR_MID, 0]}>
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.017}
        height={0.026}
        segments={12}
        color={PALETTE.iron}
        finish="iron"
      />
      <Sphere
        position={[-0.014, 0, 0]}
        radius={0.015}
        scale={[0.5, 1, 1]}
        segments={10}
        color={color}
        finish="ceramic"
        castShadow={false}
        {...glow(color, active, 1.2)}
      />
      {fine ? (
        <Box
          size={[0.012, 0.032, 0.012]}
          position={[0.012, 0, 0]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

type ChainHandles = {
  aim: RefObject<THREE.Group | null>;
  rod: RefObject<THREE.Group | null>;
  links: RefObject<Array<THREE.Group | null>>;
  linkRefs: Array<(node: THREE.Group | null) => void>;
};

function useChain(): ChainHandles {
  const links = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches the links.
  const linkRefs = useMemo(
    () =>
      [0, 1, 2].map((index) => (node: THREE.Group | null) => {
        links.current[index] = node;
      }),
    [],
  );
  return { aim: useRef<THREE.Group>(null), rod: useRef<THREE.Group>(null), links, linkRefs };
}

/** A chain from a fist to wherever it is hooked: a rod that stretches, with links ridden along it. */
function Chain({ handles, fine }: { handles: ChainHandles; fine: boolean }) {
  return (
    <group ref={handles.aim}>
      <group ref={handles.rod} scale={[1, 0.1, 1]}>
        <Cylinder
          position={[0, 0.5, 0]}
          radiusTop={0.006}
          height={1}
          segments={6}
          color={CHAIN}
          finish="iron"
          castShadow={false}
        />
      </group>
      {fine
        ? handles.linkRefs.map((attach, index) => (
            <group key={index} ref={attach}>
              <Ring
                rotation={index % 2 ? [0, Math.PI / 2, 0] : [0, 0, 0]}
                radius={0.013}
                tube={0.0045}
                color={CHAIN_LIGHT}
                finish="iron"
                segments={10}
                castShadow={false}
              />
            </group>
          ))
        : null}
    </group>
  );
}

function aimChain(handles: ChainHandles, from: THREE.Vector3, to: THREE.Vector3): void {
  const aim = handles.aim.current;
  if (!aim) return;
  aim.position.copy(from);
  DIR.subVectors(to, from);
  const length = DIR.length();
  if (length < 1e-3) return;
  aim.quaternion.setFromUnitVectors(UP, DIR.divideScalar(length));
  if (handles.rod.current) handles.rod.current.scale.y = length;
  handles.links.current.forEach((link, index) => {
    if (link) link.position.y = (length * (index + 1)) / 4;
  });
}

/** The shackle in a fist. Hung off the wrist so it travels with the arm. */
function Shackle() {
  return (
    <Ring
      position={[0, -0.03, 0.02]}
      rotation={[0, Math.PI / 2, 0]}
      radius={0.019}
      tube={0.006}
      color={CHAIN_LIGHT}
      finish="iron"
      segments={12}
      castShadow={false}
    />
  );
}

/**
 * World position of a shackle, read off the posed rig rather than re-deriving
 * the arm: the chain starts wherever the fist actually went.
 */
function shacklePoint(forearm: RefObject<THREE.Group | null>, out: THREE.Vector3): boolean {
  const joint = forearm.current;
  if (!joint) return false;
  joint.updateWorldMatrix(true, false);
  out.fromArray(SHACKLE);
  joint.localToWorld(out);
  return true;
}

/** The depot gantry behind the beam: two posts, a lintel, the yard sign and two spare chains. */
function Gantry() {
  return (
    <group position={[0, STAGE_TOP, -0.4]}>
      {([-1, 1] as const).map((side) => (
        <Cylinder
          key={side}
          position={[side * 0.4, 0.27, 0]}
          radiusTop={0.013}
          radiusBottom={0.016}
          height={0.54}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
        />
      ))}
      <Box size={[0.84, 0.03, 0.04]} position={[0, 0.555, 0]} color={PALETTE.iron} finish="iron" />
      <Box size={[0.3, 0.07, 0.012]} position={[0, 0.49, 0]} color={SIGN} finish="paintedTrim" />
      <Box
        size={[0.26, 0.014, 0.014]}
        position={[0, 0.49, 0.001]}
        color={LIVERY_DARK}
        finish="paintedTrim"
        castShadow={false}
      />
      {[-0.3, 0.3].map((x) => (
        <Strut key={x} from={[x, 0.54, 0.01]} to={[x, 0.37, 0.01]} radius={0.005} color={CHAIN} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function LinkDepotAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const root = useRef<THREE.Group>(null);
  const linkGroup = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.Group>(null);
  const puckPrev = useRef<THREE.Group>(null);
  const puckCur = useRef<THREE.Group>(null);
  const puckNext = useRef<THREE.Group>(null);
  const couplings = [useCoupling(), useCoupling(), useCoupling(), useCoupling(), useCoupling()];
  const chainL = useChain();
  const chainR = useChain();

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : 0;
    const p = active ? time % PERIOD : IDLE_P;
    const inLoop = p < LOOP_END;
    const k = inLoop ? Math.min(4, Math.floor(p / T_ITER)) : 4;
    const local = inLoop ? p - k * T_ITER : T_ITER;
    // The three verbs of the loop body, each a linear 0 → 1 across its beat.
    const saveRaw = clamp01((local - 0.05) / (T_SAVE - 0.1));
    const flipRaw = clamp01((local - T_SAVE - 0.05) / (T_FLIP - 0.1));
    const stepRaw = clamp01((local - T_SAVE - T_FLIP - 0.03) / (T_STEP - 0.06));
    const save = step(saveRaw, 0, 1);
    const flip = step(flipRaw, 0, 1);
    const stride = step(stepRaw, 0, 1);
    const haul = Math.sin(Math.PI * flipRaw);
    const hasNext = k < 4;
    // After the loop: return prev (the lamp hops), a hold, then everything slides back.
    const resetRaw = clamp01((p - RESET_START) / (PERIOD - 0.1 - RESET_START));
    const reset = step(resetRaw, 0, 1);
    const hop = inLoop
      ? 0
      : p < RESET_START
        ? step(p, LOOP_END + 0.15, LOOP_END + 0.85)
        : 1 - step(p, RESET_START + 0.25, RESET_START + 0.85);
    const present = inLoop
      ? 0
      : step(p, LOOP_END + 0.05, LOOP_END + 0.5) * (1 - step(p, RESET_START, RESET_START + 0.4));
    const rehook = inLoop ? 0 : step(p, RESET_START + 0.6, PERIOD - 0.08);

    /* Couplings: everything behind him points back, the one in his fist is turning, the rest still point on. */
    couplings.forEach((coupling, j) => {
      const angle = inLoop
        ? j < k
          ? Math.PI
          : j === k
            ? Math.PI * flip
            : 0
        : Math.PI * (1 - step(p, RESET_START + j * 0.07, RESET_START + 0.5 + j * 0.07));
      ANGLES[j] = angle;
      if (coupling.pivot.current) coupling.pivot.current.rotation.y = angle;
      const lit = inLoop && j === k;
      if (coupling.lit.current) coupling.lit.current.visible = lit;
      if (coupling.plain.current) coupling.plain.current.visible = !lit;
    });

    /* Pucks: nxt runs ahead first, then prev and cur follow together. */
    const nextSlot = inLoop ? k + save : lerp(5, 0, reset);
    const curSlot = inLoop ? k + stride : lerp(5, 0, reset);
    const prevSlot = inLoop ? k - 1 + stride : lerp(4, -1, reset);
    if (puckNext.current) puckNext.current.position.x = slotX(nextSlot);
    if (puckCur.current) puckCur.current.position.x = slotX(curSlot);
    if (puckPrev.current) puckPrev.current.position.x = slotX(prevSlot);

    /* The head lamp: on the first car until the last coupling is round, then over to the former tail, lens turned about. */
    if (lamp.current) {
      lamp.current.position.set(
        lerp(LAMP_X0, -LAMP_X0, hop),
        CAR_MID + Math.sin(Math.PI * hop) * 0.16,
        0,
      );
      lamp.current.rotation.y = Math.PI * hop;
    }

    /* Link: cur is wherever he stands; he only edges east once the car is turned. */
    const linkX = inLoop ? slotX(k + (hasNext ? stride : 0)) : lerp(CAR_X[4]!, CAR_X[0]!, reset);
    if (linkGroup.current) linkGroup.current.position.x = linkX;

    tipAt(TIP_K, k, ANGLES[k]!);
    holdAt(HOLD_K, TIP_K, ANGLES[k]!);
    if (hasNext) {
      tipAt(TIP_N, k + 1, ANGLES[k + 1]!);
      holdAt(HOLD_N, TIP_N, ANGLES[k + 1]!);
    }
    tipAt(TIP_0, 0, ANGLES[0]!);
    holdAt(HOLD_0, TIP_0, ANGLES[0]!);
    CARRY_L.set(linkX - 0.15, STAGE_TOP + 0.36, LINK_Z + 0.15);
    CARRY_R.set(linkX + 0.15, STAGE_TOP + 0.36, LINK_Z + 0.15);
    PRESENT.set(linkX - 0.08, STAGE_TOP + 0.5, LINK_Z + 0.2);

    if (inLoop) {
      // Left fist: holds cur through save and flip, then carries the chain over to the next car.
      blend3(FIST_L, HOLD_K, CARRY_L, hasNext ? HOLD_N : null, stepRaw);
      // Right fist: lets go of this car and hooks the one ahead — nxt = cur.next — before anything is turned.
      blend3(FIST_R, HOLD_K, CARRY_R, hasNext ? HOLD_N : null, saveRaw);
    } else {
      FIST_L.copy(CARRY_L).lerp(PRESENT, present).lerp(HOLD_0, rehook);
      FIST_R.copy(CARRY_R).lerp(HOLD_0, rehook);
    }

    /* Where he looks: at the hand doing the work, then at the lamp as it crosses. */
    if (!inLoop && lamp.current) GAZE.copy(lamp.current.position);
    else if (local < T_SAVE) GAZE.copy(FIST_R);
    else if (local < T_SAVE + T_FLIP) GAZE.copy(TIP_K);
    else GAZE.copy(FIST_L);
    const turn = THREE.MathUtils.clamp(Math.atan2(GAZE.x - linkX, GAZE.z - LINK_Z), -0.85, 0.85);
    poseCharacter(rig, { time, stride: 0, turn, nod: 0.28 });
    crouch(rig, 0.1 + 0.12 * haul);

    // The step is a sidestep along the train: lead foot out, body across, trailing foot closes.
    const shuffle = inLoop ? (hasNext ? stepRaw : 0) : resetRaw;
    const lead = inLoop ? 1 : -1;
    const kick = Math.sin(Math.PI * clamp01(shuffle * 1.7));
    const close = Math.sin(Math.PI * clamp01((shuffle - 0.4) * 1.7));
    const leadLeg = lead === 1 ? rig.rightLeg : rig.leftLeg;
    const trailLeg = lead === 1 ? rig.leftLeg : rig.rightLeg;
    if (leadLeg.current) leadLeg.current.rotation.z += lead * 0.42 * kick;
    if (trailLeg.current) trailLeg.current.rotation.z += lead * 0.3 * close;
    if (rig.root.current) rig.root.current.position.y += 0.006 * (kick + close);
    // Leaning over the beam to reach, and back on his heels while he hauls the coupling round.
    // From the chest, not the root: tipping the root drives the toes through the stage.
    if (rig.chest.current) rig.chest.current.rotation.x = 0.1 - 0.22 * haul;

    aimAt(rig, -1, linkX, FIST_L);
    aimAt(rig, 1, linkX, FIST_R);

    /* Chains: from each shackle to its hook — or hanging from the fist while it is between hooks. */
    const stage = root.current;
    if (!stage) return;
    stage.updateWorldMatrix(true, false);
    if (shacklePoint(rig.leftForearm, HAND_L)) {
      stage.worldToLocal(HAND_L);
      DANGLE_L.set(HAND_L.x, HAND_L.y - 0.1, HAND_L.z + 0.015);
      if (inLoop) blend3(CHAIN_L, TIP_K, DANGLE_L, hasNext ? TIP_N : null, stepRaw);
      else CHAIN_L.copy(DANGLE_L).lerp(TIP_0, rehook);
      aimChain(chainL, HAND_L, CHAIN_L);
    }
    if (shacklePoint(rig.rightForearm, HAND_R)) {
      stage.worldToLocal(HAND_R);
      DANGLE_R.set(HAND_R.x, HAND_R.y - 0.1, HAND_R.z + 0.015);
      if (inLoop) blend3(CHAIN_R, TIP_K, DANGLE_R, hasNext ? TIP_N : null, saveRaw);
      else CHAIN_R.copy(DANGLE_R).lerp(TIP_0, rehook);
      aimChain(chainR, HAND_R, CHAIN_R);
    }
  });

  return (
    <CityStage color={color}>
      <group ref={root}>
        {fine ? <Gantry /> : null}
        <Beam fine={fine} />
        <Buffer x={-NULL_X} fine={fine} />
        <Buffer x={NULL_X} fine={fine} />
        {CAR_X.map((x, index) => (
          <group key={x}>
            <Car x={x} fine={fine} />
            <Coupling handles={couplings[index]!} x={x} color={color} active={active} />
          </group>
        ))}
        <HeadLamp handle={lamp} color={color} active={active} fine={fine} />

        {fine
          ? [LANE_PREV, LANE_CUR, LANE_NEXT].map((lane) => (
              <Box
                key={lane}
                size={[1.06, 0.004, 0.006]}
                position={[0, STAGE_TOP + 0.002, lane]}
                color={shade(PALETTE.stoneLight, -0.2)}
                finish="stone"
                castShadow={false}
              />
            ))
          : null}
        <Puck handle={puckPrev} lane={LANE_PREV} color={PUCK_PREV} fine={fine} />
        <Puck
          handle={puckCur}
          lane={LANE_CUR}
          color={color}
          emission={glow(color, active)}
          fine={fine}
        />
        <Puck handle={puckNext} lane={LANE_NEXT} color={PUCK_NEXT} fine={fine} />

        <Chain handles={chainL} fine={fine} />
        <Chain handles={chainR} fine={fine} />

        <group ref={linkGroup} position={[CAR_X[0]!, STAGE_TOP, LINK_Z]}>
          <Link
            scale={LINK_SCALE}
            detail={detail}
            color={color}
            active={active}
            rig={rig}
            leftHold={<Shackle />}
            rightHold={<Shackle />}
          />
        </group>
      </group>
    </CityStage>
  );
}
