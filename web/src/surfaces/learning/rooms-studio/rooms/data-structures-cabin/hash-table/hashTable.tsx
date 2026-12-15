/**
 * Hash table — the labelled spice drawers.
 *
 * A key drops out of the hopper straight into its own drawer; nobody reads
 * along the row. Drawer 6 comes up twice, and that collision is what the chain
 * inside it is for.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  CHARRED,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_LIGHT,
  TIMBER_PALE,
  alive,
  ease,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const DRAWER_COLUMNS = [-0.43, -0.145, 0.145, 0.43];

const DRAWER_ROWS = [0.2, 0.49, 0.78];

/** Where the hopper lets a key go. */
const HASH_MOUTH: Vec3 = [0, 1.02, 0.22];

/**
 * The drawer each key hashes to. Six keys, and drawer 6 comes up twice — that
 * second one is the collision, and the reason the chain inside it exists.
 */
const HASH_SEQUENCE = [6, 2, 9, 6, 11, 4];

const HASH_CHAINED = 6;

const HASH_BEAT = 2.1;

/** A stoppered jar. The thing a bucket actually holds. */
function SpiceJar({
  radius,
  height,
  contents,
  active,
  detail,
  glow = 0.4,
}: {
  radius: number;
  height: number;
  contents: string;
  active: boolean;
  detail: 'low' | 'high';
  glow?: number;
}) {
  return (
    <group>
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 0.94}
        height={height}
        segments={12}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.42}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      <Cylinder
        position={[0, -height * 0.12, 0]}
        radiusTop={radius * 0.84}
        radiusBottom={radius * 0.82}
        height={height * 0.62}
        segments={12}
        color={contents}
        finish="ceramic"
        {...lit(contents, active, glow, glow * 3.6)}
      />
      <Cylinder
        position={[0, height * 0.6, 0]}
        radiusTop={radius * 1.06}
        radiusBottom={radius * 1.06}
        height={height * 0.22}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
      />
      {detail === 'high' ? (
        <>
          <Ring
            position={[0, height * 0.3, 0]}
            radius={radius * 1.02}
            tube={0.005}
            rotation={[Math.PI / 2, 0, 0]}
            color={PALETTE.brassDark}
          />
          <Cylinder
            position={[0, height * 0.74, 0]}
            radiusTop={radius * 0.5}
            radiusBottom={radius * 0.7}
            height={height * 0.12}
            segments={10}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

export function SpiceDrawersAnchor({ color, active, detail }: AnchorProps) {
  const drawers = useRef<(THREE.Group | null)[]>([]);
  const key = useRef<THREE.Group>(null);
  const wheel = useRef<THREE.Group>(null);
  const high = detail === 'high';
  const seed = 'hash-table';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const beat = time / HASH_BEAT;
    const step = Math.floor(beat) % HASH_SEQUENCE.length;
    const slot = HASH_SEQUENCE[step]!;
    const f = beat % 1;
    // A drawer runs out on its slides, waits for the key, and shuts again.
    const opened = ease(f / 0.16) - ease((f - 0.7) / 0.18);

    drawers.current.forEach((group, index) => {
      if (!group) return;
      if (!active) {
        // Idle: only the chained bucket stands open, so the chain is readable.
        group.position.z = index === HASH_CHAINED ? 0.29 : 0.16;
        group.rotation.y = index === HASH_CHAINED ? 0.14 : 0;
        return;
      }
      const out = index === slot ? opened : 0;
      group.position.z = 0.16 + out * 0.14;
      group.rotation.y = out * 0.14;
    });

    if (key.current) {
      const row = Math.floor(slot / 4);
      const column = slot % 4;
      // The key is only in the air between the hopper and its bucket: before
      // the hash it does not exist, and after it is inside the drawer.
      const drop = ease((f - 0.2) / 0.34);
      const shown = active && f > 0.16 && f < 0.62;
      key.current.scale.setScalar(alive(shown ? 1 : 0.002));
      key.current.position.x = HASH_MOUTH[0] + (DRAWER_COLUMNS[column]! - HASH_MOUTH[0]) * drop;
      key.current.position.y =
        HASH_MOUTH[1] + (DRAWER_ROWS[row]! + 0.03 - HASH_MOUTH[1]) * (drop * drop);
      key.current.position.z = HASH_MOUTH[2] + (0.3 - HASH_MOUTH[2]) * drop;
      key.current.rotation.z = drop * 1.4;
    }
    // The hash itself: one turn of the wheel per key, however the key sorts.
    if (wheel.current)
      wheel.current.rotation.z = active ? -beat * Math.PI * 2 : Math.sin(time * 0.3) * 0.1;
  });

  return (
    <group>
      {/* carcass */}
      <Box
        position={[0, 0.47, -0.15]}
        size={[1.18, 0.9, 0.04]}
        color={shade(TIMBER_DARK, -0.12)}
        finish="timber"
      />
      <Box position={[0, 0.045, 0]} size={[1.2, 0.05, 0.34]} color={TIMBER_DARK} finish="timber" />
      <Box
        position={[0, 0.015, 0]}
        size={[1.1, 0.03, 0.3]}
        color={CHARRED}
        finish="timber"
        castShadow={false}
      />
      <Box position={[0, 0.925, 0]} size={[1.2, 0.05, 0.34]} color={TIMBER_DARK} finish="timber" />
      <Box
        position={[0, 0.965, 0]}
        size={[1.26, 0.035, 0.4]}
        color={shade(TIMBER_DARK, 0.12)}
        finish="timber"
      />
      {[-0.575, 0.575].map((x) => (
        <Box
          key={`side${x}`}
          position={[x, 0.48, 0]}
          size={[0.05, 0.83, 0.34]}
          color={TIMBER}
          finish="timber"
        />
      ))}
      {[0.345, 0.635].map((y) => (
        <Box
          key={`shelf${y}`}
          position={[0, y, 0]}
          size={[1.1, 0.025, 0.32]}
          color={TIMBER_LIGHT}
          finish="timber"
          castShadow={false}
        />
      ))}
      {[-0.2875, 0, 0.2875].map((x) => (
        <Box
          key={`mullion${x}`}
          position={[x, 0.48, 0]}
          size={[0.025, 0.83, 0.32]}
          color={TIMBER_LIGHT}
          finish="timber"
          castShadow={false}
        />
      ))}
      {high
        ? [-0.5, 0.5].map((x) => (
            <Box
              key={`foot${x}`}
              position={[x, 0.008, 0]}
              size={[0.16, 0.03, 0.3]}
              color={CHARRED}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
      {high ? (
        <Box
          position={[0, 0.99, -0.05]}
          size={[1.1, 0.06, 0.05]}
          color={shade(TIMBER_DARK, 0.06)}
          finish="timber"
          castShadow={false}
        />
      ) : null}

      {/* twelve labelled drawers — one bucket per slot */}
      {DRAWER_ROWS.flatMap((y, row) =>
        DRAWER_COLUMNS.map((x, column) => {
          const index = row * 4 + column;
          const chained = index === HASH_CHAINED;
          const face = chained
            ? shade(color, -0.1)
            : shade(TIMBER_LIGHT, seededRange(seed, index, -0.1, 0.08));
          return (
            <group key={index} position={[x, y, 0.16]}>
              <group
                ref={(node) => {
                  drawers.current[index] = node;
                }}
                position={[0, 0, 0]}
              >
                <SoftBox
                  size={[0.245, 0.245, 0.05]}
                  radius={0.02}
                  color={face}
                  finish="timber"
                  {...(chained ? lit(color, active, 0.22, 0.85) : {})}
                />
                <Sphere
                  position={[0, 0, 0.05]}
                  radius={0.032}
                  segments={10}
                  color={PALETTE.brass}
                  finish="brass"
                />
                {high ? (
                  <Cylinder
                    position={[0, 0, 0.028]}
                    rotation={[Math.PI / 2, 0, 0]}
                    radiusTop={0.045}
                    radiusBottom={0.045}
                    height={0.01}
                    segments={12}
                    color={PALETTE.brassDark}
                    finish="brass"
                    castShadow={false}
                  />
                ) : null}
                {high ? (
                  <Box
                    position={[0, -0.075, 0.026]}
                    size={[0.155, 0.058, 0.008]}
                    color={PALETTE.brassDark}
                    finish="brass"
                    castShadow={false}
                  />
                ) : null}
                {high ? (
                  <Box
                    position={[0, -0.075, 0.031]}
                    size={[0.14, 0.048, 0.008]}
                    color={PALETTE.linen}
                    finish="paintedTrim"
                    castShadow={false}
                    {...(chained ? lit(color, active, 0.15, 0.7) : {})}
                  />
                ) : null}
                {/* the hand-inked name, three strokes of it */}
                {high
                  ? [-1, 0, 1].map((stroke) => (
                      <Box
                        key={stroke}
                        position={[stroke * 0.03, -0.075, 0.036]}
                        size={[0.018, 0.008, 0.004]}
                        color={CHARRED}
                        finish="paintedTrim"
                        castShadow={false}
                      />
                    ))
                  : null}
                {/* the box behind the face — a drawer, not a panel */}
                {high ? (
                  <>
                    <Box
                      position={[0, -0.1, -0.15]}
                      size={[0.22, 0.02, 0.28]}
                      color={TIMBER_PALE}
                      finish="timber"
                      castShadow={false}
                    />
                    {[-1, 1].map((sx) => (
                      <Box
                        key={sx}
                        position={[sx * 0.11, -0.04, -0.15]}
                        size={[0.018, 0.14, 0.28]}
                        color={TIMBER_PALE}
                        finish="timber"
                        castShadow={false}
                      />
                    ))}
                  </>
                ) : null}
                {/* the chain: two keys that hashed the same, kept in one bucket */}
                {chained ? (
                  <group position={[0, -0.045, -0.12]}>
                    {[-0.055, 0.055].map((offset, jarIndex) => (
                      <group key={offset} position={[offset, 0, jarIndex * 0.06]}>
                        <SpiceJar
                          radius={0.042}
                          height={0.1}
                          contents={jarIndex === 0 ? color : shade(color, -0.25)}
                          active={active}
                          detail={detail}
                          glow={0.3}
                        />
                      </group>
                    ))}
                    <Strut
                      from={[-0.055, 0.02, 0]}
                      to={[0.055, 0.02, 0.06]}
                      radius={0.006}
                      color={IRON_PALE}
                      segments={5}
                    />
                  </group>
                ) : null}
              </group>
            </group>
          );
        }),
      )}

      {/* the hash: a hopper and a wheel, and whatever goes in comes out over one drawer */}
      <group position={[HASH_MOUTH[0], HASH_MOUTH[1], HASH_MOUTH[2]]}>
        <Cylinder
          position={[0, 0.11, 0]}
          radiusTop={0.14}
          radiusBottom={0.055}
          height={0.18}
          segments={14}
          color={IRON}
          finish="iron"
        />
        <Cylinder
          position={[0, 0.01, 0]}
          radiusTop={0.05}
          radiusBottom={0.045}
          height={0.06}
          segments={10}
          color={shade(IRON, 0.1)}
          finish="iron"
          castShadow={false}
        />
        {high ? (
          <Ring
            position={[0, 0.2, 0]}
            radius={0.14}
            tube={0.008}
            rotation={[Math.PI / 2, 0, 0]}
            color={IRON_PALE}
          />
        ) : null}
        <group ref={wheel} position={[0.17, 0.08, 0]}>
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.06}
            radiusBottom={0.06}
            height={0.02}
            segments={12}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          {high
            ? [0, 1, 2, 3].map((spoke) => (
                <Box
                  key={spoke}
                  rotation={[0, 0, (spoke * Math.PI) / 4]}
                  size={[0.11, 0.012, 0.024]}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              ))
            : null}
          <Box
            position={[0.045, 0, 0.02]}
            size={[0.02, 0.02, 0.026]}
            color={IRON_PALE}
            finish="iron"
            castShadow={false}
          />
        </group>
        {high ? (
          <Strut
            from={[0.06, 0.08, 0]}
            to={[0.12, 0.08, 0]}
            radius={0.008}
            color={IRON_PALE}
            segments={5}
          />
        ) : null}
      </group>

      {/* the key on its way to whichever drawer the hash names */}
      <group ref={key} position={HASH_MOUTH}>
        <SpiceJar
          radius={0.055}
          height={0.13}
          contents={color}
          active={active}
          detail={detail}
          glow={0.45}
        />
      </group>
    </group>
  );
}
