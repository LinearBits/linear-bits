/**
 * Badger's Deep Shaft — one tunnel followed to its end before the next.
 *
 * Depth-first search as a dig. The rock behind the stage is cut away to show
 * a tunnel tree — the main shaft under the winch-room floor, two galleries off
 * it, one of which forks — and Badger goes down it head first, lamp leading,
 * the winch rope paying out behind him. The rope is the stack: it reaches
 * exactly as far as the tunnels he is still inside, and winds back onto the
 * drum as he backs out tail first to the last fork. A chamber lights as his
 * lamp comes into it, dims as it leaves, and keeps a chalk ring; a tunnel
 * mouth gets one chalk slash as he turns to take it and the second, crossing
 * it out, once he has backed all the way out — a slashed mouth is on the
 * rope, a crossed one is finished. He never jumps between galleries: every
 * move is one tunnel deeper or one tunnel back.
 *
 * The walk is not hand-keyed. `buildWalk` runs the actual search over `NODES`
 * at module load, so the schedule IS a depth-first traversal, and every
 * position is a pure function of one clock time inside `PERIOD` — the resting
 * tableau is a fixed instant on the same timeline.
 */

import { useMemo, useRef, type ComponentProps, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Badger } from '../cast/creatures';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Ring, STAGE_TOP, Strut, glow } from '../shared';

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

type BadgerHandles = NonNullable<ComponentProps<typeof Badger>['handles']>;

/* ------------------------------------------------------------------ *
 * The rock and the tree
 * ------------------------------------------------------------------ */

/**
 * The cut plane: the rock's front face. Everything on it is layered in z —
 * tunnel grooves, then chalk and the ladder, then the rope, then Badger's back
 * — so nothing painted on the face cuts through his fur as he slides past.
 */
const FACE_Z = -0.12;
const CHALK_Z = FACE_Z + 0.014;
const LADDER_Z = FACE_Z + 0.014;
const ROPE_Z = FACE_Z + 0.034;
const SLAB_TOP = 0.94;
const FLOOR_Y = 0.95;
/** Half the width of the hole in the winch-room floor; his paws pass through it on the way down. */
const HOLE_HALF = 0.2;

const ROCK = '#5a4638';
const TUNNEL = '#1c1714';
const CHAMBER = '#120f0d';
const TIMBER = PALETTE.oak;
const HEMP = '#d2b47c';

type Node = { x: number; y: number; parent: number | null };

/**
 * Chambers on the face, root first. Children come in index order, which is
 * the order the search takes them: down the main shaft to the fork, the west
 * gallery to its dead end, then the east gallery and each of its two forks.
 * Every fork sits low enough that his hind legs, swinging round the lamp as
 * he turns, stay under the winch-room floor.
 */
const NODES: readonly Node[] = [
  { x: 0, y: 0.85, parent: null },
  { x: 0, y: 0.44, parent: 0 },
  { x: -0.4, y: 0.22, parent: 1 },
  { x: 0.28, y: 0.44, parent: 1 },
  { x: 0.15, y: 0.2, parent: 3 },
  { x: 0.45, y: 0.21, parent: 3 },
];

const CHILDREN: readonly (readonly number[])[] = NODES.map((_, node) =>
  NODES.flatMap((candidate, index) => (candidate.parent === node ? [index] : [])),
);

type Tunnel = {
  from: number;
  to: number;
  length: number;
  /** rotation.z that lays a figure's +y along the tunnel, parent → child. */
  heading: number;
  /** rotation.z that lays a box's +x along the tunnel. */
  angle: number;
};

/** Tunnel i joins node i + 1 to its parent. */
const TUNNELS: readonly Tunnel[] = NODES.slice(1).map((node, index) => {
  const from = node.parent ?? 0;
  const dx = node.x - NODES[from]!.x;
  const dy = node.y - NODES[from]!.y;
  return {
    from,
    to: index + 1,
    length: Math.hypot(dx, dy),
    heading: Math.atan2(-dx, dy),
    angle: Math.atan2(dy, dx),
  };
});

