/**
 * Linked list — the lantern chain.
 *
 * The pointer follows one cord at a time and ends past the last lantern holding
 * nothing. No lantern knows how many hang behind it.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  type Vec3,
} from '@linearbits/rooms-3d/shared/primitives';
import { unitCone, unitTorus } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  CHARRED,
  HEMP,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  alive,
  ease,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

/** Oval chain link; alternating `flip` interlocks a run of them. */
function ChainLink({
  position,
  flip,
  radius = 0.03,
  color = IRON,
}: {
  position: Vec3;
  flip: boolean;
  radius?: number;
  color?: string;
}) {
  return (
    <mesh
      position={position}
      rotation={flip ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
      scale={[radius * 1.7, radius, radius]}
      geometry={unitTorus(0.26, 5, 10)}
      castShadow={false}
    >
      <Surface color={color} finish="iron" />
    </mesh>
  );
}

const LANTERN_X = [-0.46, -0.11, 0.24];

/** Where the walk ends: the last node's next, holding nothing. */
const LANTERN_NULL_X = 0.52;

/** Seconds the pointer spends on each node before it follows the next cord. */
const LANTERN_BEAT = 0.95;

const LANTERN_STOPS = [...LANTERN_X, LANTERN_NULL_X];

/**
 * One node.
 *
 * A tin lantern with a door, a burner and a bail — the door matters, because a
 * lantern you cannot open is a box, and this one has to read as a thing that
 * holds a value. The flame lives in its own group so the anchor can swell it as
 * the pointer arrives without touching the shared material.
 */
function Lantern({
  color,
  glowing,
  active,
  detail,
  index,
  flameRef,
}: {
  color: string;
  glowing: boolean;
  active: boolean;
  detail: 'low' | 'high';
  index: number;
  flameRef?: (node: THREE.Group | null) => void;
}) {
  const glass = shade(PALETTE.glassCool, 0.1);
  const high = detail === 'high';
  return (
    <group>
      {/* pan, foot and the burner standing in it */}
      <Cylinder
        position={[0, -0.16, 0]}
        radiusTop={0.085}
        radiusBottom={0.105}
        height={0.05}
        segments={10}
        color={IRON}
        finish="iron"
      />
      {high ? (
        <Ring
          position={[0, -0.185, 0]}
          radius={0.092}
          tube={0.009}
          rotation={[Math.PI / 2, 0, 0]}
          color={shade(IRON, -0.1)}
        />
      ) : null}
      {high ? (
        <>
          <Cylinder
            position={[0, -0.115, 0]}
            radiusTop={0.032}
            radiusBottom={0.042}
            height={0.05}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, -0.082, 0]}
            radiusTop={0.008}
            radiusBottom={0.011}
            height={0.03}
            segments={6}
            color={PALETTE.linen}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}

      <Box
        size={[0.16, 0.24, 0.16]}
        color={glass}
        finish="glass"
        opacity={0.3}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      {high
        ? [-1, 1].flatMap((sx) =>
            [-1, 1].map((sz) => (
              <Box
                key={`post${sx}${sz}`}
                position={[sx * 0.077, 0, sz * 0.077]}
                size={[0.016, 0.26, 0.016]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            )),
          )
        : null}

      {/* the door: a framed pane on one hinge, with a latch to hold it shut */}
      {high ? (
        <>
          <Box
            position={[0, 0, 0.085]}
            size={[0.14, 0.21, 0.008]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
          <Box
            position={[0, 0, 0.088]}
            size={[0.1, 0.16, 0.006]}
            color={glass}
            finish="glass"
            opacity={0.34}
            depthWrite={false}
            transparent
            castShadow={false}
          />
          <Box
            position={[-0.072, 0.045, 0.086]}
            size={[0.016, 0.036, 0.016]}
            color={shade(IRON, 0.14)}
            finish="iron"
            castShadow={false}
          />
          <Box
            position={[-0.072, -0.045, 0.086]}
            size={[0.016, 0.036, 0.016]}
            color={shade(IRON, 0.14)}
            finish="iron"
            castShadow={false}
          />
          <Box
            position={[0.076, 0, 0.088]}
            size={[0.022, 0.014, 0.014]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}

      {/* smoke hood and its vent cap */}
      <Cylinder
        position={[0, 0.18, 0]}
        radiusTop={0.024}
        radiusBottom={0.115}
        height={0.1}
        segments={8}
        color={IRON}
        finish="iron"
      />
      {high ? (
        <Cylinder
          position={[0, 0.238, 0]}
          radiusTop={0.034}
          radiusBottom={0.026}
          height={0.022}
          segments={8}
          color={shade(IRON, 0.16)}
          finish="iron"
          castShadow={false}
        />
      ) : null}

      <group {...(flameRef ? { ref: flameRef } : {})} position={[0, -0.03, 0]}>
        <Sphere
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          finish="ceramic"
          emissive={glowing ? color : PALETTE.ember}
          emissiveIntensity={glowing && active ? 2.4 : 1.15}
          castShadow={false}
        />
        {high ? (
          <Sphere
            position={[0, 0.045, 0]}
            radius={0.026}
            segments={8}
            scale={[0.7, 1.5, 0.7]}
            color={PALETTE.lampCore}
            finish="ceramic"
            emissive={PALETTE.ember}
            emissiveIntensity={1.4}
            castShadow={false}
          />
        ) : null}
      </group>

      <Ring position={[0, 0.27, 0]} radius={0.036} tube={0.009} />
      {/* the outgoing hook, waiting for the next node */}
      <Ring position={[0.1, 0, 0]} radius={0.028} tube={0.008} rotation={[Math.PI / 2, 0, 0]} />
      <Ring position={[-0.1, 0, 0]} radius={0.028} tube={0.008} rotation={[Math.PI / 2, 0, 0]} />

      {/* the node's own tally, punched into a tin tag on the pan */}
      {high ? (
        <group position={[0, -0.155, 0.1]}>
          <Box size={[0.075, 0.038, 0.006]} color={IRON_PALE} finish="iron" castShadow={false} />
          {Array.from({ length: index + 1 }, (_, stroke) => (
            <Box
              key={stroke}
              position={[(stroke - index / 2) * 0.016, 0, 0.005]}
              size={[0.005, 0.02, 0.004]}
              color={CHARRED}
              finish="iron"
              castShadow={false}
            />
          ))}
        </group>
      ) : null}
    </group>
  );
}

export function LanternChainAnchor({ color, active, detail }: AnchorProps) {
  const nodes = useRef<(THREE.Group | null)[]>([]);
  const flames = useRef<(THREE.Group | null)[]>([]);
  const cursor = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const high = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const beat = time / LANTERN_BEAT;
    const step = Math.floor(beat) % LANTERN_STOPS.length;
    const next = (step + 1) % LANTERN_STOPS.length;
    // The pointer only starts travelling once it has read the node it is on:
    // hold for the first half of the beat, then follow the cord.
    const travel = ease(((beat % 1) - 0.45) / 0.5);

    if (cursor.current) {
      const from = LANTERN_STOPS[step]!;
      const to = step === LANTERN_STOPS.length - 1 ? LANTERN_STOPS[0]! : LANTERN_STOPS[next]!;
      cursor.current.position.x = active ? from + (to - from) * travel : LANTERN_X[0]!;
      // It dips as it runs the cord and lifts back onto the node it lands on.
      cursor.current.position.y = 0.62 - (active ? Math.sin(Math.PI * travel) * 0.03 : 0);
      cursor.current.rotation.z = active ? Math.sin(time * 6) * 0.08 * travel : 0;
    }

    nodes.current.forEach((group, index) => {
      if (!group) return;
      if (!active) {
        // Idle: the whole line breathes on the rope, out of step with itself.
        group.rotation.z = Math.sin(time * 0.8 + index * 0.9) * 0.02;
        group.rotation.x = Math.sin(time * 0.62 + index * 1.4) * 0.014;
        return;
      }
      // A node tilts when the pointer lands on it, then rings itself out. The
      // landing is the START of that node's beat, so age is measured from there.
      const whole = Math.floor(beat);
      const landedAt =
        whole -
        ((((whole - index) % LANTERN_STOPS.length) + LANTERN_STOPS.length) % LANTERN_STOPS.length);
      const age = (beat - landedAt) * LANTERN_BEAT;
      const knock = Math.sin(age * 11) * 0.1 * Math.exp(-age * 2.6);
      group.rotation.z = knock + Math.sin(time * 1.4 + index * 0.7) * 0.02;
      group.rotation.x = Math.sin(time * 1.1 + index * 1.3) * 0.016;
    });

    flames.current.forEach((group, index) => {
      if (!group) return;
      const held = active && step === index ? 1 : 0;
      // The flame swells while the pointer holds the node — the read itself.
      const flicker = 1 + Math.sin(time * 7 + index * 2.1) * 0.05;
      const target = (held ? 1.5 : 0.95) * flicker;
      group.scale.setScalar(alive(group.scale.x + (target - group.scale.x) * 0.14));
    });

    if (tail.current) {
      // The null hook only swings once the pointer has actually reached it.
      const atNull = active && step === LANTERN_STOPS.length - 1 ? 1 : 0;
      tail.current.rotation.z = 0.02 + (active ? Math.sin(time * 5.2) * 0.2 * atNull : 0);
    }
  });

  return (
    <group>
      {/* trestle */}
      {[-0.55, 0.55].map((x) => (
        <group key={`leg${x}`}>
          <SoftBox
            position={[x, 0.035, 0]}
            size={[0.24, 0.07, 0.3]}
            radius={0.02}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box position={[x, 0.53, 0]} size={[0.085, 0.96, 0.085]} color={TIMBER} finish="timber" />
          {high ? (
            <Box
              position={[x + (x < 0 ? 0.07 : -0.07), 0.92, 0]}
              size={[0.14, 0.035, 0.06]}
              rotation={[0, 0, x < 0 ? -0.5 : 0.5]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
          ) : null}
          {high ? (
            <Box
              position={[x, 0.09, 0]}
              size={[0.11, 0.05, 0.32]}
              color={CHARRED}
              finish="timber"
              castShadow={false}
            />
          ) : null}
          {high ? (
            <Strut
              from={[x, 0.2, 0.12]}
              to={[x + (x < 0 ? 0.2 : -0.2), 0.08, 0.12]}
              radius={0.014}
              color={TIMBER_DARK}
              finish="timber"
              segments={6}
            />
          ) : null}
        </group>
      ))}
      <Box position={[0, 1.03, 0]} size={[1.28, 0.09, 0.1]} color={TIMBER_DARK} finish="timber" />
      <Box
        position={[0, 1.085, 0]}
        size={[1.2, 0.025, 0.13]}
        color={shade(TIMBER_DARK, 0.1)}
        finish="timber"
        castShadow={false}
      />

      {/* the head: one variable, and everything else is reached through it */}
      <group position={[LANTERN_X[0]!, 0.99, 0.075]}>
        <Box size={[0.1, 0.055, 0.012]} color={TIMBER_PALE} finish="timber" castShadow={false} />
        {high
          ? [-1, 0, 1].map((stroke) => (
              <Box
                key={stroke}
                position={[stroke * 0.022, 0, 0.009]}
                size={[0.008, 0.026, 0.006]}
                color={CHARRED}
                finish="timber"
                castShadow={false}
              />
            ))
          : null}
      </group>

      {/* three nodes, each hung from the beam on its own short chain */}
      {LANTERN_X.map((x, index) => (
        <group
          key={x}
          ref={(node) => {
            nodes.current[index] = node;
          }}
          position={[x, 0.98, 0]}
        >
          {[0, 1, 2].map((link) => (
            <ChainLink
              key={link}
              position={[0, -0.045 - link * 0.052, 0]}
              flip={link % 2 === 1}
              radius={0.024}
            />
          ))}
          <group position={[0, -0.36, 0]}>
            <Lantern
              color={color}
              glowing={index === LANTERN_X.length - 1}
              active={active}
              detail={detail}
              index={index}
              flameRef={(node) => {
                flames.current[index] = node;
              }}
            />
          </group>
        </group>
      ))}

      {/* next-pointers between neighbours */}
      {LANTERN_X.slice(0, -1).map((x, index) => {
        const gap = LANTERN_X[index + 1]! - x;
        return (
          <group key={`next${x}`} position={[x + gap / 2, 0.62, 0]}>
            {[-1, 0, 1].map((link) => (
              <ChainLink
                key={link}
                position={[link * 0.075, 0, 0]}
                flip={link % 2 === 0}
                radius={0.03}
              />
            ))}
          </group>
        );
      })}

      {/* the pointer itself: it walks the cords, it never jumps a node.
          Held clear of the lanterns in z, or it reads as being inside one. */}
      <group ref={cursor} position={[LANTERN_X[0]!, 0.62, 0.18]}>
        <Ring
          position={[0, 0, 0]}
          radius={0.048}
          tube={0.009}
          rotation={[Math.PI / 2, 0, 0]}
          color={color}
          {...lit(color, active, 0.35, 1.6)}
        />
        <Cylinder
          position={[0, 0.05, 0]}
          radiusTop={0.012}
          radiusBottom={0.016}
          height={0.06}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.09, 0]}
          radius={0.024}
          segments={10}
          color={color}
          finish="brass"
          {...lit(color, active, 0.35, 1.6)}
          castShadow={false}
        />
        {high ? (
          <mesh
            position={[0, -0.055, 0]}
            rotation={[Math.PI, 0, 0]}
            scale={[0.026, 0.06, 0.026]}
            geometry={unitCone(8)}
            castShadow={false}
          >
            <Surface color={color} finish="brass" {...lit(color, active, 0.3, 1.4)} />
          </mesh>
        ) : null}
        {high
          ? [-1, 1].map((side) => (
              <Box
                key={side}
                position={[side * 0.052, 0, 0]}
                size={[0.02, 0.014, 0.03]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ))
          : null}
      </group>

      {/* the last hook: hanging free, holding nothing */}
      <group ref={tail} position={[LANTERN_X[2]! + 0.1, 0.62, 0]}>
        {[0, 1].map((link) => (
          <ChainLink
            key={link}
            position={[0.06 + link * 0.07, 0, 0]}
            flip={link % 2 === 1}
            radius={0.03}
          />
        ))}
        <mesh
          position={[0.21, -0.03, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={0.045}
          geometry={unitTorus(0.011 / 0.045, 6, 14, Math.PI * 1.45)}
          castShadow={false}
        >
          <Surface color={IRON_PALE} finish="iron" {...lit(color, active, 0.12, 0.8)} />
        </mesh>
      </group>

      {/* the coil the chain was cut from, dropped under the trestle */}
      {high ? (
        <group position={[0.06, 0.1, 0.16]}>
          <Cylinder
            radiusTop={0.075}
            radiusBottom={0.08}
            height={0.05}
            segments={12}
            color={shade(HEMP, -0.1)}
            finish="fabric"
          />
          <Ring
            position={[0, 0.03, 0]}
            radius={0.066}
            tube={0.011}
            rotation={[Math.PI / 2, 0, 0]}
            color={shade(HEMP, 0.06)}
          />
          {[0, 1].map((link) => (
            <ChainLink
              key={link}
              position={[0.11 + link * 0.06, -0.06, 0.03]}
              flip={link % 2 === 0}
              radius={0.026}
            />
          ))}
        </group>
      ) : null}
    </group>
  );
}
