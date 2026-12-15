/**
 * Dynamic array — the rack rebuilt double-size.
 *
 * The last bay fills, a rack twice as wide is laid out behind it, and every
 * billet is carried across once. Bay 0 of both racks sits at the same x, so the
 * copy reads as a straight move backwards.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Billet,
  CHARRED,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_LIGHT,
  TIMBER_PALE,
  ease,
  lit,
  settle,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const GROW_PITCH = 0.115;

/** Bay 0 of BOTH racks sits here, so a copy is a straight move backwards. */
const GROW_X0 = -0.4025;

const GROW_COUNT = 4;

const GROW_CAPACITY = 8;

const GROW_OLD_Z = 0.2;

const GROW_NEW_Z = -0.17;

const GROW_PANEL_X = 0.505;

/** Seconds for one full grow: extend, carry four, hold, start over. */
const GROW_CYCLE = 5.4;

/** Rest height of a billet's centre in a bay. */
const GROW_REST_Y = 0.22;

const bayX = (index: number) => GROW_X0 + index * GROW_PITCH;

export function WoodboxAnchor({ color, active, detail }: AnchorProps) {
  const panel = useRef<THREE.Group>(null);
  const count = useRef<THREE.Group>(null);
  const capacity = useRef<THREE.Group>(null);
  const logs = useRef<(THREE.Group | null)[]>([]);
  const high = detail === 'high';
  const seed = 'dynamic-array';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const u = active ? (time % GROW_CYCLE) / GROW_CYCLE : -1;
    // The panel travels out BEFORE anything moves: capacity doubles first.
    const grown = u < 0 ? 1 : ease((u - 0.02) / 0.14) - ease((u - 0.87) / 0.1);

    if (panel.current) panel.current.position.x = GROW_PANEL_X - (1 - grown) * 0.46;
    // The capacity flag jumps a whole rack-length, not a slot: 4 doubles to 8.
    if (capacity.current) {
      capacity.current.position.x = bayX(GROW_COUNT - 0.5 + grown * GROW_COUNT);
    }

    let landed = 0;
    logs.current.forEach((group, index) => {
      if (!group) return;
      if (u < 0) {
        // Idle: the old rack still holds all four, breathing rather than frozen.
        const drift = Math.sin(time * 0.7 + index * 1.1) * 0.005;
        group.position.set(bayX(index), GROW_REST_Y + drift, GROW_OLD_Z);
        group.rotation.set(0, drift * 4, 0);
        return;
      }
      const start = 0.22 + index * 0.13;
      const carry = ease((u - start) / 0.14);
      // The reset is hidden: each billet sinks below the rack's rim, and comes
      // back up in the old rack. What is on screen is only ever the carry.
      const under = ease((u - 0.88 - index * 0.012) / 0.045);
      const back = ease((u - 0.94 - index * 0.012) / 0.045);
      const hidden = Math.max(0, under - back);

      group.position.x = bayX(index);
      group.position.z = back > 0 ? GROW_OLD_Z : GROW_OLD_Z + (GROW_NEW_Z - GROW_OLD_Z) * carry;
      group.position.y =
        GROW_REST_Y +
        Math.sin(Math.PI * carry) * 0.15 +
        settle((u - start - 0.14) / 0.12, 0.03) -
        hidden * 0.36;
      // A log turns in the hand as it is carried, and is set down square.
      group.rotation.y = Math.sin(Math.PI * carry) * 0.55 * (back > 0 ? 0 : 1);
      group.rotation.z = Math.sin(Math.PI * carry) * 0.16 * (back > 0 ? 0 : 1);
      if (carry > 0.98 && back <= 0) landed += 1;
    });

    // The count marker only ever advances by one bay, and only once a log lands.
    if (count.current) {
      const filled = u < 0 ? 0 : landed;
      const target = bayX(filled - 0.5);
      count.current.position.x += (target - count.current.position.x) * 0.22;
    }
  });

  const tray = (bays: number, centre: number, z: number, depth: number, front: string) => (
    <group position={[centre, 0, z]}>
      <Box
        position={[0, 0.03, 0]}
        size={[bays * GROW_PITCH + 0.09, 0.06, depth]}
        color={TIMBER_DARK}
        finish="timber"
      />
      <Box
        position={[0, 0.22, -depth / 2 + 0.025]}
        size={[bays * GROW_PITCH + 0.09, 0.33, 0.05]}
        color={TIMBER}
        finish="timber"
      />
      <Box
        position={[0, 0.15, depth / 2 - 0.025]}
        size={[bays * GROW_PITCH + 0.09, 0.19, 0.05]}
        color={front}
        finish="timber"
      />
      <Box
        position={[-(bays * GROW_PITCH) / 2 - 0.02, 0.22, 0]}
        size={[0.05, 0.33, depth]}
        color={TIMBER}
        finish="timber"
      />
      {Array.from({ length: bays - 1 }, (_, index) => (
        <Box
          key={`divider${index}`}
          position={[(index + 1 - bays / 2) * GROW_PITCH, 0.19, 0]}
          size={[0.012, 0.26, depth - 0.08]}
          color={shade(TIMBER_PALE, -0.2)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {high
        ? [-1, 1].flatMap((sz) =>
            [0.09, 0.35].map((y) => (
              <Box
                key={`strap${sz}${y}`}
                position={[-(bays * GROW_PITCH) / 2 - 0.02, y, sz * (depth / 2 - 0.05)]}
                size={[0.07, 0.04, 0.02]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            )),
          )
        : null}
      {high
        ? [-1, 1].map((sx) => (
            <Box
              key={`skid${sx}`}
              position={[sx * (bays * GROW_PITCH) * 0.3, 0.0, 0]}
              size={[0.07, 0.02, depth + 0.03]}
              color={CHARRED}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
      {/* bay pips burnt into the front board: the index, not a decoration */}
      {high
        ? Array.from({ length: bays }, (_, index) => (
            <Box
              key={`pip${index}`}
              position={[(index + 0.5 - bays / 2) * GROW_PITCH, 0.09, depth / 2]}
              size={[0.05, 0.012, 0.012]}
              color={CHARRED}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );

  return (
    <group>
      {/* the new rack: twice as long, and empty until every log is carried over */}
      {tray(GROW_CAPACITY, bayX((GROW_CAPACITY - 1) / 2), GROW_NEW_Z, 0.3, TIMBER_LIGHT)}

      {/* the old rack, full and about to be abandoned */}
      {tray(GROW_COUNT, bayX((GROW_COUNT - 1) / 2), GROW_OLD_Z, 0.27, shade(TIMBER, 0.04))}

      {/* growth rails the end panel travels out along */}
      {[-0.1, 0.1].map((z) => (
        <Cylinder
          key={`slide${z}`}
          position={[0.24, 0.42, GROW_NEW_Z + z]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.011}
          radiusBottom={0.011}
          height={0.62}
          segments={8}
          color={IRON_PALE}
          finish="iron"
        />
      ))}

      {/* the four logs being copied across, one at a time */}
      {Array.from({ length: GROW_COUNT }, (_, index) => (
        <group
          key={`log${index}`}
          ref={(node) => {
            logs.current[index] = node;
          }}
          position={[bayX(index), GROW_REST_Y, GROW_OLD_Z]}
        >
          <Billet
            position={[0, 0, 0]}
            radius={0.043}
            length={0.38}
            seed={seed}
            salt={index}
            segments={8}
            showFaces={high}
            rings={high}
            faceColor={index === 0 ? shade(color, 0.2) : TIMBER_PALE}
          />
        </group>
      ))}

      {/* the end panel that just travelled out, on its rollers */}
      <group ref={panel} position={[GROW_PANEL_X, 0, GROW_NEW_Z]}>
        <Box
          position={[0, 0.22, 0]}
          size={[0.05, 0.4, 0.3]}
          color={TIMBER_LIGHT}
          finish="timber"
          {...lit(color, active, 0.14, 0.55)}
        />
        <Box
          position={[0.035, 0.42, 0]}
          size={[0.03, 0.045, 0.3]}
          color={IRON}
          finish="iron"
          castShadow={false}
        />
        <Ring
          position={[0.05, 0.22, 0]}
          radius={0.045}
          tube={0.011}
          rotation={[0, Math.PI / 2, 0]}
          color={PALETTE.brass}
          {...lit(color, active, 0.15, 0.9)}
        />
        {high
          ? [-0.1, 0.1].map((z) => (
              <Cylinder
                key={`roller${z}`}
                position={[-0.02, 0.42, z]}
                rotation={[Math.PI / 2, 0, 0]}
                radiusTop={0.02}
                radiusBottom={0.02}
                height={0.024}
                segments={10}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            ))
          : null}
        {high ? (
          <Box
            position={[0, 0.05, 0]}
            size={[0.06, 0.03, 0.3]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* the gantry the tally hangs from, over the new rack */}
      {[-0.52, 0.52].map((x) => (
        <group key={`upright${x}`}>
          <Box
            position={[x, 0.45, GROW_NEW_Z - 0.16]}
            size={[0.07, 0.9, 0.07]}
            color={TIMBER}
            finish="timber"
          />
          {high ? (
            <Strut
              from={[x, 0.72, GROW_NEW_Z - 0.16]}
              to={[x - Math.sign(x) * 0.18, 0.87, GROW_NEW_Z - 0.16]}
              radius={0.016}
              color={TIMBER_DARK}
              finish="timber"
              segments={6}
            />
          ) : null}
        </group>
      ))}
      <Box
        position={[0, 0.92, GROW_NEW_Z - 0.16]}
        size={[1.16, 0.08, 0.09]}
        color={TIMBER_DARK}
        finish="timber"
      />
      {high ? (
        <Box
          position={[0, 0.97, GROW_NEW_Z - 0.16]}
          size={[1.08, 0.025, 0.12]}
          color={shade(TIMBER_DARK, 0.1)}
          finish="timber"
          castShadow={false}
        />
      ) : null}

      {/* count and capacity, kept on a tally board — the two numbers that differ */}
      <group position={[0, 0.74, GROW_NEW_Z - 0.16]}>
        <Box
          size={[GROW_CAPACITY * GROW_PITCH + 0.08, 0.09, 0.03]}
          position={[bayX((GROW_CAPACITY - 1) / 2), 0, 0]}
          color={TIMBER_DARK}
          finish="timber"
          castShadow={false}
        />
        {high
          ? Array.from({ length: GROW_CAPACITY }, (_, index) => (
              <Cylinder
                key={`peg${index}`}
                position={[bayX(index), 0, 0.03]}
                rotation={[Math.PI / 2, 0, 0]}
                radiusTop={0.008}
                radiusBottom={0.008}
                height={0.05}
                segments={6}
                color={TIMBER_PALE}
                finish="polishedTimber"
                castShadow={false}
              />
            ))
          : null}
        <group ref={count} position={[bayX(-0.5), 0, 0]}>
          <Box
            position={[0, -0.07, 0.03]}
            size={[0.02, 0.07, 0.02]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[0, -0.115, 0.03]}
            radius={0.022}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            {...lit(color, active, 0.2, 0.9)}
            castShadow={false}
          />
        </group>
        <group ref={capacity} position={[bayX(GROW_COUNT - 0.5), 0, 0]}>
          <Box
            position={[0, 0.075, 0.03]}
            size={[0.018, 0.09, 0.018]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
          <Box
            position={[0.03, 0.105, 0.03]}
            size={[0.055, 0.04, 0.008]}
            color={color}
            finish="fabric"
            {...lit(color, active, 0.2, 1.0)}
            castShadow={false}
          />
        </group>
      </group>

      {/* the spare panel leaning by, ready for the doubling after this one */}
      <group position={[-0.57, 0.3, 0.05]} rotation={[0, 0.18, -0.22]}>
        <Box size={[0.05, 0.58, 0.36]} color={shade(TIMBER_LIGHT, -0.06)} finish="timber" />
        {high ? (
          <Box
            position={[-0.035, 0.16, 0]}
            size={[0.025, 0.05, 0.36]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ) : null}
        {high ? (
          <Box
            position={[-0.035, -0.16, 0]}
            size={[0.025, 0.05, 0.36]}
            color={IRON}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}
