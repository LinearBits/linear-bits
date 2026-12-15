/**
 * Array Avenue — Buck Quackers and the prefix sum.
 *
 * Six mailboxes stand along the kerb, house 0 to house 5, and the coin stack
 * on each roof is the running total of every coin delivered BEFORE that
 * house: house 0 carries an empty stack, and no stack is ever shorter than
 * the one west of it. Buck walks the avenue once. At each door the previous
 * roof's total is carried across to the next roof, this house's own coins
 * fly out of the door and land on top of it, and he waddles on —
 * pre[i+1] = pre[i] + a[i], one house at a time. When the pass is done two
 * houses put their flags up together, a bar runs from the shorter roof to
 * the taller, and the bracket between the two roof heights IS the answer:
 * the coins between two houses are one roof minus the other, read off
 * without walking a single door.
 *
 * Idle is the array after the pass: every roof stamped, the two queried
 * houses flagged and bracketed, and Buck back at house 0 ready to answer.
 */

import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { BuckQuackers } from '../cast/creatures';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Ring, STAGE_TOP, glow, hold } from '../shared';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const HALF_PI = Math.PI / 2;

/* ------------------------------------------------------------------ *
 * The array
 * ------------------------------------------------------------------ */

/** a[i] — the coins house i holds. The last house is a plate with nothing east of it, so it delivers nothing. */
const VALUES = [2, 1, 3, 1, 2] as const;
const HOUSES = VALUES.length + 1;
/** pre[i] — what house i's roof shows: the coins delivered before it. pre[0] is the empty plate. */
const PREFIX: readonly number[] = VALUES.reduce<number[]>(
  (acc, value) => [...acc, acc[acc.length - 1]! + value],
  [0],
);
/** The range query the avenue answers: coins in houses l..r as pre[r+1] - pre[l]. */
const QUERY_L = 1;
const QUERY_R1 = 4;
const LAST_STATION = VALUES.length - 1;

/** Every delivered coin, in flight order: from house `house`'s door to slot `slot` on the roof east of it. */
const FLIGHTS: ReadonlyArray<{ house: number; k: number; slot: number }> = VALUES.flatMap(
  (value, house) =>
    Array.from({ length: value }, (_, k) => ({ house, k, slot: PREFIX[house]! + k })),
);

/* ------------------------------------------------------------------ *
 * Geometry
 * ------------------------------------------------------------------ */

const SPACING = 0.19;
const HOUSE_X = (house: number): number => (house - (HOUSES - 1) / 2) * SPACING;
const KERB_Z = 0.31;
const BOX_Z = 0.2;
const BOX_LEN = 0.13;
const BOX_R = 0.042;
/** Axis of the mailbox tube. */
const BOX_Y = 0.33;
/**
 * Top of the brass cap on each tube — where a stack starts. A coin laid
 * straight on the round tube floats at its edges by its own thickness, so the
 * cap is a flat-topped block sunk into the crown, and it is the copy's plate.
 */
const CAP_H = 0.032;
const ROOF_Y = BOX_Y + BOX_R + 0.008;
/** The door is on the back of the tube, the side Buck walks. */
const MOUTH_Z = BOX_Z - BOX_LEN / 2;
const COIN_R = 0.03;
const COIN_H = 0.012;
const BUCK_Z = -0.1;
const BUCK_SCALE = 0.95;

const BAR_Z = BOX_Z + 0.045;
const BAR_Y = ROOF_Y + PREFIX[QUERY_L]! * COIN_H + 0.006;
const BAR_LEN = HOUSE_X(QUERY_R1) - HOUSE_X(QUERY_L);
const BRACKET_X = HOUSE_X(QUERY_R1) + 0.048;
const BRACKET_H = (PREFIX[QUERY_R1]! - PREFIX[QUERY_L]!) * COIN_H;

const HOUSE_PAINT = ['#f6bfcb', '#bde3f5', '#cbe8c2', '#ffe1b6', '#d9d2f6', '#ffd9a1'] as const;
const GOLD = '#f6c443';
const FLAG_RED = '#e0483e';
const NUMERAL_INK = '#3b2f1e';

/* ------------------------------------------------------------------ *
 * Timeline — one clock, seconds
 * ------------------------------------------------------------------ */