/* ------------------------------------------------------------------ *
 * Badger
 * ------------------------------------------------------------------ */

const BADGER_SCALE = 0.85;
/** Authored height of the lamp on his hat — the point that sits ON a chamber. */
const LAMP_Y = 0.52;
/** His back just proud of the ladder and the chalk on the face. */
const BADGER_Z = LADDER_Z + 0.01 + 0.119 * BADGER_SCALE;

/* ------------------------------------------------------------------ *
 * The winch
 * ------------------------------------------------------------------ */

const DRUM_Y = 1.2;
const DRUM_Z = -0.18;
const DRUM_RADIUS = 0.05;

/* ------------------------------------------------------------------ *
 * The walk, in seconds
 * ------------------------------------------------------------------ */

const DIG_SPEED = 0.5;
const BACK_SPEED = 0.85;
const START_REST = 0.7;
const TURN_REST = 0.45;
const DEAD_END_REST = 0.6;
const RESET_REST = 1.5;
/** The resting tableau: lamp in the shaft mouth, the first tunnel chalked, nothing on the rope yet. */
const IDLE_TIME = 0.3;

type Leg = {
  kind: 'leg';
  start: number;
  end: number;
  tunnel: number;
  forward: boolean;
  /** Tunnels fully on the rope when the segment starts. */
  onStack: readonly boolean[];
};
type Rest = {
  kind: 'rest';
  start: number;
  end: number;
  node: number;
  from: number;
  /** Shortest turn from `from` to the heading he leaves with. */
  turn: number;
  deadEnd: boolean;
  onStack: readonly boolean[];
};
type Segment = Leg | Rest;

type Walk = {
  segments: readonly Segment[];
  arriveAt: readonly number[];
  /** When each tunnel gets its slash: as he turns to take it. */
  markAt: readonly number[];
  /** When each tunnel gets crossed out: as he finishes backing out of it. */
  doneAt: readonly number[];
  resetAt: number;
  period: number;
};

const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function buildWalk(): Walk {
  const segments: Segment[] = [];
  const arriveAt = NODES.map(() => 0);
  const markAt = TUNNELS.map(() => 0);
  const doneAt = TUNNELS.map(() => 0);
  const stack = TUNNELS.map(() => false);
  let time = 0;
  let heading = TUNNELS[0]!.heading;

  const rest = (node: number, to: number, duration: number, deadEnd = false) => {
    segments.push({
      kind: 'rest',
      start: time,
      end: time + duration,
      node,
      from: heading,
      turn: wrapAngle(to - heading),
      deadEnd,
      onStack: [...stack],
    });
    time += duration;
    heading = to;
  };
  const leg = (tunnel: number, forward: boolean) => {
    const duration = TUNNELS[tunnel]!.length / (forward ? DIG_SPEED : BACK_SPEED);
    segments.push({
      kind: 'leg',
      start: time,
      end: time + duration,
      tunnel,
      forward,
      onStack: [...stack],
    });
    time += duration;
  };
  // The search itself. A tunnel is on the rope from the moment he takes it to
  // the moment he has backed all the way out of it.
  const dig = (node: number, via: number | null) => {
    arriveAt[node] = time;
    const children = CHILDREN[node]!;
    if (children.length === 0) {
      rest(node, heading, DEAD_END_REST, true);
      return;
    }
    children.forEach((child, index) => {
      const tunnel = child - 1;
      markAt[tunnel] = time;
      rest(node, TUNNELS[tunnel]!.heading, node === 0 && index === 0 ? START_REST : TURN_REST);
      leg(tunnel, true);
      stack[tunnel] = true;
      dig(child, tunnel);
      stack[tunnel] = false;
      leg(tunnel, false);
      doneAt[tunnel] = time;
    });
    // Back at a fork with nothing left: line up with the tunnel he came in by, then back out of it.
    if (via !== null) rest(node, TUNNELS[via]!.heading, TURN_REST);
  };

  dig(0, null);
  const resetAt = time;
  rest(0, TUNNELS[0]!.heading, RESET_REST);
  return { segments, arriveAt, markAt, doneAt, resetAt, period: time };
}

