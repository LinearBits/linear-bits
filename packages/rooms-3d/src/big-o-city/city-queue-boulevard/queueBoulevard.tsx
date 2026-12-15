/**
 * Queue Boulevard — Gigabyte eats the bugs one whole ring at a time.
 *
 * Breadth-first search as a meal. Ten bug-houses stand on two painted rings
 * round the lizard, joined to him and to each other by kerb lines — that is
 * the graph — and the short conveyor at his feet is the queue: the four
 * inner-ring bugs already wait on it in the resting tableau. The inner ring
 * lights ring-wide at once, and every crunch takes the FRONT token off the
 * belt while the eaten house's outer neighbours hop from their doorsteps onto
 * the BACK. Only when the inner ring is gone does the outer ring light, and
 * nothing joins behind the outer bugs because there is no third ring.
 *
 * The bead on a house's dome is the seen-stamp, and it lights the moment the
 * house's token joins the line — not when the house is eaten. That is the
 * copy's pitfall made visible: the four inner houses already wear theirs in
 * the resting tableau, because their tokens are already queued.
 *
 * Every position is a pure function of one clock time inside `PERIOD`, so the
 * meal reads the same at any instant and the resting pose is just a fixed
 * time on the same timeline.
 */

import { useMemo, useRef, type ComponentProps } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../../shared/primitives';
import { unitTorus } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Gigabyte } from '../cast/creatures';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Ring, STAGE_TOP, glow, hold } from '../shared';

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

type GigabyteHandles = NonNullable<ComponentProps<typeof Gigabyte>['handles']>;

/* ------------------------------------------------------------------ *
 * The block
 * ------------------------------------------------------------------ */

const GIGA_SCALE = 0.85;
const INNER_RADIUS = 0.34;
const OUTER_RADIUS = 0.49;

/** Where a token lands when he eats it: the front of the jaw, in stage space, before he turns. */
const MOUTH: Vec3 = [0, STAGE_TOP + 0.44 * GIGA_SCALE, 0.145 * GIGA_SCALE];

const deg = (degrees: number) => (degrees * Math.PI) / 180;

type House = { ring: 0 | 1; angle: number; parent: number | null };

/**
 * Every house in eating order; rank r is also its token's place in the queue.
 * The tail reaches 0.34 m behind him, so no inner house sits straight back,
 * and the outer ring leaves the front arc clear for the conveyor.
 */
const HOUSES: readonly House[] = [
  { ring: 0, angle: deg(58), parent: null },
  { ring: 0, angle: deg(125), parent: null },
  { ring: 0, angle: deg(-125), parent: null },
  { ring: 0, angle: deg(-58), parent: null },
  { ring: 1, angle: deg(50), parent: 0 },
  { ring: 1, angle: deg(95), parent: 0 },
  { ring: 1, angle: deg(140), parent: 1 },
  { ring: 1, angle: deg(-140), parent: 2 },
  { ring: 1, angle: deg(-95), parent: 3 },
  { ring: 1, angle: deg(-50), parent: 3 },
];

const HOUSE_AT: readonly Vec3[] = HOUSES.map(({ ring, angle }) => {
  const radius = ring === 0 ? INNER_RADIUS : OUTER_RADIUS;
  return [Math.sin(angle) * radius, STAGE_TOP, Math.cos(angle) * radius];
});

/** He swivels toward the house he is on — a glance, clamped so the tail clears the ring behind him. */
const TURN_AT: readonly number[] = HOUSES.map(({ angle }) =>
  THREE.MathUtils.clamp(angle * 0.4, -0.5, 0.5),
);

/** Where each house's kerb line starts — the centre for the inner ring, the parent's door for the outer. */
const KERB_FROM: readonly Vec3[] = HOUSES.map(({ parent }) =>
  parent === null ? [0, STAGE_TOP, 0] : HOUSE_AT[parent]!,
);

/** The doorstep, where a house's token sets off from when it is discovered: just inside the door, at belt height. */
const DOOR_AT: readonly Vec3[] = HOUSES.map(({ ring }, rank) => {
  const radius = ring === 0 ? INNER_RADIUS : OUTER_RADIUS;
  const inset = (radius - 0.055) / radius;
  return [HOUSE_AT[rank]![0]! * inset, STAGE_TOP + 0.05, HOUSE_AT[rank]![2]! * inset];
});

type Tally = { position: Vec3; rotationY: number };