const STEP = 2.1;
const PASS = STEP * VALUES.length;
const QUERY = 2.6;
const RETURN = 1.4;
const PERIOD = PASS + QUERY + RETURN;
const CARRY_START = 0.75;
const CARRY_END = 1.25;
const COIN_START = 1.15;
const COIN_GAP = 0.22;
const COIN_FLIGHT = 0.34;

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** Seven-segment strokes, indexed top, top-right, bottom-right, bottom, bottom-left, top-left, middle. */
const STROKES: ReadonlyArray<{ position: Vec3; size: Vec3 }> = [
  { position: [0, 0.1, 0], size: [0.09, 0.018, 0.012] },
  { position: [0.045, 0.055, 0], size: [0.018, 0.09, 0.012] },
  { position: [0.045, -0.055, 0], size: [0.018, 0.09, 0.012] },
  { position: [0, -0.1, 0], size: [0.09, 0.018, 0.012] },
  { position: [-0.045, -0.055, 0], size: [0.018, 0.09, 0.012] },
  { position: [-0.045, 0.055, 0], size: [0.018, 0.09, 0.012] },
  { position: [0, 0, 0], size: [0.09, 0.018, 0.012] },
];
const NUMERALS: ReadonlyArray<readonly number[]> = [
  [0, 1, 2, 3, 4, 5],
  [1, 2],
  [0, 1, 3, 4, 6],
  [0, 1, 2, 3, 6],
  [1, 2, 5, 6],
  [0, 2, 3, 5, 6],
];

function HouseNumber({
  value,
  position,
  scale,
  color,
}: {
  value: number;
  position: Vec3;
  scale: number;
  color: string;
}) {
  return (
    <group position={position} scale={scale}>
      {NUMERALS[value]!.map((index) => (
        <Box
          key={index}
          size={STROKES[index]!.size}
          position={STROKES[index]!.position}
          color={color}
          finish="fabric"
          castShadow={false}
        />
      ))}
    </group>
  );
}

type Slot = (node: THREE.Group | null) => void;

/**
 * A mailbox on a post: a tube with a flat skirt, a round door on the back
 * (Buck's side) hinged at its foot, a flag on the east flank that lies along
 * the tube until the house is queried, and the house number on a brass plate
 * facing the street.
 */
function Mailbox({
  house,
  color,
  active,
  fine,
  queried,
  door,
  flag,
}: {
  house: number;
  color: string;
  active: boolean;
  fine: boolean;
  queried: boolean;
  door: Slot;
  flag: Slot;
}) {
  const paint = HOUSE_PAINT[house]!;
  const flagPaint = queried ? color : FLAG_RED;
  const flagGlow = queried ? glow(color, active) : undefined;
  return (
    <group position={[HOUSE_X(house), 0, BOX_Z]}>
      <Cylinder
        position={[0, (STAGE_TOP + 0.3) / 2, 0]}
        radiusTop={0.011}
        height={0.3 - STAGE_TOP}
        segments={10}
        color={PALETTE.trim}
        finish="paintedTrim"
      />
      <Box
        size={[0.084, 0.05, BOX_LEN]}
        position={[0, 0.31, 0]}
        color={shade(paint, -0.08)}
        finish="paintedTrim"
      />
      <Cylinder
        rotation={[HALF_PI, 0, 0]}
        position={[0, BOX_Y, 0]}
        radiusTop={BOX_R}
        height={BOX_LEN}
        segments={fine ? 18 : 12}
        color={paint}
        finish="paintedTrim"
      />
      <Box
        size={[0.066, CAP_H, 0.1]}
        position={[0, ROOF_Y - CAP_H / 2, 0]}
        color={PALETTE.brass}
        finish="brass"
      />
      <group ref={door} position={[0, BOX_Y - BOX_R, -BOX_LEN / 2]}>
        <Cylinder
          rotation={[HALF_PI, 0, 0]}
          position={[0, BOX_R, -0.004]}
          radiusTop={0.04}
          height={0.008}
          segments={fine ? 18 : 12}
          color={shade(paint, -0.22)}
          finish="ceramic"
        />
        {fine ? (
          <Sphere
            position={[0, BOX_R + 0.012, -0.011]}
            radius={0.006}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
          />
        ) : null}
      </group>
      <group ref={flag} position={[BOX_R + 0.005, BOX_Y - 0.01, -0.03]} rotation={[HALF_PI, 0, 0]}>
        <Cylinder
          position={[0, 0.036, 0]}
          radiusTop={0.0035}
          height={0.072}
          segments={6}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.006, 0.034, 0.024]}
          position={[0, 0.076, 0]}
          color={flagPaint}
          finish="ceramic"
          {...flagGlow}
        />
      </group>
      <Box
        size={[0.05, 0.03, 0.006]}
        position={[0, 0.235, 0.014]}
        color={PALETTE.brass}
        finish="brass"
      />
      {fine ? (
        <HouseNumber value={house} position={[0, 0.235, 0.018]} scale={0.11} color={NUMERAL_INK} />
      ) : null}
    </group>
  );
}

