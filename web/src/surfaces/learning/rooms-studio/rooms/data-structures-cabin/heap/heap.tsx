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
import { Box, Cylinder, SoftBox, Sphere, Surface } from '@linearbits/rooms-3d/shared/primitives';
import { unitTorus } from '@linearbits/rooms-3d/shared/primitives';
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

const HOIST_BEAM_Y = 1.1;

const HOIST_UPPER_Y = 0.925;

const HOIST_UPPER_R = 0.075;

const HOIST_LOWER_Y = 0.7;

const HOIST_LOWER_R = 0.055;

/** Rope centreline, riding proud of a sheave rim by its own radius. */
const HOIST_ROPE = 0.014;

/** Gap between the blocks — the lift has to stay well short of closing it. */
const HOIST_DROP = HOIST_UPPER_Y - HOIST_LOWER_Y;

const HOIST_LIFT = 0.055;

/**
 * The three places a load can hang: the hook, and the two below it.
 *
 * Place 0 is the top of the heap and the only one within reach. 1 and 2 are its
 * children, and nothing about their order is promised — which is why 2 hangs
 * higher than 1 here and it still reads correctly.
 */
const SIFT_PLACES = [
  { x: 0, y: 0.475, z: 0 },
  { x: -0.37, y: 0.39, z: -0.14 },
  { x: 0.39, y: 0.33, z: -0.08 },
];

/**
 * A sift is a run of pairwise swaps with a PARENT, never a rotation: swap with
 * the parent below the top, then swap into the top. Alternating those two swaps
 * returns the loft to its starting order after six rounds, so the loop closes —
 * and on the way each sack takes its turn at the hook and is pushed back down by
 * the next one, which is exactly what repeated pushes do to a heap.
 */
const SIFT_SWAPS: [number, number][] = [
  [1, 2],
  [0, 1],
];

const SIFT_ROUNDS = 6;

/** Swaps per pass that bring a load up onto the hook, and so wind the blocks. */
const HAULS_PER_PASS = SIFT_SWAPS.filter((swap) => swap.includes(0)).length;

/** Seconds for one swap. */
const SIFT_CYCLE = 2.7;

/** Unit length of a hanging line, before it is scaled to reach the beam. */
const SACK_LINE = 1;