/**
 * The distance stencils: one bar across the kerb line before an inner house,
 * two before an outer one — the road's 1 1 1 1 and 2 2 2 2 2 2. Laid on the
 * approach to each door so the number sits with the house it counts.
 */
const TALLIES: readonly Tally[] = HOUSES.flatMap(({ ring }, rank) => {
  const from = KERB_FROM[rank]!;
  const to = HOUSE_AT[rank]!;
  const dx = to[0]! - from[0]!;
  const dz = to[2]! - from[2]!;
  const length = Math.hypot(dx, dz);
  const rotationY = Math.atan2(dx, dz);
  return Array.from({ length: ring + 1 }, (_, bar) => {
    const along = (length - 0.075 - bar * 0.018) / length;
    return {
      position: [from[0]! + dx * along, STAGE_TOP + 0.0035, from[2]! + dz * along] as Vec3,
      rotationY,
    };
  });
});

const RING_COLOR = ['#f7cfa8', '#b9d4f5'] as const;

/* ------------------------------------------------------------------ *
 * The timeline, in seconds
 * ------------------------------------------------------------------ */

const PERIOD = 10.4;
/** The resting tableau is this instant: rings unlit, inner ring queued, jaw shut. */
const IDLE_TIME = 0.05;
const RING_LIT_AT = [0.4, 4.05] as const;
const RING_DARK_AT = [3.65, 8.75] as const;
const CRUNCH_GAP = 0.75;
const CRUNCH_AT: readonly number[] = HOUSES.map((house, rank) =>
  house.ring === 0 ? 0.95 + rank * CRUNCH_GAP : 4.55 + (rank - 4) * CRUNCH_GAP,
);
const SLIDE = 0.35;
/** How long a discovered token takes to hop from its doorstep to the back of the belt. */
const HOP = 0.45;
const SIT_BACK_AT = 8.7;
const RESET_AT = 9.7;

const BELT_FRONT = 0.16;
const BELT_BACK = 0.51;
const BELT_TOP = STAGE_TOP + 0.05;
const SLOT_Z0 = 0.2;
const SLOT_PITCH = 0.053;

/** `values[0]` until the first time, then each step eased in over `width` before its time. */
function stepBlend(
  t: number,
  times: readonly number[],
  values: readonly number[],
  width: number,
): number {
  let value = values[0]!;
  for (let index = 0; index < times.length; index += 1) {
    value +=
      (values[index + 1]! - values[index]!) * smooth(t, times[index]! - width, times[index]!);
  }
  return value;
}

const TURN_TIMES = [...CRUNCH_AT.map((c) => c - 0.45), SIT_BACK_AT];
const TURN_VALUES = [0, ...TURN_AT, 0];

/** Per-ring lift scratch, written whole every frame — hoisted so the callback allocates nothing. */
const LIFT = [0, 0];

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

const ANTENNA = '#4a4340';
const BUG = '#4b3f66';

/** A domed box with two antennae; its door faces the centre of the block, and the seen-stamp bead rides the dome. */
function BugHouse({
  ring,
  fine,
  color,
  stamp,
}: {
  ring: 0 | 1;
  fine: boolean;
  color: string;
  stamp: (node: THREE.Group | null) => void;
}) {
  const body = RING_COLOR[ring]!;
  const dome = shade(body, -0.16);
  return (
    <group>
      <SoftBox
        size={[0.075, 0.06, 0.07]}
        radius={0.012}
        position={[0, 0.03, 0]}
        color={body}
        finish="paintedTrim"
      />
      <Sphere
        position={[0, 0.06, 0]}
        radius={0.04}
        scale={[0.95, 0.65, 0.9]}
        segments={12}
        color={dome}
        finish="ceramic"
      />
      <group ref={stamp} position={[0, 0.088, 0]} visible={false}>
        <Sphere
          radius={0.0105}
          segments={10}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1.05}
          castShadow={false}
        />
      </group>
      {([-1, 1] as const).map((side) => (
        <Cylinder
          key={side}
          position={[side * 0.016, 0.1, 0]}
          rotation={[0, 0, -side * 0.42]}
          radiusTop={0.002}
          radiusBottom={0.0032}
          height={0.04}
          segments={6}
          color={ANTENNA}
          finish="paintedTrim"
          castShadow={false}
        />
      ))}
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.024, 0.118, 0]}
              radius={0.007}
              segments={8}
              color={ANTENNA}
              finish="ceramic"
              castShadow={false}
            />
          ))}
          <Box
            size={[0.022, 0.034, 0.005]}
            position={[0, 0.017, 0.036]}
            color={shade(body, -0.38)}
            finish="paintedTrim"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** A bug on a puck, painted the colour of the house it stands for. */