function Coin({ position = [0, 0, 0], fine }: { position?: Vec3; fine: boolean }) {
  return (
    <Cylinder
      position={position}
      radiusTop={COIN_R}
      height={COIN_H}
      segments={fine ? 18 : 10}
      color={GOLD}
      finish="brass"
    />
  );
}

/** The part of a roof's stack that was carried over from the roof west of it — pre[house-1] coins, moved as one block. */
function CarriedBlock({ house, fine, slot }: { house: number; fine: boolean; slot: Slot }) {
  const count = PREFIX[house - 1]!;
  if (count === 0) return null;
  return (
    <group ref={slot} position={[HOUSE_X(house), ROOF_Y, BOX_Z]}>
      {Array.from({ length: count }, (_, k) => (
        <Coin key={k} position={[0, (k + 0.5) * COIN_H, 0]} fine={fine} />
      ))}
    </group>
  );
}

const into =
  (store: RefObject<(THREE.Group | null)[]>, index: number): Slot =>
  (node) => {
    store.current[index] = node;
  };

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function ArrayAvenueAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const buck = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group | null>(null);
  const wings = useRef<(THREE.Group | null)[]>([]);
  const doors = useRef<(THREE.Group | null)[]>([]);
  const flags = useRef<(THREE.Group | null)[]>([]);
  const carried = useRef<(THREE.Group | null)[]>([]);
  const flights = useRef<(THREE.Group | null)[]>([]);
  const halos = useRef<(THREE.Group | null)[]>([]);
  const bar = useRef<THREE.Group>(null);
  const bracket = useRef<THREE.Group>(null);

  // Stable callbacks, or every render detaches and re-attaches every joint.
  const slots = useMemo(
    () => ({
      handles: {
        head: (node: THREE.Group | null) => {
          head.current = node;
        },
        wings: [into(wings, 0), into(wings, 1)] as const,
      },
      doors: Array.from({ length: HOUSES }, (_, i) => into(doors, i)),
      flags: Array.from({ length: HOUSES }, (_, i) => into(flags, i)),
      carried: Array.from({ length: HOUSES }, (_, i) => into(carried, i)),
      flights: FLIGHTS.map((_, i) => into(flights, i)),
      halos: [into(halos, 0), into(halos, 1)],
    }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const t = active ? clock.getElapsedTime() % PERIOD : -1;
    const idle = t < 0;
    const station = idle ? VALUES.length : Math.min(Math.floor(t / STEP), VALUES.length);
    const s = t - station * STEP;
    const q = t - PASS;
    const r = q - QUERY;
    const passing = !idle && station < VALUES.length;
    const querying = !idle && !passing && r < 0;
    const returning = !idle && r >= 0;

    let x = HOUSE_X(0);
    let facing = 0;
    let walk = 0;
    if (passing && station > 0) {
      walk = hold(s, 0, 0.12, 0.45, 0.6);
      facing = HALF_PI * walk;
      x = lerp(HOUSE_X(station - 1), HOUSE_X(station), smoothstep(s, 0.06, 0.52));
    } else if (querying) {
      x = HOUSE_X(LAST_STATION);
    } else if (returning) {
      walk = hold(r, 0, 0.12, 1.05, 1.3);
      facing = -HALF_PI * walk;
      x = lerp(HOUSE_X(LAST_STATION), HOUSE_X(0), smoothstep(r, 0.08, 1.1));
    }
    const gait = t * 11;
    if (buck.current) {
      buck.current.position.x = x;
      buck.current.rotation.y = facing;
    }
    if (body.current) {
      body.current.rotation.z = Math.sin(gait) * 0.14 * walk;
      body.current.position.y = Math.abs(Math.sin(gait)) * 0.014 * walk;
    }

    // Wings hang down -y, so rotation.x < 0 swings one FORWARD (toward the
    // doors) and rotation.z away from the body swings it out to that side.
    let turn = idle ? 0.28 : 0;
    let nod = idle ? 0.06 : 0;
    const flap = (0.18 + Math.sin(gait) * 0.22) * walk;
    let wingLz = -flap;
    let wingRx = 0;
    let wingRz = flap;
    if (passing) {
      turn = hold(s, 0.78, 1.25, 1.85, 2.05);
      nod += 0.18 * hold(s, 0.5, 0.75, 0.78, 1.0);
      let punch = 0;
      let quack = 0;
      for (let k = 0; k < VALUES[station]!; k += 1) {
        const launch = COIN_START + k * COIN_GAP;
        const land = launch + COIN_FLIGHT;
        punch = Math.max(punch, hold(s, launch - 0.15, launch, launch + 0.03, launch + 0.22));
        quack = Math.max(quack, hold(s, land - 0.04, land + 0.04, land + 0.06, land + 0.26));
      }
      wingRx -= 1.3 * punch;
      wingRz += 0.25 * punch;
      nod += 0.28 * quack;
    } else if (querying) {
      // Left wing west at house 1, right wing straight ahead at house 4.
      const raise = smoothstep(q, 0.3, 0.8);
      wingLz -= 1.35 * raise;
      wingRx -= 1.4 * raise;
      wingRz += 0.3 * raise;
      turn = -0.7 * raise + 0.9 * smoothstep(q, 1.3, 1.8);
      nod = 0.3 * hold(q, 2.05, 2.15, 2.25, 2.5);
    } else if (returning) {
      const drop = 1 - smoothstep(r, 0, 0.3);
      wingLz -= 1.35 * drop;
      wingRx -= 1.4 * drop;
      wingRz += 0.3 * drop;
      turn = 0.2 * drop;
    }
    if (head.current) head.current.rotation.set(nod + Math.sin(gait + 1) * 0.1 * walk, turn, 0);
    if (wings.current[0]!) wings.current[0]!.rotation.set(0, 0, wingLz);
    if (wings.current[1]!) wings.current[1]!.rotation.set(wingRx, 0, wingRz);

    doors.current.forEach((door, house) => {
      if (door)
        door.rotation.x = -1.5 * (passing && house === station ? hold(s, 0.5, 0.8, 1.9, 2.08) : 0);
    });

    // pre[r+1] - pre[l]: both flags up at once, the bar at the shorter roof's
    // height run out to the taller, and the bracket over what is left above it.
    const marked = idle
      ? 1
      : querying
        ? smoothstep(q, 0.2, 0.7)
        : returning
          ? 1 - smoothstep(r, 0, 0.3)
          : 0;
    flags.current.forEach((flag, house) => {
      if (flag)
        flag.rotation.x = HALF_PI * (1 - (house === QUERY_L || house === QUERY_R1 ? marked : 0));
    });
    const flash = querying ? 1 + 0.2 * Math.sin(q * 16) * hold(q, 0.15, 0.3, 1.0, 1.6) : 1;
    halos.current.forEach((halo) => {
      if (halo) halo.scale.setScalar(flash);
    });
    const barGrow = idle
      ? 1
      : querying
        ? smoothstep(q, 0.7, 1.5)
        : returning
          ? 1 - smoothstep(r, 0, 0.3)
          : 0;
    const bracketGrow = idle
      ? 1
      : querying
        ? smoothstep(q, 1.4, 2.1)
        : returning
          ? 1 - smoothstep(r, 0, 0.3)
          : 0;
    if (bar.current) {
      bar.current.visible = barGrow > 0;
      bar.current.scale.x = Math.max(barGrow, 0.01);
      bar.current.position.x = HOUSE_X(QUERY_L) + (BAR_LEN * barGrow) / 2;
    }
    if (bracket.current) {
      bracket.current.visible = bracketGrow > 0;
      bracket.current.scale.y = Math.max(bracketGrow, 0.01);
      bracket.current.position.y = BAR_Y + (BRACKET_H * bracketGrow) / 2;
    }

    // pre[i+1] = pre[i] + a[i]: a copy of this roof's total glides one house
    // east as a block, then this house's own coins land on top of it.
    carried.current.forEach((block, house) => {
      if (!block) return;
      const source = house - 1;
      const u =
        idle || station > source
          ? 1
          : station === source && s >= CARRY_START
            ? smoothstep(s, CARRY_START, CARRY_END)
            : -1;
      block.visible = u >= 0;
      const g = Math.max(u, 0);
      block.position.set(
        HOUSE_X(house) - SPACING * (1 - g),
        ROOF_Y + 0.075 * Math.sin(Math.PI * g) + 0.006 * (1 - g),
        BOX_Z,
      );
    });
    FLIGHTS.forEach((flight, index) => {
      const coin = flights.current[index]!;
      if (!coin) return;
      const launch = COIN_START + flight.k * COIN_GAP;
      const u =
        idle || station > flight.house
          ? 1
          : station === flight.house && s >= launch
            ? clamp((s - launch) / COIN_FLIGHT, 0, 1)
            : -1;
      coin.visible = u >= 0;
      const g = Math.max(u, 0);
      coin.position.set(
        lerp(HOUSE_X(flight.house), HOUSE_X(flight.house + 1), smoothstep(g, 0.1, 1)),
        lerp(BOX_Y, ROOF_Y + (flight.slot + 0.5) * COIN_H, g) + 0.16 * Math.sin(Math.PI * g),
        lerp(MOUTH_Z + 0.02, BOX_Z, smoothstep(g, 0.25, 1)) -
          0.06 * Math.sin(Math.PI * Math.min(1, g * 2)),
      );
      coin.rotation.x = Math.PI * 2 * g;
    });
  });

  return (
    <CityStage color={color}>
      {/* Short of the stage's rim at this z, or its corners hang off the disc. */}
      <Box
        size={[0.96, 0.026, 0.05]}
        position={[0, STAGE_TOP + 0.013, KERB_Z]}
        color={PALETTE.stoneLight}
        finish="stone"
      />
      {Array.from({ length: HOUSES }, (_, house) => (
        <Mailbox
          key={house}
          house={house}
          color={color}
          active={active}
          fine={fine}
          queried={house === QUERY_L || house === QUERY_R1}
          door={slots.doors[house]!}
          flag={slots.flags[house]!}
        />
      ))}
      {Array.from({ length: HOUSES - 1 }, (_, index) => (
        <CarriedBlock
          key={index + 1}
          house={index + 1}
          fine={fine}
          slot={slots.carried[index + 1]!}
        />
      ))}
      {FLIGHTS.map((flight, index) => (
        <group
          key={index}
          ref={slots.flights[index]!}
          position={[HOUSE_X(flight.house + 1), ROOF_Y + (flight.slot + 0.5) * COIN_H, BOX_Z]}
        >
          <Coin fine={fine} />
        </group>
      ))}
      {[QUERY_L, QUERY_R1].map((house, index) => (
        <group
          key={house}
          ref={slots.halos[index]!}
          position={[HOUSE_X(house), ROOF_Y + 0.007, BOX_Z]}
        >
          <Ring
            rotation={[HALF_PI, 0, 0]}
            radius={0.046}
            tube={0.007}
            segments={24}
            color={color}
            finish="ceramic"
            {...glow(color, active)}
            castShadow={false}
          />
        </group>
      ))}
      <group ref={bar} position={[HOUSE_X(QUERY_L) + BAR_LEN / 2, BAR_Y, BAR_Z]}>
        <Box
          size={[BAR_LEN, 0.012, 0.012]}
          color={color}
          finish="ceramic"
          {...glow(color, active)}
          castShadow={false}
        />
      </group>
      <group ref={bracket} position={[BRACKET_X, BAR_Y + BRACKET_H / 2, BAR_Z]}>
        <Box
          size={[0.014, BRACKET_H, 0.014]}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.2)}
          castShadow={false}
        />
      </group>
      <group ref={buck} position={[HOUSE_X(0), STAGE_TOP, BUCK_Z]}>
        <group ref={body}>
          {/* His own waistcoat buttons and coin carry the accent now. */}
          <BuckQuackers
            detail={detail}
            color={color}
            active={active}
            scale={BUCK_SCALE}
            handles={slots.handles}
          />
        </group>
      </group>
    </CityStage>
  );
}
