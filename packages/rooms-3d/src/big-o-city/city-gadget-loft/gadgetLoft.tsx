/**
 * Leo's Gadget Loft — the trie.
 *
 * A wall of drawers that climbs like a tree: a root block on a ledge, two
 * child drawers on one shelf above it, three grandchildren on the shelves
 * above those, and a brass rod from every parent up to the shelf its children
 * share. Leo stands on an upturned toolbox at the east end with a sprocket in
 * his left hand and files it: the part climbs beside the rod out of the root,
 * rides the shelf to the drawer whose letter comes next, drops in, climbs
 * again, and his empty hand follows it up — the stretch for the top shelf.
 * Three words go up per cycle — GE, GA, BO, the first two letters of GEAR,
 * GASKET and BOLT, which is as deep as a loft this size goes — and the first
 * two share the G drawer, which lights once and stays lit. The third needs a
 * B that is not there yet, so a new drawer, its shelf and its rod slide out
 * of the wall ahead of the climbing part (`or newNode()`), and again for the
 * O above it. Every drawer that ends a word gets its own lamp on top: the
 * `isWord` flag, and the reason GEAR stays findable after GEARBOX has gone up
 * the same shelf. Then the lamps go out, the new branch slides back in, and
 * he pulls the next part out of his pocket.
 *
 * The whole cycle is a pure function of the clock (`storyAt`); every arrival,
 * mint and flag time is derived once at module scope from the three words, so
 * the tableau at rest and the frame at any second agree on every render.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { CAST_BUILD, Leo } from '../cast/kidsPd';
import { CAST_HEIGHT } from '../cast/types';
import { SKELETON, poseCharacter, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CityStage,
  Ring,
  STAGE_TOP,
  Strut,
  glow,
  mixInto,
  reachFor,
  toFigureSpace,
} from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ------------------------------------------------------------------ *
 * The loft
 *
 * Authored in the loft's own frame — wall along x at the back, drawer fronts
 * facing +z — and the whole frame turned `LOFT_YAW` on the stage so the
 * fronts meet the room three-quarters on: a drawer sliding out of a wall is
 * read by its depth, and depth needs an angle.
 * ------------------------------------------------------------------ */

const LOFT_YAW = 0.5;
const WALL_X = -0.08;
const WALL_Z = -0.24;
const WALL_T = 0.05;
const WALL_W = 0.68;
const WALL_H = 1.02;
/** The wall's front face — every tree part measures its z from here. */
const WALL_FACE = WALL_Z + WALL_T / 2;

const DRAWER_W = 0.13;
const DRAWER_H = 0.085;
const DRAWER_D = 0.1;
const SHELF_T = 0.02;
const SHELF_D = 0.16;
const OPEN_RUN = 0.06;
const TOKEN_R = 0.022;
/** Where the part climbs (face-relative z): in front of the shelf edges, clear of a front that has slid open. */
const CLIMB_Z = SHELF_D + 0.03;
/** Where it rides a shelf: on the plank's front edge, the disc just clear of the knobs behind it. */
const RIDE_Z = SHELF_D - 0.008;
/** Where it rests: over the body of a drawer that has slid open. */
const DWELL_Z = DRAWER_D / 2 + OPEN_RUN;
/** The rod's foot stays on the parent's lid whether the drawer is shut or slid open. */
const ROD_Z = 0.085;

const TIMBER = PALETTE.oakLight;
const PLANK = PALETTE.walnut;
const PLASTER = '#e8dcc4';
const TILE = '#f1e8d2';
const INK = '#2b2420';
const HALO = PALETTE.lampWarm;

/* ------------------------------------------------------------------ *
 * The tree
 * ------------------------------------------------------------------ */

type Letter = 'G' | 'B' | 'E' | 'A' | 'O';

type Node = Readonly<{
  x: number;
  /** Top face of the shelf the drawer stands on. */
  shelf: number;
  w: number;
  h: number;
  letter: Letter | null;
  parent: number;
  /** In the wall before the cycle starts. A false node is minted by the word that first walks through it. */
  minted: boolean;
}>;

const ROOT = 0;
const G = 1;
const B = 2;
const E = 3;
const A = 4;
const O = 5;

