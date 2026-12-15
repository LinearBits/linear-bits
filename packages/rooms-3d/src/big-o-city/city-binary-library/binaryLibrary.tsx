/**
 * Binary Search Library — Tya halves the shelf.
 *
 * One shelf of eight books, spines in strictly ascending height, and a smoked
 * blind at each end of the row. Tya stands on her step-stool at the low end
 * and points: the pointer taps the middle spine and it lights, a beat later
 * the blind on the side the answer cannot be in draws across and that half
 * goes dark (a "no" takes the probed book with it), and she points at the
 * middle of what is left. Three halvings — eight, four, two, one — and the
 * last lit book pops off the shelf while she hops. Then the blinds roll back
 * and she starts over from the middle.
 *
 * The search itself is a literal at module scope (`PROBES`, `WINDOWS`): the
 * probe order and the lo/hi window after every step are the lower-bound
 * skeleton in `loci.street.ts` run by hand on these eight spines, so the
 * blinds draw exactly where `lo = mid + 1` and `hi = mid` would put them.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { CAST_BUILD, Tya } from '../cast/kidsPd';
import { CAST_HEIGHT } from '../cast/types';
import { SKELETON, poseCharacter, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Cone, STAGE_TOP, crouch, glow, reachFor, toFigureSpace } from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The shelf
 * ------------------------------------------------------------------ */

const BOOKS = 8;
const PITCH = 0.052;
const BOOK_T = 0.04;
const BOOK_D = 0.13;

/** Case centre x, base y, centre z; the shelf plank's top face; where a book's centre sits. */
const CASE_AT: Vec3 = [0.12, STAGE_TOP, -0.29];
const CASE_W = 0.5;
const CASE_D = 0.17;
const CASE_H = 0.66;
const SHELF_Y = STAGE_TOP + 0.3;
const BOOK_Z = CASE_AT[2]! + 0.005;
/** The spine face — where a pointer aims and the blinds hang just in front of. */
const SPINE_Z = BOOK_Z + BOOK_D / 2;

const bookX = (index: number): number => CASE_AT[0]! + (index - (BOOKS - 1) / 2) * PITCH;
/** Strictly ascending — the sortedness is the whole precondition, so it has to be visible. */
const bookHeight = (index: number): number => 0.15 + index * 0.02;

const ROW_WEST = bookX(0) - PITCH / 2;
const ROW_EAST = bookX(BOOKS - 1) + PITCH / 2;
const BLIND_H = 0.32;
const BLIND_Y = SHELF_Y + 0.008 + BLIND_H / 2;
const BLIND_Z = SPINE_Z + 0.022;

const TIMBER = PALETTE.oakPale;
const PAGES = '#efe6cf';
const SMOKE = '#141a24';
const BOOK_TONES = [
  '#8a4a3c',
  '#3f5b82',
  '#5f7040',
  '#a1743a',
  '#6c4f78',
  '#3e6f6a',
  '#9a5a52',
  '#4a5f8f',
] as const;

/* ------------------------------------------------------------------ *
 * The search
 *
 * Lower bound for the fifth spine over eight: probe 3 (no → lo = 4), probe 5
 * (yes → hi = 5), probe 4 (yes → hi = 4), answer 4. Both blinds move, the
 * window halves every step, and the found book is the last one probed.
 * ------------------------------------------------------------------ */

const PROBES = [3, 5, 4] as const;
/** [lo, hi] before each probe, and the window the search returns. */
const WINDOWS = [
  [0, 7],
  [4, 7],
  [4, 5],
  [4, 4],
] as const;
const IDLE_MID = 3;
const FOUND = 4;

const STEP = 1.6;
const SEARCH = STEP * PROBES.length;
const CELEBRATE = 1.7;
const RESET = 0.7;
const PERIOD = SEARCH + CELEBRATE + RESET;

type Story = {
  /** Fractional book index the pointer is on — between books while the arm swings. */
  aim: number;
  /** The pointer's tap on the spine it has just reached: the probe itself, before the answer comes. */
  tap: number;
  /** Book whose spine is lit, or -1. */
  lit: number;
  /** Books hidden from the west end (lo) and from the east end (n - 1 - hi). */
  west: number;
  east: number;
  pop: number;
  hop: number;
  squat: number;
};

const IDLE: Readonly<Story> = {
  aim: IDLE_MID,
  tap: 0,
  lit: IDLE_MID,
  west: 0,
  east: 0,
  pop: 0,
  hop: 0,
  squat: 0,
};