const WALK = buildWalk();

function segmentAt(t: number): Segment {
  for (const segment of WALK.segments) if (t < segment.end) return segment;
  return WALK.segments[WALK.segments.length - 1]!;
}

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** The cut-away rock: one slab, with two darker strata up close. */
function RockFace({ fine }: { fine: boolean }) {
  return (
    <group>
      <SoftBox
        size={[1.12, SLAB_TOP - STAGE_TOP, 0.18]}
        radius={0.02}
        position={[0, (SLAB_TOP + STAGE_TOP) / 2, FACE_Z - 0.09]}
        color={ROCK}
        finish="stone"
      />
      {fine
        ? [0.3, 0.62].map((y) => (
            <Box
              key={y}
              size={[1.12, 0.045, 0.004]}
              position={[0, y, FACE_Z + 0.002]}
              color={shade(ROCK, -0.14)}
              finish="stone"
              castShadow={false}
              receiveShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** A dark groove along the face between two chambers. */
function TunnelCut({ tunnel }: { tunnel: Tunnel }) {
  const a = NODES[tunnel.from]!;
  const b = NODES[tunnel.to]!;
  return (
    <Box
      size={[tunnel.length, 0.13, 0.012]}
      position={[(a.x + b.x) / 2, (a.y + b.y) / 2, FACE_Z + 0.006]}
      rotation={[0, 0, tunnel.angle]}
      color={TUNNEL}
      finish="fabric"
      castShadow={false}
    />
  );
}

/** The chalk mark on a tunnel mouth, a hand's length in from the fork. */
function tickAt(tunnel: Tunnel): Vec3 {
  const from = NODES[tunnel.from]!;
  return [from.x + Math.cos(tunnel.angle) * 0.16, from.y + Math.sin(tunnel.angle) * 0.16, CHALK_Z];
}

/** The plank floor over the shaft, its square hole, and the winch A-frame that pays the rope down it. */
function WinchRoom({ fine, drum }: { fine: boolean; drum: RefObject<THREE.Group | null> }) {
  const post = shade(TIMBER, -0.2);
  const plank = 0.56 - HOLE_HALF;
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[plank, 0.03, 0.3]}
          position={[side * (HOLE_HALF + plank / 2), FLOOR_Y, -0.15]}
          color={TIMBER}
          finish="timber"
        />
      ))}
      {fine ? (
        <Box
          size={[HOLE_HALF * 2, 0.03, 0.05]}
          position={[0, FLOOR_Y, -0.275]}
          color={shade(TIMBER, -0.1)}
          finish="timber"
        />
      ) : null}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Strut
            from={[side * 0.24, FLOOR_Y + 0.015, -0.06]}
            to={[side * 0.22, DRUM_Y, DRUM_Z]}
            radius={0.012}
            color={post}
            finish="timber"
            castShadow
          />
          <Strut
            from={[side * 0.24, FLOOR_Y + 0.015, -0.3]}
            to={[side * 0.22, DRUM_Y, DRUM_Z]}
            radius={0.012}
            color={post}
            finish="timber"
            castShadow
          />
        </group>
      ))}
      <Cylinder
        position={[0, DRUM_Y, DRUM_Z]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.01}
        height={0.5}
        segments={8}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <group ref={drum} position={[0, DRUM_Y, DRUM_Z]}>
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={DRUM_RADIUS}
          height={0.2}
          segments={14}
          color={PALETTE.walnut}
          finish="timber"
        />
        {([-1, 1] as const).map((side) => (
          <Cylinder
            key={side}
            position={[side * 0.105, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.066}
            height={0.01}
            segments={16}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        ))}
        {fine ? (
          <>
            <Box
              size={[0.012, 0.085, 0.012]}
              position={[0.118, 0.04, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.14, 0.08, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.008}
              height={0.036}
              segments={8}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          </>
        ) : null}
      </group>
    </group>
  );
}