const NODES: readonly Node[] = [
  { x: 0.1, shelf: 0.4, w: 0.17, h: 0.11, letter: null, parent: -1, minted: true },
  { x: -0.04, shelf: 0.66, w: DRAWER_W, h: DRAWER_H, letter: 'G', parent: ROOT, minted: true },
  { x: -0.26, shelf: 0.66, w: DRAWER_W, h: DRAWER_H, letter: 'B', parent: ROOT, minted: false },
  { x: 0.06, shelf: 0.9, w: DRAWER_W, h: DRAWER_H, letter: 'E', parent: G, minted: true },
  { x: -0.14, shelf: 0.9, w: DRAWER_W, h: DRAWER_H, letter: 'A', parent: G, minted: true },
  { x: -0.3, shelf: 0.9, w: DRAWER_W, h: DRAWER_H, letter: 'O', parent: B, minted: false },
];

type Shelf = Readonly<{ x: number; top: number; w: number; owner: number }>;

/** One shelf per child map: siblings stand on their parent's shelf, which is how a shared prefix shares a path. */
const SHELVES: readonly Shelf[] = [
  { x: 0.1, top: 0.4, w: 0.24, owner: -1 },
  { x: -0.15, top: 0.66, w: 0.34, owner: ROOT },
  { x: -0.04, top: 0.9, w: 0.3, owner: G },
  { x: -0.3, top: 0.9, w: 0.16, owner: B },
];

const nodeTop = (node: number): number => NODES[node]!.shelf + NODES[node]!.h;
const shelfOf = (owner: number): Shelf =>
  SHELVES.find((shelf) => shelf.owner === owner) ?? SHELVES[0]!;

const WORDS: readonly (readonly [number, number, number])[] = [
  [ROOT, G, E],
  [ROOT, G, A],
  [ROOT, B, O],
];
const LEAVES: readonly number[] = WORDS.map((word) => word[2]!);

/* ------------------------------------------------------------------ *
 * The cycle
 *
 * Three words filed, a beat to admire the tree, a reset. Within a word: the
 * hand comes up, the part drops into the root, climbs to the child, climbs to
 * the grandchild, the flag lights, the part settles and the drawer shuts.
 * ------------------------------------------------------------------ */

const WORD_T = 3.6;
const HOLD_T = 1.8;
const RESET_T = 1.0;
const FILE_T = WORD_T * WORDS.length;
const RESET_AT = FILE_T + HOLD_T;
const PERIOD = RESET_AT + RESET_T;

const DROP = 0.5;
const HOP: readonly (readonly [number, number])[] = [
  [0.75, 1.65],
  [1.9, 2.8],
];
const SINK = 3.0;
const GONE = 3.3;

type Visit = Readonly<{
  node: number;
  openA: number;
  openB: number;
  closeA: number;
  closeB: number;
}>;

const LIT_AT: number[] = NODES.map(() => Number.POSITIVE_INFINITY);
const MINT_AT: (readonly [number, number] | null)[] = NODES.map(() => null);
const VISITS: Visit[] = [];
const LAMP_AT: number[] = [];
WORDS.forEach((word, index) => {
  const start = index * WORD_T;
  word.forEach((node, depth) => {
    const arrive = start + (depth === 0 ? DROP : HOP[depth - 1]![1]!);
    const depart = start + (depth < 2 ? HOP[depth]![0]! : GONE);
    LIT_AT[node] = Math.min(LIT_AT[node]!, arrive);
    // The drawer slides out of the wall while the part is still on its way — the miss is found before the node is made.
    if (!NODES[node]!.minted && MINT_AT[node]! === null)
      MINT_AT[node] = [arrive - 0.5, arrive - 0.15];
    // A drawer opens as the part lands on it, not before: opened early, its knob would slide out through the part riding the shelf.
    VISITS.push({
      node,
      openA: arrive - 0.1,
      openB: arrive + 0.06,
      closeA: depart + 0.05,
      closeB: depart + 0.3,
    });
  });
  LAMP_AT.push(start + HOP[1]![1]! + 0.1);
});

type Path = Readonly<{ points: readonly Vec3[]; cumulative: readonly number[]; length: number }>;

/** Off the parent's lid, up beside its rod in front of the shelf edge, in onto the shelf, along it to the child, up its shut front, and onto its lid. */
function hopPath(parent: number, child: number): Path {
  const from = NODES[parent]!;
  const to = NODES[child]!;
  const shelf = shelfOf(parent);
  const points: Vec3[] = [
    [from.x, nodeTop(parent) + 0.025, DWELL_Z],
    [from.x, nodeTop(parent) + 0.05, CLIMB_Z],
    [shelf.x, shelf.top + TOKEN_R, CLIMB_Z],
    [shelf.x, shelf.top + TOKEN_R, RIDE_Z],
    [to.x, shelf.top + TOKEN_R, RIDE_Z],
    [to.x, nodeTop(child) + 0.025, CLIMB_Z - 0.02],
    [to.x, nodeTop(child) + 0.025, DWELL_Z],
  ];
  const cumulative = [0];
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!;
    const b = points[index]!;
    cumulative.push(
      cumulative[index - 1]! + Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!),
    );
  }
  return { points, cumulative, length: cumulative[cumulative.length - 1]! };
}

