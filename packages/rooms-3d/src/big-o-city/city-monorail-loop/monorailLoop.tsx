/**
 * Linked-List Line — fast and slow pointers.
 *
 * A raised monorail loop on four pylons, eight station ticks round it and a
 * NEXT chevron on every tick pointing the one way the line goes. Nobody aboard
 * can see that the line is a loop, so the district proves it the only way a
 * list can: Dash and Buffer set off from the same tick, Dash at twice Buffer's
 * speed, and when the courier comes up BEHIND the tortoise a spark ring lights
 * on the tick where he caught him.
 *
 * One clock drives both. Buffer plods from the head tick as soon as the cycle
 * starts; Dash crouches half a tick's worth of time, then launches at exactly
 * 2 : 1 — his first double step vaults him over the tortoise's shell, the way
 * `fast.next.next` hops the car `slow` has just stepped onto — laps, and lands
 * on Buffer's tail one tick past the head. They hold there looking at the
 * spark, and the next cycle runs the same test again from the tick they met
 * on — so over eight cycles the spark walks the whole loop.
 */

import { useMemo, useRef, type ComponentProps } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Buffer } from '../cast/creatures';
import { Dash } from '../cast/citizens';
import { poseCharacter, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CityStage, Cone, Ring, STAGE_TOP, crouch, glow } from '../shared';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

type BufferHandles = NonNullable<ComponentProps<typeof Buffer>['handles']>;

/* ------------------------------------------------------------------ *
 * The line
 * ------------------------------------------------------------------ */

const TICKS = 8;
const TICK = (Math.PI * 2) / TICKS;
const RAIL_RADIUS = 0.42;
const RAIL_TUBE = 0.03;
const RAIL_Y = STAGE_TOP + 0.27;
/** Where feet go: the crown of the beam. */
const RAIL_TOP = RAIL_Y + RAIL_TUBE;
/**
 * The head tick of the first cycle faces the viewer. A group turned by this
 * about +Y carries its local +X to the south edge of the loop, and the line
 * runs east from there — anticlockwise seen from above.
 */
const HEAD_ANGLE = -Math.PI / 2;
const TICK_ANGLES = Array.from({ length: TICKS }, (_, index) => HEAD_ANGLE + index * TICK);
const PYLON_ANGLES = [0, 1, 2, 3].map((index) => HEAD_ANGLE + TICK / 2 + (index * Math.PI) / 2);

const DASH_SCALE = 0.9;
const BUFFER_SCALE = 0.95;
/**
 * A figure "on a tick" has its near end on the pad, not its centre: the pad
 * sits under Buffer's tail and under Dash's toes, so two figures on the same
 * tick read as nose-at-tail rather than one inside the other. These are the
 * arcs from the pad to each centre (tail 0.19 m and toes 0.1 m at these
 * scales, on a 0.42 m radius), and their sum is the nose-to-tail gap.
 */
const BUFFER_LEAD = 0.46;
const DASH_LAG = 0.25;
const TRAIL = BUFFER_LEAD + DASH_LAG;

const RAIL = '#e3a020';
const RAIL_SHADE = shade(RAIL, -0.3);
const INK = '#2b2f38';

/* ------------------------------------------------------------------ *
 * Timeline
 *
 * `slow, fast = head, head` — Buffer leaves the head at t = 0 at OMEGA and
 * Dash launches at LAUNCH at 2·OMEGA. Fast gains on slow at OMEGA, so from a
 * lead of OMEGA·LAUNCH it lands on him after one lap plus twice that lead:
 * choosing the lead as half a tick puts the meeting exactly one tick past the
 * head, and the cycle can hand that tick on as the next head.
 * ------------------------------------------------------------------ */