function BugToken({ ring, fine }: { ring: 0 | 1; fine: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={0.022}
        height={0.012}
        segments={12}
        color={RING_COLOR[ring]!}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, 0.022, -0.002]}
        radius={0.014}
        scale={[1, 0.7, 1.2]}
        segments={10}
        color={BUG}
        finish="ceramic"
        castShadow={false}
      />
      {fine ? (
        <Sphere
          position={[0, 0.026, 0.017]}
          radius={0.008}
          segments={8}
          color={shade(BUG, 0.12)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** The queue: a short belt pointing at his feet, its front slot ringed in the accent. */
function Conveyor({ color, active }: { color: string; active: boolean }) {
  const length = BELT_BACK - BELT_FRONT;
  const centre = (BELT_BACK + BELT_FRONT) / 2;
  return (
    <group>
      <SoftBox
        size={[0.11, 0.045, length]}
        radius={0.01}
        position={[0, STAGE_TOP + 0.0225, centre]}
        color="#6f7672"
        finish="iron"
      />
      <Box
        size={[0.09, 0.006, length - 0.02]}
        position={[0, BELT_TOP - 0.003, centre]}
        color="#2f3432"
        finish="fabric"
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.012, 0.022, length]}
          position={[side * 0.055, BELT_TOP - 0.006, centre]}
          color={PALETTE.iron}
          finish="iron"
        />
      ))}
      {[BELT_FRONT, BELT_BACK].map((z) => (
        <Cylinder
          key={z}
          position={[0, STAGE_TOP + 0.025, z]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.02}
          height={0.1}
          segments={10}
          color={PALETTE.steel}
          finish="iron"
        />
      ))}
      <Ring
        position={[0, BELT_TOP + 0.002, SLOT_Z0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.031}
        tube={0.005}
        color={color}
        finish="ceramic"
        segments={20}
        castShadow={false}
        {...glow(color, active, 1.1)}
      />
    </group>
  );
}

const ROAD_PAINT = shade(PALETTE.stoneLight, -0.08);

/** A painted kerb line between two points on the pavement. */
function KerbLine({ from, to }: { from: Vec3; to: Vec3 }) {
  const dx = to[0]! - from[0]!;
  const dz = to[2]! - from[2]!;
  return (
    <Box
      size={[0.012, 0.003, Math.hypot(dx, dz)]}
      position={[(from[0]! + to[0]!) / 2, STAGE_TOP + 0.0025, (from[2]! + to[2]!) / 2]}
      rotation={[0, Math.atan2(dx, dz), 0]}
      color={ROAD_PAINT}
      finish="paintedTrim"
      castShadow={false}
    />
  );
}