const PATHS: readonly (readonly [Path, Path])[] = WORDS.map(([root, child, leaf]) => [
  hopPath(root, child),
  hopPath(child, leaf),
]);

const set3 = (out: Vec3, x: number, y: number, z: number): Vec3 => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};
const copy3 = (out: Vec3, from: Vec3): Vec3 => set3(out, from[0]!, from[1]!, from[2]!);

function pointAt(path: Path, u: number, out: Vec3): Vec3 {
  const distance = u * path.length;
  let index = 0;
  while (index < path.points.length - 2 && path.cumulative[index + 1]! < distance) index += 1;
  const a = path.points[index]!;
  const b = path.points[index + 1]!;
  const segment = path.cumulative[index + 1]! - path.cumulative[index]!;
  return mixInto(
    out,
    a,
    b,
    segment > 1e-6 ? clamp((distance - path.cumulative[index]!) / segment, 0, 1) : 0,
  );
}

/** A flag going up: overshoots a little, then sits. */
function pop(since: number): number {
  if (since <= 0) return 0;
  const q = smoothstep(since, 0, 0.3);
  return q * (1 + 0.35 * Math.sin(q * Math.PI));
}

/* ------------------------------------------------------------------ *
 * Leo
 * ------------------------------------------------------------------ */

const BOX_SIZE: Vec3 = [0.3, 0.12, 0.2];
const BOX_AT: Vec3 = [0.27, STAGE_TOP, 0.02];
const BOX_YAW = -0.85;
const LEO_SCALE = 0.95;
/** Loft-frame yaw: side-on to the wall, face to the room, the root drawer under his left hand. */
const LEO_YAW = -1.35;
const LEO_AT: Vec3 = [BOX_AT[0]!, BOX_AT[1]! + BOX_SIZE[1]!, BOX_AT[2]!];
/** Metres per rig unit: his canon height over the 0.95 m `Character`, times the anchor's scale. */
const LEO_UNIT = (CAST_HEIGHT['leo-inventor']! / 0.95) * LEO_SCALE;
/** His x/z build scale, which `toFigureSpace` does not know about. */
const LEO_BUILD = CAST_BUILD['leo-inventor']!;
/** Where the left hand goes to drop a part: the near edge of the open root tray, loft frame. */
const TRAY_HAND: Vec3 = [NODES[ROOT]!.x + 0.03, nodeTop(ROOT) + 0.03, WALL_FACE + DWELL_Z + 0.01];
/** The left hand at rest, figure space: by the jacket pocket. */
const POCKET_HAND: Vec3 = [-0.17, SKELETON.hip + 0.02, 0.06];
/** When the next part comes out of the pocket — the hand is down there by then. */
const NEXT_PART = 3.35;

/** Face-relative tree point → loft frame, for the gaze and the following hand. */
const loftInto = (out: Vec3, [x, y, z]: Vec3): Vec3 => set3(out, x, y, WALL_FACE + z);
const TRAY_LOOK = loftInto([0, 0, 0], PATHS[0]![0]!.points[0]!);
const TREE_LOOK = loftInto([0, 0, 0], [NODES[G]!.x, nodeTop(G), DRAWER_D]);

/** Bearing of a loft-frame point from where Leo stands, as a yaw. */
const bearing = (point: Vec3): number => Math.atan2(point[0]! - LEO_AT[0]!, point[2]! - LEO_AT[2]!);
/**
 * Leo's glasses are hung in body space (kidsPd.tsx), so a turned head would
 * leave the rims behind on his face: he follows the part with his whole
 * body instead, a fraction of the way, and never with `turn` or `nod`.
 */
const faceToward = (point: Vec3): number => clamp((bearing(point) - LEO_YAW) * 0.22, -0.2, 0.2);

type Story = {
  token: Vec3;
  tokenOn: boolean;
  spin: number;
  held: boolean;
  /** Where the left hand is going, loft frame; `up` is how far it is there from the pocket. */
  hand: Vec3;
  up: number;
  push: number;
  stretch: number;
  face: number;
  open: number[];
  lit: boolean[];
  mint: number[];
  lamp: number[];
};

