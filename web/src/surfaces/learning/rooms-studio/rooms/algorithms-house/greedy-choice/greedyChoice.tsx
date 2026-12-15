/**
 * Mr Krabs — greedy choice.
 *
 * The biggest available gold coin is grabbed first, every time.
 */

import { useRef, type Ref } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { Coin, Cone, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

const CRAB_RED = '#d93b32';

/** One of six legs: a hip that swings and a knee that folds under the shell. */
function CrabLeg({
  side,
  index,
  hip,
  knee,
}: {
  side: 1 | -1;
  index: number;
  hip: Ref<THREE.Group>;
  knee: Ref<THREE.Group>;
}) {
  const z = 0.1 - index * 0.1;
  // Splayed outwards, not inwards: `side` is the x the leg hangs from, and a
  // rotation about Z of the same sign is what carries the foot away from it.
  return (
    <group ref={hip} position={[side * 0.2, 0.19, z]} rotation={[0, 0, side * 0.62]}>
      <Cylinder
        position={[0, -0.06, 0]}
        radiusTop={0.026}
        radiusBottom={0.019}
        height={0.12}
        segments={7}
        color={CRAB_RED}
        finish="ceramic"
      />
      <group ref={knee} position={[0, -0.12, 0]}>
        <Sphere radius={0.024} segments={7} color={shade(CRAB_RED, 0.12)} finish="ceramic" />
        <Cylinder
          position={[0, -0.055, 0]}
          radiusTop={0.017}
          radiusBottom={0.009}
          height={0.11}
          segments={7}
          color={shade(CRAB_RED, -0.12)}
          finish="ceramic"
        />
      </group>
    </group>
  );
}

export function MrKrabsGreedyAnchor({ color, active, detail }: AnchorProps) {
  const bodyRef = useRef<THREE.Group>(null);
  const claw = useRef<THREE.Group>(null);
  const pincer = useRef<THREE.Group>(null);
  const smallClaw = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Group>(null);
  const eyes = useRef<(THREE.Group | null)[]>([]);
  const hips = useRef<(THREE.Group | null)[]>([]);
  const knees = useRef<(THREE.Group | null)[]>([]);
  const prize = useRef<THREE.Group>(null);
  const fine = detail === 'high';
  const legs = fine ? 3 : 2;

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const grab = active ? (Math.sin(time * 2.8) + 1) * 0.5 : 0;
    if (claw.current) claw.current.rotation.z = -0.5 + grab * 0.42;
    // The claw closes on the grab, and never opens again on that coin — the
    // whole of the greedy choice, in one hinge.
    if (pincer.current) pincer.current.rotation.z = 0.16 + (1 - grab) * 0.55;
    if (smallClaw.current) smallClaw.current.rotation.z = 0.35 - grab * 0.3;
    if (jaw.current) jaw.current.rotation.x = grab * 0.4;
    if (prize.current) prize.current.position.y = active ? 0.48 + grab * 0.12 : 0.48;
    if (bodyRef.current) {
      // A crab's shuffle: sideways sway with a bob on each planted tripod.
      bodyRef.current.position.x = active ? Math.sin(time * 1.4) * 0.03 : 0;
      bodyRef.current.position.y = active ? Math.abs(Math.sin(time * 2.8)) * 0.018 : 0;
      bodyRef.current.rotation.z = active ? Math.sin(time * 1.4) * 0.05 : 0;
    }
    hips.current.forEach((hip, index) => {
      if (!hip) return;
      // Alternate tripod: legs on a side move against their own neighbours.
      const phase = active
        ? Math.sin(time * 2.8 + (index % 2 ? Math.PI : 0) + Math.floor(index / legs) * 0.5)
        : 0;
      const side = index < legs ? -1 : 1;
      hip.rotation.set(phase * 0.3, 0, side * (0.62 + phase * 0.12));
      const knee = knees.current[index];
      if (knee) knee.rotation.x = Math.max(0, -phase) * 0.5;
    });
    eyes.current.forEach((eye, index) => {
      if (!eye) return;
      // Both stalks lean toward the biggest coin on the table.
      eye.rotation.z = (index === 0 ? -1 : 1) * (0.12 + grab * 0.1);
      eye.rotation.x = -0.14 - grab * 0.12;
    });
  });

  return (
    <Stage color={color}>
      <Coin position={[-0.43, 0.19, 0.15]} radius={0.075} fine={fine} />
      <Coin position={[-0.23, 0.23, 0.02]} radius={0.1} fine={fine} />
      {fine ? <Coin position={[-0.04, 0.18, -0.22]} radius={0.06} /> : null}
      <group ref={prize} position={[0.33, 0.48, -0.03]}>
        <Coin position={[0, 0, 0]} radius={0.2} active={active} fine={fine} />
      </group>

      <group position={[-0.05, 0.08, 0.2]}>
        <group ref={bodyRef}>
          {/* Shell, shirt, belt: the manager, not just the crustacean. */}
          <Sphere
            position={[0, 0.4, 0]}
            radius={0.23}
            scale={[1.15, 0.85, 0.75]}
            segments={16}
            color={CRAB_RED}
            finish="ceramic"
          />
          <Sphere
            position={[0, 0.46, -0.04]}
            radius={0.2}
            scale={[1.05, 0.5, 0.6]}
            segments={12}
            color={shade(CRAB_RED, 0.12)}
            finish="ceramic"
          />
          <SoftBox
            size={[0.34, 0.23, 0.18]}
            radius={0.07}
            position={[0, 0.23, 0]}
            color="#4ea7c7"
            finish="fabric"
          />
          <Box
            size={[0.35, 0.035, 0.19]}
            position={[0, 0.14, 0]}
            color="#1d2226"
            finish="polishedTimber"
          />
          <Box
            size={[0.055, 0.04, 0.02]}
            position={[0, 0.14, 0.098]}
            color={PALETTE.brass}
            finish="brass"
          />
          {fine ? (
            <>
              <SoftBox
                size={[0.13, 0.05, 0.03]}
                radius={0.014}
                position={[0, 0.33, 0.088]}
                rotation={[0, 0, 0.2]}
                color="#3a8ba8"
                finish="fabric"
              />
              {[0.28, 0.22].map((y) => (
                <Sphere
                  key={y}
                  position={[0, y, 0.094]}
                  radius={0.014}
                  scale={[1, 1, 0.5]}
                  segments={7}
                  color="#f2ede0"
                  finish="ceramic"
                />
              ))}
              {[-0.12, 0.1].map((x) => (
                <Sphere
                  key={x}
                  position={[x, 0.52, 0.02]}
                  radius={0.03}
                  scale={[1, 0.5, 1]}
                  segments={8}
                  color={shade(CRAB_RED, -0.16)}
                  finish="ceramic"
                />
              ))}
            </>
          ) : null}

          {/* Eyes on stalks, each with a lid that leans with the stalk. */}
          {([-1, 1] as const).map((side, index) => (
            <group
              key={side}
              ref={(node) => {
                eyes.current[index] = node;
              }}
              position={[side * 0.11, 0.56, 0]}
            >
              <Cylinder
                position={[0, 0.11, 0]}
                radiusTop={0.021}
                radiusBottom={0.024}
                height={0.22}
                segments={8}
                color={CRAB_RED}
                finish="ceramic"
              />
              <Sphere
                position={[0, 0.25, 0]}
                radius={0.06}
                segments={12}
                color={PALETTE.lampCore}
                finish="glass"
              />
              <Sphere
                position={[0, 0.26, 0.052]}
                radius={0.022}
                scale={[1, 1, 0.5]}
                segments={9}
                color="#151515"
                finish="glass"
              />
              {fine ? (
                <SoftBox
                  size={[0.1, 0.03, 0.06]}
                  radius={0.012}
                  position={[0, 0.3, 0.018]}
                  rotation={[0.35, 0, 0]}
                  color={shade(CRAB_RED, -0.1)}
                  finish="ceramic"
                />
              ) : null}
            </group>
          ))}

          {/* Mouth, clear of the shirt collar: a fixed upper lip and a dropping jaw. */}
          <SoftBox
            size={[0.15, 0.035, 0.05]}
            radius={0.014}
            position={[0, 0.415, 0.155]}
            color={shade(CRAB_RED, -0.2)}
            finish="ceramic"
          />
          <group ref={jaw} position={[0, 0.4, 0.135]}>
            <SoftBox
              size={[0.13, 0.03, 0.05]}
              radius={0.012}
              position={[0, -0.022, 0.024]}
              color={shade(CRAB_RED, -0.28)}
              finish="ceramic"
            />
            {fine
              ? [-0.03, 0.03].map((x) => (
                  <Box
                    key={x}
                    size={[0.028, 0.028, 0.016]}
                    position={[x, -0.008, 0.045]}
                    color={PALETTE.linen}
                    finish="ceramic"
                  />
                ))
              : null}
          </group>

          {/* Legs, three a side at high detail. */}
          {Array.from({ length: legs * 2 }, (_, index) => (
            <CrabLeg
              key={index}
              side={index < legs ? -1 : 1}
              index={index % legs}
              hip={(node) => {
                hips.current[index] = node;
              }}
              knee={(node) => {
                knees.current[index] = node;
              }}
            />
          ))}

          {/* The big claw: upper arm, forearm, palm, and a pincer that snaps. */}
          <group ref={claw} position={[0.17, 0.44, 0.02]} rotation={[0, 0, -0.5]}>
            <Cylinder
              position={[0.09, 0.03, 0]}
              rotation={[0, 0, -1.1]}
              radiusTop={0.042}
              radiusBottom={0.05}
              height={0.2}
              segments={9}
              color={CRAB_RED}
              finish="ceramic"
            />
            <Sphere
              position={[0.2, 0.08, 0]}
              radius={0.05}
              segments={10}
              color={shade(CRAB_RED, 0.1)}
              finish="ceramic"
            />
            <Sphere
              position={[0.3, 0.11, 0]}
              radius={0.1}
              scale={[1.2, 0.72, 0.62]}
              segments={12}
              color="#e1483d"
              finish="ceramic"
            />
            <SoftBox
              size={[0.14, 0.045, 0.09]}
              radius={0.02}
              position={[0.4, 0.09, 0]}
              rotation={[0, 0, 0.12]}
              color="#e1483d"
              finish="ceramic"
            />
            <group ref={pincer} position={[0.34, 0.14, 0]}>
              <SoftBox
                size={[0.14, 0.045, 0.085]}
                radius={0.02}
                position={[0.06, 0.02, 0]}
                color={shade('#e1483d', 0.12)}
                finish="ceramic"
              />
              {fine ? (
                <Cone
                  position={[0.14, 0.02, 0]}
                  rotation={[0, 0, -Math.PI / 2]}
                  radius={0.024}
                  height={0.06}
                  segments={6}
                  color={shade('#e1483d', 0.2)}
                  finish="ceramic"
                />
              ) : null}
            </group>
          </group>

          {/* And the small one, opposite. */}
          <group ref={smallClaw} position={[-0.17, 0.4, 0.02]} rotation={[0, 0, 0.35]}>
            <Cylinder
              position={[-0.08, -0.02, 0]}
              rotation={[0, 0, 1.2]}
              radiusTop={0.032}
              radiusBottom={0.04}
              height={0.17}
              segments={9}
              color={CRAB_RED}
              finish="ceramic"
            />
            <Sphere
              position={[-0.19, -0.05, 0]}
              radius={0.075}
              scale={[1.2, 0.75, 0.65]}
              segments={11}
              color="#e1483d"
              finish="ceramic"
            />
            {fine ? (
              <SoftBox
                size={[0.09, 0.03, 0.06]}
                radius={0.014}
                position={[-0.26, -0.03, 0]}
                rotation={[0, 0, -0.2]}
                color={shade('#e1483d', 0.12)}
                finish="ceramic"
              />
            ) : null}
          </group>
        </group>
      </group>
    </Stage>
  );
}