/** A "no" takes the probed book with it: its light goes out as the blind's edge crosses the spine. */
const shaded = (index: number, west: number, east: number): boolean =>
  index + 0.5 <= west || BOOKS - 1 - index + 0.5 <= east;

/** The whole cycle as a pure function of its phase, so two frames at one time agree. Fills `out`. */
function storyAt(phase: number, out: Story): Story {
  if (phase < SEARCH) {
    const step = Math.min(PROBES.length - 1, Math.floor(phase / STEP));
    const t = phase - step * STEP;
    const probe = PROBES[step]!;
    const from = step === 0 ? IDLE_MID : PROBES[step - 1]!;
    const [lo, hi] = WINDOWS[step]!;
    const [nextLo, nextHi] = WINDOWS[step + 1]!;
    // Point, tap, let the spine light, then throw the half away — the halving
    // is a separate beat AFTER the probe, which is the order the algorithm runs in.
    const slide = smoothstep(t, 0.8, 1.45);
    out.aim = lerp(from, probe, smoothstep(t, 0, 0.45));
    out.tap = smoothstep(t, 0.3, 0.45) * (1 - smoothstep(t, 0.45, 0.7));
    out.west = lerp(lo, nextLo, slide);
    out.east = lerp(BOOKS - 1 - hi, BOOKS - 1 - nextHi, slide);
    out.lit = t >= 0.45 && !shaded(probe, out.west, out.east) ? probe : -1;
    out.pop = 0;
    out.hop = 0;
    out.squat = 0;
    return out;
  }
  const [lo, hi] = WINDOWS[WINDOWS.length - 1]!;
  if (phase < SEARCH + CELEBRATE) {
    const t = phase - SEARCH;
    const jump = clamp((t - 0.6) / 0.5, 0, 1);
    const windUp = smoothstep(t, 0.3, 0.6) * (1 - smoothstep(t, 0.6, 0.72));
    const landing = smoothstep(t, 1.08, 1.16) * (1 - smoothstep(t, 1.16, 1.45));
    out.aim = FOUND;
    out.tap = 0;
    out.lit = FOUND;
    out.west = lo;
    out.east = BOOKS - 1 - hi;
    out.pop = smoothstep(t, 0.05, 0.4);
    out.hop = 4 * jump * (1 - jump);
    out.squat = windUp * 0.55 + landing * 0.4;
    return out;
  }
  const t = (phase - SEARCH - CELEBRATE) / RESET;
  const back = smoothstep(t, 0.15, 0.9);
  out.aim = lerp(FOUND, IDLE_MID, back);
  out.tap = 0;
  out.lit = -1;
  out.west = lo * (1 - back);
  out.east = (BOOKS - 1 - hi) * (1 - back);
  out.pop = 1 - smoothstep(t, 0, 0.25);
  out.hop = 0;
  out.squat = 0;
  return out;
}

/** Stage-space point on a spine face, interpolated between neighbours for a fractional aim. Fills `out`. */
function spinePoint(aim: number, out: Vec3): Vec3 {
  const lo = clamp(Math.floor(aim), 0, BOOKS - 1);
  const hi = Math.min(BOOKS - 1, lo + 1);
  const f = aim - lo;
  out[0] = lerp(bookX(lo), bookX(hi), f);
  out[1] = SHELF_Y + lerp(bookHeight(lo), bookHeight(hi), f) * 0.55;
  out[2] = SPINE_Z;
  return out;
}

/** Draws one blind over `books` spines from its roller; the edge bar rides the leading edge. */
function drawBlind(
  panel: RefObject<THREE.Group | null>,
  edge: RefObject<THREE.Group | null>,
  home: number,
  direction: 1 | -1,
  books: number,
): void {
  const width = books * PITCH;
  const drawn = width > 0.004;
  if (panel.current) {
    panel.current.visible = drawn;
    panel.current.scale.x = Math.max(0.004, width);
  }
  if (edge.current) {
    edge.current.visible = drawn;
    edge.current.position.x = home + direction * width;
  }
}

/* ------------------------------------------------------------------ *
 * Tya
 * ------------------------------------------------------------------ */