const IDLE: Readonly<Story> = {
  token: copy3([0, 0, 0], PATHS[0]![0]!.points[0]!),
  tokenOn: false,
  spin: 0,
  held: true,
  hand: copy3([0, 0, 0], TRAY_HAND),
  up: 0.5,
  push: 1,
  stretch: 0,
  face: faceToward(TREE_LOOK),
  open: NODES.map(() => 0),
  lit: NODES.map((_, node) => node !== B && node !== O),
  mint: NODES.map(() => 1),
  lamp: LEAVES.map((leaf) => (leaf === O ? 0 : 1)),
};

/** `storyAt` writes into these rather than allocating a frame's worth of arrays sixty times a second. */
const SCRATCH: Story = {
  token: [0, 0, 0],
  tokenOn: false,
  spin: 0,
  held: true,
  hand: [0, 0, 0],
  up: 0.35,
  push: 0,
  stretch: 0,
  face: 0,
  open: NODES.map(() => 0),
  lit: NODES.map(() => false),
  mint: NODES.map(() => 1),
  lamp: LEAVES.map(() => 0),
};
const GAZE: Vec3 = [0, 0, 0];

function storyAt(phase: number): Readonly<Story> {
  const story = SCRATCH;
  for (let node = 0; node < NODES.length; node += 1) {
    story.open[node] = 0;
    story.lit[node] = phase >= LIT_AT[node]! && phase < RESET_AT;
  }
  for (const visit of VISITS) {
    const pulse =
      smoothstep(phase, visit.openA, visit.openB) *
      (1 - smoothstep(phase, visit.closeA, visit.closeB));
    story.open[visit.node] = Math.max(story.open[visit.node]!, pulse);
  }
  const unmint = 1 - smoothstep(phase, RESET_AT + 0.3, RESET_AT + 0.8);
  for (let node = 0; node < NODES.length; node += 1) {
    const at = MINT_AT[node]!;
    story.mint[node] =
      NODES[node]!.minted || at === null ? 1 : smoothstep(phase, at[0]!, at[1]!) * unmint;
  }
  const unflag = 1 - smoothstep(phase, RESET_AT, RESET_AT + 0.3);
  for (let leaf = 0; leaf < LAMP_AT.length; leaf += 1)
    story.lamp[leaf] = pop(phase - LAMP_AT[leaf]!) * unflag;

  if (phase < FILE_T) {
    const word = Math.min(WORDS.length - 1, Math.floor(phase / WORD_T));
    const t = phase - word * WORD_T;
    const [first, second] = PATHS[word]!;
    const { token } = story;
    let travelled = 0;
    if (t < HOP[0]![0]!) {
      const [x, y, z] = first.points[0]!;
      set3(token, x, y + 0.035 * (1 - smoothstep(t, DROP, DROP + 0.18)), z);
    } else if (t < HOP[0]![1]!) {
      const u = smoothstep(t, HOP[0]![0]!, HOP[0]![1]!);
      pointAt(first, u, token);
      travelled = u * first.length;
    } else if (t < HOP[1]![0]!) {
      copy3(token, second.points[0]!);
      travelled = first.length;
    } else if (t < HOP[1]![1]!) {
      const u = smoothstep(t, HOP[1]![0]!, HOP[1]![1]!);
      pointAt(second, u, token);
      travelled = first.length + u * second.length;
    } else {
      const [x, y, z] = second.points[second.points.length - 1]!;
      set3(token, x, y - 0.05 * smoothstep(t, SINK, GONE), z);
      travelled = first.length + second.length;
    }
    story.tokenOn = t >= DROP && t < GONE;
    story.spin = -travelled / TOKEN_R;
    story.held = t < DROP || t >= NEXT_PART;
    story.push = 0;
    story.stretch = smoothstep(token[1]!, 0.8, 0.95) * (1 - smoothstep(t, SINK, GONE));

    loftInto(GAZE, token);
    mixInto(GAZE, GAZE, TRAY_LOOK, smoothstep(t, GONE, GONE + 0.3));
    story.face = faceToward(GAZE);
    // The hand: up to the tray with the part, after it up the tree once it has
    // let go, down to the pocket as it sinks, and half-raised with the next one.
    const follow = smoothstep(t, 0.85, 1.15) * (1 - smoothstep(t, GONE, GONE + 0.3));
    loftInto(story.hand, token);
    mixInto(story.hand, TRAY_HAND, story.hand, follow);
    story.up =
      t < SINK
        ? lerp(0.35, 1, smoothstep(t, 0.05, 0.45))
        : t < NEXT_PART
          ? 1 - smoothstep(t, SINK, NEXT_PART)
          : 0.35 * smoothstep(t, NEXT_PART, WORD_T);
    return story;
  }

  copy3(story.token, PATHS[0]![0]!.points[0]!);
  story.tokenOn = false;
  story.spin = 0;
  story.held = true;
  copy3(story.hand, TRAY_HAND);
  story.up = 0.35;
  story.stretch = 0;
  if (phase < RESET_AT) {
    const h = phase - FILE_T;
    mixInto(GAZE, TRAY_LOOK, TREE_LOOK, smoothstep(h, 0, 0.5));
    story.push = smoothstep(h, 0.15, 0.6) * (1 - smoothstep(h, HOLD_T - 0.5, HOLD_T - 0.05));
  } else {
    mixInto(GAZE, TREE_LOOK, TRAY_LOOK, smoothstep(phase - RESET_AT, 0.5, RESET_T));
    story.push = 0;
  }
  story.face = faceToward(GAZE);
  return story;
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

const GW = 0.024;
const GH = 0.032;
const GS = 0.0055;
type Stroke = readonly [x: number, y: number, w: number, h: number, roll?: number];
const GLYPHS: Readonly<Record<Letter, readonly Stroke[]>> = {
  G: [
    [0, GH / 2 - GS / 2, GW, GS],
    [0, -GH / 2 + GS / 2, GW, GS],
    [-GW / 2 + GS / 2, 0, GS, GH],
    [GW / 2 - GS / 2, -GH / 4 + GS / 2, GS, GH / 2],
    [GW / 4 + GS / 4, -GS / 2, GW / 2 - GS / 2, GS],
  ],
  B: [
    [-GW / 2 + GS / 2, 0, GS, GH],
    [0, GH / 2 - GS / 2, GW - GS, GS],
    [0, 0, GW - GS, GS],
    [0, -GH / 2 + GS / 2, GW - GS, GS],
    [GW / 2 - GS / 2, GH / 4, GS, GH / 2],
    [GW / 2 - GS / 2, -GH / 4, GS, GH / 2],
  ],
  E: [
    [-GW / 2 + GS / 2, 0, GS, GH],
    [GS / 2, GH / 2 - GS / 2, GW - GS, GS],
    [0, 0, GW * 0.7, GS],
    [GS / 2, -GH / 2 + GS / 2, GW - GS, GS],
  ],
  A: [
    [-GW / 4 + 0.001, 0, GS, GH, -0.28],
    [GW / 4 - 0.001, 0, GS, GH, 0.28],
    [0, -GH / 6, GW * 0.45, GS],
  ],
  O: [
    [0, GH / 2 - GS / 2, GW, GS],
    [0, -GH / 2 + GS / 2, GW, GS],
    [-GW / 2 + GS / 2, 0, GS, GH],
    [GW / 2 - GS / 2, 0, GS, GH],
  ],
};

function Glyph({ letter }: { letter: Letter }) {
  return (
    <>
      {GLYPHS[letter]!.map(([x, y, w, h, roll = 0], index) => (
        <Box
          key={index}
          size={[w, h, 0.003]}
          position={[x, y, 0]}
          rotation={[0, 0, roll]}
          color={INK}
          finish="paintedTrim"
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
  );
}

/** A brass sprocket, its axis along +z, so it rolls when spun about z. Sizes follow the radius so the held one can be in hand units. */
function Sprocket({
  radius,
  fine,
  position,
  rotation,
}: {
  radius: number;
  fine: boolean;
  position?: Vec3;
  rotation?: Vec3;
}) {
  const teeth = 6;
  return (
    <group position={position ?? [0, 0, 0]} rotation={rotation ?? [0, 0, 0]}>
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={radius}
        height={radius * 0.5}
        segments={fine ? 14 : 8}
        color={PALETTE.brass}
        finish="brass"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.3}
        castShadow={false}
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={radius * 0.28}
        height={radius * 0.72}
        segments={8}
        color={PALETTE.brassDark}
        finish="iron"
        castShadow={false}
      />
      {fine
        ? Array.from({ length: teeth }, (_, index) => {
            const angle = (index / teeth) * Math.PI * 2;
            return (
              <Box
                key={index}
                size={[radius * 0.34, radius * 0.5, radius * 0.45]}
                position={[Math.cos(angle) * radius * 1.1, Math.sin(angle) * radius * 1.1, 0]}
                rotation={[0, 0, angle]}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            );
          })
        : null}
    </group>
  );
}

/**
 * One node: a drawer standing on its shelf, z measured from the wall face.
 * `slide` is the group the anchor pushes out to open it; `halo` lights the
 * label frame when a word has walked through; `lamp` (leaves only) is the
 * `isWord` flag on the lid.
 */
function Drawer({
  node,
  color,
  active,
  fine,
  slide,
  halo,
  lamp,
}: {
  node: Node;
  color: string;
  active: boolean;
  fine: boolean;
  slide: (group: THREE.Group | null) => void;
  halo: (group: THREE.Group | null) => void;
  lamp?: (group: THREE.Group | null) => void;
}) {
  const { w, h } = node;
  const labelY = node.letter ? h * 0.62 : h * 0.5;
  return (
    <group position={[node.x, node.shelf, 0]}>
      <group ref={slide}>
        <Box
          size={[w - 0.006, h - 0.006, DRAWER_D]}
          position={[0, h / 2, DRAWER_D / 2]}
          color={TIMBER}
          finish="timber"
        />
        <SoftBox
          size={[w, h, 0.014]}
          radius={0.006}
          position={[0, h / 2, DRAWER_D + 0.007]}
          color={shade(color, -0.3)}
          finish="paintedTrim"
        />
        <Cylinder
          position={[0, node.letter ? h * 0.26 : h * 0.22, DRAWER_D + 0.024]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.0065}
          height={0.02}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        {fine ? (
          <Sphere
            position={[0, node.letter ? h * 0.26 : h * 0.22, DRAWER_D + 0.035]}
            radius={0.009}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        {/* The lit frame is a plate behind the tile: visibility is the switch, since materials are shared. */}
        <group ref={halo} position={[0, labelY, DRAWER_D + 0.0165]} visible={false}>
          <Box
            size={[node.letter ? 0.06 : w - 0.03, node.letter ? 0.06 : 0.036, 0.005]}
            color={HALO}
            finish="ceramic"
            emissive={HALO}
            emissiveIntensity={active ? 1 : 0.55}
            castShadow={false}
            receiveShadow={false}
          />
        </group>
        {node.letter ? (
          <group position={[0, labelY, DRAWER_D + 0.022]}>
            <Box size={[0.046, 0.046, 0.006]} color={TILE} finish="ceramic" castShadow={false} />
            {fine ? (
              <group position={[0, 0, 0.0045]}>
                <Glyph letter={node.letter} />
              </group>
            ) : null}
          </group>
        ) : (
          /* The root has no letter — it is the empty prefix, so its front is a slot the part goes in by. */
          <Box
            size={[w - 0.05, 0.02, 0.008]}
            position={[0, labelY, DRAWER_D + 0.022]}
            color={PALETTE.ebony}
            finish="fabric"
            castShadow={false}
          />
        )}
        {lamp ? (
          <group position={[-w / 2 + 0.022, h, DRAWER_D - 0.03]}>
            <Cylinder
              position={[0, 0.016, 0]}
              radiusTop={0.004}
              radiusBottom={0.006}
              height={0.032}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.036, 0]}
              radiusTop={0.011}
              radiusBottom={0.008}
              height={0.01}
              segments={10}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <group ref={lamp} position={[0, 0.052, 0]} scale={0.01}>
              <Sphere
                radius={0.013}
                segments={10}
                color={color}
                finish="ceramic"
                {...glow(color, active, 1.4)}
                castShadow={false}
              />
            </group>
          </group>
        ) : null}
      </group>
    </group>
  );
}

function ShelfPlank({ shelf, fine }: { shelf: Shelf; fine: boolean }) {
  return (
    <>
      <Box
        size={[shelf.w, SHELF_T, SHELF_D]}
        position={[shelf.x, shelf.top - SHELF_T / 2, SHELF_D / 2]}
        color={PLANK}
        finish="polishedTimber"
      />
      {fine
        ? ([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.018, 0.03, SHELF_D - 0.03]}
              position={[
                shelf.x + side * (shelf.w / 2 - 0.02),
                shelf.top - SHELF_T - 0.015,
                (SHELF_D - 0.03) / 2,
              ]}
              color={shade(PLANK, -0.2)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </>
  );
}

/** The path from a parent up to the shelf its children share. */
function Rod({ shelf }: { shelf: Shelf }) {
  const parent = NODES[shelf.owner]!;
  return (
    <Strut
      from={[parent.x, nodeTop(shelf.owner), ROD_Z]}
      to={[shelf.x, shelf.top - SHELF_T, ROD_Z]}
      radius={0.008}
      color={PALETTE.brass}
      finish="brass"
    />
  );
}

function WallPanel({ fine }: { fine: boolean }) {
  const y = STAGE_TOP + WALL_H / 2;
  return (
    <>
      <Box
        size={[WALL_W, WALL_H, WALL_T]}
        position={[WALL_X, y, WALL_Z]}
        color={PLASTER}
        finish="plaster"
      />
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.03, WALL_H + 0.02, WALL_T + 0.02]}
              position={[WALL_X + side * (WALL_W / 2 - 0.015), y, WALL_Z]}
              color={PLANK}
              finish="timber"
            />
          ))}
          <Box
            size={[WALL_W + 0.02, 0.03, WALL_T + 0.02]}
            position={[WALL_X, STAGE_TOP + WALL_H + 0.015, WALL_Z]}
            color={PLANK}
            finish="timber"
          />
        </>
      ) : null}
    </>
  );
}

