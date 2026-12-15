/**
 * Stack — the split logs at the hearth.
 *
 * The tongs only ever reach the top row: the log thrown on last is the log that
 * comes off first, and nothing beneath it can be touched.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere, Surface } from '@linearbits/rooms-3d/shared/primitives';
import { unitCone } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Billet,
  CHARRED,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  ease,
  lit,
  settle,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

/** The four rows that stay put. The fifth is the one the tongs work. */
const STACK_ROWS = [0.085, 0.232, 0.379, 0.526];

const STACK_TOP_Y = 0.673;

/** Seconds for one pop-and-push. */
const STACK_CYCLE = 4.4;

export function FirewoodStackAnchor({ color, active, detail }: AnchorProps) {
  const lifted = useRef<THREE.Group>(null);
  const jaws = useRef<(THREE.Group | null)[]>([]);
  const rows = useRef<(THREE.Group | null)[]>([]);
  const topMark = useRef<THREE.Group>(null);
  const high = detail === 'high';
  const seed = 'stack';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const u = active ? (time % STACK_CYCLE) / STACK_CYCLE : -1;
    // off: 0 seated on the pile, 1 clear of it and held aside.
    const off = u < 0 ? 0.35 : ease((u - 0.04) / 0.26) - ease((u - 0.48) / 0.24);
    // The jaws bite before the lift and let go after the log is home.
    const grip = u < 0 ? 1 : Math.min(1, ease((u - 0.0) / 0.06) + 1 - ease((u - 0.74) / 0.08));

    if (lifted.current) {
      lifted.current.position.y =
        STACK_TOP_Y + off * 0.27 + (u < 0 ? 0 : settle((u - 0.72) / 0.24, 0.035));
      lifted.current.position.x = off * 0.24;
      lifted.current.rotation.z = off * -0.16 + (u < 0 ? Math.sin(time * 0.9) * 0.012 : 0);
    }
    jaws.current.forEach((group, index) => {
      if (!group) return;
      const side = index === 0 ? -1 : 1;
      group.rotation.z = side * (1 - grip) * 0.34;
    });
    // The pile below takes the weight again: the rows tick down as it lands.
    rows.current.forEach((group, index) => {
      if (!group) return;
      const depth = (STACK_ROWS.length - index) / STACK_ROWS.length;
      const land = u < 0 ? 0 : settle((u - 0.72) / 0.2, 0.012 * depth);
      group.position.y = land + (u < 0 ? Math.sin(time * 0.5 + index) * 0.0015 : 0);
    });
    // `top` is an index, so the marker steps between rows rather than gliding.
    if (topMark.current) {
      const target = STACK_TOP_Y - (off > 0.5 ? 0.147 : 0);
      topMark.current.position.y += (target - topMark.current.position.y) * 0.16;
    }
  });

  return (
    <group>
      {/* the hearth wall the pile is stacked against */}
      {high
        ? Array.from({ length: 6 }, (_, index) => (
            <Box
              key={`stone${index}`}
              position={[
                -0.34 + (index % 3) * 0.34,
                0.16 + Math.floor(index / 3) * 0.31,
                -0.29 + seededRange(seed, 60 + index, -0.01, 0.01),
              ]}
              size={[0.32, 0.29, 0.07]}
              color={shade(PALETTE.stone, seededRange(seed, 70 + index, -0.1, 0.12))}
              finish="stone"
              castShadow={false}
            />
          ))
        : null}
      <Box
        position={[0, 0.02, -0.27]}
        size={[1.1, 0.06, 0.16]}
        color={PALETTE.stone}
        finish="stone"
      />

      {/* iron cradle: feet, uprights, a top rail and the rivets holding it */}
      {[-0.46, 0.46].map((x) => (
        <group key={`cradle${x}`}>
          <Box position={[x, 0.02, 0]} size={[0.05, 0.045, 0.42]} color={IRON} finish="iron" />
          <Box position={[x, 0.42, -0.18]} size={[0.035, 0.8, 0.035]} color={IRON} finish="iron" />
          <Box position={[x, 0.42, 0.18]} size={[0.035, 0.8, 0.035]} color={IRON} finish="iron" />
          {high ? (
            <Box
              position={[x, 0.8, 0]}
              size={[0.035, 0.035, 0.4]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
          ) : null}
          {high ? (
            <Box
              position={[x, 0.4, 0]}
              size={[0.028, 0.028, 0.36]}
              color={shade(IRON, 0.1)}
              finish="iron"
              castShadow={false}
            />
          ) : null}
          {high
            ? [-0.18, 0.18].map((z) => (
                <Sphere
                  key={z}
                  position={[x, 0.045, z]}
                  radius={0.022}
                  segments={8}
                  color={IRON_PALE}
                  finish="iron"
                  castShadow={false}
                />
              ))
            : null}
          {high ? (
            <Cylinder
              position={[x, 0.83, 0]}
              radiusTop={0.03}
              radiusBottom={0.022}
              height={0.05}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {/* the pile: pushed on from the bottom up, and unreachable below the top */}
      {STACK_ROWS.map((y, index) => (
        <group
          key={y}
          ref={(node) => {
            rows.current[index] = node;
          }}
        >
          <Billet
            position={[
              seededRange(seed, index, -0.02, 0.02),
              y,
              seededRange(seed, index + 10, -0.035, 0.035),
            ]}
            rotation={[0, seededRange(seed, index + 20, -0.06, 0.06), Math.PI / 2]}
            radius={0.072}
            length={0.82}
            seed={seed}
            salt={index}
            segments={high ? 10 : 8}
            showFaces={high}
            rings={high}
          />
        </group>
      ))}

      {/* the split kindling wedged at the ends, so the pile reads as real wood */}
      {high
        ? [-1, 1].map((side) => (
            <Billet
              key={`kindle${side}`}
              position={[side * 0.3, 0.6, side * 0.15]}
              rotation={[0, 0, Math.PI / 2]}
              radius={0.038}
              length={0.3}
              seed={seed}
              salt={30 + side}
              segments={8}
            />
          ))
        : null}
      {/* bark knocked off the pile, on the hearth */}
      {high
        ? Array.from({ length: 4 }, (_, index) => (
            <Box
              key={`bark${index}`}
              position={[
                -0.26 + index * 0.19,
                0.012,
                0.27 + seededRange(seed, 80 + index, -0.05, 0.05),
              ]}
              rotation={[0, seededRange(seed, 85 + index, -0.8, 0.8), 0]}
              size={[0.12, 0.022, 0.06]}
              color={shade(CHARRED, seededRange(seed, 90 + index, -0.05, 0.12))}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}

      {/* the top index, marked on the cradle: it steps one row, never glides */}
      <group ref={topMark} position={[-0.52, STACK_TOP_Y, 0]}>
        <Box
          position={[-0.03, 0, 0]}
          size={[0.05, 0.022, 0.022]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <mesh
          position={[0.02, 0, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          scale={[0.03, 0.06, 0.03]}
          geometry={unitCone(6)}
          castShadow={false}
        >
          <Surface color={color} finish="brass" {...lit(color, active, 0.3, 1.5)} />
        </mesh>
      </group>

      {/* the log at the top: popped off, held, and pushed back on */}
      <group ref={lifted} position={[0, STACK_TOP_Y, 0]}>
        <Billet
          position={[0, 0, 0]}
          rotation={[0, 0.04, Math.PI / 2]}
          radius={0.075}
          length={0.82}
          seed={seed}
          salt={7}
          segments={10}
          showFaces
          rings={high}
          faceColor={shade(color, 0.25)}
          faceEmissive={color}
          faceEmissiveIntensity={active ? 1.25 : 0.35}
        />
        {/* the tongs, pivoting on one rivet the way real tongs do */}
        {[-1, 1].map((side, index) => (
          <group
            key={side}
            ref={(node) => {
              jaws.current[index] = node;
            }}
            position={[0, 0.25, 0]}
          >
            <Strut from={[0, 0, 0]} to={[side * 0.17, -0.2, 0]} radius={0.016} color={IRON_PALE} />
            {high ? (
              <Box
                position={[side * 0.185, -0.215, 0]}
                rotation={[0, 0, side * 0.75]}
                size={[0.07, 0.028, 0.1]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            ) : null}
          </group>
        ))}
        <Sphere
          position={[0, 0.25, 0]}
          radius={0.024}
          segments={8}
          color={shade(IRON_PALE, 0.15)}
          finish="iron"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.29, 0]}
          radiusTop={0.02}
          radiusBottom={0.02}
          height={0.1}
          segments={8}
          color={PALETTE.leather}
          finish="fabric"
        />
        {high
          ? [0.27, 0.32].map((y) => (
              <Ring
                key={y}
                position={[0, y, 0]}
                radius={0.023}
                tube={0.005}
                rotation={[Math.PI / 2, 0, 0]}
                color={shade(PALETTE.leather, -0.3)}
              />
            ))
          : null}
        <Ring
          position={[0, 0.36, 0]}
          radius={0.04}
          tube={0.011}
          color={IRON_PALE}
          {...lit(color, active, 0.1, 0.7)}
        />
      </group>
    </group>
  );
}
