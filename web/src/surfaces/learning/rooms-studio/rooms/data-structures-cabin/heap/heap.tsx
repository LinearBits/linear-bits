/**
 * Heap — the rope-and-pulley hoist.
 *
 * The heaviest sack sifts up to the hook and only that one is ever within
 * reach. The two places below it are in no order at all, which is why the
 * lighter of them hangs higher.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  unitTorus,
} from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  HEMP,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  TIMBER,
  TIMBER_DARK,
  alive,
  ease,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';
import { HeapDeckProps } from './heapDeckProps';
import {
  HAULS_PER_PASS,
  HOIST_BEAM_Y,
  HOIST_DROP,
  HOIST_LIFT,
  HOIST_LOWER_R,
  HOIST_LOWER_Y,
  HOIST_ROPE,
  HOIST_UPPER_R,
  HOIST_UPPER_Y,
  SACK_LINE,
  SIFT_CYCLE,
  SIFT_PLACES,
  SIFT_ROUNDS,
  SIFT_SWAPS,
  Sack,
  SheaveWheel,
} from './heapParts';

export function PulleyHoistAnchor({ color, active, detail }: AnchorProps) {
  const load = useRef<THREE.Group>(null);
  const fall = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const lower = useRef<THREE.Group>(null);
  const drum = useRef<THREE.Group>(null);
  const pawl = useRef<THREE.Group>(null);
  const sacks = useRef<(THREE.Group | null)[]>([]);
  const lines = useRef<(THREE.Group | null)[]>([]);
  const high = detail === 'high';
  const seed = 'heap';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const s = time / SIFT_CYCLE;
    const round = Math.floor(s) % SIFT_ROUNDS;
    // Replay the swaps from the top of the loop, so the arrangement is a pure
    // function of the clock and two mounts never disagree about it.
    const place = [0, 1, 2];
    for (let r = 0; r < round; r += 1) {
      const [a, b] = SIFT_SWAPS[r % SIFT_SWAPS.length]!;
      const first = place.indexOf(a);
      const second = place.indexOf(b);
      place[first] = b;
      place[second] = a;
    }
    const [from, to] = SIFT_SWAPS[round % SIFT_SWAPS.length]!;
    const k = active ? ease(((s % 1) - 0.15) / 0.62) : 0;

    let hauling = 0;
    sacks.current.forEach((group, index) => {
      if (!group) return;
      const at = place[index];
      if (at === undefined) return;
      const goes = at === from ? to : at === to ? from : at;
      const start = SIFT_PLACES[at];
      const end = SIFT_PLACES[goes];
      if (!start || !end) return;
      // The one climbing passes in front; the one it displaces goes behind. Two
      // loads that swap through the same plane read as one load blinking.
      const climbing = goes < at;
      const arc = Math.sin(Math.PI * k);
      group.position.x = start.x + (end.x - start.x) * k;
      group.position.y = start.y + (end.y - start.y) * k + arc * (climbing ? 0.1 : -0.05);
      group.position.z = start.z + (end.z - start.z) * k + arc * (climbing ? 0.22 : -0.12);
      group.rotation.z = arc * (climbing ? -0.14 : 0.1) + Math.sin(time * 0.9 + index * 2) * 0.02;
      if (goes === 0) hauling = k;

      const line = lines.current[index];
      if (line) {
        // The line is made fast over the beam, so it shortens as the load rises
        // rather than travelling with it.
        line.scale.y = alive((HOIST_BEAM_Y - 0.07 - group.position.y) / SACK_LINE);
      }
    });

    // The blocks only work while something is coming up onto the hook.
    const rise = hauling * HOIST_LIFT;
    if (load.current) {
      load.current.position.y = HOIST_LOWER_Y + rise;
      load.current.rotation.z = active ? Math.sin(time * 1.05) * 0.025 : 0;
    }
    if (fall.current) fall.current.scale.y = alive(1 - rise / HOIST_DROP);
    // Wind by the hauls finished so far plus the one under way. Scaling by the
    // clock instead made the wheels spin faster the longer the room stayed open.
    const rounds = Math.floor(s);
    let hauled = Math.floor(rounds / SIFT_SWAPS.length) * HAULS_PER_PASS;
    for (let r = 0; r < rounds % SIFT_SWAPS.length; r += 1) {
      if (SIFT_SWAPS[r]!.includes(0)) hauled += 1;
    }
    const turn = active ? 2.2 * (0.35 * s + hauled + hauling) : 0;
    if (upper.current) upper.current.rotation.y = turn;
    if (lower.current) lower.current.rotation.y = -turn * 0.7;
    if (drum.current) drum.current.rotation.y = turn * 1.9;
    // The ratchet is what holds a gain: it clicks over one tooth at a time.
    if (pawl.current)
      pawl.current.rotation.z = -0.5 + (active ? Math.abs(Math.sin(turn * 4)) * 0.22 : 0);
  });

  return (
    <group>
      {/* the loft frame: two posts under one heavy beam */}
      {[-0.55, 0.55].map((x) => (
        <group key={`post${x}`}>
          <SoftBox
            position={[x, 0.035, 0]}
            size={[0.24, 0.07, 0.32]}
            radius={0.02}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box position={[x, 0.54, 0]} size={[0.1, 1.0, 0.1]} color={TIMBER} finish="timber" />
          {high ? (
            <Strut
              from={[x, 0.79, 0]}
              to={[x - Math.sign(x) * 0.24, 1.04, 0]}
              radius={0.02}
              color={TIMBER}
              finish="timber"
              segments={6}
            />
          ) : null}
        </group>
      ))}
      <Box
        position={[0, HOIST_BEAM_Y, 0]}
        size={[1.3, 0.12, 0.18]}
        color={TIMBER_DARK}
        finish="timber"
      />
      <Box
        position={[0, HOIST_BEAM_Y + 0.075, 0]}
        size={[1.22, 0.03, 0.21]}
        color={shade(TIMBER_DARK, 0.12)}
        finish="timber"
        castShadow={false}
      />
      {/* one bare rafter behind it, so the beam reads as a roof and not a rail */}
      {high ? (
        <Box
          position={[0, 1.0, -0.28]}
          rotation={[0, 0, 0.07]}
          size={[1.22, 0.07, 0.09]}
          color={shade(TIMBER, -0.12)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
      {high
        ? [-0.42, 0.42].map((x) => (
            <Box
              key={`strap${x}`}
              position={[x, HOIST_BEAM_Y, 0]}
              size={[0.03, 0.14, 0.2]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}

      {/* the standing block, shackled under the beam: this one never moves */}
      <Ring position={[0, 1.025, 0]} radius={0.024} tube={0.009} color={IRON} />
      <group position={[0, HOIST_UPPER_Y, 0]}>
        {[-0.105, 0.105].map((y) => (
          <Box
            key={`yoke${y}`}
            position={[0, y, 0]}
            size={[0.26, 0.026, 0.075]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ))}
        {[-0.12, 0.12].map((x) => (
          <Box
            key={`cheek${x}`}
            position={[x, 0, 0]}
            size={[0.022, 0.21, 0.075]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ))}
        <group rotation={[Math.PI / 2, 0, 0]}>
          <group ref={upper}>
            <SheaveWheel radius={HOIST_UPPER_R} width={0.05} detail={detail} />
          </group>
        </group>
        {/* the rope reeved over the sheave, leaving on the far side for the drum */}
        <mesh
          scale={HOIST_UPPER_R + HOIST_ROPE}
          geometry={unitTorus(HOIST_ROPE / (HOIST_UPPER_R + HOIST_ROPE), 6, 18, (Math.PI * 5) / 6)}
          castShadow={false}
        >
          <Surface color={HEMP} finish="fabric" />
        </mesh>
      </group>

      {/* the hauling part, led down to the windlass on the post */}
      <Strut
        from={[-0.077, 0.97, 0]}
        to={[-0.33, 0.66, 0.06]}
        radius={HOIST_ROPE}
        segments={6}
        color={shade(HEMP, -0.05)}
        finish="fabric"
        castShadow
      />
      <Strut
        from={[-0.33, 0.66, 0.06]}
        to={[-0.52, 0.42, 0.15]}
        radius={HOIST_ROPE}
        segments={6}
        color={shade(HEMP, -0.05)}
        finish="fabric"
      />

      {/* the windlass: the ratchet is what keeps the top of the heap in reach */}
      <group position={[-0.53, 0.36, 0.15]}>
        <Box
          position={[0, 0, -0.13]}
          size={[0.14, 0.17, 0.05]}
          color={TIMBER_DARK}
          finish="timber"
          castShadow={false}
        />
        <group rotation={[Math.PI / 2, 0, 0]}>
          <group ref={drum}>
            <Cylinder
              radiusTop={0.05}
              radiusBottom={0.05}
              height={0.17}
              segments={12}
              color={TIMBER}
              finish="timber"
            />
            {[-0.045, 0, 0.045].map((y) => (
              <Cylinder
                key={`coil${y}`}
                position={[0, y, 0]}
                radiusTop={0.062}
                radiusBottom={0.062}
                height={0.026}
                segments={12}
                color={HEMP}
                finish="fabric"
                castShadow={false}
              />
            ))}
            <Cylinder
              position={[0, 0.1, 0]}
              radiusTop={0.072}
              radiusBottom={0.072}
              height={0.016}
              segments={14}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
            {high
              ? Array.from({ length: 8 }, (_, index) => (
                  <Box
                    key={`tooth${index}`}
                    position={[
                      Math.cos((index / 8) * Math.PI * 2) * 0.072,
                      0.1,
                      Math.sin((index / 8) * Math.PI * 2) * 0.072,
                    ]}
                    rotation={[0, -(index / 8) * Math.PI * 2, 0]}
                    size={[0.028, 0.014, 0.016]}
                    color={IRON}
                    finish="iron"
                    castShadow={false}
                  />
                ))
              : null}
            <Box
              position={[0.055, 0.13, 0]}
              size={[0.12, 0.018, 0.02]}
              color={IRON_PALE}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.11, 0.165, 0]}
              radiusTop={0.016}
              radiusBottom={0.016}
              height={0.07}
              segments={8}
              color={PALETTE.leather}
              finish="fabric"
              castShadow={false}
            />
          </group>
        </group>
        {/* the pawl that drops into the ratchet, and holds whatever was gained */}
        <group ref={pawl} position={[-0.02, 0.12, 0.1]} rotation={[0, 0, -0.5]}>
          <Box size={[0.11, 0.018, 0.018]} color={IRON_PALE} finish="iron" castShadow={false} />
          {high ? (
            <Sphere
              position={[-0.055, 0, 0]}
              radius={0.014}
              segments={7}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
          ) : null}
        </group>
      </group>

      {/* the rising part of the fall: hauling in shortens it, it does not travel */}
      <group ref={fall} position={[0, HOIST_UPPER_Y, 0]}>
        <Strut
          from={[HOIST_UPPER_R + HOIST_ROPE, 0, 0]}
          to={[HOIST_LOWER_R + HOIST_ROPE, -HOIST_DROP, 0]}
          radius={HOIST_ROPE}
          segments={6}
          color={HEMP}
          finish="fabric"
          castShadow
        />
      </group>
      <Ring position={[-0.105, 1.03, 0]} radius={0.02} tube={0.008} color={IRON} />

      {/* everything the hook carries — the running block, and the heaviest sack */}
      <group ref={load} position={[0, HOIST_LOWER_Y, 0]}>
        {/* the standing part: made fast in the beam, so it slides up out of sight */}
        <Strut
          from={[-HOIST_LOWER_R - HOIST_ROPE, 0, 0]}
          to={[-0.115, HOIST_BEAM_Y - HOIST_LOWER_Y, 0]}
          radius={HOIST_ROPE}
          segments={6}
          color={shade(HEMP, -0.06)}
          finish="fabric"
          castShadow
        />
        {[-0.082, 0.082].map((y) => (
          <Box
            key={`yoke${y}`}
            position={[0, y, 0]}
            size={[0.216, 0.024, 0.065]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ))}
        {[-0.098, 0.098].map((x) => (
          <Box
            key={`cheek${x}`}
            position={[x, 0, 0]}
            size={[0.02, 0.16, 0.065]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ))}
        <group rotation={[Math.PI / 2, 0, 0]}>
          <group ref={lower}>
            <SheaveWheel radius={HOIST_LOWER_R} width={0.044} detail={detail} />
          </group>
        </group>
        <mesh
          rotation={[0, 0, Math.PI]}
          scale={HOIST_LOWER_R + HOIST_ROPE}
          geometry={unitTorus(HOIST_ROPE / (HOIST_LOWER_R + HOIST_ROPE), 6, 14, Math.PI)}
          castShadow={false}
        >
          <Surface color={HEMP} finish="fabric" />
        </mesh>

        {/* the hook: whatever is on it is the only thing anyone can take */}
        <Cylinder
          position={[0, -0.115, 0]}
          radiusTop={0.015}
          radiusBottom={0.013}
          height={0.07}
          segments={8}
          color={IRON_PALE}
          finish="iron"
        />
        <mesh
          position={[0, -0.193, 0]}
          rotation={[0, 0, Math.PI * 0.78]}
          scale={0.044}
          geometry={unitTorus(0.013 / 0.044, 6, 16, Math.PI * 1.5)}
          castShadow={false}
        >
          <Surface color={IRON_PALE} finish="iron" {...lit(color, active, 0.12, 0.8)} />
        </mesh>
        {high ? (
          <Box
            position={[0.02, -0.215, 0]}
            rotation={[0, 0, 0.5]}
            size={[0.05, 0.012, 0.012]}
            color={shade(IRON_PALE, 0.16)}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* three loads on three lines, swapping their way up towards the hook */}
      {SIFT_PLACES.map((place, index) => (
        <group
          key={index}
          ref={(node) => {
            sacks.current[index] = node;
          }}
          position={[place.x, place.y, place.z]}
        >
          <group
            ref={(node) => {
              lines.current[index] = node;
            }}
            position={[0, 0.02, 0]}
            scale={[1, (HOIST_BEAM_Y - 0.07 - place.y) / SACK_LINE, 1]}
          >
            <Cylinder
              position={[0, SACK_LINE / 2, 0]}
              radiusTop={0.011}
              radiusBottom={0.011}
              height={SACK_LINE}
              segments={5}
              color={shade(HEMP, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          </group>
          {high ? (
            <Ring
              position={[0, 0.03, 0]}
              radius={0.019}
              tube={0.006}
              rotation={[Math.PI / 2, 0, 0]}
              color={shade(HEMP, -0.2)}
            />
          ) : null}
          <Sack
            radius={index === 0 ? 0.13 : 0.115}
            seed={seed}
            salt={5 + index * 13}
            cloth={shade(
              PALETTE.linen,
              index === 0 ? -0.2 : seededRange(seed, index * 13 + 2, -0.34, -0.16),
            )}
            collar={index === 0 ? color : HEMP}
            detail={detail}
            {...(index === 0 ? lit(color, active, 0.3, 1.25) : {})}
          />
          {high && index === 0 ? (
            <Box
              position={[0, -0.17, 0.115]}
              rotation={[0.16, 0, 0.08]}
              size={[0.17, 0.032, 0.01]}
              color={color}
              finish="fabric"
              {...lit(color, active, 0.35, 1.4)}
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      <HeapDeckProps color={color} active={active} high={high} seed={seed} />
    </group>
  );
}