/** Upturned: the lid is the bottom two centimetres, the rubber feet point at the ceiling either side of his boots. */
function Toolbox({ fine }: { fine: boolean }) {
  const [w, h, d] = BOX_SIZE;
  const red = '#b8412f';
  return (
    <>
      <SoftBox
        size={[w, h - 0.02, d]}
        radius={0.012}
        position={[0, (h - 0.02) / 2 + 0.02, 0]}
        color={red}
        finish="paintedTrim"
      />
      <SoftBox
        size={[w + 0.006, 0.02, d + 0.006]}
        radius={0.006}
        position={[0, 0.01, 0]}
        color={shade(red, -0.2)}
        finish="paintedTrim"
      />
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.03, 0.028, 0.01]}
              position={[side * 0.09, 0.02, d / 2 + 0.004]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))}
          {([-1, 1] as const).map((sx) =>
            ([-1, 1] as const).map((sz) => (
              <Cylinder
                key={`${sx}${sz}`}
                position={[sx * (w / 2 - 0.028), h + 0.005, sz * (d / 2 - 0.028)]}
                radiusTop={0.012}
                height={0.01}
                segments={8}
                color="#202022"
                finish="fabric"
                castShadow={false}
              />
            )),
          )}
        </>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

/**
 * A branch that is not minted yet is flattened along z AND sunk into the
 * wall slab: flattened alone still shows its full front face, which from
 * the room reads as a drawer that is there. Nothing pokes out of the back
 * of the panel, and the scale never crosses zero.
 */