/** One stencilled bar across a kerb line. */
function TallyBar({ position, rotationY }: Tally) {
  return (
    <Box
      size={[0.03, 0.003, 0.007]}
      position={position}
      rotation={[0, rotationY, 0]}
      color={shade(ROAD_PAINT, -0.14)}
      finish="paintedTrim"
      castShadow={false}
    />
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function QueueBoulevardAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const lizard = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Group | null>(null);
  const tail = useRef<THREE.Group | null>(null);
  const arms = useRef<Array<THREE.Group | null>>([]);
  const houses = useRef<Array<THREE.Group | null>>([]);
  const stamps = useRef<Array<THREE.Group | null>>([]);
  const tokens = useRef<Array<THREE.Group | null>>([]);
  const litRings = useRef<Array<THREE.Mesh | null>>([]);

  // Stable callbacks, or every render detaches and re-attaches every joint and house.
  const handles = useMemo<GigabyteHandles>(
    () => ({
      jaw: (node) => {
        jaw.current = node;
      },
      tail: (node) => {
        tail.current = node;
      },
      arms: [
        (node) => {
          arms.current[0] = node;
        },
        (node) => {
          arms.current[1] = node;
        },
      ],
    }),
    [],
  );
  const houseRefs = useMemo(
    () =>
      HOUSES.map((_, index) => (node: THREE.Group | null) => {
        houses.current[index] = node;
      }),
    [],
  );
  const stampRefs = useMemo(
    () =>
      HOUSES.map((_, index) => (node: THREE.Group | null) => {
        stamps.current[index] = node;
      }),
    [],
  );
  const tokenRefs = useMemo(
    () =>
      HOUSES.map((_, index) => (node: THREE.Group | null) => {
        tokens.current[index] = node;
      }),
    [],
  );
  const litRingRefs = useMemo(
    () =>
      [0, 1].map((index) => (node: THREE.Mesh | null) => {
        litRings.current[index] = node;
      }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    // The resting pose is a fixed instant on the same timeline, never the
    // clock — otherwise the tableau depends on when the effect happened to run.
    const t = active ? clock.getElapsedTime() % PERIOD : IDLE_TIME;

    // The current ring lights all at once, and its houses step up together.
    for (let ring = 0; ring < 2; ring += 1) {
      LIFT[ring] = hold(
        t,
        RING_LIT_AT[ring]!,
        RING_LIT_AT[ring]! + 0.3,
        RING_DARK_AT[ring]!,
        RING_DARK_AT[ring]! + 0.3,
      );
      const lit = litRings.current[ring]!;
      if (lit) lit.visible = LIFT[ring]! > 0.5;
    }

    const regrow = t >= RESET_AT ? smooth(t, RESET_AT, RESET_AT + 0.4) : 0;
    houses.current.forEach((house, rank) => {
      if (!house) return;
      const eaten =
        t >= RESET_AT ? 1 - regrow : smooth(t, CRUNCH_AT[rank]!, CRUNCH_AT[rank]! + 0.35);
      // Never all the way to zero: a zero scale has a zero determinant, which
      // the batcher and the mirror test both read as a flipped mesh.
      const size = Math.max(0.02, 1 - 0.98 * eaten);
      house.scale.setScalar(size);
      house.visible = size > 0.04;
      house.position.y = HOUSE_AT[rank]![1]! + 0.014 * LIFT[HOUSES[rank]!.ring]!;
    });

    // Gigabyte: a roar as each ring lights, a swivel toward the house he is
    // on, a snap as its token arrives, and a lean back when the block is clear.
    let roar = 0;
    for (const at of RING_LIT_AT)
      roar = Math.max(roar, hold(t, at - 0.1, at + 0.15, at + 0.35, at + 0.6));
    let snap = 0;
    let grab = 0;
    let chew = 0;
    for (const c of CRUNCH_AT) {
      snap = Math.max(snap, hold(t, c - 0.32, c - 0.08, c - 0.04, c + 0.08));
      grab = Math.max(grab, hold(t, c - 0.35, c - 0.12, c + 0.02, c + 0.3));
      if (t >= c + 0.08)
        chew = Math.max(
          chew,
          (1 - smooth(t, c + 0.36, c + 0.5)) *
            (0.5 - 0.5 * Math.cos(((t - c - 0.08) * Math.PI * 2) / 0.19)),
        );
    }
    const sit = hold(t, SIT_BACK_AT, SIT_BACK_AT + 0.4, RESET_AT, RESET_AT + 0.4);
    const turn = stepBlend(t, TURN_TIMES, TURN_VALUES, 0.35);

    if (lizard.current) {
      const lean = 0.15 * sit + 0.1 * roar;
      lizard.current.rotation.set(-lean, turn, 0);
      // He rocks back on his heels: the pivot is at the feet, so without this
      // lift the heels sink into the pavement by the lean.
      lizard.current.position.y = STAGE_TOP + 0.04 * Math.sin(lean);
    }
    if (jaw.current) jaw.current.rotation.x = Math.max(0.8 * roar, 0.5 * snap, 0.1 * chew);
    arms.current.forEach((arm, index) => {
      if (!arm) return;
      const side = index === 0 ? -1 : 1;
      arm.rotation.set(-Math.max(0.75 * grab, 1.05 * roar), 0, side * 0.3 * roar);
    });
    if (tail.current) {
      const thump = sit * Math.abs(Math.sin(((t - SIT_BACK_AT) * Math.PI) / 0.55));
      tail.current.rotation.set(0.3 * thump, Math.sin(t * 2.4) * (0.12 + 0.2 * roar), 0);
    }

    // The queue. A token's slot is its rank minus every slide the front has
    // made so far, so the line shuffles up as one when the front leaves. A
    // discovered token hops from its doorstep onto the BACK slot, and the
    // front token flies to his mouth; a token's hop always ends well before
    // its own crunch, so the two flights never overlap.
    const mouthX = Math.sin(turn) * MOUTH[2]!;
    const mouthZ = Math.cos(turn) * MOUTH[2]!;
    tokens.current.forEach((token, rank) => {
      if (!token) return;
      const { parent } = HOUSES[rank]!;
      const c = CRUNCH_AT[rank]!;
      const enter = parent === null ? 0 : CRUNCH_AT[parent]! + 0.2;
      const reset = parent === null && t >= RESET_AT;
      const queued = reset || (t >= enter && t < c);
      token.visible = queued;
      // Stamped as it joins the line and never un-stamped while the house
      // stands; the inner four wear theirs from the tableau on.
      const stamp = stamps.current[rank]!;
      if (stamp) stamp.visible = parent === null || (t >= enter && t < RESET_AT);
      if (!queued) return;
      let slot = rank;
      if (!reset)
        for (let index = 0; index < rank; index += 1)
          slot -= smooth(t, CRUNCH_AT[index]!, CRUNCH_AT[index]! + SLIDE);
      const slotZ = SLOT_Z0 + slot * SLOT_PITCH;
      let grow = 1;
      let restX = 0;
      let restY = BELT_TOP;
      let restZ = slotZ;
      if (reset) {
        grow = smooth(t, RESET_AT, RESET_AT + 0.35);
      } else if (parent !== null) {
        const hop = smooth(t, enter, enter + HOP);
        const door = DOOR_AT[rank]!;
        grow = 0.4 + 0.6 * smooth(t, enter, enter + 0.15);
        restX = lerp(door[0]!, 0, hop);
        restY = lerp(door[1]!, BELT_TOP, hop) + Math.sin(hop * Math.PI) * 0.14;
        restZ = lerp(door[2]!, slotZ, hop);
      }
      const fly = smooth(t, c - 0.3, c);
      token.position.set(
        lerp(restX, mouthX, fly),
        lerp(restY, MOUTH[1]!, fly) + Math.sin(fly * Math.PI) * 0.1,
        lerp(restZ, mouthZ, fly),
      );
      token.scale.setScalar(Math.max(0.02, grow * (1 - 0.7 * fly)));
    });
  });

  return (
    <CityStage color={color}>
      {/* The graph on the pavement: two distance rings and the kerb lines that join them. */}
      {([INNER_RADIUS, OUTER_RADIUS] as const).map((radius, ring) => (
        <group key={ring}>
          <Ring
            position={[0, STAGE_TOP + 0.003, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={radius}
            tube={0.007}
            color={shade(PALETTE.stoneLight, -0.08)}
            finish="paintedTrim"
            segments={40}
            castShadow={false}
          />
          <mesh
            ref={litRingRefs[ring]!}
            position={[0, STAGE_TOP + 0.006, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={radius}
            geometry={unitTorus(0.011 / radius, 7, 40)}
            receiveShadow
            visible={false}
          >
            <Surface color={color} finish="ceramic" emissive={color} emissiveIntensity={1.05} />
          </mesh>
        </group>
      ))}
      {HOUSES.map((_, rank) => (
        <KerbLine key={rank} from={KERB_FROM[rank]!} to={HOUSE_AT[rank]!} />
      ))}
      {fine ? TALLIES.map((tally, index) => <TallyBar key={index} {...tally} />) : null}
      {HOUSES.map((house, rank) => (
        <group
          key={rank}
          ref={houseRefs[rank]!}
          position={HOUSE_AT[rank]!}
          rotation={[0, house.angle + Math.PI, 0]}
        >
          <BugHouse ring={house.ring} fine={fine} color={color} stamp={stampRefs[rank]!} />
        </group>
      ))}

      <Conveyor color={color} active={active} />
      {HOUSES.map((house, rank) => (
        /* An outer token waits hidden at the back slot, not at its rank — rank 9 would hang off the belt and the stage. */
        <group
          key={rank}
          ref={tokenRefs[rank]!}
          position={[0, BELT_TOP, SLOT_Z0 + Math.min(rank, 5) * SLOT_PITCH]}
          visible={house.ring === 0}
        >
          <BugToken ring={house.ring} fine={fine} />
        </group>
      ))}

      <group ref={lizard} position={[0, STAGE_TOP, 0]}>
        <Gigabyte
          scale={GIGA_SCALE}
          detail={detail}
          color={color}
          active={active}
          handles={handles}
        />
      </group>
    </CityStage>
  );
}