/** Pulley wheel about its own axle, so a parent group can simply spin it. */
function SheaveWheel({
  radius,
  width,
  detail,
}: {
  radius: number;
  width: number;
  detail: 'low' | 'high';
}) {
  const ribs = detail === 'high' ? 3 : 2;
  return (
    <group>
      <Cylinder
        radiusTop={radius * 0.86}
        radiusBottom={radius * 0.86}
        height={width}
        segments={14}
        color={IRON}
        finish="iron"
      />
      {[-1, 1].map((side) => (
        <Cylinder
          key={side}
          position={[0, (side * width) / 2, 0]}
          radiusTop={radius}
          radiusBottom={radius}
          height={width * 0.26}
          segments={14}
          color={shade(IRON, 0.1)}
          finish="iron"
          castShadow={false}
        />
      ))}
      {/* ribs raised off the face — without them a turning wheel reads as still */}
      {Array.from({ length: ribs }, (_, index) => (
        <Box
          key={`rib${index}`}
          position={[0, width * 0.8, 0]}
          rotation={[0, (index * Math.PI) / ribs, 0]}
          size={[radius * 1.5, width * 0.24, radius * 0.16]}
          color={IRON_PALE}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Cylinder
        position={[0, width * 0.94, 0]}
        radiusTop={radius * 0.24}
        radiusBottom={radius * 0.24}
        height={width * 0.34}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A grain sack, modelled downward from its neck so it can hang off a hook or a
 * line. The heavier the sack, the further the cloth sags around the load.
 */
function Sack({
  radius,
  seed,
  salt,
  cloth,
  collar = HEMP,
  emissive,
  emissiveIntensity,
  detail,
}: {
  radius: number;
  seed: string;
  salt: number;
  cloth: string;
  collar?: string;
  emissive?: string;
  emissiveIntensity?: number;
  detail: 'low' | 'high';
}) {
  const high = detail === 'high';
  const sag = seededRange(seed, salt, 1.08, 1.2);
  return (
    <group>
      {/* the gathered neck, and the cord that closes it */}
      <Cylinder
        position={[0, -radius * 0.2, 0]}
        radiusTop={radius * 0.3}
        radiusBottom={radius * 0.66}
        height={radius * 0.42}
        segments={10}
        color={shade(cloth, 0.08)}
        finish="fabric"
      />
      <Cylinder
        position={[0, -radius * 0.12, 0]}
        radiusTop={radius * 0.36}
        radiusBottom={radius * 0.36}
        height={radius * 0.12}
        segments={10}
        color={collar}
        finish="fabric"
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
        castShadow={false}
      />
      {/* the body, and the weight that has settled into the bottom of it */}
      <Sphere
        position={[0, -radius * sag, 0]}
        radius={radius}
        segments={high ? 14 : 10}
        scale={[1, sag * 0.92, 0.94]}
        color={cloth}
        finish="fabric"
      />
      <Sphere
        position={[0, -radius * sag * 1.42, 0]}
        radius={radius * 0.82}
        segments={high ? 12 : 8}
        scale={[1.04, 0.66, 0.98]}
        color={shade(cloth, -0.1)}
        finish="fabric"
        castShadow={false}
      />
      {high
        ? [-1, 1].map((side) => (
            <Sphere
              key={side}
              position={[side * radius * 0.55, -radius * 0.34, 0]}
              radius={radius * 0.2}
              segments={8}
              scale={[1, 0.7, 0.8]}
              color={shade(cloth, -0.05)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      {high ? (
        <>
          {/* the knot in the cord, and the stencil stamped on the hessian */}
          <Sphere
            position={[radius * 0.3, -radius * 0.1, radius * 0.28]}
            radius={radius * 0.16}
            segments={7}
            color={shade(collar, -0.12)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            position={[0, -radius * sag * 0.95, radius * 0.9]}
            rotation={[0.1, 0, 0]}
            size={[radius * 0.9, radius * 0.34, 0.008]}
            color={shade(cloth, -0.3)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            position={[-radius * 0.66, -radius * sag * 1.3, radius * 0.6]}
            rotation={[0, 0.4, 0.3]}
            size={[radius * 0.42, radius * 0.36, 0.008]}
            color={shade(cloth, 0.12)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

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

      {/* the lightest load of all, never worth lifting off the deck */}
      <group position={[0.4, 0, 0.2]} rotation={[0, -0.22, 0]}>
        <Box
          position={[0, 0.095, 0]}
          size={[0.28, 0.19, 0.24]}
          color={shade(TIMBER, -0.06)}
          finish="timber"
        />
        {high
          ? [-0.05, 0.05].map((y) => (
              <Box
                key={`slat${y}`}
                position={[0, 0.095 + y, 0.125]}
                size={[0.29, 0.05, 0.012]}
                color={TIMBER_PALE}
                finish="timber"
                castShadow={false}
              />
            ))
          : null}
        {high
          ? [-1, 1].map((sx) => (
              <Box
                key={`band${sx}`}
                position={[sx * 0.145, 0.095, 0]}
                size={[0.012, 0.2, 0.25]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            ))
          : null}
        {high ? (
          <Sphere
            position={[0, 0.2, 0]}
            radius={0.026}
            segments={8}
            color={IRON_PALE}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* two sacks flat on the deck, and the cleat the fall is made fast to */}
      {high
        ? [-0.3, -0.1].map((x, index) => (
            <group
              key={x}
              position={[x, 0.055, 0.24]}
              rotation={[0, seededRange(seed, 40 + index, -0.5, 0.5), 0]}
            >
              <Sphere
                radius={0.11}
                segments={10}
                scale={[1.1, 0.42, 0.8]}
                color={shade(PALETTE.linen, -0.3)}
                finish="fabric"
                castShadow={false}
              />
              <Sphere
                position={[0.1, 0.01, 0]}
                radius={0.045}
                segments={8}
                scale={[1, 0.6, 0.9]}
                color={shade(PALETTE.linen, -0.24)}
                finish="fabric"
                castShadow={false}
              />
              <Cylinder
                position={[0.13, 0.01, 0]}
                radiusTop={0.014}
                radiusBottom={0.014}
                height={0.03}
                segments={6}
                rotation={[0, 0, Math.PI / 2]}
                color={HEMP}
                finish="fabric"
                castShadow={false}
              />
            </group>
          ))
        : null}
      {/* the loft's tally, chalked on the post: three loads, one hook */}
      {high ? (
        <group position={[0.55, 0.62, 0.06]}>
          <Box size={[0.02, 0.2, 0.15]} color={CHARRED} finish="timber" castShadow={false} />
          {[0.05, 0, -0.05].map((y, index) => (
            <Box
              key={y}
              position={[0.012, y, index === 0 ? 0.03 : -0.02]}
              size={[0.006, 0.02, 0.05]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
          ))}
          <Box
            position={[0.012, 0.05, -0.045]}
            size={[0.006, 0.012, 0.06]}
            color={color}
            finish="paintedTrim"
            {...lit(color, active, 0.2, 1)}
            castShadow={false}
          />
        </group>
      ) : null}
      {/* a spare coil hung on the near post, and the rope's own becket */}
      {high ? (
        <group position={[-0.55, 0.62, 0.1]}>
          <Ring
            radius={0.07}
            tube={0.014}
            rotation={[0, Math.PI / 2, 0]}
            color={shade(HEMP, -0.04)}
          />
          <Ring
            position={[0, -0.02, 0.01]}
            radius={0.06}
            tube={0.012}
            rotation={[0, Math.PI / 2, 0.2]}
            color={shade(HEMP, 0.08)}
          />
          <Cylinder
            position={[0, 0.07, 0]}
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.012}
            radiusBottom={0.012}
            height={0.06}
            segments={6}
            color={IRON_PALE}
            finish="iron"
            castShadow={false}
          />
        </group>
      ) : null}
      {high ? (
        <group position={[-0.55, 0.16, 0.16]}>
          <Box size={[0.05, 0.03, 0.16]} color={IRON} finish="iron" castShadow={false} />
          {[-1, 1].map((side) => (
            <Cylinder
              key={side}
              position={[0, 0.02, side * 0.06]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.014}
              radiusBottom={0.014}
              height={0.05}
              segments={6}
              color={IRON_PALE}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Cylinder
            position={[0, -0.02, 0]}
            radiusTop={0.03}
            radiusBottom={0.03}
            height={0.05}
            segments={8}
            color={shade(HEMP, -0.06)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}