/** The timber ladder dropping from the floor hole into the shaft mouth. */
function Ladder({ fine }: { fine: boolean }) {
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <Strut
          key={side}
          from={[side * 0.06, SLAB_TOP, LADDER_Z]}
          to={[side * 0.06, 0.7, LADDER_Z]}
          radius={0.007}
          color={shade(TIMBER, -0.1)}
          finish="timber"
        />
      ))}
      {fine
        ? [0.76, 0.84].map((y) => (
            <Strut
              key={y}
              from={[-0.06, y, LADDER_Z]}
              to={[0.06, y, LADDER_Z]}
              radius={0.005}
              color={TIMBER}
              finish="timber"
            />
          ))
        : null}
    </group>
  );
}

/** Spoil at the foot of the face — what a dig leaves on the pavement. */
function Spoil() {
  return (
    <group>
      {[0, 1, 2].map((index) => {
        const radius = seededRange('badger-spoil', index + 20, 0.03, 0.05);
        return (
          <Sphere
            key={index}
            position={[
              seededRange('badger-spoil', index, -0.42, 0.42),
              STAGE_TOP + radius * 0.55,
              seededRange('badger-spoil', index + 10, 0.22, 0.42),
            ]}
            radius={radius}
            segments={8}
            color={shade(ROCK, -0.05)}
            finish="stone"
          />
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function BadgerShaftAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const mover = useRef<THREE.Group>(null);
  const drum = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group | null>(null);
  const pick = useRef<THREE.Group | null>(null);
  const arms = useRef<Array<THREE.Group | null>>([]);
  const lit = useRef<Array<THREE.Group | null>>([]);
  const rings = useRef<Array<THREE.Group | null>>([]);
  const ticks = useRef<Array<THREE.Group | null>>([]);
  const crosses = useRef<Array<THREE.Group | null>>([]);
  const ropes = useRef<Array<THREE.Group | null>>([]);

  // Stable callbacks, or every render detaches and re-attaches every joint and chamber.
  const handles = useMemo<BadgerHandles>(
    () => ({
      head: (node) => {
        head.current = node;
      },
      arms: [
        (node) => {
          arms.current[0] = node;
        },
        (node) => {
          arms.current[1] = node;
        },
      ],
      pick: (node) => {
        pick.current = node;
      },
    }),
    [],
  );
  const litRefs = useMemo(
    () =>
      NODES.map((_, index) => (node: THREE.Group | null) => {
        lit.current[index] = node;
      }),
    [],
  );
  const ringRefs = useMemo(
    () =>
      NODES.map((_, index) => (node: THREE.Group | null) => {
        rings.current[index] = node;
      }),
    [],
  );
  const tickRefs = useMemo(
    () =>
      TUNNELS.map((_, index) => (node: THREE.Group | null) => {
        ticks.current[index] = node;
      }),
    [],
  );
  const crossRefs = useMemo(
    () =>
      TUNNELS.map((_, index) => (node: THREE.Group | null) => {
        crosses.current[index] = node;
      }),
    [],
  );
  const ropeRefs = useMemo(
    () =>
      TUNNELS.map((_, index) => (node: THREE.Group | null) => {
        ropes.current[index] = node;
      }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    // The resting pose is a fixed instant on the same timeline, never the
    // clock — otherwise the tableau depends on when the effect happened to run.
    const t = active ? clock.getElapsedTime() % WALK.period : IDLE_TIME;
    const segment = segmentAt(t);
    const raw = THREE.MathUtils.clamp((t - segment.start) / (segment.end - segment.start), 0, 1);
    const p = smooth(raw, 0, 1);
    // How fast he is sliding right now — zero at both ends of a leg, so he
    // stops digging as the lamp reaches the chamber instead of chopping air.
    const speed = 4 * raw * (1 - raw);

    let x: number;
    let y: number;
    let heading: number;
    let digging = 0;
    let backing = 0;
    if (segment.kind === 'leg') {
      const tunnel = TUNNELS[segment.tunnel]!;
      const a = NODES[segment.forward ? tunnel.from : tunnel.to]!;
      const b = NODES[segment.forward ? tunnel.to : tunnel.from]!;
      x = lerp(a.x, b.x, p);
      y = lerp(a.y, b.y, p);
      heading = tunnel.heading;
      digging = segment.forward ? speed : 0;
      backing = segment.forward ? 0 : speed;
    } else {
      const node = NODES[segment.node]!;
      x = node.x;
      y = node.y;
      heading = segment.from + segment.turn * p;
    }

    // Body: lamp on the chamber, spine along the tunnel, a wriggle while he slides.
    const sliding = digging + backing;
    if (mover.current) {
      mover.current.position.set(x, y, BADGER_Z);
      mover.current.rotation.set(0, 0, heading + Math.sin(t * 9) * 0.05 * sliding);
    }
    // Pick strokes going in, paws tucked coming back, a head shake at a dead end.
    const stroke = Math.sin(t * 16);
    if (pick.current) pick.current.rotation.x = 0.7 + stroke * 0.5 * digging;
    arms.current.forEach((arm, index) => {
      if (!arm) return;
      const phase = index === 0 ? -stroke : stroke;
      arm.rotation.x = (-0.3 + phase * 0.35) * digging + 0.45 * backing;
    });
    if (head.current) {
      const shake =
        segment.kind === 'rest' && segment.deadEnd
          ? Math.sin((t - segment.start) * 14) * 0.3 * (1 - smooth(raw, 0.3, 0.6))
          : 0;
      head.current.rotation.set(-0.22 * digging + 0.15 * backing, shake, 0);
    }

    // The rope: every tunnel on the stack at full length, the one he is in at
    // his progress along it, and the drum turned by the total paid out.
    let paid = 0;
    ropes.current.forEach((rope, index) => {
      let extent = segment.onStack[index]! ? 1 : 0;
      if (segment.kind === 'leg' && segment.tunnel === index) extent = segment.forward ? p : 1 - p;
      const length = TUNNELS[index]!.length * extent;
      paid += length;
      if (!rope) return;
      // Never all the way to zero: a zero scale has a zero determinant, which
      // the batcher and the mirror test both read as a flipped mesh.
      rope.scale.y = Math.max(0.001, length);
      rope.visible = length > 0.004;
    });
    if (drum.current) drum.current.rotation.x = paid / DRUM_RADIUS;

    // Lamp light on a chamber: full while he rests in it, and it comes up over
    // the last third of the tunnel in and goes down over the first third out —
    // the light arrives and leaves with him rather than snapping.
    lit.current.forEach((disc, index) => {
      if (!disc) return;
      let presence = 0;
      if (segment.kind === 'rest') presence = segment.node === index ? 1 : 0;
      else {
        const tunnel = TUNNELS[segment.tunnel]!;
        const leaving = segment.forward ? tunnel.from : tunnel.to;
        const arriving = segment.forward ? tunnel.to : tunnel.from;
        if (index === leaving) presence = 1 - smooth(raw, 0, 0.35);
        else if (index === arriving) presence = smooth(raw, 0.65, 1);
      }
      disc.scale.setScalar(Math.max(0.02, presence));
      disc.visible = presence > 0.03;
    });

    // Chalk: a chamber is ringed the moment he arrives; a tunnel mouth is
    // slashed the moment he turns to it and crossed out the moment he has
    // backed clear of it; every mark rubs out during the reset rest.
    const fade = smooth(t, WALK.resetAt + 0.35, WALK.resetAt + 0.95);
    const draw = (mark: THREE.Group | null, at: number) => {
      if (!mark) return;
      const grow = smooth(t, at, at + 0.25) * (1 - fade);
      mark.scale.setScalar(Math.max(0.02, grow));
      mark.visible = grow > 0.03;
    };
    rings.current.forEach((ring, index) => draw(ring, WALK.arriveAt[index]!));
    ticks.current.forEach((tick, index) => draw(tick, WALK.markAt[index]!));
    crosses.current.forEach((cross, index) => draw(cross, WALK.doneAt[index]!));
  });

  return (
    <CityStage color={color}>
      <RockFace fine={fine} />
      <WinchRoom fine={fine} drum={drum} />
      <Ladder fine={fine} />

      {TUNNELS.map((tunnel, index) => (
        <TunnelCut key={index} tunnel={tunnel} />
      ))}
      {NODES.map((node, index) => (
        <group key={index} position={[node.x, node.y, 0]}>
          <Cylinder
            position={[0, 0, FACE_Z + 0.007]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.1}
            height={0.014}
            segments={20}
            color={CHAMBER}
            finish="fabric"
            castShadow={false}
          />
          <group ref={ringRefs[index]!} position={[0, 0, CHALK_Z]} visible={index === 0}>
            <Ring
              radius={0.108}
              tube={0.007}
              color={color}
              finish="ceramic"
              segments={24}
              castShadow={false}
              {...glow(color, active, 0.5)}
            />
          </group>
          {/* The lamp in the chamber: the one bright thing at rest, and where he is when active. */}
          <group ref={litRefs[index]!} position={[0, 0, CHALK_Z]} visible={index === 0}>
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.078}
              height={0.006}
              segments={20}
              color={color}
              finish="ceramic"
              emissive={color}
              emissiveIntensity={active ? 1.3 : 0.6}
              castShadow={false}
            />
          </group>
        </group>
      ))}
      {/* Two chalk strokes per mouth: the slash goes on as he takes the tunnel, the cross-stroke when he is done with it. */}
      {TUNNELS.map((tunnel, index) => (
        <group key={index} position={tickAt(tunnel)} rotation={[0, 0, tunnel.angle]}>
          <group ref={tickRefs[index]!} rotation={[0, 0, Math.PI / 4]} visible={index === 0}>
            <Box
              size={[0.026, 0.15, 0.006]}
              color={color}
              finish="ceramic"
              castShadow={false}
              {...glow(color, active, 0.5)}
            />
          </group>
          <group
            ref={crossRefs[index]!}
            rotation={[0, 0, -Math.PI / 4]}
            visible={false}
            scale={0.02}
          >
            <Box
              size={[0.026, 0.15, 0.006]}
              color={color}
              finish="ceramic"
              castShadow={false}
              {...glow(color, active, 0.5)}
            />
          </group>
        </group>
      ))}

      {/* The stack, made of rope: one run per tunnel, grown from its fork end. */}
      {TUNNELS.map((tunnel, index) => (
        <group
          key={index}
          ref={ropeRefs[index]!}
          position={[NODES[tunnel.from]!.x, NODES[tunnel.from]!.y, ROPE_Z]}
          rotation={[0, 0, tunnel.heading]}
          scale={[1, 0.001, 1]}
          visible={false}
        >
          <Cylinder
            position={[0, 0.5, 0]}
            radiusTop={0.011}
            height={1}
            segments={6}
            color={HEMP}
            finish="fabric"
            castShadow={false}
            receiveShadow={false}
          />
        </group>
      ))}
      <Strut
        from={[0, DRUM_Y - DRUM_RADIUS, DRUM_Z]}
        to={[0, NODES[0]!.y, ROPE_Z]}
        radius={0.009}
        color={HEMP}
        finish="fabric"
      />
      {fine ? <Spoil /> : null}

      <group
        ref={mover}
        position={[NODES[0]!.x, NODES[0]!.y, BADGER_Z]}
        rotation={[0, 0, TUNNELS[0]!.heading]}
      >
        <Badger
          position={[0, -LAMP_Y * BADGER_SCALE, 0]}
          scale={BADGER_SCALE}
          detail={detail}
          color={color}
          active={active}
          handles={handles}
        />
      </group>
    </CityStage>
  );
}