const STOOL_AT: Vec3 = [-0.31, STAGE_TOP, 0.04];
const STOOL_H = 0.11;
const TYA_SCALE = 0.95;
/** Turned to the shelf but not square to it; the gaze cap below is what keeps her face and the T toward the room. */
const TYA_YAW = 0.85;
/**
 * How far off the door her eyes may end up, in radians.
 *
 * The gaze is applied on TOP of `TYA_YAW`, so clamping the local turn to ±1 let
 * the pair reach 2.05 rad — the room saw the back of her head at the far end of
 * the shelf. Capping the SUM keeps the pointer honest: the arm is aimed with
 * the turn that was actually applied, so only the gaze gives way.
 */
const GAZE_MAX = 1.6;
const TYA_AT: Vec3 = [STOOL_AT[0]!, STAGE_TOP + STOOL_H, STOOL_AT[2]!];
/** Metres per rig unit: her canon height over the 0.95 m `Character`, times the anchor's scale. */
const TYA_UNIT = (CAST_HEIGHT['tya-detective']! / 0.95) * TYA_SCALE;
/** Her build scale on x and z, which `toFigureSpace` does not know about; a target that ignores it lands six percent short of the spine. */
const TYA_BUILD = CAST_BUILD['tya-detective']!;

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

function Bookcase({ fine }: { fine: boolean }) {
  const shelf = SHELF_Y - CASE_AT[1]!;
  return (
    <group position={CASE_AT}>
      <Box
        size={[CASE_W, 0.06, CASE_D]}
        position={[0, 0.03, 0]}
        color={shade(TIMBER, -0.22)}
        finish="timber"
      />
      <Box
        size={[CASE_W - 0.06, CASE_H - 0.08, 0.02]}
        position={[0, CASE_H / 2 + 0.02, -CASE_D / 2 + 0.01]}
        color={shade(TIMBER, 0.12)}
        finish="timber"
        castShadow={false}
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.03, CASE_H - 0.03, CASE_D]}
          position={[side * (CASE_W / 2 - 0.015), (CASE_H - 0.03) / 2, 0]}
          color={TIMBER}
          finish="timber"
        />
      ))}
      <Box
        size={[CASE_W + 0.04, 0.03, CASE_D + 0.03]}
        position={[0, CASE_H - 0.015, 0.005]}
        color={shade(TIMBER, -0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[CASE_W - 0.06, 0.025, CASE_D - 0.02]}
        position={[0, shelf - 0.0125, 0]}
        color={TIMBER}
        finish="polishedTimber"
      />
      {/* Cupboard under the shelf: the rest of the library is closed — only this run is being searched. */}
      <Box
        size={[CASE_W - 0.07, shelf - 0.095, 0.02]}
        position={[0, 0.06 + (shelf - 0.095) / 2, CASE_D / 2 - 0.02]}
        color={shade(TIMBER, 0.06)}
        finish="timber"
        castShadow={false}
      />
      {fine
        ? ([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.03, 0.06 + (shelf - 0.095) / 2, CASE_D / 2 - 0.004]}
              radius={0.009}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
            />
          ))
        : null}
    </group>
  );
}

function Book({
  index,
  color,
  active,
  fine,
  litRef,
}: {
  index: number;
  color: string;
  active: boolean;
  fine: boolean;
  litRef: (node: THREE.Mesh | null) => void;
}) {
  const h = bookHeight(index);
  const tone = BOOK_TONES[index]!;
  return (
    <>
      <Box
        size={[BOOK_T - 0.008, h - 0.012, BOOK_D - 0.012]}
        position={[0, h / 2, -0.006]}
        color={PAGES}
        finish="paintedTrim"
        castShadow={false}
      />
      <SoftBox
        size={[BOOK_T, h, 0.018]}
        radius={0.006}
        position={[0, h / 2, BOOK_D / 2 - 0.006]}
        color={tone}
        finish="fabric"
      />
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.005, h, BOOK_D]}
              position={[side * (BOOK_T / 2 - 0.0025), h / 2, 0]}
              color={tone}
              finish="fabric"
              castShadow={false}
            />
          ))}
          {/* Call number: a label at the foot, with a mark as long as the spine's rank. */}
          <Box
            size={[BOOK_T * 0.66, 0.022, 0.003]}
            position={[0, 0.032, BOOK_D / 2 + 0.0035]}
            color="#f3ecdc"
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[(BOOK_T * 0.5 * (index + 1)) / BOOKS, 0.005, 0.002]}
            position={[0, 0.032, BOOK_D / 2 + 0.0058]}
            color="#2a2f3a"
            finish="paintedTrim"
            castShadow={false}
          />
        </>
      ) : null}
      {/* The spine lit: the one plate on the shelf in the locus accent. Visibility is the switch. */}
      <Box
        ref={litRef}
        size={[BOOK_T + 0.006, h + 0.006, 0.006]}
        position={[0, h / 2, BOOK_D / 2 + 0.004]}
        color={color}
        finish="ceramic"
        castShadow={false}
        {...glow(color, active, 1.2)}
      />
    </>
  );
}