const LAP = 7.2;
const OMEGA = (Math.PI * 2) / LAP;
const LAUNCH = TICK / 2 / OMEGA;
const MEET = LAP + 2 * LAUNCH;
const HOLD = 1.7;
const CYCLE = MEET + HOLD;
/** Angle each covers per cycle: the tortoise one lap and a tick, the courier two laps and a tick. */
const BUFFER_TARGET = Math.PI * 2 + TICK;
const DASH_TARGET = Math.PI * 4 + TICK;
const CROUCH_RELEASE = 0.3;

type Run = Readonly<{ progress: number; speed: number }>;

/**
 * Constant speed with a soft start and stop — the integral of a trapezoid,
 * normalised so `progress` reaches 1 at p = 1. `speed` is the trapezoid
 * itself, which is what the stride amplitude reads, so a figure's feet slow
 * exactly as its body does.
 */
function run(p: number, rampIn: number, rampOut: number): Run {
  const x = clamp(p, 0, 1);
  const total = 1 - rampIn / 2 - rampOut / 2;
  if (x < rampIn) return { progress: (x * x) / (2 * rampIn) / total, speed: x / rampIn };
  if (x > 1 - rampOut) {
    const left = 1 - x;
    return { progress: (total - (left * left) / (2 * rampOut)) / total, speed: left / rampOut };
  }
  return { progress: (x - rampIn / 2) / total, speed: 1 };
}

/**
 * How high Dash's feet ride as he passes over Buffer, by the arc between
 * their centres (negative while he is behind). Fast gains exactly one lap on
 * slow per cycle, so on ONE rail he must cross the tortoise once — and he
 * does it on the first double step, the courier's hop over the car the
 * tortoise is on. The steps are the shell's crown and then the cap, so his
 * boots ride the tortoise rather than hover; the drop waits until even the
 * trailing boot of his stride is past the nose.
 */
function vault(arc: number): number {
  return (
    0.265 * smoothstep(arc, -0.95, -0.6) +
    0.065 * smoothstep(arc, -0.02, 0.22) -
    0.33 * smoothstep(arc, 0.95, 1.3)
  );
}

type Frame = Readonly<{
  bufferAngle: number;
  bufferSpeed: number;
  dashAngle: number;
  dashSpeed: number;
  crouch: number;
  /** Stride lags the launch so the legs unfold from the crouch before they swing. */
  stride: number;
  /** Height of Dash's feet above the beam — nonzero only over the tortoise. */
  lift: number;
  /** Buffer pulls his head in while the courier is overhead. */
  duck: number;
  spark: number;
  /** Both heads turn to the spark; it decays as the next cycle winds up. */
  look: number;
  meetAngle: number;
}>;

function frameAt(time: number): Frame {
  const cycle = Math.floor(time / CYCLE);
  const u = time - cycle * CYCLE;
  const head = HEAD_ANGLE + cycle * TICK;
  const buffer = run(u / MEET, 0.035, 0.04);
  const dash = run((u - LAUNCH) / (MEET - LAUNCH), 0.06, 0.05);
  const crouched =
    smoothstep(u, 0.02, LAUNCH * 0.85) * (1 - smoothstep(u, LAUNCH, LAUNCH + CROUCH_RELEASE));
  const arc = DASH_TARGET * dash.progress - BUFFER_TARGET * buffer.progress - TRAIL;
  // Nose-at-tail is inside the vault's take-off arc, so the lift waits for the
  // launch: before it Dash is coiled on the pad, and Buffer is walking away.
  const airborne = smoothstep(u, LAUNCH + 0.1, LAUNCH + 0.4);
  return {
    bufferAngle: head + BUFFER_LEAD + BUFFER_TARGET * buffer.progress,
    bufferSpeed: buffer.speed,
    dashAngle: head - DASH_LAG + DASH_TARGET * dash.progress,
    dashSpeed: dash.speed,
    crouch: crouched,
    stride: dash.speed * smoothstep(u, LAUNCH + 0.2, LAUNCH + 0.55),
    lift: vault(arc) * airborne,
    duck: airborne * smoothstep(arc, -0.75, -0.35) * (1 - smoothstep(arc, 1.0, 1.35)),
    spark:
      smoothstep(u, MEET - 0.08, MEET + 0.15) * (1 - smoothstep(u, CYCLE - 0.35, CYCLE - 0.05)),
    look: smoothstep(u, MEET - 0.1, MEET + 0.3) * (1 - smoothstep(u, CYCLE - 0.4, CYCLE - 0.1)),
    meetAngle: head + TICK,
  };
}