function mintBranch(group: THREE.Group | null, amount: number): void {
  if (!group) return;
  group.scale.z = Math.max(0.01, amount);
  group.position.z = -0.03 * (1 - amount);
}

export function GadgetLoftAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const token = useRef<THREE.Group>(null);
  const held = useRef<THREE.Group>(null);
  const toolbox = useRef<THREE.Group>(null);
  const leoTurn = useRef<THREE.Group>(null);
  const mintB = useRef<THREE.Group>(null);
  const mintO = useRef<THREE.Group>(null);
  const slides = useRef<Array<THREE.Group | null>>([]);
  const halos = useRef<Array<THREE.Group | null>>([]);
  const lamps = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches every drawer.
  const refs = useMemo(
    () => ({
      slide: NODES.map((_, index) => (group: THREE.Group | null) => {
        slides.current[index] = group;
      }),
      halo: NODES.map((_, index) => (group: THREE.Group | null) => {
        halos.current[index] = group;
      }),
      lamp: LEAVES.map((_, index) => (group: THREE.Group | null) => {
        lamps.current[index] = group;
      }),
    }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    // Idle reads the tableau at t = 0, so the resting pose never depends on when it mounted.
    const time = active ? clock.getElapsedTime() : 0;
    const story = active ? storyAt(time % PERIOD) : IDLE;

    if (token.current) {
      token.current.visible = story.tokenOn;
      token.current.position.set(story.token[0]!, story.token[1]!, story.token[2]!);
      token.current.rotation.z = story.spin;
    }
    if (held.current) held.current.visible = story.held;
    slides.current.forEach((group, index) => {
      if (group) group.position.z = story.open[index]! * OPEN_RUN;
    });
    halos.current.forEach((group, index) => {
      if (group) group.visible = story.lit[index]!;
    });
    mintBranch(mintB.current, story.mint[B]!);
    mintBranch(mintO.current, story.mint[O]!);
    lamps.current.forEach((group, index) => {
      if (group) group.scale.setScalar(Math.max(0.01, story.lamp[index]!));
    });

    if (leoTurn.current) leoTurn.current.rotation.y = LEO_YAW - BOX_YAW + story.face;
    // The toolbox rocks onto its front edge as he stretches for the top shelf; the tremor is the wobble.
    if (toolbox.current)
      toolbox.current.rotation.x = (0.05 + Math.sin(time * 9) * 0.006) * story.stretch;

    poseCharacter(rig, { time, breath: 0.35 });
    const hand = toFigureSpace(story.hand, LEO_AT, LEO_YAW + story.face, LEO_UNIT);
    hand[0] /= LEO_BUILD;
    hand[2] /= LEO_BUILD;
    reachFor(
      rig.leftArm,
      rig.leftForearm,
      -1,
      [
        lerp(POCKET_HAND[0]!, hand[0]!, story.up),
        lerp(POCKET_HAND[1]!, hand[1]!, story.up),
        lerp(POCKET_HAND[2]!, hand[2]!, story.up),
      ],
      lerp(-0.55, -0.05, story.up),
    );
    // Right hand: at his side, or up under the rim pushing the glasses back.
    if (rig.rightArm.current)
      rig.rightArm.current.rotation.set(
        lerp(0.12, -2.32, story.push),
        0,
        lerp(0.14, -0.48, story.push),
      );
    if (rig.rightForearm.current)
      rig.rightForearm.current.rotation.x = lerp(-0.3, -0.46, story.push);
  });

  return (
    <CityStage color={color}>
      <group rotation={[0, LOFT_YAW, 0]}>
        <WallPanel fine={fine} />
        <group position={[0, 0, WALL_FACE]}>
          <ShelfPlank shelf={SHELVES[0]!} fine={fine} />
          <ShelfPlank shelf={SHELVES[1]!} fine={fine} />
          <ShelfPlank shelf={SHELVES[2]!} fine={fine} />
          <Rod shelf={SHELVES[1]!} />
          <Rod shelf={SHELVES[2]!} />
          {[ROOT, G, E, A].map((node) => (
            <Drawer
              key={node}
              node={NODES[node]!}
              color={color}
              active={active}
              fine={fine}
              slide={refs.slide[node]!}
              halo={refs.halo[node]!}
              {...(LEAVES.includes(node) ? { lamp: refs.lamp[LEAVES.indexOf(node)]! } : {})}
            />
          ))}
          {/* The branch nobody has taken yet: drawer, shelf and rod come out of the wall together, the child after. */}
          <group ref={mintB}>
            <Drawer
              node={NODES[B]!}
              color={color}
              active={active}
              fine={fine}
              slide={refs.slide[B]!}
              halo={refs.halo[B]!}
            />
            <ShelfPlank shelf={SHELVES[3]!} fine={fine} />
            <Rod shelf={SHELVES[3]!} />
          </group>
          <group ref={mintO}>
            <Drawer
              node={NODES[O]!}
              color={color}
              active={active}
              fine={fine}
              slide={refs.slide[O]!}
              halo={refs.halo[O]!}
              lamp={refs.lamp[LEAVES.indexOf(O)]!}
            />
          </group>
          <group ref={token} visible={false}>
            <Sprocket radius={TOKEN_R} fine={fine} />
          </group>
        </group>
        <group position={BOX_AT} rotation={[0, BOX_YAW, 0]}>
          {/* Pivoted on the front-bottom edge, so a rock lifts the back edge instead of sinking the front one into the pavement. */}
          <group ref={toolbox} position={[0, 0, BOX_SIZE[2]! / 2]}>
            <group position={[0, 0, -BOX_SIZE[2]! / 2]}>
              <Toolbox fine={fine} />
              <group
                ref={leoTurn}
                position={[0, BOX_SIZE[1]!, 0]}
                rotation={[0, LEO_YAW - BOX_YAW, 0]}
              >
                <Leo
                  detail={detail}
                  color={color}
                  active={active}
                  rig={rig}
                  scale={LEO_SCALE}
                  leftHold={
                    <group ref={held}>
                      <Sprocket
                        radius={TOKEN_R / LEO_UNIT}
                        fine={fine}
                        position={[0, -0.03, 0.035]}
                        rotation={[0, Math.PI / 2, 0]}
                      />
                    </group>
                  }
                >
                  {/* The cast's rims are plain iron and the brief wants them lit, so a thinner accent ring rides the front of each. */}
                  {([-1, 1] as const).map((side) => (
                    <Ring
                      key={side}
                      position={[side * 0.047, SKELETON.head + 0.022, 0.0985]}
                      radius={0.041}
                      tube={0.0032}
                      segments={24}
                      color={color}
                      finish="ceramic"
                      castShadow={false}
                      {...glow(color, active, 1.1)}
                    />
                  ))}
                </Leo>
              </group>
            </group>
          </group>
        </group>
      </group>
    </CityStage>
  );
}