/**
 * A smoked blind drawn across the row from one end.
 *
 * The panel is a unit-wide box under a group whose x scale IS the covered
 * width, so it draws like a roller blind rather than sliding in from off the
 * stage; the box hangs to the inward side of the roller so the scale never
 * has to go negative. Both groups start hidden — the frame callback owns them.
 */
function Blind({
  side,
  fine,
  panel,
  edge,
}: {
  /** 1 draws east from the west roller, -1 draws west from the east roller. */
  side: 1 | -1;
  fine: boolean;
  panel: RefObject<THREE.Group | null>;
  edge: RefObject<THREE.Group | null>;
}) {
  const home = side === 1 ? ROW_WEST : ROW_EAST;
  return (
    <>
      <Cylinder
        position={[home - side * 0.017, BLIND_Y, BLIND_Z]}
        radiusTop={0.015}
        height={BLIND_H + 0.03}
        segments={12}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <group ref={panel} position={[home, BLIND_Y, BLIND_Z]} scale={[0.004, 1, 1]} visible={false}>
        <Box
          size={[1, BLIND_H, 0.006]}
          position={[side * 0.5, 0, 0]}
          color={SMOKE}
          finish="glass"
          opacity={0.8}
          transparent
          castShadow={false}
          receiveShadow={false}
        />
      </group>
      <group ref={edge} position={[home, BLIND_Y, BLIND_Z]} visible={false}>
        <Box
          size={[0.012, BLIND_H + 0.012, 0.016]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
        {fine ? (
          <Box
            size={[0.026, 0.05, 0.018]}
            position={[side * 0.006, -0.04, 0.004]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>
    </>
  );
}

function StepStool({ fine }: { fine: boolean }) {
  const wood = PALETTE.oakLight;
  return (
    <group position={STOOL_AT}>
      <SoftBox
        size={[0.22, 0.025, 0.2]}
        radius={0.008}
        position={[0, STOOL_H - 0.0125, 0]}
        color={wood}
        finish="polishedTimber"
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.022, STOOL_H - 0.025, 0.18]}
          position={[side * 0.099, (STOOL_H - 0.025) / 2, 0]}
          color={shade(wood, -0.12)}
          finish="timber"
        />
      ))}
      <SoftBox
        size={[0.22, 0.02, 0.09]}
        radius={0.006}
        position={[0, 0.05, 0.145]}
        color={wood}
        finish="polishedTimber"
      />
      {fine
        ? ([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.09, 0.02, 0.165]}
              radiusTop={0.008}
              height={0.04}
              segments={8}
              color={shade(wood, -0.12)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** The single reading lamp over the shelf — a lit shade, never a light. */
function ReadingLamp() {
  const top = CASE_AT[1]! + CASE_H;
  const x = CASE_AT[0]!;
  const z = CASE_AT[2]!;
  return (
    <>
      <Cylinder
        position={[x, top + 0.07, z - 0.02]}
        radiusTop={0.008}
        height={0.14}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[0.016, 0.016, 0.2]}
        position={[x, top + 0.14, z + 0.08]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cone
        position={[x, top + 0.1, z + 0.18]}
        radius={0.055}
        height={0.065}
        segments={14}
        color={shade(PALETTE.brass, -0.3)}
        finish="brass"
      />
      <Sphere
        position={[x, top + 0.062, z + 0.18]}
        radius={0.015}
        segments={8}
        color={PALETTE.lampCore}
        finish="ceramic"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.6}
        castShadow={false}
      />
    </>
  );
}

/** A librarian's pointer in hand space: down the fingers and on past them, so the arm's aim is the pointer's. */
function Pointer({ fine }: { fine: boolean }) {
  return (
    <group position={[0, 0, 0.012]}>
      <Cylinder
        position={[0, -0.13, 0]}
        radiusTop={0.0055}
        radiusBottom={0.007}
        height={0.34}
        segments={8}
        color={shade(PALETTE.walnut, -0.1)}
        finish="polishedTimber"
        castShadow={false}
      />
      {fine ? (
        <Sphere
          position={[0, -0.3, 0]}
          radius={0.011}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function BinaryLibraryAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const lit = useRef<Array<THREE.Mesh | null>>([]);
  const found = useRef<THREE.Group>(null);
  const westBlind = useRef<THREE.Group>(null);
  const westEdge = useRef<THREE.Group>(null);
  const eastBlind = useRef<THREE.Group>(null);
  const eastEdge = useRef<THREE.Group>(null);
  // Stable callbacks, or every render detaches and re-attaches eight spines.
  const litRefs = useMemo(
    () =>
      Array.from({ length: BOOKS }, (_, index) => (node: THREE.Mesh | null) => {
        lit.current[index] = node;
      }),
    [],
  );

  // Scratch the frame writes into, so a 60 Hz pointer allocates nothing.
  const scratch = useRef({
    story: { ...IDLE },
    spine: [0, 0, 0] as Vec3,
    aim: [0, 0, 0] as Vec3,
    rest: [-0.19, 0.3, 0.12] as Vec3,
  });

  useActiveFrame(active, ({ clock }) => {
    // Idle reads the tableau at t = 0, so the resting pose never depends on when it mounted.
    const time = active ? clock.getElapsedTime() : 0;
    const story = active ? storyAt(time % PERIOD, scratch.current.story) : IDLE;

    lit.current.forEach((mesh, index) => {
      if (mesh) mesh.visible = index === story.lit;
    });
    if (found.current) {
      found.current.position.z = BOOK_Z + story.pop * 0.055;
      found.current.rotation.x = story.pop * 0.1;
    }
    drawBlind(westBlind, westEdge, ROW_WEST, 1, story.west);
    drawBlind(eastBlind, eastEdge, ROW_EAST, -1, story.east);

    // Everything she does is aimed at one spine: eyes, chest and the pointer arm.
    const spine = spinePoint(story.aim, scratch.current.spine);
    spine[1] -= story.tap * 0.03;
    const target = toFigureSpace(spine, TYA_AT, TYA_YAW, TYA_UNIT);
    target[0] /= TYA_BUILD;
    target[2] /= TYA_BUILD;
    // `poseCharacter` turns the chest a third of `turn` and the head all of it on
    // top, so the eyes land at 1.33 × turn — divide, or she looks past the book.
    const turn = clamp(Math.atan2(target[0]!, target[2]!) / 1.33, -1, (GAZE_MAX - TYA_YAW) / 1.33);
    const nod = clamp(
      Math.atan2(SKELETON.head - target[1]!, Math.hypot(target[0]!, target[2]!)),
      -0.3,
      0.35,
    );
    poseCharacter(rig, { time, turn, nod });

    // The chest carries a third of the turn, so the arm aims from where the shoulder has gone.
    const yaw = turn * 0.33;
    const cos = Math.cos(-yaw);
    const sin = Math.sin(-yaw);
    const { aim, rest } = scratch.current;
    aim[0] = target[0]! * cos + target[2]! * sin;
    aim[1] = target[1]!;
    aim[2] = -target[0]! * sin + target[2]! * cos;
    reachFor(rig.rightArm, rig.rightForearm, 1, aim, 0);
    rest[1] = 0.3 + story.hop * 0.28;
    rest[2] = 0.12 + story.hop * 0.1;
    reachFor(rig.leftArm, rig.leftForearm, -1, rest, -0.7);

    crouch(rig, story.squat + story.hop * 0.4);
    if (rig.root.current) rig.root.current.position.y += story.hop * 0.16;
  });

  return (
    <CityStage color={color}>
      <Bookcase fine={fine} />
      {BOOK_TONES.map((_, index) => (
        <group
          key={index}
          ref={index === FOUND ? found : null}
          position={[bookX(index), SHELF_Y, BOOK_Z]}
        >
          <Book index={index} color={color} active={active} fine={fine} litRef={litRefs[index]!} />
        </group>
      ))}
      <Blind side={1} fine={fine} panel={westBlind} edge={westEdge} />
      <Blind side={-1} fine={fine} panel={eastBlind} edge={eastEdge} />
      <StepStool fine={fine} />
      {fine ? <ReadingLamp /> : null}
      <Tya
        detail={detail}
        color={color}
        active={active}
        rig={rig}
        position={TYA_AT}
        rotation={[0, TYA_YAW, 0]}
        scale={TYA_SCALE}
        rightHold={<Pointer fine={fine} />}
      />
    </CityStage>
  );
}