/** The instant before the launch: Dash coiled on the head tick, Buffer already a step up the line. */
const REST = frameAt(LAUNCH);
const REST_TIME = LAUNCH;

/** Buffer's paddle, per second of clock — slower than Dash's footfalls by the ratio the copy hears. */
const PADDLE = 2.4;
/** Multiplier on the clock handed to `poseCharacter`; its own 2.6 makes this a sprint cadence. */
const DASH_CADENCE = 2.2;

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

/** A pylon: post from the pavement to the beam, and a foot plate up close. */
function Pylon({ angle, fine }: { angle: number; fine: boolean }) {
  const height = RAIL_Y - RAIL_TUBE - STAGE_TOP;
  return (
    <group rotation={[0, angle, 0]}>
      <Cylinder
        position={[RAIL_RADIUS, STAGE_TOP + height / 2, 0]}
        radiusTop={0.016}
        radiusBottom={0.02}
        height={height}
        segments={10}
        color={PALETTE.iron}
        finish="iron"
      />
      {fine ? (
        <Cylinder
          position={[RAIL_RADIUS, STAGE_TOP + 0.008, 0]}
          radiusTop={0.045}
          radiusBottom={0.05}
          height={0.016}
          segments={12}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * A station tick: a pad on the outer edge of the beam and, up close, the
 * NEXT chevron — every tick knows the one after it and nothing else, which
 * is why nobody on the line can see it is a loop.
 */
function StationTick({ angle, fine }: { angle: number; fine: boolean }) {
  return (
    <group rotation={[0, angle, 0]}>
      <Box
        size={[0.05, 0.012, 0.034]}
        position={[RAIL_RADIUS + 0.048, RAIL_Y + 0.008, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {fine ? (
        <Cone
          position={[RAIL_RADIUS + 0.048, RAIL_Y + 0.026, -0.006]}
          rotation={[-Math.PI / 2, 0, 0]}
          radius={0.012}
          height={0.03}
          segments={8}
          color={INK}
          finish="ceramic"
        />
      ) : null}
    </group>
  );
}

const SPARK_COUNT = 6;

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function MonorailLoopAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const dashRig = useCharacterRig();
  const dashArm = useRef<THREE.Group>(null);
  const dashBody = useRef<THREE.Group>(null);
  const bufferArm = useRef<THREE.Group>(null);
  const bufferBody = useRef<THREE.Group>(null);
  const bufferLegs = useRef<Array<THREE.Group | null>>([]);
  const bufferNeck = useRef<THREE.Group | null>(null);
  const sparkArm = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Group>(null);
  const sparks = useRef<Array<THREE.Group | null>>([]);

  // Stable callbacks, or every render detaches and re-attaches four legs and the neck.
  const handles = useMemo<BufferHandles>(
    () => ({
      legs: [
        (node) => {
          bufferLegs.current[0] = node;
        },
        (node) => {
          bufferLegs.current[1] = node;
        },
        (node) => {
          bufferLegs.current[2] = node;
        },
        (node) => {
          bufferLegs.current[3] = node;
        },
      ],
      neck: (node) => {
        bufferNeck.current = node;
      },
    }),
    [],
  );
  const sparkRefs = useMemo(
    () =>
      Array.from({ length: SPARK_COUNT }, (_, index) => (node: THREE.Group | null) => {
        sparks.current[index] = node;
      }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : REST_TIME;
    const frame = active ? frameAt(time) : REST;

    // ONE clock, two speeds, one lane. The catch is the whole of the pattern.
    if (dashArm.current) dashArm.current.rotation.y = frame.dashAngle;
    if (bufferArm.current) bufferArm.current.rotation.y = frame.bufferAngle;
    if (dashBody.current) dashBody.current.position.y = RAIL_TOP + frame.lift;

    // Dash: a sprinter's set in the crouch, a forward lean and pumped elbows on
    // the run, and a head that drops to the ring once he has landed on the tail.
    poseCharacter(dashRig, {
      time: time * DASH_CADENCE,
      stride: frame.stride,
      nod: -0.22 * frame.crouch - 0.08 * frame.dashSpeed + 0.55 * frame.look,
      phase: 0.4,
    });
    const pump = frame.stride;
    if (dashRig.leftArm.current) dashRig.leftArm.current.rotation.x *= 1 + 0.6 * pump;
    if (dashRig.rightArm.current) dashRig.rightArm.current.rotation.x *= 1 + 0.6 * pump;
    if (dashRig.leftForearm.current)
      dashRig.leftForearm.current.rotation.x = lerp(
        dashRig.leftForearm.current.rotation.x,
        -1.15,
        pump,
      );
    if (dashRig.rightForearm.current)
      dashRig.rightForearm.current.rotation.x = lerp(
        dashRig.rightForearm.current.rotation.x,
        -1.15,
        pump,
      );
    if (dashRig.chest.current)
      dashRig.chest.current.rotation.x =
        0.38 * frame.crouch + 0.18 * frame.dashSpeed + 0.3 * frame.lift;
    if (frame.crouch > 0.001) {
      // `crouch` owns the legs and the hip drop while it holds; the stride only
      // starts once it has let go, so the two never fight over a knee.
      crouch(dashRig, frame.crouch);
      const c = frame.crouch;
      if (dashRig.leftArm.current)
        dashRig.leftArm.current.rotation.x = lerp(dashRig.leftArm.current.rotation.x, -0.5, c);
      if (dashRig.rightArm.current)
        dashRig.rightArm.current.rotation.x = lerp(dashRig.rightArm.current.rotation.x, 0.85, c);
      if (dashRig.leftForearm.current)
        dashRig.leftForearm.current.rotation.x = lerp(
          dashRig.leftForearm.current.rotation.x,
          -0.7,
          c,
        );
      if (dashRig.rightForearm.current)
        dashRig.rightForearm.current.rotation.x = lerp(
          dashRig.rightForearm.current.rotation.x,
          -0.3,
          c,
        );
    }

    // Buffer: diagonal pairs paddle while he moves and rest when he stops; the
    // neck cranes as he plods, tucks while the courier is overhead, and on the
    // hold turns back over the shell to the spark behind him.
    const paddle = time * PADDLE;
    bufferLegs.current.forEach((leg, index) => {
      if (!leg) return;
      const phase = index === 0 || index === 3 ? 0 : Math.PI;
      leg.rotation.x = Math.sin(paddle + phase) * 0.38 * frame.bufferSpeed;
    });
    if (bufferNeck.current) {
      const crane = -0.22 + Math.sin(time * 1.1) * 0.14;
      bufferNeck.current.rotation.x = lerp(lerp(crane, 0.3, frame.duck), 0.25, frame.look);
      bufferNeck.current.rotation.y = lerp(Math.sin(time * 0.7) * 0.1, -0.85, frame.look);
    }
    if (bufferBody.current) {
      bufferBody.current.rotation.z = Math.sin(paddle) * 0.035 * frame.bufferSpeed;
      bufferBody.current.position.y =
        RAIL_TOP + Math.abs(Math.sin(paddle)) * 0.004 * frame.bufferSpeed;
    }

    // The spark: lit on the tick where fast landed on slow, and nowhere else.
    if (sparkArm.current) sparkArm.current.rotation.y = frame.meetAngle;
    if (spark.current) {
      spark.current.visible = frame.spark > 0.02;
      spark.current.scale.setScalar(
        Math.max(0.001, frame.spark * (1 + Math.sin(time * 14) * 0.08)),
      );
    }
    const burst = smoothstep(frame.spark, 0, 1);
    sparks.current.forEach((mote, index) => {
      if (!mote) return;
      const angle = (index / SPARK_COUNT) * Math.PI * 2 + time * 2.2;
      const reach = 0.08 + 0.1 * burst;
      mote.position.set(
        Math.cos(angle) * reach,
        0.03 + Math.sin(time * 5 + index) * 0.02 + 0.05 * burst,
        Math.sin(angle) * reach,
      );
    });
  });

  return (
    <CityStage color={color}>
      {/* The beam, its flange under it, and the four pylons that raise it off the pavement. */}
      <Ring
        position={[0, RAIL_Y, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={RAIL_RADIUS}
        tube={RAIL_TUBE}
        segments={56}
        color={RAIL}
        finish="ceramic"
      />
      {fine ? (
        <Ring
          position={[0, RAIL_Y - RAIL_TUBE - 0.006, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radius={RAIL_RADIUS}
          tube={0.012}
          segments={56}
          color={RAIL_SHADE}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {PYLON_ANGLES.map((angle) => (
        <Pylon key={angle} angle={angle} fine={fine} />
      ))}
      {TICK_ANGLES.map((angle) => (
        <StationTick key={angle} angle={angle} fine={fine} />
      ))}

      {/* Both ride the beam on their own arm, turned by the one clock. */}
      <group ref={bufferArm} rotation={[0, REST.bufferAngle, 0]}>
        <group ref={bufferBody} position={[RAIL_RADIUS, RAIL_TOP, 0]} rotation={[0, Math.PI, 0]}>
          <Buffer
            scale={BUFFER_SCALE}
            detail={detail}
            color={color}
            active={active}
            handles={handles}
          />
        </group>
      </group>
      <group ref={dashArm} rotation={[0, REST.dashAngle, 0]}>
        <group
          ref={dashBody}
          position={[RAIL_RADIUS, RAIL_TOP + REST.lift, 0]}
          rotation={[0, Math.PI, 0]}
        >
          <Dash scale={DASH_SCALE} detail={detail} color={color} active={active} rig={dashRig}>
            {/* The helmet stripe: the courier's own accent, so the fast pointer reads from across the room. */}
            <SoftBox
              size={[0.024, 0.012, 0.13]}
              radius={0.004}
              position={[0, 0.912, -0.012]}
              color={color}
              finish="ceramic"
              {...glow(color, active, 1.1)}
            />
          </Dash>
        </group>
      </group>

      {/* The spark ring on the meeting tick — hidden until fast lands on slow. */}
      <group ref={sparkArm} rotation={[0, REST.meetAngle, 0]}>
        <group
          ref={spark}
          position={[RAIL_RADIUS, RAIL_TOP + 0.012, 0]}
          visible={false}
          scale={0.001}
        >
          {/* Centred on the pad between them: the tortoise's back half inside it, the courier's boots at its rim. */}
          <Ring
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.2}
            tube={0.012}
            segments={32}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={1.3}
            castShadow={false}
          />
          {fine ? (
            <>
              <Ring
                rotation={[Math.PI / 2, 0, 0]}
                radius={0.24}
                tube={0.006}
                segments={36}
                color={color}
                finish="ceramic"
                emissive={color}
                emissiveIntensity={0.9}
                castShadow={false}
              />
              {sparkRefs.map((ref, index) => (
                <group key={index} ref={ref} position={[0.06, 0.03, 0]}>
                  <Sphere
                    radius={0.011}
                    segments={8}
                    color={color}
                    finish="ceramic"
                    emissive={color}
                    emissiveIntensity={1.4}
                    castShadow={false}
                  />
                </group>
              ))}
            </>
          ) : null}
        </group>
      </group>
    </CityStage>
  );
}
