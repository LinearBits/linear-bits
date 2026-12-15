/**
 * Godzilla — breadth-first search.
 *
 * Circular shockwaves go outward through the city, block by block.
 */

import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { Cone, Ring, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

const SCALE_GREEN = '#315b3c';

const SCALE_LIGHT = '#3d7048';

type LegRefs = {
  hip: RefObject<THREE.Group | null>;
  knee: RefObject<THREE.Group | null>;
  ankle: RefObject<THREE.Group | null>;
};

/**
 * One leg of a heavy biped: hip ball, thigh, knee, shin, ankle, foot, claws.
 *
 * The lengths are chosen so the sole lands exactly on y 0 with the joints
 * straight — a creature that hovers a finger's width above its own city is the
 * first thing anyone notices.
 */
function MonsterLeg({ side, refs, fine }: { side: 1 | -1; refs: LegRefs; fine: boolean }) {
  return (
    <group ref={refs.hip} position={[side * 0.115, 0.42, 0]}>
      <Sphere
        radius={0.076}
        scale={[1, 0.9, 1]}
        segments={10}
        color={SCALE_GREEN}
        finish="fabric"
      />
      <Cylinder
        position={[0, -0.1, 0]}
        radiusTop={0.072}
        radiusBottom={0.054}
        height={0.2}
        segments={10}
        color={SCALE_GREEN}
        finish="fabric"
      />
      <group ref={refs.knee} position={[0, -0.2, 0]}>
        <Sphere radius={0.05} segments={8} color={shade(SCALE_GREEN, -0.12)} finish="fabric" />
        <Cylinder
          position={[0, -0.085, 0]}
          radiusTop={0.048}
          radiusBottom={0.04}
          height={0.17}
          segments={10}
          color={shade(SCALE_GREEN, -0.06)}
          finish="fabric"
        />
        <group ref={refs.ankle} position={[0, -0.17, 0]}>
          <SoftBox
            size={[0.105, 0.045, 0.17]}
            radius={0.02}
            position={[0, -0.028, 0.035]}
            color={shade(SCALE_GREEN, -0.12)}
            finish="fabric"
          />
          {fine
            ? [-0.033, 0, 0.033].map((x) => (
                <Cone
                  key={x}
                  position={[x, -0.03, 0.122]}
                  rotation={[Math.PI / 2, 0, 0]}
                  radius={0.015}
                  height={0.05}
                  segments={6}
                  color={PALETTE.linen}
                  finish="ceramic"
                />
              ))
            : null}
        </group>
      </group>
    </group>
  );
}

export function GodzillaBfsAnchor({ color, active, detail }: AnchorProps) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Group>(null);
  const left: LegRefs = {
    hip: useRef<THREE.Group>(null),
    knee: useRef<THREE.Group>(null),
    ankle: useRef<THREE.Group>(null),
  };
  const right: LegRefs = {
    hip: useRef<THREE.Group>(null),
    knee: useRef<THREE.Group>(null),
    ankle: useRef<THREE.Group>(null),
  };
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftElbow = useRef<THREE.Group>(null);
  const rightElbow = useRef<THREE.Group>(null);
  const tail = useRef<(THREE.Group | null)[]>([]);
  const waves = useRef<(THREE.Group | null)[]>([]);
  const fine = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const cycle = time * 2.1;
    const swing = active ? Math.sin(cycle) : 0;
    const counter = active ? Math.sin(cycle + Math.PI) : 0;

    if (body.current) {
      // Two footfalls per stride, and a roll onto whichever leg is planted.
      body.current.position.y = active ? Math.abs(Math.sin(cycle)) * 0.026 : 0;
      body.current.rotation.z = swing * 0.045;
      body.current.rotation.y = swing * 0.09;
    }
    (
      [
        [left, swing],
        [right, counter],
      ] as const
    ).forEach(([leg, phase]) => {
      if (leg.hip.current) leg.hip.current.rotation.x = phase * 0.5;
      // The knee folds only as the foot comes through, never as it reaches out.
      if (leg.knee.current) leg.knee.current.rotation.x = Math.max(0, phase) * 0.85;
      if (leg.ankle.current) leg.ankle.current.rotation.x = -phase * 0.26;
    });
    if (leftArm.current) leftArm.current.rotation.set(-0.8 - counter * 0.3, 0, -0.42);
    if (rightArm.current) rightArm.current.rotation.set(-0.8 - swing * 0.3, 0, 0.42);
    if (leftElbow.current) leftElbow.current.rotation.x = -1.05 + counter * 0.22;
    if (rightElbow.current) rightElbow.current.rotation.x = -1.05 + swing * 0.22;
    // The tail is a whip: each segment lags the one in front of it.
    tail.current.forEach((segment, index) => {
      if (!segment) return;
      segment.rotation.y = active ? Math.sin(cycle * 0.5 - index * 0.8) * 0.24 : 0;
      segment.rotation.x = active ? 0.16 + Math.sin(cycle * 0.5 - index * 0.8) * 0.05 : 0.16;
    });
    // The roar is what launches each ring, so the jaw and the frontier share a clock.
    const roar = active ? Math.max(0, Math.sin(time * 3.46 - 0.6)) : 0;
    if (jaw.current) jaw.current.rotation.x = roar * 0.6;
    if (head.current) {
      head.current.rotation.y = active ? Math.sin(time * 0.8) * 0.3 : 0;
      head.current.rotation.x = -roar * 0.2;
    }
    waves.current.forEach((wave, index) => {
      if (!wave) return;
      if (!active) {
        wave.scale.setScalar(0.35 + index * 0.22);
        return;
      }
      const phase = (time * 0.55 + index / 3) % 1;
      wave.scale.setScalar(0.22 + phase * 0.85);
      wave.rotation.y = phase * 0.5;
    });
  });

  const buildings = fine
    ? ([
        [-0.48, 0.18, -0.16, 0.23],
        [-0.34, 0.13, 0.31, 0.14],
        [0.43, 0.2, -0.2, 0.28],
        [0.48, 0.12, 0.25, 0.17],
        [-0.1, 0.09, -0.43, 0.12],
        [0.16, 0.1, 0.43, 0.16],
      ] as const)
    : ([
        [-0.44, 0.16, -0.16, 0.22],
        [0.44, 0.17, -0.15, 0.25],
        [0.36, 0.1, 0.3, 0.15],
      ] as const);

  return (
    <Stage color={color}>
      {buildings.map(([x, width, z, height], index) => (
        <group key={`${x}-${z}`}>
          <Box
            size={[width, height, width * 0.75]}
            position={[x, 0.08 + height / 2, z]}
            color={index % 2 ? PALETTE.stone : PALETTE.slate}
            finish="stone"
          />
          <Box
            size={[width * 1.1, 0.022, width * 0.84]}
            position={[x, 0.082 + height, z]}
            color={shade(PALETTE.slate, 0.12)}
            finish="stone"
          />
          {fine ? (
            <>
              {[0.32, 0.6, 0.85].map((ratio, band) => (
                <Box
                  key={ratio}
                  size={[width * 0.62, 0.028, 0.012]}
                  position={[x, 0.08 + height * ratio, z + width * 0.38]}
                  color={PALETTE.lampWarm}
                  finish="glass"
                  emissive={PALETTE.lampWarm}
                  // Seeded, not random: the lit windows must be the same on
                  // every render or the batch splits differently each mount.
                  emissiveIntensity={0.14 + seededRange(`${x}:${z}`, band, 0, 0.3)}
                />
              ))}
              <Cylinder
                position={[x, 0.13 + height, z]}
                radiusTop={0.005}
                radiusBottom={0.009}
                height={0.08}
                segments={6}
                color={PALETTE.steel}
                finish="iron"
              />
            </>
          ) : null}
        </group>
      ))}
      {[0, 1, 2].map((index) => (
        <group
          key={index}
          ref={(node) => {
            waves.current[index] = node;
          }}
          position={[0, 0.115 + index * 0.012, 0]}
        >
          <Ring
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.57}
            tube={0.018}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={active ? 1.25 : 0.2}
            opacity={0.78 - index * 0.12}
          />
        </group>
      ))}

      <group position={[0, 0.08, 0]} rotation={[0, -0.34, 0]}>
        <group ref={body}>
          <MonsterLeg side={-1} refs={left} fine={fine} />
          <MonsterLeg side={1} refs={right} fine={fine} />
          <SoftBox
            size={[0.26, 0.13, 0.2]}
            radius={0.06}
            position={[0, 0.445, 0]}
            color={SCALE_GREEN}
            finish="fabric"
          />
          <Sphere
            position={[0, 0.56, 0.005]}
            radius={0.155}
            scale={[1, 0.95, 0.88]}
            segments={14}
            color={SCALE_GREEN}
            finish="fabric"
          />
          <Sphere
            position={[0, 0.68, 0]}
            radius={0.15}
            scale={[1.05, 0.72, 0.9]}
            segments={14}
            color={SCALE_LIGHT}
            finish="fabric"
          />
          {fine
            ? [0.46, 0.53, 0.6].map((y) => (
                <SoftBox
                  key={y}
                  size={[0.19, 0.05, 0.02]}
                  radius={0.012}
                  position={[0, y, 0.125]}
                  color={shade(SCALE_LIGHT, 0.3)}
                  finish="fabric"
                />
              ))
            : null}

          {/* Arms: shoulder, upper, elbow, forearm, three claws. */}
          <group ref={leftArm} position={[-0.16, 0.68, 0.01]}>
            <Sphere radius={0.052} segments={9} color={SCALE_LIGHT} finish="fabric" />
            <Cylinder
              position={[0, -0.065, 0]}
              radiusTop={0.048}
              radiusBottom={0.038}
              height={0.13}
              segments={9}
              color={SCALE_GREEN}
              finish="fabric"
            />
            <group ref={leftElbow} position={[0, -0.13, 0]}>
              <Cylinder
                position={[0, -0.055, 0]}
                radiusTop={0.036}
                radiusBottom={0.03}
                height={0.11}
                segments={9}
                color={SCALE_GREEN}
                finish="fabric"
              />
              <Sphere
                position={[0, -0.12, 0]}
                radius={0.038}
                segments={9}
                color={SCALE_LIGHT}
                finish="fabric"
              />
              {fine
                ? [-0.026, 0, 0.026].map((x) => (
                    <Cone
                      key={x}
                      position={[x, -0.16, 0.012]}
                      rotation={[Math.PI, 0, 0]}
                      radius={0.011}
                      height={0.045}
                      segments={5}
                      color={PALETTE.linen}
                      finish="ceramic"
                    />
                  ))
                : null}
            </group>
          </group>
          <group ref={rightArm} position={[0.16, 0.68, 0.01]}>
            <Sphere radius={0.052} segments={9} color={SCALE_LIGHT} finish="fabric" />
            <Cylinder
              position={[0, -0.065, 0]}
              radiusTop={0.048}
              radiusBottom={0.038}
              height={0.13}
              segments={9}
              color={SCALE_GREEN}
              finish="fabric"
            />
            <group ref={rightElbow} position={[0, -0.13, 0]}>
              <Cylinder
                position={[0, -0.055, 0]}
                radiusTop={0.036}
                radiusBottom={0.03}
                height={0.11}
                segments={9}
                color={SCALE_GREEN}
                finish="fabric"
              />
              <Sphere
                position={[0, -0.12, 0]}
                radius={0.038}
                segments={9}
                color={SCALE_LIGHT}
                finish="fabric"
              />
              {fine
                ? [-0.026, 0, 0.026].map((x) => (
                    <Cone
                      key={x}
                      position={[x, -0.16, 0.012]}
                      rotation={[Math.PI, 0, 0]}
                      radius={0.011}
                      height={0.045}
                      segments={5}
                      color={PALETTE.linen}
                      finish="ceramic"
                    />
                  ))
                : null}
            </group>
          </group>

          {/* Neck and head. The jaw is its own group so the roar is a hinge. */}
          <Cylinder
            position={[0, 0.76, 0.02]}
            radiusTop={0.062}
            radiusBottom={0.082}
            height={0.1}
            segments={10}
            color={SCALE_GREEN}
            finish="fabric"
          />
          <group ref={head} position={[0, 0.84, 0.03]}>
            <Sphere
              radius={0.115}
              scale={[0.92, 0.82, 1.1]}
              segments={14}
              color={SCALE_LIGHT}
              finish="fabric"
            />
            <SoftBox
              size={[0.14, 0.075, 0.16]}
              radius={0.03}
              position={[0, -0.008, 0.115]}
              color={SCALE_LIGHT}
              finish="fabric"
            />
            <SoftBox
              size={[0.16, 0.03, 0.06]}
              radius={0.012}
              position={[0, 0.055, 0.075]}
              color={shade(SCALE_LIGHT, -0.18)}
              finish="fabric"
            />
            {([-1, 1] as const).map((side) => (
              <group key={side}>
                <Sphere
                  position={[side * 0.055, 0.038, 0.115]}
                  radius={0.026}
                  segments={10}
                  color={PALETTE.lampCore}
                  finish="glass"
                  emissive={PALETTE.lampWarm}
                  emissiveIntensity={0.45}
                />
                <Sphere
                  position={[side * 0.055, 0.038, 0.136]}
                  radius={0.011}
                  scale={[0.5, 1, 0.6]}
                  segments={8}
                  color="#111111"
                  finish="glass"
                />
              </group>
            ))}
            {fine
              ? ([-1, 1] as const).map((side) => (
                  <Sphere
                    key={side}
                    position={[side * 0.03, 0.008, 0.185]}
                    radius={0.011}
                    scale={[1, 0.7, 0.6]}
                    segments={7}
                    color={shade(SCALE_LIGHT, -0.3)}
                    finish="fabric"
                  />
                ))
              : null}
            {fine
              ? [-0.06, -0.02, 0.02, 0.06].map((x) => (
                  <Cone
                    key={x}
                    position={[x, -0.042, 0.155]}
                    rotation={[Math.PI, 0, 0]}
                    radius={0.011}
                    height={0.045}
                    segments={5}
                    color={PALETTE.linen}
                    finish="ceramic"
                  />
                ))
              : null}
            <group ref={jaw} position={[0, -0.048, 0.03]}>
              <SoftBox
                size={[0.125, 0.045, 0.16]}
                radius={0.022}
                position={[0, -0.018, 0.085]}
                color={shade(SCALE_LIGHT, -0.12)}
                finish="fabric"
              />
              <Box
                size={[0.09, 0.014, 0.1]}
                position={[0, -0.004, 0.09]}
                color="#8d4b4b"
                finish="ceramic"
              />
              {fine
                ? [-0.045, 0, 0.045].map((x) => (
                    <Cone
                      key={x}
                      position={[x, 0.014, 0.135]}
                      radius={0.011}
                      height={0.04}
                      segments={5}
                      color={PALETTE.linen}
                      finish="ceramic"
                    />
                  ))
                : null}
            </group>
          </group>

          {/* The sawback: plates standing ON the spine and raked backwards, so
              they break the silhouette instead of sinking into the shoulders. */}
          {(
            [
              [0.78, -0.085, 0.05, -0.5],
              [0.69, -0.13, 0.064, -0.72],
              [0.59, -0.15, 0.058, -0.9],
              [0.49, -0.145, 0.044, -1.0],
            ] as const
          ).map(([y, z, size, rake]) => (
            <Cone
              key={y}
              position={[0, y, z]}
              rotation={[rake, 0, 0]}
              radius={size}
              height={size * 2.4}
              segments={5}
              color={shade(SCALE_LIGHT, 0.14)}
              finish="stone"
            />
          ))}

          {/* Tail: three lagging segments running back and down to the street. */}
          <group
            ref={(node) => {
              tail.current[0] = node;
            }}
            position={[0, 0.36, -0.12]}
          >
            <Cylinder
              position={[0, -0.04, -0.09]}
              rotation={[1.2, 0, 0]}
              radiusTop={0.05}
              radiusBottom={0.075}
              height={0.22}
              segments={10}
              color={SCALE_GREEN}
              finish="fabric"
            />
            {fine ? (
              <Cone
                position={[0, 0.005, -0.085]}
                rotation={[-1.0, 0, 0]}
                radius={0.036}
                height={0.08}
                segments={5}
                color={shade(SCALE_LIGHT, 0.14)}
                finish="stone"
              />
            ) : null}
            <group
              ref={(node) => {
                tail.current[1] = node;
              }}
              position={[0, -0.085, -0.185]}
            >
              <Cylinder
                position={[0, -0.035, -0.075]}
                rotation={[1.15, 0, 0]}
                radiusTop={0.034}
                radiusBottom={0.05}
                height={0.18}
                segments={9}
                color={SCALE_GREEN}
                finish="fabric"
              />
              {fine ? (
                <Cone
                  position={[0, 0, -0.07]}
                  rotation={[-1.1, 0, 0]}
                  radius={0.026}
                  height={0.06}
                  segments={5}
                  color={shade(SCALE_LIGHT, 0.14)}
                  finish="stone"
                />
              ) : null}
              <group
                ref={(node) => {
                  tail.current[2] = node;
                }}
                position={[0, -0.075, -0.155]}
              >
                <Cylinder
                  position={[0, -0.025, -0.055]}
                  rotation={[1.1, 0, 0]}
                  radiusTop={0.011}
                  radiusBottom={0.034}
                  height={0.14}
                  segments={8}
                  color={shade(SCALE_GREEN, -0.08)}
                  finish="fabric"
                />
              </group>
            </group>
          </group>
        </group>
      </group>
    </Stage>
  );
}
